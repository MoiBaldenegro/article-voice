# Handoff

- #61 resuelto en el código. El registro npm indica `latest=0.1.0`. jsDelivr devuelve HTTP 200 para `article-voice@0.1.0/dist/index.js` y HTTP 404 para la 0.2.0.
- La landing y el README vuelven a enlazar la versión publicada. La landing presenta las novedades de la 0.2.0 como pendientes de publicación. Pages conserva su prueba real del CDN antes del despliegue.
- Pasaron `pnpm verify` (373 pruebas) y `pnpm test:landing` con `LANDING_CHECK_CDN=1` (13 pruebas).
- Siguiente paso: la fábrica integra el cambio y comprueba la corrida de Landing (GitHub Pages) en `main`. El cambio del snippet y de los enlaces a la 0.2.0 corresponde al #60 cuando esa versión esté disponible en npm y jsDelivr.
