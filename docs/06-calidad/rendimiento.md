# Presupuestos de rendimiento y pruebas de carga

- **Estado:** En revisión · los valores con ⚑ se confirman en el spike T-000 · **Fecha:** 2026-11-20

## Hardware de referencia

| ID | Equipo | Uso |
| --- | --- | --- |
| Ref-D | Portátil de gama media: 4 núcleos, GPU integrada con WebGPU, 8–16 GB, Chrome estable | Objetivo principal |
| Ref-D-wasm | El mismo equipo con WebGPU desactivado | Camino WASM |
| Ref-M | Android de gama media (2024), Chrome estable | Móvil; decide si `auto` usa MOSS en móviles |
| CI | Runner `ubuntu-latest` sin GPU | Regresiones relativas, no valores absolutos |

## Presupuestos del paquete

| ID | Métrica | Presupuesto | Cómo se mide | Falla CI |
| --- | --- | --- | --- | --- |
| RNF-PERF-01 | `dist/index.js` (elemento + núcleo) y sus imports estáticos min+gzip | ≤ 15 kB | `pnpm size:esm` | Sí |
| RNF-PERF-12 | Módulos JavaScript del paquete solicitados al montar el lector hasta `article-voice:ready`, antes de Play | ≤ 15 kB | `pnpm test:package` en Chromium | Sí |
| RNF-PERF-02 | Tarball de npm | ≤ 300 kB (sin pesos ni wasm) | script de CI | Sí |
| RNF-PERF-03 | Coste de importar el módulo en la página | ≤ 5 ms de script en Ref-D | Playwright + trazas | Aviso |
| RNF-PERF-04 | `onnxruntime-web` fuera del bundle principal | 0 bytes de ORT en `dist/index.js` | size-limit (`ignore` falla si aparece) | Sí |
| RNF-PERF-05 | Sin trabajo al importar | 0 peticiones de red, 0 timers | Playwright | Sí |

### Línea base del ESM distribuido (#79)

Desde la raíz, instala las dependencias con `pnpm install --frozen-lockfile` y ejecuta
`pnpm size:esm`. El comando ejecuta `pnpm build --metafile` con la configuración estándar
de tsup, comprime los bytes de `dist/index.js` y minifica ese mismo módulo en memoria con
esbuild (ESM, ES2022) antes de volver a comprimirlo. Usa el nivel gzip predeterminado de Node,
igual que #77. La medición incluye el comentario del mapa en el archivo distribuido. El mapa
externo y las declaraciones se distribuyen como archivos separados.

Medición del 30 de noviembre de 2026, con las fuentes de `65ba4ec`, Node 26.13.0,
pnpm 10.8.0, tsup 9.0.0 y esbuild 0.28.2. El SHA-256 de `dist/index.js` coincidió con el
de `pnpm build` sin `--metafile`.

| Métrica | Vite (#77) | tsup (#79) | Diferencia (tsup − Vite) |
| --- | ---: | ---: | ---: |
| gzip | 31 306 B | 30 942 B | −364 B |
| min+gzip | 24 096 B | 22 374 B | −1 722 B |

Los dos resultados comparan herramientas de empaquetado y minificación distintas. El build
estándar queda **7 374 B por encima de los 15 000 B min+gzip** de RNF-PERF-01/12.
Alcanzarlos requiere reducir **el 33,0 %** del peso min+gzip actual. La medición gzip del
módulo distribuido corresponde a la métrica del control vigente de `pnpm size`, que usa
gzip a nivel 9 y admite hasta 60 kB. La referencia de 15 kB se aplica a min+gzip.

El metarchivo del build atribuye los siguientes **bytes sin minificar ni comprimir** al
ESM. Los primeros cinco módulos suman 62 032 B, el 55,3 % de los 112 121 B del archivo.
La compresión comparte secuencias entre módulos, por lo que este ranking orienta qué
cambios medir y el ahorro se verifica sobre el ESM completo.

| Módulo | Bytes en `dist/index.js` |
| --- | ---: |
| `src/ui/ArticleVoiceElement.ts` | 29 052 |
| `src/infrastructure/dom/DomArticleSource.ts` | 9 424 |
| `libs/reader/src/core/domain/TextNormalizer.ts` | 9 282 |
| `src/infrastructure/engines/MossServerEngine.ts` | 7 398 |
| `src/infrastructure/engines/WebSpeechEngine.ts` | 6 876 |
| `libs/reader/src/core/domain/number-words.ts` | 4 970 |
| `libs/reader/src/core/application/NarrationSession.ts` | 4 967 |
| Resto de módulos | 37 701 |
| Bytes sin atribución en el metarchivo | 2 451 |

### ESM de entrada tras #80

`pnpm size:esm` conserva la minificación y compresión de #79. Además, sigue los imports
estáticos de `dist/index.js`, mide cada archivo por separado y comprueba que la suma sea de
15 000 B como máximo. También imprime el tamaño de cada módulo diferido y la suma de todos
los módulos JavaScript distribuidos. El paquete npm y el CDN sirven los módulos desde el
mismo directorio que `dist/index.js`.

| Cambio acumulado | Entrada con imports estáticos, min+gzip | Ahorro acumulado frente a #79 |
| --- | ---: | ---: |
| Línea base #79 | 22 374 B | — |
| Diferir motores y salida de audio | 19 689 B | 2 685 B |
| Diferir la lógica de reproducción de `ArticleVoiceElement` | 18 368 B | 4 006 B |
| Cargar los adaptadores del DOM al montar el lector | 15 876 B | 6 498 B |
| Reutilizar el núcleo de `index.js` desde los módulos diferidos | 14 656 B | 7 718 B |
| Versión final con el manejo de carga y las fábricas de reproducción | **14 697 B** | **7 677 B (34,3 %)** |

El gzip de `dist/index.js` pasa de 30 942 B a 20 419 B. Al montar un lector, la detección y
el resaltado añaden 3 002 B min+gzip. La página con el lector montado usa **17 699 B** hasta
`ready`, 4 675 B menos que #79 y 2 699 B por encima de RNF-PERF-12. La primera reproducción
carga otros 7 069 B min+gzip. La suma de todos los módulos publicados es **24 768 B**,
2 394 B más que el ESM monolítico de #79 al comprimir cada archivo por separado.

### Lector montado hasta `ready` (#83)

Ejecuta `pnpm exec playwright install chromium`, `pnpm size:esm` y `pnpm test:package`.
La prueba abre `test/package/fixtures/snippet.html` en Chromium y registra las solicitudes
de módulos de `dist/` hasta `article-voice:ready`, antes de pulsar Play. Guarda las rutas
únicas, los bytes por archivo y la suma en `esm-hasta-ready.json` dentro del directorio
de resultados de la prueba. Para medir cada módulo del build estándar de tsup usa la misma
función que `pnpm size:esm`, con esbuild en modo ESM/ES2022 y gzip predeterminado de Node.

Medición del 30 de noviembre de 2026, con Node 26.13.0, tsup 9.0.0, esbuild 0.28.2 y
Playwright 1.65.1. El ESM de entrada tuvo el mismo SHA-256 con y sin `--metafile`.

| Medición | #80 | #83 | Límite |
| --- | ---: | ---: | ---: |
| Entrada con imports estáticos (RNF-PERF-01) | 14 697 B | **14 990 B** | 15 000 B |
| Hasta `article-voice:ready` (RNF-PERF-12) | 17 699 B | **14 990 B** | 15 000 B |

Chromium solicitó únicamente `/dist/index.js` antes de `ready`. La detección del artículo
viaja en la entrada y el resaltado se inicializa con la reproducción. El peso hasta
`ready` baja 2 709 B respecto a #80. `api:check` confirma la API pública y las pruebas
de paquete y E2E cubren el montaje, la reproducción y el resaltado.

### Holgura de entrada y montaje (#106)

Medición del 2 de diciembre de 2026 en Windows con Node 26.13.0, pnpm 10.8.0, tsup 9.0.0,
esbuild 0.28.2 y Chromium de Playwright 1.65.1. Para reproducirla, ejecuta
`pnpm size:esm` y `pnpm test:package` según el procedimiento anterior.

| Medición min+gzip | Antes de #106 | #106 | Límite | Margen |
| --- | ---: | ---: | ---: | ---: |
| Entrada con imports estáticos (RNF-PERF-01) | 14 999 B | **14 698 B** | 15 000 B | 302 B |
| Hasta `article-voice:ready` (RNF-PERF-12) | 14 999 B | **14 698 B** | 15 000 B | 302 B |

Chromium registró únicamente `/dist/index.js` en `esm-hasta-ready.json`. El módulo de
reproducción crea Pausa, el selector de voz y el indicador de progreso tras la primera
solicitud de reproducción. Detener sigue disponible durante la descarga del módulo.
También se redujo la duplicación al elegir el artículo y el motor, segmentar y normalizar texto.

## Presupuestos de la voz

| ID | Métrica | Objetivo | Cómo se mide |
| --- | --- | --- | --- |
| RNF-PERF-10 | Play → primer audio (modelo en caché) | ≤ 2 s p95 Ref-D WebGPU; ≤ 4 s Ref-D-wasm ⚑ | `performance.now()` entre clic y primer `AudioChunk` reproducido, 20 repeticiones |
| RNF-PERF-11 | RTF (tiempo de síntesis / duración del audio) | ≤ 0.5 WebGPU; ≤ 0.8 WASM ⚑ | Por segmento, mediana y p95 en un artículo de 10 min |
| RNF-PERF-11b | Vacíos de búfer | 0 en 10 min en Ref-D | Contador de underruns del AudioWorklet |
| RNF-PERF-13 | Tareas largas en el hilo principal | 0 > 50 ms | PerformanceObserver `longtask` |
| RNF-PERF-14 | Memoria pico | ⚑ | DevTools |
| RNF-PERF-15 | Preparación del motor con caché (crear sesiones) | ≤ 3 s Ref-D ⚑ | Medido en el worker |

### Primer audio y continuidad con `moss-server` real (#102)

Ejecuta estos comandos desde la raíz del repositorio con Node ≥ 22, pnpm y Python 3.11.

```sh
pnpm install --frozen-lockfile
export PLAYWRIGHT_BROWSERS_PATH=0
pnpm exec playwright install chromium
python3.11 -m venv spikes/t000-moss-browser/.venv
spikes/t000-moss-browser/.venv/bin/python -m pip install onnxruntime==1.32.0 sentencepiece==0.2.3 numpy==2.4.6
pnpm test:moss-real --performance
```

En PowerShell, usa `$env:PLAYWRIGHT_BROWSERS_PATH = '0'`, invoca Python 3.11 para crear el
venv y usa `spikes/t000-moss-browser/.venv/Scripts/python.exe` para instalar sus dependencias.
El arnés de `scripts/moss-e2e/` descarga los pesos públicos de
MOSS-TTS-Nano y del códec en las revisiones de T-000, y el runtime oficial fijado en
`weights.mjs`. Arranca el modelo en CPU, lo calienta y lo sirve a través del servidor de
referencia con `BACKEND=upstream`. El resultado se guarda en `temp/moss-e2e-report.json` con
las 20 muestras, los cortes individuales y la comparación con ambos umbrales. Reserva
al menos diez minutos para la narración. El código de salida indica si la medición pudo
completarse.

- **Primer audio.** 20 clics en páginas nuevas, con el lector listo y el modelo caliente.
  Cada página sintetiza la misma frase en español («El texto se divide en frases cortas para
  que la voz arranque pronto.»). Se mide desde el clic hasta la primera muestra PCM renderizada
  por el AudioWorklet, trasladada al reloj del navegador con `AudioContext.getOutputTimestamp()`.
  El p95 es la muestra 19 de las 20 ordenadas.
- **Continuidad.** Una página reproduce a 1× un artículo en español que repite las diez
  oraciones de `scripts/moss-e2e/performance.mjs`, una por párrafo (66–144 caracteres por
  segmento). Se observan los primeros 600 s de PCM consumido.
  Se cuenta cada intervalo en que el AudioWorklet queda sin PCM después de iniciar y antes de
  volver a consumirlo. Incluye tanto los vacíos dentro de los segmentos como los que siguen
  al último fragmento de un segmento. Las pausas codificadas en el PCM forman parte de la
  narración. El contador nativo de underruns se registra por separado y solo cubre cortes
  dentro de un segmento.

El primer intento conservó párrafos con varias oraciones, con segmentos de hasta 280
caracteres, y terminó con `AV_SERVER_ERROR` antes de producir un resultado de continuidad.
La medición completa corresponde a los segmentos de una sola oración.

Medición del **1 de diciembre de 2026** (hora de Ciudad de México), sobre `72016f0`.
Windows 10 (19045), Intel Core i7-12700 (20 hilos lógicos), 31,7 GiB de RAM,
Chromium 159.0.8154.6 sin interfaz, Node 26.13.0, pnpm 10.8.0 y Python 3.11.5.
ONNX Runtime 1.32.0 usó cuatro hilos de CPU. Se usó la voz Nathan, PCM mono de
16 bits a 48 kHz y HTTP por loopback. La salida se midió con el reloj de audio del
navegador. Las cifras corresponden a este equipo de escritorio y a esta entrada.

| Métrica | Resultado | Umbral | Evaluación |
| --- | ---: | ---: | --- |
| Primer audio, p95 de 20 reproducciones | **2,772 s** | ≤ 2,000 s | **Incumple por 0,772 s** |
| Cortes en 10 min de PCM, incluidos los límites de segmento | **0** | 0 | **Cumple** |

Las 20 muestras de primer audio estuvieron entre 2,227 y 2,793 s. Durante los 600 s
de reproducción se completaron 90 segmentos. Hubo 0 cortes dentro de los segmentos,
0 en las transiciones y 0 underruns del procesador. El informe JSON de la corrida
conserva las muestras con su precisión original.

## Pruebas de carga

No hay tráfico propio: la "carga" es un artículo largo. Casos:

- **Artículo largo:** 200 000 caracteres (RN-12) — segmentación ≤ 100 ms, sin tareas largas.
- **Sesión larga:** 60 min de narración — memoria estable (sin crecimiento > 10 % tras el minuto 5).
- **`moss-server`:** con un servidor local, 20 narraciones simultáneas desde 20 pestañas para
  documentar cuánto aguanta un servidor de CPU de referencia (dato para integradores, no un requisito del paquete).

Herramientas: tinybench para dominio (normalizador, segmentador, detector), Playwright para
navegador, y el arnés del spike para la inferencia.
