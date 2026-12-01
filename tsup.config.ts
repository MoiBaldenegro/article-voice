import { defineConfig } from 'tsup';

export default defineConfig({
  entry: {
    index: 'libs/reader/src/index.ts',
    playbackProcessor: 'src/infrastructure/audio/playbackProcessor.js',
  },
  format: ['esm'],
  dts: {
    entry: { index: 'libs/reader/src/index.ts' },
    compilerOptions: { composite: false },
  },
  tsconfig: 'libs/reader/tsconfig.lib.json',
  platform: 'browser',
  target: 'es2022',
  splitting: true,
  minifySyntax: true,
  sourcemap: true,
  clean: true,
  outDir: 'dist',
  esbuildPlugins: [
    {
      name: 'reuse-entry-core',
      setup(build) {
        // Deferred chunks can reuse the core API already evaluated by the entry.
        // Keep the eager graph in index.js so it takes a single request.
        build.onResolve({ filter: /\/core-api\.js$/ }, ({ importer }) => {
          const path = importer.replaceAll('\\', '/');
          if (
            /\/src\/(?:playback-adapters\.ts|ui\/Playback\.ts|infrastructure\/(?:audio|engines)\/)/.test(
              path,
            )
          ) {
            return { path: './index.js', external: true };
          }
        });
      },
    },
  ],
});
