(() => {
  'use strict';
  const E=globalThis.SproutEngine,D=globalThis.SproutData,S=globalThis.SproutScene;
  if(!E||!D||!S) return;
  const $=id=>document.getElementById(id), put=(id,s)=>S.txt($(id),s);
  const directions=['右','下','左','上'], modes={reverse:'倒着教',forward:'顺着教',shuffle:'打乱教'};
  const fmt=(x,n=2)=> (Math.abs(x)<.5*10**-n?0:x).toFixed(n).replace('-','−');
  const trained=D.history[D.history.length-1].q;
  const board=S.scene($('map')), media=matchMedia('(prefers-reduced-motion: reduce)');
  $('still').checked=media.matches;
  const reduced=()=>$('still').checked;
  const standard='q + a * (r + g * v - q)';
  let course=E.example.slice(),kind='reverse',fn=E.rule,source='',draft=null,sim=null;
  let lastSettings={},warm=true,lead=2,walkAt=0,full=[],shadow=[],rows=[],lastEvent='';
  const bars=directions.map((dir,i)=>{
    const line=document.createElement('div'), label=document.createElement('span'), strip=document.createElement('span');
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'), numbers=document.createElement('span');
    strip.className='track';numbers.className='numbers';svg.setAttribute('aria-hidden','true');
    const bar=S.piece(svg,'rect',{height:8,y:3,rx:3});
    S.piece(svg,'line',{x1:'50%',x2:'50%',y1:1,y2:13,stroke:'#b2adbf'});
    const pin=S.piece(svg,'line',{y1:0,y2:14,stroke:'#f4d495','stroke-width':2.5});
    strip.append(svg);line.append(label,strip,numbers);$('scores').append(line);
    return {line,label,bar,pin,numbers,i,dir};
  });
  function scores(){
    const scale=45/Math.max(3,...sim.first.map(Math.abs),...sim.last.map(Math.abs)),winner=sim.after[1];
    for(const {line,label,bar,pin,numbers,i,dir} of bars) {
      const a=sim.first[i],b=sim.last[i],on=E.exits(6,E.stones)[i]===winner;
      line.className='score'+(on?' hot':'');
      S.txt(label,(on?'选 ':'　 ')+dir);
      S.txt(numbers,fmt(a)+' → '+fmt(b));
      S.attrs(bar,{x:(50+Math.min(b,0)*scale)+'%',width:Math.abs(b)*scale+'%',fill:on?'#8cd8ff':'#9b86e3'});
      S.attrs(pin,{x1:(50+a*scale)+'%',x2:(50+a*scale)+'%'});
    }
  }
  function ledger(){
    $('rows').replaceChildren();
    rows=sim.trace.map((d,j)=>{
      const tr=document.createElement('tr');
      for(const v of [j+1,d.x+'→'+d.y,fmt(d.old),d.r,fmt(d.v),fmt(d.target),fmt(d.z)]){
        const td=document.createElement('td');td.textContent=v;tr.append(td);
      }
      $('rows').append(tr);return tr;
    });
    put('course','示范路线为 '+course.join(' → ')+'。'+modes[kind]+'，共更新 '+sim.trace.length+' 次。格号从左上 0 逐行到右下 24，8 和 12 是石头。'+
      (warm?'沿用原实验第 1,024 局的表。':'初始分全为 0。')+'两次试走都固定从 6 出发，最多再走 20 步。');
    put('journeys','教之前　'+sim.before.join(' → ')+'。教之后　'+sim.after.join(' → ')+'。');
  }
  function render(time,running,quiet){
    if(!sim)return;
    const n=sim.trace.length, at=time-walkAt, phase=time-lead;
    const moving=Math.max(0,at), reviewing=phase>=0 && at<0;
    const k=reviewing?Math.floor(phase):-1, d=sim.trace[k];
    const showIntro=warm && time<lead;
    const progress=showIntro?4+time:(warm?4:0)+moving;
    const flash=reviewing?{x:d.x,y:d.y,f:reduced()?1:phase-k}:null;
    const done=sim.trace.slice(0,Math.floor(S.clamp(phase,0,n))).map(v=>v.x);
    $('map').classList.toggle('canDraw',time===0 && !running && +$('zoom').value===100);
    board.draw({w:E.stones,path:showIntro?[0,1,2,7,6,7,6]:full,t:progress,
      shadow:at>0?shadow:null,otherTime:moving,lesson:course,flash,zoom:+$('zoom').value,past:done});
    const key=showIntro?'intro'+Math.floor(time):reviewing?'learn'+k:'walk'+Math.floor(moving);
    if(key===lastEvent && quiet)return;
    lastEvent=key;
    let heading,story,description;
    if(showIntro){
      heading='第 '+(4+Math.floor(time))+' 步 · 原来的走法';
      story='小芽在 6 号格更想向右。先看它走个来回，再看金色的光怎样把奖励带回岔路口。';
      description='向右 '+fmt(sim.first[0])+'，向下 '+fmt(sim.first[1])+'。分数越高越想走。也可直接从小芽身上拖出新路。';
    } else if(reviewing){
      heading='复习 '+(k+1)+' / '+n+' · '+d.x+' → '+d.y;
      story='看 '+d.x+' 号格向'+directions[d.i]+'的分数。'+(d.y===24?'这一脚踩到太阳，得 12 分，后面没有路要走了。':'走一步扣 1 分，'+d.y+' 号格下一步最高能拿 '+fmt(d.v)+' 分。');
      description='目标 '+fmt(d.target)+'　·　'+(fn===E.rule?'标准算式':'我的算式')+'把 '+fmt(d.old)+' 改到 '+fmt(d.z)+'。光点从下一格回到改分的那一格。';
    } else {
      const j=Math.floor(moving), here=sim.after[j], end=j===sim.after.length-1;
      heading='试走 '+j+' / 20 步 · '+here+' 号格';
      story=end?(here===24?'到太阳了。把学习率调小一些，找出小芽开始走回头路的位置。':'20 步用完。改过一个出口的分数，也可能在下一个路口重新陷进循环。'):
        '从 6 号格开始，分数已经固定。小芽只选当前最高分，紫色虚圈按原来的分数走。';
      description='试走到 '+here+' 号格。'+(end?'本次试走结束，可以倒拖回任意一步。':'下一步去 '+sim.after[j+1]+' 号格。')+' 旧走法同时在 '+sim.before[Math.min(j,sim.before.length-1)]+' 号格。';
    }
    put('moment',heading);put('story',story);put('readout',description);
    $('time').setAttribute('aria-valuetext',heading);
    if(!quiet)put('activity',heading+'。'+description);
    rows.forEach((el,j)=>el.classList.toggle('current',k===j));
  }
  const scanKinds=['reverse','forward','shuffle'];
  const scanColors=['#8cd8ff','#f4d395','#c0acff'],scanDashes=['none','7 4','2 4'];
  // Only the value cursor changes when alpha changes. Reuse the computed sweep until another input changes.
  let cache=null;
  function sweep(table,options){
    const i=E.exits(6,E.stones).indexOf(course[1]),rival=Math.max(...sim.first.filter((_,j)=>j!==i));
    const area=$('sweep'), W=520,H=160,X=47,Y=10,right=W-10,bottom=H-27;
    const x=n=>X+n/100*(right-X);
    const key=[warm,source,course.join(),options.gamma].join('|');
    if(cache?.key!==key){
      const all=scanKinds.map(mode=>Array.from({length:101},(_,n)=>{
        try{
          const t=E.trial(table,course,{...options,mode,alpha:n/100});
          return {z:t.last[i],won:E.won(t.after),steps:t.after.length-1};
        }catch{return null}
      }));
      const vals=all.flat().filter(Boolean).map(v=>v.z);
      const high=Math.max(.5,rival,...vals),low=Math.min(-.5,rival,...vals);
      const y=z=>bottom-(z-low)/(high-low)*(bottom-Y);
      area.replaceChildren();
      const axis=(x,y,label,anchor='end')=>S.piece(area,'text',{x,y,'text-anchor':anchor,fill:'#bcb7cc','font-size':13,'font-family':'Menlo,Consolas,monospace'},label);
      for(const v of [high,low]){
        S.piece(area,'line',{x1:X,x2:right,y1:y(v),y2:y(v),stroke:'#424255'});
        axis(X-6,y(v)+4,fmt(v,1));
      }
      for(let n of [0,25,50,75,100])axis(x(n),155,fmt(n/100),n===100?'end':'middle');
      S.piece(area,'line',{x1:X,x2:right,y1:y(rival),y2:y(rival),stroke:'#c5c8d3','stroke-dasharray':'10 4 2 4',opacity:.72});
      for(const [j,series] of all.entries()){
        let d='',part=false;
        series.forEach((p,k)=>{
          if(!p){part=false;return}
          d+=(part?'L':'M')+x(k)+' '+y(p.z);part=true;
        });
        S.piece(area,'path',{d,fill:'none',stroke:scanColors[j],'stroke-width':2.5,'stroke-dasharray':scanDashes[j],'stroke-linecap':'round'});
      }
      const cursor=S.piece(area,'line',{y1:Y-4,y2:bottom+4,stroke:'#f0ebff','stroke-width':1.4});
      $('compareRows').replaceChildren();
      const rows=all.map((series,j)=>{
        const point=S.piece(area,'circle',{r:4.2,fill:scanColors[j],stroke:'#14141a','stroke-width':1.6});
        const tr=document.createElement('tr'),cells=Array.from({length:4},()=>document.createElement('td'));
        const line=document.createElementNS('http://www.w3.org/2000/svg','svg');
        line.setAttribute('aria-hidden','true');
        S.piece(line,'line',{x1:1,x2:24,y1:5,y2:5,stroke:scanColors[j],'stroke-width':2.5,'stroke-dasharray':scanDashes[j]});
        const label=document.createElement('span');
        label.textContent=modes[scanKinds[j]];
        cells[0].append(line,label);
        const first=series.findIndex(p=>p?.won);
        cells[3].textContent=first<0?'未到':fmt(first/100);
        tr.append(...cells);$('compareRows').append(tr);
        return {tr,cells,point};
      });
      put('axisNote','纵轴看 6 号格向'+directions[i]+'的分数。灰线是其他出口的最高分 '+fmt(rival)+'。');
      const errors=303-vals.length;
      put('scanNote',errors?'算式在 '+errors+' 个试点出错，曲线断开，只统计可计算的点。':'每个点都从同一张表开始，教完后再从 6 号格试走 20 步。');
      cache={key,all,rows,cursor,y};
    }
    const n=+$('alpha').value;
    $('scanRate').value=n;put('currentRate',fmt(n/100));
    const match=warm && fn===E.rule && options.gamma===.9 && course.join()===E.example.join();
    put('orderCount','双机历史对照　α = '+fmt(n/100)+' 时，'+D.replay.counts[n]+' / '+D.replay.total+
      ' 种顺序走通两石图。'+(match?'把同一段 6 步示范的排列全部算了一遍。':'此处只跟随学习率，仍用默认 6 步、原表、标准公式和 0.9 折扣。'));
    put('scanCaption','学习率 '+fmt(n/100)+'，折扣 '+fmt(options.gamma)+'，'+(warm?'沿用旧表':'从零开始'));
    S.attrs(cache.cursor,{x1:x(n),x2:x(n)});
    cache.rows.forEach(({tr,cells,point},j)=>{
      const item=cache.all[j][n];
      tr.classList.toggle('current',kind===scanKinds[j]);
      S.attrs(point,{cx:x(n),cy:item?cache.y(item.z):0,visibility:item?'visible':'hidden'});
      cells[1].textContent=item?fmt(item.z):'算式出错';
      cells[2].textContent=item?item.won?item.steps+' 步':'未到':'—';
    });
  }
  function changeRate(n){
    $('alpha').value=n;
    if(!rebuild('keep'))$('scanRate').value=$('alpha').value;
  }
  $('scanRate').oninput=()=>changeRate($('scanRate').value);
  function probe(e){
    const svg=$('sweep'),p=svg.createSVGPoint(),ctm=svg.getScreenCTM();
    if(!ctm)return;
    p.x=e.clientX;p.y=e.clientY;
    const n=S.clamp(Math.round((p.matrixTransform(ctm.inverse()).x-47)*100/463),0,100);
    if(n!==+$('alpha').value && !draft)changeRate(n);
  }
  let sweeping=null;
  $('sweep').onpointerdown=e=>{
    if(e.isPrimary && e.button===0 && !draft){sweeping=e.pointerId;$('sweep').setPointerCapture(sweeping);probe(e)}
  };
  $('sweep').onpointermove=e=>{if(sweeping===e.pointerId)probe(e)};
  $('sweep').onlostpointercapture=()=>{sweeping=null};
  $('openLedger').onclick=()=>{$('ledger').open=true};
  const player=S.clock({slider:$('time'),button:$('play'),interval:()=>810/Number($('speed').value),
    reduce:reduced,update:render,playing:(running,end)=>{
      put('playText',running?'暂停':end?'重播':'播放');
      $('playPic').setAttribute('href',running?'#pauseIcon':'#playIcon');
    }});
  function params(){return {alpha:+$('alpha').value/100,gamma:+$('gamma').value/100,mode:kind,fn}}
  function rebuild(position='start'){
    if(draft)leavePen();
    const table=$('start').value==='warm'?trained:{}, options=params();
    let next;
    try { next=E.trial(table,course,options) }
    catch(error) {
      for(const [id,v] of Object.entries(lastSettings))$(id).value=v;
      put('activeRule',error.message+' 保留了上一组有效输入。');$('activeRule').hidden=false;
      return false;
    }
    const previous=player.time, oldWalk=walkAt;
    sim=next;warm=table===trained;lead=warm?2:0;walkAt=lead+sim.trace.length;
    full=warm?[0,1,2,7,...sim.after]:sim.after; shadow=sim.before;
    lastSettings={alpha:$('alpha').value,gamma:$('gamma').value,start:$('start').value};
    put('a',fmt(options.alpha));put('g',fmt(options.gamma));
    put('cue',(kind==='reverse'?'从太阳往回改分。':kind==='forward'?'依次从岔路口往前改分。':'用固定顺序洗牌，每一步只算一次。')+
      (warm?'原训练每次只改 10%，这里可自由调整。':'全零表也从 6 号格开始，先学这段路。'));
    for(const button of document.querySelectorAll('[data-order]'))button.setAttribute('aria-pressed',String(button.dataset.order===kind));
    const arrived=E.won(sim.after);
    put('outcome','教完先向'+directions[E.exits(6,E.stones).indexOf(sim.after[1])]+'，'+(arrived?'从 6 号格共走 '+(sim.after.length-1)+' 步到太阳。':'20 步内没到太阳。'));
    $('activeRule').hidden=fn===E.rule;
    if(fn!==E.rule) put('activeRule','正在用我的算式　'+source);
    scores();ledger();sweep(table,options);
    const pair=E.stats(E.evaluate(D.test,table,sim.q));
    put('delta','原来 '+pair.old+' / 32　→　现在 '+pair.now+' / 32');
    put('impact','同一批旧留出图，新增 '+pair.gains+' 张，丢掉 '+pair.losses+' 张。两次只改了这段示范触及的分数。');
    const target=position==='keep'?(previous>=oldWalk?walkAt+previous-oldWalk:previous):position==='review'?lead:0;
    player.set(walkAt+sim.after.length-1,target);
    document.dispatchEvent(new CustomEvent('sprout-table'));
    return true;
  }
  for(const id of ['alpha','gamma'])$(id).addEventListener('input',()=>rebuild('keep'));
  $('start').onchange=()=>rebuild();
  document.querySelectorAll('[data-order]').forEach(button=>button.onclick=()=>{
    const old=kind;kind=button.dataset.order;
    if(!rebuild('review'))kind=old;
  });
  $('prev').onclick=()=>player.step(-1);
  $('next').onclick=()=>player.step(1);
  $('speed').onchange=()=>player.retime();
  $('zoom').oninput=()=>{put('magnify',$('zoom').value+'%');if(!draft)player.refresh()};
  function motion(){
    S.pause();
    if(!draft)player.seek(player.time);
    document.dispatchEvent(new CustomEvent('sprout-motion'));
  }
  $('still').onchange=motion;
  media.addEventListener?.('change',e=>{$('still').checked=e.matches;motion()});
  $('reset').onclick=()=>{
    fn=E.rule;kind='reverse';course=E.example.slice();source='';
    $('alpha').value=100;$('gamma').value=90;$('zoom').value=100;$('speed').value='1';$('start').value='warm';
    put('magnify','100%');put('testFormula','已恢复标准公式，输入框中仍可保留你的草稿。');rebuild();
  };
  function showPen(msg='') {
    const x=draft[draft.length-1];
    board.draw({w:E.stones,path:draft,t:draft.length-1,past:draft,drawMode:true});
    put('moment','画到 '+x+' 号格 · '+(draft.length-1)+' 步');
    put('drawTip',msg || (x===24?'画到太阳了。确认后按你选的顺序复习。':'拖动或按方向键，从 6 画到 24。退回上一格可擦掉。'));
    put('story','自己示范一条能到太阳的路。只走横竖相邻的格，不重复经过同一格。分数暂时按上一条路线计算，确认后更新。');
    $('teach').disabled=x!==24;$('undo').disabled=draft.length<2;
  }
  function penState(enabled) {
    $('drawTip').hidden=$('pen').hidden=!enabled;
    $('mapDesc').hidden=$('transport').hidden=enabled;
    $('map').classList.toggle('drawing',enabled);
    $('map').setAttribute('aria-describedby',enabled?'drawTip':'mapDesc');
    $('map').setAttribute('aria-label',enabled?'手绘路线，方向键画路，退格键擦除，到达 24 后按回车，Esc 取消。':'两石地图。聚焦后用空格播放，左右单步，按加减号缩放。');
    for(const el of document.querySelectorAll('#desk .panel button, #desk .panel input, #desk .panel select, #zoom, #scanRate, #use, #normal'))el.disabled=enabled;
  }
  function leavePen(){draft=null;penState(false)}
  $('draw').onclick=()=>{S.pause();draft=[6];penState(true);showPen();$('map').focus()};
  $('undo').onclick=()=>{if(draft.length>1)draft.pop();showPen()};
  $('cancel').onclick=()=>{leavePen();player.seek(player.time);$('draw').focus()};
  $('teach').onclick=()=>{
    if(!draft || !E.won(draft))return;
    try{E.trial(warm?trained:{},draft,params())}
    catch(error){showPen('路线仍保留。当前公式在这条路上出错。'+error.message);return}
    const old=course;course=draft.slice();
    leavePen();
    if(!rebuild('review')){course=old;player.seek(player.time)}
    $('play').focus();
  };
  function extend(y){
    if(!draft || y<0)return;
    const x=draft[draft.length-1];
    if(y===x)return;
    if(draft[draft.length-2]===y){draft.pop();showPen();return}
    if(x===24){showPen('已经走到太阳。可退一格，也可以确认。');return}
    if(draft.length>=21){showPen('20 步已经用完，先退几格再试。');return}
    if(draft.includes(y)){showPen('这格走过了。沿原路退回，可以重画。');return}
    if(!E.exits(x,E.stones).includes(y)){showPen('只能走到相邻空格。停在 '+x+' 号格，继续拖动即可。');return}
    draft.push(y);showPen();
  }
  let pointer=null,previousPoint=null,grab=null;
  function sampleStroke(e){
    const start=previousPoint||e,dx=e.clientX-start.clientX,dy=e.clientY-start.clientY;
    const steps=Math.min(80,Math.max(1,Math.ceil(Math.hypot(dx,dy)/8)));
    for(let i=1;i<=steps;i++)extend(board.hit({clientX:start.clientX+dx*i/steps,clientY:start.clientY+dy*i/steps}));
    previousPoint={clientX:e.clientX,clientY:e.clientY};
  }
  $('map').onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    if(!draft && (player.time!==0 || +$('zoom').value!==100 || board.hit(e)!==6))return;
    pointer=e.pointerId;previousPoint=null;grab=null;$('map').setPointerCapture(pointer);
    if(draft)sampleStroke(e);else grab={clientX:e.clientX,clientY:e.clientY};
  };
  $('map').onpointermove=e=>{
    if(pointer!==e.pointerId)return;
    if(grab && !draft && Math.hypot(e.clientX-grab.clientX,e.clientY-grab.clientY)>=9){
      $('draw').click();previousPoint=grab;grab=null;
    }
    if(!draft)return;
    for(const p of e.getCoalescedEvents?.()||[])sampleStroke(p);
    sampleStroke(e);
  };
  $('map').onlostpointercapture=()=>{pointer=null;grab=null};
  $('map').onkeydown=e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;
    if(draft) {
      const i=['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'].indexOf(e.key);
      if(i>=0){
        const next=E.exits(draft[draft.length-1],E.stones)[i];
        if(next===null)showPen('这边是石头或边界，换个方向。');else extend(next);
      }
      else if(e.key==='Escape')$('cancel').click();
      else if(e.key==='Backspace')$('undo').click();
      else if(e.key==='Enter')$('teach').click();
      else return;
      e.preventDefault();
    } else if(['+','=','-'].includes(e.key)) {
      $('zoom').value=Number($('zoom').value)+(e.key==='-'?-10:10);$('zoom').oninput();e.preventDefault();
    } else player.key(e);
  };
  $('answer').onclick=()=>{
    const val=$('guess').value.trim().replace('−','-');
    if(!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(val))put('feedback','请填一个数字，可以带小数点。');
    else if(Math.abs(Number(val)-9.8)<1e-8)put('feedback','正好是 9.8。若下一格还没见过太阳，未来这一项就可能是 0。');
    else if(Number(val)===10.8)put('feedback','未来分已经打过九折了。走到 19 还要付出什么？');
    else if(Number(val)===11)put('feedback','你扣了走路的 1 分。未来的 12 分，今天能算几成？');
    else put('feedback','先把 12 打九折，再算上这一步的代价。');
  };
  $('sample').onclick=()=>{$('formula').value=standard;$('formula').focus()};
  $('normal').onclick=()=>{fn=E.rule;source='';rebuild('keep');put('testFormula','已换回标准规则，输入框保留你的草稿。')};
  $('use').onclick=()=>{
    try{
      const code=$('formula').value.trim(),candidate=E.parse(code);
      const tests=E.compareFormula(candidate), wrong=tests.filter(t=>Math.abs(t.actual-t.wanted)>1e-8);
      E.trial(warm?trained:{},course,{...params(),fn:candidate});
      fn=candidate;source=code;rebuild('review');
      const d=wrong[0];
      let msg=wrong.length?'试跑已更新。8 例中有 '+wrong.length+' 例与标准不同。':'试跑已更新，8 个小例都和标准相同。有限样例不保证每次都对。';
      if(d)msg+='例如 '+Object.entries(d.env).map(([k,v])=>k+'='+v).join('，')+' 时，你算得 '+fmt(d.actual,4)+'，标准是 '+fmt(d.wanted,4)+'。';
      $('backToRun').hidden=false;put('testFormula',msg+' 上方的地图和下方的 32 张图都已重算。');
    }catch(error){put('testFormula','没有换表。'+error.message)}
  };
  for(const [field,action] of [['guess','answer'],['formula','use']])$(field).onkeydown=e=>{
    if(e.key==='Enter'&&!e.isComposing){e.preventDefault();$(action).click()}
  };
  globalThis.SproutLab={tables:()=>({before:warm?trained:{},after:sim.q}),reduced};
  rebuild();
  $('fallback').hidden=true;$('lab').hidden=false;
})();
