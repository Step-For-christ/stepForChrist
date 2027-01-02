import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {prefersMarkdown, serve} from '../edge/worker.mjs';
import {isScripturePage} from '../src/lib/bible.js';

const site = 'https://stepforchrist.com';
const paths = Array.from(readFileSync('dist/sitemap-0.xml','utf8').matchAll(/<loc>([^<]+)<\/loc>/g), m => new URL(m[1]).pathname).filter(p => !isScripturePage(p));
const read = path => readFileSync('dist' + path);
const request = (path, accept, method='GET') => new Request(site + path, {method, headers:{accept}});
test('Explicit preference, HTML by default and invalid quality values', () => {
  for (const accept of [undefined,'','*/*','text/*','text/html','text/markdown;q=0','text/markdown;q=2',
    'text/markdown;q=bad','text/markdown;q=0;q=1','text/markdown;q=.5, */*','text/html, text/markdown;q=.9',
    'text/markdown;q=0.8, application/xhtml+xml','text/markdownx','text/*;q=1, text/markdown;q=.2']) {
    assert.equal(prefersMarkdown(accept),false,accept);
  }
  for (const accept of ['text/markdown','text/markdown, text/html','TEXT/Markdown; charset=utf-8; Q=1',
    'text/*;q=.1, text/markdown;q=.2','text/html;q=0, */*, text/markdown;q=.1']) {
    assert.equal(prefersMarkdown(accept),true,accept);
  }
});

async function local(url, init) {
  const u = new URL(url);
  assert.equal(u.origin,'https://stepforchrist.web.app');
  assert.equal(u.search,'');
  assert.equal(init.redirect,'manual');
  for (const name of ['cookie','authorization','referer']) assert(!init.headers.has(name));
  const file = u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname;
  const md = file.endsWith('.md');
  const headers = {'Content-Type':md ? 'text/markdown' : 'text/html',Vary:'Accept-Encoding','Cache-Control':'no-cache',
    Link:'</feed.xml>; rel="alternate"','Content-Security-Policy':"frame-ancestors 'none'"};
  if (md) headers['X-Robots-Tag']='noindex';
  const body = read(file);
  return new Response(init.method === 'HEAD'? null : body,{headers});
}
test('Every sitemap entry negotiates the exact build for both methods in both orders',async()=>{
  assert(paths.length >= 14);
  for (const path of paths) {
    const md = path === '/' ? '/home.md' : path.slice(0,-1)+'.md';
    for (const method of ['GET','HEAD']) for (const markdown of [false,true,true,false]) {
      const req = request(path+'?ref=test', markdown?'text/markdown':'text/html',method);
      req.headers.set('cookie','example=test');
      req.headers.set('authorization','Bearer example');
      req.headers.set('referer',site+'/');
      const res = await serve(req,local);
      assert.equal(res.status,200);
      assert.match(res.headers.get('vary'),/Accept-Encoding, Accept/i);
      assert(!res.headers.has('x-robots-tag'));
      assert.match(res.headers.get('content-signal'),/search=yes, ai-input=yes, ai-train=yes/);
      assert(res.headers.get('content-type').startsWith(markdown?'text/markdown':'text/html'));
      assert.match(res.headers.get('cache-control'),markdown?/private, no-store/:/no-transform/);
      assert.match(res.headers.get('link'),markdown?/canonical/:/feed.xml/);
      assert.match(res.headers.get('content-security-policy'),/frame-ancestors/);
      assert(Buffer.from(await res.arrayBuffer()).equals(method==='HEAD'?Buffer.alloc(0):read(markdown?md:path+'index.html')));
    }
    assert.equal((await serve(request(md,'text/markdown'),local)).headers.get('x-robots-tag'),'noindex');
  }
});

test('Static URLs, 404s, canonical redirects and byte ranges remain separate',async()=>{
  const other = async (url,init) => {
    const u = new URL(url);
    assert.equal(u.origin,'https://stepforchrist.web.app');
    if (u.pathname==='/first-steps') return Response.redirect(u.href+'/',301);
    if (u.pathname.endsWith('.mp4')) {
      assert.equal(init.headers.get('range'),'bytes=0-1');
      assert.equal(init.headers.get('accept-encoding'),'identity');
      return new Response('ok',{status:206,headers:{'content-type':'video/mp4'}});
    }
    return new Response('missing',{status:404});
  };
  for (const p of ['/agents/','/questions/unpublished/','//example.org/','/no-such-page/']) {
    const res=await serve(request(p,'text/markdown'),other);
    assert.equal(res.status,404);
  }
  const r=await serve(request('/first-steps?q=ok','text/markdown'),other);
  assert.equal(r.headers.get('location'),site+'/first-steps/?q=ok');
  const video=request('/video/under-oath.mp4','text/markdown');
  video.headers.set('range','bytes=0-1');
  assert.equal((await serve(video,other)).status,206);
  assert.equal((await serve(request('/','text/markdown','POST'),other)).status,405);
  assert.equal((await serve(new Request('http://stepforchrist.com/'),other)).headers.get('location'),site+'/');
});

test('Only Bible downloads are cached at the edge', async () => {
  const seen = {};
  const spy = async (url, init) => { seen[new URL(url).pathname] = init.cf; return new Response('ok'); };
  for (const path of ['/bible/files/bsb.pdf','/bible/bsb/john/3/','/first-steps.pdf']) await serve(request(path,'*/*'),spy);
  assert.equal(seen['/bible/files/bsb.pdf'].cacheEverything,true);
  assert.deepEqual(seen['/bible/bsb/john/3/'],{cacheTtl:-1});
  assert.deepEqual(seen['/first-steps.pdf'],{cacheTtl:-1});
});
