// Check the built release offline. This deliberately makes no HTTP requests.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { imageMetadata } from 'astro/assets/utils';
import { decodeHTML } from 'entities';
import sax from 'sax';
import { parse, TEXT_NODE } from 'ultrahtml';
import { querySelectorAll as all, querySelector as one } from 'ultrahtml/selector';
import { bibles } from '../src/data/bibles.js';
import { books } from '../src/data/books.js';
import { site, videos } from '../src/data/site.js';
import { chapterPath, interlinearPath, isScripturePage, versesOf } from '../src/lib/bible.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = root + 'dist';
const read = path => readFileSync(dist + path, 'utf8');
const url = path => new URL(path, site.url).href;
const compact = s => s.replace(/\s+/g, ' ').trim();
const words = n => n.type === TEXT_NODE ? decodeHTML(n.value) : n.children.map(words).join('');
const sameMembers = (actual, expected, what) => assert.deepEqual([...actual].sort(), [...expected].sort(), what);
const pages = new Map();
const articles = new Map();
const unique = { title: new Set(), description: new Set(), heading: new Set() };

for (const path of readdirSync(dist, { recursive: true }).sort()) {
  if (!/(^|\/)index\.html$/.test(path)) continue;
  const html = read('/' + path);
  // Interlinear pages are large. Parse each one when it is checked instead of keeping them all in memory.
  const document = path.endsWith('/interlinear/index.html') ? undefined : parse(html);
  const ids = document ? all(document, '[id]').map(n => n.attributes.id) : Array.from(html.matchAll(/<[^>]* id="([^"]+)"/g), m => m[1]);
  pages.set('/' + path.slice(0, -'index.html'.length), { document, ids: new Set(ids), links: new Set() });
  assert.equal(new Set(ids).size, ids.length, path + ' repeats a fragment ID');
}
for (const path of ['/', '/about/', '/first-steps/', '/become-a-christian/', '/questions/', '/privacy/'])
  assert(pages.has(path), 'Missing public page ' + path);

function checkLink(href, from) {
  assert(href?.trim(), 'Empty link on ' + from);
  const dest = new URL(decodeHTML(href), url(from));
  assert(['http:', 'https:', 'tel:', 'mailto:'].includes(dest.protocol), 'Invalid link: ' + href);
  if (dest.hostname !== new URL(site.url).hostname) return;
  assert.equal(dest.origin, site.url, 'Wrong origin for ' + href);
  const target = pages.get(dest.pathname);
  if (target) {
    if (dest.hash) assert(target.ids.has(decodeURIComponent(dest.hash.slice(1))), from + ' → ' + href);
  } else {
    const file = statSync(dist + dest.pathname, { throwIfNoEntry: false });
    assert(file?.isFile() && file.size, 'Missing asset or page: ' + from + ' → ' + href);
  }
  return dest.pathname;
}

const interlinear = Object.fromEntries(Object.keys(bibles).map(version => [version, {
  text: JSON.parse(readFileSync(root + 'src/data/bible/' + version + '.json', 'utf8')),
  words: JSON.parse(readFileSync(root + 'src/data/interlinear/' + version + '.json', 'utf8'))
}]));
// The English must be the exact imported verse, and every original word must appear under it in order.
function checkInterlinear(path, document) {
  const [, , version, slug, n] = path.split('/');
  const book = books.find(b => b.slug === slug), { text, words: data } = interlinear[version];
  const expected = versesOf(text[book.id][n - 1]), found = data.text[book.id][n - 1];
  const shown = one(document, '.verses').children;
  assert.deepEqual(shown.map(div => words(one(div, 'sup'))), Object.keys(expected), path + ' verses');
  for (const div of shown) {
    const [english, list] = div.children, verse = words(one(english, 'sup'));
    assert.equal(words(english), verse + expected[verse], path + ' verse ' + verse);
    const forms = version === 'bsb' ? found[verse][0] : found[verse];
    assert.deepEqual(list ? all(list, 'b').map(words) : [], forms.map(f => data.forms[f][0]), path + ' words of verse ' + verse);
    if (version === 'bsb') {
      const linked = all(english, 'a').flatMap(a => a.attributes['data-words']?.split(' ') ?? [a.attributes.href.slice(1)]);
      sameMembers(linked, found[verse][1].flatMap((p, i) => p < 0 ? [] : ['w' + verse + '-' + (i + 1)]), path + ' links of verse ' + verse);
    }
  }
}

for (const [path, { document: kept, links }] of pages) {
  const document = kept ?? parse(read(path + 'index.html'));
  if (!kept) checkInterlinear(path, document);
  const single = selector => {
    const matches = all(document, selector);
    assert.equal(matches.length, 1, path + ' needs exactly one ' + selector);
    return matches[0];
  };
  const meta = name => {
    const value = single('meta[' + (name.startsWith('og:') ? 'property' : 'name') + '="' + name + '"]').attributes.content;
    assert(value?.trim(), path + ' has empty ' + name);
    return decodeHTML(value);
  };
  assert.equal(single('html').attributes.lang, 'en');
  assert.match(meta('viewport'), /width=device-width/);
  assert(!one(document, 'meta[name="robots"]')?.attributes.content?.match(/noindex|none/i), path + ' blocks indexing');
  assert.equal(single('link[rel="canonical"]').attributes.href, url(path));
  const title = words(single('title')), description = meta('description'), heading = words(single('h1'));
  for (const [field, value] of Object.entries({ title, description, heading })) {
    const key = compact(value);
    assert(key && !unique[field].has(key), 'Missing or duplicate ' + field + ' on ' + path);
    unique[field].add(key);
  }
  assert(title.includes(meta('og:title')), path + ' has mismatched title');
  assert.equal(meta('og:description'), description);
  assert.equal(meta('og:url'), url(path));
  assert.equal(meta('twitter:card'), 'summary_large_image');
  meta('og:type');
  meta('og:image:alt');
  const card = checkLink(meta('og:image'), path);
  assert(card, 'Social image must be hosted here: ' + path);
  const image = await imageMetadata(readFileSync(dist + card), card);
  assert.deepEqual([image.width, image.height], [1200, 630], card + ' has wrong dimensions');
  assert.equal(Number(meta('og:image:width')), image.width);
  assert.equal(Number(meta('og:image:height')), image.height);
  for (const img of all(document, 'img')) assert('alt' in img.attributes, path + ' missing alt text');

  for (const n of all(document, '[href], [src], [poster]')) {
    for (const attr of ['href', 'src', 'poster']) {
      if (!(attr in n.attributes)) continue;
      const to = checkLink(n.attributes[attr], path);
      if (n.name === 'a' && pages.has(to)) links.add(to);
    }
  }
  const alternates = all(document, 'link[rel="alternate"]').map(n => n.attributes);
  const md = path === '/' ? '/home.md' : path.slice(0, -1) + '.md';
  const scripture = isScripturePage(path);
  assert.equal(alternates.some(a => a.type === 'text/markdown'), !scripture, path + ' Markdown alternate');
  for (const [type, alt] of [...(scripture ? [] : [['text/markdown', md]]), ['application/rss+xml', '/feed.xml']])
    assert(alternates.some(a => a.type === type && url(a.href) === url(alt)), path + ' missing alternate ' + alt);
  if (!scripture) {
    assert(read(md).includes('(' + url(path) + ')'), 'Markdown missing source on ' + path);
    assert(read('/llms-full.txt').includes(read(md).trim()), 'Full text omits ' + path);
    for (const key of [path, md]) assert(read('/llms.txt').includes('(' + url(key) + ')'), 'Index omits ' + key);
  }

  const schemas = all(document, 'script[type="application/ld+json"]').flatMap(n => {
    const graph = JSON.parse(n.children[0].value);
    return graph['@graph'] ?? graph;
  });
  const schema = type => {
    const data = schemas.find(s => s['@type'] === type);
    assert(data, path + ' missing ' + type + ' schema');
    return data;
  };
  if (path === '/') {
    assert(schema('Organization').sameAs.includes(site.channel));
    assert.equal(schema('WebSite').url, site.url);
  }
  const guide = ['/first-steps/', '/become-a-christian/'].includes(path);
  if (guide || /^\/questions\/[^/]+\/$/.test(path)) {
    const article = schema('Article');
    const dates = all(document, 'time[datetime]').map(n => n.attributes.datetime);
    assert.equal(article.url, url(path));
    assert.equal(article.headline, compact(heading));
    if (guide) assert.equal(article.name, meta('og:title'));
    assert.equal(article.mainEntityOfPage, url(path));
    assert.equal(article.description, description);
    assert.equal(article.image, meta('og:image'));
    assert.equal(article.author.name, site.name);
    assert.equal(article.publisher.name, site.name);
    assert.equal(meta('og:type'), 'article');
    assert(Number.isFinite(Date.parse(article.datePublished)) && dates.includes(article.datePublished), 'Invalid publication date on ' + path);
    const published = article.datePublished.slice(0, 10);
    assert(Date.parse(article.dateModified) >= Date.parse(published), 'Invalid update on ' + path);
    assert(article.dateModified === published || dates.includes(article.dateModified), 'Hidden update on ' + path);
    if (guide) {
      assert.equal(single('a[rel="author"]').attributes.href, '/about/');
      assert.equal(single('meta[property="article:published_time"]').attributes.content, article.datePublished);
      assert.equal(single('meta[property="article:modified_time"]').attributes.content, article.dateModified);
    } else {
      assert(schema('BreadcrumbList').itemListElement.length >= 2);
      articles.set(url(path), article);
    }
  }
  if (path.startsWith('/watch/')) {
    const data = schema('VideoObject');
    const id = path.split('/')[2];
    const video = videos[id];
    const file = '/video/' + id;
    assert.equal(data.name, video.title);
    assert.equal(data.uploadDate, video.published);
    assert(Number.isFinite(Date.parse(data.uploadDate)), 'Invalid publication date for ' + id);
    assert.equal(data.duration, 'PT' + video.seconds + 'S');
    assert.equal(data.mainEntityOfPage, url(path));
    assert.equal(data.contentUrl, url(file + '.mp4'));
    assert.equal(data.thumbnailUrl, url(file + '.jpg'));
    assert.equal(single('video').attributes.poster, file + '.jpg');
    assert.equal(single('video source').attributes.src, file + '.mp4');
    assert.equal(single('track[kind="captions"]').attributes.src, file + '.vtt');
    const transcript = read(file + '.vtt').trim().split(/(?:\r?\n){2,}/).slice(1)
      .map(cue => cue.split(/\r?\n/).slice(1).join(' ')).join(' ');
    assert(transcript && compact(data.transcript) === compact(transcript), 'Stale VideoObject for ' + id);
    assert.equal(compact(all(document, '#transcript p').map(words).join(' ')), compact(transcript));
  }
}

// Every chapter of both Bibles, with the exact words that were imported.
const chapterPages = [];
for (const version of Object.keys(bibles)) {
  const text = JSON.parse(readFileSync(root + 'src/data/bible/' + version + '.json', 'utf8'));
  for (const book of books) for (let n = 1; n <= book.chapters; n++) {
    const path = chapterPath(version, book, n);
    chapterPages.push(path);
    assert(pages.has(interlinearPath(version, book, n)), 'Missing interlinear for ' + path);
    assert(pages.has(path), 'Missing ' + path);
    const { document } = pages.get(path);
    const { blocks, notes } = text[book.id][n - 1];
    const squeeze = s => s.replace(/\s+/g, '');
    assert.equal(squeeze(words(one(document, '.text'))), squeeze(blocks.map(([, t]) => t.replace(/<\/?J>/g, '').replace(/\{n?(\d+)\}/g, '$1')).join('')), path + ' text');
    assert.equal(all(document, '.notes li').length, notes.length, path + ' footnotes');
  }
}
assert.equal(chapterPages.length, 2378);

// Prove all pages are reachable through real anchors. Sitemap inclusion alone is insufficient.
const reachable = new Set(['/']);
for (const path of reachable) for (const next of pages.get(path).links) reachable.add(next);
sameMembers(reachable, pages.keys(), 'Orphaned page');
sameMembers([...pages.keys()].filter(p => p.startsWith('/watch/')), Object.keys(videos).map(id => '/watch/' + id + '/'), 'Watch pages');
assert.match(one(parse(read('/404.html')), 'meta[name="robots"]').attributes.content, /noindex/);
assert.match(read('/robots.txt'), /^Content-Signal: .*search=yes/m);
assert(read('/robots.txt').includes('Sitemap: ' + url('/sitemap-index.xml')));
assert(read('/agents.md').includes(url('/llms.txt')));
assert.equal(read('/version.txt').trim(), execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim());
const security = read('/.well-known/security.txt');
assert.match(security, /^Contact: mailto:contact@stepforchrist\.com$/m);
assert(security.includes('Canonical: ' + url('/.well-known/security.txt')));
const expiry = Date.parse(security.match(/^Expires: (.+)$/m)?.[1]);
assert(expiry > Date.now() && expiry <= Date.now() + 366 * 86400000, 'Update security.txt expiry');

// Parse XML strictly. An HTML parser treats RSS <link> as a void element.
function xmlRows(path, rootName, rowName) {
  const parser = sax.parser(true);
  let row, field, depth = 0;
  const rows = [];
  parser.onopentag = ({ name }) => {
    if (++depth === 1) assert.equal(name, rootName, path);
    if (name === rowName) row = {};
    else if (row) { field = name; row[field] = ''; }
  };
  parser.ontext = parser.oncdata = value => { if (row && field) row[field] += value; };
  parser.onclosetag = name => {
    if (name === rowName) { rows.push(row); row = null; }
    field = null;
    depth--;
  };
  parser.write(read(path)).close();
  assert(rows.length > 0, 'Empty ' + path);
  return rows;
}
const maps = xmlRows('/sitemap-index.xml', 'sitemapindex', 'sitemap');
const entries = maps.flatMap(({ loc }) => {
  const file = checkLink(loc, '/sitemap-index.xml');
  assert(file && file.endsWith('.xml'), 'Unexpected child sitemap ' + loc);
  return xmlRows(file, 'urlset', 'url').map(row => row.loc);
});
sameMembers(entries, [...pages.keys()].map(url), 'Sitemap does not match public URLs');
const items = xmlRows('/feed.xml', 'rss', 'item');
sameMembers(items.map(item => item.guid), articles.keys(), 'RSS should contain every question exactly once');
for (const item of items) {
  const article = articles.get(item.guid);
  assert.equal(item.link, item.guid);
  assert.equal(item.title, article.headline);
  assert.equal(item.pubDate, new Date(article.datePublished).toUTCString());
  assert.equal(item.description, article.description);
}
console.log('Static checks passed for ' + pages.size + ' pages, ' + articles.size + ' question articles, 2 guides and ' + Object.keys(videos).length + ' videos.');
