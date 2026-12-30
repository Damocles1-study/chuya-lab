// Browser implementation of 合行 01. Rebuild every image and route from the
// frozen templates and map coordinates. No stored trajectories drive the scene.
(() => {
  'use strict';
  const D=globalThis.HeXingData;
  const weights=Uint8Array.from(atob(D.weights),s=>s.charCodeAt(0));
  const actions=['向右','向下','向左','向上','石头'];
  const names={memory:'只记路',once:'只看初拍',fixed:'首次就补拍',select:'按需补拍',oracle:'全图最短路'};
  const abs=Math.abs, floor=Math.floor, min=Math.min;
  const moves=[1,5,-1,-5];
  const shifts=[2,1].map(r=>{
    const list=[];
    for(let u=-r;u<=r;u++)for(let v=-r;v<=r;v++)if(abs(u)===r||abs(v)===r)list.push([u,v]);
    return list;
  });
  function frame(mask,x,shot,label,rotated){
    let state=0x80000000|(shot<<30)|(x<<25)|mask;
    function draw(){state^=state<<13;state^=state>>>17;state^=state<<5;return state>>>0}
    const sample=n=>floor(draw()*n/4294967296);
    for(let i=0;i<8;i++)draw();
    const [dx,dy]=shifts[shot][sample(shifts[shot].length)];
    const low=12+sample(34),high=low+38+sample(28),pixels=new Uint8Array(256);
    for(let y=0;y<16;y++)for(let u=0;u<16;u++){
      let a=u-dx,b=y-dy;
      for(let j=0;j<label;j++)[a,b]=[b,15-a]; // undo direction to test a right arrow
      const lit=(a>=2&&a<=8&&b>=6&&b<=9)||(a>=8&&a<=13&&b>=a-6&&b<22-a);
      const on=lit!==(draw()<644245094);
      pixels[rotated?u*16+15-y:y*16+u]=(on?high:low)+sample(25)-12;
    }
    return pixels;
  }
  function classify(pixels){
    let total=0;
    for(let i=0;i<256;i++)total+=pixels[i];
    const cut=floor(total/256),bits=new Uint8Array(256);
    for(let i=0;i<256;i++)bits[i]=pixels[i]>cut?10:0;
    const scores=[],poses=[];
    for(let label=0;label<5;label++){
      let distance=Infinity,best=-1;
      for(let j=0;j<9;j++){
        const start=(label*9+j)*256;
        let sum=0;
        for(let i=0;i<256;i++){
          const err=bits[i]-weights[start+i];
          sum+=err*err;
        }
        if(sum<distance){best=j;distance=sum}
      }
      scores.push(distance);poses.push(best);
    }
    return {scores,bits,cut,poses,pixels};
  }
  function world(w,rotated=false){
    const mask=w.reduce((b,x)=>b|(1<<x),0);
    const edges=Array.from({length:25},(_,x)=>moves.map(d=>{
      const y=x+d;
      return y<0||y>24||abs(y%5-x%5)>1||w.includes(y)?null:y;
    }));
    // Independent relaxation from the goal, used only by the environment.
    const distance=new Array(25).fill(Infinity);
    distance[24]=0;
    for(let pass=0;pass<25;pass++){
      let done=true;
      for(let x=23;x>=0;x--)if(!w.includes(x))for(const y of edges[x]){
        if(y!==null&&distance[y]+1<distance[x]){distance[x]=distance[y]+1;done=false}
      }
      if(done)break;
    }
    const label=x=>edges[x].findIndex(y=>y!==null&&distance[y]===distance[x]-1);
    const cache=new Map();
    function photo(x,s){
      const key=x*2+s;
      if(!cache.has(key))cache.set(key,classify(frame(mask,x,s,label(x),rotated)));
      return cache.get(key);
    }
    if(distance[0]>12)throw Error('这张地图不可用');
    return {w,rotated,edges,label,distance,cache,photo};
  }
  function choose(scores,out,prefix,energy,used,mode,params){
    const rank=[0,1,2,3,4].sort((a,b)=>scores[a]-scores[b]||a-b);
    const pred=rank[0],gap=scores[rank[1]]-scores[pred];
    const why=pred===4?'读成了石头':out[pred]===null?'方向被挡住':prefix.includes(out[pred])?'指向走过的格子':'';
    const x=prefix[prefix.length-1],lower=8-floor(x/5)-x%5,slack=energy-lower;
    const [threshold,reserve]=params;
    const pay=!used&&energy>=2&&(mode==='fixed'||(mode==='select'&&threshold>=0&&
      slack>=reserve&&(!!why||gap<threshold)));
    return {pay,action:why?null:pred,pred,why,gap,slack,lower,rank};
  }
  function remember(x,out,visits){
    const acts=[0,1,2,3].filter(j=>out[j]!==null);
    const key=16*x+acts.reduce((k,j)=>k|(1<<j),0);
    const row=D.q[key]||[0,0,0,0];
    return acts.sort((a,b)=>visits[25*x+out[a]]-visits[25*x+out[b]]||row[b]-row[a]||a-b)[0];
  }
  function run(env,mode,params=D.report.choice){
    if(!Object.hasOwnProperty.call(names,mode))throw Error('未知策略');
    const path=[0],seen=[],events=[],visits=new Uint8Array(625);
    let paid=-1;
    while(events.length<12&&path[path.length-1]!==24){
      const k=path.length-1,x=path[k],out=env.edges[x],memory=remember(x,out,visits);
      const fork=out.filter(y=>y!==null&&!path.includes(y)).length>=2;
      let pick=memory,first=null,read=null;
      const event=(kind,y)=>events.push({kind,k,x,y,energy:12-events.length,memory,first,read,fork,pick});
      if(mode==='oracle')pick=env.label(x);
      else if(mode!=='memory'&&fork){
        const watch=s=>{
          const image=env.photo(x,s);
          const advice=choose(image.scores,out,path,12-events.length,paid!==-1,mode,params);
          seen.push([k,s,advice.pred]);
          return {...advice,image,s};
        };
        first=read=watch(0);
        if(first.pay){
          paid=k;
          event('pay',x);
          read=watch(1);
        }
        if(read.action!==null)pick=read.action;
      }
      const y=out[pick];
      if(y===null)throw Error('越过障碍');
      event('move',y);
      visits[25*x+y]++;visits[25*y+x]++;
      path.push(y);
    }
    const win=path[path.length-1]===24;
    return {path,paid,seen,events,win,mode,params,spent:events.length,cost:events.length+(win?0:24)};
  }
  function metric(env,track){
    const {seen,paid,win,spent,cost,path}=track;
    let errors=0,final_errors=0;
    for(const [k,s,pred] of seen){
      if(pred===env.label(path[k]))continue;
      errors++;
      if(s||k!==paid)final_errors++;
    }
    return {wins:+win,energy:spent,cost,retakes:+(paid>=0),reads:seen.length,errors,final_errors};
  }
  function moment(track,t){
    if(t>=track.spent)return {done:true,energy:12-track.spent,position:track.path.length-1,x:track.path[track.path.length-1]};
    const index=floor(Math.max(0,t)),e=track.events[index],u=Math.max(0,t)-index;
    const dwell=e.read?.s ? .48 : e.read ? .35 : .06;
    const raw=e.kind==='pay'?0:Math.max(0,(u-dwell)/(1-dwell));
    return {...e,done:false,u,position:e.k+raw*raw*(3-2*raw)};
  }
  function compare(pairs){
    const parts=[8,10,12].map(distance=>({distance,n:0,gain:0,loss:0,both:0,neither:0}));
    const all={n:0,gain:0,loss:0,both:0,neither:0};
    for(const [a,b,d] of pairs){
      const group=parts[(d-8)/2],key=a?(b?'both':'gain'):(b?'loss':'neither');
      group[key]++;group.n++;all[key]++;all.n++;
    }
    return {...all,parts,...interval(parts)};
  }
  function interval(parts){
    let variance=0,sum=0,n=0;
    for(const g of parts){
      if(!g.n)continue;
      const diff=g.gain-g.loss;
      variance+=g.n*(g.gain+g.loss-diff*diff/g.n)/(g.n-1);
      n+=g.n;sum+=diff;
    }
    const delta=100*sum/n,margin=196*Math.sqrt(variance)/n;
    return {delta,low:delta-margin,high:delta+margin};
  }
  const template=(pred,pose)=>weights.slice((pred*9+pose)*256,(pred*9+pose+1)*256);
  globalThis.HeXing=Object.freeze({actions,names,frame,classify,world,choose,run,metric,moment,compare,interval,template});
})();
