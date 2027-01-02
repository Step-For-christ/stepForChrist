import { bibles } from '../data/bibles.js';
import { bookNamed, books } from '../data/books.js';

export const chapterPath = (version, book, chapter) => `/bible/${version}/${book.slug}/${chapter}/`;
export const interlinearPath = (...chapter) => `${chapterPath(...chapter)}interlinear/`;
// Every chapter of both Bibles, for getStaticPaths.
export function chapterPages() {
  const order = books.flatMap(book => Array.from({ length: book.chapters }, (_, i) => ({ book, chapter: i + 1 })));
  return Object.keys(bibles).flatMap(version => order.map(({ book, chapter }, i) => ({
    params: { version, book: book.slug, chapter: String(chapter) }, props: { book, previous: order[i - 1], next: order[i + 1] }
  })));
}
// "1 John 4:8-10" becomes a link to that verse in its chapter, so people can read around it.
export function chapterUrl(reference, version = 'lsv') {
  const [, name, chapter, verse] = /^(.+?) (\d+)(?::(\d+))?/.exec(reference);
  const book = bookNamed(name);
  if (!book) throw Error(`Unknown book in "${reference}"`);
  return chapterPath(version, book, chapter) + (verse ? `#v${verse}` : '');
}
// Book lists and chapters: /bible/bsb/, /bible/lsv/john/3/ and so on.
export const isScripturePage = path => /^\/bible\/(?:bsb|lsv)\//.test(path);
export const pretty = reference => reference.replace('-', '–');
// Marks the words of Jesus in the strings kept in src/data.
export const redLetters = html => html.replaceAll('<J>', '<span class="j">').replaceAll('</J>', '</span>');

// One chapter from src/data/bible as { verse number: plain text }, without headings, notes or red letters.
export const headings = ['s1', 's2', 'ms', 'r', 'qa'];
export const versesOf = ({ blocks }) => Object.fromEntries(
  blocks.filter(([kind]) => !headings.includes(kind)).map(([, text]) => text).join(' ').replace(/<\/?J>|\{n\d+\}/g, '').split(/(?=\{\d+\})/)
    .map(part => /^\{(\d+)\}([^]*)$/.exec(part)).filter(Boolean).map(([, n, text]) => [n, text.replace(/\s+/g, ' ').trim()])
);

const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
// Turns one block from src/data/bible into HTML. See scripts/import-bibles.mjs for the format.
export const blockHtml = text => text.split(/(<\/?J>|\{n?\d+\})/).map(part => {
  if (part === '<J>') return '<span class="j">';
  if (part === '</J>') return '</span>';
  const note = /^\{n(\d+)\}$/.exec(part)?.[1], verse = /^\{(\d+)\}$/.exec(part)?.[1];
  if (note) return `<a class="note" id="r${note}" href="#n${note}" aria-label="Footnote ${note}">${note}</a>`;
  if (verse) return `<sup id="v${verse}">${verse}</sup>`;
  return escape(part);
}).join('');
