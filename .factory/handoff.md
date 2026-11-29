# Handoff

- #60 listo para integrar. El push a `main` tras el merge activa Release para la 0.2.0 ya versionada. El workflow habilita la publicación estable y usa npm Trusted Publishing en el entorno `npm-publish`.
- La landing y el README apuntan a 0.2.0 y describen el descubrimiento de voces de `moss-server` y el respaldo con voces locales. Pages espera a un Release exitoso y verifica la URL exacta de jsDelivr antes del despliegue.
- Pasaron `pnpm verify` (373 pruebas), 24 pruebas de Chromium, el contrato API, publint, ATTW en ESM, el límite de tamaño y la instalación/importación del tarball local. El sandbox bloqueó la carga de la configuración de tsup por esbuild. Para estas verificaciones, Vite generó el ESM y tsup generó las declaraciones con `config: false` y `dts.only: true`.
- Changesets confirmó `article-voice@0.2.0 (latest)` en el plan de publicación. npm aún devolvía `latest=0.1.0` y la URL exacta de 0.2.0 devolvía HTTP 404 en npm y jsDelivr. Queda pendiente la comprobación en vivo del CDN.
- Siguiente paso: integrar la PR y verificar que Release publique `article-voice@0.2.0`, pase la instalación desde npm y active el despliegue de Pages. Si el intercambio OIDC falla, comprobar que npm autoriza la publicación directa para `MoiBaldenegro/article-voice`, `release.yml` y `npm-publish`.
