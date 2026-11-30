# Handoff

- #63. Quité `registry-url` de Release para evitar que setup-node cree un `.npmrc` con `NODE_AUTH_TOKEN`. Agregué una prueba de regresión para la configuración OIDC y documenté los campos de Trusted Publisher en RB-04.
- `pnpm verify` pasó 27 suites y 374 pruebas. `pnpm changeset publish-plan` enumeró `article-voice@0.2.0` para `latest`. La versión pública actual en npm es 0.1.0.
- `pnpm api:check` se detuvo en esbuild por acceso denegado en Windows. La generación aislada de declaraciones completó y el reporte alternativo solo difirió en comentarios de advertencia.
- Estado `needs-human`. Siguiente paso: un mantenedor del paquete debe confirmar o configurar Trusted Publisher de GitHub Actions para `MoiBaldenegro/article-voice`, archivo `release.yml`, entorno `npm-publish` y permiso **Allow npm publish**. La siguiente ejecución de Release debe verificar la publicación y su prueba de humo.
