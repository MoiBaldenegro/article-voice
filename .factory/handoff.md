# Handoff

- 2026-12-01 · #97 (planificación). Revisión del producto en main (c32655d, tras #98) contra
docs/vision.md. Jest en verde: 29 suites y 411 pruebas. npm latest=0.2.0 y la URL exacta
article-voice@0.2.0/dist/index.js en jsDelivr devuelve HTTP 200 (verificado con fetch de Node).
- docs/backlog.md reescrito con 5 pendientes: idioma por artículo/ancestro (p1), velocidad de
web-speech en sesión (p2), velocidad de moss-server aplicada una sola vez (p2), medición de
latencia/cortes con moss-server real (p2) y alinear README/landing al 0.2.0 (p3).
docs/architecture.md actualizado a c32655d (#98) y a la medición de #96.
- productionReady=false por los fallos conocidos y la medición pendiente. T-006 (protección de
main) sigue como ajuste humano en docs/08-tareas/backlog.md.
- Siguiente paso: implementar el p1 del idioma por artículo/ancestro y luego las dos correcciones
de velocidad y la medición. Los issues propuestos están en .factory/outbox/result.json.
