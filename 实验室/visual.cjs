// node 实验室/visual.cjs chrome [new-screenshot-directory]
// node 实验室/visual.cjs webkit
// All interactions use fresh ephemeral contexts and the embedded synthetic experiments.
'use strict'
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict')
const {createRequire}=require('node:module'), {execFileSync}=require('node:child_process')
const {pathToFileURL,fileURLToPath}=require('node:url')
const root=path.resolve(__dirname,'..'), read=name=>fs.readFileSync(path.join(root,name),'utf8')
const url=name=>pathToFileURL(path.join(root,name)).href
const names=['初芽.html','双灯.html','合行/index.html','成长记录.html','绕路.html','记路.html','看路.html','问路.html','惜电.html']
const originals=['index.html','记路/index.html','看路/index.html','问路/index.html','惜电/index.html']
const [engine,images]=process.argv.slice(2)
if(!['chrome','webkit'].includes(engine)||process.env.CODEX_SANDBOX||
   (process.platform==='darwin'&&execFileSync('launchctl',['managername'],{encoding:'utf8'}).trim()!=='Aqua'))process.exit(77)
const scripts=s=>Array.from(s.matchAll(/<script[^>]*>[\s\S]*?<\/script>/g),m=>m[0])
for(const [i,old] of originals.entries()){
  const modern=names[i+4]
  assert.deepEqual(scripts(read(modern)),scripts(read(old)),modern+' embedded observations and scripts')
}
let pw
try{pw=createRequire(path.join(path.dirname(process.execPath),'..','package.json'))('playwright')}
catch{pw=require('playwright')}
const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const allowed=new Set([...names,'mountains.png','实验室/ridge.svg','实验室/pool.svg',
  ...['glow.js','glow-ui.js','glow.css','lab.css','night.css','studies.css','observations.js','engine.js','scene.js','lab.js','evidence.js'].map(n=>'实验室/'+n),
  ...['style.css','data.js','engine.js','scene.js','lab.js'].map(n=>'合行/'+n)].map(url))
const sizes=[[320,690],[390,844],[620,890],[621,900],[820,1180],[865,880],[866,880],[1280,860],[1366,768],[1550,980]]
const report={engine,viewports:0,actions:0,shots:0,network:[],errors:[]}
async function checkScreen(page,label) {
  const info=await page.evaluate(()=>{
    const unique=new Set(),duplicate=[]
    for(const el of document.querySelectorAll('[id]')){
      if(unique.has(el.id))duplicate.push(el.id)
      unique.add(el.id)
    }
    const anchors=Array.from(document.querySelectorAll('a[href]'),a=>a.href)
    const outside=Array.from(document.querySelectorAll('main,header,footer,h1,h2,h3,button,select,input,summary,a,canvas,figure')).filter(el=>{
      const b=el.getBoundingClientRect()
      if(!b.width||!b.height||el.closest('[hidden],.sr,.defs')||getComputedStyle(el).visibility==='hidden')return false
      return (b.right>innerWidth+1||b.x< -1)
    }).map(el=>el.id||el.className||el.tagName)
    for(const row of document.querySelectorAll('.deck2 .battery')){
      const [name,bars,remaining]=Array.from(row.children,e=>e.getBoundingClientRect())
      if(name.right>bars.left || bars.right>remaining.left || bars.width<96 ||
         remaining.right>innerWidth || row.lastElementChild.scrollWidth>remaining.width+1)
        outside.push(row.lastElementChild.id)
    }
    return {overflow:document.documentElement.scrollWidth-innerWidth,outside,duplicate,anchors}
  })
  assert(info.overflow<=1,label+' viewport width '+info.overflow)
  assert.deepEqual(info.outside,[],label+' outside '+info.outside)
  assert.deepEqual(info.duplicate,[],label+' duplicate '+info.duplicate)
  for(const href of info.anchors) {
    const absolute=new URL(href)
    assert.equal(absolute.protocol,'file:')
    const p=fileURLToPath(absolute)
    assert(p.startsWith(root+'/')&&fs.existsSync(p),label+' broken link '+href)
    if(absolute.hash){
      const html=fs.readFileSync(p,'utf8')
      assert(html.includes('id="'+absolute.hash.slice(1)+'"'),href)
    }
  }
  report.viewports++
}
async function runStudy(page,i,click,snap) {
  const text=id=>page.locator(id).textContent(), key=(id,k)=>page.locator(id).press(k)
  const state=(id,k)=>page.locator(id).getAttribute(k)
  const aim=async id=>page.locator(id).evaluate(el=>el.scrollIntoView({block:'center'}))
  const prediction=async(guess,score,sign,answer)=>{
    assert.equal(await text('#prediction'),guess)
    assert.equal(await text('#scoreText'),'分数 '+score)
    assert.equal(await text('#matchSign'),sign)
    assert.equal(await text('#answerText'),answer)
    assert(await page.evaluate(({guess,score,answer})=>{
      const $=s=>document.querySelector(s), style=s=>getComputedStyle($(s))
      const x=Math.round(104+7.75*$('#left').value),y=Math.round(580-5.35*$('#right').value)
      const pixel=$('#field').getContext('2d').getImageData(x,y,1,1).data
      const colour=style(guess==='猜出发'?'.thread .gold':'.thread .violet').backgroundColor
      return pixel.every(v=>v>=250) && style('#prediction').color===colour &&
        style('#answerText').color!==colour && style('#scoreText').color!==colour &&
        $('#field').getAttribute('aria-label').includes(guess+'，分数 '+score+'，'+answer)
    },{guess,score,answer}))
  }
  const energy=async(spent,leftA,leftB)=>{
    const timer='已用 '+spent+' / 12 格电'
    assert.equal(await text('#timer'),timer)
    assert((await state('#time','aria-valuetext')).startsWith(timer))
    for(const [id,remaining] of [['A',leftA],['B',leftB]]){
      assert.equal(await text('#left'+id),'剩余 '+remaining+' / 12')
      assert.equal(await state('#charge'+id,'aria-label'),'还剩 '+remaining+' / 12 格电')
    }
  }
  switch(i){
    case 0:
      assert.match(await text('#outcome'),/先向下/)
      await click('[data-order="forward"]')
      assert.match(await text('#outcome'),/没到太阳/)
      await click('#reset')
      await click('#draw')
      await key('#map','ArrowRight');await key('#map','ArrowRight')
      assert.match(await text('#drawTip'),/石头/)
      await aim('#desk');await snap('wall')
      await key('#map','Escape')
      await click('#draw')
      for(const k of ['Down','Down','Right','Right','Right','Down'])await key('#map','Arrow'+k)
      await key('#map','Enter')
      assert.equal(await page.evaluate(()=>document.activeElement.id),'play')
      await key('#map','End');assert.match(await text('#moment'),/24 号格/)
      await aim('#desk');await snap('arrival')
      await key('#map','Home');await key('#map','ArrowRight')
      assert.match(await text('#moment'),/第 5 步/)
      await click('#play');await page.waitForFunction(()=>Number(document.getElementById('time').value)>=2)
      await click('#play');assert.equal(await text('#playText'),'播放')
      await page.locator('#formula').fill('q/0');await click('#use')
      assert.match(await text('#testFormula'),/没有换表/)
      await page.locator('#formula').fill('q+a*(r+g*v-q)');await click('#use')
      assert.match(await text('#testFormula'),/8 个小例/)
      for(let k=0;k<5;k++){
        await click('[data-stage="'+k+'"]')
        assert.equal(await state('#studyLink','href'),names[k+4])
        assert.equal(await state('#original','href'),originals[k])
      }
      await aim('#proofBody');await snap('comparison')
      break
    case 1:
      await prediction('猜留下','0.425','×','应该出发')
      await click('#end');assert.equal(await text('#holdout'),'80 / 100')
      await prediction('猜出发','0.535','✓','猜对了')
      await page.evaluate(()=>scrollTo(0,0));await snap('correct')
      await click('#extra');assert.equal(await text('#holdout'),'59 / 100')
      await key('#left','End');await key('#right','Home')
      assert.equal(await state('#leftLight','opacity'),'1');assert.equal(await state('#rightLight','opacity'),'0')
      await prediction('猜留下','0.498','×','应该出发')
      await page.evaluate(()=>scrollTo(0,0));await snap('extra')
      await page.locator('#architecture').selectOption('zero')
      assert.equal(await text('#holdout'),'50 / 100')
      await key('#left','Home');await prediction('猜留下','0.500','✓','猜对了')
      await click('#restart');await key('#field','ArrowRight')
      assert.equal(await text('#leftV'),'36%')
      await page.locator('#manual summary').click()
      await page.locator('#gradientRows tr').first().waitFor()
      assert.equal(await page.locator('#gradientRows tr').count(),4)
      assert(await page.locator('#manual .tablewrap').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
      await aim('#manual table');await snap('manual')
      break
    case 2:
      await energy(3,9,9)
      assert.equal(await text('#gap'),'29')
      assert(await page.locator('#second').isHidden())
      await click('#truth');assert.match(await text('#truthText'),/右/)
      await click('#next');assert.equal(await text('#gap'),'1,937')
      assert(await page.locator('#second').isVisible())
      await energy(4,8,8)
      await aim('#desk');await snap('retake')
      await page.locator('#mapDesc').evaluate(e=>{
        if(innerWidth<=865)scrollTo(0,scrollY+e.getBoundingClientRect().top-28)
        else document.getElementById('chargeA').scrollIntoView({block:'center'})
      })
      await snap('remaining')
      await key('#map','End')
      assert.match(await text('#lineA'),/停在 23/);assert.match(await text('#lineB'),/已到 24/)
      await energy(12,0,0)
      await key('#map','Home');await energy(0,12,12)
      await page.locator('#story').selectOption('gain')
      await key('#map','End');assert.match(await text('#insight'),/回环/)
      await key('#map','+');assert.equal(await text('#magnify'),'110%')
      await key('#map','-');assert.equal(await text('#magnify'),'100%')
      await page.locator('#group').selectOption('rotated')
      assert.match(await text('#verdict'),/329/)
      break
    case 3:
      await click('#down');assert.match(await text('#result'),/向右/)
      await click('#edge');await click('#finish');assert.match(await text('#position'),/太阳/)
      await aim('#first');await snap('memory')
      await click('#retry');assert.equal(await page.evaluate(()=>document.activeElement.id),'down')
      assert.deepEqual(await page.locator('.card').evaluateAll(es=>es.map(e=>e.getAttribute('href'))),names.slice(4))
      break
    case 4:
      await click('#step');assert.match(await text('#steps'),/1 \/ 24/)
      await click('[data-idx="2"]');assert(await page.locator('#restore').isEnabled())
      await click('#restore');assert(await page.locator('#restore').isDisabled())
      await click('#cold');assert.equal(await state('#cold','aria-pressed'),'true')
      break
    case 5:
      await click('#branch');assert.match(await text('#pos'),/[1-9]/)
      await click('#next');assert.match(await text('#pos'),/0/)
      await click('#tie');assert.equal(await page.locator('.arena').count(),2)
      break
    case 6:
      await click('#center');assert.equal(await page.locator('#dx').inputValue(),'0')
      await click('#hard');assert.equal(await page.locator('#methods button').count(),3)
      await click('#reset');assert(await page.locator('#template').isVisible())
      break
    case 7:
      await click('#view');await click('#retake');await click('#skip')
      assert.equal(await page.locator('#alternatives button').count(),3)
      await aim('.game');await snap('decision')
      await click('#showRoute');await click('#again');assert(await page.locator('#choices').isVisible())
      break
    case 8:
      assert.match(await text('#liveCount'),/206/)
      await click('#play');await click('#play');assert.match(await text('#decision'),/未到达/)
      await click('#off');assert.match(await text('#liveCount'),/208/)
      await click('#play');await click('#play');assert.match(await text('#decision'),/12 格电到达/)
      await aim('.console');await snap('saved')
      break
  }
  report.actions++
}
;(async()=>{
  if(images)fs.mkdirSync(images,{recursive:false})
  const browser=engine==='webkit'?await pw.webkit.launch({headless:true}):
    await pw.chromium.launch({headless:true,...(fs.existsSync(chrome)?{executablePath:chrome}:{})})
  try{
    report.version=browser.version()
    for(const [width,height] of sizes){
      const ctx=await browser.newContext({offline:engine!=='webkit',acceptDownloads:false,serviceWorkers:'block',
        viewport:{width,height},locale:'zh-CN',hasTouch:width<=865,reducedMotion:'reduce'})
      try{
        await ctx.route('**/*',route=>{
          const addr=route.request().url().split('#')[0]
          if(allowed.has(addr))return route.continue()
          report.network.push(addr.slice(0,110));return route.abort()
        })
        const page=await ctx.newPage()
        page.setDefaultTimeout(5500)
        page.on('pageerror',e=>report.errors.push(String(e).slice(0,200)))
        page.on('dialog',d=>{report.errors.push(d.type());d.dismiss()})
        page.on('console',c=>{if(c.type()==='error')report.errors.push(c.text().slice(0,200))})
        const click=selector=>width<=865?page.locator(selector).tap():page.locator(selector).click()
        for(const [i,file] of names.entries()){
          const label=engine+'-'+i+'-'+width+'x'+height
          const snap=async(suffix='')=>{
            if(!images)return
            const target=path.join(images,label+(suffix?'-'+suffix:'')+'.png')
            assert(!fs.existsSync(target))
            await page.screenshot({path:target,caret:'initial'})
            report.shots++
          }
          await page.goto(url(file),{waitUntil:'load'})
          await page.evaluate(()=>document.fonts.ready)
          await checkScreen(page,label)
          if([320,390,820,1280,1366].includes(width))await snap()
          if([390,820,1280].includes(width)){
            try{await runStudy(page,i,click,snap);await checkScreen(page,label+' after')}
            catch(e){console.error('Failed at '+label);throw e}
          }
        }
        assert.equal(ctx.pages().length,1)
      }finally{await ctx.close()}
    }
    assert.deepEqual(report.network,[]);assert.deepEqual(report.errors,[])
  }finally{
    await browser.close()
    console.log(JSON.stringify(report))
  }
})().catch(e=>{console.error(e);process.exitCode=1})
