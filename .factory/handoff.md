# Handoff

- 2026-12-02 · #106 (constructor). Pausa, el selector de voz y el indicador de progreso se crean en el módulo diferido al pulsar Play. Detener funciona mientras ese módulo se descarga. Se redujo código repetido en la entrada y se actualizaron las pruebas de accesibilidad, preferencias y reproducción.
- RNF-PERF-01 y RNF-PERF-12 miden 14 698 B min+gzip, 301 B menos que la línea base y 302 B por debajo del límite de 15 000 B. Chromium solicitó solo `/dist/index.js` hasta `article-voice:ready`. Medición documentada en `docs/06-calidad/rendimiento.md` y adjunta en `temp/issue-106/temp-results-package/`.
- Pasaron `verify` (418 pruebas), `size:esm`, `api:check`, paquete (3), E2E (18), accesibilidad (3), audio (2), ejemplos (2), landing local (12 y la comprobación de CDN optativa omitida) y la prueba funcional con MOSS real. En el sandbox Windows se compiló bajo `subst` y se ejecutaron por separado las suites que arrancan Vite. Los ajustes para probar los ejemplos quedaron en la copia ignorada.
- Siguiente paso para la fábrica: ejecutar las validaciones habituales y publicar el cambio de #106. El trabajo posterior ya está planificado en #107 y #103.
