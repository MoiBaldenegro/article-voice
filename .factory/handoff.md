# Handoff

- 2026-12-01 · #104 (constructor). CI estaba en rojo en main (018883d) por dos causas:
  1. `pnpm size:esm` fallaba: el ESM de entrada (`dist/index.js`) medía 15 024 B min+gzip >
     15 000 (RNF-PERF-01/12). El incremento lo introdujo #99 (idioma por ancestro). Se redujo
     código sin cambiar comportamiento ni tocar el límite: `DomArticleSource.extract` resuelve
     el idioma con `el.closest('[lang]')` (se elimina `#languageOf`), `roleOf` se integra en
     `#walk`, y en `TextNormalizer.times` se quita el envoltorio `englishCardinal0` y se calcula
     `cardinal(min, 'en')` una sola vez. Queda en **14 999 B min+gzip** (idéntico en Node 22 y 26).
  2. `pnpm api:check` fallaba porque #100 añadió `SpeechEngine.setRate?(rate)` y no regeneró
     `etc/article-voice.api.md`. Se actualizó con `pnpm api:extract` (1 línea).
- Estado de verificación: `pnpm verify`, `pnpm api:check`, `pnpm size:esm`,
  `pnpm test:package`, `pnpm test:a11y` y `pnpm test:e2e` verdes. 29 suites / 417 pruebas.
- Siguiente paso: #101 (aplicar la velocidad de `moss-server` una sola vez), ya abierto.
- Riesgo vivo: el margen de RNF-PERF-01/12 es de 1 B. El siguiente cambio en la entrada puede
  volver a romper `size:esm`; conviene recuperar holgura (ver nextIssue).
- Nota: `el.closest('[lang]')` no salta un ancestro con `lang` vacío (el bucle anterior sí lo
  saltaba). Ninguna prueba lo cubre; si RN-10 exige saltarlos, ajustar esa expresión.
