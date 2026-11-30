import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Built for older iPhones too (Safari 13+). scripts/check-old-iphone.mjs then refuses the build if anything
// in the output would still break them (regex lookbehind).
export default defineConfig({
  plugins: [react()],
  build: { target: ['es2019', 'safari13'], sourcemap: false },
});
