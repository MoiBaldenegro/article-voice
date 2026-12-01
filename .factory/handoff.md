# Handoff

- 2026-12-01 · #92 completado como constructor. Las referencias de bloque identifican el
  contenedor y el tramo de texto separado por bloques anidados. El resaltado aplica los offsets
  al tramo correspondiente y conserva el HTML del artículo.
- La regresión falló con el build anterior al resaltar «Introducción de la se» durante el cierre.
  Con la corrección, Chromium recorre los tres segmentos con PCM simulado, comprueba cada rango de
  `CSS.highlights` y compara el HTML mientras reproduce y después de detener.
- Pasaron `pnpm verify` (411 pruebas, 29 suites), `pnpm test:e2e` (16) y `pnpm test:package` (3).
  La prueba de paquete midió 14 998 B min+gzip hasta `article-voice:ready` (límite de 15 000 B).
  Para las suites de navegador se usó una copia bajo `temp/issue-92` con `subst` para tsup.
  Un arnés local cerró los servidores en `finally`. El servidor de paquete usó la ruta real
  porque Vite/Rolldown rechazaba la ruta mapeada del HTML.
- Siguiente paso. La fábrica integra y publica los cambios de #92. El siguiente trabajo de producto
  sigue siendo la precedencia del idioma, ya planificada en #70.
