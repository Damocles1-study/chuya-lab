// Pure computation shared by the local page and its independent checks.
(() => {
  'use strict';
  const delta = [1,5,-1,-5], stones = Object.freeze([8,12]);
  const example = Object.freeze([6,11,16,17,18,19,24]);
  const byScore = scores => scores.map((v,i) => i).sort((i,j) => scores[i]-scores[j] || i-j);
  const exits = (x,w) => delta.map(d => {
    const y = x+d;
    return y>=0 && y<25 && Math.abs(x%5-y%5)<=1 && !w.includes(y) ? y : null;
  });
  const legal = out => [0,1,2,3].filter(i=>out[i]!==null);
  const lookup = (x,out) => x*16+legal(out).reduce((s,i)=>s+(1<<i),0);
  const values = (q,x,out) => q[lookup(x,out)] || [0,0,0,0];
  const won = p => p[p.length-1]===24;
  const toward = x => 8-x%5-Math.floor(x/5);
  const edge = (x,y) => Math.min(x,y)*25+Math.max(x,y);

  // Only local information crosses the policy boundary. No map, target label or future scores.
  function policy(scores,out,path,energy,threshold,reserve,guard=true) {
    const [first,second] = byScore(scores), y=out[first], d=toward(path[path.length-1]);
    if(guard && (first===4 || y===null || path.includes(y) || toward(y)>d)) return 0;
    return scores[second]-scores[first]<threshold && energy-d>=reserve ? 2 : 1;
  }

  // 0 selects memory, 1 listens to the first image, 2 spends one unit on the second.
  // All policies break ties in the original right / down / left / up order.
  function walk(w,q,{memory=false,start=0,limit=24,scores=[],choose=null}={}) {
    const path=[start], visited=new Map();
    let fork=-1, action=0, fee=0, chosen=null, observation=null;
    while(!won(path) && path.length-1+fee<limit) {
      const x=path[path.length-1], out=exits(x,w), options=legal(out), row=values(q,x,out);
      if(!options.length) break;
      const visits=i => memory ? visited.get(edge(x,out[i])) || 0 : 0;
      let pick=options.sort((i,j)=>visits(i)-visits(j) || row[j]-row[i] || i-j)[0];
      if(choose && fork<0 && options.length>=(x===0?2:3)) {
        if(!scores.length) throw new Error('缺少首拍数据');
        fork=path.length-1;
        observation={scores:scores[0].slice(),out:out.slice(),path:path.slice(),energy:limit-fork};
        action=choose(observation.scores,observation.out,observation.path,observation.energy);
        fee=Number(action===2);
        if(action) {
          chosen=byScore(scores[action-1])[0];
          if(options.includes(chosen)) pick=chosen;
        }
        if(fork+fee>=limit) break;
      }
      visited.set(edge(x,out[pick]),visits(pick)+1);
      path.push(out[pick]);
    }
    return {path,fork,action,fee,chosen,observation};
  }

  // The editor accepts only numbers, five named scalars and arithmetic.
  // It never interprets user text as JavaScript, Python, HTML or a property path.
  function parse(source) {
    if(typeof source!=='string' || source.length>120) throw Error('请把算式写在 120 个字符以内。');
    const s=source.replace(/[×＊]/g,'*').replace(/[−－]/g,'-').replace(/[÷／]/g,'/')
      .replace(/（/g,'(').replace(/）/g,')').replace(/＋/g,'+');
    let i=0;
    const space=()=>{while(i<s.length && /\s/.test(s[i])) i++};
    const take=token=>{space(); if(s[i]!==token) return false; i++; return true};
    const syntax=reason=>{throw Error('第 '+(i+1)+' 位附近，'+reason)};
    function atom() {
      if(take('-')) { const f=atom(); return v=>-f(v) }
      if(take('+')) return atom();
      if(take('(')) {
        const f=sum();
        if(!take(')')) syntax('还缺一个右括号。');
        return f;
      }
      const m=s.slice(i).match(/^(?:\d+(?:\.\d*)?|\.\d+|[qargv])/);
      if(!m) syntax('这里只能写数字、q a r g v 或括号里的算式。');
      i+=m[0].length;
      if(/^[qargv]$/.test(m[0])) return v=>v[m[0]];
      const n=Number(m[0]);
      if(n>1000) syntax('这个常数太大，请换成 0 到 1000 之间的数。');
      return ()=>n;
    }
    function binary(f,g,op) {
      return env=>{
        const x=f(env), y=g(env);
        if(op==='/' && y===0) throw Error('这一步的除数为 0，原表没变。');
        const z=op==='+'?x+y:op==='-'?x-y:op==='*'?x*y:x/y;
        if(!Number.isFinite(z)) throw Error('中间值超出可算范围。');
        return z;
      };
    }
    function product() {
      let f=atom();
      while(take('*') || take('/')) {const op=s[i-1]; f=binary(f,atom(),op)}
      return f;
    }
    function sum() {
      let f=product();
      while(take('+') || take('-')) {const op=s[i-1]; f=binary(f,product(),op)}
      return f;
    }
    const calc=sum();
    if(i!==s.length) syntax('请检查运算符。相乘要写 *，不用写等号。');
    return env=>{
      const z=calc(env);
      if(!Number.isFinite(z) || Math.abs(z)>1000) throw Error('新分数超出这张图的显示范围（±1000），原表没变。');
      return z;
    };
  }
  const rule = ({q,a,r,g,v}) => q+a*(r+g*v-q);
  function compareFormula(fn) {
    const probes=[
      {q:0,a:1,r:12,g:.9,v:0}, {q:0,a:1,r:-1,g:.9,v:12},
      {q:4,a:.5,r:-1,g:.8,v:5}, {q:-2,a:.1,r:-1,g:.9,v:-.3},
      {q:-1,a:0,r:12,g:.7,v:0}, {q:1,a:.25,r:-1,g:0,v:6},
      {q:.625,a:.39,r:-1,g:.55,v:3.47}, {q:11,a:.2,r:12,g:.9,v:0}
    ];
    return probes.map(env=>({env,wanted:rule(env),actual:fn(env)}));
  }
  function orderFor(n,mode) {
    const idx=Array.from({length:n},(_,i)=>i);
    if(mode==='reverse') idx.reverse();
    if(mode==='shuffle') {
      // One fixed permutation per length, sampling without replacement.
      let seed=20261229;
      for(let i=n-1;i>0;i--){
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        const j=Math.floor(seed/4294967296*(i+1));
        [idx[i],idx[j]]=[idx[j],idx[i]];
      }
    }
    return idx;
  }
  function train(initial,path=example,{alpha=1,gamma=.9,mode='reverse',fn=rule}={}) {
    if(!(alpha>=0 && alpha<=1 && gamma>=0 && gamma<=1)) throw Error('参数需在 0 和 1 之间。');
    if(path[0]!==6 || !won(path) || path.length>21 || new Set(path).size!==path.length)
      throw Error('从 6 号格画到 24 号格，最多 20 步，不重复经过同一格。');
    const q={...initial}, trace=[];
    for(const k of orderFor(path.length-1,mode)) {
      const x=path[k], y=path[k+1], out=exits(x,stones), i=out.indexOf(y);
      if(i===-1 || y===null) throw Error('只走相邻的空格，不穿过石头。');
      const next=exits(y,stones), nextRow=values(q,y,next);
      const v=y===24 ? 0 : Math.max(...legal(next).map(a=>nextRow[a]));
      const row=values(q,x,out).slice(), old=row[i], r=y===24 ? 12 : -1;
      const z=fn({q:old,a:alpha,r,g:gamma,v});
      if(!Number.isFinite(z) || Math.abs(z)>1000) throw Error('新分数超出范围。');
      trace.push({x,y,i,old,r,v,target:r+gamma*v,z,k});
      row[i]=z;
      q[lookup(x,out)]=row;
    }
    return {q,trace};
  }
  function trial(initial,path,opts) {
    const {q,trace}=train(initial,path,opts);
    const fromFork=table=>walk(stones,table,{start:6,limit:20}).path;
    const row=table=>values(table,6,exits(6,stones)).slice();
    return {q,trace,before:fromFork(initial),after:fromFork(q),first:row(initial),last:row(q)};
  }
  function pair(w,base,changed) {
    return {w,base,changed,old:won(base.path),now:won(changed.path)};
  }
  function stats(pairs) {
    let old=0,now=0,gains=0,losses=0,fee=0;
    for(const p of pairs) {
      old+=+p.old; now+=+p.now; gains+=+(p.now&&!p.old); losses+=+(p.old&&!p.now);
      fee+=p.changed.fee;
    }
    return {old,now,gains,losses,fee};
  }
  function evaluate(maps,old,q,memory=false) {
    return maps.map(w=>pair(w,walk(w,old),walk(w,q,{memory})));
  }
  function cameras(cases,q,choose) {
    return cases.map(({w,scores})=>{
      const run=pick=>walk(w,q,{limit:12,memory:true,scores,choose:pick});
      return pair(w,run(()=>1),run(choose));
    });
  }
  const unpack=b64=>Uint8Array.from(atob(b64),s=>s.charCodeAt(0));
  function camera(data) {
    const photos=unpack(data.photos), truth=unpack(data.truth);
    const signs=unpack(data.signs), weights=unpack(data.weights), pooled=new Uint8Array(5*256);
    for(let i=0;i<weights.length;i++) pooled[Math.floor(i/2304)*256+i%256]+=weights[i];
    function observe(idx,dx=0,dy=0) {
      const pic=photos.subarray(idx*256,(idx+1)*256);
      const cut=Math.floor(pic.reduce((a,b)=>a+b,0)/256);
      const bits=new Uint8Array(256);
      for(let i=0;i<256;i++) {
        const x=i%16-dx,y=(i>>4)-dy;
        bits[i]=+(x>=0 && y>=0 && x<16 && y<16 && pic[y*16+x]>cut);
      }
      const classify=(bank,scale,count)=>{
        const distances=[];
        for(let label=0;label<5;label++){
          let best=Infinity;
          for(let pose=0;pose<count;pose++){
            let d=0, j=(label*count+pose)*256;
            for(let i=0;i<256;i++){
              const z=bits[i]*scale-bank[j+i];
              d+=z*z;
            }
            best=Math.min(best,d);
          }
          distances.push(best);
        }
        return {distances,pred:distances.indexOf(Math.min(...distances))};
      };
      const predictions=[classify(signs,1,1),classify(pooled,90,1),classify(weights,10,9)];
      return {bits,predictions,truth:truth[idx],cut};
    }
    return {observe,n:truth.length};
  }
  globalThis.SproutEngine=Object.freeze({exits,values,lookup,won,stones,example,walk,parse,rule,
    compareFormula,orderFor,train,trial,evaluate,stats,cameras,camera,policy,toward,byScore});
})();
