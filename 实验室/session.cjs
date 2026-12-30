// No browser. Exercise the actual page handlers with a minimal local DOM and a virtual frame clock.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'../初芽.html'),'utf8');
class Part {
  constructor(attrs=''){
    this.attrs=Object.fromEntries(Array.from(attrs.matchAll(/([\w-]+)="([^"]*)"/g),m=>[m[1],m[2]]));
    this.children=[];this.dataset={};this.textContent='';this.handlers={};this.hidden=attrs.includes(' hidden');this.classList={toggle:()=>{}};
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
  getContext(){return {fillRect(){}}}
  getBoundingClientRect(){return {width:256}}
}
const elems=Array.from(html.matchAll(/<[a-zA-Z0-9]+\s[^>]*>/g),m=>new Part(m[0]));
const byId=Object.fromEntries(elems.filter(n=>n.attrs.id).map(n=>[n.attrs.id,n]));
const $=id=>byId[id],val=(id,x,type='input')=>{$(id).value=String(x);$(id).fire(type)};
$('start').value='warm';$('speed').value='1';
const stages=elems.filter(n=>n.dataset.stage),modes=elems.filter(n=>n.dataset.order);
const mapTest=['draw','alpha','gamma','zoom','reset','start'].map($).concat(modes);
global.document=Object.assign(new Part(),{getElementById:$,createElement:()=>new Part(),createElementNS:()=>new Part(),
  querySelectorAll:s=>s==='[data-stage]'?stages:s==='[data-order]'?modes:s.startsWith('#desk')?mapTest:[]});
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
for(const file of ['observations','engine','scene','lab','evidence'])require('./'+file+'.js');
const text=id=>$(id).textContent, click=id=>$(id).click(), key=k=>$('map').fire('keydown',{key:k});
assert.equal($('lab').hidden,false);assert.equal($('proofBody').hidden,false);
assert.match(text('outcome'),/先向下/);
assert.match(text('delta'),/21/);
assert.equal($('rows').children.length,6);
assert.deepEqual($('compareRows').children.map(x=>x.children[3].textContent),['0.66','未到','0.75']);
val('scanRate',65);assert.match(text('outcome'),/20 步内没到/);assert.equal(+$('alpha').value,65);
val('scanRate',66);assert.match(text('outcome'),/先向下/);
$('sweep').fire('pointerdown',{isPrimary:true,button:0,pointerId:9,clientX:47,clientY:38});
assert.equal(+$('alpha').value,0);
$('sweep').fire('pointermove',{pointerId:9,clientX:510,clientY:128});assert.equal(+$('alpha').value,100);
$('sweep').fire('lostpointercapture');click('openLedger');assert.ok($('ledger').open);
click('play');tick(0);tick(405);assert.equal(+$('time').value,.5);
val('speed','2','change');tick(0);tick(81);assert.equal(+$('time').value,.7);
val('speed','1','change');
click('play');assert.equal(queue.size,0);click('next');assert.equal(+$('time').value,1);
key('ArrowRight');assert.equal(+$('time').value,2);
key('End');assert.match(text('moment'),/24 号格/);
click('play');tick(0);tick(90000);assert.equal(queue.size,0);assert.equal(text('playText'),'重播');
modes[1].click();assert.match(text('outcome'),/20 步内没到/);
modes[2].click();assert.match(text('cue'),/洗牌/);
modes[0].click();val('alpha',10);assert.match(text('outcome'),/20 步内没到/);
val('alpha',100);val('gamma',0);assert.match(text('outcome'),/20 步内没到/);
click('reset');val('zoom',165);assert.match(text('magnify'),/165/);
click('draw');assert.ok($('alpha').disabled && $('teach').disabled);key('ArrowRight');key('ArrowRight');
assert.match(text('drawTip'),/石头/);key('Backspace');key('Escape');
assert.ok(!$('alpha').disabled && $('pen').hidden);assert.doesNotMatch(text('moment'),/画到/);
click('draw');
for(const d of ['Down','Down','Right','Right','Right','Down'])key('Arrow'+d);
assert.equal($('teach').disabled,false);key('Enter');assert.equal(document.activeElement,$('play'));
assert.match(text('outcome'),/先向下/);
key('Home');val('zoom',100);const p={isPrimary:true,button:0,pointerId:8,clientX:124,clientY:124};
$('map').fire('pointerdown',p);
for(const i of [11,10,20,24]){
  const [x,y]=SproutScene.grid(i);
  $('map').fire('pointermove',{...p,clientX:x,clientY:y});
}
click('teach');assert.equal($('rows').children.length,8);
val('guess','10.8');click('answer');assert.match(text('feedback'),/打过九折/);
val('guess','9.8');click('answer');assert.match(text('feedback'),/正好/);
val('formula','1/(a-0.9)');click('use');assert.match(text('scanNote'),/算式在 3 个试点出错/);
val('alpha',90);assert.equal(+$('alpha').value,100);
val('formula','q/0');click('use');assert.match(text('testFormula'),/没有换表/);
val('formula','q+a*(r+g*v-q)');click('use');assert.match(text('testFormula'),/8 个小例/);
val('formula','r');click('use');assert.match(text('testFormula'),/不同/);
click('normal');click('reset');val('start','cold','change');assert.match(text('cue'),/全零表/);
$('still').checked=true;$('still').fire('change');click('play');tick(0);tick(410);
assert.equal(+$('time').value,0);tick(410);assert.equal(+$('time').value,1);
document.hidden=true;document.fire('visibilitychange');assert.equal(queue.size,0);document.hidden=false;
$('still').checked=false;$('still').fire('change');click('reset');
click('sendTest');assert.match(text('totals'),/21 \/ 32/);val('alpha',0);assert.match(text('totals'),/20 \/ 32/);
click('reset');stages[0].click();val('episode',6);assert.match(text('totals'),/现在 1 \/ 32/);
stages[1].click();assert.match(text('totals'),/127 \/ 128/);val('variant',1,'change');assert.match(text('totals'),/128 \/ 128/);
stages[2].click();assert.match(text('totals'),/325 \/ 400/);val('dy',-1);assert.match(text('caseInfo'),/现在读成「向左」/);
stages[3].click();assert.match(text('totals'),/52 \/ 128/);click('loss');assert.equal(+$('case').value,14);
click('otherPlay');tick(0);tick(290);assert.equal(+$('otherTime').value,.5);click('play');tick(0);assert.equal(queue.size,1);
stages[4].click();assert.match(text('totals'),/206 \/ 384/);assert.match(text('caseInfo'),/11 步未到/);
val('gap',0);assert.match(text('totals'),/208 \/ 384/);assert.match(text('caseInfo'),/12 步到达/);
assert.equal(queue.size,0);
click('trace318');assert.equal(+$('case').value,318);assert.match(text('caseName'),/512/);
assert.match(text('totals'),/345 → 现在 359/);
assert.match(text('paired'),/15 张，退步 1/);
tick(0);tick(1200);assert.match(text('policy'),/2.9908/);
tick(580);assert.match(text('policy'),/−1.7392/);
tick(6000);assert.match(text('policy'),/重复/);
click('repair');tick(0);tick(28000);assert.match(text('caseInfo'),/现在 8 步到达/);
assert.match(text('paired'),/1 张，退步 12/);assert.match(text('totals'),/359 → 现在 348/);
click('loss');assert.notEqual(+$('case').value,318);assert.equal(queue.size,0);
val('variant',3,'change');assert.match(text('totals'),/345 → 现在 348/);
val('variant',0,'change');assert.equal(+$('case').value,5);
assert.equal(queue.size,0);console.log('PASS synthetic page actions, frame ownership, scrub, keyboard and pointer, formula, all five studies');
