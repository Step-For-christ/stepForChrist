// Step For Christ is a public static Firebase site. Keep the upstream independent
// of the custom domain, including its certificate and the Cloudflare proxy.
const site = 'https://stepforchrist.com';
const origin = 'https://stepforchrist.web.app';
const signals = 'search=yes, ai-input=yes, ai-train=yes';

export function prefersMarkdown(accept) {
  const weights = new Map();
  for (const range of (accept || '').toLowerCase().split(',')) {
    const [type, ...params] = range.split(';').map(s => s.trim());
    const quality = params.filter(part => /^q\s*=/.test(part));
    if (quality.length > 1) continue;
    const value = quality.length ? quality[0].split('=').slice(1).join('=').trim() : '1';
    if (!/^(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?|\.\d{1,3})$/.test(value)) continue;
    weights.set(type, Math.max(weights.get(type) ?? 0, Number(value)));
  }
  const markdown = weights.get('text/markdown') ?? 0;
  const html = weights.get('text/html') ?? weights.get('text/*') ?? weights.get('*/*') ?? 0;
  return markdown > 0 && markdown >= Math.max(html, weights.get('application/xhtml+xml') ?? 0);
}

function addToken(headers, name, token) {
  const old = headers.get(name)?.split(',').map(s => s.trim().toLowerCase()) ?? [];
  if (!old.includes('*') && !old.includes(token.toLowerCase())) headers.append(name, token);
}

function markdownPath(path) {
  if (path === '/') return '/home.md';
  // Mirrors scripts/discovery.mjs. Do not invent pages for standalone resources.
  if (/^\/(?:about|become-a-christian|first-steps|privacy|questions|bible(?:\/downloads)?|(?:questions|watch)\/[a-z0-9-]+)\/$/.test(path)) {
    return path.slice(0, -1) + '.md';
  }
}

export async function serve(request, upstream = fetch) {
  const url = new URL(request.url);
  const path = url.pathname;
  const preview = url.origin !== site;
  if (url.protocol === 'http:') return Response.redirect(site + path + url.search, 301);
  if (preview && !url.hostname.endsWith('.workers.dev')) return new Response(null, {status: 404});
  if (!['GET', 'HEAD'].includes(request.method)) {
    return new Response(null, {status: 405, headers: {Allow: 'GET, HEAD'}});
  }
  const md = markdownPath(path);
  // Bible downloads are large and rarely change. Serve repeats from Cloudflare so
  // they don't use up Firebase's daily transfer allowance.
  const download = path.startsWith('/bible/files/');
  const headers = new Headers();
  for (const name of ['range', 'if-range', 'if-none-match', 'if-modified-since', 'accept-encoding']) {
    if (request.headers.has(name)) headers.set(name, request.headers.get(name));
  }
  // Cloudflare advertises Brotli to the origin even on byte requests. Seek
  // offsets must describe the uncompressed file for both full and partial reads.
  const seekable = /\.(?:mp4|pdf|epub)$/.test(path) || headers.has('range');
  if (seekable) headers.set('Accept-Encoding', 'identity');
  // Only address public files on the fixed project hostname. No cross-host
  // forwarding of credentials, referrers, user parameters or request bodies.
  const get = file => {
    const target = new URL(origin);
    target.pathname = file;
    return upstream(target.href, {
      method: request.method, headers, redirect: 'manual', cf: download ? {cacheEverything: true, cacheTtlByStatus: {'200-299': 86400}} : {cacheTtl: -1}
    });
  };
  let result;
  if (md && prefersMarkdown(request.headers.get('accept'))) {
    const response = await get(md);
    if ([200, 206, 304].includes(response.status) &&
        (response.status === 304 || /^text\/markdown\b/i.test(response.headers.get('content-type') || ''))) {
      result = response;
    } else {
      await response.body?.cancel();
    }
  }
  const negotiated = Boolean(result);
  result ??= await get(path);
  const out = new Headers(result.headers);
  out.delete('set-cookie');
  if (out.has('Location')) {
    const target = new URL(out.get('Location'), origin);
    if (![site, origin].includes(target.origin)) return new Response(null, {status: 502});
    out.set('Location', site + target.pathname + (target.search || url.search) + target.hash);
  }
  if (md) {
    addToken(out, 'Vary', 'Accept');
    out.set('Content-Signal', signals);
  }
  if (negotiated) {
    out.delete('X-Robots-Tag');
    out.set('Content-Type', 'text/markdown; charset=utf-8');
    out.set('Link', '<' + site + path + '>; rel="canonical"');
    out.set('Cache-Control', 'private, no-store');
  } else if (seekable || out.get('Content-Type')?.startsWith('text/html')) {
    // Prevent edge rewriting of email links and the opt-in-only HTML.
    addToken(out, 'Cache-Control', 'no-transform');
  }
  if (preview) out.set('X-Robots-Tag', 'noindex');
  return new Response(request.method === 'HEAD' ? null : result.body, {
    status: result.status, statusText: result.statusText, headers: out
  });
}

export default {
  async fetch(request, env, ctx) {
    ctx.passThroughOnException();
    return serve(request);
  }
};
