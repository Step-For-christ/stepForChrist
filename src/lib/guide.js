import { site } from '../data/site.js';

const publisher = {
  '@type': 'Organization', '@id': `${site.url}/#org`, name: site.name,
  url: `${site.url}/about/`, logo: `${site.url}/icon-512.png`
};

export function guide({ title, headline, description, slug, datePublished, dateModified }) {
  const url = `${site.url}/${slug}/`;
  const schema = {
    '@context': 'https://schema.org', '@type': 'Article',
    name: title, headline, description, url, mainEntityOfPage: url,
    image: `${site.url}/og/${slug}.jpg`, inLanguage: 'en',
    author: publisher, publisher, datePublished, dateModified
  };
  return { title, description, image: slug, type: 'article', schema };
}
