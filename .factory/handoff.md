# Handoff

- 2026-11-30 · #83. La detección DOM se incluye en la entrada. El resaltado y los controles internos de reproducción se inicializan al arrancar Play. El build aplica minificación sintáctica de esbuild. La prueba en Chromium escribe `esm-hasta-ready.json` y usa el mismo medidor que `pnpm size:esm`.
- Chromium solicitó solo `/dist/index.js` antes de `article-voice:ready` (14 990 B min+gzip, 10 B de margen). `size:esm` dio la misma cifra para la entrada. El resultado y la reproducción están en `docs/06-calidad/rendimiento.md`.
- Pasaron `pnpm verify` (411 pruebas en 29 suites), `pnpm api:check`, `pnpm size:esm` y las suites Chromium de paquete (3), E2E (9) y accesibilidad (3). Por las restricciones de rutas de este sandbox, tsup corrió con `subst` sobre `temp/issue-83`. Las suites Chromium usaron el mismo build desde la ruta real y los servidores se cerraron en `finally`. Node 22.16.0 dio los mismos bytes al comprimir el ESM minificado.
- Siguiente paso. La fábrica puede ejecutar su suite y publicar el cambio de #83. Los pendientes de idioma, velocidad y latencia de MOSS real ya están registrados en #70.
