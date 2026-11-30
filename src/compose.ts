// Composición: une la UI con los adaptadores reales (ui no importa infrastructure).
import { BrowserDeviceCapabilities } from './infrastructure/device/BrowserDeviceCapabilities.js';
import { createHttpServerProbe } from './infrastructure/net/HttpServerProbe.js';
import { browserAdapters } from './ui/browser-adapters.js';
import { ArticleVoiceElement } from './ui/ArticleVoiceElement.js';

/** Elemento con probe HTTP, capacidades, DOM, motores y audio reales. */
export class ComposedArticleVoiceElement extends ArticleVoiceElement {
  protected override readonly mossBrowserAvailable = false;
  override probe = createHttpServerProbe();
  override capabilities = new BrowserDeviceCapabilities();

  constructor() {
    super();
    browserAdapters.set(this, {
      playback: () => import('./playback-adapters.js'),
      content: async () => {
        const { createContentAdapters } = await import('./content-adapters.js');
        return createContentAdapters(this.ownerDocument);
      },
    });
  }
}

/** Registra `<article-voice>` (o `tagName`) si el nombre está libre. */
export function defineArticleVoice(
  tagName = 'article-voice',
  registry: CustomElementRegistry = customElements,
): void {
  if (!registry.get(tagName)) registry.define(tagName, ComposedArticleVoiceElement);
}
