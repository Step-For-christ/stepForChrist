// Adds the book and chapter menus. Without JavaScript, "All books" does the same job.
const form = document.querySelector('.go');
const { book, chapter } = form.elements;
form.hidden = false;
book.addEventListener('change', () => {
  const count = Number(book.selectedOptions[0].dataset.chapters);
  chapter.replaceChildren(...Array.from({ length: count }, (_, i) => new Option(i + 1)));
});
form.addEventListener('submit', event => {
  event.preventDefault();
  location.assign(`/bible/${form.dataset.version}/${book.value}/${chapter.value}/${form.dataset.view}`);
});
// Keep the reader's verse when they switch translation.
for (const link of document.querySelectorAll('a[data-version]')) {
  link.addEventListener('click', () => { if (/^#v\d+$/.test(location.hash)) link.hash = location.hash; });
}
