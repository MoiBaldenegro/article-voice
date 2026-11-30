# Backlog

Revisión del #88 (2026-11-30), en `main` (`6e71561`), contra la [visión](vision.md), los
[requisitos](02-requisitos/srs.md), el [contrato público](04-diseno/contrato-api-publica.md) y el
[backlog por épicas](08-tareas/backlog.md). El contexto del #88 indica que el backlog de GitHub está
vacío. Los pendientes ya planificados conservan su referencia de origen.

## Pendientes en orden de prioridad

| Prioridad | Trabajo | Criterio de salida |
| --- | --- | --- |
| p1 | Elegir el idioma por el artículo o su ancestro (RN-10, planificado en #70). Con `html[lang=en]` y un artículo bajo `lang=es` se selecciona la voz inglesa. Sin idioma en `html`, se emite `AV_UNSUPPORTED_LANGUAGE`. | El idioma explícito del componente prevalece. El artículo o su ancestro más cercano tienen prioridad sobre `html`, en autodetección y con `for` o `target`. |
| p1 | Añadir controles Anterior y Siguiente al lector (RF-14, HU-08 CA-2, #88). | Los botones se accionan con teclado y tienen nombres accesibles en es/en. Durante la reproducción y la pausa permiten cambiar de segmento. Anterior en el primero vuelve a su inicio. Siguiente queda deshabilitado en el último. Pasan las pruebas de Chromium, accesibilidad y tamaño hasta `ready`. |
| p1 | Mostrar la duración estimada en el botón Escuchar (RF-15, HU-01 CA-1, #88). | El botón en es/en muestra la estimación de `article.durationMs`. Con 900 palabras a la velocidad predeterminada se ve «Escuchar · 6 min». La duración se actualiza tras detectar otro artículo y se oculta cuando no hay artículo. Pasan las pruebas de Chromium, accesibilidad y tamaño hasta `ready`. |
| p2 | Actualizar la velocidad durante la sesión de `web-speech` (RF-20/RN-08, planificado en #70). Cambiar de 1 a 1.5 deja la siguiente locución a 1. | La siguiente locución usa la velocidad elegida sin reiniciar la sesión. Se verifican el selector, la propiedad `rate` y la persistencia. |
| p2 | Aplicar la velocidad de `moss-server` una sola vez (RF-20/RN-08, planificado en #70). A 1.5 se envía `speed: 1.5` y se configura la salida PCM a 1.5. | Un servidor falso que respeta `speed` demuestra que el efecto total coincide con lo elegido, incluso al cambiarlo durante la sesión. |
| p2 | Medir el tiempo hasta el primer audio y los cortes con `moss-server` real (planificado en #70). Reusar el arnés de #49. | Comando reproducible e informe con p95 de 20 repeticiones y cortes de una narración de 10 minutos, incluidos los límites de segmento. Comparación con ≤ 2 s y cero cortes. |

En Chromium con `moss-server` simulado, el lector de un artículo de 12 segmentos mostraba
«Escuchar» o «Listen» antes de Play aunque `article.durationMs` valía 76 800. Durante la
reproducción los únicos botones eran Pausar y Detener. Invocar `next()` desde JavaScript avanzó
de `1/12` a `2/12` y actualizó el tiempo visible. T-015 ya calcula la duración y T-022
implementa el desplazamiento. El #87 cerró HU-08 CA-1. El #88 cubre los controles de HU-08 CA-2,
incluido el reinicio desde el primer segmento, que el límite inferior de `Playback.step`
actualmente descarta.

## Entrega de la 0.2.0 (#60, #61, #63 y #71)

En #75, el registro devolvió `latest=0.2.0` y las URL exactas del tarball de npm y del módulo
en jsDelivr devolvieron HTTP 200. Pages respondió HTTP 200 con el snippet 0.1.0. El README de `main`
también fija 0.1.0 en el ejemplo CDN y aún describe 0.2.0 como pendiente de publicación.
[Registro npm](https://registry.npmjs.org/article-voice/latest) ·
[Tarball de npm](https://registry.npmjs.org/article-voice/-/article-voice-0.2.0.tgz) ·
[Módulo en jsDelivr](https://cdn.jsdelivr.net/npm/article-voice@0.2.0/dist/index.js) ·
[Landing publicada](https://moibaldenegro.github.io/article-voice/).

La actualización de los snippets y la verificación de la landing corresponden al trabajo de
entrega ya registrado en #60 y #61. Release usa publicación automática con OIDC. #71 documentó
cómo recuperar una ejecución que devuelva `ENEEDAUTH`. Consulta el
[pipeline de CI/CD](07-operacion/ci-cd.md) y el
[runbook de publicación](07-operacion/runbooks.md#rb-04--falla-el-pipeline-de-publicación).

## Checklist de producción

- El código integra autodetección y selección explícita, extracción y segmentación, los dos motores
  del MVP, controles, resaltado, preferencias, Media Session, interfaz es/en y accesibilidad. Quedan
  los fallos de idioma y velocidad, los controles de salto, la duración previa a Play y la
  medición con MOSS real.
- #87 muestra la posición y el tiempo estimado de `progress.remainingMs` durante la reproducción
  y la pausa (RF-14, HU-08 CA-1). El #88 confirmó el indicador en es/en en Chromium.
- #85 resolvió la cancelación durante el GET de voces (`RF-08`). Las regresiones de Chromium
  cubren Detener o retirar el elemento con una respuesta retenida. El intento cancelado termina
  sin error ni POST de síntesis. Play posterior comienza en el primer segmento.
- #73 cerró la espera indefinida del primer PCM con un plazo de 10 s por POST. #74 cerró el fallo de
  síntesis durante la pausa. El elemento entra en `error`, conserva el cursor y permite reintentar.
- #78 limita a 10 s cada espera tras recibir PCM (RF-09/RN-07). Si vence el plazo, la sesión
  informa el fallo y permite reintentar desde el cursor con el mismo motor.
- #83 cumplió el [presupuesto hasta `ready`](06-calidad/rendimiento.md#lector-montado-hasta-ready-83).
  En #88 se repitió la prueba con el build local de #87 en Chromium y se confirmaron
  14 989 B min+gzip de un máximo de 15 000 B hasta `ready` (RNF-PERF-01/12).
- #76 resolvió el turno único por documento (RF-25/RN-09) y la pausa y reanudación nativas de
  `web-speech` (RF-08, planificado en #70). Las regresiones en Chromium cubren el traspaso PCM y la
  cola nativa instrumentada con dos lectores.
- #82 excluyó `temp/` de Jest. En #88, `pnpm verify` pasó con 411 pruebas en 29 suites, además de
  tipos, lint y formato. Con el build local de #87 pasaron 19 pruebas en Chromium (13 de narración,
  3 de paquete y 3 de accesibilidad).
- El [README](../README.md) explica instalación, uso, compilación y pruebas. #49 comprobó síntesis
  con pesos reales y avance de segmentos. Queda la medición de latencia y cortes planificada en #70.
  Integrar el componente en cinco minutos sigue siendo una métrica de la visión.
- `productionReady: false` por los fallos conocidos de idioma y velocidad y los requisitos
  pendientes de navegación visible y duración inicial. El contexto recibido carece de issues p0.

## Trabajo ya registrado

- Protección de `main` (T-006) sigue en el backlog por épicas como ajuste de administración.
- Tematización (T-054) y entrada `article-voice/auto` (T-055) siguen en el backlog por épicas.
- El sitio estático de demostración de T-058 y los ejemplos por framework ya existen.
- T-030 a T-033 corresponden a `moss-browser` experimental. T-035 ya midió las variantes del spike y
  [ADR-0018](03-arquitectura/adr/0018-variante-del-modelo-y-entrega-de-pesos.md) mantiene ese motor
  fuera de `auto`.
