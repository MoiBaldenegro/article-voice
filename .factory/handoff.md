# Handoff

- #59 queda en `done`. El componente sin servidor prioriza variantes locales mejoradas del idioma del artículo, seguido de la voz predeterminada del navegador. Conserva la selección por atributo o preferencia y mantiene los IDs de voces en el orden de enumeración original.
- Se añadieron pruebas unitarias y de integración, se documentó el comportamiento en el README y se agregó el changeset `local-browser-voices.md`.
- `pnpm.cmd verify` pasó con 26 suites y 373 pruebas. En `pnpm.cmd api:check`, esbuild volvió a fallar con `Cannot read directory "../../../..": Acceso denegado` y no pudo resolver `tsup.config.ts`. Se generaron las declaraciones por separado y el informe de API coincidió con el del repositorio después de normalizar la ruta de la declaración en un aviso preexistente.
- Siguiente paso para la fábrica: publicar los cambios de #59 tras pasar sus verificaciones y el build estándar en CI.
