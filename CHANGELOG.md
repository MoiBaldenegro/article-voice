# Changelog

Este archivo lo genera [Changesets](https://github.com/changesets/changesets) al publicar cada
versión ([ADR-0007](docs/03-arquitectura/adr/0007-semver-changesets-y-provenance.md)). No se edita a mano.

El proyecto sigue [SemVer](https://semver.org/lang/es/).

## 0.2.0

### Minor Changes

- 58f81bf: `web-speech` prioriza las voces locales mejoradas del idioma del artículo al narrar sin servidor.
  El selector conserva las demás voces locales compatibles y respeta la selección guardada o indicada
  con `voice`. La síntesis usa voces locales para mantener el texto en el dispositivo.
- 005b4b6: `moss-server` descubre las voces del servidor con `GET /v1/audio/voices` y las ofrece en el selector del elemento cuando hay dos o más. El servidor de referencia publica la lista de `VOICES` y la guía explica el contrato. La landing y la documentación describen las voces múltiples.

## 0.1.0

Primera versión publicada (a mano; las siguientes las publica el workflow Release).

- `<article-voice>`: detecta el artículo de la página y lo lee en voz alta.
- Motor `moss-server` (MOSS-TTS-Nano en tu servidor) con respaldo `web-speech` y aviso visible.
- Resaltado de la frase, velocidad y voz persistentes, Media Session, estados, i18n es/en y accesibilidad.
- `moss-browser` (MOSS en el navegador) es experimental: aún no llega a tiempo real.
