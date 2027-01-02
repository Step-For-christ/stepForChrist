// Imports the full BSB and LSV from their publishers' files. Only needed when a
// publisher releases a corrected text.
//
//   node scripts/import-bibles.mjs            writes src/data/bible/*.json
//   node scripts/import-bibles.mjs --files    also replaces the files in public/bible/files
//
// Every verse is compared with the publisher's own plain text before anything is
// written. The output keeps the wording exactly and only simplifies the markup:
//
//   { JHN: [ { blocks: [[kind, text], …], notes: [[verse, text], …] }, … ] }
//
// In a block, {5} starts verse 5, {n2} refers to the second note and <J>…</J> holds
// the words of Jesus. Kinds: p, q1, q2, li1, li2, qr (lines), s1, s2, ms, r, d, qa, pc.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bibles } from '../src/data/bibles.js';
import { books } from '../src/data/books.js';

const root = new URL('..', import.meta.url).pathname;
const temp = mkdtempSync(join(tmpdir(), 'bibles-'));
async function save(url, name) {
  const res = await fetch(url);
  if (!res.ok) throw Error(`Could not load ${url} (${res.status})`);
  const file = join(temp, name);
  writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  if (name.endsWith('.zip')) execFileSync('unzip', ['-qo', file, '-d', join(temp, name.slice(0, -4))]);
  return file;
}

const tidy = s => s.replace(/\s+/g, ' ').trim();
// Inline markup that carries no meaning here: Strong's numbers, supplied words, links, italics.
const plain = s => s.replace(/\\\+?w ([^|\\]*)(?:\|[^\\]*)?\\\+?w\*/g, '$1')
  .replace(/\\\+?ref ([^|\\]*)(?:\|[^\\]*)?\\\+?ref\*/g, '$1')
  .replace(/\\\+?fv (\d+)\\\+?fv\*/g, '[$1] ')
  .replace(/\\\+?(?:add|it|bd|fqa|ft|fq|fk)\b(?:\*| ?)/g, '');

function parse(usfm) {
  const chapters = [];
  let chapter, verse = 0, jesus = false;
  usfm = plain(usfm.replace(/\r/g, '').replace(/\\f \+ ([\s\S]*?)\\f\*/g, (_, note) => `\u0001${note}\u0002`));
  // Split into paragraph-level markers. Verse and character markers stay inside them.
  for (const [, kind, body] of usfm.matchAll(/\\(id|h|toc\d|mt\d|c|p|m|b|q1|q2|qr|qa|li1|li2|lf|d|s1|s2|ms|r|pc)(?![a-z\d*])([\s\S]*?)(?=\\(?:id|h|toc\d|mt\d|c|p|m|b|q1|q2|qr|qa|li1|li2|lf|d|s1|s2|ms|r|pc)(?![a-z\d*])|$)/g)) {
    if (kind === 'c') { chapters.push(chapter = { blocks: [], notes: [] }); verse = 0; if (+body !== chapters.length) throw Error(`Chapter ${body} is out of order`); continue; }
    if (!chapter) continue;
    let text = jesus ? '<J>' : '';
    for (const piece of body.split(/(\\v \d+|\\wj\*?|\u0001[^\u0002]*\u0002)/)) {
      if (/^\\v /.test(piece)) { verse = +piece.slice(3); text += `{${verse}}`; }
      else if (piece === '\\wj') { jesus = true; text += '<J>'; }
      else if (piece === '\\wj*') { jesus = false; text += '</J>'; }
      else if (piece[0] === '\u0001') {
        chapter.notes.push([verse, tidy(piece.slice(1, -1).replace(/^\\fr \S+/, ''))]);
        text += `{n${chapter.notes.length}}`;
      } else text += piece;
    }
    text = tidy(text + (jesus ? '</J>' : '')).replace(/<J>\s*<\/J>/g, '').replace(/<J>(\s+)/g, '$1<J>').replace(/(\{\d+\}) /g, '$1');
    if (/[\\|\u0001\u0002]/.test(text.replaceAll('||', ''))) throw Error(`Unknown markup: ${text}`);
    chapter.blocks.push([kind === 'm' || kind === 'lf' ? 'p' : kind, text]);
  }
  for (const c of chapters) c.blocks = c.blocks.filter(([kind, text]) => text || kind === 'b');
  return chapters;
}

// The BSB's USFM has leftovers that its reading text does not: brackets around
// supplied words, ". . ." placeholders, spaced dashes in headings, and a stray ’’ closing some chapters.
const polishBsb = usfm => usfm.replace(/(\\f \+[\s\S]*?\\f\*)|[[\]]| \. \. \./g, (_, note) => note ?? '')
  .replace(/ — ?/g, '—').replace(/’’(?=(?:\\f \+[^\n]*?\\f\*|\\wj\*)*\s*(?:\\b\s*)*(?:\\c |$(?![\s\S])))/g, '');

// The USFM also has spacing typos ("present ."). Once the letters agree, use the
// spacing of the reading text. Tags stay next to the word they belong to.
function respace(chapters, spaced) {
  chapters.forEach((c, i) => {
    let n = 0, at = 0;
    for (const block of c.blocks) if (!headings.includes(block[0]) && (n || /\{\d/.test(block[1]))) {
      let out = '', tags = [];
      for (const [token] of block[1].matchAll(/\{n?\d+\}|<\/?J>|\S/g)) {
        if (/^\{\d/.test(token)) { n = token.slice(1, -1); at = 0; }
        if (token.length > 1) { tags.push(token); continue; }
        const text = spaced(`${i + 1}:${n}`);
        const gap = text?.[at] === ' ';
        if (gap) at++;
        if (text && text[at] !== token) return; // reported as a difference below
        at++;
        const opening = tags.findIndex(t => t === '<J>' || /^\{\d/.test(t));
        const split = opening < 0 ? tags.length : opening;
        const fresh = tags.some(t => /^\{\d/.test(t)); // a new verse in the same paragraph
        out += tags.slice(0, split).join('') + ((gap || fresh) && out ? ' ' : '') + tags.slice(split).join('') + token;
        tags = [];
      }
      block[1] = out + tags.join('');
    }
  });
}

const headings = ['s1', 's2', 'ms', 'r', 'qa'];
function verses(chapters) {
  const out = new Map();
  chapters.forEach((c, i) => {
    let n = 0;
    for (const [kind, text] of c.blocks) if (!headings.includes(kind)) {
      for (const part of text.replace(/<\/?J>|\{n\d+\}/g, '').split(/(?=\{\d+\})/)) {
        const m = /^\{(\d+)\}/.exec(part);
        if (m) { n = m[1]; if (out.has(`${i + 1}:${n}`)) throw Error(`Repeated verse ${i + 1}:${n}`); out.set(`${i + 1}:${n}`, ''); }
        if (n) out.set(`${i + 1}:${n}`, `${out.get(`${i + 1}:${n}`)} ${m ? part.slice(m[0].length) : part}`);
      }
    }
  });
  return out;
}
const bare = s => tidy(s).replace(/— /g, '—'); // a line of poetry may break after a dash

async function build(id, zip, fileFor, reference, polish = s => s) {
  await save(zip, `${id}.zip`);
  const dir = join(temp, id), names = readdirSync(dir), out = {}, problems = [];
  const expected = await reference();
  let count = 0;
  for (const book of books) {
    const chapters = parse(polish(readFileSync(join(dir, names.find(n => fileFor(n, book.id))), 'utf8')));
    if (chapters.length !== book.chapters) throw Error(`${book.name} has ${chapters.length} chapters`);
    respace(chapters, ref => expected.has(`${book.id} ${ref}`) ? tidy(expected.get(`${book.id} ${ref}`)) : undefined);
    const ours = verses(chapters);
    for (const [ref, text] of ours) {
      const theirs = expected.get(`${book.id} ${ref}`);
      if (theirs == null || bare(theirs) !== bare(text)) problems.push(`${id} ${book.id} ${ref}\n  ours:   ${tidy(text)}\n  theirs: ${theirs}`);
      expected.delete(`${book.id} ${ref}`);
      count++;
    }
    out[book.id] = chapters;
  }
  for (const [ref, text] of expected) if (text.trim()) problems.push(`${id} is missing ${ref}: ${text}`);
  if (problems.length) throw Error(`${problems.length} differences\n${problems.slice(0, +process.env.SHOW || 12).join('\n')}`);
  mkdirSync(join(root, 'src/data/bible'), { recursive: true });
  writeFileSync(join(root, `src/data/bible/${id}.json`),
    `{\n${Object.entries(out).map(([b, cs]) => `"${b}":[\n${cs.map(c => JSON.stringify(c)).join(',\n')}\n]`).join(',\n')}\n}\n`);
  console.log(`${id.toUpperCase()}: ${count} verses match the publisher's plain text.`);
}

const codes = new Map(books.flatMap(b => [[b.name, b.id], [b.one, b.id]]));
try {
  const results = await Promise.allSettled([
    build('bsb', 'https://bereanbible.com/bsb_usfm.zip', (n, b) => n === `${b}.usfm`, async () => new Map(
      readFileSync(await save('https://bereanbible.com/bsb.txt', 'bsb.txt'), 'utf8').split(/\r?\n/)
        .map(l => /^(.+) (\d+:\d+)\t(.*)$/.exec(l)).filter(Boolean).map(([, b, r, t]) => [`${codes.get(b)} ${r}`, t])), polishBsb),
    build('lsv', 'https://ebible.org/Scriptures/englsv_usfm.zip', (n, b) => n.slice(3) === `${b}englsv.usfm`, async () => {
      await save('https://ebible.org/Scriptures/englsv_vpl.zip', 'lsv-vpl.zip');
      const lines = readFileSync(join(temp, 'lsv-vpl/englsv_vpl.txt'), 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)
        .map(l => /^(\S+) (\d+:\d+) (.*)$/.exec(l)).filter(Boolean);
      const order = [...new Set(lines.map(l => l[1]))]; // this file has its own book codes, in the usual order
      if (order.length !== books.length) throw Error(`The LSV has ${order.length} books`);
      return new Map(lines.map(([, b, r, t]) => [`${books[order.indexOf(b)].id} ${r}`, t]));
    })
  ]);
  const failed = results.filter(r => r.status === 'rejected').map(r => r.reason.message);
  if (failed.length) throw Error(failed.join('\n\n'));
  if (process.argv.includes('--files')) {
    mkdirSync(join(root, 'public/bible/files'), { recursive: true });
    await Promise.all(Object.values(bibles).flatMap(b => b.files).map(async ({ file, source }) => {
      const name = file.split('/').pop();
      const saved = await save(source, source.endsWith('.zip') ? `file-${name}.zip` : `file-${name}`);
      copyFileSync(source.endsWith('.zip') ? join(temp, `file-${name}`, 'englsv_vpl.txt') : saved, join(root, 'public', file));
    }));
  }
} finally { rmSync(temp, { recursive: true, force: true }); }
