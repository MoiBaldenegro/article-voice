# Handoff

- 2026-11-30 · #78. Añadí un plazo de 10 s a las lecturas de `moss-server` posteriores a la primera muestra PCM. El vencimiento cancela el POST con `AV_SERVER_ERROR`. Stop y los saltos conservan `AV_ABORTED`.
- Las pruebas HTTP comprueban que se cierra la conexión inactiva y que los fragmentos completos renuevan el plazo hasta el cierre normal. Las de sesión comprueban el aviso de error, el cursor y el reintento con `moss-server` cuando ya se recibió PCM.
- `pnpm verify` pasó con 406 pruebas en 27 suites, tipos, lint y formato. Actualicé la guía operativa, arquitectura y backlog para reflejar el comportamiento.
- Siguiente paso. La fábrica puede publicar los cambios de #78 tras su verificación. #79 y #77 ya están abiertos y conservan su alcance.
