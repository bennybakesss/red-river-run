// Route station in metres, elapsed race time in seconds. Only a complete
// Lockport run replaces a personal best. Practice never accesses storage.
class RideTiming {
  constructor(marks,fullRide,practice=0) {
    this.active=!practice;
    this.splits=[];
    this.best=this.previous=0;
    this.delta=null;
    this.newBest=this.saved=this.done=false;
    this.scoreKey='red-river-run:time:v9:'+(fullRide?'full':'quick');
    if(!this.active)return;
    this.start=marks[0][1];
    this.end=marks[marks.length-1][1];
    this.markNames=marks.map(m=>m[0]);
    this.station=this.start;
    this.clock=0;
    // Include the exact split gates in the interpolation grid. Closer samples
    // during clutch engagement prevent a false lead on the first few metres.
    this.grid=[];
    this.gates=[];
    for(let i=0;i<marks.length;i++){
      let at=marks[i][1],until=marks[i+1]?.[1];
      this.gates.push(this.grid.length);
      this.grid.push(at);
      if(i===0)for(let d of [.1,.3,.75,1.5,3,5]){
        if(at+d<until)this.grid.push(at+d);
      }
      for(let s=at+10;s<until-.01;s+=10)this.grid.push(s);
    }
    this.route=marks.map(m=>m[1].toFixed(3)).join('/');
    this.trace=[0];
    this.reference=this.readRecord();
    if(this.reference){
      this.previous=this.best=this.reference.at(-1)/1000;
    }
    this.splits.push({index:0,name:this.markNames[0],time:0,delta:this.reference?0:null});
  }
  valid(r){
    if(r?.route!==this.route || !Array.isArray(r.ms) || r.ms.length!==this.grid.length ||
      r.ms[0]!==0 || !(r.ms.at(-1)>0)) return false;
    return r.ms.every((x,i)=>Number.isSafeInteger(x) && x>=0 && (!i || x>=r.ms[i-1]));
  }
  readRecord(){
    // A blocked storage API or a full quota still permits racing a best
    // within this tab. Ignore incomplete records and data from old layouts.
    let r=RideTiming.session.get(this.scoreKey);
    let best=this.valid(r)?r.ms:null;
    try{
      const raw=localStorage.getItem(this.scoreKey);
      if(raw && raw.length<250000){
        const disk=JSON.parse(raw);
        if(this.valid(disk) && (!best || disk.ms.at(-1)<best.at(-1)))best=disk.ms;
      }
    }catch{}
    return best;
  }
  comparison(s,time){
    const g=this.grid,ref=this.reference;
    if(!ref)return null;
    let lo=0,hi=g.length-1;
    while(hi-lo>1){
      const mid=(lo+hi)>>1;
      if(g[mid]<=s)lo=mid;else hi=mid;
    }
    const part=(s-g[lo])/(g[hi]-g[lo]);
    return time-(ref[lo]+part*(ref[hi]-ref[lo]))/1000;
  }
  update(station,elapsed){
    if(!this.active || this.done || !Number.isFinite(station) ||
       !Number.isFinite(elapsed) || elapsed<this.clock)return null;
    const s=Math.max(this.start,Math.min(station,this.end));
    let split=null;
    // Monotonic first crossings for the recorded run. Live comparison uses
    // the current station even while reversing or waiting at a standstill.
    if(s>this.station && elapsed>0){
      const g=this.grid,trace=this.trace;
      while(trace.length<g.length && g[trace.length]<=s){
        const i=trace.length;
        const f=(g[i]-this.station)/(s-this.station);
        const crossing=this.clock+(elapsed-this.clock)*f;
        trace.push(Math.round(crossing*1000));
        const index=this.splits.length;
        if(i===this.gates[index]){
          split={index,name:this.markNames[index],time:crossing,
            delta:this.reference?crossing-this.reference[i]/1000:null};
          this.splits.push(split);
        }
      }
    }
    this.station=s;
    this.clock=elapsed;
    this.delta=this.comparison(s,elapsed);
    return split;
  }
  recover(station,elapsed){
    if(!this.active || this.done || !Number.isFinite(station) ||
      !Number.isFinite(elapsed) || elapsed<this.clock)return;
    // An ordinary return to trail re-centres at the same station. A forward
    // teleport outside already ridden ground must not invent missing splits.
    const s=Math.max(this.start,Math.min(station,this.end));
    if(s>Math.max(this.station,this.grid[this.trace.length-1])+.001){
      this.active=false;
      this.delta=null;
      return;
    }
    this.station=s;
    this.clock=elapsed;
    this.delta=this.comparison(s,elapsed);
  }
  finish(elapsed=this.clock){
    if(!this.active || this.done || this.station!==this.end ||
      this.trace.length!==this.grid.length || this.splits.length!==this.gates.length ||
      !Number.isFinite(elapsed) || elapsed<this.clock || elapsed<=0)return false;
    this.done=true;
    // Keep the run's own comparison reference intact for the finish panel.
    // Re-read in case another tab set a faster time during this ride.
    const latest=this.readRecord();
    if(latest)this.best=Math.min(this.best||Infinity,latest.at(-1)/1000);
    const total=this.trace.at(-1);
    if(!total || (this.best && total>=Math.round(this.best*1000)))return false;
    this.best=total/1000;
    this.newBest=true;
    const r={route:this.route,ms:this.trace.slice()};
    RideTiming.session.set(this.scoreKey,r);
    try{localStorage.setItem(this.scoreKey,JSON.stringify(r));this.saved=true}catch{}
    return true;
  }
}
RideTiming.session=new Map();
