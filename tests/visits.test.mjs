import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync('src/scripts/visits.js', 'utf8');
function browser({url='https://stepforchrist.com/', referrer='', saved=null, deny=false, gpc=false, dnt='0', blocked=false, frame=false}={}) {
  const location = new URL(url);
  const listeners = {}, requests = [];
  function element(choice) {
    return {
      hidden:true, dataset:{ choice }, addEventListener(name, action) { this[name] = action; },
      setAttribute(name,value) {this[name]=value;}, focus() {}
    };
  }
  const panel=element(), control=element(), yes=element('on'), no=element('off');
  panel.querySelectorAll=()=>[yes,no];
  panel.querySelector=()=>no;
  const document = {
    referrer, createElement:()=>element(), head:{append:e=>requests.push(e)},
    querySelector:sel=>sel==='#visit-choice'?panel:{href:'https://stepforchrist.com'+location.pathname},
    querySelectorAll:()=>[control]
  };
  let reloaded=0;
  location.reload=()=>reloaded++;
  const window={addEventListener:(k,fn)=>listeners[k]=fn};
  if(!frame) window.top=window;
  const localStorage = {
    getItem:()=>{if(blocked) throw Error();return saved;},
    setItem:(k,v)=>{if(deny) throw Error();saved=v;}, removeItem:()=>saved=null
  };
  vm.runInNewContext(source,{window,document,location,localStorage,URL,navigator:{globalPrivacyControl:gpc,doNotTrack:dnt}});
  return {panel,control,yes,no,requests,listeners,reloaded:()=>reloaded,localStorage};
}
test('nothing preloaded, equal decline, change, opt in once, revoke',()=>{
  const b=browser();
  assert.equal(b.requests.length,0);
  assert.equal(b.panel.hidden,false);
  b.no.click(); assert.equal(b.requests.length,0);
  b.control.click(); assert.equal(b.panel.hidden,false);
  b.yes.click(); b.listeners.pageshow({persisted:true});
  assert.equal(b.requests.length,1);
  const tag=b.requests[0];
  assert.equal(tag.src,'https://static.cloudflareinsights.com/beacon.min.js');
  assert.match(JSON.parse(tag['data-cf-beacon']).token,/^[a-f0-9]{32}$/);
  assert.equal(tag.referrerPolicy,'no-referrer');
  b.control.click(); assert.equal(b.reloaded(),1);
  assert.equal(b.localStorage.getItem(),'off');
});
test('stored choice and cross-tab opt out',()=>{
  const b=browser({saved:'on',url:'https://stepforchrist.com/first-steps/',referrer:'https://stepforchrist.com/'});
  assert.equal(b.requests.length,1);
  b.localStorage.setItem('sfc-visits-v1','off');
  b.listeners.storage({key:'sfc-visits-v1'});assert.equal(b.reloaded(),1);
});
test('privacy signals, previews, private URLs and blocked storage never count',()=>{
  for (const opt of [{saved:'off'},{blocked:true},{gpc:true},{dnt:'1'},{frame:true},{referrer:'https://example.org/private'},
    ...['http://stepforchrist.com/','https://stepforchrist.web.app/','https://stepforchrist.com/?q=x','https://stepforchrist.com/#day-1','https://stepforchrist.com/privacy/'].map(url=>({url}))]){
    assert.equal(browser({saved:'on',...opt}).requests.length,0,JSON.stringify(opt));
  }
  const b=browser({deny:true});
  b.yes.click(); assert.equal(b.requests.length,0);
});
