// Every Scripture quote on the site and in the channel kit must match the
// Berean Standard Bible word for word. The build stops if one does not.
//
//   <Verse r="John 8:58">…</Verse>   <Q r="Mark 2:7">…</Q>   in .astro and .mdx
//   verse: { r: 'John 8:58', html: '…' }                     in src/data/days.js
//   the seven full readings                                 in src/data/passages.json
//   “…” (John 8:58), or the reference alone on the next line   in channel/*.md
//
// Use … to skip words inside a quote. Chapters are cached in data/bsb.
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = new URL('..', import.meta.url).pathname;
const cache = join(root, 'data/bsb');
const BOOKS = Object.fromEntries(`Genesis GEN,Exodus EXO,Leviticus LEV,Numbers NUM,Deuteronomy DEU,Joshua JOS,Judges JDG,Ruth RUT,1 Samuel 1SA,2 Samuel 2SA,1 Kings 1KI,2 Kings 2KI,1 Chronicles 1CH,2 Chronicles 2CH,Ezra EZR,Nehemiah NEH,Esther EST,Job JOB,Psalm PSA,Psalms PSA,Proverbs PRO,Ecclesiastes ECC,Song of Solomon SNG,Isaiah ISA,Jeremiah JER,Lamentations LAM,Ezekiel EZK,Daniel DAN,Hosea HOS,Joel JOL,Amos AMO,Obadiah OBA,Jonah JON,Micah MIC,Nahum NAM,Habakkuk HAB,Zephaniah ZEP,Haggai HAG,Zechariah ZEC,Malachi MAL,Matthew MAT,Mark MRK,Luke LUK,John JHN,Acts ACT,Romans ROM,1 Corinthians 1CO,2 Corinthians 2CO,Galatians GAL,Ephesians EPH,Philippians PHP,Colossians COL,1 Thessalonians 1TH,2 Thessalonians 2TH,1 Timothy 1TI,2 Timothy 2TI,Titus TIT,Philemon PHM,Hebrews HEB,James JAS,1 Peter 1PE,2 Peter 2PE,1 John 1JN,2 John 2JN,3 John 3JN,Jude JUD,Revelation REV`
  .split(',').map(s => [s.slice(0, s.lastIndexOf(' ')), s.slice(s.lastIndexOf(' ') + 1)]));

const clean = s => s.replace(/<[^>]+>/g, '').replace(/\{'?\s*'?\}/g, ' ').replace(/&nbsp;/g, ' ').replace(/&rsquo;/g, '’')
  .replace(/["“”‘’']/g, '').replace(/[—–]/g, ' ').replace(/\s+([.,;:!?])/g, '$1').replace(/\s+/g, ' ').trim();

async function chapter(book, n) {
  const file = join(cache, `${book}-${n}.json`);
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  const res = await fetch(`https://bible.helloao.org/api/BSB/${book}/${n}.json`);
  if (!res.ok) throw Error(`Could not load ${book} ${n} (${res.status})`);
  const data = await res.json();
  const verses = {};
  for (const v of data.chapter.content) if (v.type === 'verse')
    verses[v.number] = v.content.map(x => typeof x === 'string' ? x : x.text ?? (x.lineBreak ? ' ' : '')).join(' ').replace(/\s+/g, ' ').trim();
  mkdirSync(cache, { recursive: true });
  writeFileSync(file, JSON.stringify(verses, null, 1));
  return verses;
}

export async function check(reference, quote, whole) {
  const m = /^(.+?) (\d+):(\d+)(?:[–-](?:(\d+):)?(\d+))?$/.exec(reference.trim());
  if (!m || !BOOKS[m[1]]) return `cannot read the reference "${reference}"`;
  const [, book, ch, from, ch2, to = from] = m;
  const text = [];
  for (let c = +ch; c <= +(ch2 ?? ch); c++) {
    const verses = await chapter(BOOKS[book], c);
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
    if (found < 0) return `does not match the BSB\n      ours: ${part}\n      BSB:  ${source}`;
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

let bad = 0;
for (const [file, r, quote] of quotes) {
  const problem = await check(r, quote, file === readings);
  if (problem) { bad++; console.error(`✗ ${relative(root, file)}  ${r}  ${problem}`); }
}
if (bad) { console.error(`\n${bad} of ${quotes.length} Scripture quotes need fixing.`); process.exit(1); }
console.log(`All ${quotes.length} Scripture quotes match the BSB word for word.`);
