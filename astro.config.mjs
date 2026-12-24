import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://stepforchrist.com',
  trailingSlash: 'always',
  integrations: [mdx(), sitemap()],
  build: { inlineStylesheets: 'auto' },
  // Keep scripts in files. The security policy in firebase.json blocks inline ones.
  vite: { build: { assetsInlineLimit: 0 } },
  devToolbar: { enabled: false }
});
