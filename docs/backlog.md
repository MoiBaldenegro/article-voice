# Backlog

Revisión del #86 (2026-11-30), en `main` (`8840a33`), contra la [visión](vision.md), los
[requisitos](02-requisitos/srs.md), el [contrato público](04-diseno/contrato-api-publica.md) y el
[backlog por épicas](08-tareas/backlog.md). El contexto del #86 indica que el backlog de GitHub está
vacío. La revisión propone mostrar el tiempo restante y conserva las referencias de los trabajos
ya planificados.

## Pendientes en orden de prioridad

| Prioridad | Trabajo | Criterio de salida |
| --- | --- | --- |
| p1 | Elegir el idioma por el artículo o su ancestro (RN-10, planificado en #70). Con `html[lang=en]` y un artículo bajo `lang=es` se selecciona la voz inglesa. Sin idioma en `html`, se emite `AV_UNSUPPORTED_LANGUAGE`. | El idioma explícito del componente prevalece. El artículo o su ancestro más cercano tienen prioridad sobre `html`, en autodetección y con `for` o `target`. |
| p1 | Mostrar el tiempo restante estimado durante la narración (RF-14, HU-08 CA-1, #86). | El indicador visible en es/en combina la posición y el tiempo derivado de `progress.remainingMs`. En Chromium se actualiza al avanzar y retroceder de segmento, conserva el valor durante la pausa y deja de mostrarlo al detener o finalizar. Pasan las pruebas de accesibilidad y el presupuesto de 15 kB hasta `ready`. |
| p2 | Actualizar la velocidad durante la sesión de `web-speech` (RF-20/RN-08, planificado en #70). Cambiar de 1 a 1.5 deja la siguiente locución a 1. | La siguiente locución usa la velocidad elegida sin reiniciar la sesión. Se verifican el selector, la propiedad `rate` y la persistencia. |
| p2 | Aplicar la velocidad de `moss-server` una sola vez (RF-20/RN-08, planificado en #70). A 1.5 se envía `speed: 1.5` y se configura la salida PCM a 1.5. | Un servidor falso que respeta `speed` demuestra que el efecto total coincide con lo elegido, incluso al cambiarlo durante la sesión. |
| p2 | Medir el tiempo hasta el primer audio y los cortes con `moss-server` real (planificado en #70). Reusar el arnés de #49. | Comando reproducible e informe con p95 de 20 repeticiones y cortes de una narración de 10 minutos, incluidos los límites de segmento. Comparación con ≤ 2 s y cero cortes. |

Reproducción de RF-14 en Chromium. Monta un lector en español con `moss-server` y un artículo de
varios segmentos. Pulsa Play y después Siguiente. En el caso de 12 segmentos, `progress.remainingMs`
pasó de 72 000 a 66 000 mientras el indicador solo cambió de `1/12` a `2/12`. T-022 ya implementa
el desplazamiento entre segmentos. El seguimiento de #86 cubre el indicador para HU-08 CA-1.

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
  del MVP, controles, resaltado, preferencias, Media Session, interfaz es/en y accesibilidad. Quedan
  los fallos de idioma y velocidad, el indicador de tiempo restante y la medición con MOSS real.
- #85 resolvió la cancelación durante el GET de voces (`RF-08`). Las regresiones de Chromium
  cubren Detener o retirar el elemento con una respuesta retenida. El intento cancelado termina
  sin error ni POST de síntesis. Play posterior comienza en el primer segmento.
- #73 cerró la espera indefinida del primer PCM con un plazo de 10 s por POST. #74 cerró el fallo de
  síntesis durante la pausa. El elemento entra en `error`, conserva el cursor y permite reintentar.
- #78 limita a 10 s cada espera tras recibir PCM (RF-09/RN-07). Si vence el plazo, la sesión
  informa el fallo y permite reintentar desde el cursor con el mismo motor.
- #83 cumplió el [presupuesto hasta `ready`](06-calidad/rendimiento.md#lector-montado-hasta-ready-83).
  En #86, la prueba de paquete en Chromium confirmó el límite hasta `ready`. La entrada ESM midió
  14 989 B min+gzip (RNF-PERF-01/12) y el conjunto de módulos 23 988 B. Se ejecutó tsup con
  `subst` sobre una copia local porque esbuild recibió «Acceso denegado» desde la ruta habitual.
- #76 resolvió el turno único por documento (RF-25/RN-09) y la pausa y reanudación nativas de
  `web-speech` (RF-08, planificado en #70). Las regresiones en Chromium cubren el traspaso PCM y la
  cola nativa instrumentada con dos lectores.
- #82 excluyó `temp/` de Jest. En #86, `pnpm verify` pasó con 411 pruebas en 29 suites, además de
  tipos, lint y formato. También pasaron API Extractor y 17 pruebas en Chromium (3 de paquete,
  11 de narración y 3 de accesibilidad).
- El [README](../README.md) explica instalación, uso, compilación y pruebas. #49 comprobó síntesis
  con pesos reales y avance de segmentos. Queda la medición de latencia y cortes planificada en #70.
  Integrar el componente en cinco minutos sigue siendo una métrica de la visión.
- `productionReady: false` por los fallos conocidos de idioma y velocidad y el requisito pendiente
  del indicador de tiempo restante. El contexto recibido carece de issues p0.

## Trabajo ya registrado

- Protección de `main` (T-006) sigue en el backlog por épicas como ajuste de administración.
- Tematización (T-054) y entrada `article-voice/auto` (T-055) siguen en el backlog por épicas.
- El sitio estático de demostración de T-058 y los ejemplos por framework ya existen.
- T-030 a T-033 corresponden a `moss-browser` experimental. T-035 ya midió las variantes del spike y
  [ADR-0018](03-arquitectura/adr/0018-variante-del-modelo-y-entrega-de-pesos.md) mantiene ese motor
  fuera de `auto`.
