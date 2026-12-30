import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const live = process.argv.includes('--live');
const origin = live ? 'https://stepforchrist.com' : 'http://127.0.0.1:5127';
const files=readdirSync('dist',{recursive:true,withFileTypes:false});
let count=0;
async function check(path,type,status=200) {
  const res=await fetch(origin+path,{redirect:'manual',signal:AbortSignal.timeout(25000)});
  assert.equal(res.status,status,path+' returned '+res.status);
  assert.ok(res.headers.get('content-type')?.startsWith(type),path+' '+res.headers.get('content-type'));
  count++;
  return res;
}
for(const file of files.filter(f=>/(^|\/)index\.html$/.test(f))) {
  const path='/'+file.slice(0,-10);
  const md=path==='/'?'/home.md':path.slice(0,-1)+'.md';
  const res=await check(path,'text/html');
  assert.ok(res.headers.get('link')?.includes('<'+md+'>'),path+' missing HTTP Link');
  assert.match(res.headers.get('content-security-policy')||'',/frame-ancestors 'none'/);
  assert.ok((await res.text()).includes('href="https://stepforchrist.com'+path+'"'),path);
  const text=await check(md,'text/markdown');
  assert.ok((await text.text()).startsWith('# '),md);
}
for(const file of ['agents.md','llms.txt','llms-full.txt','robots.txt','version.txt','.well-known/security.txt','feed.xml','sitemap-index.xml','sitemap-0.xml','site.webmanifest','first-steps.pdf',...files.filter(f=>f.startsWith('video/')||f.startsWith('_astro/')||f.startsWith('og/'))]){
  const type=file.endsWith('.txt')?'text/plain':file.endsWith('.md')?'text/markdown':file==='feed.xml'?'application/rss+xml':file.endsWith('.pdf')?'application/pdf':'';
  const response=await check('/'+file,type);
  const body=Buffer.from(await response.arrayBuffer());
  assert.ok(body.equals(readFileSync('dist/'+file)),file+' differs from the release build');
  if(file.startsWith('_astro/')) assert.match(response.headers.get('cache-control')||'',/immutable/,file);
  if(file==='version.txt') assert.equal(body.toString().trim(),execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim());
}
for(const path of ['/_astro/missing.css','/no-such-page/','/.well-known/missing.txt','/missing-guide.md']){
  const res=await check(path,'text/html',404);
  assert.doesNotMatch(res.headers.get('cache-control')||'',/immutable/);
  await res.arrayBuffer();
}
console.log('Passed '+count+' Hosting checks on '+origin);
