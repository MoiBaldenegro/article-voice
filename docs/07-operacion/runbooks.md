# Runbooks y playbooks

- **Estado:** Aprobado

En una librería, "producción" es el registro de npm y los proyectos de quienes la instalan. Los
incidentes son versiones rotas, problemas de seguridad o una publicación comprometida.

## RB-01 · Versión rota publicada

**Señal:** issues que reportan que la versión X.Y.Z rompe algo que funcionaba, o falla la prueba de humo.

1. Confirmar con la prueba de humo o reproduciendo el issue.
2. Si es grave, **deprecar** la versión (no se despublica: rompe a quien ya la fijó):
   `npm deprecate <paquete>@X.Y.Z "Rota: usa X.Y.Z+1. Ver <issue>"`.
3. Si `latest` apunta a la rota y la anterior estaba bien:
   `npm dist-tag add <paquete>@<anterior> latest` mientras sale el arreglo.
4. Arreglo por el flujo normal: PR `fix:` + changeset patch → versión nueva.
5. Postmortem si afectó a usuarios ([plantilla](postmortems/0000-plantilla.md)).

## RB-02 · Vulnerabilidad reportada

1. Llega por el canal privado de [SECURITY.md](../../SECURITY.md); se acusa recibo en ≤ 3 días hábiles.
2. Reproducir y evaluar severidad (CVSS).
3. Abrir un **GitHub Security Advisory** privado; preparar el arreglo en su fork privado.
4. Publicar la versión corregida, luego el advisory (pide CVE) y deprecar las versiones afectadas.
5. Agradecer al reportante si así lo desea.

## RB-03 · Publicación comprometida o sospechosa

**Señal:** una versión estable que no coincide con el artefacto aprobado de `release.yml`, o cambios
inesperados en el owner.

1. Deprecar de inmediato la versión sospechosa con un mensaje de advertencia.
2. Revisar los owners del paquete en npm y el historial de la configuración de Trusted Publishing.
3. Rotar todo lo que tenga acceso: 2FA, sesiones de npm y GitHub.
4. Contactar a soporte de npm para retirar la versión (malware sí justifica despublicar).
5. Advisory público y postmortem.

## RB-04 · Falla el pipeline de publicación

1. Ver el log del job `release`. Corregir cualquier fallo de verificación, empaquetado o prueba de humo
   y reintentar el job.
   Si `changesets/action` falla al crear el PR con `GitHub Actions is not permitted to create or approve pull requests`,
   un administrador debe activar **Allow GitHub Actions to create and approve pull requests** en
   **Settings → Actions → General → Workflow permissions** y guardar el cambio. El job `release` ya
   solicita `pull-requests: write`. Al reintentar, confirmar que **Release** termina en verde y que
   **Version Packages** apunta a `main`.
2. Si la publicación devuelve `E404` o `ENEEDAUTH`, comprobar la
   [configuración de Trusted Publishing](ci-cd.md#configuración-única-de-npm-trusted-publishing):
   owner, repo, `release.yml`, entorno `npm-publish` y permiso de publicación directa `npm publish`.
   Si el script informa que OIDC no está disponible, comprueba `id-token: write` en el job.
   Si npm informa `Failed token exchange request`, un administrador del paquete debe revisar
   el Trusted Publisher en npm. Una conexión nueva vence si su primera publicación tarda más
   de dos días. Si venció, elimínala y créala de nuevo.
   Después ejecuta **Run workflow** de Release en `main` con la misma versión.
3. Si la versión ya existe, compara `npm view article-voice@<versión> dist.integrity` con la integridad
   del tarball aprobado. Si coincide, completa la prueba de humo y el tag y release de GitHub.
