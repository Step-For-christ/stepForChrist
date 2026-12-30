// The site identifier below is the public, manual Web Analytics beacon ID.
const token = 'f069bce0a6204beeb7404b3b22b86f78';
const preference = 'sfc-visits-v1';
const panel = document.querySelector('#visit-choice');
const controls = [...document.querySelectorAll('[data-settings]')];
const privacy = location.pathname === '/privacy/';
const allowedPage = () => location.origin === 'https://stepforchrist.com' &&
  window.top === window && !location.search && !location.hash && !privacy &&
  document.querySelector('link[rel="canonical"]')?.href === location.href;
const signal = () => navigator.globalPrivacyControl === true || navigator.doNotTrack === '1';
const read = () => {
  try { return localStorage.getItem(preference); }
  catch { return 'blocked'; }
};
function simpleReferrer() {
  if (!document.referrer) return true;
  try {
    const url = new URL(document.referrer);
    return !url.search && !url.hash && url.pathname === '/';
  } catch { return false; }
}

let loaded = false;
function sync() {
  const saved = read();
  const enabled = !signal() && saved === 'on';
  for (const control of controls) {
    control.hidden = false;
    control.disabled = signal() || saved === 'blocked';
    control.textContent = signal() ? 'Analytics off by browser request' :
      saved === 'blocked' ? 'Analytics off · storage unavailable' :
      enabled ? 'Analytics on · turn off' : 'Analytics off · change';
  }
  if (panel) panel.hidden = signal() || saved !== null || !(allowedPage() || privacy);
  if (loaded && !enabled) {
    location.reload();
    return;
  }
  if (loaded || !enabled || !allowedPage() || !simpleReferrer()) return;
  const script = document.createElement('script');
  script.src = 'https://static.cloudflareinsights.com/beacon.min.js';
  script.referrerPolicy = 'no-referrer';
  script.setAttribute('data-cf-beacon', JSON.stringify({ token, spa: false }));
  loaded = true;
  document.head.append(script);
}
function save(choice) {
  try { localStorage.setItem(preference, choice); }
  catch {
    // Fail closed even when a quota or storage permission changed mid-visit.
    try { localStorage.removeItem(preference); } catch {}
    if (loaded) location.reload();
    if (panel) panel.hidden = true;
    for (const c of controls) c.textContent = 'Storage unavailable · clear site data to reset';
    return;
  }
  sync();
}
if (panel) {
  for (const button of panel.querySelectorAll('button[data-choice]')) {
    button.addEventListener('click', () => save(button.dataset.choice));
  }
  for (const c of controls) c.addEventListener('click', () => {
    if (read() === 'on') return save('off');
    panel.hidden = false;
    panel.querySelector('button').focus();
  });
  window.addEventListener('storage', e => { if (!e.key || e.key === preference) sync(); });
  window.addEventListener('pageshow', e => { if (e.persisted) sync(); });
  sync();
}
