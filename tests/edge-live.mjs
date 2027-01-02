import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {isScripturePage} from '../src/lib/bible.js';

const origin = process.env.SFC_PREVIEW || 'https://stepforchrist.com';
const preview = origin !== 'https://stepforchrist.com';
if (preview) assert.match(origin, /^https:\/\/stepforchrist-markdown\.[a-z0-9-]+\.workers\.dev$/);
const read = path => readFileSync('dist'+path);
const paths = [...read('/sitemap-0.xml').toString().matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>new URL(m[1]).pathname).filter(p => !isScripturePage(p));
let checks=0;
async function get(path,accept,method='GET',headers={}) {
  for (let attempt=1; attempt<=3; attempt++) {
    try {
      const response=await fetch(origin+path,{method,redirect:'manual',headers:{accept,...headers},signal:AbortSignal.timeout(60000)});
      const body = Buffer.from(await response.arrayBuffer());
      checks++;
      return {headers:response.headers,status:response.status,body};
    } catch (err) {
      if (attempt===3 || !['TimeoutError','TypeError'].includes(err.name)) {
        throw new Error(method+' '+path+' '+accept+' failed',{cause:err});
      }
      console.warn('Retry after transport error',method,path,err.name);
    }
  }
}
async function check(path,accept,markdown,method='GET',query='') {
  const {headers,status,body} = await get(path+query,accept,method);
  assert.equal(status,200,path);
  const type = markdown?'text/markdown':'text/html';
  assert(headers.get('content-type')?.startsWith(type),path+' expected '+type);
  assert(headers.get('vary')?.split(',').some(t=>t.trim().toLowerCase()==='accept'),path+' missing Vary: Accept');
  assert.equal(headers.get('content-signal'),'search=yes, ai-input=yes, ai-train=yes');
  assert.equal(headers.get('x-robots-tag')?.includes('noindex')??false,preview,path);
  assert.match(headers.get('content-security-policy')||'',/frame-ancestors 'none'/);
  assert.match(headers.get('link')||'',markdown?/rel="canonical"/:/type="text\/markdown"/);
  if (markdown) assert.match(headers.get('cache-control')||'',/private, no-store/);
  const md = path==='/'?'/home.md':path.slice(0,-1)+'.md';
  const file = markdown?md:path+'index.html';
  assert(method==='HEAD'? !body.length : body.equals(read(file)),path+' wrong bytes for '+file);
}
const queue=paths.values();
async function run() {
  for (const path of queue) {
    await check(path,'text/html',false);
    await check(path,'text/markdown',true);
  }
}
await Promise.all(Array.from({length:5},run));
await Promise.all([[false,true,false],[true,false,true]].map(async order=>{
  const query='?variant-check='+randomUUID();
  for (const md of order) await check('/',md?'text/markdown':'text/html',md,'GET',query);
}));
for (const [accept,md] of [['*/*',false],['text/markdown;q=0',false],['text/html, text/markdown;q=.5',false],['text/markdown, text/html',true],['text/markdown',true]]) {
  await check('/',accept,md,'HEAD');
}
for (const file of ['/version.txt','/robots.txt','/home.md','/.well-known/security.txt','/sitemap-index.xml']) {
  const {body,headers,status}=await get(file,'text/markdown');
  assert.equal(status,200);
  assert(body.equals(read(file)),file);
  if(file==='/home.md') assert.match(headers.get('x-robots-tag')||'',/noindex/);
}
const missing=await get('/questions/no-such-article/','text/markdown');
assert.equal(missing.status,404);
const redirect=await get('/first-steps?keep=1','text/html');
assert([301,308].includes(redirect.status));
assert.equal(redirect.headers.get('location'),'https://stepforchrist.com/first-steps/?keep=1');
await Promise.all(['/video/older-than-jesus.mp4','/video/under-oath.mp4','/first-steps.pdf'].map(async path=>{
  const data=read(path);
  for (const offset of [0,Math.floor(data.length/2)]) {
    const span=offset+'-'+(offset+63);
    const res=await get(path,'*/*','GET',{range:'bytes='+span});
    assert.equal(res.status,206,path);
    assert.equal(res.headers.get('content-range'),'bytes '+span+'/'+data.length,path);
    assert(res.body.equals(data.subarray(offset,offset+64)),path);
  }
}));
console.log('Passed',checks,'edge checks for',paths.length,'pages on',preview?'preview':'production');
