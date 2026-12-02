# Handoff

- 2026-12-01 · #100 (constructor). La velocidad de `web-speech` se actualiza durante la sesión:
  `WebSpeechEngine.rate` dejó de ser `readonly` y el adaptador expone `setRate(rate)`. El puerto
  `SpeechEngine` declara `setRate?(rate)` opcional. `Playback.setRate` propaga a `Narration`,
  `AudioOutput` y al motor; el respaldo `web-speech` delega en el motor activo y se crea con la
  velocidad vigente (`this.narration?.rate.value ?? request.rate`). `Playback.start` recalcula
  `currentRate` tras preparar para que la `Narration` no quede con un valor viejo.
- Pruebas: `WebSpeechEngine.spec.ts` comprueba `utterance.rate` = [1, 1.5] tras `setRate(1.5)`
  sin reiniciar. `ArticleVoiceElement.preferences.spec.ts` (selector) y
  `ArticleVoiceElement.playback.spec.ts` (propiedad `rate`) verifican que el motor recibe 1.5;
  la persistencia y la aplicación a nuevas sesiones ya estaban cubiertas y siguen verdes.
- Docs: `docs/architecture.md` y `docs/backlog.md` describen el nuevo comportamiento y dejan como
  único pendiente de velocidad la de `moss-server` (#101). `pnpm verify` en verde: 29 suites,
  417 pruebas.
- Siguiente paso: implementar #101 (aplicar la velocidad de `moss-server` una sola vez).
