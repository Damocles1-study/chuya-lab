/* A complete little binary classifier. Four corners plus eight optional points.
 * The interior grid is never used in a gradient calculation. */
(()=>{
 'use strict'
 const corners=Object.freeze([[0,0,0],[0,1,1],[1,0,1],[1,1,0]].map(Object.freeze))
 const target=(left,right)=>Number((left>=.5)!==(right>=.5))
 const size=10
 const decide=p=>+(p>.5+1e-9)
 const examples=extra=>{
  if(!extra)return corners
  const plus=[...corners]
  // Balanced, separate from every test point. Never train on the test grid.
  for(const a of [.4,.6])for(const b of [.1,.9])for(const [x,y] of [[a,b],[b,a]])plus.push([x,y,target(x,y)])
  return plus
 }
 const check=(b,msg)=>{if(!b)throw RangeError(msg)}
 function start(mode='hidden',seed=17){
  check(['line','hidden','zero'].includes(mode)&&Number.isInteger(seed)&&seed>=0&&seed<65536,'核对初始化方式和种子')
  let x=seed
  const draw=()=>{x=(Math.imul(1664525,x)+1013904223)>>>0;return x/2147483648-1}
  return Array.from({length:mode==='line'?3:13},()=>mode==='zero'?0:draw())
 }
 const sigmoid=x=>x<0?Math.exp(x)/(1+Math.exp(x)):1/(1+Math.exp(-x))
 function forward(p,left,right){
  const x=2*left-1,y=2*right-1
  if(p.length===3)return sigmoid(x*p[0]+y*p[1]+p[2])
  return sigmoid(p[12]+p[9]*Math.tanh(p[0]*x+p[1]*y+p[2])+p[10]*Math.tanh(p[3]*x+p[4]*y+p[5])+p[11]*Math.tanh(p[6]*x+p[7]*y+p[8]))
 }
 function backward(p,extra=false){
  const group=examples(extra)
  check([3,13].includes(p.length)&&p.every(Number.isFinite),'请使用 3 或 13 个有限参数')
  let loss=0,correct=0
  const g=p.map(()=>0),observed=[]
  for(const [a,b,t] of group){
   const x=2*a-1,y=2*b-1,h=[]
   let z=p[p.length-1]
   if(p.length===3)z+=p[0]*x+p[1]*y
   else for(let j=0;j<3;j++){
    h[j]=Math.tanh(p[3*j]*x+p[3*j+1]*y+p[3*j+2])
    z+=h[j]*p[9+j]
   }
   const value=sigmoid(z),delta=(value-t)/group.length
   loss+=(Math.max(z,0)-t*z+Math.log1p(Math.exp(-Math.abs(z))))/group.length
   observed.push(value)
   if(observed.length<=4&&decide(value)===t)correct++
   g[g.length-1]+=delta
   if(p.length===3){g[0]+=x*delta;g[1]+=y*delta}
   else for(let j=0;j<3;j++){
    const inner=delta*p[9+j]*(1-h[j]*h[j])
    g[3*j]+=x*inner;g[3*j+1]+=y*inner;g[3*j+2]+=inner
    g[9+j]+=h[j]*delta
   }
  }
  return {loss,correct,g,observed}
 }
 function test(p){
  let correct=0
  const misses=[]
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
   const a=(i+.5)/size,b=(j+.5)/size
   if(decide(forward(p,a,b))===target(a,b))correct++
   else misses.push([i*10+5,j*10+5])
  }
  return {correct,misses}
 }
 function train(mode='hidden',eta=.6,epochs=240,seed=17,extra=false){
  check(Number.isFinite(eta)&&eta>=0&&eta<=2&&Number.isInteger(epochs)&&epochs>=0&&epochs<=500,'核对训练次数与步长')
  const frames=[]
  let p=start(mode,seed)
  for(let i=0;i<=epochs;i++){
   const row=backward(p,extra),measured=test(p)
   frames.push({epoch:i,p,...row,grid:measured.correct})
   if(i!==epochs)p=p.map((w,k)=>w-eta*row.g[k])
  }
  return frames
 }
 const names=['左灯 → 隐层 1','右灯 → 隐层 1','隐层 1 偏置','左灯 → 隐层 2','右灯 → 隐层 2','隐层 2 偏置','左灯 → 隐层 3','右灯 → 隐层 3','隐层 3 偏置','隐层 1 → 输出','隐层 2 → 输出','隐层 3 → 输出','输出偏置']
 const labels=mode=>mode==='line'?['左灯 → 输出','右灯 → 输出','输出偏置']:names.slice()
 globalThis.Glow=Object.freeze({corners,target,decide,examples,start,forward,backward,test,train,labels})
})()
