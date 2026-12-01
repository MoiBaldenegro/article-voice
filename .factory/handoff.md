# Handoff

- 2026-12-01 · #96 completado. El build publica `dist/playbackProcessor.js` junto a los
  módulos ESM. Play espera a que el AudioWorklet esté listo antes de iniciar la síntesis.
  Un fallo de carga libera el motor y el contexto, emite `AV_AUDIO_BLOCKED` y permite
  reintentar desde el botón del lector.
- Pasaron `pnpm verify` (411 pruebas en 29 suites), API Extractor y las suites Chromium
  de E2E (18), paquete (3) y audio (2). El build estándar se ejecutó desde una copia en
  `temp/issue-96` con `subst` por el error de acceso de esbuild en Windows. Las suites
  Chromium usaron los servidores del repo con un arnés local que los cierra en `finally`.
  La carga hasta `article-voice:ready` midió 14 999 B min+gzip.
- Siguiente paso: la fábrica puede correr los comandos de CI y publicar el cambio de #96.
  `productionReady` sigue en `false` por los pendientes ya registrados en #70.
