(() => {
  'use strict';
  const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
  const grid=i=>[48+i%5*76,48+Math.floor(i/5)*76];
  function pos(path,t){
    const u=clamp(t,0,path.length-1), i=Math.floor(u), k=u-i;
    const [x,y]=grid(path[i]), [a,b]=grid(path[Math.min(i+1,path.length-1)]);
    return [x+(a-x)*k,y+(b-y)*k];
  }
  function points(path,t) {
    return path.slice(0,Math.floor(t)+1).map(grid).concat([pos(path,t)]).map(p=>p.join(',')).join(' ');
  }
  const txt=(node,s)=>{if(node.textContent!==String(s)) node.textContent=s};
  function attrs(el,args){for(const [k,v] of Object.entries(args)) if(el.getAttribute(k)!==String(v)) el.setAttribute(k,v)}
  function piece(parent,tag,args,content) {
    const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
    attrs(el,args);
    if(content!==undefined) txt(el,content);
    parent.appendChild(el);
    return el;
  }
  function pond(svg) {
    // Reflections sit over the reeds at the waterline. The grid stays still when zooming.
    let seed=301;
    const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const group=piece(svg,'g',{'stroke-linecap':'round',fill:'none'});
    for(let i=0;i<100;i++){
      const y=rand()*403, x=i%2?-184+rand()*172:405+rand()*160;
      const color=['#91aaff','#898ce1','#99cdff','#ffd3c9','#ac9dee'][i%5];
      const dx=rand()*38+9,slope=Math.cos(y/40)*5;
      for(let j=0;j<3;j++){
        const offset=rand()*20-10;
        piece(group,'path',{d:'M'+(x+offset)+' '+(y+j*3)+'q'+dx/2+' '+slope+' '+dx+' '+(slope*.3),stroke:color,
          'stroke-width':.65+rand()*1.7,opacity:.09+rand()*.21});
      }
    }
  }
  function scene(svg) {
    const make=(name,args)=>piece(svg,name,args);
    pond(svg);
    const cells=[], tiles=[];
    for(let i=0;i<25;i++){
      const [x,y]=grid(i);
      const group=make('g',{transform:'translate('+x+' '+y+')'});
      const shape={x:-36,y:-36,width:72,height:70,rx:10};
      piece(group,'rect',{...shape,y:-33,fill:'#0c1130',opacity:.92});
      tiles.push(piece(group,'rect',{...shape,'stroke-width':1.2}));
      piece(group,'path',{d:'M-34 -25q0-8 8-9h46',stroke:'#a7cbff',opacity:.21,fill:'none','stroke-linecap':'round'});
      if(i%3!==1)piece(group,'path',{d:'M5 23q8-3 16 0m-7 4h12',stroke:'#9ec6fc',opacity:.18,'stroke-width':1.8,fill:'none','stroke-linecap':'round'});
      cells.push(piece(group,'use',{x:-26,y:-24,width:56,height:56,href:'#rock',visibility:'hidden'}));
      if(i===24)piece(group,'use',{x:-23,y:-24,width:51,height:51,href:'#goal'});
    }
    const line=(color,width,dash)=>make('polyline',{fill:'none',stroke:color,'stroke-width':width,'stroke-dasharray':dash,'stroke-linejoin':'round','stroke-linecap':'round'});
    const demo=line('#ffcd89',3.3,'5 7'), ghost=line('#ccadff',4.5,'1 8');
    const halo=line('#5286ff',9,'none'),trace=line('#8cdbff',3.5,'none');
    attrs(halo,{opacity:.52});
    const learning=line('#f8cd7e',5,'none');
    const rings=make('g',{visibility:'hidden'});
    piece(rings,'circle',{r:12,fill:'#ffd67e',opacity:.2});
    piece(rings,'circle',{r:5,fill:'#fff2c6',stroke:'#ffcf83','stroke-width':2});
    const outline=make('circle',{r:30,fill:'none',stroke:'#d4beff','stroke-width':2.5,'stroke-dasharray':'3 5',visibility:'hidden'});
    const anchor=make('rect',{x:-35,y:-35,width:70,height:68,rx:10,stroke:'#95dbff','stroke-width':1.8,fill:'#598aff',opacity:.32});
    const bot=make('use',{href:'#leaf',class:'sprout',x:-27,y:-29,width:58,height:58});
    const joy=make('g',{stroke:'#ffdd9b','stroke-width':2.2,'stroke-linecap':'round',visibility:'hidden'});
    piece(joy,'path',{d:'M-28 -21h9m-4-5v10M19-18h8m-4-4v8M-30 8h6m-3-3v6'});
    const home=make('circle',{cx:48,cy:48,r:6,fill:'#203040',stroke:'#a1e5ff','stroke-width':3});
    const labels=make('g',{'font-size':13,'font-family':'Menlo, Consolas, monospace',fill:'#e3e9ff',stroke:'#222f58','stroke-width':2.4,'paint-order':'stroke','pointer-events':'none'});
    for(let i=0;i<25;i++) {
      const [x,y]=grid(i);piece(labels,'text',{x:x-30,y:y-19},i);
    }
    let wallsKey=null;
    function draw({w,path,t,shadow=null,otherTime=t,lesson=null,flash=null,zoom=100,past=[],drawMode=false}){
      const key=w.join(',')+'/'+past.join(',')+'/'+drawMode;
      if(key!==wallsKey){
        cells.forEach((e,i)=>{
          attrs(e,{visibility:w.includes(i)?'visible':'hidden'});
          attrs(tiles[i],{fill:w.includes(i)?'#191e40':past.includes(i)?'#4f4160':i===24?'#574156':i%2?'#273863':'#293e71',
            stroke:drawMode && past.includes(i)?'#f6d592':w.includes(i)?'#3b426d':i===24?'#cc9669':'#5269a0'});
        });
        wallsKey=key;
      }
      const p=pos(path,t), base=shadow && pos(shadow,otherTime);
      attrs(home,{visibility:path[0]===0 && t>.5?'visible':'hidden'});
      const now=path[Math.min(path.length-1,Math.floor(t))],next=path[Math.floor(t)+1];
      const stride=next===undefined?0:Math.sin((t%1)*Math.PI);
      const lean=stride*(next-now===1?6:next-now===-1?-6:0);
      const origin='translate('+p.join(' ')+')';
      attrs(anchor,{transform:'translate('+grid(now).join(' ')+')'});
      attrs(bot,{transform:origin+' translate(0 '+(-stride*3)+') rotate('+lean+')'});
      attrs(joy,{transform:origin,visibility:now===24?'visible':'hidden'});
      const flown={points:points(path,t)};
      attrs(halo,flown);attrs(trace,flown);
      attrs(demo,{points:lesson?points(lesson,lesson.length-1):''});
      attrs(ghost,{points:shadow?points(shadow,otherTime):''});
      if(base) attrs(outline,{cx:base[0],cy:base[1],visibility:'visible'});
      else attrs(outline,{visibility:'hidden'});
      let center=p;
      if(flash) {
        center=pos([flash.y,flash.x],flash.f);
        attrs(learning,{points:points([flash.y,flash.x],flash.f)});
        attrs(rings,{visibility:'visible',transform:'translate('+center.join(' ')+')'});
      } else {
        attrs(learning,{points:''});attrs(rings,{visibility:'hidden'});
      }
      const size=40000/zoom;
      const box=[...center.map(v=>clamp(v-size/2,0,400-size)),size,size];
      attrs(svg,{viewBox:box.join(' ')});
    }
    function hit(e) {
      const ctm=svg.getScreenCTM();
      if(!ctm) return -1;
      const p=svg.createSVGPoint();
      p.x=e.clientX;p.y=e.clientY;
      const {x,y}=p.matrixTransform(ctm.inverse());
      const col=Math.floor((x-10)/76),row=Math.floor((y-10)/76);
      return col<0 || col>4 || row<0 || row>4 ? -1 : row*5+col;
    }
    return {draw,hit};
  }
  // At most one animation frame is outstanding for the entire page.
  let active=null;
  const pause=()=>{if(active) active.stop()};
  function clock({slider,button,update,playing,interval,reduce}) {
    let running=false,frame=0,startTime=null,initial=0,time=0,max=1;
    function stop(){
      if(running) cancelAnimationFrame(frame);
      running=false; startTime=null;
      if(active===api) active=null;
      playing(false,time>=max);
    }
    function show(value,quiet=false) {
      time=clamp(value,0,max);
      if(reduce()) time=Math.round(time);
      slider.value=String(time);
      update(time,running,quiet);
      if(!running) playing(false,time>=max);
    }
    function tick(now) {
      if(!running) return;
      if(startTime===null)startTime=now;
      const at=initial+(now-startTime)/interval();
      if(at>=max){stop(); show(max);return}
      if(!reduce() || Math.floor(at)!==time) show(reduce()?Math.floor(at):at,true);
      frame=requestAnimationFrame(tick);
    }
    function toggle(){
      if(running){stop();show(time);return}
      pause();
      if(time>=max)show(0);
      initial=time;running=true;active=api;
      playing(true,false);frame=requestAnimationFrame(tick);
    }
    function seek(value){stop();show(value)}
    function step(sign){seek(sign>0?Math.floor(time+1e-6)+1:Math.ceil(time-1e-6)-1)}
    function key(e) {
      if(e.altKey||e.metaKey||e.ctrlKey||e.isComposing)return;
      switch(e.key) {
        case ' ':if(!e.repeat)toggle();break;
        case 'Escape':seek(time);break;
        case 'ArrowLeft':case 'ArrowDown':step(-1);break;
        case 'ArrowRight':case 'ArrowUp':step(1);break;
        case 'Home':seek(0);break;
        case 'End':seek(max);break;
        default:return;
      }
      e.preventDefault();
    }
    const api={stop,seek,toggle,step,key,get time(){return time},
      set(n,t=0){stop();max=n;slider.max=String(n);show(t)},
      retime(){initial=time;startTime=null},
      refresh(){show(time,true)}};
    slider.addEventListener('input',()=>seek(Number(slider.value)));
    slider.addEventListener('keydown',key);
    button.addEventListener('click',toggle);
    return api;
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
  window.addEventListener('pagehide',pause);
  globalThis.SproutScene=Object.freeze({scene,clock,pause,txt,pos,points,grid,attrs,piece,clamp});
})();
