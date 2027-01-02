// Use exact rules for real fingerprints so a missing file never gets a year-long cache.
import { existsSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
const config = JSON.parse(readFileSync('firebase.json'));
const rule = (source, key, value) => config.hosting.headers.push({ source, headers: [{ key, value }] });
for (const file of readdirSync('dist', { recursive: true }).sort()) {
  if (/^_astro\/[\w.-]+\.[A-Za-z0-9_-]{8}\.[a-z0-9]+$/.test(file)) {
    rule('/' + file, 'Cache-Control', 'public, max-age=31536000, immutable');
  }
  if (!file.startsWith('bible/files/') && (file.endsWith('.md') || file.endsWith('.txt'))) {
    const markdown = file.endsWith('.md');
    config.hosting.headers.push({ source: '/' + file, headers: [
      { key: 'Content-Type', value: (markdown ? 'text/markdown' : 'text/plain') + '; charset=utf-8' },
      { key: 'Cache-Control', value: 'no-cache' },
      ...(markdown ? [{ key: 'X-Robots-Tag', value: 'noindex' }] : [])
    ] });
  }
  // Bible chapters have no Markdown version. The plain text downloads cover them.
  if (file.endsWith('/index.html') && existsSync('dist/' + file.slice(0, -'/index.html'.length) + '.md')) {
    const path = '/' + file.slice(0, -'index.html'.length);
    rule(path, 'Link', '<' + path.slice(0, -1) + '.md>; rel="alternate"; type="text/markdown"');
  }
}
writeFileSync('firebase.release.json', JSON.stringify(config, null, 2) + '\n');
