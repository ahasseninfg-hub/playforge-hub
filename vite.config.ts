import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) {
            if (id.includes('/src/data/catalog/') || id.includes('/src/data/seed')) {
              return 'game-catalogs';
            }
            return undefined;
          }
          if (id.includes('@supabase')) return 'supabase';
          if (id.includes('lucide-react')) return 'lucide-icons';
          if (
            id.includes('/react/') ||
            id.includes('/react-dom/') ||
            id.includes('/scheduler/')
          ) {
            return 'react-vendor';
          }
          if (id.includes('react-router')) return 'router';
          return 'vendor';
        },
      },
    },
  },
  server: {
    port: 5173,
    open: false,
  },
});
