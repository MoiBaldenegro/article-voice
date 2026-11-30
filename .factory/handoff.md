# Handoff

- 2026-11-30 · #85. `Playback` cancela la preparación previa al registro de la sesión al pulsar Detener o retirar el lector. El GET de voces se aborta, los recursos se liberan y el lector vuelve a `idle`.
- Las dos regresiones de Chromium retienen el GET, comprueban la cancelación y liberan la respuesta. Verifican que el intento cancelado no emite errores, no envía POST y no llega a `playing`. El siguiente Play comienza en el segmento cero, también tras volver a montar el lector.
- Pasaron `pnpm verify` (411 pruebas en 29 suites), API Extractor y Chromium (11 E2E, 3 de paquete y 3 de accesibilidad). El build de tsup usó el montaje `subst` existente por el error de acceso a directorios de esbuild en la ruta habitual. El arnés local cerró los servidores al terminar.
- Siguiente paso. La fábrica puede publicar los cambios de #85 tras su propia verificación. Los demás pendientes ya figuran en el backlog del proyecto.
