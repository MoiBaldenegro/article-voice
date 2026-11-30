import { DomArticleSource } from './infrastructure/dom/DomArticleSource.js';
import { HighlightApiHighlighter } from './infrastructure/dom/HighlightApiHighlighter.js';

export function createContentAdapters(document: Document) {
  const articleSource = new DomArticleSource(document);
  const highlighter = new HighlightApiHighlighter(articleSource, document);
  return { articleSource, highlighter };
}
