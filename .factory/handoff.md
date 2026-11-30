# Handoff

- #65 terminado. Si moss-server devuelve `AV_SERVER_ERROR` antes de entregar PCM y el respaldo está permitido, el elemento retoma el segmento con una voz local. Actualiza `activeEngine`, muestra el aviso y emite una sola vez `article-voice:fallback` con motivo `server-synthesis-failed`.
- Las pruebas cubren HEAD 200 y primer POST 503, `fallback="none"` y un POST 503 después de entregar PCM. `pnpm verify` pasó 27 suites y 381 pruebas. Chromium pasó las 6 pruebas E2E con un bundle de Vite y API Extractor validó el reporte con declaraciones generadas por separado.
- El build estándar se detiene al resolver `tsup.config.ts` porque esbuild recibe acceso denegado en el sandbox Windows. Los servidores de prueba quedaron cerrados.
- Siguiente paso para la fábrica: publicar el cambio del #65 y ejecutar el build estándar en CI. El trabajo de producto restante ya está en los issues abiertos.
