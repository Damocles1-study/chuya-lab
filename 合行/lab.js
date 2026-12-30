(() => {
  'use strict';
  const D=globalThis.HeXingData,R=D.report,E=globalThis.HeXing,S=globalThis.HeXingScene;
  const $=id=>document.getElementById(id);
  const text=(id,v)=>S.txt($(id),v);
  const on=(id,type,fn)=>$(id).addEventListener(type,fn);
  const node=(name,value,cls='')=>{
    const el=document.createElement(name);
    if(value!==undefined)el.textContent=value;
    if(cls)el.className=cls;
    return el;
  };
  const nf=n=>n.toLocaleString('en-US');
  const fixed=x=>(x>0?'+':'')+x.toFixed(2);
  const arrow=p=>['→ 右','↓ 下','← 左','↑ 上','石头'][p];
  const sensor=r=>r?'偏转':'常规';
  const stories={
    loss:[25,false,'once',3],gain:[203,false,'once',1],long:[896,false,'once',1],
    same:[0,false,'once',4],rotate:[1,true,'camera',2],again:[6,true,'once',2]
  };
  let id=25,rotated=false,base='once',params=R.choice.slice(),env,other,a,b,focus=-1,selected=null;
  let lastStep=-1,sliderTime=0;
  const normalParams=()=>params[0]===R.choice[0]&&params[1]===R.choice[1];
  const titleA=()=>params[0]===-1?'不补拍':normalParams()?'按需补拍':'我的规则';
  const titleB=()=>base==='camera'?sensor(!rotated)+'相机':E.names[base];
  const board=S.scene($('map')),media=matchMedia('(prefers-reduced-motion: reduce)');
  $('still').checked=media.matches;
  function graphic(parent,width,height){
    const svg=S.piece(parent,'svg',{viewBox:'0 0 '+width+' '+height,'aria-hidden':'true',preserveAspectRatio:'none'});
    return svg;
  }
  const batteries=['chargeA','chargeB'].map(k=>Array.from({length:12},(_,i)=>{
    S.piece($(k),'rect',{x:20*i+1,y:1,width:17,height:11,rx:2,fill:'#313c64'});
    return S.piece($(k),'rect',{x:20*i+1,y:1,width:17,height:11,rx:2,fill:k==='chargeA'?'#8cd8ff':'#c2b0fb'});
  }));
  function energy(i,t,track){
    const left=12-Math.min(t,track.spent);
    batteries[i].forEach((el,j)=>S.attrs(el,{width:17*S.clamp(left-j,0,1)}));
    const value=Math.ceil(left)+' / 12';
    text(i?'leftB':'leftA','剩余 '+value);
    S.attrs($(i?'chargeB':'chargeA'),{'aria-label':'还剩 '+value+' 格电'});
  }
  function paint(canvas,arr,factor=1,marker=-1){
    const c=canvas.getContext('2d'),size=canvas.width/16;
    for(let n=0;n<256;n++){
      const v=Math.round(arr[n]*factor);
      c.fillStyle='rgb('+v+','+v+','+v+')';
      c.fillRect(n%16*size,Math.floor(n/16)*size,size,size);
    }
    if(marker>=0){
      const x=marker%16*size,y=Math.floor(marker/16)*size;
      c.strokeStyle='#493431';c.lineWidth=4;c.strokeRect(x+1,y+1,size-2,size-2);
      c.strokeStyle='#ffd077';c.lineWidth=2;c.strokeRect(x+1,y+1,size-2,size-2);
    }
  }
  function photo(read,key,caption,label){
    $(key).hidden=!read;
    if(read)paint($(key),read.image.pixels);
    text(caption,label+(read?'　'+arrow(read.pred):''));
  }
  function inspect(){
    if(!selected)return;
    const {pixels,bits,cut,poses,scores}=selected.image;
    const pred=selected.pred,p=Number($('pixel').value)-1;
    const template=E.template(pred,poses[pred]);
    paint($('gray'),pixels,1,p);paint($('mask'),bits,25.5,p);paint($('pose'),template,25.5,p);
    text('templateName',E.actions[pred]+'模板');
    text('pixelText',p+1);
    text('math','第 '+(Math.floor(p/16)+1)+' 行第 '+(p%16+1)+' 列，灰度 '+pixels[p]+(bits[p]?' > ':' ≤ ')+cut+
      '。亮点记 10，暗点记 0。这一格贡献 ('+bits[p]+' − '+template[p]+')² = '+(bits[p]-template[p])**2+'。');
    text('why','灰度均值向下取整是 '+cut+'。最近的「'+E.actions[pred]+'」得 '+nf(scores[pred])+
      '，与第二名「'+E.actions[selected.rank[1]]+'」差 '+nf(selected.gap)+'。');
  }
  function microscope(index){
    focus=index;
    const step=a.events[focus];
    selected=step?.read||null;
    $('seekFrame').disabled=!selected;
    $('pixel').disabled=!selected;
    $('distances').replaceChildren();
    if(!selected){
      text('focus','小芽当前还没有拿到路标。到下一个岔口，三幅图会一起出现。');
      text('templateName','模板');
      text('why','只有已经拍到的照片才能在这里复盘。');
      text('math','尚无可用像素。');
      text('pixelText','—');
      for(const id of ['gray','mask','pose'])paint($(id),new Uint8Array(256));
      return;
    }
    text('focus',id+' 号图 · '+sensor(rotated)+'相机 · 最近一次读图在 '+step.x+' 号格 · '+
      (selected.s?'补拍':'初拍')+' · 16 × 16 像素');
    const {scores}=selected.image,max=Math.max(...scores);
    scores.forEach((num,j)=>{
      const chosen=j===selected.pred;
      const div=node('div',undefined,'distance'+(chosen?' match':''));
      div.append(node('span',E.actions[j]));
      const svg=graphic(div,200,12);
      S.piece(svg,'rect',{x:0,y:2,width:200,height:8,rx:3,fill:'#343443'});
      S.piece(svg,'rect',{x:0,y:2,width:200*num/max,height:8,rx:3,fill:chosen?'#8cd8ff':'#bbaae8'});
      div.append(node('span',nf(num)));$('distances').append(div);
    });
    inspect();
  }
  function describe(e,track){
    if(e.done)return track.win?'已到 24 号格，用了 '+track.spent+' 格电。':'停在 '+e.x+' 号格，电用完了。';
    if(e.kind==='pay')return e.x+' 号格，停一步补拍。';
    return e.x+' → '+e.y+'，'+(track.mode==='oracle'?'全图最短路':e.read?.action!=null?'按照片走':'凭记路走')+'。';
  }
  function reason(e){
    if(e.done){
      const diff=a.spent-b.spent;
      if(a.win!==b.win)return a.win?'小芽到达，对照没到。':'对照到达，小芽没到。';
      return (a.win?'两条路都到达。':'两条路都没到。')+(diff?'小芽'+(diff>0?'多':'少')+'用 '+Math.abs(diff)+' 格电。':'耗电相同。');
    }
    if(e.kind==='pay'){
      const detail=e.first.why||('分差 '+e.first.gap+' 小于 '+params[0]);
      return detail+'。还剩 '+e.energy+' 格电，直线方向至少要走 '+e.first.lower+' 步，余量 '+e.first.slack+' 格。';
    }
    if(!e.read)return '可以新走的方向不到两个。小芽先比较各条边走过的次数，再用记住的分数选方向。';
    const r=e.read;
    if(r.s)return '补拍已用掉一格电。'+(r.why?'新读数'+r.why+'，改用记路。':'新读数可用，小芽决定'+E.actions[r.pred]+'。');
    if(!r.why&&!(r.gap<params[0]))return '方向可走，'+(params[0]<=0?'直接按初拍走。':'分差 '+r.gap+' 不小于 '+params[0]+'，按初拍走。');
    const why=params[0]<0?'已关闭补拍':a.paid!==-1&&e.k>a.paid?'已用过补拍':e.energy<2?'只剩一格电':'余量 '+r.slack+' 格，少于 '+params[1]+' 格';
    return (r.why||'分差很小')+'，'+why+'。'+(r.why?'按记路走。':'照初拍走。');
  }
  function insight(e){
    const matched=normalParams()&&base==='once';
    if(e.done){
      if(matched&&!rotated&&id===25)return '补拍认对了右箭头，可原来的走法也会向右。两条路后来都绕了弯，多花的一格电让小芽停在 23。';
      if(matched&&!rotated&&id===203)return '1 号格的初拍指回起点。补拍指向下方，小芽避开右侧的回环，走到月亮下。';
      if(matched&&!rotated&&id===896)return '全图最短也要 12 步。小芽看不到石头后面的弯路，即便方向全对，补拍后只剩 11 步。';
      if(matched&&rotated&&id===6)return '6 号格两次都认成向左。分差从 225 变为 1,556，偏转的镜头让小芽更相信一个错误方向。';
      if(base==='camera'&&rotated&&id===1&&normalParams())return '同一块路标，常规相机在 6 号格读成向右，偏转后读成向下。分差高达 1,136，依然读错了。';
      return '真值只用于复盘。点「从头看」可以重走，也可以换规则，检查同一图上的代价。';
    }
    if(e.kind==='pay')return '这一次补拍可以纠正读数，也可能白白失去一步。拖动时间轴，看虚线圆圈如何提前一格。';
    if(e.read?.s)return '第二张替换第一张。下一个路口还会看到路标，整趟旅程的补拍机会已经用完。';
    if(base==='camera')return '两台相机拍同一块牌子。偏转组的每一张图都顺时针转了 90°。';
    if(e.read)return '分差是两种最像的答案相差多少。打开「显示真值」可对照路标原意，策略拿不到这条提示。';
    return '小芽只能看见本格出口和来路。上面的全图留给你，右下角的月亮是终点。';
  }
  function narrate(e,g,t){
    const index=Math.floor(t);
    let received=Math.min(a.events.length-1,index);
    while(received>=0&&!a.events[received].read)received--;
    if(received!==focus)microscope(received);
    const stage=received>=0?a.events[received]:null;
    photo(stage?.first,'first','firstText','初拍');
    photo(stage?.read?.s?stage.read:null,'second','secondText','补拍');
    $('pending').hidden=!!stage?.read?.s;
    text('pending',e.kind==='pay'?'拍摄中':stage?'未补拍':'等候路标');
    text('moment',e.done?(a.win?'抵达月亮下':'电用完了'):e.x+' 号格 · '+(e.kind==='pay'?'停下补拍':e.read?.s?'重读路标':e.read?'读路标':'凭记路走'));
    text('hint',stage?(stage===a.events[index]?'当前分差':'上次分差'):'未读图');
    text('gap',stage?nf(stage.read.gap):'—');
    text('truthText',stage?($('truth').checked?'真值 '+arrow(env.label(stage.x)):stage.x+' 号格'):'');
    text('sight',reason(e));
    text('lineA',titleA()+'　'+describe(e,a));text('lineB',titleB()+'　'+describe(g,b));
    text('insight',insight(e));
    text('timer','已用 '+Math.floor(t)+' / 12 格电');
    S.attrs($('time'),{'aria-valuetext':$('timer').textContent+'，'+$('lineA').textContent});
    S.attrs($('map'),{'aria-label':id+' 号图，石头在 '+env.w.join('、')+' 号格。'+$('lineA').textContent+' '+$('lineB').textContent});
    $('prev').disabled=t<=0;$('next').disabled=t>=Math.max(a.spent,b.spent);
    text('fork',a.events.some((event,k)=>k>t&&event.first&&!event.read.s)?'下个路口':'首个路口');
    $('fork').disabled=!a.seen.length;
  }
  function draw(t,running,quiet){
    sliderTime=t;
    const e=E.moment(a,t),g=E.moment(b,t);
    const zoom=+$('zoom').value;
    const sight=e.read?{x:e.x,paid:e.kind==='pay',pulse:e.u}:null;
    board.draw({w:env.w,path:a.path,t:e.position,shadow:b.path,otherTime:g.position,zoom,focus:sight});
    text('magnify',zoom+'%');
    energy(0,t,a);energy(1,t,b);
    if(lastStep!==Math.floor(t)||!quiet){
      lastStep=Math.floor(t);narrate(e,g,t);
    }
    if(!running&&!quiet)text('spoken',$('lineA').textContent+' '+$('lineB').textContent+' '+$('sight').textContent);
  }
  const clock=S.clock({
    slider:$('time'),button:$('play'),update:draw,reduce:()=>$('still').checked,
    interval:()=>1200/Number($('speed').value),
    playing:(play,done)=>{text('playText',play?'暂停':done?'重播':'播放');S.attrs($('playPic'),{href:play?'#pauseIcon':'#playIcon'})}
  });
  function row(table,values,selected){
    const tr=node('tr',undefined,selected?'chosen':'');
    values.forEach((v,j)=>{
      const td=node(j?'td':'th',typeof v==='number'?nf(v):v);
      if(!j)td.setAttribute('scope','row');
      tr.append(td);
    });
    $(table).append(tr);
  }
  function ledger(){
    const alt=$('group').value==='rotated',source=alt?R.rotated:R.normal;
    $('ledger').replaceChildren();
    for(const name of R.order){
      const m=source.metrics[name];
      row('ledger',[E.names[name],m.wins,m.reads?nf(m.errors)+' / '+nf(m.reads):'—',m.retakes,m.energy,m.cost],name==='select');
    }
    text('verdict',alt?'相机偏转后，只记路到达 702 张，只看初拍到达 441 张，按需补拍降到 329 张。与只看初拍相比，补拍救回 4 张、失去 116 张。':'只看初拍和按需补拍都到达 878 张。逐图对照，补拍救回 35 张，也失去 35 张，多耗 151 格电。这批证据支持先留着电走路。');
    const s=source.metrics.select,o=source.metrics.once;
    text('note','同一路口只记最后一张，按需补拍误读 '+nf(s.final_errors)+' / '+nf(s.reads-s.retakes)+
      '，只看初拍误读 '+nf(o.errors)+' / '+nf(o.reads)+'。即使这项比例更低，也要检查最终到达率和代价。');
  }
  function displayBatch(v){
    const parts=v.paired.parts,cmp=v.paired;
    $('bars').replaceChildren();
    const max=Math.max(1,...parts.flatMap(p=>[p.gain,p.loss]));
    for(const part of parts){
      const d=node('div',undefined,'bar');
      d.append(node('span',part.distance+' 步'),node('span','−'+part.loss));
      const svg=graphic(d,200,15);
      S.piece(svg,'rect',{x:0,y:4,width:200,height:7,rx:3,fill:'#343443'});
      S.piece(svg,'rect',{x:100-99*part.loss/max,y:2,width:99*part.loss/max,height:11,rx:2,fill:'#efc782'});
      S.piece(svg,'rect',{x:100,y:2,width:99*part.gain/max,height:11,rx:2,fill:'#8cd8ff'});
      S.piece(svg,'path',{d:'M100 0v15',stroke:'#e7def9','stroke-width':1});
      d.append(node('span','+'+part.gain));$('bars').append(d);
    }
    text('progress','1,024 / 1,024');
    text('now',sensor(rotated)+'相机下，'+titleA()+'到达 '+v.a+' 张，'+titleB()+'到达 '+v.b+' 张。按最短路分层，左边是失去 '+cmp.loss+' 张，右边是救回 '+cmp.gain+' 张。');
    const note=cmp.loss+cmp.gain<10?'改变结局的样本太少，先看配对数。':'分层近似 95% 区间为 '+fixed(cmp.low)+' 至 '+fixed(cmp.high)+' 个百分点。';
    text('interval','到达率差 '+fixed(cmp.delta)+' 个百分点。'+note);
    const energy=v.e===0?'耗电相同':(v.e>0?'多用 ':'少用 ')+nf(Math.abs(v.e))+' 格电';
    text('difference','小芽相对对照'+energy+'，总代价'+(v.cost?(v.cost>0?'增加 ':'减少 ')+nf(Math.abs(v.cost)):'相同')+'。两边都到 '+cmp.both+' 张，都未到 '+cmp.neither+' 张。');
  }
  let job=0;
  function batch(){
    clearTimeout(job);
    text('scope',normalParams()?'训练规则 · 配对对照':'改过规则 · 事后探索');
    if(normalParams()&&base==='once'){
      const s=rotated?R.rotated:R.normal,u=s.metrics.select,v=s.metrics.once;
      const parts=[8,10,12].map((distance,j)=>({distance,n:[448,448,128][j],...s.by_distance[distance]}));
      displayBatch({a:u.wins,b:v.wins,e:u.energy-v.energy,cost:u.cost-v.cost,paired:{...s.paired.once,parts,...E.interval(parts)}});
      return;
    }
    $('bars').replaceChildren();text('progress','0 / 1,024');
    text('now','正按新选择重走每张图，双方共享同一次曝光。');text('interval','');text('difference','');
    const pairs=[],stats={a:0,b:0,e:0,cost:0};
    function chunk(){
      const end=Math.min(pairs.length+80,D.test.length);
      while(pairs.length<end){
        const w=D.test[pairs.length],local=E.world(w,rotated);
        const primary=E.run(local,'select',params);
        const ref=base==='camera'?E.run(E.world(w,!rotated),'select',params):E.run(local,base);
        stats.a+=Number(primary.win);stats.b+=Number(ref.win);
        stats.e+=primary.spent-ref.spent;stats.cost+=primary.cost-ref.cost;
        pairs.push([primary.win,ref.win,local.distance[0]]);
      }
      if(end<D.test.length){text('progress',end+' / 1,024');job=setTimeout(chunk,0)}
      else displayBatch({...stats,paired:E.compare(pairs)});
    }
    job=setTimeout(chunk,130);
  }
  function rules(){
    const [threshold,reserve]=params;
    const off=threshold<0;
    $('threshold').disabled=off;$('reserve').disabled=off;
    text('thresholdText',off?'关':threshold);
    text('rule',off?'每个岔路只看初拍。改过的规则属于事后探索。':
      '余量是剩余电量减去忽略石头时的最少步数。至少余 '+reserve+' 格，'+
      (threshold?'读数不可用或分差小于 '+threshold+' 时补拍。':'只在方向被挡、走过或读成石头时补拍。')+
      (normalParams()?'这是训练选出的规则。':'这次修改只算事后探索。'));
  }
  function load(t,redo=true){
    clock.stop();lastStep=-1;focus=-2;
    env=E.world(D.test[id],rotated);other=base==='camera'?E.world(D.test[id],!rotated):env;
    a=E.run(env,'select',params);b=E.run(other,base==='camera'?'select':base,params);
    $('number').value=$('index').value=String(id);
    $('sensor').value=rotated?'rotated':'normal';$('compare').value=base;
    text('nameA',titleA());text('nameB',titleB());
    if($('story').value==='free')text('free',id+' 号图 · '+sensor(rotated)+'相机');
    rules();clock.set(Math.max(a.spent,b.spent),t);
    if(redo)batch();
  }
  function changeParams(){
    params=$('off').checked?[-1,0]:[Number($('threshold').value),Number($('reserve').value)];
    load(sliderTime);
  }
  function restore(){
    $('threshold').value='0';$('reserve').value='3';$('off').checked=false;
    params=R.choice.slice();
  }
  function changeStory(){
    const story=stories[$('story').value];
    if(!story)return;
    [id,rotated,base]=story;restore();load(story[3]);
  }
  function chooseImage(v){
    if(v===''||!Number.isFinite(Number(v))){$('number').value=String(id);return}
    id=S.clamp(Math.round(+v),0,1023);$('story').value='free';load(0,false);
  }
  on('story','change',changeStory);
  on('index','input',()=>chooseImage($('index').value));
  on('number','change',()=>chooseImage($('number').value));
  on('number','keydown',e=>{if(e.key==='Enter'){e.preventDefault();chooseImage($('number').value)}});
  on('sensor','change',()=>{
    rotated=$('sensor').value==='rotated';$('story').value='free';load(sliderTime);
  });
  on('compare','change',()=>{base=$('compare').value;$('story').value='free';load(sliderTime)});
  on('threshold','input',changeParams);on('reserve','change',changeParams);on('off','change',changeParams);
  on('restore','click',()=>{restore();load(sliderTime)});
  on('group','change',ledger);
  on('start','click',()=>clock.seek(0));
  on('fork','click',()=>{
    const indices=a.events.map((e,i)=>e.read&&!e.read.s?i:-1).filter(i=>i!==-1);
    if(indices.length)clock.seek(indices.find(i=>i>sliderTime)??indices[0]);
  });
  on('seekFrame','click',()=>{if(focus>=0){clock.seek(focus);$('map').focus()}});
  on('map','keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey)return;
    if(['+','=','-','_'].includes(e.key)){
      e.preventDefault();$('zoom').value=String(S.clamp(+$('zoom').value+('+-'.indexOf(e.key)===1||e.key==='_'?-10:10),100,190));
      clock.refresh();
    }else clock.key(e);
  });
  on('truth','change',()=>clock.seek(sliderTime));
  on('prev','click',()=>clock.step(-1));on('next','click',()=>clock.step(1));
  on('zoom','input',()=>clock.refresh());on('speed','change',()=>clock.retime());
  on('still','change',()=>clock.seek(sliderTime));
  if(media.addEventListener)media.addEventListener('change',e=>{$('still').checked=e.matches;clock.seek(sliderTime)});
  on('pixel','input',()=>{clock.stop();inspect()});
  for(const name of ['gray','mask','pose']){
    const tile=$(name);
    let held=null;
    function mark(e){
      const r=tile.getBoundingClientRect();
      const calc=u=>S.clamp(Math.floor(u*16),0,15);
      $('pixel').value=String(1+calc((e.clientX-r.left)/r.width)+16*calc((e.clientY-r.top)/r.height));
      inspect();
    }
    tile.addEventListener('pointerdown',e=>{
      if(e.button!==0||!e.isPrimary||!selected)return;
      clock.stop();tile.setPointerCapture(e.pointerId);held=e.pointerId;mark(e);
    });
    tile.addEventListener('pointermove',e=>{if(held===e.pointerId)mark(e)});
    tile.addEventListener('lostpointercapture',()=>{held=null});
  }
  for(const [t,r,w,n,e,c] of R.grid)row('fit',[t<0?'关':t,t<0?'—':r,w,n,e,c],t===0&&r===3);
  ledger();$('story').value='loss';changeStory();
  $('lab').hidden=false;$('fallback').hidden=true;
})();
