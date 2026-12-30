(() => {
  'use strict';
  const E=globalThis.SproutEngine,D=globalThis.SproutData,S=globalThis.SproutScene,L=globalThis.SproutLab;
  if(!E||!D||!S||!L)return;
  const $=id=>document.getElementById(id),put=(id,s)=>S.txt($(id),s);
  const trained=D.history[D.history.length-1].q, board=S.scene($('other'));
  const names=['向右','向下','向左','向上','石头'];
  const stages=[
    {name:'绕路',n:32,pick:5,url:'index.html',modes:['原来各局的分数','上方教过的新表','双机倒序 · 512 张','双机顺序 · 512 张','只还原 6 → 11 · 512 张'],
      title:'练得更久，每一张都走得更好吗？',
      question:'拖动局数。第 5 张原本能过，练到 1,024 局还行吗？',
      limits:'原来有 64 张练习图、32 张留出图。这里固定后 32 张和每局 24 步。局数轴只取原文件保存的 12 次快照，快照之间不虚构分数。新表模式固定用上方所选起始表作对照。'},
    {name:'记路',n:128,pick:2,url:'记路/index.html',modes:['Q 加路段记忆','清空 Q，只记路','清空 Q，也不记路'],
      title:'这 43 张图是谁帮它走通的？',
      question:'先用原来的分数加记忆。再把分数全清空，只留人写的规则。有没有退步？',
      limits:'另取 128 张最短路为 8 步的新普通图。每局 24 步，先挑本局走过次数最少的边，来回共用次数。再按 Q 值和方向打破平局。规则没有改写 Q，更不能把它的功劳算给训练。'},
    {name:'看路',n:400,pick:50,url:'看路/index.html',modes:['每类九个位置','合并九个位置','只比原画'],
      title:'它把箭头看成了石头',
      question:'第 50 张其实是向左。把图往上拖一像素，看看它是否改口。滑杆也能精调。',
      limits:'取合成高干扰组 400 张，原图为 16 × 16 像素，按各自平均灰度向下取整后做二值化。每类 90 张训练图，九个位置各 10 张。按逐像素平方误差总和取最小值，平分按右、下、左、上、石头选。拖动仅平移当前二值图，越界裁掉、补暗，不计进原组。'},
    {name:'问路',n:128,pick:11,url:'问路/index.html',modes:['到岔路就补拍','只按路段记忆走'],
      title:'再看一眼，真的走得更远吗？',
      question:'第 11 张补拍救回一局。拖到第 14 张，看看少掉的那格电去了哪里。',
      limits:'同一组 128 张绕远图，12 格电。走一步花 1 格，在首个岔路口补拍也花 1 格。若照片指向石头或堵路，改用记忆。后续都用旧 Q 加路段记忆。首拍和补拍分别读对 97、128 次，读对仍可能走不到。'},
    {name:'惜电',n:384,pick:85,url:'惜电/index.html',modes:['满足条件才补拍','只检查方向，不补拍','每次都补拍','只按路段记忆走'],
      title:'把补拍关掉，反而多过两关？',
      question:'第 85 张图，余量看起来够。把分差门槛改成 0，观察最后一格电。',
      limits:'旧 128 张图从 21 种组合挑出分差 < 100、余量 ≥ 3。再开这批 384 张新绕远图，分母含无岔路的图。先拦截石头、不通、回头和走远的方向。余量是当前电量减去到终点的横竖距离，绕行会让它过于乐观。改参数后的结果只作探索。'}
  ];
  let stage=0,pairs=[],current=null,shadow=[],path=[],photo=null,originalShots=null,drag=null;
  const reverse=E.train(trained,E.example).q;
  const forward=E.train(trained,E.example,{mode:'forward'}).q;
  const key=E.lookup(6,E.exits(6,E.stones));
  const restored={...reverse,[key]:reverse[key].slice()};
  restored[key][1]=trained[key][1];
  const archive=()=>stage===0 && active()>=2;
  const defect=D.replay.maps[317], branch=E.exits(11,defect);
  const atEleven=E.values(reverse,11,branch);
  const fmt=x=>x.toFixed(4).replace('-','−');
  function annotate(k){
    if(!archive() || +$('case').value!==318)return;
    const right=fmt(trained[key][0]),original=fmt(trained[key][1]),changed=fmt(reverse[key][1]);
    const gap=fmt(atEleven[3]-atEleven[2]);
    let line;
    if(k<2)line='前两步相同，从 0 向右到 1，再向下到 6。两石图和这张图在 6 号格都能往四边走。';
    else if(active()===3)line='顺着教时，6 号向下只有 '+fmt(forward[key][1])+'，仍会向右。这一张躲开了死循环，却没有解决最初的两石困局。';
    else if(active()===4)line='只把 6 号格向下恢复到 '+original+'。向右 '+right+' 又成了最高分。这一张得救，另有 12 张反而走不通了。';
    else if(k<3)line='第 3 步，向右是 '+right+'。倒着教把向下从 '+original+' 提到 '+changed+'，超过了向右。';
    else if(k<4)line='11 号格右边的 12、下边的 16 都被石头挡住。向上 '+fmt(atEleven[3])+' 比向左 '+fmt(atEleven[2])+' 略高，于是回到 6。';
    else line='6 号格向下升到 '+changed+'。11 号格的右、下被堵，向上比向左高约 '+gap+'，回到 6。两处都没记走过的路，于是重复。';
    put('policy',line);
  }
  const player=S.clock({slider:$('otherTime'),button:$('otherPlay'),interval:()=>580,
    reduce:L.reduced,playing:(run,end)=>put('otherPlay',run?'暂停':end?'重播':'回放'),
    update:t=>{
      if(stage===2||!current)return;
      board.draw({w:current.w,path,t,shadow});
      const k=Math.floor(t), paying=current.changed.fee && k===current.changed.fork+1;
      const label=stage>=3?(paying?'补拍':'用电')+' '+k+' 格':k+' 步';
      put('otherStep',label);annotate(k);$('otherTime').setAttribute('aria-valuetext',label);
    }});
  $('other').onkeydown=player.key;
  function hydrate(){
    if(photo)return;
    photo=E.camera(D.look);
    originalShots=Array.from({length:photo.n},(_,i)=>{
      const snap=photo.observe(i);
      return snap.predictions.map(p=>p.pred===snap.truth);
    });
  }
  function active(){return Number($('variant').value)}
  function refresh(){
    const choice=active();
    let reference='没练过',details='';
    $('budget').hidden=stage!==4||choice!==0;
    $('training').hidden=stage!==0||choice!==0;
    put('threshold',$('gap').value);put('extra',$('reserve').value);
    if(stage===0){
      const checkpoint=D.history[+$('episode').value];
      put('trials',checkpoint.n);
      const wasExtra=+$('case').max===D.replay.maps.length;
      $('case').max=archive()?D.replay.maps.length:D.test.length;
      if(wasExtra!==archive())$('case').value=archive()?318:5;
      if(!choice)pairs=E.evaluate(D.test,{},checkpoint.q);
      else if(choice===1){
        const {before,after}=L.tables();
        pairs=E.evaluate(D.test,before,after);reference='教之前';
      }else{
        const base=choice===4?reverse:trained;
        const trial=choice===2?reverse:choice===3?forward:restored;
        pairs=E.evaluate(D.replay.maps,base,trial);
        reference=choice===4?'倒序表':'教之前';
      }
      put('challenge',archive()?(choice===4?'救回一张，代价有多大？':'第 318 张，岔路后面变了什么？'):stages[0].title);
      put('question',archive()?(choice===4?'本地新对照。以倒序表为基准，只改 6 号格向下这一个数。':'双机历史对照。固定起始表和 6 步示范，学习率 1、折扣 0.9，每张图 24 步。'):choice===1?'用上方刚试过的整张表，和教学前逐图比较。':stages[0].question);
      put('limits',archive()?'共 512 张通路图，每张有 6 块石头。先剔除原来的 64 张练习图和 32 张留出图，按固定顺序抽取。与记路、惜电另有重合。第 318 张对应回执中从 0 数起的 317。页面本地重算路径，没有连接设备。':stages[0].limits);

    }
    if(stage===1){
      reference='只看旧 Q';
      pairs=E.evaluate(D.roads,trained,choice?{}:trained,choice!==2);
    }
    if(stage===2) {
      hydrate();
      reference='只比原画';
      pairs=originalShots.map(row=>({old:row[0],now:row[2-choice],changed:{fee:0}}));
      details='，只计原图';
    }
    if(stage===3||stage===4){
      reference='信首拍';
      const decide=(s,o,p,e)=>E.policy(s,o,p,e,+$('gap').value,+$('reserve').value);
      const noRetake=(s,o,p,e)=>E.policy(s,o,p,e,0,3);
      const methods=stage===3?[()=>2,()=>0]:[decide,noRetake,()=>2,()=>0];
      pairs=E.cameras(stage===3?D.asks:D.saves,trained,methods[choice]);
    }
    $('repair').hidden=!archive()||choice===3;
    put('repair',choice===4?'再看倒序表':'只还原 6 → 11');
    const stats=E.stats(pairs);
    put('refName',reference);
    const verb=stage===2?'认对':'走通';
    put('totals',reference+' '+stats.old+' → 现在 '+stats.now+' / '+pairs.length);
    put('paired','新'+verb+' '+stats.gains+' 张，退步 '+stats.losses+' 张'+details+(stage>=3?'，补拍 '+stats.fee+' 次':'')+'。');
    $('gain').disabled=!stats.gains;$('loss').disabled=!stats.losses;
    put('gain',stage===2?'找新认对':'找新通过');
    show();
  }
  function energyRoute(r){
    const p=r.path.slice();
    if(r.fee)p.splice(r.fork+1,0,p[r.fork]);
    return p;
  }
  function show(){
    const n=+$('case').value, info=stages[stage];
    current=pairs[n-1];
    put('caseName',info.name+'　'+n+' / '+pairs.length);
    if(stage===2){
      player.stop();$('dx').value=0;$('dy').value=0;paint();return;
    }
    const {base,changed}=current;
    path=energyRoute(changed);shadow=energyRoute(base);
    const result=r=>E.won(r.path)?(r.path.length-1)+' 步到达':(r.path.length-1)+' 步未到';
    put('caseInfo','这张图，原来 '+result(base)+'，现在 '+result(changed)+'。');
    const split=path.findIndex((x,i)=>i>0&&x!==shadow[i]);
    let text='';
    if(stage>=3){
      const obs=changed.observation;
      if(obs){
        const [a,b]=E.byScore(obs.scores), gap=obs.scores[b]-obs.scores[a];
        const x=obs.path[obs.path.length-1],spare=obs.energy-E.toward(x);
        text=x+' 号格首拍读成「'+names[a]+'」，分差 '+gap+'，余量 '+spare+'。'+
          ['改用记忆。','信首拍。','花一格电补拍，读成「'+names[changed.chosen]+'」。'][changed.action];
        if(changed.action && (changed.chosen===4 || obs.out[changed.chosen]===null))
          text+='方向不通，按记忆走。';
      }else text='这张图没有可问的岔路，直接按记忆走。';
    }else text=split<0?'两次走法在这一张图上相同。':'第 '+split+' 步分开，原来去 '+shadow[split]+'，现在去 '+path[split]+'。';
    put('policy',text);
    put('pairRoute','原走法　'+base.path.join(' → ')+'。当前走法　'+changed.path.join(' → ')+'。石头在 '+current.w.join('、')+' 号格。');
    const last=Math.max(path.length,shadow.length)-1;
    player.set(last,last);
  }
  function paint(){
    const dx=+$('dx').value,dy=+$('dy').value,i=+$('case').value-1;
    const snap=photo.observe(i,dx,dy), choice=2-active(), pick=snap.predictions[choice];
    put('xShift',dx);put('yShift',dy);
    const ctx=$('pixels').getContext('2d');
    ctx.fillStyle='#171c29';ctx.fillRect(0,0,256,256);
    snap.bits.forEach((bit,k)=>{
      ctx.fillStyle=bit?'#ead198':'#283445';
      ctx.fillRect(k%16*16+1,Math.floor(k/16)*16+1,15,15);
    });
    const original=photo.observe(i).predictions[choice];
    put('caseInfo','原标记是「'+names[snap.truth]+'」。移动前读成「'+names[original.pred]+'」，现在读成「'+names[pick.pred]+'」。');
    put('policy','亮点对应原像素超过 '+snap.cut+' 的位置。图像移动只改这一张。');
    put('pairRoute','当前五个距离，越小越像。'+pick.distances.map((s,j)=>names[j]+' '+s).join('，')+'。');
  }
  function switchTo(k,choice=0){
    S.pause();stage=k;drag=null;const s=stages[k];
    document.querySelectorAll('[data-stage]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.stage===k)));
    for(const id of ['routePlayer','other'])$(id).hidden=k===2;
    $('other').toggleAttribute('hidden',k===2);
    $('photoControls').hidden=$('pixelPane').hidden=k!==2;
    $('case').max=s.n;$('case').value=s.pick;
    $('gap').value='100';$('reserve').value='3';$('episode').value='11';
    $('variant').replaceChildren(...s.modes.map((label,i)=>new Option(label,String(i))));
    $('variant').value=String(choice);
    put('challenge',s.title);put('question',s.question);put('limits',s.limits);
    $('studyLink').setAttribute('href',s.name+'.html');
    $('original').setAttribute('href',s.url);
    refresh();
  }
  $('sendTest').onclick=()=>switchTo(0,1);
  $('trace318').onclick=()=>{switchTo(0,2);player.seek(0);player.toggle()};
  $('repair').onclick=()=>{
    $('variant').value=active()===4?'2':'4';
    refresh();player.seek(0);player.toggle();
  };
  for(const b of document.querySelectorAll('[data-stage]'))b.onclick=()=>switchTo(+b.dataset.stage);
  $('restoreStage').onclick=()=>switchTo(stage);
  $('case').oninput=show;
  ['gap','reserve','episode'].forEach(id=>$(id).oninput=refresh);
  $('variant').onchange=refresh;
  ['dx','dy'].forEach(id=>$(id).oninput=paint);
  $('pixels').onpointerdown=e=>{
    if(!e.isPrimary || e.button!==0)return;
    $('pixels').setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,dx:+$('dx').value,dy:+$('dy').value};
  };
  $('pixels').onpointermove=e=>{
    if(!drag || drag.id!==e.pointerId)return;
    const scale=16/$('pixels').getBoundingClientRect().width;
    $('dx').value=drag.dx+Math.round((e.clientX-drag.x)*scale);
    $('dy').value=drag.dy+Math.round((e.clientY-drag.y)*scale);
    paint();
  };
  $('pixels').onlostpointercapture=()=>{drag=null};
  for(const key of ['gain','loss'])$(key).onclick=()=>{
    for(let j=+$('case').value;j<pairs.length+(+$('case').value);j++){
      const idx=j%pairs.length,p=pairs[idx];
      if(key==='gain'?p.now&&!p.old:!p.now&&p.old){$('case').value=idx+1;show();break}
    }
  };
  document.addEventListener('sprout-table',()=>{if(stage===0 && active()===1)refresh()});
  document.addEventListener('sprout-motion',()=>{if(stage!==2)player.seek(player.time)});
  switchTo(0);$('proofFallback').hidden=true;$('proofBody').hidden=false;
})();
