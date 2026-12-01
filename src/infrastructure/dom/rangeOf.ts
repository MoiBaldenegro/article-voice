import type { TextSpan } from '../../../libs/reader/src/core-api.js';
import type { DomArticleSource } from './DomArticleSource.js';

/** Convierte los offsets del texto extraído en rangos del DOM, separados por nodos excluidos. */
export function rangeOf(source: DomArticleSource, span: TextSpan): Range[] | undefined {
  const [index, group] = span.block.split(':').map(Number);
  if (index === undefined || group === undefined) return undefined;
  const el = source.resolve(index);
  if (!el?.isConnected) return undefined;
  const pieces: { node: Text; start: number; end: number; run: number }[] = [];
  let raw = '';
  let current = 0;
  let run = 0;
  const visit = (node: Node): void => {
    if (current > group) return;
    if (node.nodeType === 3) {
      if (current !== group) return;
      const t = (node as Text).data;
      if (!t) return;
      pieces.push({ node: node as Text, start: raw.length, end: raw.length + t.length, run });
      raw += t;
      return;
    }
    if (node.nodeType !== 1) return;
    const child = node as Element;
    const tag = source.inlineTag(child);
    if (tag === undefined) {
      run++;
      return;
    }
    if (tag === '') {
      current++;
      return;
    }
    if (tag === 'br') {
      if (current === group) raw += ' ';
      return;
    }
    for (const c of Array.from(child.childNodes)) visit(c);
  };
  for (const c of Array.from(el.childNodes)) visit(c);

  // Normalización idéntica a `walk`: espacios colapsados y recortados.
  const normToRaw: number[] = [];
  let inSpace = true;
  for (let i = 0; i < raw.length; i++) {
    if (/\s/.test(raw.charAt(i))) {
      if (!inSpace) normToRaw.push(i);
      inSpace = true;
    } else {
      normToRaw.push(i);
      inSpace = false;
    }
  }
  while (normToRaw.length > 0 && /\s/.test(raw.charAt(normToRaw[normToRaw.length - 1] ?? 0))) {
    normToRaw.pop();
  }
  const first = normToRaw[span.start];
  const last = normToRaw[span.end - 1];
  if (first === undefined || last === undefined) return undefined;

  const start = pieces.findIndex((p) => first >= p.start && first < p.end);
  const end = pieces.findIndex((p) => last >= p.start && last < p.end);
  if (start < 0 || end < start) return undefined;

  const ranges: Range[] = [];
  let range: Range | undefined;
  let previousRun = -1;
  for (const piece of pieces.slice(start, end + 1)) {
    if (!range || piece.run !== previousRun) {
      range = el.ownerDocument.createRange();
      range.setStart(piece.node, Math.max(first, piece.start) - piece.start);
      ranges.push(range);
      previousRun = piece.run;
    }
    range.setEnd(piece.node, Math.min(last + 1, piece.end) - piece.start);
  }
  return ranges;
}
