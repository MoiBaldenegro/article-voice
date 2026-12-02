# Guía: levantar un servidor para `moss-server`

El motor `moss-server` envía cada frase del artículo a **tu** servidor y reproduce el audio que
devuelve. Esta guía explica el contrato, cómo probarlo en 2 minutos con el servidor de referencia
([`examples/moss-server`](../../examples/moss-server)) y cómo conectarlo a MOSS-TTS-Nano.

## 1. Contrato

`<article-voice server-url="https://tts.tu-sitio.com">` llama a:

| Petición | Para qué |
| --- | --- |
| `HEAD /` (o `GET /` si da 405) sobre `server-url` | Sondeo de disponibilidad (con `engine="auto"`). Vale cualquier respuesta menor a 500 (si HEAD da 405/501 se prueba GET); sin redirecciones. |
| `OPTIONS /v1/audio/speech` | Preflight CORS del navegador. |
| `POST /v1/audio/speech` | Síntesis de una frase. |
| `GET /v1/audio/voices` | Descubrimiento de voces (opcional; el componente lo consulta al preparar). |

Cuerpo del `POST` (JSON, `content-type: application/json`):

```json
{ "model": "moss-tts-nano", "input": "Texto de la frase", "voice": "default", "response_format": "pcm", "speed": 1 }
```

Respuesta `200`: **PCM de 16 bits little-endian, mono, 48 kHz**, sin cabecera (`audio/pcm`), en
streaming si puedes. Sin cookies, sin redirecciones: el motor las rechaza.

El cliente espera hasta **10 segundos por POST** para recibir las cabeceras y la primera muestra
PCM completa (2 bytes). Después, cada espera de más PCM tiene su propio plazo de **10 segundos**.
Una muestra completa renueva el plazo. Si vence cualquiera de los dos plazos, el cliente cancela
el POST. Si la sesión todavía no recibió PCM y permite respaldo, el elemento activa Web Speech y
emite `article-voice:fallback` con `reason: 'server-synthesis-failed'`. Si ya recibió PCM o el
respaldo está deshabilitado, emite `AV_SERVER_ERROR` y el usuario puede volver a pulsar Reproducir
para reintentar el segmento con el mismo motor.

**Voces.** El contrato OpenAI no tiene endpoint de voces, así que `article-voice` las descubre con
`GET /v1/audio/voices`: tu servidor responde `{ "voices": [{ "id": "nathan", "name": "Nathan" }, …] }`
y el componente las ofrece en su selector. Los `id` deben cumplir `[a-z0-9-]` (minúsculas, números y
guiones) porque `VoiceId` los valida; los que no cumplan se ignoran. Si el endpoint no existe o falla,
el motor usa la lista declarada en su opción `voices` (por defecto `default`) y todo sigue funcionando.
El servidor de referencia publica los IDs y nombres configurados en `VOICES`. Con dos o más voces,
el elemento muestra un selector y el atributo `voice` elige una de ellas por ID.

## 2. Probar con el servidor de referencia

Requiere Node ≥ 22 y nada más:

```sh
ALLOWED_ORIGINS=http://localhost:5173 node examples/moss-server/server.mjs
curl -i -X POST http://127.0.0.1:8000/v1/audio/speech \
  -H 'content-type: application/json' -d '{"input":"Hola","response_format":"pcm"}' -o /dev/null
```

Debe responder `200 audio/pcm`. Con el backend por defecto (`tone`) suena un pitido: sirve para
validar CORS y la integración, no para la voz. Después, en tu página:

```html
<article-voice server-url="http://127.0.0.1:8000" engine="moss-server"></article-voice>
```

> `server-url` exige `https`, salvo `localhost`/`127.0.0.1` en desarrollo.

## 3. Conectar MOSS-TTS-Nano

Elige una de las dos vías (el servidor de referencia soporta ambas; ver su
[README](../../examples/moss-server/README.md)):

- **`BACKEND=upstream`**: ya tienes un servidor compatible con OpenAI que sirve MOSS-TTS-Nano
  (por ejemplo vLLM-Omni). El de referencia hace de puerta de entrada: aplica CORS, límites y
  validación, y reenvía a `UPSTREAM_URL` pidiendo `pcm`. Si el upstream devuelve otro formato o
  frecuencia, no sirve: debe dar PCM 16-bit a 48 kHz.
- **`BACKEND=command`**: defines `TTS_COMMAND`, un comando que lee el texto por stdin y escribe PCM
  16-bit mono 48 kHz por stdout . Se ejecuta
  una vez por frase: para uso real, mantén el modelo cargado en un proceso propio y usa `upstream`.

Si el modelo produce otra frecuencia (p. ej. WAV), remuestrea a 48 kHz y quita la cabecera antes de
responder. Los pesos oficiales no se incluyen en este repositorio; la sección 7 documenta una conexión real verificada.

### Configurar los nombres de voz del upstream

En `VOICES`, separa las entradas con comas. Escribe `id:nombre` cuando el upstream espera un nombre
distinto del ID público, respetando las mayúsculas y los espacios internos del nombre. Una entrada
simple como `default` usa ese valor para el ID y el nombre, igual que antes.

```sh
BACKEND=upstream UPSTREAM_URL=http://127.0.0.1:9000 \
  ALLOWED_ORIGINS=https://blog.example VOICES='default,nathan:Nathan' \
  node examples/moss-server/server.mjs
```

Con esa configuración, `GET /v1/audio/voices` anuncia `nathan` con el nombre `Nathan`.
El componente puede seleccionarla con `voice="nathan"`. El servidor valida el ID del `POST`
y envía `"voice": "Nathan"` a MOSS. Un ID desconocido devuelve HTTP `400`.
Incluye `default` solo si el upstream lo acepta, o asígnale un nombre explícito con `default:Nathan`.
La prueba con un upstream simulado se ejecuta con `pnpm test`.

## 4. CORS

El navegador bloquea las respuestas de otro origen salvo que el servidor lo permita. Tu servidor debe:

1. Responder el preflight `OPTIONS` con `204` y
   `Access-Control-Allow-Methods: POST` y `Access-Control-Allow-Headers: content-type`.
2. Devolver `Access-Control-Allow-Origin: <origen de tu sitio>` en el `POST` (y en el sondeo).
3. **No** enviar `Access-Control-Allow-Credentials`: el componente usa `credentials: 'omit'`.

El de referencia exige `ALLOWED_ORIGINS` (lista de orígenes exactos, p. ej.
`https://blog.tu-sitio.com`) y rechaza con `403` los demás. Usa `*` solo para pruebas locales.
Si tu sitio tiene CSP, añade el origen del servidor a `connect-src`
([configuración](configuracion.md)).

## 5. Privacidad

- El texto del artículo viaja **solo** a `server-url`; no hay terceros ni telemetría del componente.
- No registres el cuerpo de las peticiones: el servidor de referencia solo escribe el motivo de un
  error, nunca el texto.
- Sirve por `https` en producción y limita el tamaño (`MAX_INPUT_CHARS`, 4000 por defecto) y la
  tasa de peticiones (con un proxy inverso) para que nadie use tu servidor como TTS gratuito.
- Si el servidor cae, el componente usa la voz del sistema (`article-voice:fallback`); eso envía el
  texto al motor de voz del navegador, no a la red (salvo voces remotas del sistema operativo).

## 6. Solución de problemas

| Síntoma | Causa probable |
| --- | --- |
| Error de CORS en consola | `ALLOWED_ORIGINS` no incluye el origen exacto (esquema, host y puerto) |
| Siempre suena la voz del sistema | El sondeo `HEAD /` falla o `server-url` no es https |
| Audio acelerado o ruidoso | El servidor no entrega 16-bit mono a 48 kHz |
| `403` | Origen no permitido |

## 7. Verificación con los pesos reales (2026-11-21)

`pnpm test:moss-real` ejecuta la prueba de punta a punta (`scripts/moss-e2e/`): usa los pesos
públicos del spike T-000 (`spikes/t000-moss-browser/models`, ignorados por git; si faltan, los
descarga con `download-models.mjs` y las revisiones fijadas en `scripts/moss-e2e/weights.mjs`), arranca
`moss_upstream.py` (MOSS-TTS-Nano 100M ONNX en CPU, 4 hilos, modelo cargado una vez, voz `Nathan`,
salida PCM mono 48 kHz) detrás del servidor de referencia (`BACKEND=upstream`), pide un párrafo en
español y otro en inglés y abre `examples/html` en Chromium con Playwright.
Requiere `pnpm build`, el venv del spike (`onnxruntime`, `sentencepiece`, `numpy`) y
`playwright install chromium`. El informe queda en `temp/moss-e2e-report.json`.

Resultado (CPU de escritorio de 20 hilos lógicos, Windows 10, onnxruntime 1.32, sin GPU):

| Idioma | Audio | Tiempo de síntesis | RTF (síntesis / audio) | Formato |
| --- | --- | --- | --- | --- |
| es (2 frases, 137 caracteres) | 12,80 s | 6,08 s | 0,48 | `audio/pcm`, 16-bit mono 48 kHz, pico 10305 |
| en (2 frases, 142 caracteres) | 9,12 s | 4,06 s | 0,45 | `audio/pcm`, 16-bit mono 48 kHz, pico 7368 |

Una sola medición por idioma (incluye la ida y vuelta HTTP, no el arranque del modelo): orientativa.
En el navegador, `<article-voice engine="moss-server">` pasó a `playing`, avanzó de la frase 0 a la 1,
resaltó con la CSS Custom Highlight API y no emitió `article-voice:fallback` ni `error`.

Notas: la voz `default` se asigna a `Nathan`; la síntesis es secuencial (un candado, un solo modelo),
así que varias peticiones simultáneas se encolan. Un RTF < 1 en CPU indica que la síntesis del
fragmento acaba en menos tiempo del que dura su audio. La latencia de arranque y la continuidad
entre segmentos se miden con [`pnpm test:moss-real --performance`](../06-calidad/rendimiento.md#primer-audio-y-continuidad-con-moss-server-real-102).
