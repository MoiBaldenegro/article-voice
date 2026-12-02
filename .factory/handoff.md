# Handoff

- 2026-12-01 · #101 (constructor). MossServerEngine envía speed: 1 en todos los POST. La salida PCM aplica la velocidad de la sesión, incluido el audio ya encolado.
- La regresión de composición usa un servidor simulado que escala la cantidad de muestras según speed y una salida PCM en memoria. Comprueba la duración efectiva a 1,5× y luego a 0,75×, con el segundo segmento ya en cola.
- pnpm verify pasó con 29 suites y 418 pruebas. pnpm size:esm pasó con 14 999 de 15 000 B en una copia local bajo subst, porque esbuild no puede leer directorios ancestros en el sandbox de Windows.
- Siguiente paso: publicar los cambios de #101 mediante la fábrica. La medición con moss-server real ya está prevista en #102.
