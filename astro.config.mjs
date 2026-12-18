import hamilton from './projects/hamilton/integration.mjs';
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import react from '@astrojs/react';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';

export default defineConfig({
  site: 'https://skhattak.dev',
  integrations: [
    mdx(), react(),
    hamilton(),
  ],
  markdown: {
    remarkPlugins: [remarkMath],
    rehypePlugins: [rehypeKatex],
    shikiConfig: {
      // light values are inlined, dark values ride along as --shiki-dark-*
      // custom properties and are applied by global.css under a media query
      themes: {
        light: 'github-light',
        dark: 'github-dark',
      },
    },
  },
});
