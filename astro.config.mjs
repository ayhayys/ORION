// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  vite: {
    plugins: [tailwindcss()],
    // Opt in when Windows editors modify the project on a WSL-mounted drive.
    ...(process.env.ORION_POLL === '1' ? { server: { watch: { usePolling: true, interval: 600 } } } : {})
  }
});