import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  // En watch (pnpm dev) no se limpia dist: web y api lo importan mientras arrancan.
  clean: !process.argv.includes('--watch'),
  sourcemap: true,
});
