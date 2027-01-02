import { headings } from './bible.js';

const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
// { verse: { text, red: [true where Jesus speaks, per character] } }. The text is the same as versesOf gives.
export function redVerses({ blocks }) {
  const out = {};
  let verse, red = false;
  const add = ch => {
    if (!verse) return;
    if (/\s/.test(ch)) { if (!verse.text || verse.text.endsWith(' ')) return; ch = ' '; }
    verse.text += ch;
    verse.red.push(red);
  };
  for (const [kind, text] of blocks) if (!headings.includes(kind)) {
    for (const part of text.replace(/\{n\d+\}/g, '').split(/(<\/?J>|\{\d+\})/)) {
      if (part === '<J>') red = true;
      else if (part === '</J>') red = false;
      else if (/^\{\d/.test(part)) verse = out[part.slice(1, -1)] = { text: '', red: [] };
      else for (let i = 0; i < part.length; i++) add(part[i]);
    }
    add(' ');
  }
  for (const v of Object.values(out)) v.text = v.text.trimEnd();
  return out;
}

// See scripts/import-interlinear.mjs for the word data.
export function interlinearVerses(chapterText, data, book, chapter, old) {
  let aramaic = false, hebrew = false;
  const words = data.text[book][chapter - 1];
  const html = Object.entries(redVerses(chapterText)).map(([v, { text, red }]) => {
    const linked = Array.isArray(words[v][0]);
    const [forms, phrases, spans] = linked ? words[v] : [words[v], [], []];
    const plain = (from, to) => {
      let out = '';
      while (from < to) {
        let end = from + 1;
        while (end < to && red[end] === red[from]) end++;
        const piece = escape(text.slice(from, end));
        out += red[from] ? `<span class="j">${piece}</span>` : piece;
        from = end;
      }
      return out;
    };
    let english = '', at = 0;
    for (let i = 0; i < spans.length; i += 2) {
      const ids = phrases.flatMap((p, n) => p === i / 2 ? [`w${v}-${n + 1}`] : []);
      const phrase = plain(spans[i], spans[i + 1]);
      english += plain(at, spans[i]) + (ids.length ? `<a href="#${ids[0]}"${ids.length > 1 ? ` data-words="${ids.join(' ')}"` : ''}>${phrase}</a>` : phrase);
      at = spans[i + 1];
    }
    english += plain(at, text.length);
    const cards = forms.map((f, n) => {
      const [word, sound, strong, grammar, isAramaic, meaning] = data.forms[f];
      if (isAramaic) aramaic = true; else hebrew = true;
      const p = phrases[n];
      const gloss = !linked ? meaning : p < 0 ? '(not translated)' : text.slice(spans[2 * p], spans[2 * p + 1]);
      const details = [strong, isAramaic ? 'Aramaic' : '', data.grammar[grammar].replaceAll(' | ', ' + ').replaceAll(' - ', ', ')].filter(Boolean).map(escape).join('<br>');
      return `<li id="w${v}-${n + 1}"><details><summary><b lang="${!old ? 'grc' : isAramaic ? 'arc' : 'he'}">${escape(word)}</b>${sound ? `<i>${escape(sound)}</i>` : ''}<span${gloss[0] === '(' && gloss.endsWith(')') ? ' class="none"' : ''}>${escape(gloss)}</span></summary><small>${details}</small></details></li>`;
    }).join('');
    return `<div><p><sup id="v${v}">${v}</sup>${english}</p>${cards ? `<ol${old ? ' dir="rtl"' : ''}>${cards}</ol>` : ''}</div>`;
  }).join('');
  return { html, aramaic, hebrew };
}
