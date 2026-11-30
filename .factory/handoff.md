# Handoff

- 2026-11-30 · #77. Revisé `main` (`648d18b`) contra la visión y actualicé `docs/architecture.md` y `docs/backlog.md`. #76 resolvió el traspaso entre lectores y la pausa nativa. Los pendientes de #70 y la actualización de la entrega 0.2.0 conservan sus referencias.
- `productionReady: false`. Un stream de `moss-server` que deja de enviar datos después de la primera muestra queda pendiente hasta cancelar. También sigue pendiente verificar el tamaño del ESM con el build estándar frente al presupuesto de 15 kB min+gzip. Los dos trabajos están en `.factory/outbox/result.json`.
- Pasaron 401 pruebas en `pnpm verify`, cinco del publicador, ocho E2E de Chromium y API Extractor. El build estándar falló con «Acceso denegado» al resolver `tsup.config.ts` en el sandbox. Usé Vite para el ESM y tsup para las declaraciones.
- Siguiente paso. Implementar el plazo de inactividad tras la primera muestra PCM y verificarlo con un servidor HTTP falso que mantenga la conexión abierta.
