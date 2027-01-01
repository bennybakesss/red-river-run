const fs=require('fs'),THREE=require('../vendor/three.min.js'),assert=require('node:assert/strict');
const html=fs.readFileSync('Red-River-Run-9.html','utf8');
const code=html.split('<script>').pop().split('const $=id=>')[0];
assert(!/<(?:script|img|link)[^>]*?(?:href|src)="https?:/i.test(html.split('const PHOTO_INDEX')[0]));
assert(!html.includes('{{WINTER_ATLAS}}'));assert.equal(html.match(/<title>([^<]+)/)[1],"Red River Run 9.1 | Lockport to Selkirk Park");
eval(code+`
const w=makeWorld({mesh(){return {free(){},update(){},draw(){}}}});
const scene=w.solids.filter(o=>o.winter),simulation=createSimulation(w);
assert.equal(scene.length,25);
const baseline=JSON.parse(fs.readFileSync('tests/locations.json','utf8'));
for(const obj of baseline){
 const found=GUIDE.find(a=>a.name===obj.name);
 assert.ok(found);for(const k of ['s','x','z','lat','lon'])assert.equal(found[k],obj[k])
}
let minGap=Infinity,maxDelta=0;
for(const o of scene){
 const q=river.nearest(o.x,o.z,o.s);
 const margin=Math.hypot(o.rx,o.rz);
 const gap=Math.abs(q.offset)-margin;
 minGap=Math.min(minGap,gap);
 assert.ok(gap>10&&q.offset<0&&q.offset-margin>-q.l+6);
 assert.ok(q.s>620&&q.s<1060);
 for(const other of scene)if(other!==o)assert.ok(Math.hypot(o.x-other.x,o.z-other.z)>margin+Math.hypot(other.rx,other.rz));
 const gs=simulation.state;simulation.spawn(o.s);gs.x=o.x;gs.z=o.z;gs.offset=q.offset;gs.velocity=5;simulation.advance(1/120,{gas:1});assert.ok(gs.hold>0&&gs.velocity===0);
}
let count=0,cameraMode=0;
for(let st=START;st<=END;st+=18){
 simulation.spawn(st);
 for(cameraMode=0;cameraMode<3;cameraMode++)for(const ratio of [.49,1.76,2.168])for(const y of [-2.14,-1.342,0,1.342,2.14]){
 const c=simulation.camera(ratio,1,y,.05);
 assert.ok(Object.values(c).filter(x=>typeof x==="number").every(Number.isFinite)&&!!c.cockpit===(cameraMode===2));const p=river.nearest(c.x,c.z,st);
 assert.ok(p.offset>-p.l&&p.offset<p.r);
 count++}
}
console.log({seasonal:scene.length,minimumTrailClearance:minGap,lookChecks:count,unchanged:baseline.length});
w.dispose();
`)
