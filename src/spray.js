// Falling snow, track spray, dam vapour, lamps and the ski and track marks.
function makeSpray(R){
 const {G,program,mesh,common}=R;
 const flakes=program(common+`
 layout(location=0) in vec3 pos;layout(location=1) in vec2 prop;
 out float alpha;out float plume;uniform float scale;out vec2 motion;uniform vec2 breeze;
 void main(){
 gl_Position=vp*vec4(pos,1.);
 plume=step(prop.x,0.);
 vec2 radial=gl_Position.xy/max(1.,gl_Position.w);
 motion=(1.-plume)*(vec2(breeze.x,-.45)+breeze.y*radial);
 gl_PointSize=clamp((1.18+.34*length(motion))*abs(prop.x)*scale/max(1.,gl_Position.w),1.05,scale*(.083+.098*plume));
 alpha=prop.y*smoothstep(.35,1.2,gl_Position.w)*(1.-smoothstep(17.,38.,gl_Position.w));
 }`,common+`
 in vec2 motion;in float alpha;in float plume;out vec4 pix;
 void main(){
 vec2 uv=gl_PointCoord-.5;
 vec2 dir=normalize(motion+vec2(.0001));
 float q=length(vec2(dot(uv,dir),dot(uv,vec2(-dir.y,dir.x))*(1.+.67*min(2.8,length(motion)))))*2.;
 float fleck=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));
 float body=1.-smoothstep(.09,1.,q+.19*plume*(fleck-.5));
 vec3 spray=mix(vec3(.99,1.,1.),vec3(.62,.735,.824),smoothstep(-.04,.53,uv.y));
 pix=vec4(film(lin(mix(vec3(.973,.984,1.),spray,plume))),alpha*body);
 }
 `);
 // Soft billboards stay confined to the turbulent, non-ridable side of the start.
 const plumeSeeds=[],mistRng=seed(2304);
 for(let j=0;j<6;j++) for(let i=0;i<18;i++)
   plumeSeeds.push([(j-3)*40+4.2+31.6*mistRng(),6.6+mistRng()*3.7,mistRng(),5+mistRng()*7]);
 const vapour=program(common+`
 layout(location=0) in vec4 spread;
 uniform mat4 underDam;
 uniform float pixelF;
 out float life;
 out vec2 noiseSeed;
 void main(){
  float t=fract(spread.z+clockTime*(.091+spread.z*.061));
  vec3 p=vec3(spread.x+t*4.2,sqrt(t)*2.8-.39,-spread.y-t*5.);
  gl_Position=vp*underDam*vec4(p,1.);
  gl_PointSize=clamp(pixelF*spread.w*(.58+t)/max(1.,gl_Position.w),2.,395.);
  life=sin(t*3.14159)*.29;
  noiseSeed=vec2(spread.x,spread.z*144.+clockTime*.19);
 }`,common+`
 in float life;
 in vec2 noiseSeed;
 out vec4 pix;
 void main(){
  vec2 xy=gl_PointCoord-.5;
  float n=cloudValue(noiseSeed+xy*4.)*.6+cloudValue(noiseSeed*4.+xy*10.)*.29+.11*cloudValue(noiseSeed+xy*23.);
  float alpha=life*(1.-smoothstep(.056,.488,length(xy*vec2(1.,1.33))))*(.36+n);
  pix=vec4(film(lin(vec3(.866,.899,.935)+n*.067)),alpha);
 }`);
 const fogPuffs=mesh(plumeSeeds.flat(),[4]);
 const optics=program(common+`
  layout(location=0) in vec3 pos;
  uniform mat4 model;
  uniform float pixelF;
  out float rear;
  void main(){
   rear=step(0.,pos.z);
   gl_Position=vp*model*vec4(pos,1.);
   gl_PointSize=clamp(pixelF*(.398+rear*.21)/max(.45,gl_Position.w),3.,300.);
  }`,common+`
  in float rear;
  uniform float brake;
  out vec4 pix;
  void main(){
    float g=length((gl_PointCoord-.5)*vec2(.93,1.48));
    float fade=(.18+.52*rear*brake)*exp(-g*7.)+.21*exp(-g*g*119.);
    pix=vec4(film(3.*lin(mix(vec3(.81,.928,1.),vec3(1.,.105,.044),rear))),fade*(1.-smoothstep(.31,.45,g)));
  }`);
 const bulbs=mesh([-.103,.826,-.748,.103,.826,-.748,0.,.605,1.468],[3]);
 const trace=program(common+`
 layout(location=0) in vec3 pos; layout(location=1) in vec2 prop;out vec2 tex;
 void main(){tex=prop;gl_Position=vp*vec4(pos,1.);gl_Position.z-=.000015*gl_Position.w;}`,common+`
 in vec2 tex;out vec4 pix;
 void main(){float d=abs(tex.x);
 float fade=1.-smoothstep(.04,.135,fwidth(tex.y));
 float rib=cos(tex.y*46.+abs(tex.x)*14.+.51*sin(tex.y*9.));
 float groove=(1.-smoothstep(.164,.213,d))*(.37+.158*fade*rib+.049*sin(tex.y*7.9));
 groove+=.093*exp(-pow(abs((d-.181)*59.),2.));
 float carbide=.45*exp(-pow(abs((d-.54)*34.),2.));
 float lip=.52*exp(-pow(abs((d-.217)*52.),2.))+.46*exp(-pow(abs((d-.585)*51.),2.));
 pix=vec4(film(lin(mix(vec3(.31,.402,.51),vec3(.974,.99,1.),step(groove+carbide,lip)))),max(lip,groove+carbide));}
 `);
 const traced=mesh(null,[3,2],true),flurry=mesh(null,[3,2],true);
 return {
  tracks(f){
   const {use,ribbon}=f;if(!ribbon.length)return;
   G.depthMask(false);use(trace);traced.update(ribbon);traced.draw(G.TRIANGLE_STRIP);G.depthMask(true)
  },
  draw(f){
   const {cam,sim,around,use,h,t,particles}=f;
   if(sim.s<178){
    const dam=around.find(p=>p.s===0);
    if(dam){use(vapour);vapour.u('underDam',dam.matrix);vapour.u('pixelF',h/(2*t));fogPuffs.draw(G.POINTS)}
   }
   use(optics);optics.u('pixelF',h/(2*t));optics.u('brake',sim.brake);
   optics.u('model',move(sim.x,sim.bounce+sim.heave,sim.z,sim.yaw,sim.pitch+sim.bodyPitch,sim.roll+sim.bodyRoll));
   if(!cam.focus&&!cam.cockpit)bulbs.draw(G.POINTS);
   use(flakes);flakes.u('breeze',.42*cos(cam.yaw)+.19*sin(cam.yaw),cam.focus?0:(sim.velocity||0)*.069);flakes.u('scale',h/(2*t));
   if(particles.length){flurry.update(particles);flurry.draw(G.POINTS)}
  }}
}
