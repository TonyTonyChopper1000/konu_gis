import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Relative paths, so the built app works from any folder or sub-path.
  base: './',
  plugins: [react()],
  server: {
    // public/data holds about 10,000 static files; there is no need to watch them.
    watch: { ignored: ['**/public/data/**'] },
  },
});
