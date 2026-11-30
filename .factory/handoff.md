# Handoff

- 2026-11-30 · #80. Separé los adaptadores del DOM y la reproducción en módulos de carga diferida. El ESM de entrada conserva el núcleo público y el registro síncrono del elemento. El tarball incluye los módulos diferidos y CI aplica el límite de 15 000 B a la entrada con sus imports estáticos.
- `pnpm size:esm` midió 14 697 B min+gzip de entrada, 7 677 B menos que #79. La carga hasta `ready` pesa 17 699 B y todos los módulos publicados suman 24 768 B. El informe de rendimiento registra los pasos y la brecha de 2 699 B frente a RNF-PERF-12 para una página con el lector montado.
- Pasaron `pnpm verify` con 410 pruebas en 28 suites, la verificación de API pública, publint, attw y 17 pruebas Playwright de paquete, reproducción, accesibilidad y audio. Verifiqué que el ESM de `size:esm` coincide con el del build estándar y que el tarball incluye los cuatro módulos JavaScript.
- Siguiente paso. La fábrica puede integrar la reducción de la entrada. Para cerrar RNF-PERF-12, medir el JavaScript solicitado por una página con el lector montado hasta `ready` y reducir esos 17 699 B a 15 000 B.
