// The two Bibles people can read and download here.
const files = '/bible/files/';
export const bibles = {
  bsb: {
    id: 'bsb', short: 'BSB', name: 'Berean Standard Bible', home: 'https://berean.bible',
    about: 'Modern English that reads easily, with footnotes where the manuscripts or the translation could go another way.',
    files: [
      { type: 'PDF', file: `${files}bsb.pdf`, source: 'https://bereanbible.com/bsb.pdf' },
      { type: 'EPUB', file: `${files}bsb.epub`, source: 'https://bereanbible.com/bsb.epub' },
      { type: 'Plain text', file: `${files}bsb.txt`, source: 'https://bereanbible.com/bsb.txt' }
    ]
  },
  lsv: {
    id: 'lsv', short: 'LSV', name: 'Literal Standard Version', home: 'https://www.lsvbible.com',
    about: 'A word-for-word translation that stays close to the Hebrew and Greek, even when the English sounds unusual.',
    files: [
      { type: 'PDF', file: `${files}lsv.pdf`, source: 'https://ebible.org/pdf/englsv/englsv_all.pdf' },
      { type: 'EPUB', file: `${files}lsv.epub`, source: 'https://ebible.org/epub/englsv.epub' },
      { type: 'Plain text', file: `${files}lsv.txt`, source: 'https://ebible.org/Scriptures/englsv_vpl.zip' }
    ]
  }
};
export const license = 'https://creativecommons.org/licenses/by-sa/4.0/';
