# Handoff

- 2026-12-01 · #95 completado sobre `main` (`8deb55d`). Se actualizaron la arquitectura y el
  backlog. La regresión de #94 confirma que el resaltado excluye los nodos omitidos.
- Pasaron `pnpm verify` (411 pruebas, 29 suites), API Extractor y 23 pruebas de Chromium
  (17 E2E, 3 de accesibilidad y 3 de paquete). El build de tsup se hizo bajo `temp/issue-95`
  con `subst` por el error de acceso de esbuild en la ruta del clon. El ESM inicial y la
  carga hasta `article-voice:ready` midieron 15 000 B min+gzip.
- `productionReady: false`. Chromium mostró que la CSP de RNF-COMP-04 rechaza el módulo
  del AudioWorklet. El lector queda en `playing` en el segmento 0 sin error aunque el servidor
  envíe PCM. Los cuatro pendientes ya planificados en #70 siguen registrados.
- Siguiente paso: tomar el p1 de `.factory/outbox/result.json` y añadir una regresión con el
  paquete servido desde el mismo origen, la CSP documentada y PCM simulado. La reproducción
  debe avanzar hasta `ended` y los fallos de carga deben permitir reintentar.
