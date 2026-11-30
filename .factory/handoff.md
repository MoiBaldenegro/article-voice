# Handoff

- 2026-11-30 · #87 implementado. El indicador de Playback combina la posición y el tiempo estimado de `progress.remainingMs` en formato `m:ss`, con segundos redondeados hacia arriba y textos en español e inglés. Se actualiza durante la reproducción y la pausa. Al detener o finalizar se limpian el texto y el título.
- Las dos regresiones de Chromium comparan el texto con la API pública y comprueban Siguiente, Anterior, pausa, stop y fin natural. Pasaron `pnpm verify` (411 pruebas), API Extractor, 13 E2E, 3 pruebas de accesibilidad y 3 de paquete. El presupuesto hasta `article-voice:ready` dio 14 989 de 15 000 B min+gzip.
- En este sandbox de Windows, tsup requirió una copia del proyecto bajo `temp/issue-87` con una unidad `subst`. Las suites de Chromium se ejecutaron con el build resultante y un lanzador local que cerró cada servidor en `finally`.
- Siguiente paso. La fábrica puede publicar los cambios del #87 tras su verificación. Los pendientes del #70 ya figuran en el backlog y no se proponen issues nuevos. `productionReady: false`.
