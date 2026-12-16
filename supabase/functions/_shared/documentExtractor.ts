import { sanitizePlainText } from './sanitize.ts';

export const MAX_EXTRACTED_DOCUMENT_CHARS = 30_000;
const MAX_PDF_PAGES_TO_SCAN = 250;
const MAX_FALLBACK_STREAMS = 400;

export const SCANNED_OR_ENCRYPTED_PDF_MESSAGE =
  'This PDF appears to be scanned or encrypted. Please upload a text-based PDF, TXT, or MD file.';

export const UNREADABLE_TEXT_FILE_MESSAGE =
  'Could not extract readable study content from the uploaded file. Please upload a non-empty PDF, TXT, or MD file.';

export class DocumentExtractionError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = 'DocumentExtractionError';
    this.status = status;
  }
}

export interface PdfTextItemLike {
  str?: string;
  hasEOL?: boolean;
}

export interface PdfPageLike {
  getTextContent(): Promise<{ items: PdfTextItemLike[] }>;
  cleanup?(resetStats?: boolean): boolean;
}

export interface PdfDocumentLike {
  readonly numPages: number;
  getPage(pageNumber: number): Promise<PdfPageLike>;
}

export interface PdfLoadingTaskLike {
  readonly promise: Promise<PdfDocumentLike>;
  destroy(): Promise<void>;
}

export type PdfDocumentOpener = (data: Uint8Array) => PdfLoadingTaskLike;

export interface ExtractStudyDocumentInput {
  bytes: Uint8Array;
  mimeType?: string | null;
  fileName?: string | null;
  maxChars?: number;
  openPdfDocument?: PdfDocumentOpener;
}

function isEncryptedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return false;
  }
  const maybeErr = err as { name?: unknown; message?: unknown };
  const name = typeof maybeErr.name === 'string' ? maybeErr.name : '';
  const message =
    typeof maybeErr.message === 'string' ? maybeErr.message.toLowerCase() : '';
  return (
    name === 'PasswordException' ||
    message.includes('password') ||
    message.includes('encrypted')
  );
}

function hasPdfEncryptDictionary(latin1: string): boolean {
  return /\/Encrypt(?:\s|\d|<<|\[|$)/m.test(latin1);
}

function decodePdfLiteralString(raw: string): string {
  if (
    raw.length >= 4 &&
    raw.charCodeAt(0) === 0xfe &&
    raw.charCodeAt(1) === 0xff
  ) {
    let out = '';
    for (let i = 2; i + 1 < raw.length; i += 2) {
      const code = (raw.charCodeAt(i) << 8) | raw.charCodeAt(i + 1);
      if (code >= 32 || code === 10 || code === 9) {
        out += String.fromCharCode(code);
      }
    }
    return out;
  }

  return raw
    .replace(/\\([0-7]{1,3})/g, (_m, oct: string) =>
      String.fromCharCode(Number.parseInt(oct, 8)),
    )
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, ' ')
    .replace(/\\t/g, ' ')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\');
}

function decodePdfHexString(hexRaw: string): string {
  const hex = hexRaw.replace(/[^0-9A-Fa-f]/g, '');
  if (hex.length < 2) {
    return '';
  }
  const padded = hex.length % 2 === 1 ? `${hex}0` : hex;
  if (padded.toLowerCase().startsWith('feff') && padded.length >= 8) {
    let out = '';
    for (let i = 4; i + 3 < padded.length; i += 4) {
      const code = Number.parseInt(padded.slice(i, i + 4), 16);
      if (code >= 32 || code === 10 || code === 9) {
        out += String.fromCharCode(code);
      }
    }
    return out;
  }

  let out = '';
  for (let i = 0; i + 1 < padded.length; i += 2) {
    const code = Number.parseInt(padded.slice(i, i + 2), 16);
    if (code >= 32 || code === 10 || code === 9) {
      out += String.fromCharCode(code);
    }
  }
  return out;
}

/**
 * Linear O(n) PDF text operator scanner supporting nested parentheses and hex
 * strings inside BT..ET blocks without ReDoS risk.
 */
function extractPdfOperators(content: string): string[] {
  const chunks: string[] = [];
  let searchIdx = 0;

  while (searchIdx < content.length) {
    const btIdx = content.indexOf('BT', searchIdx);
    if (btIdx === -1) {
      break;
    }
    const etIdx = content.indexOf('ET', btIdx + 2);
    if (etIdx === -1) {
      break;
    }

    const block = content.slice(btIdx + 2, etIdx);
    let i = 0;

    while (i < block.length) {
      const ch = block[i];

      if (ch === '(') {
        let depth = 1;
        let j = i + 1;
        while (j < block.length && depth > 0) {
          const cur = block[j];
          if (cur === '\\') {
            j += 2;
            continue;
          }
          if (cur === '(') {
            depth += 1;
          } else if (cur === ')') {
            depth -= 1;
          }
          j += 1;
        }
        const rawLit = block.slice(i + 1, depth === 0 ? j - 1 : j);
        const decoded = decodePdfLiteralString(rawLit).trim();
        if (decoded.length > 0) {
          chunks.push(decoded);
        }
        i = j;
        continue;
      }

      if (ch === '<' && block[i + 1] !== '<') {
        const endHex = block.indexOf('>', i + 1);
        if (endHex !== -1 && endHex - i <= 2048) {
          const decodedHex = decodePdfHexString(
            block.slice(i + 1, endHex),
          ).trim();
          if (decodedHex.length > 0) {
            chunks.push(decodedHex);
          }
          i = endHex + 1;
          continue;
        }
      }

      i += 1;
    }

    searchIdx = etIdx + 2;
  }

  return chunks;
}

async function tryInflateStream(bytes: Uint8Array<ArrayBuffer>): Promise<string | null> {
  if (typeof DecompressionStream !== 'function') {
    return null;
  }
  for (const format of ['deflate', 'deflate-raw'] as const) {
    try {
      const ds = new DecompressionStream(format);
      const writer = ds.writable.getWriter();
      await writer.write(bytes);
      await writer.close();
      const buffer = await new Response(ds.readable).arrayBuffer();
      return new TextDecoder('latin1').decode(buffer);
    } catch {
      // Try next zlib framing format
    }
  }
  return null;
}

/**
 * Fallback extractor scanning uncompressed and FlateDecode BT..ET text streams.
 * Explicitly rejects encrypted PDFs and avoids matching non-content metadata.
 */
export async function extractPdfFallbackText(
  bytes: Uint8Array,
  maxChars = MAX_EXTRACTED_DOCUMENT_CHARS,
): Promise<string> {
  const latin1 = new TextDecoder('latin1').decode(bytes);
  if (hasPdfEncryptDictionary(latin1)) {
    throw new DocumentExtractionError(SCANNED_OR_ENCRYPTED_PDF_MESSAGE, 400);
  }

  const collected: string[] = [...extractPdfOperators(latin1)];
  let totalChars = collected.reduce((sum, s) => sum + s.length + 1, 0);

  const streamRegex = /stream(?:\r\n|\n|\r)([\s\S]*?)(?:\r\n|\n|\r)endstream/g;
  let match: RegExpExecArray | null;
  let streamCount = 0;

  while (
    (match = streamRegex.exec(latin1)) !== null &&
    streamCount < MAX_FALLBACK_STREAMS &&
    totalChars < maxChars
  ) {
    streamCount += 1;
    const headerMatch = match[0].match(/^stream(?:\r\n|\n|\r)/);
    const startOffset = match.index + (headerMatch ? headerMatch[0].length : 7);
    const endOffset = startOffset + (match[1] ?? '').length;
    const streamBytes = new Uint8Array(bytes.slice(startOffset, endOffset));
    const inflated = await tryInflateStream(streamBytes);
    if (inflated) {
      const extracted = extractPdfOperators(inflated);
      for (const piece of extracted) {
        collected.push(piece);
        totalChars += piece.length + 1;
        if (totalChars >= maxChars) {
          break;
        }
      }
    }
  }

  return sanitizePlainText(collected.join(' ').replace(/\s+/g, ' '), maxChars);
}

async function extractTextViaPdfDocument(
  doc: PdfDocumentLike,
  maxChars: number,
): Promise<string> {
  const pageLimit = Math.min(doc.numPages, MAX_PDF_PAGES_TO_SCAN);
  const pageTexts: string[] = [];
  let charBudgetUsed = 0;

  for (let pageNum = 1; pageNum <= pageLimit; pageNum += 1) {
    const page = await doc.getPage(pageNum);
    try {
      const textContent = await page.getTextContent();
      const rawPage = textContent.items
        .filter(
          (item): item is { str: string; hasEOL?: boolean } =>
            typeof item.str === 'string',
        )
        .map((item) => `${item.str}${item.hasEOL ? '\n' : ''}`)
        .join('')
        .replace(/[^\S\n]+/g, ' ')
        .replace(/ ?\n ?/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

      if (rawPage.length > 0) {
        pageTexts.push(rawPage);
        charBudgetUsed += rawPage.length + 2;
        if (charBudgetUsed >= maxChars) {
          break;
        }
      }
    } finally {
      try {
        page.cleanup?.();
      } catch {
        // Ignore cleanup errors on partial pages
      }
    }
  }

  return sanitizePlainText(pageTexts.join('\n\n'), maxChars);
}

/**
 * Extracts and sanitizes study text from `.pdf`, `.txt`, or `.md` bytes.
 * Handles PDF 1.5+ object streams & compressed cross-reference tables via
 * `openPdfDocument` (e.g., `pdfjs-serverless`), falls back cleanly on parser
 * errors, and throws `DocumentExtractionError` (HTTP 400) for encrypted or
 * image-only scanned PDFs with zero extractable characters.
 */
export async function extractStudyDocumentText({
  bytes,
  mimeType,
  fileName,
  maxChars = MAX_EXTRACTED_DOCUMENT_CHARS,
  openPdfDocument,
}: ExtractStudyDocumentInput): Promise<string> {
  const isPdf =
    mimeType === 'application/pdf' ||
    Boolean(fileName?.toLowerCase().endsWith('.pdf'));

  if (!isPdf) {
    const utf8Text = sanitizePlainText(
      new TextDecoder('utf-8', { fatal: false }).decode(bytes),
      maxChars,
    );
    if (utf8Text.length < 2) {
      throw new DocumentExtractionError(UNREADABLE_TEXT_FILE_MESSAGE, 400);
    }
    return utf8Text;
  }

  if (bytes.byteLength === 0) {
    throw new DocumentExtractionError(SCANNED_OR_ENCRYPTED_PDF_MESSAGE, 400);
  }

  // Pass a copy to PDF.js so fallback extraction still owns original bytes if
  // PDF.js detaches/transfers an underlying ArrayBuffer.
  const latin1HeaderProbe = new TextDecoder('latin1').decode(
    bytes.subarray(0, Math.min(bytes.byteLength, 2048)),
  );
  if (!latin1HeaderProbe.includes('%PDF-')) {
    throw new DocumentExtractionError(SCANNED_OR_ENCRYPTED_PDF_MESSAGE, 400);
  }

  let primaryText = '';
  let primarySucceeded = false;

  if (openPdfDocument) {
    const loadingTask = openPdfDocument(new Uint8Array(bytes));
    try {
      const pdfDoc = await loadingTask.promise;
      primaryText = await extractTextViaPdfDocument(pdfDoc, maxChars);
      primarySucceeded = true;
    } catch (err) {
      if (isEncryptedError(err)) {
        throw new DocumentExtractionError(SCANNED_OR_ENCRYPTED_PDF_MESSAGE, 400);
      }
      console.warn(
        '[documentExtractor] Primary PDF parser failed; trying fallback:',
        err instanceof Error ? err.message : 'unknown',
      );
    } finally {
      await loadingTask.destroy().catch(() => undefined);
    }
  }

  if (primarySucceeded) {
    if (primaryText.length === 0) {
      throw new DocumentExtractionError(SCANNED_OR_ENCRYPTED_PDF_MESSAGE, 400);
    }
    return primaryText;
  }

  const fallbackText = await extractPdfFallbackText(bytes, maxChars);
  if (fallbackText.length === 0) {
    throw new DocumentExtractionError(SCANNED_OR_ENCRYPTED_PDF_MESSAGE, 400);
  }

  return fallbackText;
}
