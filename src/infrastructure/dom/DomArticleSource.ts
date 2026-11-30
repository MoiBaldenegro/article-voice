// DomArticleSource: adaptador DOM. Describe candidatos para ArticleDetector y extrae
// los bloques de lectura del artículo aplicando RN-02 (menús, scripts, publicidad...).
// Los BlockRef son opacos: apuntan al nodo mediante un WeakRef propio, así el dominio
// no retiene nodos del DOM.

import type { ArticleCandidate, BlockRef } from '../../../libs/reader/src/core-api.js';
import { DomainValidationError } from '../../../libs/reader/src/core-api.js';

export type BlockRole = 'heading' | 'paragraph' | 'list-item' | 'quote';

export interface ContentBlock {
  readonly ref: BlockRef;
  readonly role: BlockRole;
  readonly text: string;
}

export interface ExtractedArticle {
  readonly title?: string;
  /** Idioma declarado en `<html lang>` (sin normalizar). */
  readonly language?: string;
  readonly blocks: readonly ContentBlock[];
  readonly wordCount: number;
}

/** Etiquetas excluidas por RN-02 (más las que nunca llevan prosa legible). */
const EXCLUDED_TAGS =
  /^(?:nav|aside|footer|form|button|script|style|noscript|template|pre|figcaption|header|iframe|ins|svg|select|textarea|input|object|embed|canvas)$/;

const EXCLUDED_ROLES = /^(?:navigation|complementary|contentinfo|banner|search|presentation)$/;

/** Fichas de `class`/`id` que delatan publicidad. */
const AD_TOKENS =
  /^(?:ad|ads|advert|adverts|advertisement|advertising|adsbygoogle|sponsor|sponsored|promo|promoted|banner)$/;

/** Elementos que cortan el texto en bloques distintos. */
const BLOCK_TAGS =
  /^(?:address|article|blockquote|body|dd|details|div|dl|dt|fieldset|figure|h1|h2|h3|h4|h5|h6|hr|li|main|ol|p|section|summary|table|tbody|td|tfoot|th|thead|tr|ul)$/;

const CANDIDATE_SELECTOR = 'article, main, [role="main"], [itemprop="articleBody"], div, section';

interface RawBlock {
  readonly el: Element;
  readonly role: BlockRole;
  readonly text: string;
  readonly words: number;
  readonly linkWords: number;
}

function countWords(text: string): number {
  return text.match(/\S+/g)?.length ?? 0;
}

function wordCount(blocks: RawBlock[]): number {
  return blocks.reduce((total, block) => total + block.words, 0);
}

function roleOf(tag: string, inherited: BlockRole): BlockRole {
  if (/^h[1-6]$/.test(tag)) return 'heading';
  if (tag === 'li') return 'list-item';
  if (tag === 'blockquote') return 'quote';
  return inherited;
}

export class DomArticleSource {
  readonly #refs = new Map<BlockRef, WeakRef<Element>>();
  readonly #refOf = new WeakMap<Element, BlockRef>();
  readonly #candidateEls = new Map<string, Element>();
  #nextRef = 1;
  #nextCandidate = 1;

  readonly #doc: Document;

  constructor(doc: Document) {
    this.#doc = doc;
  }

  /** Candidatos descritos para `ArticleDetector` (palabras sin los excluidos por RN-02). */
  candidates(explicitId?: string): ArticleCandidate[] {
    this.#candidateEls.clear();
    const out: ArticleCandidate[] = [];
    const els = Array.from(this.#doc.querySelectorAll(CANDIDATE_SELECTOR));
    if (explicitId) {
      const explicit = this.#doc.getElementById(explicitId);
      if (explicit && !els.includes(explicit)) els.push(explicit);
    }
    for (const el of els) {
      const isExplicit = explicitId !== undefined && el.id === explicitId;
      const candidate = this.#describeCandidate(el, isExplicit);
      if (candidate) out.push(candidate);
    }
    return out;
  }

  selectByCss(selector: string): ArticleCandidate | undefined {
    this.#candidateEls.clear();
    let el: Element | null;
    try {
      el = this.#doc.querySelector(selector);
    } catch (error) {
      if (!(error instanceof DOMException) || error.name !== 'SyntaxError') throw error;
      throw new DomainValidationError('AV_INVALID_OPTION', 'Selector CSS inválido', {
        details: { name: 'target', reason: 'Selector CSS inválido', value: selector },
        recoverable: true,
      });
    }
    return el ? this.#describeCandidate(el, true) : undefined;
  }

  #describeCandidate(el: Element, isExplicit: boolean): ArticleCandidate | undefined {
    const excluded = this.#isExcludedOrInside(el);
    const raw = excluded ? [] : this.#collect(el);
    const words = wordCount(raw);
    if (words === 0 && !isExplicit) return undefined;
    const id = el.id && !this.#candidateEls.has(el.id) ? el.id : `av-c${this.#nextCandidate++}`;
    this.#candidateEls.set(id, el);
    return {
      id,
      tag: el.tagName.toLowerCase(),
      wordCount: words,
      linkWordCount: raw.reduce((n, b) => n + b.linkWords, 0),
      paragraphCount: raw.filter((b) => b.role === 'paragraph').length,
      isArticleBody: el.getAttribute('itemprop') === 'articleBody',
      excluded,
    };
  }

  /** Extrae los bloques legibles del candidato descrito. */
  extract(candidateId: string): ExtractedArticle | undefined {
    const el = this.#candidateEls.get(candidateId);
    if (!el) return undefined;
    const raw = this.#collect(el);
    const blocks: ContentBlock[] = raw.map((b) => ({
      ref: this.#refFor(b.el),
      role: b.role,
      text: b.text,
    }));
    const heading = blocks.find((b) => b.role === 'heading');
    const title = heading?.text ?? (this.#doc.title.trim() || undefined);
    const language = this.#doc.documentElement.getAttribute('lang')?.trim() || undefined;
    return {
      ...(title !== undefined ? { title } : {}),
      ...(language !== undefined ? { language } : {}),
      blocks,
      wordCount: wordCount(raw),
    };
  }

  /** Vuelve al nodo de un bloque, o `undefined` si ya no está en el documento. */
  resolve(ref: BlockRef): Element | undefined {
    const el = this.#refs.get(ref)?.deref();
    return el?.isConnected ? el : undefined;
  }

  /** Conserva los l?mites de bloque y las exclusiones durante el resaltado. */
  isInline(el: Element): boolean {
    return !BLOCK_TAGS.test(el.tagName.toLowerCase()) && !this.#isExcluded(el);
  }

  #refFor(el: Element): BlockRef {
    const known = this.#refOf.get(el);
    if (known) return known;
    const ref: BlockRef = `av-b${this.#nextRef++}`;
    this.#refOf.set(el, ref);
    this.#refs.set(ref, new WeakRef(el));
    return ref;
  }

  /** RN-02 sobre un elemento (sin mirar a sus ancestros). */
  #isExcluded(el: Element): boolean {
    const tag = el.tagName.toLowerCase();
    if (EXCLUDED_TAGS.test(tag)) return true;
    // `code` en bloque: fuera de un texto corrido.
    if (tag === 'code' && !this.#isTextBlock(el.parentElement)) return true;
    if (el.matches('[hidden],[data-av-skip],[aria-hidden="true"]')) return true;
    return (
      EXCLUDED_ROLES.test(el.getAttribute('role') ?? '') ||
      this.#looksLikeAd(el) ||
      this.#isInvisible(el)
    );
  }

  #isTextBlock(el: Element | null): boolean {
    return /^(?:p|li|td|blockquote|h[1-6])$/.test(el?.tagName.toLowerCase() ?? '');
  }

  #looksLikeAd(el: Element): boolean {
    if (el.getAttributeNames().some((name) => /^data-ad(-|$)/.test(name))) return true;
    const tokens = `${el.getAttribute('class') ?? ''} ${el.id}`.toLowerCase().split(/[^a-z0-9]+/);
    return tokens.some((token) => AD_TOKENS.test(token));
  }

  #isInvisible(el: Element): boolean {
    const view = this.#doc.defaultView;
    if (!view) return false;
    try {
      const style = view.getComputedStyle(el);
      return (
        style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse'
      );
    } catch {
      return false;
    }
  }

  #isExcludedOrInside(el: Element): boolean {
    for (let cur: Element | null = el; cur; cur = cur.parentElement) {
      if (this.#isExcluded(cur)) return true;
    }
    return false;
  }

  /** Bloques de lectura de `root` en orden de documento. */
  #collect(root: Element): RawBlock[] {
    const out: RawBlock[] = [];
    this.#walk(root, 'paragraph', out);
    return out;
  }

  #walk(el: Element, inherited: BlockRole, out: RawBlock[]): void {
    const role = roleOf(el.tagName.toLowerCase(), inherited);
    let text = '';
    let linkWords = 0;

    const flush = (): void => {
      const clean = text.replace(/\s+/g, ' ').trim();
      if (clean) {
        const words = countWords(clean);
        out.push({ el, role, text: clean, words, linkWords: Math.min(linkWords, words) });
      }
      text = '';
      linkWords = 0;
    };

    const inline = (node: Node, inLink: boolean): void => {
      if (node.nodeType === 3) {
        const t = node.textContent ?? '';
        text += t;
        if (inLink) linkWords += countWords(t);
        return;
      }
      if (node.nodeType !== 1) return;
      const child = node as Element;
      if (this.#isExcluded(child)) return;
      const tag = child.tagName.toLowerCase();
      if (BLOCK_TAGS.test(tag)) {
        flush();
        this.#walk(child, role === 'heading' || role === 'list-item' ? 'paragraph' : role, out);
        return;
      }
      if (tag === 'br') {
        text += ' ';
        return;
      }
      for (const c of Array.from(child.childNodes)) inline(c, inLink || tag === 'a');
    };

    for (const c of Array.from(el.childNodes)) inline(c, el.tagName.toLowerCase() === 'a');
    flush();
  }
}
