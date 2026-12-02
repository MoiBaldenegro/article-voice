# Handoff

- 2026-12-01 · #102 (constructor). `pnpm test:moss-real --performance` mide 20 arranques y 600 s de PCM con Chromium, MOSS-TTS-Nano ONNX y el servidor de referencia. El informe y el comando están en `docs/06-calidad/rendimiento.md`.
- El p95 fue 2,772 s frente a 2 s. La narración de segmentos de una oración completó 90 segmentos y registró cero cortes dentro de los segmentos y en sus límites. El primer intento, con segmentos de hasta 280 caracteres, terminó con `AV_SERVER_ERROR`.
- Pasaron `pnpm verify` (418 pruebas), `pnpm test:moss-real` y el modo de rendimiento. Los dos modos con pesos se ejecutaron en una copia de trabajo bajo `subst` por el acceso de esbuild a los ancestros en este sandbox. Los datos de rendimiento están en `temp/moss-e2e-report.json`.
- Tras publicar #102, usar el mismo arnés para reducir el p95 a ≤ 2 s y añadir un caso de narración con segmentos de varias oraciones que compruebe la continuidad.
