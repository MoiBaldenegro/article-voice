# Handoff

- 2026-11-30 · #72. Revisé el MVP en `main` (`c3079ea`) y actualicé `docs/architecture.md` y `docs/backlog.md`. El resultado está en `.factory/outbox/result.json` con `status: done` y `productionReady: false`.
- Reproduje dos fallos p1. Un POST de síntesis sin PCM queda pendiente y no activa el respaldo. Un error de síntesis al pausar cierra la sesión pero deja `paused` y omite el error. Conservé los cinco pendientes del #70 sin volver a proponerlos.
- Pasaron `pnpm verify` (385 pruebas), las cinco pruebas del publicador, seis E2E y tres de paquete en Chromium. El build estándar falló al resolver `tsup.config.ts` por acceso denegado en esbuild. El ESM generado con Vite y las declaraciones de tsup pasaron API Extractor y sirvieron para las pruebas en Chromium.
- npm devuelve `latest=0.2.0`. Validé e importé el tarball descargado con `?review=72`. La URL exacta de jsDelivr devolvió 502 aunque sirvió el módulo con ese parámetro. Pages sigue usando 0.1.0. La comprobación de la URL exacta y el cambio de la landing ya corresponden al #60.
- Siguiente paso. Construir el plazo de síntesis inicial con un servidor falso que no entrega cabeceras o PCM y cubrir el respaldo permitido y `fallback="none"`. Después corregir la transición de error durante la pausa.
