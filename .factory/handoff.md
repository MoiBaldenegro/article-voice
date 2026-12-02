# Handoff

- 2026-12-01 · #99 (constructor). `DomArticleSource.extract()` resuelve el idioma con
  `#languageOf(el)`: recorre el propio candidato y sus ancestros hasta el primero con `lang`
  no vacío y, si no hay, cae a `<html lang>`. Así RN-10 se cumple en autodetección y con
  `for`/`target` (el elemento resuelto es el mismo). La opción `language` del componente
  conserva prioridad en `DetectArticle` (sin cambios).
- Pruebas nuevas en `DomArticleSource.spec.ts`: html=en + article es; ancestro fr; html en como
  respaldo; for y target con ancestro pt; sin ningún lang → AV_UNSUPPORTED_LANGUAGE.
  `pnpm verify` en verde: 29 suites, 416 pruebas. `git status` solo toca los 3 archivos.
- Siguiente paso: implementar el p2 de la velocidad de web-speech durante la sesión (#100) y
  luego la velocidad de moss-server aplicada una sola vez (#101).
