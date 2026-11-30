# Handoff

- 2026-11-30 · #84. Revisé `main` (`ce8f622`) contra la visión y actualicé `docs/architecture.md`
  y `docs/backlog.md`. #82 cerró el problema de Jest con `temp/`. #83 cumplió los 15 kB hasta
  `article-voice:ready`. Siguen pendientes el idioma, las dos correcciones de velocidad y la
  medición con MOSS real de #70.
- Pasaron `pnpm verify` (411 pruebas en 29 suites), API Extractor, `pnpm size:esm` y 15 pruebas
  Chromium de paquete, E2E y accesibilidad. El build estándar usó `subst` con `temp/issue-83`
  por el error de acceso de esbuild desde la ruta habitual. Los tres ESM usados en Chromium
  coincidieron con ese build.
- `productionReady: false`. En Chromium, al detener o retirar el lector mientras espera
  `GET /v1/audio/voices`, la respuesta aún desencadena síntesis y reproducción. La ruta exacta
  para reproducirlo está en `docs/backlog.md` y hay un arnés local en `temp/issue-84-stop.mjs`.
- Siguiente paso. Ejecutar el p1 propuesto en `.factory/outbox/result.json`: cancelar la preparación
  al detener o retirar el lector y añadir una regresión con descubrimiento de voces demorado.
