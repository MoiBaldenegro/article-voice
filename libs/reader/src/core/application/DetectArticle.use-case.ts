// CU-01: detectar el artículo (RN-01, RN-03, RN-04, RN-10, RN-12) y estimar su duración.

import { Article, DEFAULT_WPM, MAX_ARTICLE_CHARS } from '../domain/Article.js';
import { ArticleDetector, type DetectionRule } from '../domain/ArticleDetector.js';
import { DomainValidationError, ResourceNotFoundError } from '../domain/exceptions/errors.js';
import type { ArticleSource } from '../domain/outbound/ArticleSource.port.js';
import { Language } from '../domain/value-objects/Language.js';
import { MinWords } from '../domain/value-objects/MinWords.js';
import { PlaybackRate } from '../domain/value-objects/PlaybackRate.js';

export interface DetectArticleInput {
  /** ID explícito (`for`), con prioridad sobre `target`. */
  readonly explicitId?: string;
  /** Selector CSS explícito, usado cuando no se indica un ID. */
  readonly target?: string;
  readonly minWords?: MinWords;
  /** Opción `lang`: manda sobre el idioma de la página (RN-10). */
  readonly language?: string;
  readonly rate?: PlaybackRate;
  readonly wpm?: number;
  readonly maxChars?: number;
}

export interface DetectArticleOutput {
  readonly article: Article;
  readonly rule: DetectionRule;
  readonly estimatedDurationMs: number;
  /** Aviso AV_INPUT_TOO_LARGE (RN-12): no bloquea. */
  readonly warnings: readonly 'AV_INPUT_TOO_LARGE'[];
}

export const DEFAULT_MIN_WORDS = 120;

export class DetectArticle {
  readonly #source: ArticleSource;
  readonly #detector: ArticleDetector;

  constructor(source: ArticleSource, detector: ArticleDetector = new ArticleDetector()) {
    this.#source = source;
    this.#detector = detector;
  }

  execute(input: DetectArticleInput = {}): DetectArticleOutput {
    const minWords = input.minWords ?? MinWords.of(DEFAULT_MIN_WORDS);
    const target = input.explicitId === undefined ? input.target : undefined;
    const selected = target === undefined ? undefined : this.#source.selectByCss?.(target);
    const candidates =
      target === undefined ? this.#source.candidates(input.explicitId) : selected ? [selected] : [];
    const explicitId = selected?.id ?? input.explicitId;
    const result = this.#detector.detect({
      candidates,
      minWords,
      ...(explicitId !== undefined ? { explicitId } : {}),
    });
    if (!result.ok) {
      if (result.code === 'AV_ARTICLE_NOT_FOUND') {
        throw new ResourceNotFoundError(result.code, 'No se encontró el artículo', {
          recoverable: true,
          details: target === undefined ? { explicitId: input.explicitId } : { target },
        });
      }
      throw new DomainValidationError(result.code, 'El artículo es demasiado corto', {
        details: { minWords: minWords.value },
      });
    }

    const extracted = this.#source.extract(result.candidate.id);
    if (!extracted) {
      throw new ResourceNotFoundError('AV_ARTICLE_NOT_FOUND', 'No se pudo extraer el artículo', {
        recoverable: true,
        details: { candidate: result.candidate.id },
      });
    }

    const language = Language.from(input.language ?? extracted.language ?? '');
    const { blocks, truncated } = Article.truncate(
      extracted.blocks,
      input.maxChars ?? MAX_ARTICLE_CHARS,
    );
    const article = new Article({
      ...(extracted.title !== undefined ? { title: extracted.title } : {}),
      language,
      blocks,
      truncated,
    });
    return {
      article,
      rule: result.rule,
      estimatedDurationMs: article.estimatedDuration(
        input.rate ?? PlaybackRate.DEFAULT,
        input.wpm ?? DEFAULT_WPM,
      ),
      warnings: truncated ? ['AV_INPUT_TOO_LARGE'] : [],
    };
  }
}
