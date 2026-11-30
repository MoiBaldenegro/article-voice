# Handoff

- #64 terminado. `<article-voice>` acepta `target` como atributo y propiedad. Usa la primera coincidencia CSS del documento, incluso si el elemento carece de ID. `for` conserva prioridad. Cambiar o retirar `target` vuelve a detectar el contenido.
- Las pruebas cubren selectores sin ID, cambios de selector, ausencia de coincidencia sin síntesis, selectores inválidos, `for` y autodetección. `pnpm verify` pasó 27 suites y 378 pruebas.
- API Extractor validó el reporte con declaraciones generadas de forma aislada. El build habitual se detiene en esbuild por acceso denegado al resolver `tsup.config.ts` en el sandbox Windows.
- Siguiente paso: la fábrica puede publicar los cambios del #64 y ejecutar el build estándar en CI. El trabajo pendiente ya está en los issues abiertos.
