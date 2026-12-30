'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
require('./glow.js')
const E=globalThis.Glow
const result=JSON.parse(fs.readFileSync(process.argv[2]||path.join(__dirname,'glow.json')))
assert.deepEqual([result.seeds,result.grid,result.rate,result.epochs,result.added],[[1,256],100,.6,240,8])
let up=0,equal=0,down=0,sums=[0,0],compared=0
for(let seed=1;seed<=256;seed++){
 const pair=[]
 for(const extra of [false,true]){
  const frames=E.train('hidden',.6,240,seed,extra)
  const last=frames.at(-1)
  pair.push([last.correct,last.grid]);sums[+extra]+=last.grid
  assert.deepEqual(frames[0].p,E.start('hidden',seed))
  for(let i=0;i<frames.length;i++){
   const {g,p,loss}=frames[i]
   assert.ok(Number.isFinite(loss)&&p.every(Number.isFinite)&&g.every(Number.isFinite))
   if(i>0)assert.ok(loss<=frames[i-1].loss+1e-12)
   if(i!==0&&i!==59&&i!==240||seed>8)continue
   for(let k=0;k<p.length;k++){
    const at=h=>E.backward(p.map((v,j)=>j===k?v+h:v),extra).loss
    const numerical=(at(1e-5)-at(-1e-5))/2e-5
    assert.ok(Math.abs(numerical-g[k])<1e-8)
    compared++
   }
  }
 }
 assert.deepEqual(pair,result.runs[seed-1])
 if(pair[1][1]>pair[0][1])up++
 else if(pair[1][1]<pair[0][1])down++
 else equal++
}
assert.equal(result.runs.length,256)
assert.deepEqual([up,equal,down,sums],[result.improved,result.unchanged,result.worse,result.sums])
assert.deepEqual(result.runs[16],[[4,80],[2,59]])
assert.deepEqual(result.runs[30],[[4,81],[4,88]])
assert.equal(E.train('hidden',.6,240,17).find(x=>x.correct===4).epoch,60)
for(const extra of [0,1]){
 const z=E.train('zero',.6,240,17,extra)
 assert.ok(z.every(x=>x.p.every(w=>w===0)&&x.loss>0.69&&x.grid===50&&x.correct===2))
 const untouched=E.train('hidden',0,240,17,extra)
 for(const x of untouched)assert.deepEqual(x.p,untouched[0].p)
 for(const [a,b,t] of E.examples(extra)){
  assert.ok(!Number.isInteger((a*100-5)/10)&&!Number.isInteger((b*100-5)/10))
  assert.equal(E.target(a,b),t)
 }
 for(const eta of [0,.1,.6,1,2])for(const seed of [1,17,31,91,256])
  assert.ok(E.train('line',eta,240,seed,extra).every(x=>x.correct<4))
}
assert.equal(E.target(.5,.5),0);assert.equal(E.target(.49,.5),1);assert.equal(E.decide(.5),0)
for(const f of [()=>E.train('unknown'),()=>E.train('zero',2.1),()=>E.start('line',NaN),()=>E.backward([0])])assert.throws(f)
console.log('两盏灯 · 梯度数值核对',compared,'项，Windows Python 与 JS 的 256 对终点一致。增加样例后',up,equal,down,'组改善、持平、下降，合计',sums.join(' → '))
