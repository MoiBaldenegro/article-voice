# Handoff

- 2026-11-30 · #75. Revisé el MVP contra la visión y el SRS en `main` (`e666b63`). Actualicé arquitectura y backlog y retiré los fallos cerrados por #73 y #74. En Chromium reproduje RF-25 con dos elementos y un servidor PCM simulado. Ambos quedan en `playing`. El resultado propone un solo issue p1 para coordinar el traspaso.
- `pnpm verify` pasó con 399 pruebas en 27 suites. También pasaron las cinco pruebas del publicador y nueve de Chromium. El build estándar recibió «Acceso denegado» de esbuild. API Extractor pasó con Vite para el ESM y tsup para las declaraciones. Los servidores de prueba se cerraron al terminar.
- `productionReady: false` por los defectos de reproducción e idioma. npm y jsDelivr ya entregan 0.2.0 en las URL exactas. Pages mantiene el snippet 0.1.0 y su actualización ya corresponde a la entrega registrada en #60 y #61.
- Siguiente paso. La fábrica puede abrir el p1 de coordinación desde `.factory/outbox/result.json`. El primer pendiente previo de `docs/backlog.md` es la pausa nativa de Web Speech.
