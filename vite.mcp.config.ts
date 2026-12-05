import { defineConfig } from 'vite';

export default defineConfig({
  publicDir: false,
  build: {
    ssr: 'mcp/server.ts',
    outDir: 'dist-mcp',
    target: 'node22',
    emptyOutDir: true,
  },
});
