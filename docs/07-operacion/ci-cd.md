# Pipeline de CI/CD

- **Estado:** Aprobado · **Base:** [ADR-0007](../03-arquitectura/adr/0007-semver-changesets-y-provenance.md)

## Flujo

```mermaid
flowchart LR
  PR[PR] --> CI{ci.yml}
  CI -->|verde + revisión| M[main]
  M --> R[release.yml]
  R -->|hay changesets| VPR[PR "Version Packages"]
  VPR -->|se fusiona| M
  R --> PACK[Tarball verificado]
  PACK --> PUB[Publicación manual en npm]
  PUB --> LANDING[PR de actualización de la landing]
```

## `ci.yml` (cada PR y cada push a `main`)

| Etapa | Qué valida | Falla si… |
| --- | --- | --- |
| 1. Setup | `pnpm install --frozen-lockfile` | El lockfile no coincide |
| 2. Título del PR | commitlint sobre el título | No es Conventional Commit |
| 3. Formato y lint | Prettier, ESLint, reglas de capas | Hay errores |
| 4. Tipos | `tsc --noEmit` | Hay errores |
| 5. Pruebas | Jest con cobertura + Playwright en Chromium, Firefox y WebKit | Falla una prueba o la cobertura baja |
| 6. Build | tsup | No compila |
| 7. Contrato | `api-extractor` compara `etc/*.api.md` | El contrato cambió sin actualizar el reporte |
| 8. Empaquetado | publint, `@arethetypeswrong/cli`, `test:package` (Vite y HTML sin bundler) | El paquete no es consumible |
| 9. Tamaño | size-limit | Se excede el presupuesto |
| 10. Seguridad | `pnpm audit --prod`, revisión de licencias, CodeQL (semanal y en PR) | Vulnerabilidad alta o licencia incompatible |
| 11. Changeset | Si cambia `src/` o `libs/`, hay changeset (o etiqueta `no-release`) | Falta |

## `release.yml` (push a `main`)

- `changesets/action`: si hay changesets, abre o actualiza el PR **Version Packages**
  (sube versiones y escribe el CHANGELOG).
- En cada push, Release ejecuta `verify` y `api:check`, empaqueta el build con `pnpm pack` y
  comprueba en un directorio limpio que npm pueda instalar el tarball y que Node pueda importarlo.
- El tarball validado queda en el artefacto `npm-package-<intento>` de la ejecución.
- Pages se ejecuta tras un Release exitoso y exige que jsDelivr sirva el módulo fijado en el snippet.

## Publicación manual desde el PR de versión

1. Tras fusionar el PR de versión, descarga `article-voice.tgz` del Release exitoso del commit
   integrado. Para una versión ya preparada, como la 0.2.0, usa el Release exitoso del commit aprobado.
   Comprueba la versión con `tar -xOf article-voice.tgz package/package.json`.
2. Con una cuenta autorizada en npm, publica ese tarball con
   `npm publish ./article-voice.tgz --access public --tag latest --provenance=false`.
3. En un directorio limpio, instala la versión exacta con `npm install article-voice@<versión>` y
   ejecuta `node --input-type=module -e "await import('article-voice')"`. Crea el tag y el GitHub
   Release para el commit del artefacto.
4. Cuando el módulo esté disponible en jsDelivr, actualiza por PR la
   [landing y sus referencias de instalación](../04-diseno/ui/landing/README.md#reglas).

## Endurecimiento del pipeline

- Acciones de terceros fijadas por **SHA** completo, actualizadas por Dependabot.
- `permissions` mínimos por job (por defecto `contents: read`).
- El job de Nightly que puede publicar corre en el entorno protegido `npm-publish`.
- Dependabot semanal para `devDependencies` y GitHub Actions.

## `nightly.yml` (cada noche y a demanda)

Corre `verify`, `api:check` y `size`. Si hay changesets pendientes, publica una versión snapshot
(`0.0.0-nightly-AAAAMMDD…`) con la etiqueta `next`, vía Trusted Publishing y provenance. Sin changesets
pendientes no publica nada. Nightly requiere además la variable `NPM_PUBLISH_ENABLED=true`.

## Cómo preparar `0.0.1-next.0` con Changesets

1. En una rama: `pnpm changeset pre enter next`, luego `pnpm changeset` (patch, nota para el
   usuario). Commit de `.changeset/` y PR.
2. Al fusionar a `main`, `release.yml` abre el PR **Version Packages**, que sube la versión a
   `0.0.1-next.0` y escribe el CHANGELOG.
3. Sigue el flujo manual con el tarball de esa versión y usa `--tag next`.
4. Verificar: `npm view article-voice dist-tags` muestra `next: 0.0.1-next.0`.
5. Para salir de prerelease: `pnpm changeset pre exit` en un PR.

Validar los workflows en local: `actionlint .github/workflows/*.yml`.
