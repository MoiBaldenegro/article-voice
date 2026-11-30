# Handoff

- 2026-11-30 · #81. Revisé la visión contra `main` (`cc068e9`), actualicé `docs/architecture.md` con la carga diferida de #80 y ordené en `docs/backlog.md` los pendientes y el checklist de producción.
- Reproduje el fallo de Jest con el clon parcial de #80 y moví la copia de `temp/issue-80` a `temp/node_modules/issue-80`. Pasaron `pnpm test` y `pnpm verify` con 410 pruebas en 28 suites, cinco pruebas del publicador y 17 en Chromium.
- `pnpm size:esm` devolvió 14 697 B min+gzip de entrada, 17 699 B hasta `ready` (suma de entrada y módulo de contenido) y 24 768 B en total. El comando desde la raíz falló con acceso denegado al resolver `tsup.config.ts`; funcionó en una copia bajo `temp/node_modules/issue-81-size` con `subst`. Los módulos probados en Chromium coincidieron byte por byte con ese build.
- `productionReady: false`. Siguen pendientes los fallos de idioma y velocidad de #70 y el presupuesto del lector montado. `.factory/outbox/result.json` propone corregir el descubrimiento de Jest y cerrar RNF-PERF-12.
- Siguiente paso. Ejecutar el issue constructor p1 de Jest con una copia de prueba en `temp/` y comprobar que desaparecen tanto las suites duplicadas como el aviso de Haste. Dar seguimiento a los bugs ya registrados en #70.
