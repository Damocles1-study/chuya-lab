;(()=>{
 'use strict'
 const $=id=>document.getElementById(id), say=(id,v)=>{$(id).textContent=v}
 const E=globalThis.Glow,stats=JSON.parse($('measurements').textContent)
 const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
 const field=$('field'), c=field.getContext('2d'), tmp=document.createElement('canvas')
 tmp.width=94;tmp.height=76
 const bg=tmp.getContext('2d'), raster=bg.createImageData(tmp.width,tmp.height)
 const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
 const fmt=(v,d=6)=>v.toFixed(d).replace('-0.'+'0'.repeat(d),'0.'+'0'.repeat(d))
 const fraction=(e,node)=>clamp((e.clientX-node.getBoundingClientRect().left)/node.getBoundingClientRect().width,0,1)
 function drag(node,fn){
  let id
  node.addEventListener('pointerdown',e=>{
   if(!e.isPrimary||e.button!==0)return
   node.setPointerCapture(e.pointerId);id=e.pointerId;fn(e)
  })
  node.addEventListener('pointermove',e=>{if(id===e.pointerId)fn(e)})
  for(const name of ['lostpointercapture','pointerup','pointercancel'])
   node.addEventListener(name,e=>{if(id===e.pointerId)id=undefined})
 }
 const X=104,Y=45,W=775,H=535
 const xy=(x,y)=>[X+x*W,Y+(1-y)*H]
 function circle(x,y,r,fill,stroke,width=1){
  c.beginPath();c.arc(x,y,r,0,Math.PI*2)
  if(fill){c.fillStyle=fill;c.fill()}
  if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke()}
 }
 function line(ctx,x,y,u,v,color,w=1){
  ctx.beginPath();ctx.lineWidth=w;ctx.strokeStyle=color;ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke()
 }
 function glow(x,y,r,brightness,color){
  const a=c.createRadialGradient(x,y,1,x,y,r)
  a.addColorStop(0,'rgba('+color+','+(.11+brightness*.55)+')')
  a.addColorStop(1,'rgba('+color+',0)')
  circle(x,y,r,a)
 }
 // The field is one continuous classifier. Each contour segment interpolates
 // neighboring network outputs. The marks and the cursor use exact outputs.
 let nebs=1701
 const rand=()=>{nebs=(Math.imul(nebs,1664525)+1013904223)>>>0;return nebs/4294967296}
 const strokes=Array.from({length:480},()=>[rand(),rand(),rand(),rand()])
 let imageFor=null,levels=[]
 const cache=document.createElement('canvas');cache.width=960;cache.height=680
 function paintField(frame){
  const p=frame.p,cols=tmp.width,rows=tmp.height
  c.fillStyle='#151b39';c.fillRect(0,0,960,680)
  if(imageFor!==frame){
   const a=raster.data
   levels=new Float32Array(cols*rows)
   for(let j=0,k=0;j<rows;j++)for(let i=0;i<cols;i++,k++){
    const score=E.forward(p,i/(cols-1),1-j/(rows-1))
    levels[k]=score
    const v=score*2-1,s=Math.abs(v),z=k*4
    a[z]=32+s*(v>0?176:84);a[z+1]=53+s*(v>0?79:20);a[z+2]=107+s*(v>0?-52:115);a[z+3]=255
   }
   bg.putImageData(raster,0,0)
   c.save();c.beginPath();c.rect(X,Y,W,H);c.clip();c.drawImage(tmp,X,Y,W,H)
   c.lineCap='round'
   for(const [u,v,q,f] of strokes){
    const x=X+u*W,y=Y+v*H,off=(3+q*18)*(1-v*.35)
    const phase=3.1*u+5*v+q*.05
    c.beginPath();c.lineWidth=1+3*f;c.strokeStyle=f>.6?'#dbc6ff1e':'#98cbff26'
    c.moveTo(x,y);c.quadraticCurveTo(x+off*.46,y+3*Math.cos(phase),x+off,y+4*Math.sin(phase));c.stroke()
   }
   for(let i=1;i<10;i++){
    line(c,X,Y+i*H/10,X+W,Y+i*H/10,'#d1d5f018',1)
    line(c,X+i*W/10,Y,X+i*W/10,Y+H,'#d1d5f018',1)
   }
   const points=[[0,0],[1,0],[1,1],[0,1]]
   const gaps=[0,1,cols+1,cols]
   c.beginPath()
   for(let v=0;v<rows-1;v++)for(let u=0;u<cols-1;u++){
    const k=v*cols+u
    let start=true
    for(let j=0;j<4;j++){
     const next=(j+1)%4,l=levels[k+gaps[j]],r=levels[k+gaps[next]]
     if((l>.5)===(r>.5))continue
     const t=(.5-l)/(r-l),x=X+W*(u+points[j][0]*(1-t)+points[next][0]*t)/(cols-1)
     const y=Y+H*(v+points[j][1]*(1-t)+points[next][1]*t)/(rows-1)
     if(start)c.moveTo(x,y);else c.lineTo(x,y)
     start=!start
    }
   }
   c.lineWidth=4;c.strokeStyle='#c8ffe3';c.stroke()
   c.setLineDash([8,11])
   line(c,X+W/2,Y,X+W/2,Y+H,'#fff8e8b8',2)
   line(c,X,Y+H/2,X+W,Y+H/2,'#fff8e8b8',2)
   c.restore()
   c.strokeStyle='#b7c3d75e';c.lineWidth=1;c.strokeRect(X,Y,W,H)
   c.fillStyle='#c7c5d9';c.font='24px -apple-system, sans-serif';c.textAlign='center'
   for(const v of [0,25,50,75,100]){
    c.fillText(v+'',X+W*v/100,Y+H+42)
    c.fillText(v+'',X-42,Y+H*(1-v/100)+8)
   }
   c.font='25px -apple-system, sans-serif';c.fillText('左灯亮度  %   →',X+W/2,662)
   c.save();c.translate(25,Y+H/2);c.rotate(-Math.PI/2);c.fillText('右灯亮度  %   →',0,0);c.restore()
   for(const [a,b,t] of E.examples(extra)){
    const [x,y]=xy(a,b)
    circle(x,y,14,'#10182be8','#d3defb',4)
    if(E.decide(E.forward(p,a,b))===t)circle(x,y,5,'#baf4d8')
   }
   if($('mistakes').checked)for(const [a,b] of E.test(p).misses){
    const [x,y]=xy(a/100,b/100)
    for(const q of [1,-1]){
     line(c,x-5,y-5*q,x+5,y+5*q,'#1a152dbd',5)
     line(c,x-5,y-5*q,x+5,y+5*q,'#ffddcd',2.4)
    }
   }
   cache.getContext('2d').drawImage(field,0,0);imageFor=frame
  }else c.drawImage(cache,0,0)
  probe(frame)
 }
 function probe(frame){
  const a=+$('left').value,b=+$('right').value
  const [x,y]=xy(a/100,b/100),score=E.forward(frame.p,a/100,b/100),guess=E.decide(score),answer=E.target(a/100,b/100)
  // A neutral cursor locates the inputs. Only the prediction inherits the class colour.
  line(c,x,Y+H,x,y,'#ffffff99',1.8);line(c,X,y,x,y,'#ffffff99',1.8)
  glow(x,y,64,.88,'230,240,255')
  circle(x,y,21,'#10132bd9','#10132bcc',9);circle(x,y,21,null,'#ffffff',4.5)
  circle(x,y,6,'#ffffff')
  for(const [i,r] of [a,b].entries()){
   const u=i?919:X+W*(a/100),v=i?Y+H*(1-b/100):Y+H+4
   if(Math.hypot(u-x,v-y)<34)continue
   glow(u,v,37,r/100,'220,236,255')
   circle(u,v,10,'hsl(218,68%,'+(19+r*.78)+'%)','#e1ecff',2)
  }
  // The hanging lamps track the same inputs as the crosshair, including the 50% boundary.
  for(const [id,value] of [['leftLight',a],['rightLight',b]])
   $(id).setAttribute('opacity',value < 50 ? value/230 : .5+value/200)
  say('leftV',a+'%');say('rightV',b+'%')
  const correct=guess===answer,prediction=guess?'猜出发':'猜留下',points='分数 '+fmt(score,3)
  const result=correct?'猜对了':answer?'应该出发':'应该留下'
  $('verdict').dataset.prediction=guess?'go':'stay'
  say('prediction',prediction);say('scoreText',points)
  say('matchSign',correct?'✓':'×');say('answerText',result)
  field.setAttribute('aria-label','横轴左灯 '+a+'%，纵轴右灯 '+b+'%。'+prediction+'，'+points+'，'+result)
 }
 function plot(){
  const pen=$('curve').getContext('2d'),pad=6,U=828,V=100
  pen.clearRect(0,0,840,115)
  const y=f=>pad+V*(1-f.loss/lossMax),x=i=>pad+U*i/limit
  line(pen,pad,106,U+pad,106,'#41444e',2)
  pen.beginPath()
  for(const f of frames)pen.lineTo(x(f.epoch),y(f))
  pen.strokeStyle='#737da7';pen.lineWidth=3;pen.stroke()
  pen.beginPath()
  for(let i=0;i<=step;i++)pen.lineTo(x(i),y(frames[i]))
  pen.strokeStyle='#96d7ff';pen.lineWidth=4;pen.stroke()
  const u=x(step),v=y(frames[step])
  pen.lineTo(u,106);pen.lineTo(pad,106);pen.closePath();pen.fillStyle='#5688ff42';pen.fill()
  line(pen,u,4,u,110,'#e6d0a555',2);pen.beginPath();pen.arc(u,v,6,0,Math.PI*2);pen.fillStyle='#ffd78d';pen.fill()
 }
 function startPlot(evt){
  stop()
  jump(Math.round(limit*clamp((fraction(evt,$('curve'))*840-6)/828,0,1)))
 }
 drag($('curve'),startPlot)
 let frames=[],step=0,limit=240,rate=.6,seed=17,extra=false,mode='hidden',lossMax,miss=0,playing=0
 function hint(f){
  if(rate===0)return '步长是 0。即使梯度不为零，连接也不会变化。把学习率拖回 0.6。'
  if(mode==='zero')return '损失卡在约 0.693。点开下方的梯度表，检查哪一项把乘积变成了 0。'
  if(mode==='line')return '对角点要求同一个答案。试着在纸上画一条直线把它们隔开。'
  if(step===0)return '从「开始训练」出发。看薄荷色的模型分界线如何移动，再和虚线比较。'
  if(step===limit&&limit===240&&extra&&seed===17&&rate===.6)return '现在补样例反而更差。先保留这组权重，点「再练 260 步」，看 459 步附近。'
  if(f.correct===4)return '四角已经全对，网格还错 '+(100-f.grid)+' 个。找个错点，把亮度拖过虚线，看它何时改口。'
  if(step===limit)return '到终点仍漏掉 '+(4-f.correct)+' 个角。换一组初值或多练一会儿，再比较。'
  return '每步都把所有训练样例再看一遍。你可以随时暂停，试着自己算下一步。'
 }
 function feedback(text='',wrong=false){say('feedback',text);$('feedback').dataset.wrong=String(+wrong)}
 function arithmetic(){
  const frame=frames[step],k=+$('weight').value,w=frame.p[k],g=frame.g[k]
  const gtext=g<0?'('+fmt(g)+')':fmt(g)
  say('expr',fmt(w)+' − '+fmt(rate,2)+' × '+gtext)
  $('guess').value='';$('take').disabled=true
  feedback(step===limit?'已到最后一步。可以验算再走一步的理论值，或把滑杆退回前一步。':'')
  if($('gradientRows').closest('details').open)rows()
 }
 function rows(){
  const f=frames[step],k=+$('weight').value,p=f.p,group=E.examples(extra),host=$('gradientRows')
  say('derivCaption','第 '+step+' 步 · '+E.labels(mode)[k]+' 的每个样例贡献')
  host.replaceChildren()
  let sum=0
  for(const [j,[a,b,t]] of group.entries()){
   const x=2*a-1,y=2*b-1,v=f.observed[j],d=v-t
   const h=n=>Math.tanh(x*p[3*n]+y*p[3*n+1]+p[3*n+2])
   const unit=Math.floor(k/3)
   const factor=p.length===3?[x,y,1][k]:k===12?1:k>=9?h(k-9):p[9+unit]*(1-h(unit)**2)*[x,y,1][k%3]
   const deriv=d*factor;sum+=deriv
   const r=document.createElement('tr')
   for(const text of [a*100+' / '+b*100,t,fmt(v,5),fmt(d,5),fmt(deriv)]){
    const cell=document.createElement('td');cell.textContent=text;r.append(cell)
   }
   host.append(r)
  }
  if(Math.abs(sum/group.length-f.g[k])>1e-11)throw Error('梯度复算不符')
  say('mean','总计 '+fmt(sum)+' ÷ '+group.length+' ≈ '+fmt(f.g[k])+'。实际更新前保留全部小数。')
 }
 function evaluate(reveal){
  stop()
  const f=frames[step],k=+$('weight').value,w=f.p[k],g=f.g[k],want=w-rate*g
  const input=$('guess').value.trim().replace('−','-')
  const ok=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(input)&&Math.abs(Number(input)-want)<=.0001
  if(!ok&&!reveal){
   feedback(!input?'先填一个小数，或点「逐项看」。':g*rate===0?'这一次变化量是零，权重保持原值。':'再试一次。梯度为'+(g>0?'正，应该减小。':'负，应该增大。')+'保留至少 4 位小数。',true)
   $('take').disabled=true
   return
  }
  const label=reveal?'逐项计算。':'算对了。'
  feedback(label+'变化量是 '+fmt(-rate*g)+'，新权重是 '+fmt(want)+'。其他连接用同一批旧权重同时更新。')
  if(reveal)$('gradientRows').closest('details').open=true
  $('take').disabled=step===limit
 }
 function buttonState(){
  say('train',playing?'暂停':step===limit?'再看一遍':step?'继续训练':'开始训练')
  $('train').setAttribute('aria-pressed',String(!!playing))
  $('before').disabled=!step;$('after').disabled=step===limit
  $('extend').hidden=limit!==240
 }
 function stop(){
  if(playing)cancelAnimationFrame(playing)
  playing=0;buttonState()
 }
 function jump(n){
  step=clamp(Math.round(n),0,limit);miss=0
  const f=frames[step]
  say('corner',f.correct+' / 4');say('holdout',f.grid+' / 100');say('bce',fmt(f.loss,4))
  $('clock').value=step;say('epoch','第 '+step+' 步')
  $('clock').setAttribute('aria-valuetext','第 '+step+' 步，损失 '+fmt(f.loss,4)+'，网格答对 '+f.grid+' 点')
  $('curve').setAttribute('aria-label','平均二元交叉熵从 '+fmt(frames[0].loss,4)+' 变化为 '+fmt(f.loss,4))
  $('nextMiss').disabled=f.grid===100
  paintField(f);plot();buttonState();say('find',hint(f));arithmetic()
 }
 function toggle(){
  if(playing)return stop()
  if(step===limit)jump(0)
  const since=performance.now(),begin=step
  const tick=now=>{
   if(document.hidden)return stop()
   const n=Math.min(limit,begin+Math.floor((now-since)/(reduced()?105:32)))
   if(n>step)jump(n)
   if(step>=limit)return stop()
   playing=requestAnimationFrame(tick)
  }
  playing=requestAnimationFrame(tick);buttonState()
 }
 function compute(n=step){
  stop()
  const next=$('architecture').value
  rate=+$('eta').value;extra=$('extra').checked
  if($('seed').value&&$('seed').validity.valid)seed=+$('seed').value
  $('seed').disabled=next==='zero'
  $('seed').value=seed
  if(next!==mode||!$('weight').options.length){
   $('weight').replaceChildren()
   for(const [i,label] of E.labels(next).entries()){
    const option=document.createElement('option')
    option.textContent=label;option.value=i;$('weight').append(option)
   }
  }
  mode=next;say('rate',fmt(rate,2));say('last',limit);$('clock').max=limit
  frames=E.train(mode,rate,limit,seed,extra)
  imageFor=null;lossMax=Math.max(.1,...frames.map(f=>f.loss))
  jump(n)
 }
 function experiment(init,more=false,preset='hidden',n=240){
  limit=240;$('architecture').value=preset;$('seed').value=init
  $('eta').value=.6;$('extra').checked=more
  compute(n);$('glowLab').scrollIntoView({block:'start'})
  $('train').focus({preventScroll:true})
 }
 $('train').onclick=toggle
 $('before').onclick=()=>{stop();jump(step-1)}
 $('after').onclick=()=>{stop();jump(step+1)}
 $('end').onclick=()=>{stop();jump(limit)}
 $('extend').onclick=()=>{stop();const again=step===limit;limit=500;compute();if(again)toggle()}
 $('clock').oninput=()=>{stop();jump(+$('clock').value)}
 for(const id of ['extra','seed','architecture'])$(id).onchange=()=>compute()
 $('eta').oninput=()=>compute()
 $('mistakes').onchange=()=>{imageFor=null;paintField(frames[step])}
 for(const id of ['left','right'])$(id).oninput=()=>paintField(frames[step])
 function place(a,b){
  $('left').value=clamp(Math.round(a),0,100);$('right').value=clamp(Math.round(b),0,100)
  paintField(frames[step])
 }
 drag(field,e=>{
  const box=field.getBoundingClientRect()
  place((fraction(e,field)*960-X)/W*100,(1-((e.clientY-box.top)/box.height*680-Y)/H)*100)
 })
 field.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return
  const dirs={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]},k=e.shiftKey?10:1
  if(e.key===' '){e.preventDefault();if(!e.repeat)toggle()}
  if(!Object.prototype.hasOwnProperty.call(dirs,e.key))return
  e.preventDefault()
  place(+$('left').value+k*dirs[e.key][0],+$('right').value+k*dirs[e.key][1])
 })
 $('nextMiss').onclick=()=>{
  stop()
  const faults=E.test(frames[step].p).misses
  if(faults.length)place(...faults[miss++%faults.length])
 }
 $('restart').onclick=()=>{$('mistakes').checked=true;experiment(17,false,'hidden',0);place(35,85)}
 $('freeze').onclick=()=>{stop();$('guess').focus()}
 $('weight').onchange=()=>{stop();arithmetic()}
 $('gradientRows').closest('details').addEventListener('toggle',e=>{if(e.target.open)rows()})
 $('guess').onfocus=stop
 $('guess').oninput=()=>{feedback();$('take').disabled=true}
 $('guess').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();evaluate(false)}}
 $('check').onclick=()=>evaluate(false)
 $('revealW').onclick=()=>evaluate(true)
 $('take').onclick=()=>{
  if($('take').disabled)return
  const result=frames[step+1].p[+$('weight').value]
  jump(step+1);feedback('现在是第 '+step+' 步，权重已更新为 '+fmt(result)+'。上式计算接下来的一步。')
 }
 $('lineTrial').onclick=()=>experiment(17,false,'line',20)
 $('zeroTrial').onclick=()=>experiment(17,false,'zero')
 function survey(n){
  const ctx=$('seeds').getContext('2d')
  ctx.clearRect(0,0,1280,280)
  ctx.lineCap='round'
  const baseline=169
  line(ctx,2,baseline,1278,baseline,'#555267',2)
  for(const [i,pair] of stats.runs.entries()){
   const x=i*5+2.5,diff=pair[1][1]-pair[0][1]
   line(ctx,x,baseline,x,baseline-(diff||.4)*3.6,diff<0?'#ffb192':diff>0?'#8cd9bc':'#bcabf4',3.3)
  }
  const x=n*5-2.5
  line(ctx,x,4,x,258,'#fff0c8',4)
  ctx.font='24px -apple-system,sans-serif';ctx.fillStyle='#bfbccc';ctx.textAlign='left';ctx.fillText('1',2,276)
  ctx.textAlign='right';ctx.fillText('256',1278,276)
  ctx.textAlign='center';ctx.fillStyle='#f8d49d'
  ctx.fillText(n+'',clamp(x,68,1194),273)
  $('point').value=n;say('which',n)
  const [a,b]=stats.runs[n-1]
  say('pair','第 '+n+' 组 · 四个角答对 '+a[0]+' → '+b[0]+' 个，网格答对 '+a[1]+' → '+b[1]+' 个。')
 }
 say('pairs','向上 '+stats.improved+' 组，持平 '+stats.unchanged+' 组，向下 '+stats.worse+' 组。')
 say('avgs','每组平均答对 '+stats.sums.map(v=>fmt(v/256,2)).join(' → ')+' 个点。')
 $('point').oninput=()=>survey(+$('point').value)
 drag($('seeds'),e=>survey(clamp(Math.floor(fraction(e,$('seeds'))*256)+1,1,256)))
 for(const [id,n] of [['dropA',9],['dropB',17],['success',31]])$(id).onclick=()=>survey(n)
 $('load4').onclick=()=>experiment(+$('point').value)
 $('load12').onclick=()=>experiment(+$('point').value,true)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
 window.addEventListener('pagehide',stop)
 survey(17);compute(0)
})()
