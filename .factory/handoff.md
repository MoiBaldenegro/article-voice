# Handoff

- 2026-12-01 · #94 completado. El resaltado divide los rangos de una frase al encontrar
  un nodo que la extracción excluye. Mantiene el texto enviado a moss-server y el HTML
  del artículo, y quita los rangos al detener.
- La regresión de Chromium con PCM simulado comprueba el texto narrado alrededor del
  botón y del elemento visible con `data-av-skip`. Falló con el build anterior por la
  intersección y pasó con el cambio. También pasó la regresión de la lista anidada de #92.
- Pasaron `pnpm verify` (411 pruebas en 29 suites), `pnpm api:check` y las 23 pruebas
  Chromium de E2E, accesibilidad y paquete. `pnpm test:package` confirmó 15 000 B
  min+gzip hasta `article-voice:ready`. Para sortear el acceso denegado de esbuild en la
  ruta original, se usó una copia en `temp/issue-94` con `subst` para el build y un
  arnés local que cerró los servidores al terminar.
- `productionReady: false`. La fábrica puede validar y publicar el cambio de #94.
  El siguiente paso de producto es resolver la precedencia del idioma del artículo,
  pendiente p1 ya planificado en #70.
