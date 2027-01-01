const fs=require('fs'),assert=require('node:assert/strict');
const {JSDOM,VirtualConsole}=require('jsdom');
const html=fs.readFileSync('Red-River-Run-9.html','utf8');
const proxy=()=>new Proxy({},{get(t,k){return ()=>{}}});
async function test(w,h,mobile,storable,saved){
 let raf,err=[],clock=0,n=0,draws=0;const check=(ok,name)=>{n++;assert.ok(ok,name+' '+err.join(' '))}
 const gl=new Proxy({FRAMEBUFFER_COMPLETE:36053,checkFramebufferStatus:()=>36053,getShaderParameter:()=>true,getProgramParameter:()=>true,drawArrays:()=>draws++},{get(t,k){return k in t?t[k]:k.toUpperCase()===k?1:()=>({})}});
 const log=new VirtualConsole();
 log.on('jsdomError',e=>err.push(e.message));log.on('error',e=>err.push(String(e.stack||e)));
 const dom=new JSDOM(html,{url:storable?'https://unit.invalid/':'file:///offline.html',runScripts:'dangerously',virtualConsole:log,beforeParse(win){
  win.innerWidth=w;win.innerHeight=h;win.devicePixelRatio=mobile?3:2;
  win.requestAnimationFrame=a=>{if(a.name==='frame')raf=a;else a();return 0};win.cancelAnimationFrame=()=>{};win.matchMedia=()=>({matches:mobile});win.HTMLImageElement.prototype.decode=()=>Promise.resolve();
  win.HTMLCanvasElement.prototype.getContext=function(type){return type==='webgl2'?gl:new Proxy({measureText(s){return {width:s.length*8}},createLinearGradient(){return {addColorStop(){}}},getImageData(){return {data:new Uint8Array(4)}}},{get(t,k){return t[k]||(()=>{})}})};
  win.HTMLElement.prototype.setPointerCapture=()=>{};
  if(saved)for(const k in saved)win.localStorage.setItem(k,saved[k]);
 }});
 const win=dom.window,doc=win.document,$=id=>doc.getElementById(id),state=expr=>win.eval(expr);
 const click=id=>$(id).click(),act=k=>doc.querySelector('[data-act="'+k+'"]').click();
 const key=(code,r=true)=>win.dispatchEvent(new win.KeyboardEvent(r?'keydown':'keyup',{code}));
 function step(dt=50){clock+=dt;raf(clock)}
 function tap(id,on){$(id).dispatchEvent(new win.Event(on?'pointerdown':'pointerup',{bubbles:true}))}
 await new Promise(r=>setImmediate(r));check(!err.length,err.join(', '));
 check(state("mode==='menu'&&THREE.REVISION==='160'&&world.places.length===16"),'title and scene');
 check(!$('intro').hidden&&$('hud').hidden&&$('loading').hidden,'loading finished');
 check(state('fullRide&&scale===1&&GUIDE.length>=32'),'quick');
 if(saved){
  check(state('weatherIndex===0&&sunlit===1&&!soundOn')&&$('weather').textContent.includes('Low sun'),'saved weather and sound');
  check($('sound').getAttribute('aria-label')==='Turn on sound','saved sound label');
  click('weather');click('sound');
  check(win.localStorage.getItem('rr-v9-weather')==='1'&&win.localStorage.getItem('rr-v9-sound')==='on','settings stored');
  click('start');step();check($('location').textContent==='Lockport','start label');
  check(!err.length,err.join(', '));console.log({saved,n});win.close();return
 }
 check(state('sunlit===0&&weatherIndex===2')&&$('weather').textContent.includes('Flurries'),'overcast start');
 click('weather');step();check(state('sunlit===1&&weatherIndex===0')&&$('weather').textContent.includes('Low sun'),'low sun');
 click('weather');step();check(state('sunlit===1&&weatherIndex===1'),'midday');
 click('weather');step();check(state('sunlit===0&&weatherIndex===2'),'back to flurries');
 check(state('cameraMode===2&&game.camera(1.7,1).cockpit'),'first-person default');
 click('chasePick');check(state('cameraMode===0'),'classic chase');
 key('KeyC');check(state('cameraMode===1'),'close chase');
 key('KeyC');check(state('cameraMode===2'),'rider');
 click('sound');click('controls');check(doc.getElementById('modalTitle').textContent==='Controls','controls');act('back');
 click('display');act('overlay');check(doc.body.classList.contains('scenery'),'scenery on');act('overlay');check(!doc.body.classList.contains('scenery'),'scenery off');act('set-high');act('back');step();check(state('quality<1'),'high');

 console.log(state('world.places.map(p=>p.name)'),state('GUIDE.length'));
 click('long');step();check(doc.querySelectorAll('.rg-item').length===state('GUIDE.length'),'guide opened');
doc.querySelector('.rg-refs').click();
 const refs=doc.querySelector('#rr-sources'),book=refs.querySelector('input'),nlinks=()=>refs.querySelectorAll('.rf-items a').length;
 check(nlinks()===state('PHOTO_INDEX.length')&&nlinks()>400,'references open');
 const type=refs.querySelector('.rf-type');type.value='Video';type.dispatchEvent(new win.Event('change'));check(nlinks()===22,'video count');
 book.value='lockport';book.dispatchEvent(new win.Event('input'));check(nlinks()>1&&nlinks()<22,'filter videos');
 for(const link of refs.querySelectorAll('a'))if(!link.href.startsWith('https:')||!link.rel.includes('noopener'))throw Error('unsafe link');
 refs.querySelector('.rf-close').click();check(!doc.querySelector('#rr-sources')&&doc.querySelector('#rr-guide'),'back to map');
 doc.querySelector('.rg-aerial').click();doc.querySelector('.rg-in').click();check(!err.length,'3D guide');
 doc.querySelector('.rg-water').click();step();
 check(doc.querySelector('.rg-water').getAttribute('aria-pressed')==='true','ice camera selected');
 doc.querySelectorAll('.rg-item')[5].click();step();
 check(!doc.querySelector('.rg-parked').hidden,'vehicles available');
 doc.querySelector('.rg-cars').click();step();
 for(let j=0;j<11;j++){
  const caption=doc.querySelector('.rg-cars').textContent;
  check(caption.includes([1,5,9].includes(j)?'SUV':'Pickup')&&caption.includes((j+1)+' / 11'),'vehicle '+j+' '+caption);
  doc.querySelector('.rg-nextcar').click();step();
 }
 doc.querySelector('.rg-in').click();doc.querySelector('.rg-out').click();step();
 doc.querySelector('.rg-cars').click();step();
 check(doc.querySelector('.rg-nextcar').hidden,'exit vehicles');
 for(const it of doc.querySelectorAll('.rg-item')){
   it.click();doc.querySelector('.rg-refs').click();
   const ref=doc.querySelector('#rr-sources');check(ref.querySelectorAll('.rf-items a').length>0&&ref.querySelector('input').value,'matched sources for '+it.textContent);
   ref.querySelector('.rf-close').click();
 }
 doc.querySelector('.rg-aerial').click();doc.querySelector('.rg-out').click();step();
 check(doc.querySelector('.rg-water').getAttribute('aria-pressed')==='false','left ice camera');
 doc.querySelector('.rg-site').click();doc.querySelector('.rg-route').click();
 const search=doc.querySelector('#rr-guide input');search.value='riverside';search.dispatchEvent(new win.Event('input'));
 const sites=doc.querySelectorAll('.rg-item:not([hidden])');check(sites.length===1,'found the diner');
 sites[0].click();doc.querySelector('.rg-ride').click();check(state('mode==="ride"&&practice===1&&a.s>11500&&guideStart.name==="Riverside Grill"'),'POI ride');
 click('pause');act('restart');check(state('a.s>11500&&guideStart.name==="Riverside Grill"'),'restart POI');
 click('pause');act('home');click('long');doc.querySelector('.rg-close').click();check(!doc.querySelector('#rr-guide'),'map closed');
  click('map');check(doc.querySelectorAll('#stops li').length===7,'landmarks');
 act('ride-2');check(state('practice===2&&mode==="ride"&&a.s>3000'),'practice launch');
 for(let i=0;i<11;i++)step(95);
 check(!$('hud').hidden&&state('transition===1'),'HUD');
 key('KeyJ');for(let j=0;j<6;j++)step(80);key('KeyJ',false);
 check(state('pan<-1.2&&a.velocity===0'),'left pan');
 key('KeyH');check(state('cleanView'),'H key on');key('KeyH',false);key('KeyH');check(!state('cleanView'),'H key off');key('KeyH',false);key('KeyL');for(let j=0;j<7;j++)step(80);key('KeyL',false);
 check(state('pan>1.2&&a.velocity===0'),'right pan');
 for(let j=0;j<10;j++)step(80);
 check(state('Math.abs(pan)<.005'),'recenter');
 const canvas=$('world');canvas.onpointerdown({button:0,pointerId:12,clientX:46,clientY:30,preventDefault(){}});
 canvas.onpointermove({pointerId:12,clientX:w*.75,clientY:150});step(85);
 check(state('pan<-.71 && tilt<0'),'touch look');
 canvas.onpointerup({pointerId:12});for(let j=0;j<11;j++)step(85);
 check(state('Math.abs(pan)<.01&&tilt>-.002'),'release look');
 click('camera');step();check(state('cameraMode===0'),'chase');click('camera');step();check(state('cameraMode===1'),'near chase');click('camera');step();check(state('cameraMode===2&&game.camera(1.7,1).cockpit')&&!$('camera').hidden,'camera in ride');
 if(mobile)tap('gas',true);else key('KeyW');
 for(let i=0;i<10;i++)step(90);
 check(state('a.velocity>1&&distance>0&&elapsed>0'),'accelerate');
 if(mobile)tap('gas',false);else key('KeyW',false);
 if(mobile)tap('brake',true);else key('KeyS');
 for(let i=0;i<11;i++)step(95);
 check(state('a.velocity===0'),'brakes');
 if(mobile)tap('brake',false);else key('KeyS',false);
 if(mobile)tap('rev',true);else key('KeyQ');
 for(let i=0;i<10;i++)step(95);
 check(state('a.velocity<0'),'reverse');
 if(mobile)tap('rev',false);else key('KeyQ',false);
 click('pause');
 const before=state('JSON.stringify([game.snapshot(),elapsed,distance,record,cameraMode])');
 act('watch');step();step(100);
 check(state("mode==='replay'&&replay.progress>0")&&!$('film').hidden,'open replay');
 click('filmRate');key('KeyC');step();
 check(state('replay.speed===.5&&replay.view===1&&replay.camera(1.7).cockpit'),'slow rider view');
 click('filmPlay');const t=state('replay.progress');step(100);
 check(state('replay.paused&&replay.progress')===t,'pause replay');
 click('filmPlay');click('filmRate');for(let i=0;i<33;i++)step(100);
 check($('filmPlay').textContent==='Again'&&state('replay.progress===1'),'replay ends');
 click('filmPlay');step();check(state('replay.progress===0'),'repeat replay');
 key('Escape');check(state("mode==='pause'")&&$('film').hidden,'back to pause');
 check(before===state('JSON.stringify([game.snapshot(),elapsed,distance,record,cameraMode])'),'unchanged live ride');
 act('resume');step();
 click('recover');check(state('recorder.seconds===0'),'recover discards old replay');check(state('a.velocity===0&&abs(a.offset)<1e-8'),'recover');
 click('pause');act('graphics');act('set-smooth');act('back');act('resume');step();check(state('quality>1.24'),'smooth mode');
 key('Escape');act('restart');check(state('practice===2&&a.s>3000'),'practice restart');
 state('a.s=END;finish()');check(!state('record')&&doc.getElementById('dialog').textContent.includes('Practice start'),'no record while practising');
 state("for(let i=0;i<130;i++)recorder.record(game,{})");
 state("panel('finish')");act('watch');step();click('filmExit');
 check(state("mode==='finish'&&page==='finish'"),'replay back to finish');
 act('home');step();check(state("fullRide&&world.places.length===16&&game.state.s===62"),'reset to quick');
 click('display');act('set-auto');act('back');
 state('for(let j=0;j<200;j++)adaptFrame(.041)');check(state('auto<.8'),'reduce resolution');
 state('for(let j=0;j<1100;j++)adaptFrame(.01667)');check(state('auto===1'),'recover resolution');
 click('start');check(state('!practice&&mode==="ride"'),'start timed');
 state('elapsed=92;started=true;a.s=marks[1][1]+.02;noteSplit(timing.update(a.s,elapsed));showHud()');
 check(!$('pass').hidden&&$('passName').textContent==='Little Britain','split card');
 click('pause');act('splits');check(doc.getElementById('dialog').textContent.includes('Little Britain'),'splits in pause');
 act('back');act('resume');state('elapsed=487;a.s=END;finish()');
 check(doc.querySelectorAll('.splitRow').length===7&&doc.getElementById('dialog').textContent.includes('First time recorded'),'all splits logged');check(state('record===487'),'quick record');
 act('home');check(state('record===487'),'record on menu');
 click('start');state('elapsed=2100;a.s=END;finish()');act('home');
 check(state('record===487'),'best time stored');
 click('start');state('elapsed=94;started=true;a.s=marks[1][1]+.02;noteSplit(timing.update(a.s,elapsed));showHud()');
 check(!$('gap').hidden&&$('gap').textContent.includes('+2.00'),'live delta');
 state('elapsed=485;a.s=END;finish()');
 check(doc.getElementById('dialog').textContent.includes('New personal best')&&doc.querySelectorAll('.splitRow').length===7,'faster finish');
 act('restart');state('elapsed=505;a.s=END;finish()');
 check(state("record===485 && timing.newBest===false"),'slower finish');
 act('home');check(!$('personal').hidden,'best visible menu');
 check(!err.length,err.join(', '));
 console.log({w,h,mobile,storable,n,draws});win.close()
}
// Release the previous WebGL mock, DOM and decoded texture set between devices.
const cases=[[1440,900,false,true],[430,932,true,false],[852,393,true,true],[1440,900,false,true,{'rr-v9-weather':'0','rr-v9-sound':'off'}]];
if(process.argv[2])test(...cases[Number(process.argv[2])]).catch(e=>{console.error(e);process.exit(1)});
else for(let i=0;i<cases.length;i++)require('node:child_process').execFileSync(process.execPath,[__filename,String(i)],{stdio:'inherit'});
