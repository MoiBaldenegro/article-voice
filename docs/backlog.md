# Backlog

Revisión del #75 (2026-11-30), en `main` (`e666b63`), contra la [visión](vision.md), los
[requisitos](02-requisitos/srs.md), el [contrato público](04-diseno/contrato-api-publica.md) y el
[backlog por épicas](08-tareas/backlog.md). El contexto del #75 indica que el backlog de GitHub está
vacío. Las propuestas previas siguen registradas aquí.

## Pendientes en orden de prioridad

| Prioridad | Trabajo | Criterio de salida |
| --- | --- | --- |
| p1 | Pausar y reanudar la locución de `web-speech` (RF-08, planificado en #70). El elemento cambia a `paused` sin pausar la locución nativa. | Una prueba con voz local verifica pausa, reanudación de la misma locución, stop y Media Session. Saltar estando en pausa espera hasta reanudar. |
| p1 | Coordinar lectores en la misma página (RF-25, RN-09, HU-04 CA-3, detectado en #75). Cada elemento tiene su propio registro. En Chromium, dos lectores con artículos distintos y un servidor PCM simulado quedaron en `playing` tras pulsar Play en ambos. | Al iniciar o reanudar un lector, el anterior queda en `paused`, conserva el segmento y deja de emitir audio. Volver al primero reanuda ese segmento y pausa el segundo. Una regresión con dos elementos y un servidor simulado verifica el traspaso en ambos sentidos. Probar también voz del sistema cuando esté disponible su pausa nativa. |
| p1 | Elegir el idioma por el artículo o su ancestro (RN-10, planificado en #70). Con `html[lang=en]` y un artículo bajo `lang=es` se selecciona la voz inglesa. Sin idioma en `html`, se emite `AV_UNSUPPORTED_LANGUAGE`. | El idioma explícito del componente prevalece. El artículo o su ancestro más cercano tienen prioridad sobre `html`, en autodetección y con `for` o `target`. |
| p2 | Actualizar la velocidad durante la sesión de `web-speech` (RF-20/RN-08, planificado en #70). Cambiar de 1 a 1.5 deja la siguiente locución a 1. | La siguiente locución usa la velocidad elegida sin reiniciar la sesión. Se verifican el selector, la propiedad `rate` y la persistencia. |
| p2 | Aplicar la velocidad de `moss-server` una sola vez (RF-20/RN-08, planificado en #70). A 1.5 se envía `speed: 1.5` y se configura la salida PCM a 1.5. | Un servidor falso que respeta `speed` demuestra que el efecto total coincide con lo elegido, incluso al cambiarlo durante la sesión. |
| p2 | Medir el tiempo hasta el primer audio y los cortes con `moss-server` real (planificado en #70). Reusar el arnés de #49. | Comando reproducible e informe con p95 de 20 repeticiones y cortes de una narración de 10 minutos, incluidos los límites de segmento. Comparación con ≤ 2 s y cero cortes. |

## Entrega de la 0.2.0 (#60, #61, #63 y #71)

En #75, el registro devolvió `latest=0.2.0` y las URL exactas del tarball de npm y del módulo
en jsDelivr devolvieron HTTP 200. Pages respondió HTTP 200 y mantiene el snippet 0.1.0. El README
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
  del MVP, controles, resaltado, preferencias, Media Session, interfaz es/en y accesibilidad. Los
  fallos de pausa, idioma, velocidad y coordinación entre lectores siguen abiertos en este backlog.
- #73 cerró la espera indefinida del primer PCM con un plazo de 10 s por POST. #74 cerró el fallo de
  síntesis durante la pausa. El elemento entra en `error`, conserva el cursor y permite reintentar.
- `pnpm verify` pasó con 399 pruebas en 27 suites, además de tipos, lint y formato. Pasaron también
  las cinco pruebas del publicador. El build estándar de `pnpm api:check` encontró «Acceso denegado»
  en esbuild al resolver `tsup.config.ts` en el sandbox de Windows. API Extractor pasó con el ESM
  construido por Vite y las declaraciones generadas por tsup. Con ese ESM pasaron las seis pruebas
  E2E y las tres de paquete en Chromium. Los fixtures se iniciaron y cerraron desde un script local
  para evitar el timeout de cierre del gestor de servidores de Playwright en este entorno.
- El [README](../README.md) explica instalación, uso, compilación y pruebas. #49 comprobó síntesis
  con pesos reales y avance de segmentos. Queda la medición de latencia y cortes planificada en #70.
  Integrar el componente en cinco minutos sigue siendo una métrica de la visión.
- `productionReady: false` por los fallos conocidos de reproducción y selección de idioma. El
  contexto recibido no incluye issues p0.

## Trabajo ya registrado

- Protección de `main` (T-006) sigue en el backlog por épicas como ajuste de administración.
- Tematización (T-054) y entrada `article-voice/auto` (T-055) siguen en el backlog por épicas.
- El sitio estático de demostración de T-058 y los ejemplos por framework ya existen.
- T-030 a T-033 corresponden a `moss-browser` experimental. T-035 ya midió las variantes del spike y
  [ADR-0018](03-arquitectura/adr/0018-variante-del-modelo-y-entrega-de-pesos.md) mantiene ese motor
  fuera de `auto`.
