// Imports the Hebrew and Greek words behind the BSB and the LSV. Run it again after
// import-bibles.mjs, or when a publisher corrects its word data.
//
//   node scripts/import-interlinear.mjs                     downloads the sources
//   node scripts/import-interlinear.mjs --sources <folder>  uses copies already there
//
// BSB: the Berean translation tables (public domain), which link each word to the English.
// LSV: STEPBible's tagged Hebrew and Greek (CC BY 4.0). Its makers ask people not to post
// copies of their files, so only the fields our pages show are kept here.
//
// src/data/interlinear/{bsb,lsv}.json:
//   grammar  descriptions, looked up by number
//   forms    BSB [word, sound, Strong's, grammar, Aramaic?]
//            LSV [word, sound, Strong's, grammar, Aramaic?, meaning]
//   text     { JHN: [ { verse: [forms in the original order] } ] }, and for the BSB
//            { verse: [forms, English phrase for each (-1 = none), phrase starts and ends] }
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { books } from '../src/data/books.js';
import { versesOf } from '../src/lib/bible.js';

const root = new URL('..', import.meta.url).pathname;
const at = process.argv.indexOf('--sources');
const folder = at > 0 ? process.argv[at + 1] : mkdtempSync(join(tmpdir(), 'interlinear-'));
const commit = '5de0a47f35f0fc13dfe1430d104e5db8a4285f9c';
const step = path => `https://raw.githubusercontent.com/STEPBible/STEPBible-Data/${commit}/${encodeURIComponent(path).replaceAll('%2F', '/')}`;
const ot = part => step(`Translators Amalgamated OT+NT/TAHOT ${part} - Translators Amalgamated Hebrew OT - STEPBible.org CC BY.txt`);
const nt = part => step(`Translators Amalgamated OT+NT/TAGNT ${part} - Translators Amalgamated Greek NT - STEPBible.org CC-BY.txt`);
const sources = {
  'bsb_tables.tsv': 'https://bereanbible.com/bsb_tables.tsv',
  'ot1.txt': ot('Gen-Deu'), 'ot2.txt': ot('Jos-Est'), 'ot3.txt': ot('Job-Sng'), 'ot4.txt': ot('Isa-Mal'),
  'nt1.txt': nt('Mat-Jhn'), 'nt2.txt': nt('Act-Rev'),
  'tehmc.txt': step('Morphology codes/TEHMC - Translators Expansion of Hebrew Morphology Codes - STEPBible.org CC BY.txt'),
  'tegmc.txt': step('Morphology codes/TEGMC - Translators Expansion of Greek Morphhology Codes - STEPBible.org CC BY.txt')
};
// The LSV starts some verses a phrase earlier or later than other Bibles. Each was checked by
// hand. 3 takes the next verse's first three words, and -3 gives it this verse's last three.
const breaks = {
  'GEN 8:15': 9, 'GEN 8:16': 15, 'JDG 2:1': -17, '1SA 19:1': -6, '1KI 20:2': -6, '1CH 2:38': -4, '1CH 8:3': -1, '1CH 27:21': 4,
  '2CH 7:19': 6, '2CH 18:10': -6, '2CH 25:17': -3, '2CH 30:18': 1, 'EZR 5:7': -4, 'JOB 1:10': -6, 'PSA 22:15': -3, 'PSA 73:1': 4,
  'PSA 73:2': 3, 'PSA 73:3': 4, 'PSA 94:10': 1, 'PSA 109:2': 2, 'PSA 115:7': -3, 'PRO 23:4': 4, 'SNG 1:17': 5, 'SNG 2:1': 3, 'SNG 8:12': 2,
  'ISA 1:16': 2, 'ISA 38:19': -7, 'ISA 54:3': -3, 'JER 13:8': 3, 'JER 25:4': 1, 'JER 27:2': -3, 'JER 27:4': -4, 'JER 35:12': 6,
  'EZK 1:28': -12, 'EZK 3:16': -5, 'EZK 7:1': 9, 'EZK 9:3': -9, 'EZK 9:6': -6, 'EZK 11:15': -5, 'EZK 23:1': 2, 'EZK 26:1': 2, 'EZK 30:20': 2,
  'HOS 4:13': -6, 'JOL 1:14': -3, 'OBA 1:9': -1, 'ZEC 7:5': -11, 'MAL 1:2': -9,
  'MAT 17:14': -2, 'MAT 17:24': 2, 'MAT 20:4': -3, 'MAT 20:11': 1, 'MAT 20:18': -4, 'MAT 26:14': 1, 'MAT 27:3': 1, 'MRK 6:27': -8,
  'LUK 1:74': -2, 'LUK 3:25': -2, 'LUK 3:27': -2, 'LUK 3:29': -2, 'LUK 3:31': -2, 'LUK 3:33': -2, 'LUK 3:37': -2, 'LUK 6:17': -10,
  'JHN 1:26': 10, 'JHN 7:53': 8, 'JHN 8:1': 7, 'JHN 9:6': 3, 'JHN 9:17': -6, 'JHN 11:33': 2, 'JHN 16:31': 3, 'JHN 20:11': 7, 'JHN 21:5': -3,
  'ACT 10:46': -4, 'ROM 2:21': -5, 'ROM 4:16': -5, 'ROM 9:23': 4, 'ROM 11:19': 1, 'ROM 12:19': -4, '2CO 6:14': -6, 'GAL 3:8': -6,
  'EPH 6:2': -6, 'PHP 3:8': 4, 'REV 1:10': 1, 'REV 7:2': 1
};
const problems = [];
const tidy = s => s.replace(/\s+/g, ' ').trim();
// STEPBible marks words that don't belong in English with <angle brackets>, and questions with ¿.
const meaningOf = text => {
  const s = tidy(text.replace(/[¿]/g, '').replace(/ !/g, '!'));
  const plain = tidy(s.replace(/<[^>]*>/g, ''));
  if (/[\p{L}\d]/u.test(plain)) return plain;
  return s.includes('<obj.>') ? '(object marker)' : s ? `(${tidy(s.replace(/[<>]/g, ''))})` : '(question)';
};
const bible = version => JSON.parse(readFileSync(join(root, `src/data/bible/${version}.json`), 'utf8'));

// Numbers repeated values, so each one is stored once.
function table() {
  const list = [], seen = new Map();
  return { list, add(value) {
    const key = JSON.stringify(value);
    if (!seen.has(key)) seen.set(key, list.push(value) - 1);
    return seen.get(key);
  } };
}
function save(version, about, grammar, forms, text) {
  const line = (list, end = ',\n') => list.map(x => JSON.stringify(x)).join(end);
  mkdirSync(join(root, 'src/data/interlinear'), { recursive: true });
  writeFileSync(join(root, `src/data/interlinear/${version}.json`), `{\n"about":${JSON.stringify(about)},\n"grammar":[\n${line(grammar.list)}\n],\n"forms":[\n${line(forms.list)}\n],\n"text":{\n${
    Object.entries(text).map(([b, chapters]) => `"${b}":[\n${line(chapters)}\n]`).join(',\n')}\n}\n}\n`);
}

function importBsb() {
  const ours = bible('bsb'), grammar = table(), forms = table(), text = {}, verses = new Map();
  const ids = new Map(books.flatMap(b => [[b.name, b.id], [b.one, b.id]]));
  let rows;
  for (const line of readFileSync(join(folder, 'bsb_tables.tsv'), 'utf8').split(/\r?\n/).slice(1)) {
    const r = line.split('\t');
    if (r[12]?.trim()) {
      const [, book, ref] = /^(.+) (\d+:\d+)$/.exec(r[12].trim());
      if (!ids.has(book)) throw Error(`Unknown book ${book}`);
      verses.set(`${ids.get(book)} ${ref}`, rows = []);
    }
    if (rows && (r[5]?.trim() || r[18]?.trim())) rows.push(r);
  }
  let count = 0, linked = 0;
  for (const { id } of books) text[id] = ours[id].map((chapter, c) => Object.fromEntries(Object.entries(versesOf(chapter)).map(([v, english]) => {
    const where = `${id} ${c + 1}:${v}`, found = verses.get(where);
    verses.delete(where);
    if (!found?.length) { problems.push(`BSB ${where} has no words`); return [v, [[], [], []]]; }
    // Find each phrase in our own text, in order, ignoring spaces.
    const places = [...english].flatMap((ch, i) => ch === ' ' ? [] : [i]);
    if ([...english].length !== english.length) throw Error(`${where} has characters this can't count`);
    const packed = english.replaceAll(' ', '');
    const spans = [], phrase = new Map();
    let from = 0;
    for (const r of found) {
      let words = tidy(r[18].replace(/<[^>]+>/g, '').replace(/[[\]{}]|vvv|\. \. \./g, ''));
      if (!/[\p{L}\d]/u.test(words)) continue;
      const wanted = words;
      let start = -1;
      while (words && (start = packed.indexOf(words.replaceAll(' ', ''), from)) < 0) words = words.includes(' ') ? words.replace(/ \S+$/, '') : '';
      if (words !== wanted) problems.push(`BSB ${where}: “${wanted}” → “${words}”`);
      if (!words) continue;
      from = start + words.replaceAll(' ', '').length;
      phrase.set(r, spans.length / 2);
      spans.push(places[start], places[from - 1] + 1);
    }
    // ". . ." shares the English phrase before it and "vvv" the one after it. "-" isn't translated.
    const own = new Set(phrase.keys());
    found.forEach((r, i) => {
      const mark = /vvv|\. \. \./.exec(r[18])?.[0];
      if (own.has(r) || !mark) return;
      const other = (mark === 'vvv' ? found.slice(i + 1) : found.slice(0, i).reverse()).find(x => own.has(x));
      if (other) phrase.set(r, phrase.get(other));
    });
    const key = r => r[4] === 'Greek' ? +r[1] : +r[0];
    const words = found.filter(r => r[5].trim()).sort((a, b) => key(a) - key(b));
    count += words.length;
    linked += words.filter(r => phrase.has(r)).length;
    return [v, [
      words.map(r => {
        const strong = r[10].trim() ? `H${r[10].trim()}` : r[11].trim() ? `G${r[11].trim()}` : '';
        const form = [tidy(r[5].replaceAll('¦', ' ')), tidy(r[7].replace(/<[^>]+>/g, '').replaceAll('¦', ' ')), strong, grammar.add(tidy(r[9]))];
        return forms.add(r[4] === 'Aramaic' ? [...form, 1] : form);
      }),
      words.map(r => phrase.get(r) ?? -1), spans
    ]];
  })));
  save('bsb', 'Hebrew, Aramaic and Greek words from the Berean translation tables (https://berean.bible), public domain. Made by scripts/import-interlinear.mjs.', grammar, forms, text);
  console.log(`BSB: ${count} words, ${linked} linked to the English, ${forms.list.length} forms.`);
  const left = [...verses].filter(([, r]) => r.some(x => x[5].trim()));
  for (const [key] of left) problems.push(`The BSB has no ${key}`);
}

// "Function=Verb ; Stem=Qal (hence …); Form=Perfect (hence …); Person=Third" → "Verb, Qal, perfect, third person"
function grammarCodes(file) {
  const codes = new Map();
  for (const [, code, fields] of readFileSync(join(folder, file), 'utf8').matchAll(/^(\S+)\t(Function=[^\t\r\n]+)/gm)) {
    const parts = fields.replace(/\((?:hence|Hebrew|Aramaic)[^)]*\)/g, '').split(';').map(f => f.split('=').map(tidy)).filter(f => f[1]);
    codes.set(code, parts.map(([name, value], i) => {
      if (i && name !== 'Stem') value = value.toLowerCase();
      return name === 'Person' ? `${value} person` : name === 'Extra' ? `(${value})` : value;
    }).join(', '));
  }
  return codes;
}

function importLsv() {
  const ours = bible('lsv'), grammar = table(), forms = table(), verses = new Map();
  const hebrew = grammarCodes('tehmc.txt'), greek = grammarCodes('tegmc.txt'), unknown = new Map();
  const describe = (codes, code) => codes.get(code) ?? (unknown.set(code, (unknown.get(code) ?? 0) + 1), code);
  const strong = s => s.replace(/^([HG])0*(\d+)[A-Za-z]?$/, '$1$2');
  const swaps = { total: 0, left: 0 };
  for (const file of ['ot1', 'ot2', 'ot3', 'ot4', 'nt1', 'nt2']) for (const line of readFileSync(join(folder, `${file}.txt`), 'utf8').split(/\r?\n/)) {
    const ref = /^(\w{3})\.(\d+)\.(\d+)([^#\t]*)#\S+?=\S+\t/.exec(line);
    if (!ref) continue;
    const r = line.split('\t');
    if (r[2].trim() === '[ ]') continue; // written in the manuscript, but not read aloud or translated
    let [, book, chapter, verse, other] = ref, form, only = false; // only: found in the Textus Receptus alone
    if (file.startsWith('ot')) {
      if (verse === '0') verse = '1'; // psalm titles, which the LSV has at the start of verse 1
      const language = r[5][0], codes = r[5].slice(1).split('/');
      form = [
        r[1].replace(/[/\\]/g, ''), r[2].replace(/[/\\]/g, ''), strong((/\{(\w+)\}/.exec(r[4]) ?? [])[1] ?? ''),
        grammar.add(codes.filter(Boolean).map(c => describe(hebrew, language + c)).join(' + ')), language === 'A' ? 1 : 0, r[3].replace(/[/\\]/g, '')
      ];
    } else {
      const king = /\[(\d+)\.(\d+)\]/.exec(other); // the King James numbering, which the LSV follows
      if (king) [, chapter, verse] = king;
      let word = /^(.+?) \((.+)\)$/.exec(r[1].trim())?.slice(1), meaning = r[2], tag = r[3];
      if (!/\bTR\b/.test(r[5])) {
        // Use the Textus Receptus reading where it has one here. Otherwise it lacks this word.
        const variant = r[6].split('¦').map(x => /^(.+?) \([A-Za-z]=(.+?)\) (.*?) - (G\S+) in: (.*)$/.exec(tidy(x))).find(x => x && /\bTR\b/.test(x[5]));
        if (!variant) { swaps.left++; continue; }
        swaps.total++;
        word = [variant[1], variant[2]]; meaning = variant[3]; tag = variant[4];
      }
      only = tidy(r[5]) === 'TR';
      if (!word) { problems.push(`Unreadable word: ${line.slice(0, 80)}`); continue; }
      const tags = tag.split(/ ?\+ ?(?=G\d)/).map(t => t.split('='));
      form = [word[0].replace(/[¶[\]]/g, ''), word[1].replace(/[[\]]/g, ''), tags.map(t => strong(t[0])).join(' + '), grammar.add(tags.map(t => describe(greek, t[1])).join(' + ')), 0, meaning.replace(/\{[\d.]+\}|\[\d+\]|\[\[|\]\]|¶/g, '')];
    }
    const key = `${book.toUpperCase()} ${chapter}:${verse}`;
    if (!verses.has(key)) verses.set(key, []);
    form = form.map((x, i) => i === 5 ? meaningOf(x) : typeof x === 'string' ? tidy(x) : x);
    if (!form[0]) { problems.push(`Empty word: ${line.slice(0, 80)}`); continue; }
    verses.get(key).push({ form, only });
  }
  // The Textus Receptus ends many letters with a note such as "written from Rome". It isn't in the LSV.
  let notes = 0;
  for (const words of verses.values()) {
    const end = words.findLastIndex(w => w.only && /^it was written/i.test(w.form[5]));
    const start = words.slice(0, end + 1).findLastIndex(w => w.form[2] === 'G4314');
    if (start >= 0) { words.splice(start); notes++; }
  }
  const order = books.flatMap(({ id }) => ours[id].flatMap((chapter, c) => Object.keys(versesOf(chapter)).map(v => `${id} ${c + 1}:${v}`)));
  for (const [where, n] of Object.entries(breaks)) {
    const words = verses.get(where), next = verses.get(order[order.indexOf(where) + 1]);
    if (!words || !next || Math.abs(n) > (n > 0 ? next : words).length) { problems.push(`Can't move ${n} words at ${where}`); continue; }
    if (n > 0) words.push(...next.splice(0, n)); else next.unshift(...words.splice(n));
  }
  let count = 0;
  const text = Object.fromEntries(books.map(({ id }) => [id, ours[id].map((chapter, c) => Object.fromEntries(Object.entries(versesOf(chapter)).map(([v, english]) => {
    const where = `${id} ${c + 1}:${v}`, words = verses.get(where) ?? [];
    verses.delete(where);
    if (!words.length && /\p{L}/u.test(english)) problems.push(`LSV ${where} has no words: ${english}`);
    count += words.length;
    return [v, words.map(w => forms.add(w.form))];
  })))]));
  for (const key of verses.keys()) problems.push(`The LSV has no ${key}`);
  save('lsv', `Hebrew, Aramaic and Greek words, meanings and grammar from Tyndale House, Cambridge, and STEPBible.org (https://github.com/STEPBible/STEPBible-Data, commit ${commit}), CC BY 4.0. Changed: only these fields are kept, grammar codes are written out, Strong's numbers are shortened, the Textus Receptus reading is used where manuscripts differ, its marks for untranslated words and questions are simplified, closing notes on the letters are left out, and verses start where the LSV starts them. Made by scripts/import-interlinear.mjs.`, grammar, forms, text);
  console.log(`LSV: ${count} words, ${forms.list.length} forms. Textus Receptus: ${swaps.total} readings used, ${swaps.left} words it lacks and ${notes} closing notes left out.`);
  if (unknown.size) console.log(`  Grammar codes with no description: ${[...unknown].map(x => x.join(' ×')).join(', ')}`);
}

try {
  await Promise.all(Object.entries(sources).map(async ([name, url]) => {
    if (existsSync(join(folder, name))) return;
    const res = await fetch(url);
    if (!res.ok) throw Error(`Could not load ${url} (${res.status})`);
    writeFileSync(join(folder, name), Buffer.from(await res.arrayBuffer()));
  }));
  importBsb();
  importLsv();
  if (problems.length) throw Error(`${problems.length} problems\n${problems.slice(0, 40).join('\n')}`);
} finally { if (at < 0) rmSync(folder, { recursive: true, force: true }); }
