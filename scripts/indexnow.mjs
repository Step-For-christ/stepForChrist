// Explicitly request indexing for chosen public routes after a verified deployment.
import { readdirSync, readFileSync } from 'node:fs';
import { site } from '../src/data/site.js';
import assert from 'node:assert/strict';
const paths = process.argv.slice(2);
assert(paths.length, 'Provide canonical paths, e.g. npm run indexnow -- / /questions/');
const permitted = new Set([...readFileSync('dist/sitemap-0.xml','utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]));
const urlList = [...new Set(paths.map(path => {
  const url = site.url + path;
  assert(path.startsWith('/') && permitted.has(url) && new URL(url).origin===site.url, 'Not in the site sitemap');
  return url;
}))];
const files = readdirSync('public').filter(name => /^[a-f0-9]{32}\.txt$/.test(name));
assert.equal(files.length,1);
const key = files[0].slice(0,-4);
const keyLocation = site.url + '/' + files[0];
const get=async url=>{
  const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000)});
  assert.equal(res.status,200,url);
  return (await res.text()).trim();
};
assert.equal(await get(keyLocation),key);
assert.equal(await get(site.url+'/version.txt'),readFileSync('dist/version.txt','utf8').trim());
const result=await fetch('https://api.indexnow.org/indexnow',{
  method:'POST',headers:{'Content-Type':'application/json; charset=utf-8'},
  body:JSON.stringify({host:new URL(site.url).host,key,keyLocation,urlList}),signal:AbortSignal.timeout(20000)
});
console.log('IndexNow',result.status,'for',urlList.length,'URLs');
assert([200,202].includes(result.status),'IndexNow did not accept the submission');
