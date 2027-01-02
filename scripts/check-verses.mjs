// Every Scripture quote on the site must match the Literal Standard Version word
// for word. The channel kit and its videos quote the Berean Standard Bible, so
// those are checked against that. The build stops if one does not match.
//
//   <Verse r="John 8:58">…</Verse>   <Q r="Mark 2:7">…</Q>   in .astro and .mdx
//   verse: { r: 'John 8:58', html: '…' }                     in src/data/days.js
//   the seven full readings                                 in src/data/passages.json
//   “…” (John 8:58), or the reference alone on the next line   in channel/*.md
//
// Use … to skip words inside a quote. Both Bibles are in src/data/bible.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { bookNamed } from '../src/data/books.js';
import { versesOf } from '../src/lib/bible.js';

const root = new URL('..', import.meta.url).pathname;
const bible = Object.fromEntries(['bsb', 'lsv'].map(v => [v, JSON.parse(readFileSync(join(root, `src/data/bible/${v}.json`), 'utf8'))]));

// The LSV marks a break in a line of poetry with ||. Quotes may leave it out.
const clean = s => s.replace(/<[^>]+>/g, '').replace(/\{'?\s*'?\}/g, ' ').replace(/&nbsp;/g, ' ').replace(/&rsquo;/g, '’')
  .replace(/["“”‘’']/g, '').replace(/\|\|/g, ' ').replace(/[—–]/g, ' ').replace(/\s+([.,;:!?])/g, '$1').replace(/\s+/g, ' ').trim();

export function check(version, reference, quote, whole) {
  const m = /^(.+?) (\d+):(\d+)(?:[–-](?:(\d+):)?(\d+))?$/.exec(reference.trim());
  const id = m && bookNamed(m[1])?.id;
  if (!id) return `cannot read the reference "${reference}"`;
  const [, book, ch, from, ch2, to = from] = m;
  const text = [];
  for (let c = +ch; c <= +(ch2 ?? ch); c++) {
    if (!bible[version][id][c - 1]) return `${book} ${c} does not exist`;
    const verses = versesOf(bible[version][id][c - 1]);
    const last = c === +(ch2 ?? ch) ? +to : Math.max(...Object.keys(verses));
    for (let v = c === +ch ? +from : 1; v <= last; v++) {
      if (!verses[v]) return `${book} ${c}:${v} does not exist`;
      text.push(verses[v]);
    }
  }
  const source = clean(text.join(' '));
  let at = 0;
  if (whole && clean(quote) !== source) return 'is not the whole reading';
  for (const part of quote.split('…').map(clean).filter(Boolean)) {
    const found = source.indexOf(part, at);
    if (found < 0) return `does not match the ${version.toUpperCase()}\n      ours: ${part}\n      ${version.toUpperCase()}:  ${source}`;
    at = found + part.length;
  }
  return null;
}

function walk(dir, test, out = []) {
  if (existsSync(dir)) for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, test, out); else if (test.test(e.name)) out.push(p);
  }
  return out;
}

const quotes = [];
for (const file of walk(join(root, 'src'), /\.(astro|mdx)$/)) {
  const text = readFileSync(file, 'utf8');
  for (const m of text.matchAll(/<(Verse|Q)\s[^>]*?r="([^"]+)"[^>]*>([\s\S]*?)<\/\1>/g)) quotes.push([file, m[2], m[3]]);
}
const days = join(root, 'src/data/days.js');
if (existsSync(days)) for (const d of (await import(pathToFileURL(days).href)).days) quotes.push([days, d.verse.r, d.verse.html]);
const readings = join(root, 'src/data/passages.json');
if (existsSync(readings)) for (const [r, paragraphs] of Object.entries(JSON.parse(readFileSync(readings, 'utf8')))) {
  const [place, list] = r.split(':'), verses = {}; let n;
  for (const [number, html] of paragraphs.flat()) { n = number || n; verses[n] = `${verses[n] ?? ''} ${html}`; }
  for (const part of list.split(', ')) { // every verse in the range, whole and in order
    const [from, to] = part.split('–').map(Number);
    quotes.push([readings, `${place}:${part}`, Array.from({ length: to - from + 1 }, (_, i) => verses[from + i]).join(' ')]);
  }
}
for (const file of walk(join(root, 'channel'), /\.md$/)) {
  const text = readFileSync(file, 'utf8');
  for (const m of text.matchAll(/“([^”]+)”\s*\(((?:[1-3] )?[A-Z][a-z]+ \d+:\d+(?:[–-]\d+)?)\)/g)) quotes.push([file, m[2], m[1]]);
  for (const m of text.matchAll(/“([^”]+)”\n((?:[1-3] )?[A-Z][a-z]+ \d+:\d+(?:[–-]\d+)?)$/gm)) quotes.push([file, m[2], m[1]]);
}

const counts = { lsv: 0, bsb: 0 };
let bad = 0;
for (const [file, r, quote] of quotes) {
  const version = relative(root, file).startsWith('channel') ? 'bsb' : 'lsv';
  const problem = check(version, r, quote, file === readings);
  counts[version]++;
  if (problem) { bad++; console.error(`✗ ${relative(root, file)}  ${r}  ${problem}`); }
}
if (bad) { console.error(`\n${bad} of ${quotes.length} Scripture quotes need fixing.`); process.exit(1); }
console.log(`All ${counts.lsv} Scripture quotes on the site match the LSV word for word${counts.bsb ? `, and all ${counts.bsb} in the channel kit match the BSB` : ''}.`);
