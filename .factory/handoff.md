# Handoff

- 2026-12-01 · #93 completado como planificador. Se revisó `main` en `73357b5`
  contra la visión, los requisitos y el backlog. Se actualizaron `docs/architecture.md`
  y `docs/backlog.md`. #92 queda respaldado por la regresión de la lista anidada.
- Chromium con PCM simulado confirmó que «Compartir» dentro de un botón se omite
  de la síntesis, aunque el rango en `CSS.highlights` incluye el botón. El resultado
  propone un p2 de constructor para ese caso. Los cuatro pendientes de #70 conservan
  su prioridad y referencia en el backlog.
- Pasaron `pnpm verify` (411 pruebas en 29 suites), API Extractor y las 22 pruebas de
  Chromium de E2E, accesibilidad y paquete. La entrada y el lector hasta
  `article-voice:ready` midieron 14 998 B min+gzip. El build en la ruta original
  falló por acceso a directorios ancestros de esbuild. Se verificó con una copia bajo
  `temp/issue-93` y `subst`.
- `productionReady: false`. Siguiente paso de producto: resolver la precedencia del
  idioma del artículo (p1 de #70). El p2 de resaltado ya cuenta con criterios de salida
  en `.factory/outbox/result.json`.
