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
  PACK --> PUB[Publicación automática en npm con OIDC]
  PUB --> LANDING[Pages comprueba el CDN y despliega]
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
- Sin changesets pendientes, `changesets/action` publica las versiones todavía ausentes en npm,
  crea sus tags y releases en GitHub. Si la versión ya existe no vuelve a publicarla.
- El merge en `main` autoriza la publicación estable; no requiere `NPM_PUBLISH_ENABLED`.
  También se puede reintentar con **Run workflow** en `main`.
- Pages se ejecuta tras un Release exitoso y exige que jsDelivr sirva el módulo fijado en el snippet.

### Landing (GitHub Pages) y el artefacto intermitente

`pages.yml` sube el artefacto con un nombre por intento (`github-pages-<intento>`) para que
re-ejecutar no deje dos artefactos con el mismo nombre. GitHub tarda en exponer un artefacto
recién subido en su servicio de resultados, así que `actions/deploy-pages` puede responder
«No artifacts named … were found» justo después de una subida correcta
([actions/deploy-pages#451](https://github.com/actions/deploy-pages/issues/451)). Por eso el
despliegue se reintenta hasta tres veces (15 s y 45 s de espera entre intentos) **sin volver a
subir el artefacto**; el último intento decide el resultado del job. No añadir `continue-on-error`
al último intento, ni reintentar subiendo el artefacto otra vez: eso dejaría dos artefactos con
el mismo nombre y el despliegue fallaría igual.

## Configuración única de npm Trusted Publishing

En <https://www.npmjs.com/package/article-voice/access>, un administrador del paquete debe añadir
un **Trusted Publisher** de GitHub Actions con estos valores exactos:

| Campo | Valor |
| --- | --- |
| Organization or user | `MoiBaldenegro` |
| Repository | `article-voice` |
| Workflow filename | `release.yml` |
| Environment name | `npm-publish` |
| Allowed actions | habilitar `npm publish` (publicación directa) |

El entorno `npm-publish` ya existe en GitHub. Release solicita `id-token: write` y usa npm >=11.5.1
con Node 22.14 o superior. No necesita un token npm ni una sesión local del agente.
`scripts/publish.cjs` publica el tarball verificado directamente con npm actualizado y después
ejecuta `changeset git-tag`, conservando el reporte que usa la acción para crear el GitHub Release.
Así evita depender del npm incluido con pnpm. Una versión ya publicada no se publica otra vez;
un fallo de red o autenticación detiene el proceso antes de crear tags.
La confianza se configura en npm, no en los secrets de GitHub. Para Nightly se añade otro publisher
con `nightly.yml`; sigue siendo optativo mediante `NPM_PUBLISH_ENABLED=true`.

Referencia: <https://docs.npmjs.com/trusted-publishers/>.

## Publicación manual de contingencia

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
- Release y Nightly publican en el entorno `npm-publish`.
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
3. Al fusionar el PR de versión, Release publica automáticamente la prerelease en `next`.
4. Verificar: `npm view article-voice dist-tags` muestra `next: 0.0.1-next.0`.
5. Para salir de prerelease: `pnpm changeset pre exit` en un PR.

Validar los workflows en local: `actionlint .github/workflows/*.yml`.
