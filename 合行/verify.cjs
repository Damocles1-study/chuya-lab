// CLI independent implementation: direct 45x256 distances vs Python dot
// products, graph relaxation vs Python BFS. Never opens a browser or network.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.resolve(__dirname,f),'utf8');
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const json=JSON.stringify;
require('./data.js');
require('./engine.js');
const E=HeXing,D=HeXingData,R=D.report;
const receipt=JSON.parse(read(process.argv[2]||'report.json'));
const legacy=JSON.parse(read('../问路/ask.json'));
assert.equal(sha(read('../问路/ask.json')),'72eafb7db57bbfd815686a6a95f8ffd794e4eb01ec450f995173996c1dc8bf4e');
assert.equal(sha(read('协议.md')),R.protocol);
assert.equal(sha(Buffer.from(legacy.weights,'base64')),R.weights);
assert.deepEqual(legacy.q,D.q);assert.equal(legacy.weights,D.weights);
assert.deepEqual(JSON.parse(read('../记路/memory.json')).q,D.q);
assert.equal(sha(json(D.dev)),R.train_sha256);
assert.equal(sha(json(D.test)),R.test_sha256);
assert.equal(new Set([...D.dev,...D.test].map(x=>json(x))).size,1536);
const clean=JSON.parse(json(receipt));
for(const key of ['normal','rotated']){delete clean[key].paths;delete clean[key].proofs}
assert.deepEqual(clean,R);
const add=(a,b)=>{for(const k in b)a[k]=(a[k]||0)+b[k]};
const compare=(a,b,lens)=>E.compare(a.map((x,i)=>[x,b[i],lens[i]]));
const short=({gain,loss,both,neither})=>({gain,loss,both,neither});
const D0=JSON.stringify(D);
const lengths=D.test.map((_,i)=>i<448?8:i<896?10:12);
const totals={};
for(const key of ['normal','rotated']){
  const reference=receipt[key],metrics=Object.fromEntries(R.order.map(k=>[k,{}]));
  const wins=Object.fromEntries(R.order.map(k=>[k,[]]));
  const summary=crypto.createHash('sha256');
  let exposures=0,posture=0,misleading=0;
  for(const [i,w] of D.test.entries()){
    const env=E.world(w,key==='rotated');
    assert.equal(env.distance[0],lengths[i]);
    assert.equal(w.length,7);assert.equal(new Set(w).size,7);
    assert.ok(w.every((x,j)=>x>=1&&x<=23&&(!j||x>w[j-1])));
    const tracks=R.order.map(p=>E.run(env,p));
    const packed=[...tracks.map(r=>r.path.map(x=>String.fromCharCode(65+x)).join('')),tracks[2].paid,tracks[3].paid];
    assert.deepEqual(packed,reference.paths[i]);
    const readings=[];
    for(const [slot,image] of [...env.cache.entries()].sort((a,b)=>a[0]-b[0])){
      const x=Math.floor(slot/2),shot=slot%2;
      readings.push([x,shot,env.label(x),image.scores,sha(image.pixels)]);
      if(key==='rotated'){
        const raw=E.frame(w.reduce((v,x)=>v|(1<<x),0),x,shot,env.label(x),false);
        let exact=true;
        for(let u=0;u<256;u++)if(raw[u]!==image.pixels[(u%16)*16+15-Math.floor(u/16)])exact=false;
        assert.ok(exact);
      }
    }
    exposures+=readings.length;
    summary.update(json([w,readings,tracks.map(r=>[r.path,r.seen])])+'\n');
    for(const r of tracks){
      assert.equal(r.spent,r.path.length-1+Number(r.paid>=0));
      assert.ok(r.spent<=12&&(r.win||r.spent===12));
      assert.equal(r.seen.filter(a=>a[1]===1).length,+(r.paid!==-1));
      for(const [j,ev] of r.events.entries()){
        assert.equal(ev.energy,12-j);assert.equal(ev.x,r.path[ev.k]);
        if(ev.kind==='move')assert.equal(env.edges[ev.x][ev.pick],ev.y);
        if(ev.kind==='pay'){
          assert.equal(ev.read.s,0);
          assert.equal(r.events[j+1].read.s,1);
          assert.equal(r.events[j+1].x,ev.x);
          assert.ok(ev.energy>=2);
          if(r.mode==='select'){assert.ok(ev.read.why&&ev.read.slack>=3);posture++}
        }
        if(ev.read&&ev.read.pred!==env.label(ev.x)&&ev.read.gap>=800&&!ev.read.why)misleading++;
        const halfway=E.moment(r,j+.75);
        if(ev.kind==='pay')assert.equal(halfway.position,ev.k);
        else assert.ok(halfway.position>ev.k&&halfway.position<ev.k+1);
      }
      assert.ok(E.moment(r,r.spent).done);
      add(metrics[r.mode],E.metric(env,r));
      wins[r.mode].push(r.win);
    }
    if(reference.proofs[i]){
      const [walls,frames]=reference.proofs[i];
      assert.deepEqual(walls,w);
      for(const [x,s,label,scores,bytes] of frames){
        const image=env.photo(x,s);
        assert.equal(env.label(x),label);assert.deepEqual(image.scores,scores);
        assert.equal(Buffer.from(image.pixels).toString('base64'),bytes);
      }
    }
    for(const [tag,[index,...paths]] of Object.entries(reference.examples))if(i===index){
      assert.ok(reference.proofs[i]);
      assert.deepEqual(paths,(tag==='rotation'?[3]:[3,1]).map(k=>[tracks[k].path,tracks[k].seen]));
    }
  }
  assert.deepEqual(metrics,reference.metrics);
  assert.equal(summary.digest('hex'),reference.trace_sha256);
  assert.equal(posture,reference.metrics.select.retakes);
  for(const p of R.order.filter(p=>p!=='select')){
    const result=compare(wins.select,wins[p],lengths);
    assert.deepEqual(short(result),reference.paired[p]);
    if(p==='once'){
      for(const part of result.parts)assert.deepEqual(short(part),reference.by_distance[part.distance]);
      console.log('PASS',key,'select − once',short(result),'interval',result.low.toFixed(3),result.high.toFixed(3));
    }
  }
  totals[key]=wins.select;
  console.log('PASS 1024 × 5 routes,',exposures,'images,',misleading,'usable wrong readings with gap >= 800');
}
assert.deepEqual(short(compare(totals.rotated,totals.normal,lengths)),R.rotation_vs_normal);
const fit=R.grid.map(([t,r])=>[t,r,0,0,0,0]);
for(const [i,w] of D.dev.entries()){
  const env=E.world(w,false);
  assert.equal(env.distance[0],i<224?8:i<448?10:12);
  for(const row of fit){
    const v=E.metric(env,E.run(env,'select',row.slice(0,2)));
    row[2]+=v.wins;row[3]+=v.retakes;row[4]+=v.energy;row[5]+=v.cost;
  }
}
assert.deepEqual(fit,R.grid);
const best=fit.sort((a,b)=>a[5]-b[5]||b[2]-a[2]||a[3]-b[3]||a[0]-b[0]||b[1]-a[1])[0].slice(0,2);
assert.deepEqual(best,R.choice);assert.deepEqual(best,[0,3]);
const pay=(s,en=12,used=false,p=[100,3])=>E.choose(s,[1,5,null,null],[0],en,used,'select',p).pay;
assert.equal(pay([0,99,900,900,900]),true);
assert.equal(pay([0,100,900,900,900]),false);
assert.equal(pay([0,99,900,900,900],11),true);
assert.equal(pay([0,99,900,900,900],10),false);
assert.equal(pay([0,99,900,900,900],12,true),false);
assert.equal(pay([900,900,0,900,900],12,false,[0,3]),true);
assert.equal(pay([900,900,0,900,900],12,false,[-1,0]),false);
assert.equal(pay([900,900,0,900,900],1,false,[0,0]),false);
assert.equal(D0,json(D));
console.log('PASS 512 × 17 calibration, strict threshold, inclusive reserve, no second retake, source immutability');
