# Handoff

- 2026-11-30 · #73. MossServerEngine limita a 10 s la espera desde cada POST hasta la primera muestra PCM completa. Un vencimiento cancela el POST con AV_SERVER_ERROR y usa el respaldo de #65 si procede. La detención cancela la petición sin eventos de error ni de respaldo.
- Las pruebas de HTTP cubren cabeceras pendientes, un 200 sin PCM, una muestra incompleta y la continuación después de recibir PCM. Las pruebas del elemento cubren el evento único de respaldo, el error con fallback="none", el reintento y la detención.
- pnpm.cmd verify pasó con 395 pruebas en 27 suites. La guía de moss-server documenta el plazo y el backlog registra el cierre de #73. El resultado está en .factory/outbox/result.json.
- Siguiente paso. Publicar estos cambios mediante la fábrica y continuar con #74, que cubre el error de síntesis durante la pausa.
