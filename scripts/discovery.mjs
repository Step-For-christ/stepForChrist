// After Astro has rendered the public site, derive text and RSS from those same pages.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeHTML, escapeUTF8 } from 'entities';
import { parse, TEXT_NODE } from 'ultrahtml';
import { querySelector, querySelectorAll } from 'ultrahtml/selector';
import { site } from '../src/data/site.js';
import { license } from '../src/data/bibles.js';
import { isScripturePage } from '../src/lib/bible.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = join(root, 'dist');
const output = (file, text) => writeFileSync(join(dist, file), text.trim() + '\n');
const compact = text => text.replace(/\s+/g, ' ').trim();
const block = text => text.trim() ? '\n\n' + text.trim() + '\n\n' : '';

// Only convert the article or page body. Discard app controls, keep the contents
// of disclosures, preserve the distinction between Scripture and commentary.
function markdown(main, canonical, title) {
  function link(label, href) {
    const url = new URL(decodeHTML(href), canonical);
    if (!['https:', 'http:', 'tel:', 'mailto:'].includes(url.protocol)) throw new Error('Invalid link on ' + canonical);
    return '[' + compact(label) + '](' + url.href.replaceAll('(', '%28').replaceAll(')', '%29') + ')';
  }

  function render(node) {
    if (node.type === TEXT_NODE) return decodeHTML(node.value).replace(/\s+/g, ' ');
    const { name, attributes = {}, children = [] } = node;
    if ('hidden' in attributes || attributes['aria-hidden'] === 'true' ||
        ['svg', 'canvas', 'script', 'noscript', 'style', 'button', 'template'].includes(name)) return '';
    const split = /\b(byline|dates)\b/.test(attributes.class);
    const rendered = children.map(render);
    const content = split ? rendered.map(compact).filter(Boolean).join(' · ') : rendered.join('');
    const text = compact(content);
    switch (name) {
      case 'br': return ' ';
      case 'h1': return text === title ? '' : block('**' + text + '**');
      case 'h2': case 'h3': case 'h4': case 'h5': case 'h6':
        return block('#'.repeat(Number(name[1])) + ' ' + text);
      case 'p': case 'section': case 'article': case 'figure': case 'aside':
      case 'details': case 'div': case 'header': case 'nav': case 'table': return block(content);
      case 'summary': return block('**' + text + '**');
      case 'blockquote': return block('> ' + text);
      case 'figcaption': return block(text);
      case 'span':
        if (node.parent.name === 'a' && node.parent.parent.name === 'figcaption') return ' · ' + text;
        if (node.parent.name === 'li') return ' ' + content;
        if (attributes.class === 'scripture') return '*' + text + '*';
        return content;
      case 'sup': return '**' + text + '** ';
      case 'strong': case 'b': return '**' + text + '**';
      case 'em': case 'i': return '*' + text + '*';
      case 'a': return attributes.href ? link(text || attributes['aria-label'] || attributes.href, attributes.href) : content;
      case 'video': case 'iframe': {
        const src = attributes.src || querySelector(node, 'source')?.attributes.src;
        return src ? block(link(attributes['aria-label'] || attributes.title || 'Watch the video', src)) : content;
      }
      case 'ul': case 'ol': return block(content);
      case 'li': {
        // Guide days and question cards already have their own section headings.
        if (querySelector(node, 'h2, h3')) return block(content);
        const marker = node.parent.name === 'ol' ? '1. ' : '- ';
        return marker + text + '\n';
      }
      case 'tr': {
        const cells = children.filter(c => ['th', 'td'].includes(c.name));
        const row = '| ' + cells.map(c => compact(render(c)).replaceAll('|', '\\|')).join(' | ') + ' |\n';
        return cells[0]?.name === 'th' ? row + '|' + ' --- |'.repeat(cells.length) + '\n' : row;
      }
      default: return content;
    }
  }
  return render(main).replace(/[ \t]*\n[ \t]*/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

function readPage(file) {
  const document = parse(readFileSync(join(dist, file), 'utf8'));
  const meta = selector => decodeHTML(querySelector(document, selector).attributes.content);
  const path = '/' + file.slice(0, -'index.html'.length);
  const url = site.url + path;
  if (querySelector(document, 'link[rel="canonical"]')?.attributes.href !== url)
    throw new Error('Unexpected canonical URL for ' + file);
  if (querySelector(document, 'meta[name="robots"]')?.attributes.content?.includes('noindex'))
    throw new Error('Non-public page in discovery list: ' + file);

  const md = path === '/' ? '/home.md' : path.slice(0, -1) + '.md';
  const title = path === '/' ? site.name : meta('meta[property="og:title"]');
  const description = meta('meta[name="description"]');
  const body = markdown(querySelector(document, 'main'), url, title);
  const summary = body.includes(description) ? [] : [description];
  // The footer isn't copied, so pages that quote the LSV carry its credit here. Videos quote the BSB.
  const credit = !path.startsWith('/watch/') && ['.verse', '.scripture', '.passage'].some(quote => querySelector(querySelector(document, 'main'), quote))
    ? ['Scripture: [Literal Standard Version](https://www.lsvbible.com), copyright © 2020 Covenant Press, [CC BY-SA 4.0](' + license + '). Words in [brackets] were added by the translators.'] : [];
  const content = ['# ' + title, ...summary, '[Original page](' + url + ')', body, ...credit].join('\n\n');
  const page = { path, url, md, title, description, content };

  if (/^\/questions\/[^/]+\/$/.test(path)) {
    const schemas = querySelectorAll(document, 'script[type="application/ld+json"]').flatMap(node => {
      const data = JSON.parse(node.children[0].value);
      return data['@graph'] ?? data;
    });
    const article = schemas.find(item => item['@type'] === 'Article');
    const published = Date.parse(article?.datePublished);
    if (!Number.isFinite(published)) throw new Error('Missing article publication date on ' + path);
    page.published = published;
  }
  return page;
}

const pages = readdirSync(dist, { recursive: true })
  .filter(file => /(^|\/)index\.html$/.test(file) && file !== '404/index.html' && !isScripturePage('/' + file))
  .sort().map(readPage);
const home = pages.find(p => p.path === '/');
const questions = pages.filter(p => p.published != null).sort((a, b) => b.published - a.published);
if (!home || !questions.length) throw new Error('Expected a home page and at least one article.');

const links = list => list.map(p => '- [' + p.title + '](' + p.url + ') · [Markdown](' + site.url + p.md + ') — ' + p.description).join('\n');
const index = [
  '# ' + site.name,
  '> ' + home.description,
  '## Start here',
  links([home, ...pages.filter(p => p !== home && p.published == null && !p.path.startsWith('/watch/'))]),
  '## Answers from Scripture',
  links(questions),
  '## Videos',
  links(pages.filter(p => p.path.startsWith('/watch/'))),
  '- [YouTube channel](' + site.channel + ')',
  '## Resources',
  '- [Printable seven-day guide](' + site.url + '/first-steps.pdf)\n' +
  '- The whole Bible as plain text: [BSB](' + site.url + '/bible/files/bsb.txt) · [LSV](' + site.url + '/bible/files/lsv.txt)\n' +
  '- [How to cite Scripture and sources](' + site.url + '/agents.md)\n' +
  '- [All pages in one file](' + site.url + '/llms-full.txt)\n' +
  '- [RSS feed](' + site.url + '/feed.xml)',
  '## Contact',
  'Send corrections to [contact@stepforchrist.com](mailto:contact@stepforchrist.com).'
].join('\n\n');

const items = questions.map(p => [
  '    <item>',
  '      <title>' + escapeUTF8(p.title) + '</title>',
  '      <link>' + escapeUTF8(p.url) + '</link>',
  '      <guid isPermaLink="true">' + escapeUTF8(p.url) + '</guid>',
  '      <pubDate>' + new Date(p.published).toUTCString() + '</pubDate>',
  '      <description>' + escapeUTF8(p.description) + '</description>',
  '    </item>'
].join('\n'));
const rss = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
  '  <channel>',
  '    <title>' + escapeUTF8(site.name) + ' | Questions about Jesus</title>',
  '    <link>' + site.url + '/questions/</link>',
  '    <atom:link href="' + site.url + '/feed.xml" rel="self" type="application/rss+xml" />',
  '    <description>' + escapeUTF8(home.description) + '</description>',
  '    <language>en</language>',
  ...items,
  '  </channel>',
  '</rss>'
].join('\n');

if (new Set(pages.map(p => p.md)).size !== pages.length || pages.some(p => p.md === '/agents.md'))
  throw new Error('Markdown routes must be unique. The paths /home.md and /agents.md are reserved.');
for (const p of pages) output(p.md.slice(1), p.content);
output('llms.txt', index);
output('llms-full.txt', [home, ...pages.filter(p => p !== home)].map(p => p.content).join('\n\n---\n\n'));
output('feed.xml', rss);
output('version.txt', execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }));
console.log('Generated Markdown for ' + pages.length + ' pages and RSS for ' + questions.length + ' articles.');
