// Takes the seven First Steps readings from the Literal Standard Version in
// src/data/bible, sets them in paragraphs and marks the words of Jesus. Only
// needed if a day gets a different reading or the Bible text is imported again.
//
//   node scripts/passages.mjs         writes src/data/passages.json
//
// The LSV file doesn't say which words are His, so `jesus` lists the quotations
// in each reading that are, counting “…” from the top. `starts` lists the verses
// that begin a paragraph, and `aside` is the narrator speaking inside a quotation.
import { readFileSync, writeFileSync } from 'node:fs';
import { bookNamed } from '../src/data/books.js';
import { versesOf } from '../src/lib/bible.js';
const lsv = JSON.parse(readFileSync(new URL('../src/data/bible/lsv.json', import.meta.url), 'utf8'));
const readings = [
  { r: 'Matthew 14:22–33', starts: [22, 25, 27, 28, 29, 31, 32], jesus: [2, 4, 6] },
  { r: 'John 4:4–30, 39–42', starts: [4, 7, 9, 10, 11, 13, 15, 16, 17, 19, 21, 25, 26, 27, 28, 39, 41], jesus: [1, 3, 5, 7, 9, 11, 13] },
  { r: 'Luke 19:1–10', starts: [1, 5, 6, 8, 9], jesus: [1, 4] },
  { r: 'Mark 2:1–12', starts: [1, 3, 5, 6, 8, 12], jesus: [1, 3], aside: '(He says to the paralytic)' },
  { r: 'John 11:17–44', starts: [17, 21, 23, 24, 25, 28, 30, 33, 35, 36, 38, 40, 41, 43], jesus: [2, 4, 9, 13, 15, 16, 17, 18] },
  { r: 'Luke 23:32–43', starts: [32, 34, 35, 36, 38, 39, 40, 43], jesus: [2, 9] },
  { r: 'John 20:19–31', starts: [19, 21, 24, 26, 27, 28, 29, 30], jesus: [1, 2, 3, 6, 7, 9] }
];
const out = {};
for (const { r, starts, jesus, aside } of readings) {
  const [, name, chapter, list] = /^(.+) (\d+):(.+)$/.exec(r);
  const verses = versesOf(lsv[bookNamed(name).id][chapter - 1]);
  const paragraphs = [];
  let span = 0, on = false;
  for (const part of list.split(', ')) {
    const [from, to] = part.split('–').map(Number);
    for (let n = from; n <= to; n++) {
      let html = on ? '<J>' : '';
      for (const ch of verses[n]) {
        if (ch === '“' && (on = jesus.includes(++span))) html += '<J>';
        html += ch;
        if (ch === '”') { if (on) html += '</J>'; on = false; }
      }
      if (on) html += '</J>';
      if (aside) html = html.replace(aside, `</J>${aside}<J>`);
      if (starts.includes(n)) paragraphs.push([]);
      paragraphs.at(-1).push([n, html]);
    }
  }
  if (Math.max(...jesus) > span) throw Error(`${r} only has ${span} quotations`);
  out[r] = paragraphs;
  console.log(`${r}: ${span} quotations, ${jesus.length} from Jesus`);
}
writeFileSync(new URL('../src/data/passages.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
