const plural = { Psalm: 'psalms', 'Song of Solomon': 'songs' };
// "1 John 4:8-10" becomes a link to the whole chapter, so people can read around the verse.
export function chapterUrl(reference) {
  const [, book, chapter] = /^(.+?) (\d+)/.exec(reference);
  return `https://biblehub.com/bsb/${plural[book] ?? book.toLowerCase().replaceAll(' ', '_')}/${chapter}.htm`;
}
export const pretty = reference => reference.replace('-', '–');
// Marks the words of Jesus in the strings kept in src/data.
export const redLetters = html => html.replaceAll('<J>', '<span class="j">').replaceAll('</J>', '</span>');
