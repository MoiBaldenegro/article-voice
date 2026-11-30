# Handoff

- 2026-11-30 · #79. `pnpm size:esm` ejecuta tsup con su configuración estándar, mide gzip y min+gzip del mismo `dist/index.js` y ordena los aportes de cada módulo según el metarchivo. Borra el metarchivo auxiliar tras leerlo.
- La línea base de RNF-PERF-01/12 quedó en `docs/06-calidad/rendimiento.md`. Mide 30 942 B gzip y 22 374 B min+gzip. La brecha frente a 15 000 B es de 7 374 B (33,0 %). `ArticleVoiceElement.ts` es el mayor aporte sin comprimir, con 29 052 B.
- `pnpm verify` pasó con 409 pruebas en 28 suites, tipos, lint y formato. El build estándar y `pnpm size:esm` pasaron en una copia de las fuentes dentro del workspace, accesible mediante una unidad temporal `subst`. Los dos ESM dieron el mismo SHA-256. Se liberó la unidad al terminar.
- Siguiente paso. La fábrica puede publicar #79. El trabajo propuesto en el resultado reduce el ESM hasta 15 000 B min+gzip y verifica el ahorro con `pnpm size:esm`.
