'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const abs=f=>path.join(__dirname,'..',f), read=f=>fs.readFileSync(abs(f),'utf8');
const json=f=>JSON.parse(read(f)), embedded=(f,id)=>JSON.parse(read(f).split('<script type="application/json" id="'+id+'">')[1].split('</script>')[0]);
require('./observations.js');require('./engine.js');
const E=SproutEngine,D=SproutData,q=D.history.at(-1).q,initial=JSON.stringify(D);
const growth=json('growth.json'),roads=json('记路/memory.json'),ask=json('问路/ask.json');
const saving=embedded('惜电/index.html','data'),signs=embedded('看路/index.html','snapshot');
const stats=E.stats, near=(x,y)=>assert.ok(Math.abs(x-y)<1e-9,x+' vs '+y);
assert.deepEqual(E.walk([8,12],q).path,[0,1,2,7,6,7,6,7,6,7,6,7,6,7,6,7,6,7,6,7,6,7,6,7,6]);
const rev=E.trial(q,E.example,{}), fwd=E.trial(q,E.example,{mode:'forward'});
assert.deepEqual(rev.after,[6,11,16,17,18,19,24]);
near(rev.last[1],2.99078);near(fwd.last[1],-3.4173813830741433);
assert.deepEqual(fwd.before,fwd.after);
assert.deepEqual(stats(E.evaluate(D.test,q,rev.q)),{old:20,now:21,gains:1,losses:0,fee:0});
for(const options of [{alpha:0},{gamma:0},{alpha:.1}])assert.ok(!E.won(E.trial(q,E.example,options).after));
const zeroReverse=E.train({},E.example).trace;
[12,9.8,7.82,6.038,4.4342,2.99078].forEach((v,i)=>near(zeroReverse[i].z,v));
assert.deepEqual(E.train({},E.example,{mode:'forward'}).trace.map(d=>d.z),[-1,-1,-1,-1,-1,12]);
for(const route of [[],[6],[6,7,8,9,14,19,24],[6,7,6,11,16,17,18,19,24],[6,24],[5,10,15,20,21,22,23,24]])
  assert.throws(()=>E.train(q,route));
for(const s of ['q+a*(r+g*v-q)','q＋a×（r＋g＊v－q）','q*(1-a)+a*(g*v+r)','q + a * (r + g * v - q)']){
  const f=E.parse(s);
  for(const {wanted,actual} of E.compareFormula(f))near(actual,wanted);
}
for(const bad of ['', 'q.' ,'q a','1/0','q/(a-a)','log(q)','q;10','[]','q()','document','this','1e8','q**2','(r+v','1'.repeat(130),'((1000*1000))'])
  assert.throws(()=>E.compareFormula(E.parse(bad)),bad);
assert.ok(E.compareFormula(E.parse('r')).some(p=>p.wanted!==p.actual));
const snap=JSON.stringify(q);
let routes=0,lessons=0;
function branch(p) {
  if(E.won(p)){
    routes++;
    for(const mode of ['reverse','forward','shuffle']) {
      const order=E.orderFor(p.length-1,mode);
      assert.deepEqual(order.slice().sort((a,b)=>a-b),p.slice(1).map((_,i)=>i));
      const out=E.train({},p,{mode,alpha:1,gamma:.9});
      if(mode==='reverse'){
        // With every unchosen Q at zero, only a positive successor can beat the alternatives.
        let x=12;
        for(const d of out.trace){
          near(d.z,x);
          x=-1+.9*Math.max(0,x);
        }
      }
      const t=E.trial(q,p,{mode,alpha:.73,gamma:.82});
      assert.ok(t.after.length<=21);lessons++;
    }
    return;
  }
  if(p.length===21)return;
  for(const n of E.exits(p.at(-1),E.stones))if(n!==null&&!p.includes(n))branch([...p,n]);
}
branch([6]);assert.ok(routes>10);
assert.equal(JSON.stringify(q),snap);
console.log('PASS Q learning, formula parser, ordered updates,',routes,'simple routes /',lessons,'replays');
for(const [idx,checkpoint] of D.history.entries()) {
  const all=E.evaluate(D.test,{},checkpoint.q);
  assert.equal(stats(all).now,growth.history[idx].test[0]);
  assert.equal(all.filter(p=>p.now && p.changed.path.length===9).length,growth.history[idx].test[1]);
}
assert.deepEqual(stats(E.evaluate(D.test,{},q)),{old:15,now:20,gains:7,losses:2,fee:0});
for(const [table,memory,column] of [[{},false,0],[{},true,3],[q,false,4],[q,true,7]])
  for(const [w,ref] of roads.groups[3]){
    const {path}=E.walk(w,table,{memory});
    assert.equal(E.won(path)?path.length-1:0,ref[column]);
  }
console.log('PASS checkpoints on 12 × 32 maps and 4 memory settings on 128 maps');
const cam=E.camera(D.look),records=Buffer.from(signs.records,'base64');
const cnt=[0,0,0];
for(let i=0;i<cam.n;i++) {
  const d=cam.observe(i);
  d.predictions.forEach(({pred},k)=>cnt[k]+=+(pred===d.truth));
  const best=d.predictions[2];
  [...best.distances,best.pred].forEach((v,j)=>assert.equal(v,records.readUInt32LE((i+1600)*24+j*4)));
}
assert.deepEqual(cnt,[96,122,325]);
assert.equal(cam.observe(49).truth,2);
assert.equal(cam.observe(49).predictions[2].pred,4);
assert.equal(cam.observe(49,0,-1).predictions[2].pred,2);
console.log('PASS 400 × 5 camera scores and labels, fixture 50 turns left after dy -1');
for(const [dataset,original] of [[D.asks,ask.cases],[D.saves,saving.cases]]){
  for(const j of [0,1,2]) {
    const x=E.cameras(dataset,q,()=>j);
    x.forEach(({changed},i)=>{
      const c=original[i];
      assert.deepEqual(changed.path,c.paths[j]);
      assert.equal(changed.fork,c.k);
      assert.equal(changed.fee,+(j===2&&c.k!==-1));
    });
  }
}
const rule=(threshold,reserve,guard=true)=>(s,o,p,e)=>E.policy(s,o,p,e,threshold,reserve,guard);
for(const [t,r,wins,fee] of saving.grid) {
  const z=stats(E.cameras(D.asks,q,rule(t,r)));
  assert.deepEqual([z.now,z.fee],[wins,fee]);
}
for(const [n,policy] of [()=>0,()=>1,()=>2,rule(100,3),rule(100,3,false),rule(0,3),rule(100,0)].entries()){
  const pairs=E.cameras(D.saves,q,policy), summary=stats(pairs);
  pairs.forEach(({changed},i)=>assert.equal(changed.action,saving.cases[i].actions[n]));
  assert.deepEqual([summary.now,summary.fee,summary.gains,summary.losses],saving.total[1][n]);
}
const check=rule(100,3),data=E.cameras(D.saves,q,check);
assert.equal(check([10,110,410,210,200],[1,5,null,null],[0],11),1);
assert.equal(check([10,109,410,210,200],[1,5,null,null],[0],11),2);
assert.equal(check([10,109,410,210,200],[1,5,null,null],[0],10),1);
assert.equal(check([10,109,410,210,0],[1,5,null,null],[0],11),0);
assert.equal(data[84].now,false);assert.equal(E.cameras(D.saves,q,rule(0,3))[84].now,true);
assert.equal(JSON.stringify(D),initial,'original observation package mutated');
console.log('PASS 512 × 3 actual routes, 21 calibration choices, 384 × 7 policies and thresholds');
const markup=read('初芽.html'),ids=[...markup.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
assert.equal(ids.length,new Set(ids).size);
for(const [,link] of markup.matchAll(/(?:src|href)="([^"]+)"/g)){
  if(link.startsWith('#'))assert.ok(ids.includes(link.slice(1)),link);
  else assert.ok(fs.existsSync(abs(link)),link);
}
for(const name of ['scene.js','engine.js','lab.js','evidence.js']){
  const source=read('实验室/'+name);
  for(const [,id] of source.matchAll(/(?:\$|put)\('([^']+)'/g))assert.ok(ids.includes(id),id);
  assert.doesNotMatch(source,/\b(?:fetch|XMLHttpRequest|WebSocket|eval|Function|sendBeacon|localStorage|sessionStorage|innerHTML)\b/);
}
assert.match(markup,/connect-src 'none'/);
console.log('PASS local resource inventory, unique IDs and offline checks');
// Independent enumeration. Select from the remaining transitions recursively rather
// than calling the Python runner, and never read a held-out outcome to choose a move.
const crypto=require('node:crypto'),report=json('实验室/orders.json');
const digest=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
assert.equal(digest(read('实验室/orders.json')),'2a4e7c623556c76a30544641381ebb1b9f183f51bc9759dcecb7f78e7d643a8b');
assert.equal(digest(Buffer.from(D.replay.maps.flat())),report.holdout_sha256);
assert.equal(new Set(D.replay.maps.map(String)).size,512);
assert.equal(D.replay.maps.some(w=>growth.maps.map(String).includes(String(w))),false);
assert.ok(D.replay.maps.every(w=>w.length===6 && new Set(w).size===6));
assert.deepEqual(D.replay.maps[317],[2,12,16,19,20,21]);
const state=x=>E.lookup(x,E.exits(x,E.stones)),base=E.example.slice(0,-1);
const row=x=>q[state(x)]||[0,0,0,0],actions=[1,1,0,0,0,1];
const prices=base.map((x,i)=>row(x)[actions[i]]);
const rivals=base.map((x,i)=>Math.max(...row(x).filter((_,j)=>j!==actions[i] && E.exits(x,E.stones)[j]!==null)));
function count(alpha){
  let wins=0,n=0;
  function run(taken,data){
    if(taken===63){
      n++;
      // Apply the same fixed exit priority at every junction, including ties.
      const table={...q};
      base.forEach((x,i)=>{
        const nextRow=row(x).slice();nextRow[actions[i]]=data[i];table[state(x)]=nextRow;
      });
      if(E.won(E.walk(E.stones,table,{start:6,limit:20}).path))wins++;
      return;
    }
    for(let i=0;i<6;i++)if(!(taken & 1<<i)){
      const t=i===5?12:-1+.9*Math.max(data[i+1],rivals[i+1]),copy=data.slice();
      copy[i]=(1-alpha)*data[i]+alpha*t;
      run(taken|1<<i,copy);
    }
  }
  run(0,prices);
  assert.equal(n,720);
  return wins;
}
const counts=Array.from({length:101},(_,i)=>count(i/100));
assert.deepEqual(counts,report.counts);assert.deepEqual(counts,D.replay.counts);
assert.equal(report.total,D.replay.total);
for(const [mode,result] of [['forward',fwd],['reverse',rev]]){
  const expected=report.chosen[mode];
  assert.equal(E.won(result.after),expected.won);near(result.last[1],expected.turn);
  for(const [field,maps] of [['old32',D.test],['holdout',D.replay.maps]]){
    const set=E.evaluate(maps,q,result.q),s=E.stats(set);
    const gains=[],losses=[];
    set.forEach((p,i)=>{if(p.now&&!p.old)gains.push(i);if(p.old&&!p.now)losses.push(i)});
    assert.deepEqual({before:s.old,after:s.now,gains,losses},expected[field]);
  }
}
const single={...rev.q,[state(6)]:rev.q[state(6)].slice()};
single[state(6)][1]=row(6)[1];
const cost=E.evaluate(D.replay.maps,rev.q,single);
assert.deepEqual(stats(cost),{old:359,now:348,gains:1,losses:12,fee:0});
assert.deepEqual(cost[317].base.path.slice(0,7),[0,1,6,11,6,11,6]);
assert.deepEqual(cost[317].changed.path,[0,1,6,7,8,13,18,23,24]);
assert.equal(E.lookup(6,E.exits(6,cost[317].w)),state(6));
const obs=E.exits(11,cost[317].w),wallRow=E.values(rev.q,11,obs);
assert.deepEqual(obs,[null,null,10,6]);assert.equal((wallRow[3]-wallRow[2]).toFixed(4),'0.0051');
assert.equal(JSON.stringify(D),initial);
console.log('PASS independent 720 × 101 order sweep and paired 512-board receipt, isolated 6→11 recovery and 12 losses');
