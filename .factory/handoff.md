# Handoff

- 2026-12-01 · #91 completado como planificador en `main` (`223ea03`). `docs/architecture.md`
  y `docs/backlog.md` reflejan que #89 y #90 completaron los saltos visibles y la duración inicial.
- `pnpm verify` pasó con 411 pruebas en 29 suites. El build de tsup, API Extractor y el límite
  de entrada se verificaron sobre una copia del código en `temp/issue-91` con `subst`, por el
  fallo de acceso de esbuild al compilar desde la ruta original. Sobre ese build pasaron 15 E2E,
  3 pruebas de accesibilidad y 3 de paquete en Chromium. Hasta `article-voice:ready` se midieron
  14 996 B min+gzip.
- `productionReady: false`. Se propone un p2 de construcción en `.factory/outbox/result.json`
  por un fallo de resaltado confirmado con PCM simulado. Siguen registrados los pendientes de
  idioma, velocidad y medición del #70.
- Siguiente paso. Retomar la precedencia de idioma (p1, planificado en #70). Para el nuevo p2,
  añadir el caso texto–lista–texto a la regresión de resaltado de `test/e2e/e2e.pw.ts` y corregir
  la correspondencia entre los offsets del bloque extraído y el rango DOM.
