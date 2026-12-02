# Handoff

- 2026-12-02 · #103 (constructor). El README y la landing fijan `article-voice@0.2.0/dist/index.js`. La insignia del héroe y el aviso de disponibilidad enlazan a npm 0.2.0. Se actualizó el estado de esta entrega en el backlog y el README de la landing.
- Pasaron las 13 pruebas de `pnpm test:landing` con `LANDING_CHECK_CDN=1` y las 418 pruebas de Jest. También pasaron `typecheck`, `lint` y el formato del test modificado. npm devuelve `latest=0.2.0` y jsDelivr devuelve HTTP 200. El diff se limita a documentación y pruebas, así que conserva la API pública y el presupuesto hasta `article-voice:ready` validado en #106.
- La fábrica puede ejecutar sus validaciones habituales y publicar el cambio de #103. La reducción del p95 hasta el primer audio ya está planificada en #107.
