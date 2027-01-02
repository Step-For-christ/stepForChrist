// Marks an English phrase and its Hebrew or Greek words together. The links also work without this.
const verses = document.querySelector('.verses');
const cardsOf = link => (link.dataset.words ?? link.hash.slice(1)).split(' ').map(id => document.getElementById(id));
function mark(link) {
  for (const el of verses.querySelectorAll('.on')) el.classList.remove('on');
  if (!link) return [];
  const cards = cardsOf(link);
  for (const el of [link, ...cards]) el.classList.add('on');
  return cards;
}
verses.addEventListener('click', event => {
  const link = event.target.closest('p a');
  if (link) {
    event.preventDefault();
    const [card] = mark(link);
    card.scrollIntoView({ block: 'nearest' });
    card.querySelector('summary').focus({ preventScroll: true });
    return;
  }
  const card = event.target.closest('summary')?.closest('li');
  if (card) mark([...card.closest('div').querySelectorAll('p a')].find(a => cardsOf(a).includes(card)));
});
