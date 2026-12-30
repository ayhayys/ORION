// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';

// WSL cannot reliably watch edits from Windows on the mounted C: drive.
const mountedDrive = process.platform === 'linux' && /^\/mnt\/[a-z]\//i.test(process.cwd());
const polling = process.env.ORION_POLL === '1' || (mountedDrive && process.env.ORION_POLL !== '0');

// https://astro.build/config
export default defineConfig({
  devToolbar: { enabled: false },
  vite: {
    plugins: [tailwindcss()],
    ...(polling ? { server: { watch: { usePolling: true, interval: 750 } } } : {})
  }
});
