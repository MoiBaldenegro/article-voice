# Backlog

Revisión del #62 (2026-11-29) contra la [visión](vision.md), el
[contrato público](04-diseno/contrato-api-publica.md) y el
[backlog por épicas](08-tareas/backlog.md). El reporte de la corrida describe un backlog de GitHub
vacío. Se conserva la trazabilidad de #56, #60 y #61 según la memoria de la fábrica.

## Pendientes en orden de prioridad

| Prioridad | Trabajo | Criterio de salida |
| --- | --- | --- |
| p1 | Corregir la detección explícita por `target` (#62, RF-03/RN-03/RN-04). `ArticleVoiceElement` solo lee `for`. | Un selector elige un artículo sin ID y se vuelve a evaluar al cambiar el atributo. Un selector válido sin coincidencia emite `AV_ARTICLE_NOT_FOUND`. `for` y la autodetección tienen cobertura de regresión. |
| p1 | Activar el respaldo cuando falla la primera síntesis aunque el sondeo haya pasado (#62, RN-13). | Una prueba con HEAD 200 y primer POST 503 verifica voz local, evento y aviso. Con `fallback="none"` se conserva `AV_SERVER_ERROR`. |
| p1 | Mapear IDs públicos a nombres de voz del upstream en el servidor de referencia (#56, retomado en #62). | Dos IDs válidos descubiertos por el componente llegan al upstream con sus dos nombres correctos. La configuración anterior de `VOICES` sigue funcionando. |
| p2 | Informar el motor real al solicitar `moss-browser` (#62, RF-16/RN-13). | La prueba del elemento publicado comprueba motor efectivo, evento y aviso al usar respaldo; con `fallback="none"` obtiene `AV_ENGINE_UNAVAILABLE`. README y contrato describen el comportamiento. |

## Entrega de la 0.2.0 (#60 y #61)

La configuración de Release y Pages de #60 está en main. En la revisión, npm devolvió `latest=0.1.0`,
la versión 0.2.0 y su módulo de jsDelivr devolvieron HTTP 404, y la landing desplegada devolvió HTTP
200 con el snippet de 0.1.0. Queda por completar la verificación de entrega de #60. El criterio es
publicar 0.2.0, instalarla desde npm, obtener HTTP 200 en la ruta exacta del snippet y pasar las
pruebas de la landing desplegada. #61 registró previamente el mismo desfase. Consultar el runbook
RB-04 si Release vuelve a fallar.

## Estado del MVP

- Implementados la detección automática y por ID, la segmentación, los dos motores del MVP, los
  controles de reproducción, el resaltado, las preferencias, Media Session, i18n es/en y accesibilidad.
  El [README](../README.md) documenta instalación, uso, desarrollo y pruebas.
- #49 verificó el recorrido de MOSS con pesos reales y una voz. La incidencia de múltiples voces
  pertenece al flujo añadido en #56.
- `productionReady` queda en `false` por RF-03 incompleto, los bugs identificados y el snippet 0.2.0
  inaccesible. No se identificaron issues p0 en el contexto recibido.

## Trabajo ya registrado

- Protección de `main` (T-006) requiere configuración de administración del repositorio.
- Tematización (T-054) y entrada `article-voice/auto` (T-055) siguen en el backlog por épicas.
- El sitio estático de demostración de T-058 y los ejemplos por framework ya existen.
- T-030 a T-033 corresponden al motor experimental. T-035 ya midió las variantes y
  [ADR-0018](03-arquitectura/adr/0018-variante-del-modelo-y-entrega-de-pesos.md) mantiene
  `moss-browser` fuera de `auto`; el último plan exige RTF ≤ 0,8 en WASM o ≤ 0,5 en WebGPU para
  reconsiderarlo.
