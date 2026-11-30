# Handoff

- 2026-11-30 · #76 implementado. Al iniciar o reanudar un lector, el anterior del mismo documento queda en pausa con su segmento. Media Session sigue al lector que toma el turno. En Web Speech se pausa la locución nativa y, si otro lector usa la cola del navegador, se vuelve a hablar el segmento pausado cuando recupera el turno.
- La regresión en Chromium con dos artículos y un servidor PCM simulado verifica el silencio y el traspaso en ambos sentidos. Otra prueba instrumenta la cola de Web Speech en Chromium. Pasaron las ocho pruebas E2E y las 401 de `pnpm verify`. API Extractor pasó con el bundle de Vite y las declaraciones de tsup porque esbuild devolvió «Acceso denegado» al resolver `tsup.config.ts` en el sandbox.
- Siguiente paso. La fábrica puede integrar #76 después de ejecutar su suite y el build estándar. El backlog de #70 ya registra la selección de idioma y los ajustes de velocidad pendientes.
