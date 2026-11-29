# Landing del proyecto

Página pública: <https://moibaldenegro.github.io/article-voice/>

| Archivo | Qué es |
| --- | --- |
| `landing.html` | Maqueta y fuente única de la landing. Se escribe sin `<html>`, `<head>` ni `<body>`. |
| `../../../../scripts/build-landing.sh` | Le pone el esqueleto HTML y la deja en `_site/`. |
| `../../../../.github/workflows/pages.yml` | Publica `_site/` en GitHub Pages en cada push a `main` que toque la landing. |

## Objetivo

Que un desarrollador entienda en un minuto qué hace el componente, lo escuche funcionar y copie las dos líneas para instalarlo, **sin promesas que el código de hoy no cumple**: la voz MOSS la genera `moss-server`, `web-speech` es el respaldo y `moss-browser` es experimental (T-000, ADR-0018). La instalación enlaza la versión publicada en npm y en el CDN. Las novedades de la 0.2.0 se presentan como pendientes de publicación.

## Secciones

1. **Héroe y demo.** Accesos a la demo y a la instalación, insignias de npm, MIT y CI, y snippet del CDN fijado a `@0.1.0`. La demo usa seis archivos OGG/Opus pregenerados con MOSS-TTS-Nano. Los controles de estado también ilustran la descarga del prototipo experimental.
2. **Empieza en 1 minuto.** Instalar con npm o pnpm, importar y colocar la etiqueta, y conectar MOSS de forma opcional.
3. **Qué trae la 0.2.0 y cómo funciona.** Voces de servidor, voces locales mejoradas y etapas de detección, preparación y lectura.
4. **Motores.** Comparación de `moss-server`, Web Speech y el prototipo `moss-browser`. La tabla muestra sus filas como tarjetas a 780 px o menos y conserva sus encabezados para lectores de pantalla.
5. **Ejemplos y API.** Pestañas HTML, Astro y React enlazadas a `examples/`, además de una referencia breve de atributos, eventos y métodos.
6. **Estado y recursos.** Resultados con pesos reales de `moss-server`, mediciones del prototipo en navegador, preguntas frecuentes y enlaces a npm, GitHub, changelog y contribución.

## Diseño

- Design system MXVI v1.1 (<https://moibaldenegro.github.io/mxvi-design-system/>), tema oscuro, esquinas rectas, acento morado solo como señal.
- Tipografía: Geist para el texto, Geist Mono para etiquetas y datos.
- Diseño adaptable desde 320 px, foco visible, `prefers-reduced-motion` y región `aria-live` para los estados del reproductor.

## Audio de la demo

- Carpeta `audio/`: `s01.ogg`…`s06.ogg` (una frase por archivo, mono, OGG/Opus a 48 kHz, ~290 KB en total; tope 2 MB) y `manifest.json` (texto y duración). `scripts/build-landing.sh` los copia a `_site/audio`.
- Se generan con `scripts/generate-landing-audio.py` (runtime oficial de MOSS-TTS-Nano en CPU, el mismo del spike T-000; necesita el venv del spike más `pip install soundfile`). Las frases del script deben coincidir en orden con los `<span class="s">` de `landing.html`; cifras como «48 kHz» o «3,5 %» se locutan escritas con letras.
- **Voz: `Nathan`**, una de las voces incluidas en el modelo (lectura de un ensayo, locución neutra). Se eligió porque no imita a una persona real ni a un personaje conocido; se descartaron `Trump` (persona real), las voces japonesas (personajes de anime y videojuegos) y las chinas etiquetadas «estrella». Ninguna voz incluida es española: Nathan locuta el español con acento inglés, y es una limitación conocida del modelo nano.
- Reproducción: `audio` HTML con una frase cargada a la vez; play, pausa, velocidad (`playbackRate`) y la barra de progreso (clic para saltar) controlan ese audio, y el resaltado sigue a la frase que suena. Si el archivo no carga o el navegador bloquea la reproducción, la demo lee con `speechSynthesis` y lo avisa (motor `web-speech`).
- La demo reproduce una sola voz (Nathan). A partir de la 0.2.0, el componente con `moss-server` descubre las voces de `GET /v1/audio/voices` y muestra un selector cuando hay dos o más (ver [moss-server.md](../../../07-operacion/moss-server.md)).

## Pruebas

Instala Chromium con `pnpm exec playwright install chromium`. `pnpm test:landing` construye `_site/` y comprueba el audio real, su respaldo, el snippet, la navegación por teclado, el contraste con axe y el movimiento reducido. También guarda capturas de página completa en `test-results/` y verifica el ancho y la escala a 320, 360, 390, 768 y 1280 px.

El workflow de Pages ejecuta la suite antes de desplegar y la repite contra la URL del despliegue con `LANDING_URL`. Las capturas se publican como un artefacto de la corrida.

## Reglas

- Las mediciones de «Estado» provienen de `docs/07-operacion/moss-server.md` y `docs/03-arquitectura/spikes/T-000-informe.md` (§9, T-035).
- El snippet de instalación apunta a la ruta del paquete publicado y fija la versión completa (`article-voice@0.1.0/dist/index.js`). Cambia la versión del snippet y los enlaces a npm cuando el nuevo módulo esté disponible en jsDelivr.
- No prometer «sin servidores» ni que la voz corre en el navegador mientras ADR-0018 siga en la opción C. La demo reproduce audio pregenerado con MOSS; el aviso bajo el reproductor lo dice.
- La landing no carga analítica ni cookies (coherente con la promesa de privacidad).
- Ninguna voz de la demo imita a personas o personajes reales.

## Pendiente

- Sustituir la demo simulada por el componente real en la propia página cuando se quiera mostrar el `<article-voice>` publicado en vivo (cargando `dist/index.js` del CDN). Hoy la demo mantiene el audio pregenerado con MOSS para mostrar la calidad de la voz.
- Las versiones de las acciones de GitHub están fijadas por etiqueta mayor; fijarlas por SHA antes de `1.0.0`.

Pages verifica el módulo del snippet en el CDN antes del deploy. Si la versión aún no está disponible, la corrida se puede reintentar desde **Landing (GitHub Pages)** una vez publicado el paquete. El workflow también vuelve a comprobarlo cuando **Release** termina con éxito en `main`.
