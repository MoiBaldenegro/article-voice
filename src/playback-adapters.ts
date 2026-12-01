import type { DomArticleSource } from './infrastructure/dom/DomArticleSource.js';
import { HighlightApiHighlighter } from './infrastructure/dom/HighlightApiHighlighter.js';
import { rangeOf } from './infrastructure/dom/rangeOf.js';
import { WebAudioOutput } from './infrastructure/audio/WebAudioOutput.js';
import { playbackProcessorUrl } from './infrastructure/audio/playbackProcessorUrl.js';
import { MossServerEngine } from './infrastructure/engines/MossServerEngine.js';
import { WebSpeechEngine } from './infrastructure/engines/WebSpeechEngine.js';
import { ResourceNotFoundError, type SpeechEngine } from '../libs/reader/src/core-api.js';
import type { EngineRequest } from './ui/ArticleVoiceElement.js';

function createEngine(request: EngineRequest): SpeechEngine {
  if (request.kind === 'moss-server' && request.serverUrl) {
    return new MossServerEngine({
      serverUrl: request.serverUrl,
      speed: request.rate,
      discoverVoices: true,
    });
  }
  if (request.kind === 'web-speech') {
    return new WebSpeechEngine({ language: request.language, rate: request.rate });
  }
  throw new ResourceNotFoundError('AV_ENGINE_UNAVAILABLE', `Motor no disponible: ${request.kind}`);
}

export function createPlaybackAdapters(source: DomArticleSource | undefined, doc: Document) {
  return {
    createEngine,
    createAudioOutput: () => new WebAudioOutput(playbackProcessorUrl),
    createHighlighter: () =>
      source && new HighlightApiHighlighter({ rangeOf: (span) => rangeOf(source, span) }, doc),
  };
}
