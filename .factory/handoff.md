# Handoff

- 2026-11-30 · #82. Jest excluye `temp/` durante el rastreo de Haste. La prueba en `scripts/jest-discovery.spec.ts` reproduce la colisión de `article-voice` con la configuración anterior y verifica el listado con caché fría.
- Pasaron `pnpm test` y `pnpm verify` con 411 pruebas en 29 suites. `pnpm exec jest --listTests` omitió `temp/` y conservó `scripts/release.spec.ts` y las suites de `src/`, `libs/` y `examples/`. Se retiró la copia de aceptación.
- Siguiente paso. La fábrica puede publicar el cambio de #82. El presupuesto del lector montado ya está asignado a #83.
