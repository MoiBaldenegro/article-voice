# Handoff

- 2026-12-01 · #105 (constructor). El fallo de `Release` en 018883d era el mismo drift
  de `etc/article-voice.api.md` que introdujo #100 (`SpeechEngine.setRate?`). Ya está
  corregido en `main` por #104 (01a27e5): `git show HEAD -- etc/article-voice.api.md`
  añade `setRate?(rate: number): void;` en `SpeechEngine`, y `pnpm api:extract` deja el
  árbol limpio (el reporte commiteado coincide con el generado). No hizo falta tocar
  código ni el CI.
- Verificación del workflow Release desde HEAD (01a27e5): `pnpm verify` verde (29 suites /
  417 pruebas), `node --test scripts/publish.test.cjs` 5/5, `pnpm api:check` OK,
  `pnpm pack` + `npm install` + `import('article-voice')` OK. El paso de publicación es
  idempotente: 0.2.0 ya está en npm y `v0.2.0` ya existe, así que `scripts/publish.cjs`
  omite el publish y `changeset git-tag` no crea tags duplicados. Release debería quedar
  verde en la próxima ejecución sobre `main`.
- Siguiente paso: re-ejecutar Release en `main` (o empujar este commit, que lo dispara).
  Si siguiera rojo, mirar el paso concreto de la nueva corrida; las causas descritas
  (api:check) ya no aplican.
- Nota: `size:esm` queda en 14 999/15 000 B (holgura de 1 B); recuperar margen está en #106.
- Nota de entorno: la sesión quedó anclada en `tomatesoft-services`; los archivos canónicos
  se escribieron en `article-voice/.factory/`.
