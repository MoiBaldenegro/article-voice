import type { ArticleCandidate } from '../ArticleDetector.js';
import type { BlockRef } from '../Segment.js';

export type BlockRole = 'heading' | 'paragraph' | 'list-item' | 'quote';

export interface ContentBlock {
  readonly ref: BlockRef;
  readonly role: BlockRole;
  readonly text: string;
}

export interface ExtractedArticle {
  readonly title?: string;
  /** Idioma del artículo, de su ancestro más cercano o de html (sin normalizar). */
  readonly language?: string;
  readonly blocks: readonly ContentBlock[];
  readonly wordCount: number;
}

/** Puerto de entrada de contenido; lo implementa DomArticleSource. */
export interface ArticleSource {
  /** Candidatos descritos para `ArticleDetector`. */
  candidates(explicitId?: string): ArticleCandidate[];
  /** Primer candidato que coincide con el selector CSS, si la fuente admite selectores. */
  selectByCss?(selector: string): ArticleCandidate | undefined;
  /** Bloques legibles del candidato (llamar tras obtenerlo de la fuente). */
  extract(candidateId: string): ExtractedArticle | undefined;
}
