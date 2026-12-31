// Falling and blowing snow, powder thrown by the sled, dam vapour, lamps and the pressed ski and track marks.
// Weather flakes live on the GPU: particles() only sends the snow thrown by the machine.
function makeSpray(R){
 const {G,program,mesh,common}=R;
 const WIND=[2.1,.85],BOX=[22,11];
 // Instanced camera-facing quads. Attributes advance once per particle, corners come from gl_VertexID.
 function cards(layout,arr){
  const vao=G.createVertexArray(),buf=G.createBuffer(),stride=layout.reduce((a,b)=>a+b);let off=0;
  G.bindVertexArray(vao);G.bindBuffer(G.ARRAY_BUFFER,buf);
  layout.forEach((k,i)=>{G.enableVertexAttribArray(i);G.vertexAttribPointer(i,k,G.FLOAT,false,stride*4,off*4);G.vertexAttribDivisor(i,1);off+=k});
  if(arr)G.bufferData(G.ARRAY_BUFFER,arr,G.STATIC_DRAW);
  G.bindVertexArray(null);
  return {draw(n,data){
   if(!n)return;G.bindVertexArray(vao);
   if(data){G.bindBuffer(G.ARRAY_BUFFER,buf);G.bufferData(G.ARRAY_BUFFER,data,G.DYNAMIC_DRAW)}
   G.drawArraysInstanced(G.TRIANGLE_STRIP,0,4,n);G.bindVertexArray(null)
  }}
 }
 const CORNER=`vec2 corner(){return vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;}
 // Henyey-Greenstein lobes: strong glow towards the sun, a faint return behind the camera.
 float phase(vec3 dir){float m=dot(dir,solar);return .55+1.1*(1.-.36)/pow(1.36-1.2*m,1.5)*.42;}`;
 const flakes=program(common+CORNER+`
 layout(location=0) in vec4 seed;
 uniform mat4 near_;uniform vec4 home;uniform vec3 motion;uniform vec4 lens_;uniform vec2 count_;
 out vec2 uv;out vec4 tint;out float stretch;flat out float soft;
 void main(){
  float k=fract(float(gl_InstanceID)*.61803399),L=k<.36?${BOX[1]}.:${BOX[0]}.;
  float fall=.55+seed.w*.75;
  vec3 v=vec3(${WIND[0]},-fall,${WIND[1]})*(.75+.5*fract(seed.w*7.7));
  vec3 p=seed.xyz*L+v*clockTime+.22*sin(clockTime*vec3(1.1,1.7,1.3)+seed.zxy*41.)-home.xyz;
  p=mod(p,vec3(L))-vec3(L*.5,min(L*.5,2.6),L*.5);
  // Shutter streak relative to the moving camera.
  vec3 s=(v-motion)*lens_.z;
  vec4 a=near_*vec4(p+s*.5,1.),b=near_*vec4(p-s*.5,1.);
  float w=min(a.w,b.w);
  vec2 half_=lens_.xy*.5,A=a.xy/a.w*half_,B=b.xy/b.w*half_,d=A-B;
  float len=min(length(d),lens_.y*.20),f=lens_.w;
  vec2 dir=len>.01?normalize(d):vec2(0.,1.);
  float grain=(.0024+.0105*pow(fract(seed.w*31.7),5.))*f/w;
  float blur=.0042*f*abs(1./w-1./9.);
  float r=max(.62,grain+blur);
  soft=clamp(blur/r,0.,1.);
  float light=min(1.,pow(grain/r,.95)*1.15)*mix(1.,(r*2.)/(r*2.+len),.45);
  vec2 c=corner();
  vec2 xy=(A+B)*.5+dir*c.x*(len*.5+r)+vec2(-dir.y,dir.x)*c.y*r;
  uv=vec2(c.x*(len*.5+r)/r,c.y);stretch=len*.5/r;
  float dist=length(p);vec3 look=p/dist;
  float on=smoothstep(.42,.95,w)*(1.-smoothstep(L*.34,L*.49,dist));
  vec3 lit=ambient(vec3(0.,.6,0.))*1.02+sunColor*.24*phase(look);
  // Plates of ice flash when they turn through the sun.
  float flash=pow(abs(sin(clockTime*(2.+5.*seed.x)+seed.y*60.)),28.)*sunlit;
  lit+=sunColor*flash*(1.+3.*pow(max(0.,dot(look,solar)),6.));
  tint=vec4(film(air(lit,dist)),min(1.,light*mix(2.1,1.45,sunlit)+flash*.3)*on*count_.y);
  gl_Position=on<=.003||w<.3?vec4(2.,2.,2.,1.):vec4(xy/half_,(a.z+b.z)/(a.w+b.w),1.);
 }`,`
 in vec2 uv;in vec4 tint;in float stretch;flat in float soft;out vec4 pix;
 void main(){
  float q=length(vec2(max(0.,abs(uv.x)-stretch),uv.y));
  float taper=1.-.94*pow(abs(uv.x)/(stretch+1.),1.7);
  pix=vec4(tint.rgb,tint.a*taper*(1.-smoothstep(mix(.1,.45,soft),1.,q)));
 }`);
 const seeds=new Mat(4800*4),flakeRng=seed(627776);for(let i=0;i<seeds.length;i++)seeds[i]=flakeRng();
 const flurry=cards([4],seeds);
 // Powder: eroded, self-shadowed puffs, and small clods that keep their speed.
 const powder=program(common+CORNER+`
 layout(location=0) in vec4 ball;layout(location=1) in vec4 prop;layout(location=2) in vec3 speed;
 uniform mat4 near_;uniform vec3 home,right_,up_;uniform vec4 lens_;uniform vec3 motion;
 out vec2 uv;out vec4 tint;out vec3 sunward;out vec3 shade_;flat out vec4 kind;out float height;
 void main(){
  vec3 p=ball.xyz;vec2 c=corner();float r=ball.w,clod=prop.w;
  float dist=length(p-home),age=prop.y;vec3 look=(p-home)/max(dist,.01);
  vec3 rel=p-home;float light;
  float spin=prop.z*6.283+age*(prop.z-.5)*1.6;
  if(clod>.5){
   vec3 s=(speed-motion)*lens_.z*.8;
   vec4 a=near_*vec4(rel+s*.5,1.),b=near_*vec4(rel-s*.5,1.);
   vec2 half_=lens_.xy*.5,A=a.xy/max(a.w,.05)*half_,B=b.xy/max(b.w,.05)*half_,d=A-B;
   float len=min(length(d),lens_.y*.12);vec2 dir=len>.01?normalize(d):vec2(0.,1.);
   float px=r*lens_.w/max(a.w,.05),R=max(px,.7);
   vec2 xy=(A+B)*.5+dir*c.x*(len*.5+R)+vec2(-dir.y,dir.x)*c.y*R;
   uv=vec2(c.x*(len*.5+R)/R,c.y);kind=vec4(len*.5/R,prop.z,age,1.);
   gl_Position=min(a.w,b.w)<.3?vec4(2.,2.,2.,1.):vec4(xy/half_,(a.z+b.z)/(a.w+b.w),1.);
   light=prop.x*min(1.,px/R*1.3)*mix(1.,R/(R+len*.5),.5)*smoothstep(.5,1.4,a.w);
   height=1.;
  }else{
   vec3 q=rel+(right_*c.x+up_*c.y)*r;
   uv=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*c;
   kind=vec4(0.,prop.z,age,0.);height=(q.y+home.y)/r;
   gl_Position=near_*vec4(q,1.);
   light=prop.x*smoothstep(.6,2.2,dist);
  }
  // Sun direction in the frame of the rotated card.
  vec3 s=vec3(dot(solar,right_),dot(solar,up_),-dot(solar,cross(up_,right_)));
  sunward=vec3(mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*s.xy,s.z);
  float open=1.-cover(p);
  tint=vec4(sunColor*open*phase(look),light);
  shade_=ambient(vec3(0.,.85,0.));
 }`,common+`
 in vec2 uv;in vec4 tint;in vec3 sunward;in vec3 shade_;flat in vec4 kind;in float height;out vec4 pix;
 void main(){
  if(kind.w>.5){
   float q=length(vec2(max(0.,abs(uv.x)-kind.x),uv.y));
   pix=vec4(film(shade_*.86+tint.rgb*(.34+.2*uv.y)),tint.a*(1.-smoothstep(.35,1.,q)));return;
  }
  float r2=dot(uv,uv);if(r2>1.)discard;
  vec2 o=kind.y*vec2(317.,191.);float grow_=1.6+kind.z*.8;
  float a=cloudValue(o+uv*grow_),b=cloudValue(o*1.7+uv*grow_*2.3+a*.9),c=cloudValue(o*2.3+uv*grow_*5.1+b),e=cloudValue(o*3.1+uv*grow_*13.);
  float n=a*.42+b*.29+c*.19+e*.10;
  float body=(1.-r2)*1.42-(1.-n)*(1.42+.38*kind.z);
  float dens=smoothstep(-.02,.50,body);
  // Light falls off through the puff away from the sun.
  vec2 lean=vec2(a-.5,b-.5)*.9;
  float wrap=clamp(.5+.5*dot(normalize(vec3(uv*.95+lean,sqrt(1.-r2)*.8+.15)),sunward),0.,1.);
  float depth=mix(1.,.45,dens*(1.-wrap));
  vec3 lit=tint.rgb*(.10+.62*wrap*wrap)*depth+shade_*(.66+.40*wrap)*mix(1.,.80,dens);
  pix=vec4(film(lit),tint.a*dens*smoothstep(.0,.55,height));
 }`);
 const thrown=cards([4,4,3]);
 // Loose snow streaming a few centimetres over the river.
 const snakes=program(common+`
 layout(location=0) in vec3 pos;out vec3 world;out float fade;uniform float lift;
 void main(){
  world=vec3(eye.x+pos.x,lift*(1.+pos.z*.012),eye.z+pos.y);fade=pos.z;
  gl_Position=vp*vec4(world,1.);
 }`,common+`
 in vec3 world;in float fade;out vec4 pix;uniform float lift;uniform float force;
 void main(){
  const vec2 w=vec2(.927,.375);
  float dist=distance(world,eye);
  vec2 q=vec2(dot(world.xz,w),dot(world.xz,vec2(-w.y,w.x)));
  float t=clockTime*(5.4+lift*7.);
  float bend=cloudValue(vec2((q.x-t*.6)*.055,q.y*.05)+7.)*2.4;q.y+=bend+.35*sin(q.x*.21-t*.13);
  vec2 cell=vec2((q.x-t)*.12,q.y*.95)+lift*90.;
  float blurry=max(fwidth(cell.y),fwidth(cell.x));
  float a=mix(cloudValue(cell),.5,smoothstep(.35,.9,blurry));
  float b=mix(cloudValue(cell*vec2(2.1,2.7)+a),.5,smoothstep(.13,.4,blurry));
  float c=mix(cloudValue(cell*vec2(5.,8.7)+b),.5,smoothstep(.05,.14,blurry));
  float gust=smoothstep(.30,.68,cloudValue(vec2((q.x-t*.8)*.037,q.y*.052)+3.)*.7+.3*cloudValue(vec2(q.x-t*.8,q.y)*.05));
  float n=smoothstep(.40,.80,a*.52+b*.30+c*.18+.10*gust);
  float up=abs(eye.y-world.y)/dist;
  float alpha=n*gust*force*smoothstep(1.6,7.,dist)*(1.-smoothstep(70.,175.,dist))*mix(1.,.55,smoothstep(.1,.5,up));
  if(alpha<.003)discard;
  vec3 look=(world-eye)/dist;
  vec3 lit=ambient(vec3(0.,1.,0.))*1.08+sunColor*(1.-cover(world))*(.20+.35*pow(max(0.,dot(look,solar)),3.)+.25*solar.y);
  pix=vec4(film(air(lit,dist)),alpha);
 }`);
 const ringed=[];{
  const rings=[1.2,4,9,20,45,90,180],N=40;
  for(let i=1;i<rings.length;i++)for(let j=0;j<N;j++){
   const P=(r,k)=>[r*cos(k*TAU/N),r*sin(k*TAU/N),r],a=P(rings[i-1],j),b=P(rings[i],j),c=P(rings[i],j+1),d=P(rings[i-1],j+1);
   ringed.push(...a,...b,...c,...a,...c,...d)
  }
 }
 const sheet=mesh(ringed,[3]);
 // Soft billboards stay confined to the turbulent, non-ridable side of the start.
 const plumeSeeds=[],mistRng=seed(2304);
 for(let j=0;j<6;j++) for(let i=0;i<18;i++)
   plumeSeeds.push([(j-3)*40+4.2+31.6*mistRng(),6.6+mistRng()*3.7,mistRng(),5+mistRng()*7]);
 const vapour=program(common+`
 layout(location=0) in vec4 spread;
 uniform mat4 underDam;
 uniform float pixelF;
 out float life;out vec3 lit;out float dist;
 out vec2 noiseSeed;
 void main(){
  float t=fract(spread.z+clockTime*(.091+spread.z*.061));
  vec3 p=(underDam*vec4(spread.x+t*4.2,sqrt(t)*2.8-.39,-spread.y-t*5.,1.)).xyz;
  gl_Position=vp*vec4(p,1.);
  gl_PointSize=clamp(pixelF*spread.w*(.58+t)/max(1.,gl_Position.w),2.,395.);
  life=sin(t*3.14159)*.29;dist=distance(p,eye);
  float m=max(0.,dot((p-eye)/dist,solar));
  lit=ambient(vec3(0.,.5,0.))*.95+sunColor*(1.-cover(p))*(.30+.9*pow(m,5.));
  noiseSeed=vec2(spread.x,spread.z*144.+clockTime*.19);
 }`,common+`
 in float life;in vec3 lit;in float dist;
 in vec2 noiseSeed;
 out vec4 pix;
 void main(){
  vec2 xy=gl_PointCoord-.5;
  float n=cloudValue(noiseSeed+xy*4.)*.6+cloudValue(noiseSeed*4.+xy*10.)*.29+.11*cloudValue(noiseSeed+xy*23.);
  float alpha=life*(1.-smoothstep(.056,.488,length(xy*vec2(1.,1.33))))*(.36+n);
  pix=vec4(film(air(lit*(.86+.28*n-.3*xy.y),dist)),alpha);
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
    float fade=(.10+.55*rear*brake)*exp(-g*9.)+.30*exp(-g*g*190.);
    pix=vec4(film(mix(vec3(5.2,5.9,7.),vec3(3.2,.055,.018),rear)),fade*(1.-smoothstep(.31,.45,g)));
  }`);
 const bulbs=mesh([-.075,.862,-.655,.075,.862,-.655,0.,.652,1.585],[3]);
 // Marks are drawn as the ratio of light on the pressed surface to light on level
 // snow, and multiply whatever ground lies below. They need no colour of their own.
 const trace=program(common+`
 layout(location=0) in vec3 pos; layout(location=1) in vec2 prop;out vec2 tex;out vec3 world;
 void main(){tex=prop;world=pos;gl_Position=vp*vec4(pos,1.);gl_Position.z-=.000015*gl_Position.w;}`,common+`
 in vec2 tex;in vec3 world;out vec4 pix;
 float ridge(float x,float w){return exp(-x*x/(w*w));}
 // Height in metres of the belt print and of a ski rut with its keel line.
 float relief(vec2 t,float lugs){
  float d=abs(t.x),belt=1.-smoothstep(.17,.235,d),ski=1.-smoothstep(.052,.074,abs(d-.54));
  float bar=smoothstep(-.25,.55,sin(t.y*49.+sin(d*26.)*.9));
  float h=-.030*belt+.014*belt*bar*lugs*(.75+.25*sin(t.y*3.1))+.010*ridge(d-.258,.022);
  h+=-.018*ski-.012*ridge(d-.54,.009)+.009*ridge(abs(d-.54)-.082,.011);
  return h*(.86+.14*sin(t.y*2.3+d*5.));
 }
 void main(){
  vec3 X=dFdx(world),Y=dFdy(world);vec2 a=dFdx(tex),b=dFdy(tex);
  float det=a.x*b.y-a.y*b.x;float pixel=max(abs(a.x)+abs(b.x),.0008),along=abs(a.y)+abs(b.y);
  if(abs(det)<1e-12)discard;
  vec3 T=(X*b.y-Y*a.y)/det,B=(Y*a.x-X*b.x)/det;
  T/=max(length(T),.001);B/=max(length(B),.001);
  float lugs=1.-smoothstep(.025,.075,along),fine=1.-smoothstep(.012,.06,pixel);
  float e=max(.004,pixel*.7),g=max(.008,along*.6);
  float h=relief(tex,lugs);
  float hx=(relief(tex+vec2(e,0.),lugs)-relief(tex-vec2(e,0.),lugs))/(2.*e);
  float hy=(relief(tex+vec2(0.,g),lugs)-relief(tex-vec2(0.,g),lugs))/(2.*g);
  vec3 n=normalize(vec3(0.,1.,0.)-(T*hx+B*hy)*.8*mix(.25,1.,fine));
  float dark=max(trackShade(world),cover(world));
  float deep=clamp(-h/.034,0.,1.);
  // A rut hides part of the sky and, at low sun, stands in its own shade.
  float inside=1.-dark;inside*=1.-.72*deep*(1.-smoothstep(.12,.55,solar.y))*fine;
  vec3 flat_=sunColor*solar.y*(1.-dark)+ambient(vec3(0.,1.,0.));
  vec3 cut=sunColor*max(0.,dot(n,solar))*inside+ambient(n)*(1.-.34*deep);
  // Pressed snow is denser: slightly darker and bluer than the loose surface.
  vec3 k=cut/flat_*mix(vec3(1.),vec3(.86,.905,.955),deep);
  k=mix(vec3(1.),clamp(k,.25,1.35),1.-smoothstep(25.,120.,distance(world,eye)));
  pix=vec4(direct>.5?pow(k,vec3(.4545)):k,1.);
 }`);
 const traced=mesh(null,[3,2],true);
 // View-projection about the camera: no loss of precision ten kilometres down the river.
 function around0(f){const m=new Mat(f.vp),n=f.cam.cockpit?.076:.18;m[12]=m[13]=m[15]=0;m[14]=-2*1350*n/(1350-n);return m}
 const wrap=(x,n)=>x-floor(x/n)*n;
 return {
  tracks(f){
   const {use,ribbon}=f;if(!ribbon.length)return;
   G.depthMask(false);G.blendFuncSeparate(G.DST_COLOR,G.ZERO,G.ZERO,G.ONE);
   use(trace);traced.update(ribbon);traced.draw(G.TRIANGLE_STRIP);
   G.blendFuncSeparate(G.SRC_ALPHA,G.ONE_MINUS_SRC_ALPHA,G.ZERO,G.ONE);G.depthMask(true)
  },
  draw(f){
   const {cam,sim,around,use,w,h,t,particles,quality}=f,small=!!particles.light;
   if(sim.s<178){
    const dam=around.find(p=>p.s===0);
    if(dam){use(vapour);vapour.u('underDam',dam.matrix);vapour.u('pixelF',h/(2*t));fogPuffs.draw(G.POINTS)}
   }
   if(particles.snow){
    use(snakes);
    for(const [y,k] of quality<1.1?[[.05,1],[.21,.6]]:[[.09,1]]){snakes.u('lift',y);snakes.u('force',k*(sunlit?.55:.85));sheet.draw()}
   }
   use(optics);optics.u('pixelF',h/(2*t));optics.u('brake',sim.brake);
   optics.u('model',move(sim.x,sim.bounce+sim.heave,sim.z,sim.yaw,sim.pitch+sim.bodyPitch,sim.roll+sim.bodyRoll));
   if(!cam.focus&&!cam.cockpit)bulbs.draw(G.POINTS);
   if(!particles.snow)return;
   const rel=around0(f),way=sim.yaw-sim.slip,v=cam.focus?0:sim.velocity||0,lens=[w,h,.0085,h/(2*t)],speed=[sin(way)*v,0,-cos(way)*v];
   // Airborne snow is not nailed to the ground: it lowers the blur mask it covers.
   G.blendFuncSeparate(G.SRC_ALPHA,G.ONE_MINUS_SRC_ALPHA,G.ZERO,G.ONE_MINUS_SRC_ALPHA);
   const n=particles.length/11;
   if(n){
    const m=move(0,0,0,cam.yaw,cam.pitch,cam.roll||0);
    use(powder);powder.u('near_',rel);powder.u('home',cam.x,cam.y,cam.z);powder.u('right_',m[0],m[1],m[2]);powder.u('up_',m[4],m[5],m[6]);
    powder.u('lens_',...lens);powder.u('motion',...speed);thrown.draw(n,particles)
   }
   use(flakes);flakes.u('near_',rel);
   // 374 m is a whole number of both snow boxes.
   flakes.u('home',wrap(cam.x,374),wrap(cam.y,374),wrap(cam.z,374),0);
   flakes.u('motion',...speed);flakes.u('lens_',...lens);flakes.u('count_',0,sunlit?.62:.95);
   flurry.draw(sunlit?(small?500:1100):(small?2300:4800));
   G.blendFuncSeparate(G.SRC_ALPHA,G.ONE_MINUS_SRC_ALPHA,G.ZERO,G.ONE)
  }}
}
