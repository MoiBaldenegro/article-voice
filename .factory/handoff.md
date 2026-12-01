# Handoff

- 2026-12-01 · #90 completado. El botón inicial muestra la estimación de `article.durationMs` redondeada hacia arriba a minutos. Chromium cubre 900 palabras a velocidad predeterminada en es/en, la redetección, la ausencia de artículo y la etiqueta Reanudar.
- Las pruebas de cancelación de Moss esperan a que el servidor reciba el POST antes de cancelar, para que una petición tardía no se contabilice en la prueba de redirecciones.
- Pasaron `pnpm verify` (411 pruebas), 15 E2E, 3 de accesibilidad y 3 de paquete en Chromium. La prueba de paquete midió 14 996 B min+gzip hasta `article-voice:ready`, de un máximo de 15 000 B. Se usó el build de tsup en `temp/issue-90` con `subst` y se cerraron los servidores al terminar.
- Siguiente paso. Integrar #90 mediante la fábrica. El siguiente pendiente de producto ya está planificado en #70 y `docs/backlog.md`: aplicar el idioma del artículo o de su ancestro.
