const fs=require('fs'),assert=require('node:assert/strict'),THREE=require('../vendor/three.min.js');
const code=fs.readFileSync('Red-River-Run-9.html','utf8').split('<script>').pop().split('const $=id=>')[0];
eval(code+`
let count=0,maxSplats=0,num=0,floats=0,meshes=0,live=0;
const check=(v,tag)=>{assert.ok(v,tag);count++};
const w=makeWorld({mesh(arr,layout=[3,3,3]){
 if(arr){
  const stride=layout.reduce((a,b)=>a+b);
  check(arr.length%stride===0,'Incomplete geometry');
  check(arr.every(Number.isFinite),'Nonfinite mesh');
  if(layout[2]===4)num+=arr.length/9;
  floats+=arr.length;meshes++
 }
 live++;
 return {n:(arr||[]).length/9,update(){},draw(){},free(){live--}}
}});
for(const p of w.places){
 check(p.matrix.every(Number.isFinite),p.name);
 p.obj.traverse(o=>{
  if(o.geometry)for(const attr of Object.values(o.geometry.attributes)){
   check(attr.array.every(Number.isFinite),p.name);
   check(attr.count===o.geometry.attributes.position.count,p.name+' attribute length');
  }
 });
}
for(const s of [0,128,342,789,...Array.from({length:102},(_,i)=>i*128)]){
 let p=river.at(s),chunks=w.view(s,{x:p.x,y:2,z:p.z,yaw:p.yaw},1);
 maxSplats=max(maxSplats,chunks.reduce((n,c)=>n+c.splats.n,0))
}
w.dispose();check(live===0,'Dispose');
for(const [i,n] of ['St. Andrews Lock and Dam','Selkirk Lift Bridge'].entries())
 check(w.places.find(p=>p.name===n).obj.children[0].geometry.attributes.position.count===atob(BRIDGE_AO[i]).length,'exact AO count '+n);
for(const id of ['w154198936','w154200184','w154200180','w154200188','w154200185','w154200179','w639809132']){
 let b=SURVEY.buildings.find(p=>p.id===id);check(b&&b.kind==='fort','heritage model '+id);
 drawSurveyBuilding({...b,base:0},()=>{throw Error(id)},()=>{throw Error(id)})
}
check(FIELDS.length===13,'Blosm pass');check(TREE_CELLS.length===26&&bounds.length===26&&TREE_WOOD.length===8,'Tree atlas');
console.log({count,maxSplats,num,floats,meshes,live})
`)
