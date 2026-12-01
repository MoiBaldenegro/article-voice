# Handoff

- 2026-12-01 · #98 completado. `pages.yml` reintenta el despliegue de Pages tras el fallo
  intermitente «No artifacts named github-pages-<intento> were found» (actions/deploy-pages#451):
  sube el artefacto una sola vez y reintenta `actions/deploy-pages` con esperas de 15 s y 45 s;
  el último intento decide el resultado. La verificación y `environment.url` usan el `page_url`
  del intento que triunfe.
- Validación: `actionlint` (v1.7.12) sin errores sobre `pages.yml` y el YAML parsea. No se tocó
  código ni tests; el árbol solo cambia `.github/workflows/pages.yml` y
  `docs/07-operacion/ci-cd.md`.
- Siguiente paso: la fábrica publica; al volver a ejecutarse Landing, el despliegue debe
  recuperarse aunque el servicio de artefactos tarde en exponer el artefacto. `productionReady`
  sigue en `false` por los pendientes de #70.
