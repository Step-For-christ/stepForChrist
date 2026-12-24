// Fetches the seven First Steps readings from the Berean Standard Bible and marks
// the words of Jesus. Only needed if a day gets a different reading.
//
//   node scripts/passages.mjs         writes src/data/passages.json
//
// The source marks Jesus' words, but misses some, so `jesus` lists which
// quotations in each reading are His, counting “…” from the top.
import { writeFileSync } from 'node:fs';
const readings = [
  { r: 'Matthew 14:22–33', at: 'MAT/14', jesus: [2, 5, 7, 8] },
  { r: 'John 4:4–30, 39–42', at: 'JHN/4', jesus: [1, 4, 7, 9, 11, 14, 15, 18] },
  { r: 'Luke 19:1–10', at: 'LUK/19', jesus: [1, 4] },
  { r: 'Mark 2:1–12', at: 'MRK/2', jesus: [1, 3, 4, 5] },
  { r: 'John 11:17–44', at: 'JHN/11', jesus: [2, 4, 9, 13, 16, 17, 18, 19] },
  { r: 'Luke 23:32–43', at: 'LUK/23', jesus: [1, 9] },
  { r: 'John 20:19–31', at: 'JHN/20', jesus: [1, 2, 3, 6, 7, 9] }
];
const tidy = s => s.replace(/\s+/g, ' ').replace(/“ /g, '“').replace(/ ([.,;:!?”)])/g, '$1').trim();
const out = {};
for (const { r, at, jesus } of readings) {
  const res = await fetch(`https://bible.helloao.org/api/BSB/${at}.json`);
  if (!res.ok) throw Error(`Could not load ${r} (${res.status})`);
  const { content } = (await res.json()).chapter;
  const find = n => content.findIndex(x => x.type === 'verse' && x.number === n);
  const parts = r.slice(r.indexOf(':') + 1).split(', ').map(p => p.split('–').map(Number));
  const blocks = [{ p: [] }], flagged = [];
  for (const item of parts.flatMap(([from, to], i) => [...(i ? [{ type: 'line_break' }] : []), ...content.slice(find(from), find(to) + 1)])) {
    if (item.type === 'line_break') blocks.push({ p: [] });
    if (item.type !== 'verse') continue;
    const chunks = [''];
    for (const x of item.content) {
      if (x.lineBreak) { chunks.push(''); continue; }
      if (x.wordsOfJesus) flagged.push(x.text);
      chunks[chunks.length - 1] += ` ${typeof x === 'string' ? x : x.text ?? ''}`;
    }
    chunks.map(tidy).filter(Boolean).forEach((text, i) => {
      if (i) blocks.push({ p: [] });
      blocks.at(-1).p.push([i ? 0 : item.number, text]);
    });
  }
  let span = 0, on = false; const red = [];
  for (const block of blocks) for (const piece of block.p) {
    let html = on ? '<J>' : '';
    for (const ch of piece[1]) {
      if (ch === '“') { on = jesus.includes(++span); if (on) html += '<J>'; }
      html += ch; if (on) red.push(ch);
      if (ch === '”') { if (on) html += '</J>'; on = false; }
    }
    piece[1] = html + (on ? '</J>' : ''); if (on) red.push(' ');
  }
  const bare = s => s.replace(/\s+/g, ''), all = bare(red.join(''));
  for (const f of flagged) if (!all.includes(bare(f))) throw Error(`${r}: the source gives these words to Jesus and this list does not: ${f}`);
  if (Math.max(...jesus) > span) throw Error(`${r} only has ${span} quotations`);
  out[r] = blocks.map(b => b.p).filter(p => p.length);
  console.log(`${r}: ${span} quotations, ${jesus.length} from Jesus`);
}
writeFileSync(new URL('../src/data/passages.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
