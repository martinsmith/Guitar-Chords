// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import node from '@astrojs/node';

export default defineConfig({
  output: 'server',
  integrations: [react()],
  adapter: node({ mode: 'standalone' }),
  // Keeps the -webkit- prefix on backdrop-filter for Safari before 18.
  vite: { build: { cssTarget: ['chrome100', 'safari15'] } }
});
