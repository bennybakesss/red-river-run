const paths={
 camera:'M3 6.5h4.6L9.3 4h5.4l1.7 2.5H21a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7.5a1 1 0 0 1 1-1ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
 sliders:'M3 5h4m4 0h10M3 12h10m4 0h4M3 19h4m4 0h10M7 5a2 2 0 1 0 4 0a2 2 0 1 0-4 0m6 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0m-6 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0',fold:'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3V5Zm7-3v17m6-14v17',
 arrow:'M4 12h16M13 5l7 7-7 7',controls:'M7 6h10c3 0 4 4 5 10 0 3-2.6 4-4.5 2l-2.4-2.7H8.9L6.5 18C4.6 20 2 19 2 16 3 10 4 6 7 6ZM6 11h4m-2-2v4m7-1h.2m2.4-2h.2',snow:'M12 1v22M2.5 6.5l19 11m-19 0 19-11M9 3l3 3 3-3m-6 18 3-3 3 3M2.5 10l4-1.2-1.1-4m13.2 14.4-1.1-4 4-1.2M5.4 19.2l1.1-4-4-1.2M21.5 10l-4-1.2 1.1-4',
 clock:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0M12 6.5v6l4 2.3',trail:'M15 3h-4.5a3 3 0 0 0 0 6h5.8a4.6 4.6 0 1 1 0 9.2H9M17 1v5M3 18a2.3 2.3 0 1 0 4.6 0A2.3 2.3 0 1 0 3 18',
 reset:'M3 11a9 9 0 1 1 2 7M3 4v7h7',sound:'M3 9h4l5-4v14l-5-4H3ZM16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14',mute:'M3 9h4l5-4v14l-5-4H3ZM17 9l5 6m0-6-5 6',
 full:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',shrink:'M9 3v6H3m12-6v6h6M3 15h6v6m6 0v-6h6',pause:'M8 5v14M16 5v14',
 left:'M15.8 5 8 12l7.8 7',right:'M8.2 5l7.8 7-7.8 7',go:'M5 16l7-7 7 7M5 10l7-7 7 7',close:'M5 5L19 19M19 5L5 19'
};
function icon(k){return '<svg class="line" aria-hidden="true" viewBox="0 0 24 24"><path stroke-width="'+(k==='pause'?3.5:k==='left'||k==='right'?2.7:1.85)+'" d="'+paths[k]+'"/></svg>'}
document.querySelectorAll('[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon));
const canvas=$('world'),dialog=$('dialog'),modal=$('modal'),radar=$('radar').getContext('2d'),timerText=t=>floor(t/60)+':'+String(floor(t%60)).padStart(2,'0');
let gpu,world,ride,game,a,mode='loading',page='',elapsed=0,topSpeed=0,distance=0,started=false,travelled=0,transition=0,lastFrame=0,acc=0,quality=1,auto=1,fpsFrames=0,totalTime=0,notifyUntil=0,notification='',dirty=true,record=0,hudTime=0;
let touch=navigator.maxTouchPoints>0||matchMedia('(pointer:coarse)').matches,soundOn=true;
function weatherLabel(){
 const weather=$('weather'),sun='<svg class="line" aria-hidden="true" viewBox="0 0 24 24" stroke-width="1.8"><circle cx="12" cy="12" r="4.6"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/></svg>';
 const labels=['Low sun','Midday','Flurries'];
 weather.innerHTML=(sunlit?sun:icon('snow'))+labels[weatherIndex];
 weather.setAttribute('aria-label',labels[weatherIndex]+'. Switch to '+labels[(weatherIndex+1)%3]);
 weather.title='Change conditions · '+labels[weatherIndex];
}
function setWeather(i){weatherIndex=i;sunlit=i===2?0:1;weatherLabel();dirty=true}
$('weather').onclick=()=>{
 setWeather((weatherIndex+1)%3);
 try{localStorage.setItem('rr-v9-weather',String(weatherIndex))}catch{}
};
try{const saved=localStorage.getItem('rr-v9-weather');if(['0','1','2'].includes(saved))weatherIndex=Number(saved)}catch{}
setWeather(weatherIndex);
const audio=makeAudio(),keys=new Set(),fingers=new Map();
document.body.classList.toggle('touch',touch);
let displayMode='auto',stable=0;
try{const saved=localStorage.getItem('rr-v2-graphics');if(['auto','high','smooth'].includes(saved))displayMode=saved}catch{}
let cleanView=false;
try{cleanView=localStorage.getItem('rr-v9-scenery')==='yes'}catch{}
function rideOverlay(){document.body.classList.toggle('scenery',cleanView)}
function flipOverlay(){
 cleanView=!cleanView;rideOverlay();
 try{localStorage.setItem('rr-v9-scenery',cleanView?'yes':'no')}catch{}
}
rideOverlay();
let cameraMode=2,timing=null,splitEnd=0;
const chaseName=()=>['Classic chase','Close chase','Rider view'][cameraMode];
try{cameraMode=[0,1,2].includes(Number(localStorage.getItem('rr-v9-view')??2))?Number(localStorage.getItem('rr-v9-view')??2):2}catch{}
function chaseLabel(){
 $('chaseMode').textContent=chaseName();
 for(let x of [$('chasePick'),$('camera')]){
   x.title=chaseName()+' · Change camera (C)';
   x.setAttribute('aria-label',chaseName()+'. Change camera');
   x.removeAttribute('aria-pressed');
 }
}
function switchView(){
 if(mode!=='ride'&&mode!=='menu')return;
 cameraMode=(cameraMode+1)%3;chaseLabel();
 try{localStorage.setItem('rr-v9-view',String(cameraMode))}catch{}
 if(mode==='ride'){notifyUntil=a.time+1.4;notification=chaseName();showHud()}
}
$('chasePick').onclick=$('camera').onclick=switchView;
chaseLabel();
function preciseClock(t){
 const x=round(max(t,0)*100);return timerText(x/100)+'.'+String(x%100).padStart(2,'0')
}
function gapText(t){
 return (abs(t)<.005?'±':t<0?'−':'+')+(abs(t)<60?abs(t).toFixed(2)+' s':preciseClock(abs(t)))
}
function restoreBest(){
 const current=new RideTiming(marks,fullRide);
 record=current.best;
 $('personal').hidden=!record;
 $('personal').textContent=record?'Best  '+preciseClock(record):'';
}
function resetTiming(){
 timing=new RideTiming(marks,fullRide,practice);
 splitEnd=0;$('pass').hidden=true;
 $('progress').innerHTML='<b></b>'+marks.slice(1,-1).map((m)=>'<i style="left:'+100*(m[1]-START)/(END-START)+'%"></i>').join('');
}
function noteSplit(row){
 if(row.index===marks.length-1)return;
 splitEnd=a.time+3.2;
 $('pass').hidden=false;
 $('passName').textContent=row.name;
 $('passClock').textContent=preciseClock(row.time);
 $('passGap').hidden=row.delta===null;
 if(row.delta!==null){
  $('passGap').textContent=gapText(row.delta);
  $('passGap').className=row.delta<0?'fast':'slow'
 }
}
function hudTiming(){
 const live=timing.active&&timing.delta!=null&&elapsed>1.25;
 $('gap').hidden=!live;
 if(live){
  $('gap').textContent=gapText(timing.delta);
  $('gap').className=timing.delta<0?'fast':'slow'
 }
 $('pass').hidden=a.time>=splitEnd||!$('hint').hidden||!timing.active;
 $('elapsed').textContent=(practice?'Practice  ':'')+timerText(elapsed);
}
function splitTable(){
 const list=timing.splits.slice(1),has=timing.previous>0;
 const paces=list.map(row=>'<div class="splitRow"><span>'+row.name+'</span><b>'+preciseClock(row.time)+'</b>'+(has?'<span class="'+(row.delta<0?'fast':'slow')+'">'+gapText(row.delta)+'</span>':'')+'</div>').join('');
 if(!list.length)return '<p>Reach Little Britain for your first split.</p>';
 return '<div class="splits'+(has?' compared':'')+'"><div class="splitRow splitTitles"><span>Checkpoint</span><span>Time</span>'+(has?'<span>vs best</span>':'')+'</div>'+paces+'</div>';
}
function reportCard(){
 const best=timing.newBest&&!practice;
 let rows='<div class="result"><span>'+preciseClock(elapsed)+'</span><small>Ride time</small></div><div class="stats"><span><b>'+(distance/1000).toFixed(2)+' km</b>Travelled</span><span><b>'+round(topSpeed*3.6)+' km/h</b>Top speed</span>';
 if(practice) rows+='<span><b>'+(guideStart?.name||marks[practice][0])+'</b>Practice start</span>';
 else rows+='<span><b>'+preciseClock(record)+'</b>Best time</span>';
 rows+='</div>';
 if(!practice&&timing.active){
  rows+=splitTable();
  if(best&&!timing.saved)rows+='<p class="note">This browser could only save your best time for this tab.</p>';
 }
 return rows;
}

let guideStart=null;
function rideGuide(s){
 if(mode!=='menu')return;
 const pt=GUIDE.find(x=>x.s===s);guideStart={s,name:pt?.name||'Explore'};
 begin(1,guideStart);
}
function selectGraphics(v){
 displayMode=v;auto=1;totalTime=fpsFrames=stable=0;dirty=true;
 try{localStorage.setItem('rr-v2-graphics',v)}catch{}
 panel('graphics')
}
function adaptFrame(dt){
 if(displayMode!=='auto'||dt<=0)return;
 fpsFrames++;totalTime+=min(dt,.095);
 if(fpsFrames<65)return;
 const avg=totalTime/fpsFrames;fpsFrames=0;totalTime=0;
 const old=auto;
 if(avg>.035) {auto=max(.74,auto-.09);stable=0}
 else if(avg<.023){if(++stable>=2){auto=min(1,auto+.045);stable=0}}
 else stable=0;
 if(abs(old-auto)>.0001)dirty=true;
}
let practice=0;

restoreBest();
let pan=0,tilt=0,dragging=null;
function releaseLook(event){
 if(dragging&&dragging.id===event.pointerId)dragging=null
}
canvas.onpointerdown=event=>{
 if(mode!=='ride'||dragging||event.button!==0)return;
 event.preventDefault();
 dragging={id:event.pointerId,x:event.clientX,y:event.clientY,start:pan,rise:tilt,to:pan,up:tilt};
 canvas.setPointerCapture(event.pointerId)
};
canvas.onpointermove=event=>{
 if(!dragging||event.pointerId!==dragging.id)return;
 dragging.to=clamp(dragging.start+3.94*(dragging.x-event.clientX)/min(innerWidth,1030),-2.14,2.14);
 dragging.up=clamp(dragging.rise+.79*(dragging.y-event.clientY)/innerHeight,-.33,.26)
};
canvas.onpointercancel=canvas.onlostpointercapture=canvas.onpointerup=releaseLook;
function updateLook(dt){
 const held=Number(keys.has('KeyL'))-Number(keys.has('KeyJ'));
 pan=lerp(pan,dragging?dragging.to:held*1.342,damping(dragging?17:8,dt));
 tilt=lerp(tilt,dragging?dragging.up:0,damping(dragging?17:8,dt));
}
function clearInputs(){
 dragging=null;pan=tilt=0;
 keys.clear();fingers.clear();document.querySelectorAll('#touch .on').forEach(b=>b.classList.remove('on'))
}
function inputState(){
 let turn=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
 let gas=Number(keys.has('KeyW')||keys.has('ArrowUp')),brake=Number(keys.has('KeyS')||keys.has('ArrowDown')||keys.has('Space')),reverse=Number(keys.has('KeyQ'));
 for(let x of fingers.values()){
  if(x.kind==='turn')turn=x.value;else if(x.kind==='gas')gas=1;else if(x.kind==='brake')brake=1;else if(x.kind==='rev')reverse=1;
 }
 return {gas,brake,reverse,turn}
}
const recorder=rideRecorder();
let replay=null,returnMode='pause';
function openReplay(){
 if(!replay)returnMode=mode;
 const view=replay?.view??0,rate=replay?.speed??1;
 replay=recorder.play(world);if(!replay)return;
 replay.view=view;replay.speed=rate;
 clearInputs();panel('');mode='replay';lastFrame=0;dirty=true;
 document.body.classList.add('playback');$('film').hidden=false;
 filmLabels();$('filmPlay').focus({preventScroll:true})
}
function filmLabels(){
 $('filmPlay').textContent=replay.progress===1?'Again':replay.paused?'Play':'Pause';
 $('filmRate').textContent=replay.speed===1?'1×':'½×';
 $('filmAngle').textContent=['Sweep','Rider','Chase','Close'][replay.view]
}
function closeReplay(){
 replay=null;mode=returnMode;dirty=true;lastFrame=0;$('film').hidden=true;
 document.body.classList.remove('playback');panel(mode)
}
$('filmExit').onclick=closeReplay;
$('filmPlay').onclick=()=>{
 if(replay.progress===1)return openReplay();
 replay.paused=!replay.paused;lastFrame=0;filmLabels()
};
$('filmRate').onclick=()=>{replay.speed=replay.speed===1?.5:1;filmLabels()};
$('filmView').onclick=()=>{replay.view=(replay.view+1)%4;dirty=true;filmLabels()};
function playFrame(dt){
 if(replay.paused&&!dirty)return;
 replay.advance(dt);
 if(dirty)size();
 const sim=replay.sim,v=sim.state;
 const cam=replay.camera(canvas.width/canvas.height);cam.cut=replay.view;drawRide(sim,cam);
 $('filmProgress').style.transform='scaleX('+replay.progress+')';
 $('filmStats').textContent=round(abs(v.velocity)*3.6)+' km/h  ·  '+v.surface;
 if(replay.progress===1){replay.paused=true;filmLabels()}
}
function panel(type){
 page=type;modal.hidden=!type;
 if(!type){dialog.innerHTML='';return}
 let html='',title='',tag='Red River Run',close=type!=='finish';
 const button=(key,label,cls='alt')=>'<button class="'+cls+'" data-act="'+key+'">'+label+'</button>';
 const keysRow=(label,text)=>'<div><dt>'+label+'</dt><dd>'+text+'</dd></div>';
 const watch=recorder.seconds>=1?button('watch',recorder.seconds===12?'Replay last 12 seconds':'Watch instant replay'):'';
 if(type==='pause'){
  title='Ride paused';tag=$('location').textContent;
  html='<p>'+timerText(elapsed)+' &nbsp;·&nbsp; '+remaining()+' km to Selkirk Park</p>'+button('resume','Resume ride '+icon('arrow'),'primary')+watch+'<div class="twins">'+button('controls','Controls')+button('route','Route map')+'</div>'+'<div class="twins">'+button('graphics','Graphics')+(practice?'':button('splits','Split times'))+'</div>'+button('reset','Return to trail')+button('restart','Restart ride')+button('home','Main menu','alt mild')
 }else if(type==='splits'){
   title='Checkpoint times';tag='Lockport to Selkirk';
   html=splitTable()+'<p class="note">'+(timing.previous?'Negative times are faster than your best ride.':'Finish the ride to set a time to beat.')+'</p>'+button('back','Back','primary')
 }else if(type==='graphics'){
  title='Graphics';tag='Display settings';
  const options=[['auto','Automatic','Adjusts resolution as you ride and restores detail when performance improves.'],['high','High detail','Adds reflections of trees and buildings on bare ice and keeps distant scenery sharp.'],['smooth','Smooth ride','Reduces distant detail and shadows to keep controls responsive.']];
  html=options.map(([id,name,desc])=>'<button class="preset '+(id===displayMode?'active':'')+'" aria-pressed="'+(id===displayMode)+'" data-act="set-'+id+'"><b>'+name+'</b><small>'+desc+'</small></button>').join('')+'<button class="preset" aria-pressed="'+cleanView+'" data-act="overlay"><b>Scenery view · '+(cleanView?'On':'Off')+'</b><small>Hide the map, timer and gauges. Ride controls stay visible.</small></button>'+button('back','Done','primary')
 }else if(type==='controls'){
  title='Controls';
  let mobile='<p>Hold <b>Gas</b> on the right. Use the arrows on the left to steer. Slide your thumb towards the middle for smaller turns. Hold <b>Brake</b> to stop or <b>R</b> to reverse. Tap the camera to switch between classic chase, close chase and rider view.</p>';
  let keyboard='<dl>'+keysRow('Throttle','<kbd>W</kbd> or <kbd>↑</kbd>')+keysRow('Steer','<kbd>A</kbd><kbd>D</kbd> or <kbd>←</kbd><kbd>→</kbd>')+keysRow('Brake','<kbd>S</kbd> <kbd>↓</kbd> <kbd>Space</kbd>')+keysRow('Reverse','Hold <kbd>Q</kbd>')+keysRow('Return to trail','<kbd>R</kbd>')+keysRow('Look left or right','Hold <kbd>J</kbd> or <kbd>L</kbd>')+keysRow('Change camera','<kbd>C</kbd>')+keysRow('Scenery view','<kbd>H</kbd>')+keysRow('Pause','<kbd>P</kbd> or <kbd>Esc</kbd>')+'</dl>';
  html=(touch?mobile:keyboard)+'<p>Cycle through both chase cameras and rider view. Drag the scenery to look around. Release to face forward. Steering is fully manual. Ease off before tight bends and use short taps to hold your line. The circular arrow returns you to the trail.</p>'+'<p class="note">Ice reduces grip. Powder slows you down. After your first full run from Lockport, the timer shows how far ahead or behind you are.</p>'+button('back','Got it','primary')+button('route','Route map & credits','alt mild')
 }else if(type==='route'){
  title='Checkpoints';tag='Lockport to Selkirk Park';
  html='<div id="maprow"><canvas id="overview" width="330" height="550" aria-label="Full route from Lockport to Selkirk Park"></canvas><ol id="stops">'+marks.map(([name],i)=>{let label='<span>'+(i+1)+'</span>'+name;return '<li>'+(mode==='menu'&&i<marks.length-1?'<button data-act="ride-'+i+'">'+label+icon('right')+'</button>':label)+'</li>'}).join('')+'</ol></div><p>'+(mode==='menu'?'Choose a starting point. Starting beyond Lockport is practice and won’t affect your best time. ':'')+ 'The ride follows the Red River for 12.8 km. Use Explore map on the main menu to start near a landmark.</p><p class="note">A winter simulation. Ice, trail and access conditions are fictional. Do not use the game for navigation.</p><div class="routeattribution">Map data © <a href="https://www.openstreetmap.org/copyright" rel="noopener" target="_blank">OpenStreetMap contributors</a>, Overture Maps Foundation and Microsoft. Derived map data available under <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener">ODbL 1.0</a>. Contains information licensed under the <a href="https://open.canada.ca/en/open-government-licence-canada" rel="noopener" target="_blank">Open Government Licence – Canada</a>. Elevation and canopy from NRCan CanElevation, Red River 2020 and Cooks Creek. Route reference from <a href="https://www.gov.mb.ca/nrnd/fish-wildlife/pubs/lifa/pdf/red_river_combined.pdf" target="_blank" rel="noopener">Manitoba</a>. Site outlines and roof heights vary in confidence. Tree species and winter finishes are estimates.</div><button data-act="data" class="alt mild">Save map data</button>'+button('back','Back','primary')
 }else if(type==='finish'){
  title='Selkirk Park';tag=practice?'Practice complete':timing.newBest?(timing.previous?'New personal best':'First time recorded'):'Ride complete';
  html=reportCard()+watch+button('restart','Ride again '+icon('arrow'),'primary')+button('home','Main menu','alt mild')
 }
 dialog.innerHTML=(close?'<button id="close" class="circle" data-act="back" aria-label="Close">'+icon('close')+'</button>':'')+'<div class="caps">'+tag+'</div><h2 id="modalTitle">'+title+'</h2>'+html;
 dialog.scrollTop=0;if(type==='route')overview();dialog.querySelector('.primary')?.focus({preventScroll:true});
}
function toggleRide(v){
 document.body.classList.toggle('driving',v);$('intro').hidden=v;
 $('hud').hidden=$('camera').hidden=$('recover').hidden=$('pause').hidden=!v
}
function begin(at=0,selection=null){
 recorder.clear();guideStart=selection;
 practice=Number.isInteger(at)?at:0;resetTiming();
 clearInputs();panel('');game.spawn();if(guideStart)game.spawn(clamp(guideStart.s-165,START,END-180));else if(practice)game.spawn(max(START,marks[practice][1]-min(170,marks[practice][1]*.14)));elapsed=distance=topSpeed=travelled=0;started=false;notifyUntil=0;transition=0;mode='ride';dirty=true;auto=1;totalTime=fpsFrames=stable=0;acc=0;toggleRide(true);
 if(soundOn)audio.unlock();
 $('start').blur();lastFrame=0;hudTime=0;showHud()
}
function home(){
 recorder.clear();
 clearInputs();panel('');game.spawn();toggleRide(false);restoreBest();transition=0;mode='menu';dirty=true;auto=1;audio.stop();lastFrame=0
}
function resume(){
 clearInputs();panel('');mode='ride';dirty=true;lastFrame=0;if(soundOn)audio.unlock()
}
function pause(){
 if(mode!=='ride')return;
 clearInputs();mode='pause';audio.stop();panel('pause');
}
function reset(){
 dragging=null;pan=tilt=0;
 if(mode!=='ride'&&mode!=='pause')return;
 if(mode==='pause')resume();
 recorder.clear();game.spawn(clamp(a.s,START,END-2));timing.recover(a.s,elapsed);splitEnd=0;clearInputs();transition=1;notifyUntil=a.time+1.35;notification='Back on the trail';showHud()
}
function finish(){
 if(!practice){timing.update(a.s,elapsed);timing.finish(elapsed);record=timing.best}
 clearInputs();mode='finish';audio.stop();panel('finish')
}
function back(){
 if(page==='finish')return;
 if(mode==='pause'&&page==='pause')resume();else if(mode==='pause')panel('pause');else panel('')
}
dialog.addEventListener('click',e=>{
 let btn=e.target.closest('[data-act]');if(!btn)return;
 let k=btn.dataset.act;
 if(k==='overlay'){flipOverlay();panel('graphics');return}
 if(k.startsWith('set-')){selectGraphics(k.slice(4));return}
 if(k.startsWith('ride-')){begin(Number(k.slice(5)));return}
 if(k==='data'){
 const item=document.createElement('a');item.href=URL.createObjectURL(new Blob([JSON.stringify({survey:SURVEY,places:GUIDE})],{type:'application/json'}));item.download='Red-River-Run-Map.json';item.click();setTimeout(()=>URL.revokeObjectURL(item.href),2000);return
 }
 switch(k){case 'watch':openReplay();break;case 'resume':resume();break;case 'reset':reset();break;case 'back':back();break;case 'restart':begin(practice,guideStart);break;case 'home':home();break;default:panel(k)}
});
modal.onclick=e=>{if(e.target===modal)back()};
$('display').onclick=()=>panel('graphics');$('map').onclick=()=>panel('route');
$('quick').onclick=()=>begin();$('long').onclick=openGuide;
$('start').onclick=()=>begin();$('pause').onclick=pause;$('recover').onclick=reset;$('controls').onclick=()=>panel('controls');
function soundLabel(){$('sound').innerHTML=icon(soundOn?'sound':'mute');$('sound').setAttribute('aria-label',soundOn?'Mute sound':'Turn on sound')}
try{soundOn=localStorage.getItem('rr-v9-sound')!=='off'}catch{}
soundLabel();
$('sound').onclick=()=>{
 soundOn=!soundOn;soundLabel();
 try{localStorage.setItem('rr-v9-sound',soundOn?'on':'off')}catch{}
 if(!soundOn)audio.stop();else if(mode==='ride')audio.unlock()
};
if(!document.fullscreenEnabled||!document.documentElement.requestFullscreen)$('full').hidden=true;
$('full').onclick=async()=>{
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{$('full').hidden=true}
};
document.onfullscreenchange=()=>{$('full').innerHTML=icon(document.fullscreenElement?'shrink':'full');$('full').setAttribute('aria-label',document.fullscreenElement?'Exit full screen':'Full screen');dirty=true};
window.addEventListener('keydown',e=>{
 let k=e.code;if(document.getElementById('rr-guide'))return;if(e.altKey||e.metaKey||e.ctrlKey)return;
 if(mode==='replay'){
  const id={Escape:'filmExit',KeyP:'filmExit',KeyC:'filmView',Space:'filmPlay'}[k];
  if(id){e.preventDefault();if(!e.repeat)$(id).click()}
  return
 }
 if(k==='Escape'||k==='KeyP'){
  e.preventDefault();if(e.repeat)return;if(page)back();else pause();return
 }
 if(page){
  if(k==='Tab'){let buttons=Array.from(dialog.querySelectorAll('button,a'));let i=buttons.indexOf(document.activeElement);buttons[(i+buttons.length+(e.shiftKey?-1:1))%buttons.length].focus();e.preventDefault()}
  return
 }
 if(k==='KeyH'){if(!e.repeat&&mode==='ride')flipOverlay();return}
 if(k==='KeyC'){if(!e.repeat)switchView();return}
 if(k==='KeyM'||k==='KeyF'){
  if(e.repeat)return;if(k==='KeyM')$('sound').click();else if(!$('full').hidden)$('full').click();return
 }
 if(mode==='menu'&&(k==='Enter'||k==='Space')&&(document.activeElement===document.body||document.activeElement===$('start'))){e.preventDefault();begin();return}
 if(mode!=='ride')return;
 if(k==='KeyR'){if(!e.repeat)reset();return}
 if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyW','KeyA','KeyS','KeyD','KeyQ','KeyJ','KeyL','Space'].includes(k)){e.preventDefault();keys.add(k)}
});
window.addEventListener('keyup',e=>keys.delete(e.code));
function stopInputs(){clearInputs();if(mode==='replay'){replay.paused=true;filmLabels()}if(mode==='ride')pause()}
window.addEventListener('blur',stopInputs);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopInputs();lastFrame=0});
window.addEventListener('pagehide',stopInputs);
window.addEventListener('pointerdown',ev=>{if(!touch&&ev.pointerType==='touch'){touch=true;document.body.classList.add('touch');dirty=true}},{capture:true});
function paintKeys(){
 for(let b of document.querySelectorAll('#touch button'))b.classList.remove('on');
 for(let x of fingers.values()){
  if(x.kind==='turn'){if(abs(x.value)>.06)$(x.value<0?'left':'right').classList.add('on')}
  else $(x.kind).classList.add('on')
 }
}
function padValue(e,first){
 let r=$('pad').getBoundingClientRect(),f=(e.clientX-r.left-r.width*.5)/(r.width*.30);
 return clamp((first?1.45:1)*Math.sign(f)*max(0,abs(f)-.065),-1,1)
}
for(let b of document.querySelectorAll('#touch button')){
 let steer=b.id==='left'||b.id==='right';
 b.onpointerdown=e=>{
  if(mode!=='ride')return;
  e.preventDefault();b.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId,{kind:steer?'turn':b.id,value:steer?padValue(e,true):1});paintKeys()
 };
 b.onpointermove=e=>{let v=fingers.get(e.pointerId);if(v&&steer){v.value=padValue(e,false);paintKeys()}};
 b.onpointercancel=b.onlostpointercapture=b.onpointerup=e=>{if(fingers.delete(e.pointerId))paintKeys()};
 b.oncontextmenu=e=>e.preventDefault()
}
document.addEventListener('gesturestart',e=>e.preventDefault(),{passive:false});
function overview(){
 let c=$('overview').getContext('2d'),pts=river.line;
 let xy=p=>[32+p.x*.042,470+p.z*.042];
 c.fillStyle='#213549';c.fillRect(0,0,330,550);
 c.lineWidth=1;c.strokeStyle='#ffffff16';
 for(let i=0;i<550;i+=40){c.beginPath();c.moveTo(i,0);c.lineTo(i,550);c.moveTo(0,i);c.lineTo(330,i);c.stroke()}
 c.beginPath();for(let p of pts)c.lineTo(...xy(p));c.lineWidth=8;c.strokeStyle='#dce8ee';c.stroke();
 marks.forEach((m,i)=>{let [x,y]=xy(river.at(m[1]));
 if(i===1||i===4){const to=x+35;c.beginPath();c.moveTo(x,y);c.lineTo(to,y);c.strokeStyle='#ff7448';c.lineWidth=3;c.stroke();x=to}
 c.beginPath();c.arc(x,y,15,0,TAU);c.fillStyle='#fb5c2f';c.fill();c.fillStyle='white';c.textAlign='center';c.font='bold 20px sans-serif';c.fillText(i+1,x,y+7)});
 if(mode==='pause'){
  let [x,y]=xy(a);c.beginPath();c.arc(x,y,20,0,TAU);c.strokeStyle='#ffea91';c.lineWidth=4;c.stroke()
 }
}
function minimap(){
 let c=radar,v=a.yaw,cx=cos(v),sz=sin(v),k=.46;
 let xy=(p,o=0)=>{let x=p.x+p.cx*o-a.x,z=p.z+p.cz*o-a.z;return [150+(x*cx+z*sz)*k,185+(z*cx-x*sz)*k]};
 c.clearRect(0,0,300,300);c.save();c.beginPath();c.arc(150,150,147,0,TAU);c.clip();c.fillStyle='rgba(10,29,47,.87)';c.fillRect(0,0,300,300);
 let pts=[];for(let s=max(0,a.s-550);s<min(a.s+640,END+50);s+=7.6)pts.push(river.at(s));
 function band(n){c.beginPath();for(let p of pts)c.lineTo(...xy(p,p.r+n));for(let j=pts.length-1;j>=0;j--){let p=pts[j];c.lineTo(...xy(p,-p.l-n))}c.closePath()}
 for(let n of [35,75,115,155,195]){band(n);c.lineWidth=1.8;c.strokeStyle='#94b9ce25';c.stroke()}
 band(0);c.fillStyle='#acc7d9';c.fill();c.strokeStyle='#e1eff6';c.lineWidth=2;c.stroke();
 c.beginPath();for(let p of pts){if(p.s>=a.s-1)c.lineTo(...xy(p))}c.strokeStyle='#33445b';c.setLineDash([7,7]);c.lineWidth=3;c.stroke();c.setLineDash([]);
 for(let m of world.places)if(m.bank==='C'&&abs(m.s-a.s)<550){
  let p=river.at(m.s);c.beginPath();c.moveTo(...xy(p,p.r+5));c.lineTo(...xy(p,-p.l-5));c.strokeStyle='#41627b';c.lineWidth=10;c.stroke();c.lineWidth=3;c.strokeStyle='white';c.stroke()
 }
 if(a.s<1470)for(const o of world.solids){
  if(!o.winter||abs(o.s-a.s)>453)continue;
  const X=o.x-a.x,Z=o.z-a.z;
  c.fillStyle=o.label==='Parked pickup'?'#424d5b':'#8d4729';
  c.fillRect(148+(X*cx+Z*sz)*k,183+(Z*cx-X*sz)*k,4,4)
 }
 c.fillStyle='white';c.font='bold 23px sans-serif';c.textAlign='center';c.fillText('N',150-124*sz,158-124*cx);
 c.beginPath();c.moveTo(150,159);c.lineTo(168,205);c.lineTo(150,198);c.lineTo(132,205);c.closePath();c.fillStyle='#fb4f19';c.fill();c.lineWidth=3.6;c.strokeStyle='white';c.stroke();
 c.restore();c.beginPath();c.arc(150,150,147.5,0,TAU);c.lineWidth=4;c.strokeStyle='#ffffffbd';c.stroke()
}
function remaining(){return (max(0,END-a.s)/1000).toFixed(1)}
function showHud(){
 let place=bankNames[0];
 for(let m of bankNames)if(a.s>=m.s-48)place=m;
 // The grocery sits well inland. The start of the ride stays labelled Lockport.
 for(let m of world.places)if(abs(m.s-a.s)<51&&m.s>0&&m.name!=='Lockport Grocery facade')place=m;
 if(a.s>622&&a.s<1056&&abs(a.s-885)>46)place={name:'Lockport ice village'};
 if(guideStart&&abs(a.s-guideStart.s)<110)place=guideStart;
 $('location').textContent=place.name;
 $('distance').textContent=remaining()+' km to finish';
 $('terrain').textContent=a.surface;$('terrain').dataset.value=a.surface;
 $('progress').firstElementChild.style.width=clamp((a.s-START)/(END-START))*100+'%';
 $('kmh').textContent=round(abs(a.velocity)*3.6);$('gear').textContent=a.velocity<-.1?'REV · KM/H':'KM/H';
 $('needle').setAttribute('stroke-dasharray',clamp(a.rpm/8250)*100+' 100');$('elapsed').textContent=timerText(elapsed);
 $('guide').hidden=travelled>50||a.hold>0;
 let text=notifyUntil>a.time?notification:'';
 if(angle(a.yaw-river.at(a.s).yaw)**2>3.62&&a.velocity>1)text='Heading back towards Lockport';
 if(a.hold>0)text=a.hint+' · '+(a.hint==='Lock boundary'?'Drive forward or reset':touch?'Reverse or tap reset':'Hold Q to reverse or R to reset');
 $('hint').hidden=!text;$('hint').textContent=text;
 hudTiming();minimap()
}
function size(){
 let w=canvas.clientWidth||innerWidth,h=canvas.clientHeight||innerHeight;
 const high=displayMode==='high',fast=displayMode==='smooth';
 // Pixels in the scene buffer. The film pass sharpens, so more adds little.
 const cap=high?(touch?1600000:5000000):fast?(touch?1200000:2080000):(touch?1400000:3350000);
 let density=min(max(1,devicePixelRatio||1),fast?1.4:2,sqrt(cap/(w*h)))*(mode==='ride'||mode==='replay'?auto:1);
 quality=fast?1.29:high?.94:(touch||auto<.9?1.14:1);
 canvas.width=round(w*density);canvas.height=round(h*density);dirty=false
}
window.addEventListener('resize',()=>dirty=true);
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();stopInputs();fail('Graphics paused. Reload the game to restart the 3D view.')});
function render(){
 if(dirty)size();
 let cam=game.camera(canvas.width/canvas.height,transition,pan,tilt);
 drawRide(game,cam)
}
function drawRide(sim,cam){
 const v=sim.state;
 ride.update(v.steer,v.lean,v.velocity,v.time,v.throttle,v.brake,v);
 gpu.draw(cam,v,world,ride,canvas.width,canvas.height,quality,sim.particles(cam,touch),sim.ribbon())
}
function frame(now){
 try{
 if(mode==='error')return;if(mode==='menu'&&document.getElementById('rr-guide')){requestAnimationFrame(frame);return}
 let dt=lastFrame?clamp((now-lastFrame)/1000,0,.12):0;
 if(!dirty&&mode==='menu'&&dt>0&&dt<.032){requestAnimationFrame(frame);return}
 lastFrame=now;
 if(mode==='ride'){
  transition=min(1,transition+dt*1.12);
  updateLook(dt);let ctrl=inputState();acc+=dt;
  while(acc>=1/120){
   const t=1/120;acc-=t;
   if(transition<.85){a.time+=t;continue}
   if(ctrl.gas||ctrl.reverse)started=true;
   if(started)elapsed+=t;
   if(started)recorder.record(game,ctrl);
   game.advance(t,ctrl);
   if(started){const row=timing.update(a.s,elapsed);if(row)noteSplit(row)}
   topSpeed=max(topSpeed,abs(a.velocity));distance+=abs(a.velocity)*t;travelled+=abs(a.velocity)*t;
   if(a.finished){finish();break}
  }
  hudTime-=dt;if(hudTime<=0){hudTime=.044;showHud()}
  if(soundOn&&mode==='ride')audio.update(a,true);
  if(transition===1)adaptFrame(dt);
  render()
 }else if(mode==='replay')playFrame(dt);else if(mode==='menu'){a.time+=dt;render()}else if(dirty)render();
 requestAnimationFrame(frame)
 }catch(e){fail('The 3D view stopped. Reload the file to try again.',e)}
}
function fail(msg,err){
 if(err)console.error(err);
 mode='error';audio.stop();
 $('modal').hidden=true;
 $('loading').hidden=false;$('bar').hidden=true;$('status').textContent=msg;
 $('retry').hidden=false;
}
$('retry').onclick=()=>location.reload();
// The tree atlas is embedded. Leave the solid shoreline visible if decoding an
// image is disabled by the host, or the graphics process runs out of memory.
async function uploadTrees(){
 const img=new Image();
 let timer;
 try{
  const ready=new Promise((yes,no)=>{
    img.onload=yes;
    img.onerror=()=>no(Error('Tree atlas unavailable'));
    timer=setTimeout(()=>no(Error('Image loading timed out')),13000);
  });
  img.src='data:image/webp;base64,{{WINTER_ATLAS}}';
  await (img.decode?Promise.race([ready,img.decode().catch(()=>ready)]):ready);
  let cv=document.createElement('canvas');cv.width=img.width;cv.height=img.height;
  const ctx=cv.getContext('2d');ctx.drawImage(img,0,0);
  const pixels=ctx.getImageData(0,0,img.width,img.height).data;
  gpu.texture(1,img.width,img.height,new Uint8Array(pixels.buffer));cv.width=cv.height=1;
 }catch(err){
   console.warn('Reduced tree detail',err);
   gpu.texture(1,1,1,new Uint8Array(4));
 }finally{clearTimeout(timer)}
}
async function loadGame(){
 try{
  const demand={antialias:false,powerPreference:'high-performance',alpha:false,preserveDrawingBuffer:false};
  const gl=canvas.getContext('webgl2',demand)||canvas.getContext('webgl2',{alpha:false,antialias:false});
  if(!gl){fail('The 3D view needs WebGL 2. Open the downloaded HTML in Safari or Chrome with hardware acceleration enabled.');return}
  $('status').textContent='Loading the shoreline…';
  gpu=bootGL(gl);
  await uploadTrees();
  await gpu.materials(touch);
  $('status').textContent='Setting up the sled…';
  world=makeWorld(gpu);ride=makeSled();ride.installExtras();game=createSimulation(world);a=game.state;
  mode='menu';render();$('loading').hidden=true;
  requestAnimationFrame(frame);
 }catch(err){fail('Couldn’t start the 3D view. Close other graphics tabs, then try again in Safari or Chrome.',err)}
}
loadGame();

</script>
</body></html>
