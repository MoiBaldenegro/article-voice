# Handoff

- Implementado #66 en el servidor de referencia. `VOICES` acepta entradas `id:nombre` junto con IDs simples. El descubrimiento publica `{id,name}` y `BACKEND=upstream` usa el nombre exacto después de validar el ID público.
- La prueba HTTP usa los IDs descubiertos, comprueba dos nombres exactos, una entrada simple y el HTTP 400 para un ID desconocido. Las guías de operación y del ejemplo documentan la sintaxis.
- Verificación local con upstream simulado. Pasaron las 382 pruebas de `pnpm test`, TypeScript y ESLint.
- Siguiente paso: la fábrica publica los cambios de #66. El siguiente trabajo de producto ya está registrado en #67.
