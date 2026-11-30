# Handoff

- #63 retomado según la última indicación de MoiBaldenegro. Release conserva `pnpm verify`, `pnpm api:check` y el PR de Changesets. Empaqueta, instala e importa el tarball antes de subirlo como `npm-package-<intento>` para publicación manual.
- La landing presenta las novedades de 0.2.0 y enlaza la 0.1.0 publicada. El README fija la misma versión. npm y jsDelivr devolvieron 404 para 0.2.0.
- Verificación local: 381 pruebas de `pnpm verify`, 13 pruebas de landing con CDN real y prueba de humo desde el tarball 0.2.0. El build estándar está bloqueado por un error de acceso de esbuild en el sandbox de Windows. API Extractor y el empaquetado se comprobaron con ESM generado por Vite y declaraciones por tsup.
- Siguiente paso: la fábrica publica el cambio por PR. Tras integrar y comprobar Release en Actions, el mantenedor publica el tarball aprobado siguiendo `docs/07-operacion/ci-cd.md`. Cuando jsDelivr sirva la 0.2.0, se actualizan por PR los enlaces de instalación y el aviso de la landing.
