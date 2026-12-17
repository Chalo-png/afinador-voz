import { defineConfig } from 'vite';

export default defineConfig({
  // Rutas relativas ('./assets/...') en vez de absolutas ('/assets/...').
  // Electron abre la app como archivo (file://.../index.html); ahí una ruta
  // que empieza con '/' apuntaría a la raíz del disco y no encontraría nada.
  base: './',
  build: {
    // La web compilada va a build/; dist/ queda para el instalador de Electron.
    outDir: 'build',
  },
});
