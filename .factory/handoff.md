# Handoff

- Implementación final: scripts/publish.cjs llama directamente a npm publish sobre el tarball
  verificado, seguido de pnpm changeset git-tag con CHANGESETS_OUTPUT heredado para GitHub Release.
  No usa pnpm changeset publish ni npm_config_npm_path. Es idempotente si la versión ya existe
  y aborta ante fallos del registro o publicación. Pasaron 385 pruebas más 4 del publicador.
  Verificar la ejecución 46472121687 para conocer el resultado de la publicación directa con OIDC.

- 2026-11-30: el propietario pidió publicación automática. Se restauró en Release con OIDC,
  npm >=11.5.1, entorno npm-publish, publish-script y workflow_dispatch restringido a main.
  Verificación local completa: 385 pruebas, tipos, lint, formato y api:check/build correctos.
  La ejecución real 46470995674 pasó todas las verificaciones y la instalación/importación
  del tarball, pero npm rechazó el PUT de article-voice@0.2.0 con E404. No está publicada.
- Pendiente del administrador npm: guardar el Trusted Publisher GitHub Actions con usuario
  MoiBaldenegro, repo article-voice, workflow release.yml, entorno npm-publish y npm publish
  habilitado. Instrucciones en docs/07-operacion/ci-cd.md. Después ejecutar Release en main;
  verificar npm y CDN antes de reanudar #70. No volver al flujo manual para ocultar este error.
- Se retira registry-url de setup-node: el registro público es el predeterminado y así no se
  genera un .npmrc con NODE_AUTH_TOKEN sin definir cuando la autenticación es por OIDC.

- #70 revisó la visión, el código de main y la documentación. Actualizó arquitectura y backlog y dejó `productionReady: false` en el outbox. Las incidencias #64 a #67 ya estaban corregidas.
- `pnpm verify` pasó con 385 pruebas después de normalizar a LF la copia local de `package.json`. Chromium pasó 27 pruebas de paquete, E2E, audio, accesibilidad y landing con CDN. Para paquete y E2E se usó un ESM generado con Vite porque esbuild recibió «Acceso denegado» al cargar `tsup.config.ts`. El build estándar quedó sin verificar.
- Chromium con voces locales instrumentadas reprodujo el fallo al pausar/reanudar y la velocidad desactualizada entre locuciones, además de la selección incorrecta del idioma. Con un servidor falso, se observó que el mismo factor de velocidad llega al endpoint de MOSS y a la salida PCM. El backlog incluye cuatro correcciones y una medición de primer audio y cortes con MOSS real.
- Siguiente paso. Ejecutar primero la corrección de pausa y reanudación de Web Speech. En paralelo, un mantenedor con permisos en npm puede publicar el tarball aprobado de 0.2.0. npm y jsDelivr aún devuelven 404 para esa versión y la landing fija 0.1.0. La verificación y actualización de la landing siguen en #60.
