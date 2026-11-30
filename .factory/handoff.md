# Handoff

- 2026-11-30 · #89 completado. Los botones Anterior y Siguiente se crean al iniciar la reproducción y se muestran durante `playing` y `paused`. Ambos usan botones nativos con texto localizado. Anterior en el primer segmento repite la síntesis desde su inicio. Siguiente queda deshabilitado en el último.
- Pasaron `pnpm verify` (411 pruebas), 13 E2E, 3 de accesibilidad y 3 de paquete en Chromium. La carga hasta `article-voice:ready` fue de 14 991 B min+gzip de un máximo de 15 000 B. También pasó API Extractor.
- El build estándar de tsup se ejecutó en `temp/issue-89` con `subst` porque el sandbox de Windows impide a esbuild leer directorios ancestros desde la ruta habitual. Playwright usó el artefacto resultante y los servidores de prueba se cerraron al terminar.
- Siguiente paso. Integrar #89 mediante la fábrica y continuar con #90, que ya está abierto.
