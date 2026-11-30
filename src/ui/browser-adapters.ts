import type { ArticleSource, SegmentHighlighter } from '../../libs/reader/src/core-api.js';
import type { ArticleVoiceElement } from './ArticleVoiceElement.js';

export interface PlaybackAdapters {
  createEngine: NonNullable<ArticleVoiceElement['createEngine']>;
  createAudioOutput: NonNullable<ArticleVoiceElement['createAudioOutput']>;
}

interface BrowserAdapters {
  content(): Promise<{ articleSource: ArticleSource; highlighter: SegmentHighlighter }>;
  playback(): Promise<PlaybackAdapters>;
}

export const browserAdapters = new WeakMap<ArticleVoiceElement, BrowserAdapters>();
