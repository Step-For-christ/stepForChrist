import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {join, relative} from 'node:path';
import {execFileSync} from 'node:child_process';
import {isScripturePage} from '../src/lib/bible.js';
const live = process.argv.includes('--live');
const origin = live ? 'https://stepforchrist.com' : 'http://127.0.0.1:5127';
const files = readdirSync('dist', {recursive: true, withFileTypes: true})
  .filter(entry => entry.isFile())
  .map(entry => relative('dist', join(entry.parentPath, entry.name)));
const version = execFileSync('git', ['rev-parse', 'HEAD'], {encoding: 'utf8'}).trim();
const checks = [];
const types = {
  txt: 'text/plain', md: 'text/markdown', html: 'text/html', pdf: 'application/pdf',
  mp4: 'video/mp4', vtt: 'text/vtt', jpg: 'image/jpeg', png: 'image/png', svg: 'image/svg+xml'
};

async function check(file, path, missing = false) {
  const source = readFileSync('dist/' + file);
  // Include the full body transfer. On slower connections an MP4 can take minutes.
  const timeout = live ? Math.min(480000, 60000 + Math.ceil(source.length / 8192) * 1000) : 25000;
  const res = await fetch(origin + path, {redirect: 'manual', signal: AbortSignal.timeout(timeout)});
  assert.equal(res.status, missing ? 404 : 200);
  const type = file === 'feed.xml' ? 'application/rss+xml' : types[file.split('.').pop()];
  if (type) assert(res.headers.get('content-type')?.startsWith(type), res.headers.get('content-type'));
  const body = Buffer.from(await res.arrayBuffer());
  const cache = res.headers.get('cache-control') || '';
  if (missing) {
    assert.doesNotMatch(cache, /immutable/);
    return;
  }
  assert(body.equals(source), 'Response differs from release build');
  if (file.startsWith('_astro/')) assert.match(cache, /immutable/);
  if (file === 'version.txt') assert.equal(body.toString().trim(), version);
  if (path.endsWith('/')) {
    assert.match(res.headers.get('content-security-policy') || '', /frame-ancestors 'none'/);
    assert(body.toString().includes('href="https://stepforchrist.com' + path + '"'));
    if (isScripturePage(path)) return;
    const md = path === '/' ? '/home.md' : path.slice(0, -1) + '.md';
    assert(files.includes(md.slice(1)), 'Missing Markdown file');
    assert(res.headers.get('link')?.includes('<' + md + '>'), 'Missing HTTP Link');
  }
  if (file.endsWith('.md')) {
    assert(body.toString().startsWith('# '));
    assert.match(res.headers.get('x-robots-tag') || '', /noindex/);
  }
}

for (const file of files) {
  if (file === '404.html') continue;
  checks.push([file, '/' + file.replace(/(^|\/)index\.html$/, '$1')]);
}
for (const path of ['/_astro/missing.css','/no-such-page/','/.well-known/missing.txt','/missing-guide.md']) {
  checks.push(['404.html', path, true]);
}

// Limit concurrent downloads, including on the public site.
const queue = checks.values();
async function run() {
  for (const item of queue) {
    try { await check(...item); }
    catch (error) { throw new Error(item[1] + ': ' + error.message, {cause: error}); }
  }
}
await Promise.all(Array.from({length: live ? 6 : 16}, run));
console.log('Passed ' + checks.length + ' Hosting checks on ' + origin);
