# Backlog

Revisión del #72 (2026-11-30), en `main` (`c3079ea`), contra la [visión](vision.md), el
[contrato público](04-diseno/contrato-api-publica.md) y el [backlog por épicas](08-tareas/backlog.md).
El contexto recibido para #72 indica que el backlog de GitHub está vacío. La revisión local de
#70 ya dejó planificados cinco pendientes que se conservan aquí.

## Pendientes en orden de prioridad

| Prioridad | Trabajo | Criterio de salida |
| --- | --- | --- |
| p1 | Dar un plazo a la primera respuesta de síntesis de `moss-server` (#72). Un POST que no entrega cabeceras o PCM deja la sesión esperando y el respaldo no se activa. | Un servidor falso acepta el sondeo y demora las cabeceras o el primer PCM. Al vencer el plazo se cancela el POST, se activa el respaldo permitido con su evento o se emite `AV_SERVER_ERROR` con `fallback="none"`. |
| p1 | Resolver el fallo de síntesis durante una pausa (#72). La sesión se cierra y la UI conserva `paused` sin error. | Si falla la síntesis mientras la sesión está en pausa, el elemento entra en `error`, conserva el cursor y emite el error una sola vez. Al pulsar play, la narración puede reintentarse. |
| p1 | Pausar y reanudar la locución de `web-speech` (RF-08). El elemento cambia a `paused` sin llamar a la pausa nativa. | Una prueba con voz local verifica pausa, reanudación de la misma locución, stop y Media Session. Saltar estando en pausa espera hasta reanudar. |
| p1 | Elegir el idioma por el artículo o su ancestro (RN-10). Con `html[lang=en]` y un artículo bajo `lang=es` se selecciona la voz inglesa. Sin idioma en `html`, se emite `AV_UNSUPPORTED_LANGUAGE`. | El idioma explícito del componente prevalece. El artículo o su ancestro más cercano tienen prioridad sobre `html`, en autodetección y con `for` o `target`. |
| p2 | Actualizar la velocidad durante la sesión de `web-speech` (RF-20/RN-08). Cambiar de 1 a 1.5 deja la siguiente locución a 1. | La siguiente locución usa la velocidad elegida sin reiniciar la sesión. Se verifica el selector, la propiedad `rate` y la persistencia. |
| p2 | Aplicar la velocidad de `moss-server` una sola vez (RF-20/RN-08). A 1.5 se envía `speed: 1.5` y se configura la salida PCM a 1.5. | Un servidor falso que respeta `speed` demuestra que el efecto total coincide con lo elegido, incluso al cambiarlo durante la sesión. |
| p2 | Medir el tiempo hasta el primer audio y los cortes con `moss-server` real. Reusar el arnés de #49. | Comando reproducible e informe con p95 de 20 repeticiones y cortes de una narración de 10 minutos, incluidos los límites de segmento. Comparación con ≤ 2 s y cero cortes. |

## Entrega de la 0.2.0 (#60, #61, #63 y #71)

El registro de npm ya devuelve `latest=0.2.0`. La URL del tarball devolvió HTTP 404 y la del módulo
en jsDelivr HTTP 502. Ambas devolvieron HTTP 200 con `?review=72`. El tarball descargado coincidió
con el SHA-512 del registro y se pudo importar después de extraerlo en una instalación local
aislada. La landing pública sigue apuntando a 0.1.0.
[Registro npm](https://registry.npmjs.org/article-voice/latest) ·
[Módulo en jsDelivr](https://cdn.jsdelivr.net/npm/article-voice@0.2.0/dist/index.js) ·
[Landing publicada](https://moibaldenegro.github.io/article-voice/).

#60 ya incluye comprobar que la URL exacta del módulo dé HTTP 200 y actualizar y probar la landing.
Release usa publicación automática con OIDC. #71 documentó cómo recuperar una ejecución que
devuelva `ENEEDAUTH`. El estado de la versión en npm no confirma cómo se publicó. Consulta el
[pipeline vigente](07-operacion/ci-cd.md) y el [runbook](07-operacion/runbooks.md#rb-04--falla-el-pipeline-de-publicación).

## Evidencia del MVP

- El código integra autodetección y selección explícita, extracción y segmentación, controles de
  reproducción, los dos motores del MVP, resaltado, preferencias, Media Session, interfaz es/en y
  accesibilidad con cobertura automatizada. El [README](../README.md) explica instalación, uso,
  compilación y pruebas.
- Las cuatro incidencias de #62 se cerraron en código. #64 añadió `target`, #65 añadió el respaldo
  al fallar la primera síntesis, #66 mapeó los IDs de voz y #67 corrigió el motor efectivo al
  solicitar `moss-browser`.
- En #72, `pnpm verify` pasó con 27 suites y 385 pruebas. Pasaron también las cinco pruebas del
  publicador. El build estándar de `pnpm api:check` falló en el sandbox de Windows porque esbuild
  recibió «Acceso denegado» al resolver `tsup.config.ts`. Con el ESM generado por Vite y las
  declaraciones generadas por tsup, API Extractor confirmó el contrato. Chromium completó las
  seis pruebas E2E con servidor falso y las tres de paquete con ese build.
- Dos reproducciones de #72 usaron el código actual. Un `ReadableStream` que nunca emitió PCM
  seguía pendiente tras 250 ms, y `MossServerEngine` carece de un plazo propio para el POST. Al
  rechazar una síntesis en curso después de pausar, el estado quedó en `paused` con `errorCode`
  vacío, la sesión terminada y el registro vacío.
- #49 comprobó síntesis con pesos reales y avance de segmentos. Queda medir primer audio
  reproducido y comprobar continuidad en una narración de diez minutos. Integrar el componente en
  cinco minutos sigue siendo una métrica de la visión.
- El checklist de #72 queda con `productionReady: false` por los fallos de reproducción y
  selección de idioma. El README incluye instalación, uso, compilación y pruebas. El contexto
  recibido no enumera issues p0.

## Trabajo ya registrado

- Protección de `main` (T-006) sigue en el backlog por épicas como ajuste de administración.
- Tematización (T-054) y entrada `article-voice/auto` (T-055) siguen en el backlog por épicas.
- El sitio estático de demostración de T-058 y los ejemplos por framework ya existen.
- T-030 a T-033 corresponden a `moss-browser` experimental. T-035 ya midió las variantes del spike y
  [ADR-0018](03-arquitectura/adr/0018-variante-del-modelo-y-entrega-de-pesos.md) mantiene ese motor
  fuera de `auto`.
