# Handoff

- #67 implementado. En el elemento registrado, `engine="moss-browser"` con respaldo permitido reporta `{ kind: 'web-speech', fallback: true }`, muestra el aviso y emite `article-voice:fallback` con motivo `moss-browser-unavailable`. Con `fallback="none"`, emite `AV_ENGINE_UNAVAILABLE`, deja `activeEngine` en `null` y no sintetiza.
- Se actualizaron README, contrato público y reporte de API. El runtime experimental sigue en el spike. La selección directa de `SelectEngine` conserva su comportamiento salvo que la composición indique que el adaptador no está disponible.
- Pasaron las 385 pruebas de Jest, TypeScript, ESLint, Prettier, API Extractor y una verificación del registro y los eventos sobre el módulo ESM generado con Vite. El build estándar de tsup quedó sin verificar porque esbuild recibió «Acceso denegado» al cargar `tsup.config.ts`. Se generaron las declaraciones con tsup en modo `dts.only` y `config: false`.
- Siguiente paso. La fábrica corre la suite y publica los cambios de #67. La entrega de 0.2.0 ya tiene seguimiento.
