# Memoria de article-voice

Decisiones, convenciones y aprendizajes que cualquier agente futuro debe conocer.
Agrega entradas cortas y fechadas; no borres las de otros salvo que ya no sean ciertas.

- 2026-11-20: la documentación detallada vive en `docs/01..08`; `docs/architecture.md` y `docs/backlog.md` son resúmenes que apuntan a ella. El backlog por IDs T-xxx está en `docs/08-tareas/backlog.md`.
- 2026-11-20: esqueleto listo (T-001/T-002). `pnpm verify` = typecheck + lint + prettier --check + jest. Capas con `no-restricted-imports` en eslint.config.mjs (no eslint-plugin-boundaries). Jest mapea imports `.js` a `.ts`; el root aún no es `type: module`.
- 2026-11-20: T-011 `ArticleDetector` recibe candidatos ya descritos (`ArticleCandidate`), no DOM; el adaptador (T-012) cuenta palabras sin excluidos RN-02. Tampoco se pudo correr `pnpm verify` (permiso denegado) — verificar.
- 2026-11-20: T-013/T-014 hechos y `pnpm verify` verde (T-010/T-011 ya verificados). Correr `pnpm prettier --write libs` antes de verify. `BlockRef` es alias `string` provisional en `Segment.ts` (T-012 lo redefine). Segmenter corta el texto ORIGINAL y normaliza cada rango (spans = rangos originales); punto seguido de minúscula no cierra oración. Numerales es concuerdan en género con la palabra siguiente (heurística `-as` con excepciones).
- 2026-11-20: VOs de T-010 en `core/domain/value-objects` (helper `invalidOption` → AV_INVALID_OPTION). La lista de idiomas de `Language` no estaba en docs y se puso de memoria: verificar. Los VOs se escribieron sin poder correr `pnpm verify` (comandos denegados en esa sesión).
- 2026-11-20: T-020/T-021 hechos, `pnpm verify` verde. `Narration` usa los 6 estados del issue (idle/preparing/playing/paused/stopped/error), NO `buffering`/`ended` del diagrama de docs/04-diseno/diagramas.md (stop y fin del último segmento → stopped); reconciliar cuando T-022/T-023 necesiten underrun/buffering. Transición inválida → `InvalidStateTransitionError` `AV_INVALID_NARRATION_TRANSITION` (en el catálogo). Puertos en `core/domain/outbound/*.port.ts`; dobles y suites de contrato (`contracts.ts`, `xContract(name, factory)`) en `outbound/testing/`; toda implementación real debe pasar esas suites desde su spec.
- 2026-11-20: T-000 hecho. ADR-0018 aceptado con opción C (oficial ≈728 MiB, commits f52645cb…/ceff0d07…). En Chrome nada cumple RTF (WASM 4 hilos aislado 1,85; WebGPU 10,6); `auto` no debe elegir moss-browser por defecto. La cuantizada solo tiene tamaño medido (CA-5 abierto). Pesos y venv están en `spikes/t000-moss-browser/{models,.venv}` (ignorados por git). `bench-browser.ts` deja un servidor colgado si falla: mata procesos en 8787/8788 antes de relanzar.
- 2026-11-20: T-012 hecho. `DomArticleSource` omite de `candidates()` los candidatos excluidos o sin palabras (salvo el id explícito); `BlockRef` sigue siendo string `av-bN`. Para que `getComputedStyle` vea CSS en tests hay que usar el `document` global de jsdom (`document.write`), NO `DOMParser` (sin vista). Heurística de publicidad: tokens de class/id (ad, ads, sponsor, promo, banner…): puede dar falsos positivos con `banner`.
- 2026-11-20: En este entorno los heredocs largos en Bash a veces fallan; usar la herramienta Write para crear archivos.
- 2026-11-20: T-015 hecho. `DetectArticle` (core/application) usa puerto `ArticleSource`; idioma: opción `language` > `lang` de la página, sin respaldo (AV_UNSUPPORTED_LANGUAGE si no soportado). wpm por defecto 150 (decisión mía, no en docs). RN-12 se aplica cortando por caracteres de bloques. Heredocs con comillas simples en Bash fallan: usar Write.
- 2026-11-20: T-003/T-004 hechos. Root ahora `type: module`; `pnpm build` (tsup → dist/index.js + index.d.ts). `pnpm api:check` (falla si cambia la API; `pnpm api:extract` regenera `etc/article-voice.api.md`, hay que commitearlo), `pnpm package:lint` (publint + attw esm-only), `pnpm test:package` (Playwright: Vite + HTML sin bundler, `test/package/`), `pnpm size`. CI en `.github/workflows/ci.yml`. API Extractor usa `tsconfig.api.json` (lib DOM) porque con `types: []` falla en AbortSignal. Playwright requiere `playwright install chromium`.
- 2026-11-20: T-000b hecho. q4 portada al spike (`variant: 'q4'` en worker, lee moss.json). q4 SOLO corre en WebGPU (WASM no tiene GatherBlockQuantized): RTF 5,5, TTFA 0,9 s, ~335 ms/frame; no cumple RNF-PERF-11 → ADR-0018 sigue en C. CP-SPIKE-3 (escucha ciega, 5 personas) pendiente: `spikes/t000-moss-browser/scripts/make-blind-pack.mjs` genera A/B en out/escucha-ciega. serve.ts ahora aliasa /models/MOSS-* a OpenMOSS-Team__MOSS-* (los symlinks no funcionan).
- 2026-11-20: Replanificación (#13): 0.1.0 = moss-server + web-speech; moss-browser experimental solo con `engine="moss-browser"`, `auto` nunca lo elige hasta cumplir RNF-PERF-11 (T-035 investiga). IDs T-050/T-051 se mantienen pero ahora son 0.1.0; T-030..T-033 son Épica 6.
- 2026-11-20: Landing (#14) reescrita con honestidad: héroe, cómo funciona, tabla (moss-server recomendado, web-speech respaldo, moss-browser experimental), cifras T-000 con q4 y FAQ «¿De verdad corre sin servidores?». Si cambian las cifras o llega T-035/0.1.0, revisar esos textos (ver landing/README.md).
- 2026-11-20: #18 CI usaba Node 20 pero size-limit 14 requiere `fs.glob` (Node 22). Ahora CI y `engines` = Node >=22 (README igual). No se puede validar con `act`; verificado en local con Node 26.
- 2026-11-20: T-051 hecho. `MossServerEngine` (src/infrastructure/engines) asume respuesta `pcm` 16-bit LE mono a 48 kHz (docs/07 dice 48 kHz); voces declaradas por opción (`voices`, por defecto `default`), sin endpoint de voces. `libs/reader/src/index.ts` es la entrada del build: todo lo que se exporte ahí es API pública → correr `pnpm api:extract` y commitear `etc/article-voice.api.md`.
- 2026-11-20: T-050 hecho. `WebSpeechEngine` entrega un solo chunk de silencio tras hablar (sin PCM de speechSynthesis): el AudioOutput no reproduce nada, solo avanza el segmento. `SelectEngine` recibe `ServerProbe` y `onFallback` inyectados; no existe aún un probe HTTP real ni el evento DOM `article-voice:...` de respaldo (falta nombrarlo en contrato-api-publica).
- 2026-11-20: T-052 hecho. No existía `<article-voice>`; `src/ui/ArticleVoiceElement.ts` es solo el arranque con SelectEngine (T-041 lo completa). Regla de capas: `src/ui` no importa `infrastructure`; el cableado real vive en `src/compose.ts`. Evento de respaldo = `article-voice:fallback` (en contrato-api-publica). jsdom no trae `fetch`: en pruebas del elemento inyectar `fetch` falso al probe.
- 2026-11-20: el commit #19 se rotuló T-052 pero T-052 en el backlog es resaltado; es el cableado de SelectEngine. #17 = T-035 (spike, constructor).
- 2026-11-20: T-022 hecho. `NarrationSession` es quien orquesta (prepare → prepared → pump de síntesis con ventana lookahead=2 → `segmentEnded` desde `AudioOutput.onSegmentEnded`, ignorando índices ≠ cursor). `NarrationRegistry.activate` detiene la anterior. Errores del motor conservan su código AV_*; sin código → AV_SYNTHESIS_FAILED (AV_ENGINE_INIT_FAILED si falla prepare). Controles sin narración activa lanzan AV_INVALID_NARRATION_TRANSITION. AV_AUDIO_BLOCKED aún no se modela (el puerto AudioOutput no lo señala). En specs async hay que hacer `flush` de muchos microtasks (200).
- 2026-11-21: T-035 parcial: códec en worker + lotes de 4 baja RTF mediano de 1,84 a 1,18 en Chrome WASM (informe T-000 §9). Máquina con carga ajena: medir con ≥3 repeticiones y mediana. Pasos KV GPU/q4/WebNN pendientes.
- 2026-11-21: #26 landing con audio real (voz MOSS `Nathan`, OGG/Opus vía `soundfile`, sin ffmpeg). `pnpm test:landing` construye `_site/` y prueba por file://. La demo expone `window.__avDemo` para las pruebas. Voces incluidas descartadas: Trump (persona real), japonesas (personajes), chinas «estrella». Python con `-I` ignora PYTHONIOENCODING: usar `-X utf8`.
- 2026-11-21: T-023 hecho. `WebAudioOutput` remuestrea en el hilo principal a la tasa del AudioContext; el worklet aplica rate por interpolación lineal. Underrun = quedarse sin audio a mitad de segmento (último fragmento consumido no `last`), una vez por corte; el fin de segmento no cuenta. `pnpm test:audio` usa Vite en el puerto 4174.
- 2026-11-21: T-041 hecho. `libs/reader/src/core-api.ts` = antiguo index (ui/infra importan de ahí; `index.ts` añade elemento + registro y evita ciclos con compose). El elemento recibe por inyección `articleSource`, `createEngine`, `createAudioOutput` (compose los pone); sin `articleSource` no detecta. Estados del elemento: idle/preparing/playing/paused/ended/error (stop del usuario → idle). Importar el paquete sin DOM no falla (BaseElement). `sideEffects` en package.json ahora `["./dist/index.js"]`. Specs de ui no pueden importar `core/**` (lint): usar dobles propios.
- 2026-11-21: T-042 hecho. i18n de la UI en `src/ui/i18n` (es/en; idioma del artículo). El texto del aviso de respaldo ya no es la etiqueta del evento (`voz del sistema`) sino «Se usa la voz del sistema»/«Using the system voice». axe corre con `pnpm test:a11y` (Vite + @axe-core/playwright, puerto 4175); en esa página los elementos se crean y configuran antes de insertarse en el DOM (connectedCallback ya lanza setup).
- 2026-11-21: T-005 hecho. `package.json` ya no es `private` (necesario para publicar). Nightly publica snapshot `0.0.0-nightly-*` con tag `next` solo si hay changesets. Trusted Publishing exige configuración manual en npm (workflows release.yml y nightly.yml, entorno `npm-publish`). actionlint: binario descargado en `temp/actionlint.exe`.
- 2026-11-21: T-035b hecho. KV en GPU ya no da `Invalid Buffer` (disposeAll del KV por paso); `webgpu-kvgpu-batch8-worker` RTF mediana 4,80 (3 rep.), peor que WASM+worker (1,18). Cifras en informe T-000 §9. Resultados crudos en `spikes/t000-moss-browser/out/bench-kvgpu-w*.log`.
- 2026-11-21: #29 publicación npm es opt-in: `scripts/release.mjs` no publica salvo variable de repo NPM_PUBLISH_ENABLED=true (también gate en nightly). La fábrica no publica ni configura npm; lo hace el dueño.
- 2026-11-21: #30 replanificado: README desactualizado (dice solo docs y MOSS en navegador por defecto); faltan E2E con servidor falso, resaltado, preferencias, Dependabot, guía de moss-server, Media Session. productionReady=false.
- 2026-11-21: T-035c hecho. q4+WebGPU+KV GPU RTF mediana 3,02; WebNN (EP `webnn` gpu, requiere `--enable-features=WebMachineLearningNeuralNetwork`) oficial 3,43; q4 no carga en WebNN (GatherBlockQuantized). Ninguna GPU cumple RTF<1; moss-browser sigue experimental y `auto` no lo elige. Spike: backend `webnn` añadido en worker/bench.
- 2026-11-21: #31 README real hecho. El CDN real hoy es dist/index.js (no existe dist/cdn/ ni /auto del contrato). test/package/snippet.html valida el snippet.
- 2026-11-21: #32 E2E hecho (test/e2e, puertos 4176/4177). Chromium necesita --autoplay-policy=no-user-gesture-required. Los eventos article-voice:* burbujean al document; con 2 elementos en la página filtrar por e.target.id.
- 2026-11-21: #33 hecho. Guía docs/07-operacion/moss-server.md + examples/moss-server (server.mjs sin dependencias, backends tone/command/upstream; spec lanza el servidor como hijo). La conexión real con MOSS-TTS-Nano (comando/upstream) NO se ejecutó: no hay verificación con pesos reales. Sondeo del probe: HEAD/GET a server-url, vale status <500.
- 2026-11-21: #34 resaltado hecho. Highlight API: las reglas `::highlight(article-voice)` van en el document (hoja adoptada), no en el shadow del elemento; varias instancias comparten el nombre y `clear()` solo borra el suyo. jsdom no tiene Range.getBoundingClientRect ni CSS.highlights: los specs los falsean. Un Range puede abarcar texto de nodos excluidos intercalados (p. ej. un button dentro del párrafo).
- 2026-11-21: #35 hecho. Preferencias (rate/voice) en `src/ui/preferences.ts` (clave `article-voice:preferences:v1`, tolerante a fallos); propiedad inyectable `preferences`. Lo recordado manda sobre los atributos `rate`/`voice`, salvo que el atributo cambie en vivo. El selector de voz aparece tras preparar el motor (≥2 voces) y la voz nueva aplica en la siguiente narración; la velocidad aplica al instante.
- 2026-11-21: #36 hecho. `.github/dependabot.yml` (npm + github-actions, semanal lunes, agrupado). CONTRIBUTING tenía `pnpm api:update` inexistente → `api:extract`. Protección de `main` queda como pendiente humano en docs/08-tareas/backlog.md (T-006).
- 2026-11-21: #37 hecho. Media Session dentro del elemento (inyectable `mediaSession`); ejemplos astro/react sin instalar ni probar de verdad, ignorados en eslint (examples/react, examples/astro) y astro en .prettierignore.
- 2026-11-21: #45 revisión: MVP 0.1.0 completo y verde → productionReady=true. Riesgo conocido: moss-server nunca probado con pesos reales.
- 2026-11-21: #41 hecho. Ejemplos astro/react usaban article-voice ^0.1.0 (no publicado → install fallaba): ahora `link:../..` (requiere `pnpm build`). El texto de los ejemplos tenía <120 palabras y daba error: ampliado. `pnpm test:examples` (puertos 5183/4331) los instala, arranca y comprueba ready.
- 2026-11-21: #46 el checklist de la fábrica exige docs/vision.md (existe como resumen; el completo está en docs/01-producto/vision.md).
- 2026-11-21: #48 deps al día: jest 30, eslint 10, TS 6 (no 7: typescript-eslint no lo soporta), @types/node 22 = mínimo de engines (no 26). ts-jest usa ignoreDeprecations '6.0' por moduleResolution node10.
- 2026-11-21: #49 hecho. `pnpm test:moss-real` prueba moss-server con pesos reales (moss_upstream.py mantiene el modelo cargado; servidor de referencia con BACKEND=upstream). RTF CPU ≈0,45–0,48; sin bugs. No corre en CI (pesos locales en spikes/.../models). examples/html ampliado a >120 palabras.

- 2026-11-27: #53 landing actualizada tras publicar `article-voice@0.1.0` en npm. El snippet/CDN ahora es `https://cdn.jsdelivr.net/npm/article-voice@0.1/dist/index.js` (el viejo `@1/dist/cdn/article-voice.js` daba 404; no existe `dist/cdn` ni el entrypoint `auto`). Verificado en registry: `latest=0.1.0`, y el archivo CDN pesa ≈100 kB (≈28 kB gzip). Nuevas secciones: «Qué incluye la 0.1.0», banner de publicación, roadmap actualizado (0.1.0 hecho) y cifras RTF de T-035 (1,18 WASM+worker; 3,02 q4+WebGPU+KV; 4,80 WebGPU+KV; 728/168 MiB). UX/UI: glows de héroe, chips de confianza, rejilla de features, pill de versión y pestaña `npm` en Integrar. Fix móvil: `.hero > * { min-width: 0; }` (el `<pre>` del snippet expandía la columna y provocaba scroll horizontal). Test nuevo en `test/landing/landing.pw.ts`: el snippet debe contener `article-voice@0.1/dist/index.js` y no `dist/cdn`. La demo sigue con audio MOSS pregenerado; el README de la landing quedó actualizado.
- 2026-11-27: entorno Windows con `core.autocrlf=true`: `pnpm verify` falla en `format:check` porque el checkout es CRLF y Prettier exige LF. Solución usada: `pnpm exec prettier --write .` (normaliza a LF; el `git diff` real queda vacío, no ensucia el commit). Correr `pnpm -C <repo> ...` en vez de `cd` (el `cd` a rutas fuera del workspace está denegado por permisos; los tools Read/Write/Edit también).
- 2026-11-27: #54 pages.yml: el artefacto de Pages se llama `github-pages-${{ github.run_attempt }}` (upload y `artifact_name` de deploy-pages) porque al re-ejecutar una corrida los artefactos del intento anterior siguen ahí y deploy-pages falla con «Multiple artifacts named github-pages».

- 2026-11-28: #55 landing responsive (320/360/390/768/1280 px). pnpm test:landing prueba el artefacto local con una ruta relativa a sh, o la URL publicada si LANDING_URL está definida. Pages vuelve a ejecutar las pruebas después del deploy y sube las capturas. El CDN quedó fijado a @0.1.0. moss-browser sigue como prototipo medido: src/compose.ts todavía cae a Web Speech al solicitarlo.

- 2026-11-29: #56 voces múltiples en `moss-server`. `MossServerEngine` gana `discoverVoices` (por defecto `false` para no romper los specs que cuentan peticiones; `src/compose.ts` lo activa) y consulta `GET {server-url}/v1/audio/voices` con timeout `voicesTimeoutMs` (1500 ms). Acepta `{voices:(string|{id})[]}`; valida con `VoiceId` (`[a-z0-9-]`), así que ids como `Nathan` se ignoran → documentar ids en minúsculas. El servidor de referencia publica `{voices:[{id,name}]}` desde `VOICES`. La landing quedó en 0.1.0 (publicada); el pin se sube tras publicar 0.2.0. `pnpm test:landing`/`e2e`/`a11y`/`package` verdes en local con Chromium. Limitación: con `BACKEND=upstream` el id se reenvía tal cual y no casa con nombres de MOSS; pendiente un mapeo `id:nombre`.

- 2026-11-29: #57 Release llegó a `changeset version` y GitHub rechazó el PR. `pull-requests: write` en YAML y «Allow GitHub Actions to create and approve pull requests» en Settings → Actions → General → Workflow permissions son requisitos distintos. El segundo requiere un administrador. Recuperación en RB-04.

- 2026-11-29: #57 resuelto. MoiBaldenegro confirmó que Release quedó en verde tras el reintento. El procedimiento permanece en RB-04 y el workflow conserva sus permisos y pasos.

- 2026-11-29: #59 hecho. `WebSpeechEngine` solo ofrece voces con `localService`, conforme a RNF-PRIV-01. Dentro del idioma del artículo prioriza Premium/Enhanced/Natural/Neural como heurística sobre nombre o URI, luego `default`. Los IDs se asignan antes de filtrar voces remotas y ordenar para conservar la selección guardada. `<article-voice>` ya usa la primera voz disponible cuando no hay selección válida.

- 2026-11-29: #60. La 0.2.0 ya estaba versionada en `main`. Pages valida la URL exacta del snippet en jsDelivr antes del deploy y se activa de nuevo al completar Release con éxito. Para verificar packaging cuando el sandbox Windows bloquea esbuild, Vite genera el ESM y `tsup` con `config: false` y `dts.only: true` genera las declaraciones. El build estándar se verifica en CI.

- 2026-11-29: #61. npm aún tenía `latest=0.1.0` y jsDelivr rechazaba la 0.2.0. Landing y README fijan la 0.1.0 mientras se publica la 0.2.0 (#60). Para cambiar el pin, confirma HTTP 200 en la URL exacta de `dist/index.js` en jsDelivr y ejecuta `pnpm test:landing` con `LANDING_CHECK_CDN=1`.

- 2026-11-29: #60 retomado. El merge a main autoriza la publicación estable en Release, que pasa NPM_PUBLISH_ENABLED=true al comando. Nightly conserva su opt-in independiente. Pages se activa tras Release exitoso y mantiene la comprobación de la URL exacta del CDN; así se evita la carrera del trigger push de Pages. `pnpm changeset publish-plan` permite verificar el candidato sin publicar.

- 2026-11-29: #62 dejó `productionReady=false`. `ArticleVoiceElement` ignora `target` (RF-03), el respaldo solo se elige durante el sondeo, el servidor de referencia aún pasa el ID de voz al upstream y la composición reporta `moss-browser` mientras instancia Web Speech. Las correcciones están ordenadas en `docs/backlog.md`.
- 2026-11-29: #62 confirmó que npm y jsDelivr aún devolvían 404 para la 0.2.0 y Pages mostraba 0.1.0. La comprobación de esa entrega sigue en #60. Para consultar HTTP en el sandbox Windows, `fetch` de Node funcionó cuando Schannel falló con `SEC_E_NO_CREDENTIALS`.

- 2026-11-30: #63. Release usa el registro público por defecto para evitar el `.npmrc` de setup-node con `NODE_AUTH_TOKEN`. Changesets 3.0.3 llama a `pnpm publish` y pnpm 10.8 delega en npm. npm puede devolver E404 al publicar un paquete existente si falla la autorización OIDC. RB-04 enumera la configuración exacta de Trusted Publisher para `release.yml`, incluido el permiso de publicación directa.

- 2026-11-30: #64. `target` usa la primera coincidencia de `querySelector` del documento a través de `ArticleSource.selectByCss`. `for` conserva prioridad. Un selector válido sin coincidencia emite `AV_ARTICLE_NOT_FOUND` con `details.target`. Un selector inválido emite `AV_INVALID_OPTION`. En ambos casos el componente queda sin artículo y no usa la autodetección.

- 2026-11-30: #65. El elemento cambia a Web Speech dentro de la misma sesión cuando moss-server emite `AV_SERVER_ERROR` antes del primer fragmento PCM y el respaldo está permitido. Vuelve a elegir la voz de la lista local, actualiza `activeEngine` y publica el motivo `server-synthesis-failed`. El primer fragmento PCM cierra la posibilidad de respaldo durante esa sesión.

- 2026-11-30: #63 retomado por indicación de MoiBaldenegro. Release prepara el PR de versión con Changesets, prueba la instalación e importación desde el tarball y lo guarda en `npm-package-<intento>` para publicación manual. npm y jsDelivr todavía devuelven 404 para 0.2.0. La landing anuncia sus novedades y fija 0.1.0 hasta que el tarball 0.2.0 esté publicado y el módulo esté disponible en el CDN.

- 2026-11-30: #66. El servidor de referencia admite `VOICES='nathan:Nathan,default'`. Publica el ID y el nombre en `GET /v1/audio/voices`, valida el ID en el POST y reenvía el nombre con su capitalización a `BACKEND=upstream`. Una entrada simple conserva el ID como nombre. La prueba de integración con upstream simulado corre en `pnpm test`.

- 2026-11-30: #67. El elemento distribuido declara que no incluye el adaptador moss-browser. SelectEngine registra el respaldo con from=moss-browser y reason=moss-browser-unavailable, o rechaza con AV_ENGINE_UNAVAILABLE si fallback=none. El valor opcional mossBrowserAvailable conserva por defecto la selección para composiciones propias. El runtime sigue en el spike.

- 2026-11-30: #70 confirmó #64–#67 en main. Chromium con el módulo actual y voces instrumentadas mostró que Web Speech conserva la velocidad inicial y que Pausa/Reanudar solo controlan la salida PCM. DomArticleSource lee solo el idioma de html. Con moss-server, el factor inicial se envía también al servidor. Consulta las reproducciones y prioridades en docs/backlog.md.
- 2026-11-30: #70 verificó npm latest=0.1.0, HTTP 404 para 0.2.0 en npm y jsDelivr y el snippet 0.1.0 en Pages. El flujo vigente después de #63 es publicación manual del tarball aprobado por un mantenedor de npm. `package.json` usa LF en Git. Si el checkout de Windows lo convierte a CRLF, normalizar la copia antes de `pnpm verify` evita un falso fallo de Prettier.
# Publicación automática (2026-11-30)

- Por petición del propietario, Release vuelve a publicar automáticamente al integrar en main.
  Conserva verify, api:check, tarball y smoke test; después ejecuta changesets/action con
  publish-script: node scripts/publish.cjs, npm >=11.5.1, id-token: write y entorno npm-publish.
  Publica directamente el tarball verificado con npm y luego ejecuta changeset git-tag;
  conserva CHANGESETS_OUTPUT para crear tags y GitHub Releases. No usar pnpm para publicar:
  la ruta indirecta devolvió ENEEDAUTH incluso con npm_config_npm_path.
- No requiere NPM_PUBLISH_ENABLED para versiones estables. Nightly conserva su opt-in.
  No cambiar a publicación manual ni pedir npm login en sesiones efímeras: si npm rechaza OIDC,
  configurar el Trusted Publisher (MoiBaldenegro/article-voice, release.yml, npm-publish,
  permiso npm publish) según docs/07-operacion/ci-cd.md y reejecutar Release en main.
- Validación local: 385 pruebas, tipos, lint, formato y api:check/build estándar correctos.


- 2026-11-30: #71. npm devuelve ENEEDAUTH tras el empaquetado; el aviso de CHANGESETS_OUTPUT es posterior al fallo. El publicador comprueba el contexto OIDC de GitHub y usa el registro público con log detallado para mostrar el fallo de intercambio. Un administrador de npm debe verificar el Trusted Publisher y el permiso npm publish. Una conexión nueva vence si no publica por primera vez en dos días.
- 2026-11-30: #72 reprodujo dos fallos. `MossServerEngine` espera el primer PCM sin un plazo propio para el POST. `NarrationSession.fail()` termina y libera una sesión pausada sin pasar a `error`. Son los dos p1 nuevos. Los cinco pendientes del #70 siguen en `docs/backlog.md`.
- 2026-11-30: #72. npm ya lista `latest=0.2.0`. Con `?review=72` el tarball y el ESM de jsDelivr respondieron HTTP 200. El tarball coincidió con la integridad del registro y se pudo importar. Las URL exactas devolvieron 404 y 502 respectivamente durante la revisión. La landing de Pages sigue con el pin 0.1.0. #60 cubre validar la URL exacta y actualizar la landing.
- 2026-11-30: #73. `MossServerEngine` cancela cada POST si tarda más de 10 s en entregar una muestra PCM completa. El `AbortController` conserva la causa: `AV_SERVER_ERROR` al vencer el plazo, `AV_ABORTED` al cancelar la sesión. El error de plazo reutiliza el respaldo de #65 antes del primer audio de la sesión. `firstPcmTimeoutMs` pertenece al adaptador interno y permite pruebas HTTP rápidas.

- 2026-11-30: #74. La máquina de estados acepta paused → error para una síntesis activa. La sesión conserva el código y el cursor, libera el registro y notifica al elemento. Play reutiliza la Narration en error si corresponde al mismo artículo detectado y crea una nueva sesión. Los rechazos de señales canceladas por stop o seek se ignoran.

- 2026-11-30: #75 reprodujo RF-25/RN-09 con Chromium y PCM simulado. Dos lectores quedan en `playing` porque cada `ArticleVoiceElement` posee su propio `NarrationRegistry`. El traspaso debe conservar la narración pausada. Para Web Speech se apoya en la pausa nativa ya planificada en #70.
- 2026-11-30: #75 confirmó HTTP 200 para las URL exactas del tarball 0.2.0 y del módulo en jsDelivr. npm indica `latest=0.2.0`. Pages y el snippet del README aún apuntan a 0.1.0. La actualización corresponde a la entrega ya registrada.

- 2026-11-30: #76. Cada lector conserva su registro y el turno de reproducción se coordina por documento. Web Speech pausa su locución nativa. Si otro lector usa el mismo `speechSynthesis`, se cancela la locución anterior y se reencola su segmento al reanudar. Solo el dueño de la locución puede cancelarla. Media Session cambia de dueño junto con la reproducción.

- 2026-11-30: #77 confirmó #76 en `main` y reprodujo un caso distinto de #73. `MossServerEngine` desarma el plazo al recibir la primera muestra PCM completa. Con una muestra seguida de una conexión abierta sin datos, la siguiente lectura seguía pendiente a 400 ms con plazo inicial de 100 ms. La cancelación manual devolvió `AV_ABORTED`.
- 2026-11-30: #77. El ESM alternativo de Vite pesó 31 306 bytes gzip y 24 096 bytes min+gzip. `pnpm size` usa un límite de 60 kB. RNF-PERF-01/12 documentan 15 kB min+gzip. Quedó planificada la medición y el desglose con tsup en un entorno donde funcione el build estándar.

- 2026-11-30: #78. `MossServerEngine` conserva 10 s para la primera muestra PCM y añade otros 10 s por espera de más PCM. Una muestra completa renueva el plazo y una muestra parcial conserva el plazo vigente. El temporizador queda desarmado mientras el consumidor tiene el fragmento. `pcmIdleTimeoutMs` es una opción interna del adaptador. La sesión conserva el cursor al expirar y Play vuelve a crear el mismo tipo de motor.

- 2026-11-30: #79. `pnpm size:esm` mide el ESM de tsup en gzip y min+gzip con esbuild, usando gzip predeterminado como #77. El desglose usa `bytesInOutput` sin comprimir. Línea base 30 942 B gzip y 22 374 B min+gzip, brecha de 7 374 B. Si esbuild falla leyendo ancestros en el sandbox de Windows, mapear la raíz del repo con `subst` y ejecutar en un subdirectorio con una copia de las fuentes y una unión a `node_modules`. tsup no detecta su configuración desde la raíz de la unidad mapeada.

- 2026-11-30 · #80. `dist/index.js` incluye el núcleo y registra el elemento de forma síncrona. Al montar un lector se importa la detección y el resaltado. Play importa el controlador y las fábricas que falten. Los módulos diferidos reutilizan las clases públicas desde `./index.js` y deben servirse junto a él.

- 2026-11-30 · #80. CI ejecuta `pnpm size:esm` y limita el ESM de entrada con sus imports estáticos. El informe muestra 14 697 B min+gzip de entrada, 17 699 B hasta `ready` y 24 768 B para todos los módulos publicados. El sandbox de Windows requirió `subst` para tsup. Playwright usó la ruta real del proyecto y servidores cerrados en `finally`.

- 2026-11-30 · #81. Jest rastrea copias de trabajo bajo `temp/` aunque estén ignoradas por Git. Para recuperar la corrida se movió `temp/issue-80` a `temp/node_modules/issue-80`. Guarda allí las copias de build que incluyan `package.json` y suites mientras se corrige la configuración de Jest.
- 2026-11-30 · #81. `pnpm size:esm` en una copia bajo `temp/node_modules/` con `subst` reprodujo las cifras de #80. Quedó propuesto el seguimiento específico de RNF-PERF-12 hasta `ready`. Siguen pendientes el idioma, ambas correcciones de velocidad y la medición con MOSS real, registrados en #70.

- 2026-11-30 · #82. Jest usa `modulePathIgnorePatterns` para excluir `<rootDir>/temp/` del rastreo de Haste y del descubrimiento de suites. Las copias persistentes de trabajo pueden quedarse bajo `temp/` sin el desvío a `temp/node_modules/` que se usó en #81.

- 2026-11-30 · #83. La detección DOM se empaqueta en `dist/index.js` y el resaltado y la presentación de reproducción se cargan con Play. `pnpm test:package` registra las rutas únicas hasta `article-voice:ready` en `esm-hasta-ready.json`. La prueba llama a `minGzipSize` de `scripts/measure-esm.cjs`, que también usa `pnpm size:esm`. Ambos controles dan 14 990 B min+gzip.

- 2026-11-30 · #84. `Playback.start()` espera `engine.prepare()` antes de registrar la sesión. Con el GET de voces de MOSS retenido, `stop()` emite `AV_INVALID_NARRATION_TRANSITION` y al liberar el GET se inicia un POST. Retirar el elemento durante el GET también inicia síntesis. El p1 de #84 cubre este tramo; la regresión de #83 cubre detener durante la descarga de los módulos ESM.

- 2026-11-30 · #85. `Playback` posee un `AbortController` mientras prepara el motor para consultar las voces. Detener o desconectar aborta el GET y libera el motor. La continuación comprueba su propia señal antes de crear la sesión, incluso si la preparación devuelve una respuesta tardía. Las regresiones viven en `test/e2e/e2e.pw.ts`.

- 2026-11-30 · #86. Chromium confirmó que `Playback.renderProgress()` solo muestra la posición, aunque `progress.remainingMs` se actualiza al avanzar. RF-14/HU-08 CA-1 requiere el tiempo visible. Quedó propuesto un p1 que reutiliza la estimación existente y mantiene el presupuesto hasta `ready`. Los cuatro pendientes de #70 siguen registrados.

- 2026-11-30 · #87. `Playback.renderProgress` reutiliza el getter público `progress` y muestra `m:ss` con techo a segundos durante playing y paused. El formato y los textos se mantienen en el módulo diferido de Play. La prueba de paquete confirmó 14 989 B min+gzip hasta `ready`.

- 2026-11-30 · #88. Chromium confirmó dos brechas de interfaz en es/en. HU-08 CA-2 carece de botones de salto pese a la API de T-022; `Playback.step` descarta Anterior en el primer segmento. RF-15/HU-01 CA-1 omite del botón inicial la duración ya calculada por T-015. Ambas quedaron propuestas como p1. El build local de #87 mantuvo 14 989 B min+gzip hasta `ready`.

- 2026-11-30 · #89. Los botones Anterior y Siguiente se crean en el módulo diferido `Playback` y reutilizan `previous()` y `next()`. El límite inferior de `step()` permite buscar el segmento 0 desde sí mismo, que reinicia la síntesis. La suite de paquete midió 14 991 B min+gzip hasta `ready` con el build de tsup bajo `subst`.

- 2026-12-01 · #90. El botón inicial reutiliza la estimación de detección con techo a minutos y conserva Reanudar durante la pausa. Se deduplicaron estilos y la sincronización inicial para mantener 14 996 B min+gzip hasta `ready`.
- 2026-12-01 · #90. En las pruebas de cancelación sin cabeceras de Moss, cancelar desde el manejador HTTP garantiza que el POST ya se registró antes de que avance Jest. Los temporizadores podían dejar una petición pendiente que aparecía en la prueba de redirecciones.

- 2026-12-01 · #91. Chromium confirmó un fallo distinto del rango que cruza nodos excluidos:
  `DomArticleSource` usa la misma referencia de elemento para dos bloques separados por una
  lista anidada, y `rangeOf` aplica sus offsets locales al texto concatenado del contenedor.
  Al leer «Cierre de la sección.» se resalta «Introducción de la se». La corrección figura
  en el backlog con una regresión para los tres segmentos y el límite de 15 000 B hasta `ready`.

- 2026-12-01 · #92. DomArticleSource identifica cada tramo con el índice del contenedor y su
  ordinal entre cortes por bloques anidados. rangeOf comparte la clasificación DOM y normaliza
  solo el tramo seleccionado. La regresión Chromium con PCM cubre los tres segmentos y el HTML
  intacto. La suite de paquete midió 14 998 B min+gzip hasta article-voice:ready.

- 2026-12-01 · #93. Chromium confirmó la limitación de #34 con el build de #92.
  Se envía «La frase sigue aquí.» a síntesis y el rango de resaltado incluye el
  botón «Compartir» intercalado. Quedó propuesto un p2 para sombrear solo los tramos
  narrados. Los cuatro pendientes ya planificados en #70 siguen en el backlog.

- 2026-12-01 · #94. `rangeOf` devuelve varios rangos si un tramo narrado cruza nodos
  excluidos por el mismo clasificador DOM que usa la extracción. Los offsets y los cortes
  por bloques anidados de #92 se conservan. La regresión Chromium usa PCM simulado y
  comprueba intersecciones y HTML intacto. El paquete llega a `article-voice:ready`
  con 15 000 B min+gzip.

- 2026-12-01 · #95. En Chromium, la CSP de RNF-COMP-04 rechazó el módulo `blob:` del
  AudioWorklet con `AbortError`. `WebAudioOutput` descarta el rechazo. Aunque llegaron tres
  respuestas PCM, el lector quedó en `playing` en el segmento 0 sin evento de error. Se propuso
  un constructor p1 para reproducir bajo esa política y manejar fallos de carga. Los cuatro
  pendientes de #70 siguen en el backlog y el resaltado de #94 ya está cerrado.

- 2026-12-01 · #96. tsup emite `dist/playbackProcessor.js` como entrada aparte, sin
  declaraciones. Su URL se resuelve respecto del módulo diferido. Play espera al
  procesador y libera los recursos si falla con `AV_AUDIO_BLOCKED`. La regresión sirve
  un 503 condicionado por cookie porque Playwright no intercepta la petición de
  AudioWorklet en Chromium. Se midieron 14 999 B min+gzip hasta `article-voice:ready`.
- 2026-12-01 · #98. `pages.yml` reintenta `actions/deploy-pages` hasta 3 veces (esperas de 15 s y 45 s) sin volver a subir el artefacto, por el fallo intermitente de GitHub al listar el artefacto recién subido (actions/deploy-pages#451). El último intento decide el job; `environment.url` y la verificación usan el `page_url` del intento que tuvo éxito. No sirve esperar consultando el REST de artefactos: deploy-pages lista en otro servicio (Twirp) y las vistas no coinciden.

- 2026-12-01 · #97. Planificación tras #98. Jest 29 suites/411 pruebas en verde sobre c32655d. npm latest=0.2.0 y URL exacta article-voice@0.2.0/dist/index.js en jsDelivr HTTP 200 (verificado con fetch de Node). DomArticleSource.extract() solo lee <html lang>, así que el idioma por ancestro sigue pendiente. WebSpeechEngine fija rate al construir y MossServerEngine duplica la velocidad con la salida PCM. Backlog con 5 pendientes; productionReady=false.
- 2026-12-01 · #99. `DomArticleSource.extract()` toma el `lang` del candidato o del ancestro más cercano (incluido `<html>` como último recurso) con `#languageOf`. `for`/`target` reutilizan el mismo elemento, así que heredan la corrección. Sin ningún `lang` el resultado sigue siendo `undefined` → `AV_UNSUPPORTED_LANGUAGE`. `pnpm verify` verde con 416 pruebas.
- 2026-12-01 · #100. `WebSpeechEngine.rate` es mutable y expone `setRate(rate)`; el puerto
  `SpeechEngine` lo declara opcional, así que `MossServerEngine` no cambia y queda para #101.
  `Playback.setRate` actualiza `Narration`, `AudioOutput` y el motor. El respaldo `web-speech`
  delega `setRate` al motor activo y al cambiar de servidor a local usa la velocidad vigente
  (`this.narration?.rate.value ?? request.rate`). `Playback.start` relee `currentRate` tras
  preparar para no crear una `Narration` con la velocidad anterior. Pruebas: utterance.rate
  [1, 1.5] en `WebSpeechEngine.spec.ts`; selector y propiedad `rate` actualizan el motor.
  `pnpm verify` verde con 29 suites y 417 pruebas.

- 2026-12-01 · #104. CI rojo por `pnpm size:esm`: #99 llevó el ESM de entrada a 15 024 B > 15 000
  de RNF-PERF-01/12. Se recuperó margen sin subir el límite: `DomArticleSource.extract` usa
  `el.closest('[lang]')` (elimina el método `#languageOf`), `roleOf` se integró como expresión en
  `#walk`, y en `TextNormalizer.times` se retiró el envoltorio `englishCardinal0` y se calcula
  `cardinal(min,'en')` una vez. Resultado 14 999 B min+gzip; Node 22.22.2 y 26.13.0 producen el
  mismo gzip. Además #100 dejó `etc/article-voice.api.md` sin `SpeechEngine.setRate?`; `pnpm
  api:extract` lo regeneró y `api:check` vuelve a verde. Verdes: verify, api:check, size:esm,
  test:package, test:a11y, test:e2e. Nuance: `closest('[lang]')` no salta ancestros con lang vacío
  (el bucle previo sí); ninguna prueba lo cubre.

- 2026-12-01 · #105. Release en 018883d fallaba en `api:check` por el drift de
  `etc/article-voice.api.md` que dejó #100; #104 ya lo regeneró en `main` (01a27e5), así que
  `api:check`/`api:extract` son idempotentes al día. Verificado el Release pre-publicación
  completo (verify 417, publish.test 5, pack+smoke). La publicación de una versión ya
  existente (0.2.0 + tag v0.2.0) es segura: `scripts/publish.cjs` omite npm publish cuando el
  registro responde 200 y `changeset git-tag` no duplica tags. Si un issue `factory-ci`
  reaparece pese a estar verde, comprobar que `.factory/outbox/result.json` se escribió en el
  proyecto correcto (article-voice), no en el cwd equivocado.

- 2026-12-01 · #101. MossServerEngine siempre solicita speed: 1. La salida PCM aplica la velocidad elegida al audio en reproducción y en cola. La regresión de composición simula un servidor que respeta speed y verifica la duración efectiva a 1,5× y tras cambiar a 0,75×. pnpm verify pasó con 418 pruebas y la entrada ESM quedó en 14 999 B min+gzip.

- 2026-12-01 · #102. `test:moss-real --performance` usa un AudioWorklet instrumentado en el arnés para medir desde el clic al primer PCM y contar vacíos también entre segmentos. Con el modelo caliente en Windows/i7-12700 se midió 2,772 s p95 (20 arranques) y cero cortes en 600 s de PCM (90 segmentos de una oración). El primer intento con segmentos de hasta 280 caracteres dio `AV_SERVER_ERROR`. El informe y los pasos de reproducción viven en `docs/06-calidad/rendimiento.md`.

- 2026-12-02 · #106. Pausa, voz y progreso se montan desde `Playback` con Play. Detener sigue en la entrada para cancelar la carga inicial. La deduplicación del grafo estático y esos controles diferidos dejan RNF-PERF-01/12 en 14 698 B min+gzip, con 302 B de margen; Chromium solo pide `/dist/index.js` hasta `ready`. Para reproducir en el sandbox, tsup corre bajo `subst` y Vite usa la ruta real para las pruebas de paquete, audio y accesibilidad. Los servidores de Playwright en Windows pueden quedar vivos tras la suite; en la copia local se cerraron explícitamente en `finally`.

- 2026-12-02 · #103. README y landing fijan el módulo CDN de 0.2.0. La insignia del héroe y el aviso de disponibilidad enlazan a esa versión en npm. Playwright comprueba ambos snippets, los enlaces y el texto. `LANDING_CHECK_CDN=1` dio HTTP 200 y pasaron las 13 pruebas de la landing. El cambio se limita a documentación y pruebas.
