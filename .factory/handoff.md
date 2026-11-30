# Handoff

- 2026-11-30 · #74. Si falla una síntesis en curso mientras la narración está en pausa, la sesión pasa a error, conserva el cursor y el código del motor y libera el registro. El elemento emite article-voice:error una vez. Play crea otra sesión para la misma narración y sintetiza desde el cursor conservado.
- Las pruebas cubren el fallo con cursor distinto de cero, el reintento con el botón Play y la cancelación por stop o salto en pausa. pnpm.cmd verify pasó con 399 pruebas en 27 suites, además de tipos, lint y formato.
- Siguiente paso. La fábrica puede publicar el cambio de #74 y continuar con los pendientes de docs/backlog.md.
