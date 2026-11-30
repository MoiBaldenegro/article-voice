# Backlog

Revisión del #70 (2026-11-30), en `main` (`f661e9d`), contra la [visión](vision.md), el
[contrato público](04-diseno/contrato-api-publica.md) y el [backlog por épicas](08-tareas/backlog.md).
El contexto de #70 indica que el backlog de GitHub está vacío.

## Pendientes en orden de prioridad

| Prioridad | Trabajo | Criterio de salida |
| --- | --- | --- |
| p1 | Pausar y reanudar la locución de `web-speech` (RF-08). El elemento cambia a `paused` sin llamar a la pausa nativa. | Una prueba con voz local verifica pausa, reanudación de la misma locución, stop y Media Session. Saltar estando en pausa espera hasta reanudar. |
| p1 | Elegir el idioma por el artículo o su ancestro (RN-10). Con `html[lang=en]` y un artículo bajo `lang=es` se selecciona la voz inglesa. Sin idioma en `html`, se emite `AV_UNSUPPORTED_LANGUAGE`. | El idioma explícito del componente prevalece. El artículo o su ancestro más cercano tienen prioridad sobre `html`, en autodetección y con `for` o `target`. |
| p2 | Actualizar la velocidad durante la sesión de `web-speech` (RF-20/RN-08). Cambiar de 1 a 1.5 deja la siguiente locución a 1. | La siguiente locución usa la velocidad elegida sin reiniciar la sesión. Se verifica el selector, la propiedad `rate` y la persistencia. |
| p2 | Aplicar la velocidad de `moss-server` una sola vez (RF-20/RN-08). A 1.5 se envía `speed: 1.5` y se configura la salida PCM a 1.5. | Un servidor falso que respeta `speed` demuestra que el efecto total coincide con lo elegido, incluso al cambiarlo durante la sesión. |
| p2 | Medir el tiempo hasta el primer audio y los cortes con `moss-server` real. Reusar el arnés de #49. | Comando reproducible e informe con p95 de 20 repeticiones y cortes de una narración de 10 minutos, incluidos los límites de segmento. Comparación con ≤ 2 s y cero cortes. |

## Entrega de la 0.2.0 (#60, #61 y #63)

El registro de npm devuelve `latest=0.1.0`. La versión 0.2.0 en npm y su módulo en jsDelivr
devuelven HTTP 404. La landing pública devuelve HTTP 200 y fija 0.1.0. Release prepara el tarball
para publicación manual. Un mantenedor con permiso de publicar en npm debe publicar el tarball
validado de 0.2.0 como `latest`, siguiendo el [procedimiento vigente](07-operacion/ci-cd.md#publicación-manual-desde-el-pr-de-versión).
La entrega de #60 incluye instalar e importar la versión exacta publicada, comprobar HTTP 200 en
la ruta de jsDelivr y actualizar y probar la landing publicada.

## Evidencia del MVP

- El código integra autodetección y selección explícita, extracción y segmentación, controles de
  reproducción, los dos motores del MVP, resaltado, preferencias, Media Session, interfaz es/en y
  accesibilidad con cobertura automatizada. El [README](../README.md) explica instalación, uso,
  compilación y pruebas.
- Las cuatro incidencias de #62 se cerraron en código. #64 añadió `target`, #65 añadió el respaldo
  al fallar la primera síntesis, #66 mapeó los IDs de voz y #67 corrigió el motor efectivo al
  solicitar `moss-browser`.
- `pnpm verify` pasó con 27 suites y 385 pruebas después de normalizar localmente el CRLF de
  `package.json` a LF. El archivo ya usa LF en Git. Pasaron 27 pruebas de Chromium entre paquete,
  E2E con servidor falso, accesibilidad, audio y landing con verificación del CDN. Para paquete y
  E2E se usó un ESM recién generado con Vite. El build estándar sigue sin verificar en este
  sandbox de Windows porque esbuild recibió «Acceso denegado» al cargar `tsup.config.ts`.
- #49 comprobó síntesis con pesos reales y avance de segmentos. Queda medir primer audio
  reproducido y comprobar continuidad en una narración de diez minutos. Integrar el componente en
  cinco minutos sigue siendo una métrica de la visión.
- `productionReady` queda en `false` por los fallos de reproducción y selección de idioma y por la
  entrega pendiente. En el contexto recibido no figuraban issues p0.

## Trabajo ya registrado

- Protección de `main` (T-006) sigue en el backlog por épicas como ajuste de administración.
- Tematización (T-054) y entrada `article-voice/auto` (T-055) siguen en el backlog por épicas.
- El sitio estático de demostración de T-058 y los ejemplos por framework ya existen.
- T-030 a T-033 corresponden a `moss-browser` experimental. T-035 ya midió las variantes del spike y
  [ADR-0018](03-arquitectura/adr/0018-variante-del-modelo-y-entrega-de-pesos.md) mantiene ese motor
  fuera de `auto`.
