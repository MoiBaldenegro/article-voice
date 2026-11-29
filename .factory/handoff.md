# Handoff

- #57 queda en `needs-human`. En la corrida 46298912057 de Release para `005b4b6`, Changesets completó `pnpm changeset version`. GitHub rechazó la creación del PR por la política de Actions. El job ya declara `pull-requests: write` y usa `GITHUB_TOKEN`.
- Actualicé RB-04 en `docs/07-operacion/runbooks.md` con el diagnóstico, la configuración y la comprobación del reintento.
- `pnpm verify` pasó (26 suites, 363 pruebas). `pnpm api:check` falló localmente en esbuild con `Cannot read directory "../../../..": Acceso denegado` y no pudo resolver `tsup.config.ts`. La ejecución reportada llegó a Changesets, después de `api:check`.
- Siguiente paso: un administrador debe activar **Allow GitHub Actions to create and approve pull requests** en **Settings → Actions → General → Workflow permissions**. Después debe reejecutar Release para el push pertinente a `main` y comprobar que termine en verde y cree o actualice **Version Packages** hacia `main`. Para `005b4b6`, la corrida reportada es https://github.com/MoiBaldenegro/article-voice/actions/runs/46298912057.
