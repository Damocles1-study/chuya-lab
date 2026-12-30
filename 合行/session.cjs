// No browser. Exercise the actual page handlers with a minimal local DOM and a virtual frame clock.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
class Part {
  constructor(attrs=''){
    this.attrs=Object.fromEntries(Array.from(attrs.matchAll(/([\w-]+)="([^"]*)"/g),m=>[m[1],m[2]]));
    this.width=+this.attrs.width||16;this.children=[];this.dataset={};this.textContent='';this.handlers={};this.hidden=attrs.includes(' hidden');this.classList={toggle:()=>{}};
    this.value=this.attrs.value||'';this.checked=false;
    if(this.attrs['data-order'])this.dataset.order=this.attrs['data-order'];
    if(this.attrs['data-stage'])this.dataset.stage=this.attrs['data-stage'];
  }
  setAttribute(n,v){this.attrs[n]=String(v)}
  getAttribute(n){return this.attrs[n]??null}
  toggleAttribute(n,v){if(v)this.attrs[n]='';else delete this.attrs[n]}
  append(...parts){this.children.push(...parts)}
  appendChild(node){this.append(node)}
  replaceChildren(...parts){this.children=parts}
  addEventListener(k,fn){(this.handlers[k]??=[]).push(fn)}
  fire(k,props={}){
    const event={type:k,target:this,preventDefault(){},...props};
    for(const fn of this.handlers[k]||[])fn(event);
    this['on'+k]?.(event);
  }
  dispatchEvent(e){this.fire(e.type,e)}
  focus(){document.activeElement=this}
  click(){if(!this.disabled)this.fire('click')}
  getScreenCTM(){return {inverse(){}}}
  createSVGPoint(){return {matrixTransform(){return this}}}
  setPointerCapture(){}
  getContext(){return {fillRect(){},strokeRect(){}}}
  getBoundingClientRect(){return {left:0,top:0,width:256,height:256}}
}
const elems=Array.from(html.matchAll(/<[a-zA-Z0-9]+\s[^>]*>/g),m=>new Part(m[0]));
const byId=Object.fromEntries(elems.filter(n=>n.attrs.id).map(n=>[n.attrs.id,n]));
const $=id=>byId[id],val=(id,x,type='input')=>{$(id).value=String(x);$(id).fire(type)};
$('speed').value='1';$('group').value='normal';$('compare').value='once';$('sensor').value='normal';$('reserve').value='3';
global.document=Object.assign(new Part(),{getElementById:$,createElement:()=>new Part(),createElementNS:()=>new Part()});
global.window=new Part();
global.Option=class extends Part{constructor(name,value){super();this.value=value;this.textContent=name}};
global.matchMedia=()=>({matches:false});
let now=0,n=0;
const queue=new Map();
global.requestAnimationFrame=fn=>{queue.set(++n,fn);return n};
global.cancelAnimationFrame=id=>queue.delete(id);
function tick(ms){
  assert.equal(queue.size,1);
  const cb=[...queue.values()][0];queue.clear();now+=ms;cb(now);
}
const jobs=new Map();
global.setTimeout=f=>{jobs.set(++n,f);return n};
global.clearTimeout=i=>jobs.delete(i);
function runJobs(){let k=0;while(jobs.size){assert.ok(k++<80);const task=[...jobs.values()][0];jobs.clear();task()}}
for(const file of ['data','engine','scene','lab'])require('./'+file+'.js');
const text=id=>$(id).textContent, click=id=>$(id).click(), key=k=>$('map').fire('keydown',{key:k});
const check=(id,v)=>{$(id).checked=v;$(id).fire('change')};
const change=(id,v)=>val(id,v,'change');
assert.equal($('lab').hidden,false);
assert.equal($('fallback').hidden,true);
assert.equal($('fit').children.length,17);
assert.equal($('ledger').children.length,5);
assert.equal($('time').value,'3');
assert.equal(text('moment'),'11 号格 · 停下补拍');
assert.equal(text('gap'),'29');assert.equal(text('firstText'),'初拍　↓ 下');
assert.equal(text('truthText'),'11 号格');
assert.equal($('second').hidden,true);
assert.match(text('now'),/救回 35/);assert.match(text('interval'),/1.57/);
check('truth',true);assert.match(text('truthText'),/→ 右/);check('truth',false);
click('play');tick(0);tick(600);
assert.equal(+$('time').value,3.5);assert.equal($('second').hidden,true);
assert.equal(text('playText'),'暂停');
tick(600);
assert.equal(+$('time').value,4);assert.equal($('second').hidden,false);
assert.equal(text('secondText'),'补拍　→ 右');
assert.equal(text('gap'),'1,937');assert.equal($('distances').children.length,5);
click('play');assert.equal(queue.size,0);
key('ArrowLeft');assert.equal(+$('time').value,3);assert.equal($('second').hidden,true);
key('ArrowRight');assert.equal(+$('time').value,4);assert.equal($('second').hidden,false);
key('End');assert.match(text('lineA'),/停在 23/);assert.match(text('lineB'),/已到 24/);
click('play');tick(0);tick(600);assert.equal(+$('time').value,.5);
change('speed',2);tick(0);tick(600);assert.equal(+$('time').value,1.5);
key('Escape');assert.equal(queue.size,0);key('Home');assert.equal(+$('time').value,0);
key('+');assert.equal(text('magnify'),'110%');key('-');assert.equal(text('magnify'),'100%');
check('still',true);val('time',3.66);assert.equal(+$('time').value,4);
key(' ');tick(0);tick(200);assert.equal(+$('time').value,4);tick(400);assert.equal(+$('time').value,5);
document.hidden=true;document.fire('visibilitychange');assert.equal(queue.size,0);
check('still',false);change('speed',1);click('start');click('fork');assert.equal(+$('time').value,2);
val('pixel',256);assert.match(text('math'),/16 行第 16 列/);
$('gray').fire('pointerdown',{isPrimary:true,button:0,pointerId:1,clientX:1,clientY:1});
assert.equal(text('pixelText'),1);
$('gray').fire('pointermove',{pointerId:1,clientX:255,clientY:255});assert.equal(text('pixelText'),256);
$('gray').fire('lostpointercapture');click('seekFrame');assert.equal(document.activeElement,$('map'));
for(const [story,end,needle] of [['gain',1,'回环'],['long',1,'12 步'],['same',4,'真值'],['rotate',2,'1,136'],['again',2,'1,556'],['loss',3,'23']]){
  change('story',story);assert.equal(+$('time').value,end);key('End');assert.match(text('insight'),new RegExp(needle));
}
change('sensor','rotated');assert.match(text('now'),/救回 4/);
change('group','rotated');assert.match(text('verdict'),/329/);
change('compare','camera');runJobs();assert.match(text('now'),/578/);assert.match(text('now'),/救回 29/);
change('compare','once');change('sensor','normal');val('threshold',200);val('threshold',400);
assert.equal(jobs.size,1);runJobs();assert.match(text('scope'),/探索/);
check('off',true);runJobs();assert.match(text('now'),/失去 0/);assert.match(text('now'),/救回 0/);
click('restore');assert.equal($('off').checked,false);assert.equal(+$('threshold').value,0);
assert.equal(jobs.size,0);assert.equal(queue.size,0);
for(const [field,v,expected] of [['number',5000,1023],['number',-2,0],['index',52,52]]){
  val(field,v,field==='number'?'change':'input');assert.equal(+$('number').value,expected);
}
for(const [id,name] of [[0,'memory'],[203,'oracle'],[25,'fixed']]){
  val('index',id);change('compare',name);runJobs();
  assert.match(text('now'),new RegExp(HeXingData.report.normal.metrics[name].wins));
}
const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
assert.equal(ids.length,new Set(ids).size);
for(const [,id] of html.matchAll(/(?:href="#|for="|aria-describedby=")([^"]+)"/g))assert.ok(ids.includes(id),id);
assert.ok(!/(?:src|href)="(?:https?:|data:|\/\/)/.test(html));
console.log('PASS text, photos, synchronized continuous timeline, keyboard/zoom/motion, scrub, pixel probe, 6 stories, all 5 controls and paired recomputation');
