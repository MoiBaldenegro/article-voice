import type { TextSpan } from '../../../libs/reader/src/core-api.js';
import type { DomArticleSource } from './DomArticleSource.js';

/** Convierte los offsets del texto extraído en un rango del DOM, sin mutarlo. */
export function rangeOf(source: DomArticleSource, span: TextSpan): Range | undefined {
  const el = source.resolve(span.block);
  if (!el) return undefined;
  const pieces: { node: Text | null; start: number; end: number }[] = [];
  let raw = '';
  const visit = (node: Node): void => {
    if (node.nodeType === 3) {
      const t = node.textContent ?? '';
      pieces.push({ node: node as Text, start: raw.length, end: raw.length + t.length });
      raw += t;
      return;
    }
    if (node.nodeType !== 1) return;
    const child = node as Element;
    if (!source.isInline(child)) return;
    const tag = child.tagName.toLowerCase();
    if (tag === 'br') {
      pieces.push({ node: null, start: raw.length, end: raw.length + 1 });
      raw += ' ';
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

  const startIdx = pieces.findIndex((p) => p.node && first >= p.start && first < p.end);
  const endIdx = pieces.findIndex((p) => p.node && last >= p.start && last < p.end);
  const a = pieces[startIdx];
  const b = pieces[endIdx];
  if (!a?.node || !b?.node) return undefined;
  const range = el.ownerDocument.createRange();
  range.setStart(a.node, first - a.start);
  range.setEnd(b.node, last + 1 - b.start);
  return range;
}
