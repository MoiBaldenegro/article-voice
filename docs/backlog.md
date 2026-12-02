# Backlog

Revisión del #97 (2026-12-01) en `main` (`c32655d`), contra la [visión](vision.md), los
[requisitos](02-requisitos/srs.md), el [contrato público](04-diseno/contrato-api-publica.md) y el
[backlog por épicas](08-tareas/backlog.md). En #97 Jest pasó 29 suites y 411 pruebas sobre
`c32655d`. El contexto de #97 indica que el backlog de GitHub está vacío. Los pendientes ya
planificados conservan su referencia de origen.

## Pendientes en orden de prioridad

| Prioridad | Trabajo | Criterio de salida |
| --- | --- | --- |
| p1 | Elegir el idioma por el artículo o su ancestro (RN-10, planificado en #70). `DomArticleSource.extract()` solo lee `<html lang>`; con `html[lang=en]` y un artículo bajo `lang=es`, se selecciona la voz inglesa. Sin idioma en `html` se emite `AV_UNSUPPORTED_LANGUAGE`. | El idioma explícito del componente prevalece. El artículo o su ancestro más cercano tienen prioridad sobre `html`, en autodetección y con `for` o `target`. |
| p2 | Actualizar la velocidad durante la sesión de `web-speech` (RF-20/RN-08, planificado en #70). Cambiar de 1 a 1.5 deja la siguiente locución a 1. | La siguiente locución usa la velocidad elegida sin reiniciar la sesión. Se verifican el selector, la propiedad `rate` y la persistencia. |
| p2 | Aplicar la velocidad de `moss-server` una sola vez (RF-20/RN-08, planificado en #70). A 1.5 se envía `speed: 1.5` y se configura la salida PCM a 1.5. | Un servidor falso que respeta `speed` demuestra que el efecto total coincide con lo elegido, incluso al cambiarlo durante la sesión. |
| p2 | Medir el tiempo hasta el primer audio y los cortes con `moss-server` real (planificado en #70). Reusar el arnés de #49. | Comando reproducible e informe con p95 de 20 repeticiones y cortes de una narración de 10 minutos, incluidos los límites de segmento. Comparación con ≤ 2 s y cero cortes. |
| p3 | Actualizar README y landing al 0.2.0 publicado (#60/#61). En #97, npm `latest`=0.2.0 y la URL exacta `article-voice@0.2.0/dist/index.js` en jsDelivr responde HTTP 200; README y landing siguen fijando 0.1.0 y anuncian la 0.2.0 como pendiente. | Snippet, insignia y hero fijan 0.2.0; desaparece la nota «pendiente de publicación en npm»; `pnpm test:landing` en verde. |

## Checklist de producción

- El código integra detección automática y explícita, extracción y segmentación, los motores
  del MVP, controles, resaltado, preferencias, Media Session, interfaz es/en y accesibilidad.
  La selección del idioma y la velocidad tienen fallos conocidos (#70, #97). #96 cubrió la
  reproducción con CSP estricta y el reintento si falla la carga del procesador de audio; #98
  hizo reintentar el despliegue de Pages.
- #87 muestra posición y tiempo restante durante la reproducción y la pausa. #89 añadió Anterior
  y Siguiente al lector (RF-14, HU-08). #90 muestra la duración estimada en el botón inicial en
  es/en (RF-15, HU-01). #94 resalta solo el texto narrado al cruzar nodos excluidos. Pasaron
  las regresiones de #92 para listas anidadas y de #94 para nodos excluidos.
- En #97, Jest pasó 29 suites y 411 pruebas sobre `c32655d`. La última verificación completa de
  `pnpm verify`, API Extractor y 23 pruebas de Chromium (17 E2E, 3 de accesibilidad y 3 de
  paquete) consta en #95 sobre `8deb55d`; #96 y #98 no tocaron el núcleo ni la API. El build de
  tsup se ejecuta sobre una copia bajo `temp/` mapeada con `subst` por el fallo de esbuild en
  Windows. Límite de 15 000 B min+gzip (RNF-PERF-01/12); #96 midió 14 999 B hasta `ready`.
- El [README](../README.md) explica instalación, uso, compilación y pruebas. #49 comprobó síntesis
  con pesos reales y avance de segmentos. La medición de latencia y cortes sigue en #70.
  Integrar el componente en cinco minutos sigue siendo una métrica de la visión.
- `productionReady: false` por los fallos conocidos y la medición pendiente. El contexto recibido
  carece de issues p0.

## Entrega de la 0.2.0 (#60, #61, #63 y #71)

En #97 se confirmó `latest=0.2.0` en npm y HTTP 200 para la URL exacta del módulo
`article-voice@0.2.0/dist/index.js` en jsDelivr. README y landing siguen fijando 0.1.0 y anuncian
la 0.2.0 como pendiente de publicación; alinearlos figura en la lista de pendientes (p3).

Release usa publicación automática con OIDC. #71 documentó cómo recuperar una ejecución que
devuelva `ENEEDAUTH`.
[Pipeline de CI/CD](07-operacion/ci-cd.md) ·
[Runbook de publicación](07-operacion/runbooks.md#rb-04--falla-el-pipeline-de-publicación).

## Trabajo ya registrado

- Protección de `main` (T-006) sigue en el backlog por épicas como ajuste de administración.
- Tematización (T-054) y entrada `article-voice/auto` (T-055) siguen en el backlog por épicas.
- El sitio estático de demostración de T-058 y los ejemplos por framework ya existen.
- T-030 a T-033 corresponden a `moss-browser` experimental. T-035 ya midió las variantes del spike y
  [ADR-0018](03-arquitectura/adr/0018-variante-del-modelo-y-entrega-de-pesos.md) mantiene ese motor
  fuera de `auto`.
