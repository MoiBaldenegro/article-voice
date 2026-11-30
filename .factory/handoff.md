# Handoff

- 2026-11-30 · #86. Revisión de `main` en `8840a33` contra visión, requisitos, API y backlog. Actualicé `docs/architecture.md` y `docs/backlog.md`. #85 ya resuelve la cancelación durante el GET de voces.
- Chromium reprodujo RF-14/HU-08 CA-1. El indicador pasa de `1/12` a `2/12` mientras `progress.remainingMs` baja de 72 000 a 66 000. El tiempo estimado solo está disponible mediante la API.
- Pasaron `pnpm verify` (411 pruebas en 29 suites), API Extractor y 17 pruebas de Chromium. La entrada ESM pesa 14 989 B min+gzip y el camino a `ready` cumple 15 000 B. El build estándar de tsup pasó en una copia local con `subst`, tras el error de acceso de esbuild en la ruta habitual.
- Siguiente paso. Tomar la propuesta p1 de RF-14 en `.factory/outbox/result.json` y cubrir el indicador en la suite de navegador. El idioma, los dos fallos de velocidad y la medición MOSS real siguen en #70. `productionReady: false`.
