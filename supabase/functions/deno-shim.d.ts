// Ambient Deno runtime declarations for local TypeScript checking of
// `supabase/functions/**/*.ts` when Deno CLI is not installed locally.
declare namespace Deno {
  export const env: {
    get(key: string): string | undefined;
  };
  export function serve(
    handler: (req: Request) => Response | Promise<Response>,
  ): void;
}

declare module 'npm:pdfjs-serverless@2.1.2' {
  export const VerbosityLevel: {
    readonly ERRORS: number;
    readonly WARNINGS: number;
    readonly INFOS: number;
  };

  export interface PdfTextContentItem {
    str?: string;
    hasEOL?: boolean;
  }

  export interface PdfPageProxy {
    getTextContent(): Promise<{ items: PdfTextContentItem[] }>;
    cleanup?(resetStats?: boolean): boolean;
  }

  export interface PdfDocumentProxy {
    readonly numPages: number;
    getPage(pageNumber: number): Promise<PdfPageProxy>;
  }

  export interface PdfDocumentLoadingTask {
    readonly promise: Promise<PdfDocumentProxy>;
    destroy(): Promise<void>;
  }

  export interface PdfDocumentInitParams {
    data: Uint8Array;
    verbosity?: number;
    isEvalSupported?: boolean;
    useSystemFonts?: boolean;
    useWasm?: boolean;
    disableFontFace?: boolean;
  }

  export function getDocument(
    src: PdfDocumentInitParams,
  ): PdfDocumentLoadingTask;
}
