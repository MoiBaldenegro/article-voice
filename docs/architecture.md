# Arquitectura

Estado de `main` tras el #98 (`c32655d`), revisado en #97 (2026-12-01). El diseño de referencia está en el
[SAD](03-arquitectura/sad.md), los [ADRs](03-arquitectura/adr/README.md) y la
[arquitectura interna](05-estandares/arquitectura-interna.md).

## Componentes

- **Núcleo hexagonal.** Detecta y segmenta artículos, normaliza texto en es/en, estima la duración,
  selecciona el motor y coordina la narración, la síntesis anticipada y el cursor. Define los puertos
  que implementan los adaptadores. El dominio funciona sin DOM. Ante un fallo de síntesis, incluso
  en pausa, la sesión libera el registro y conserva el error y el cursor para reintentar con Play.
- **Elemento web.** `<article-voice>` registra sus controles en Shadow DOM. Expone atributos, métodos
  y eventos, presenta mensajes en es/en y conecta resaltado, preferencias de voz y velocidad
  persistidas en `localStorage` y controles de Media Session. El controlador diferido muestra
  la posición y `progress.remainingMs` como tiempo aproximado en formato `m:ss` durante la
  reproducción y la pausa (#87). Antes de Play, el botón muestra la estimación de
  `article.durationMs` redondeada hacia arriba a minutos (#90). Durante la reproducción y la pausa,
  Anterior y Siguiente invocan `previous()` y `next()`, que también usa Media Session (#89).
  Cada elemento tiene su registro de
  narración. El turno de reproducción se coordina por documento: al iniciar o reanudar un lector,
  se pausa el anterior con su cursor y se transfieren los controles de Media Session (#76).
- **Adaptadores de navegador.** `DomArticleSource` lee la página y permite elegir el artículo por ID
  (`for`) o selector CSS (`target`). `HighlightApiHighlighter` usa CSS Custom Highlight con rangos
  resueltos a partir de referencias y offsets de los bloques extraídos. Desde #92, cada referencia
  identifica el contenedor y el tramo delimitado por bloques anidados. La resolución normaliza el
  texto del tramo y devuelve varios rangos cuando cruza nodos excluidos por el mismo clasificador
  que usa la extracción (#94). El resaltado conserva el HTML del artículo.
  `WebAudioOutput` reproduce PCM mediante AudioWorklet. Play carga `playbackProcessor.js`
  desde el directorio del paquete antes de iniciar la síntesis. Si falla la carga, el lector
  libera la salida y el motor y emite `AV_AUDIO_BLOCKED`. Play vuelve a preparar la salida (#96).
  El sondeo HTTP se ejecuta
  al elegir motor. La detección DOM se incluye en la entrada y se ejecuta al montar el lector.
  Play carga el controlador de reproducción y las fábricas de motores, resaltado y salida de audio.
  Antes de registrar la sesión, el controlador prepara el motor y consulta las voces de MOSS.
  Detener o retirar el lector durante esa espera cancela la preparación con `AbortController`,
  libera el motor y vuelve a `idle`. La continuación comprueba su señal antes de iniciar la sesión
  (#85).
- **Motores.** `auto` selecciona `moss-server` si responde el servidor configurado y emplea
  `web-speech` como respaldo según la configuración. La sesión también puede activar el respaldo
  ante `AV_SERVER_ERROR` antes del primer fragmento PCM. `MossServerEngine` solicita PCM en streaming
  a `POST /v1/audio/speech` y descubre IDs en `GET /v1/audio/voices`. Cada POST tiene 10 s para
  recibir la primera muestra PCM completa y 10 s en cada espera posterior de más PCM. Una muestra
  completa renueva el plazo. Un vencimiento produce `AV_SERVER_ERROR`. Detener o saltar de segmento
  cancela la solicitud con `AV_ABORTED`. El descubrimiento tiene su propio plazo.
  Web Speech habla con voces locales de `speechSynthesis` y entrega un fragmento de silencio al
  terminar la locución para avanzar el cursor. La sesión pausa y reanuda la locución nativa.
  Si otro lector toma la cola de síntesis del navegador, se cancela la locución anterior y se
  vuelve a hablar ese segmento cuando recupera el turno. Web Speech aplica la velocidad vigente a
  cada locución, así que un cambio durante la sesión afecta a la siguiente sin reiniciarla.
  MOSS la envía en el POST y la aplica también en la salida PCM. Aplicar la velocidad de MOSS una
  sola vez sigue registrado en el [backlog](backlog.md).
  El runtime experimental de MOSS en navegador vive en `spikes/`. Cuando se solicita en el
  elemento distribuido, este informa el uso de Web Speech si puede activar el respaldo, o emite
  `AV_ENGINE_UNAVAILABLE` con `fallback="none"`.

## Stack y estructura

Node.js ≥22 y pnpm 10 para desarrollo. TypeScript estricto, ESM y Web Components sin dependencias de
runtime. tsup genera `dist/index.js`, `dist/index.d.ts`, dos módulos ESM diferidos y el procesador
de audio `dist/playbackProcessor.js`. Importar
`index.js` registra el elemento de forma síncrona donde existe Custom Elements y exporta la API del
núcleo. Los módulos diferidos reutilizan esa API desde `./index.js`. npm y CDN deben servir todos
los módulos desde el mismo directorio de `dist/`.
Jest/ts-jest cubre unidades y contratos, Playwright con Chromium cubre integraciones en navegador,
y ESLint, Prettier, API Extractor, publint, ATTW y size-limit verifican código y paquete.

| Ruta | Responsabilidad |
| --- | --- |
| `libs/reader/src/core/{domain,application}/` | Dominio, puertos y casos de uso. |
| `libs/reader/src/index.ts`, `core-api.ts` | Entrada ESM con autorregistro del elemento y exportaciones del núcleo. |
| `src/ui/`, `src/compose.ts` | Elemento, traducciones, preferencias y composición. La UI consume el núcleo por su API. |
| `src/ui/Playback.ts`, `src/playback-adapters.ts` | Entradas diferidas para coordinar la reproducción y crear los adaptadores del navegador. |
| `src/infrastructure/` | Adaptadores de DOM, audio, red, dispositivo y síntesis. |
| `test/`, `etc/article-voice.api.md` | Pruebas de navegador y referencia versionada de la API pública. |
| `examples/`, `scripts/moss-e2e/` | Ejemplos HTML/React/Astro, servidor de referencia y prueba con MOSS real. |
| `docs/04-diseno/ui/landing/`, `scripts/build-landing.sh` | Fuente y construcción de la demo estática. |
| `spikes/t000-moss-browser/` | Prototipo con ONNX Runtime Web y mediciones del motor en navegador. |
| `.github/workflows/`, `scripts/publish.cjs` | CI, Release con Changesets y publicación automática con npm Trusted Publishing, Nightly opt-in y Pages. |

## Cómo correr y probar

```sh
pnpm install --frozen-lockfile
pnpm verify
pnpm build
pnpm exec playwright install chromium
pnpm test:package
pnpm test:e2e
pnpm test:a11y
pnpm test:audio
pnpm test:landing
```

`pnpm verify` ejecuta TypeScript, ESLint, Prettier y Jest. `pnpm test:package` construye y prueba el
paquete en HTML y con Vite. Ejecuta `pnpm test:examples` para levantar React y Astro y
`pnpm api:check`, `pnpm package:lint`, `pnpm size` y `pnpm size:esm` para verificar la distribución.
CI ejecuta `pnpm size:esm` y `pnpm test:package`. El primer comando controla los imports estáticos
de `dist/index.js` y el segundo registra los módulos solicitados en Chromium hasta
`article-voice:ready`. Ambos aplican el límite de 15 000 B min+gzip.
En #96, la entrada y el lector hasta `ready` midieron 14 999 B min+gzip.
El [informe de rendimiento](06-calidad/rendimiento.md#lector-montado-hasta-ready-83) detalla la
medición y los módulos diferidos. Jest excluye `temp/` del descubrimiento de suites.

Para usar el componente en una página, sigue la instalación y el snippet del [README](../README.md).
Para sintetizar con un servidor propio, sigue la [guía de moss-server](07-operacion/moss-server.md),
que incluye el arranque del servidor y las dependencias de `pnpm test:moss-real`. La demo estática
se genera con `sh scripts/build-landing.sh _site`; se abre `_site/index.html` en el navegador.

Release se ejecuta en `main`, guarda el tarball tras comprobar que npm puede instalarlo y Node puede
importarlo, y usa `scripts/publish.cjs` para publicar las versiones ausentes con npm y OIDC. El
publicador tiene pruebas propias con `node --test scripts/publish.test.cjs`. Pages se activa tras un
Release exitoso o manualmente, verifica en jsDelivr el módulo fijado en el snippet y prueba la URL
publicada después del despliegue. Desde #98, el despliegue se reintenta hasta tres veces sin volver a subir el artefacto para tolerar el fallo intermitente de GitHub al listar el artefacto recién subido. Consulta el [pipeline de CI/CD](07-operacion/ci-cd.md), el
[runbook de publicación](07-operacion/runbooks.md) y el [estado de la entrega](backlog.md).
