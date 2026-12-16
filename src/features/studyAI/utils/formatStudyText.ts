const LATEX_SYMBOLS: Record<string, string> = {
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  Delta: 'Δ',
  epsilon: 'ε',
  varepsilon: 'ε',
  zeta: 'ζ',
  eta: 'η',
  theta: 'θ',
  vartheta: 'θ',
  Theta: 'Θ',
  iota: 'ι',
  kappa: 'κ',
  lambda: 'λ',
  Lambda: 'Λ',
  mu: 'μ',
  nu: 'ν',
  xi: 'ξ',
  pi: 'π',
  Pi: 'Π',
  rho: 'ρ',
  sigma: 'σ',
  Sigma: 'Σ',
  tau: 'τ',
  phi: 'φ',
  varphi: 'φ',
  Phi: 'Φ',
  chi: 'χ',
  psi: 'ψ',
  Psi: 'Ψ',
  omega: 'ω',
  Omega: 'Ω',
  hbar: 'ħ',
  ell: 'ℓ',
  partial: '∂',
  nabla: '∇',
  infty: '∞',
  times: '×',
  cdot: '·',
  div: '÷',
  pm: '±',
  mp: '∓',
  leq: '≤',
  le: '≤',
  geq: '≥',
  ge: '≥',
  neq: '≠',
  ne: '≠',
  approx: '≈',
  equiv: '≡',
  propto: '∝',
  to: '→',
  rightarrow: '→',
  leftarrow: '←',
  leftrightarrow: '↔',
  Rightarrow: '⇒',
  Leftarrow: '⇐',
  Leftrightarrow: '⇔',
  deg: '°',
  degree: '°',
  circ: '°',
  forall: '∀',
  exists: '∃',
  in: '∈',
  notin: '∉',
  subset: '⊂',
  subseteq: '⊆',
  cup: '∪',
  cap: '∩',
  sum: '∑',
  prod: '∏',
  int: '∫',
  sin: 'sin',
  cos: 'cos',
  tan: 'tan',
  log: 'log',
  ln: 'ln',
  exp: 'exp',
  lim: 'lim',
  max: 'max',
  min: 'min',
};

const SUBSCRIPT_MAP: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
  '+': '₊',
  '-': '₋',
  '=': '₌',
  a: 'ₐ',
  e: 'ₑ',
  h: 'ₕ',
  i: 'ᵢ',
  j: 'ⱼ',
  k: 'ₖ',
  l: 'ₗ',
  m: 'ₘ',
  n: 'ₙ',
  o: 'ₒ',
  p: 'ₚ',
  r: 'ᵣ',
  s: 'ₛ',
  t: 'ₜ',
  u: 'ᵤ',
  v: 'ᵥ',
  x: 'ₓ',
};

const SUPERSCRIPT_MAP: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '+': '⁺',
  '-': '⁻',
  '=': '⁼',
  n: 'ⁿ',
  i: 'ⁱ',
};

function readBracedGroup(
  input: string,
  openBraceIdx: number,
): { content: string; nextIdx: number } | null {
  if (input[openBraceIdx] !== '{') {
    return null;
  }

  let depth = 0;
  for (let i = openBraceIdx; i < input.length; i += 1) {
    const ch = input[i];
    if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return {
          content: input.slice(openBraceIdx + 1, i),
          nextIdx: i + 1,
        };
      }
    }
  }

  return null;
}

function skipWhitespace(input: string, startIdx: number): number {
  let idx = startIdx;
  while (idx < input.length && /\s/.test(input[idx] ?? '')) {
    idx += 1;
  }
  return idx;
}

function isWrappedInBalancedParens(value: string, offset: number): boolean {
  if (value[offset] !== '(' || !value.endsWith(')')) {
    return false;
  }
  let depth = 0;
  for (let i = offset; i < value.length; i += 1) {
    if (value[i] === '(') {
      depth += 1;
    } else if (value[i] === ')') {
      depth -= 1;
      if (depth === 0) {
        return i === value.length - 1;
      }
    }
  }
  return false;
}

function wrapFractionPart(part: string): string {
  const trimmed = part.trim();
  if (!trimmed) {
    return trimmed;
  }
  if (/^[A-Za-z0-9α-ωΑ-Ωħℓ₀-₉⁰-⁹._]+$/.test(trimmed)) {
    return trimmed;
  }
  if (
    isWrappedInBalancedParens(trimmed, 0) ||
    (trimmed.startsWith('√(') && isWrappedInBalancedParens(trimmed, 1))
  ) {
    return trimmed;
  }
  return `(${trimmed})`;
}

function mapAffix(raw: string, map: Record<string, string>, fallbackPrefix: string): string {
  const chars = [...raw.trim()];
  if (chars.length === 0) {
    return '';
  }
  if (chars.every((ch) => Boolean(map[ch]))) {
    return chars.map((ch) => map[ch]).join('');
  }
  const clean = raw.trim();
  return clean.length > 1 ? `${fallbackPrefix}(${clean})` : `${fallbackPrefix}${clean}`;
}

function replaceBracedCommand(
  source: string,
  commandPattern: RegExp,
  renderArgs: (groups: string[]) => string,
  groupCount: number,
): string {
  let result = '';
  let cursor = 0;

  while (cursor < source.length) {
    commandPattern.lastIndex = cursor;
    const match = commandPattern.exec(source);
    if (!match) {
      result += source.slice(cursor);
      break;
    }

    result += source.slice(cursor, match.index);
    let argCursor = match.index + match[0].length;
    const groups: string[] = [];
    let matchedAll = true;

    for (let g = 0; g < groupCount; g += 1) {
      argCursor = skipWhitespace(source, argCursor);
      const group = readBracedGroup(source, argCursor);
      if (!group) {
        matchedAll = false;
        break;
      }
      groups.push(group.content);
      argCursor = group.nextIdx;
    }

    if (matchedAll) {
      result += renderArgs(groups);
      cursor = argCursor;
    } else {
      result += match[0];
      cursor = match.index + match[0].length;
    }
  }

  return result;
}

/**
 * Converts a LaTeX math expression into clean, Unicode plain text legible in
 * React Native `<Text>` without external math renderers.
 */
export function renderLatexExpression(rawExpr: string): string {
  let out = rawExpr
    .trim()
    .replace(/\\(?:left|right|big|Big|bigg|Bigg)\b/g, '')
    .replace(/\\[,;:! ]/g, ' ')
    .replace(/\\quad\b|\\qquad\b/g, ' ');

  for (let pass = 0; pass < 4; pass += 1) {
    const before = out;
    out = replaceBracedCommand(
      out,
      /\\(?:text|mathrm|mathbf|mathit|mathsf|mathtt|operatorname|operatorname\*|boldsymbol|mbox)\b/g,
      ([inner]) => {
        const raw = inner ?? '';
        const leadingSpace = /^\s/.test(raw) ? ' ' : '';
        const trailingSpace = /\s$/.test(raw) ? ' ' : '';
        const rendered = renderLatexExpression(raw);
        return rendered ? `${leadingSpace}${rendered}${trailingSpace}` : '';
      },
      1,
    );
    out = replaceBracedCommand(
      out,
      /\\(?:d|t)?frac\b/g,
      ([num, den]) => {
        const renderedNum = renderLatexExpression(num ?? '');
        const renderedDen = renderLatexExpression(den ?? '');
        return `${wrapFractionPart(renderedNum)} / ${wrapFractionPart(renderedDen)}`;
      },
      2,
    );
    out = replaceBracedCommand(
      out,
      /\\sqrt\b/g,
      ([inner]) => {
        const renderedInner = renderLatexExpression(inner ?? '');
        return renderedInner.length === 1
          ? `√${renderedInner}`
          : `√(${renderedInner})`;
      },
      1,
    );
    if (out === before) {
      break;
    }
  }

  out = out.replace(/\\([A-Za-z]+)/g, (_full, name: string) => {
    return LATEX_SYMBOLS[name] ?? name;
  });

  out = out.replace(/_\{([^{}]+)\}/g, (_full, inner: string) =>
    mapAffix(inner, SUBSCRIPT_MAP, '_'),
  );
  out = out.replace(/_([A-Za-z0-9+-])/g, (_full, ch: string) =>
    mapAffix(ch, SUBSCRIPT_MAP, '_'),
  );

  out = out.replace(/\^\{([^{}]+)\}/g, (_full, inner: string) =>
    mapAffix(inner, SUPERSCRIPT_MAP, '^'),
  );
  out = out.replace(/\^([A-Za-z0-9+-])/g, (_full, ch: string) =>
    mapAffix(ch, SUPERSCRIPT_MAP, '^'),
  );

  out = out.replace(/[{}]/g, '');

  return out
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:?!])/g, '$1')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .trim();
}

function isLikelyInlineLatex(inner: string): boolean {
  if (!inner || inner !== inner.trim()) {
    return false;
  }

  // Never treat spaced currency ranges (e.g. "$10 and $20") as math
  if (/^\d[\d,.\s]*$/i.test(inner)) {
    return false;
  }

  if (/[\\^_{}=<>±×÷≈≠≤≥∞√∫∑∏]/.test(inner)) {
    return true;
  }

  // Short single symbol or algebraic term like $L$, $T$, $2x + 1$, $f(x)$
  if (/^[A-Za-z][A-Za-z0-9'().,*/+\-\s]{0,20}$/.test(inner)) {
    const words = inner.trim().split(/\s+/);
    return words.length <= 3;
  }

  if (/^\d+(?:\.\d+)?[A-Za-z*/^_+\-=<>][^\s]{0,16}$/.test(inner)) {
    return true;
  }

  return false;
}

function replaceLatexInProseSegment(segment: string): string {
  let out = segment.replace(/\$\$([\s\S]*?)\$\$/g, (_full, expr: string) =>
    renderLatexExpression(expr),
  );

  out = out.replace(/\\\[([\s\S]*?)\\\]/g, (_full, expr: string) =>
    renderLatexExpression(expr),
  );
  out = out.replace(/\\\(([\s\S]*?)\\\)/g, (_full, expr: string) =>
    renderLatexExpression(expr),
  );

  out = out.replace(
    /(^|[^\\$])\$([^\n$]+?)\$(?![$\d])/g,
    (full, prefix: string, expr: string) => {
      if (!isLikelyInlineLatex(expr)) {
        return full;
      }
      return `${prefix}${renderLatexExpression(expr)}`;
    },
  );

  return out.replace(/\\\$/g, '$');
}

function cleanMarkdownLinesForMobile(segment: string): string {
  return segment
    .replace(/^[ \t]*#{1,4}[ \t]+(.+)$/gm, '$1')
    .replace(/^[ \t]*[*-][ \t]+/gm, '• ')
    .replace(/^[ \t]*---+[ \t]*$/gm, '');
}

/**
 * Formats an AI Tutor message outside fenced/inline code spans so raw LaTeX
 * (`$...$`, `$$...$$`, `\frac`, `\text`, etc.) renders as clean Unicode math
 * and Markdown bullet lists become `•` bullets while keeping code `$vars` intact.
 */
export function formatTutorProseSegment(segment: string): string {
  const inlineParts = segment.split(/(`[^`]+`)/g);
  return inlineParts
    .map((part, index) => {
      if (index % 2 === 1) {
        return part;
      }
      return cleanMarkdownLinesForMobile(replaceLatexInProseSegment(part));
    })
    .join('');
}

/**
 * Normalizes AI-generated quiz prompts, options, answers, and explanations into
 * clean plain text without LaTeX delimiters or raw Markdown markers.
 */
export function formatStudyPlainText(raw: string): string {
  if (!raw) {
    return '';
  }

  const segments = raw.split(/(```[\s\S]*?```|`[^`]+`)/g);
  return segments
    .map((segment, index) => {
      if (index % 2 === 1) {
        return segment
          .replace(/^```[a-zA-Z0-9_-]*\n?/, '')
          .replace(/```$/, '')
          .replace(/^`/, '')
          .replace(/`$/, '');
      }
      return cleanMarkdownLinesForMobile(replaceLatexInProseSegment(segment))
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/__([^_]+)__/g, '$1');
    })
    .join('')
    .trim();
}
