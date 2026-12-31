// Winter sun vectors in east, up, south coordinates. The second and third
// positions rotate the January Takram reference around the local polar axis.
let sunlit=0,weatherIndex=2;
const winterLights=[[-.666011,.179684,.723978],[.003342,.355709,.934591],[-.392692,.300926,.869043]];

const snowData=(()=>{
 const noise=new Uint8Array(512*512*4),rnd=seed(1987);for(let i=0;i<noise.length;i++)noise[i]=rnd()*256;
 return noise})();
// Red River Run | original WebGL renderer, metric coordinates. Light calculations in display space.
const {sin,cos,tan,atan2,abs,min,max,sqrt,hypot,PI,exp,floor,round,pow}=Math;
const TAU=2*PI, clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x, lerp=(a,b,t)=>a+(b-a)*t, smooth=(a,b,t)=>{t=clamp((t-a)/(b-a));return t*t*(3-2*t)}, angle=a=>atan2(sin(a),cos(a)), damping=(k,t)=>1-exp(-k*t);
function seed(n){return function(){n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296}}
THREE.ColorManagement.enabled=false;
function rgb(x){return [((x>>16)&255)/255,((x>>8)&255)/255,(x&255)/255]}
// Blender hemisphere visibility, ordered by the Three.js mesh hierarchy.
function shadeSled(model,baked){
 let k=0;
 model.root.traverse(o=>{
  if(!o.isMesh)return;
  const g=o.geometry.attributes.color,ao=atob(baked[k++]||'');
  if(g.count!==ao.length)return;
  for(let i=0;i<g.count;i++){
   let f=ao.charCodeAt(i)/255;
   g.array[i*3]*=f;g.array[i*3+1]*=f;g.array[i*3+2]*=f;
  }
 });
 model.installExtras?.();return model
}
const Mat=Float32Array,identity=new Mat([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
function mul(a,b){
 let m=new Mat(16);
 for(let i=0;i<16;i+=4)for(let j=0;j<4;j++)m[i+j]=a[j]*b[i]+a[4+j]*b[i+1]+a[8+j]*b[i+2]+a[12+j]*b[i+3];return m;
}
function compose(obj){
 obj.updateMatrix();return obj.matrix.elements
}
function move(x,y,z,yaw=0,pitch=0,roll=0){
 let ca=cos(yaw),sa=sin(yaw),cp=cos(pitch),sp=sin(pitch),cr=cos(roll),sr=sin(roll);
 return new Mat([ca*cr-sa*sp*sr,cp*sr,sa*cr+ca*sp*sr,0,-ca*sr-sa*sp*cr,cp*cr,-sa*sr+ca*sp*cr,0,-sa*cp,-sp,ca*cp,0,x,y,z,1])
}
function cameraMatrix(cam){
 let t=move(cam.x,cam.y,cam.z,cam.yaw,cam.pitch,cam.roll||0),v=new Mat(identity);
 for(let i=0;i<3;i++){
  for(let j=0;j<3;j++)v[j*4+i]=t[i*4+j];
  v[12+i]=-(cam.x*v[i]+cam.y*v[4+i]+cam.z*v[8+i]);
 }
 let k=1/tan(cam.fov/2),f=1350,n=cam.cockpit?.076:.18;
 return mul(new Mat([k/cam.aspect,0,0,0,0,k,0,0,-(cam.shiftX||0),-(cam.shiftY||0),-(f+n)/(f-n),-1,0,0,-2*f*n/(f-n),0]),v)
}
function bootGL(gl){
 const G=gl;
 const aniso=G.getExtension('EXT_texture_filter_anisotropic')||G.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
 function shader(type,source){
  const s=G.createShader(type);G.shaderSource(s,'#version 300 es\nprecision highp float;\n'+source);G.compileShader(s);
  if(!G.getShaderParameter(s,G.COMPILE_STATUS))throw Error(G.getShaderInfoLog(s));return s;
 }
 function program(vs,fs){
  const p=G.createProgram();G.attachShader(p,shader(G.VERTEX_SHADER,vs));G.attachShader(p,shader(G.FRAGMENT_SHADER,fs));G.linkProgram(p);
  if(!G.getProgramParameter(p,G.LINK_STATUS))throw Error(G.getProgramInfoLog(p));
  const loc={};return {p,use(){G.useProgram(p)},u(name,...values){
   if(!(name in loc))loc[name]=G.getUniformLocation(p,name);let l=loc[name]; if(l===null||l===-1)return;
   if(typeof values[0]==='object')G.uniformMatrix4fv(l,false,values[0]);else G['uniform'+values.length+'f'](l,...values)
  },sam(name,i){if(!(name in loc))loc[name]=G.getUniformLocation(p,name); if(loc[name]!==null)G.uniform1i(loc[name],i)}};
 }
 function mesh(arr,layout=[3,3,3],dynamic=false){
  const vao=G.createVertexArray(),buf=G.createBuffer();G.bindVertexArray(vao);G.bindBuffer(G.ARRAY_BUFFER,buf);
  const stride=layout.reduce((a,b)=>a+b);let off=0;
  layout.forEach((k,i)=>{G.enableVertexAttribArray(i);G.vertexAttribPointer(i,k,G.FLOAT,false,stride*4,off*4);off+=k});
  let data={count:0,update(ar){G.bindBuffer(G.ARRAY_BUFFER,buf);G.bufferData(G.ARRAY_BUFFER,ar instanceof Mat?ar:new Mat(ar),dynamic?G.DYNAMIC_DRAW:G.STATIC_DRAW);this.count=ar.length/stride},draw(type=G.TRIANGLES){if(!this.count)return;G.bindVertexArray(vao);G.drawArrays(type,0,this.count)},free(){G.deleteVertexArray(vao);G.deleteBuffer(buf)}};
  if(arr)data.update(arr);return data
 }
 function texture(i,w,h,px){
  const t=G.createTexture();G.activeTexture(G.TEXTURE0+i);G.bindTexture(G.TEXTURE_2D,t);G.texImage2D(G.TEXTURE_2D,0,G.RGBA,w,h,0,G.RGBA,G.UNSIGNED_BYTE,px);G.texParameteri(G.TEXTURE_2D,G.TEXTURE_MIN_FILTER,G.LINEAR_MIPMAP_LINEAR);G.texParameteri(G.TEXTURE_2D,G.TEXTURE_MAG_FILTER,G.LINEAR);G.generateMipmap(G.TEXTURE_2D);
  if(aniso)G.texParameterf(G.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,min(4,G.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
 }
 const noise=snowData;
 texture(0,512,512,noise);
 // A periodic metre-scale snow height field. Red and green record the two
 // slopes, blue records a wind-packed ridge, alpha records large grain clusters.
 function windSlab(){
  const N=512,m=N-1,H=new Float32Array(N*N),A=new Uint8Array(N*N*4),rnd=seed(2544);
  for(let i=0;i<7600;i++){
   const x=rnd()*N,y=rnd()*N,f=rnd(),r=.72+f**7*37,depth=r*(.13+.24*rnd()),bend=rnd()-.5;
   const amp=(.19+.67*rnd())*(.046+.028*r)*(rnd()<.27?-1:1);
   const wid=Math.ceil(r),height=Math.ceil(depth*2.3+1);
   for(let j=-height;j<=height;j++)for(let k=-wid;k<=wid;k++){
    const u=k/r,v=(j/depth)+bend*(2.2*u*u-.67),t=1-u*u-v*v;
    if(t>0)H[((floor(y)+j)&m)*N+((floor(x)+k)&m)]+=amp*t*t*(.91+.66*v);
   }
  }
  function byte(n){return min(255,max(0,n|0))}
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
   const j=y*N+x,k=j*4,dx=H[y*N+((x+1)&m)]-H[y*N+((x-1)&m)],dy=H[((y+1)&m)*N+x]-H[((y-1)&m)*N+x];
   A[k]=byte(128-dx*498);A[k+1]=byte(128-dy*388);A[k+2]=byte(91+H[j]*180);A[k+3]=byte(43+205*rnd()**4);
  }
  return A
 }
 texture(7,512,512,windSlab());

 const common=`
 uniform mat4 vp;
 uniform vec3 eye;
 uniform float clockTime;
 uniform vec3 solar; uniform vec2 shadowDir;uniform float dusk;uniform float sunlit;uniform float haze;
 uniform sampler2D nt;
 uniform highp sampler2DShadow sunTex;
 uniform vec4 sunCentre;
 uniform vec3 contactOrigin;
 uniform highp sampler2D closeSun;
 // The rider moves independently from the distant, cached bridge shadow.
 float trackShade(vec3 p){
   if(contactOrigin.z==0.)return 0.;
   vec2 d=p.xz-contactOrigin.xy+shadowDir*p.y;
   if(max(abs(d.x),abs(d.y))>8.9)return 0.;
   vec2 uv=.5+d/18.;
   float z=.5-(p.y+.021)*.125;
   float v=max(0.,z-textureLod(closeSun,uv,0.).r);
   float r=(.00275+min(v*.051,.009));
   vec2 offset=vec2(.87,.5)*r;
   vec4 a=vec4(textureLod(closeSun,uv+offset,0.).r,textureLod(closeSun,uv-offset,0.).r,textureLod(closeSun,uv+vec2(offset.y,-offset.x),0.).r,textureLod(closeSun,uv+vec2(-offset.y,offset.x),0.).r);
   vec4 b=vec4(textureLod(closeSun,uv+vec2(0.,r),0.).r,textureLod(closeSun,uv-vec2(0.,r),0.).r,textureLod(closeSun,uv+vec2(r,0.),0.).r,textureLod(closeSun,uv-vec2(r,0.),0.).r);
   return dot(smoothstep(vec4(.0001),vec4(.007),z-a)+smoothstep(vec4(.0001),vec4(.007),z-b),vec4(.125));
 }

 float cover(vec3 p){
  if(sunCentre.w==0.)return 0.;
  vec2 q=(p.xz-sunCentre.xy+shadowDir*p.y)*sunCentre.z;
  float fade=1.-smoothstep(.36,.478,max(abs(q.x),abs(q.y)));
  if(fade<=0.)return 0.;
  float depth=.5-(p.y+.14)/128.;
  vec2 tc=q+.5;
  vec2 u=vec2(.36,.86)*sunCentre.w;
  vec2 v=vec2(u.y,-u.x);
  float bias=depth-.00095;
  float pass=texture(sunTex,vec3(tc+u,bias))+texture(sunTex,vec3(tc-u,bias));
  pass+=texture(sunTex,vec3(tc+v,bias))+texture(sunTex,vec3(tc-v,bias));
  pass+=2.*texture(sunTex,vec3(tc,bias));
  return fade*(1.-pass/6.);
 }
 float cloudValue(vec2 p){vec2 i=floor(p),f=fract(p);return textureLod(nt,(i+f*f*(3.-2.*f)+.5)/512.,0.).r;}
 vec3 mist(vec3 c, float dist){
    float d=dist*.795*haze*mix(1.,1.56,smoothstep(8.,26.,eye.y)*(1.-smoothstep(36.,75.,eye.y)));
    float aerial=1.+(1.-sunlit)*.18;
    float a=1.-exp(-d*(.00058+.0000054*d)*aerial);
    a=clamp(a+.047*smoothstep(48.,220.,d)*(1.-smoothstep(240.,615.,d)),0.,1.);
    vec3 fog=mix(vec3(.562,.617,.698),vec3(.838,.864,.896),smoothstep(18.,476.,d));
    fog=mix(fog,vec3(.963,.813,.707),dusk*smoothstep(86.,610.,d)*.61);
    // Gentle highlight compression preserves warm detail on snow.
    vec3 high=max(c-.845,vec3(0.));
    c=min(vec3(.845),c)+high/(1.+4.35*high);
    return mix(c,fog,a);

 }
 `;
 const sky=program(`
 layout(location=0) in vec2 xy;
 uniform mat4 basis;
 uniform vec4 film;
 out vec3 dir;
 void main(){dir=mat3(basis)*vec3((xy-film.zw)*film.xy,-1.);gl_Position=vec4(xy,1.,1.);}`,common+`
 in vec3 dir;out vec4 pix;
 float fbm(vec2 p){
  mat2 m=mat2(1.58,1.32,-1.32,1.58);
  float v=.5*cloudValue(p);p=m*p;v+=.25*cloudValue(p);p=m*p;v+=.125*cloudValue(p);p=m*p;v+=.067*cloudValue(p);p=m*p;v+=.035*cloudValue(p);return v;
 }
 void main(){
  vec3 r=normalize(dir);float alt=max(.0,r.y);
  vec2 p=r.xz*3.0/(alt+.105)+vec2(9.9+clockTime*.015,22.);
  vec3 light=solar;float d=max(0.,dot(r,light));
  float n=fbm(p*.72),c=fbm(p*1.23+1.75*n+vec2(10.,3.));
  float cov=smoothstep(.16,.79,.7*n+.45*c);
  vec3 cl=mix(vec3(.91,.926,.933),vec3(.353,.423,.517),cov);
  cl+=vec3(.08,.08,.087)*(c-n);
  cl+=vec3(.32,.274,.211)*pow(d,8.)*(1.1-cov*.52)+.16*pow(d,58.);
  vec3 col=mix(vec3(.818,.855,.884),cl,smoothstep(0.,.35,alt)*.49+.51*smoothstep(.0,.159,alt));
  float rift=fbm(vec2(p.x*1.3,p.y*3.6)+c*1.33);
  col+=vec3(.09,.085,.078)*smoothstep(.06,.37,alt)*(.53-rift)*2.4;
  col+=vec3(.096,.070,.045)*pow(d,35.)*(1.5-cov);
  // Stratocumulus breaking up towards the southwest. Remaining sun stays diffuse.
  vec2 deck=p*vec2(.38,.75)+vec2(3.,7.);
  float band=fbm(deck+vec2(rift,-rift)*1.23);
  float breakUp=smoothstep(.35,.89,.66*band+.57*c);
  float horizon=exp(-alt*5.5);
  vec3 base=mix(vec3(.37,.477,.601),vec3(.858,.88,.91),horizon);
  vec3 cloudLight=mix(vec3(.852,.886,.924),vec3(.405,.467,.537),smoothstep(.24,.82,(.42*n+.39*c+.36*band)));
  cloudLight+=.105*(.5-rift)+.06*(.6-band);
  vec3 sky=mix(base,cloudLight,.42+.58*breakUp);
  sky=mix(vec3(.842,.867,.898),sky,smoothstep(.00,.17,alt));
  sky+=vec3(1.0000000,0.7885684,0.5979244)*.195*pow(d,6.)*(1.44-.85*breakUp);
  sky+=vec3(1.0000000,0.7885684,0.5979244)*.228*pow(d,52.)*(1.-.64*breakUp);
  sky+=vec3(.105,.058,.01)*exp(-abs(alt-.061)*12.)*pow(d,2.);
  // Thin sheets of cloud part over the river. Keep the same solar azimuth
  // as the bridge, forest and vehicle shadow maps in both weather states.
  vec3 zenith=mix(vec3(.783,.844,.902),vec3(.142,.394,.696),1.-exp(-alt*3.32));
  float cirrus=fbm(p*vec2(.33,1.77)+.24*c+vec2(12.,3.));
  float cirro=smoothstep(.49,.86,cirrus+.21*band-.13*n);
  float opacity=smoothstep(.544,.754,band*.31+c*.35+n*.35+.094*rift);
  vec3 mantle=mix(vec3(.993,.978,.938),vec3(.573,.678,.809),smoothstep(.51,.821,.52*band+.63*c));
  vec3 blue=mix(zenith,vec3(.984,.961,.916),.44*cirro);
  blue=mix(blue,mantle,.94*opacity);
  blue+=vec3(.22,.139,.072)*pow(d,4.7)+vec3(.434,.353,.227)*pow(d,72.)+vec3(.56,.63,.52)*pow(d,950.);
  blue=mix(vec3(.851,.882,.912),blue,smoothstep(.0,.102,alt));
  vec3 sunset=mix(vec3(.248,.402,.575),vec3(.831,.823,.818),exp(-alt*4.65));
  float cirrusLight=smoothstep(.45,.92,cirrus*1.11+.23*band-.14*n);
  float solarBand=pow(d,5.);
  vec3 wisp=mix(vec3(.934,.867,.804),vec3(.533,.578,.642),smoothstep(.54,.81,.8*c+.45*band));
  sunset=mix(sunset,wisp,min(.84,.82*opacity+.62*cirrusLight));
  sunset+=vec3(.122,.038,-.026)*exp(-alt*13.);
  sunset+=vec3(.268,.105,.023)*pow(d,2.6);
  sunset+=vec3(.262,.118,.033)*exp(-abs(alt-.14)*7.2)*solarBand;
  sunset+=vec3(.336,.305,.246)*pow(d,109.)+vec3(1.12,.92,.87)*pow(d,2100.);
  sunset+=vec3(.035,.016,-.021)*(1.-smoothstep(.001,.11,alt));
  vec3 day=mix(blue,zenith,.19)+vec3(.11,.07,.024)*pow(d,47.);
  vec3 strata=mix(vec3(.837,.865,.895),vec3(.433,.514,.621),1.-exp(-alt*2.11));
  strata+=smoothstep(.025,.31,alt)*(.096*(.52-band)+.081*(.48-rift)+.048*(.56-c));
  strata+=vec3(.134,.119,.087)*pow(d,7.)*(1.-.67*breakUp);
  vec3 skyOut=mix(mix(strata,sky,.24),mix(day,sunset,dusk),sunlit);
  pix=vec4(skyOut,1.);
 }`);
 const skyTri=mesh([-1,-1,3,-1,-1,3],[2]);
 const surface=program(common+`
 layout(location=0) in vec3 pos;
 layout(location=1) in vec3 extra;
 uniform float base;out vec3 world,uvs;
 void main(){world=pos;uvs=extra;gl_Position=vp*vec4(world,1.0);if(base>.5)gl_Position.z=.999999*gl_Position.w;}
 `,common+`
 in vec3 world,uvs; out vec4 pix;uniform highp sampler2D belts;
 uniform vec4 sled;
 uniform vec4 bridge;
 uniform float lamp;
 uniform sampler2D reflection;uniform highp sampler2D slabMap;
 uniform vec3 screen;
 float billows(vec2 p) {
   float a=cloudValue(p);
   float b=cloudValue(p*2.12+vec2(17.,3.));
   float c=cloudValue(p*5.81+b*.41);
   return a*.57+b*.29+c*.14-.5;
 }
 uniform float base;
 float lay(vec2 p){return texture(nt,(p+.5)/512.).r-.5;}
 float g(float x){return exp(-x*x);}
 void main(){
  float d=length(world-eye);
  if(base>.5){pix=vec4(mist(vec3(.832,.869,.902),d),1.);return;}
  vec2 v=world.xz;
  float crossT=uvs.x,s=uvs.y,bank=uvs.z;
  vec2 a=mat2(.83,-.558,.558,.83)*v;
  a+=vec2(.76,.81)*sin(v.yx*.092+v.xy*.12)+vec2(.64,1.73)*sin(v.xy*.038-v.yx*.023);
  float co=lay(v*.21),r=lay(a*vec2(.26,1.43)),f=lay(a*vec2(1.8,10.)),f2=lay(a*vec2(6.,24.));
  float dn=lay(v*43.)*.071+lay(v*137.)*.061;
  float m=lay(a*vec2(.15,.74)+r*.45);
  float n=co*.072+r*.065+f*.06+f2*.066+dn+(m*m*.25-.011)+lay(v*.042)*.059;
  float wind=lay(a*vec2(.083,1.12)+m*.21);
  float ridge=smoothstep(.16,.43,wind+r*.24);
  float swept=s+3.2*sin(.19*crossT-.048*s)+.69*sin(.55*crossT+.327*s);
  float lateral=crossT+.65*sin(.234*s+.17*crossT)+.26*sin(1.64*s-.43*crossT);
  // Same geolocated bands of scoured ice as the traction calculation.
  vec2 floe=vec2(lateral*.117+swept*.034,swept*.063-lateral*.036);
  float field=.57*cloudValue(floe)+.30*cloudValue(floe*2.34+vec2(15.,36.))+.13*cloudValue(floe*5.71+4.72);
  float ice=smoothstep(.712,.844,field+co*.032+r*.035+m*.04+f*.033)*smoothstep(0.,2.,bank);
  float crackAA=min(.075,.14*length(fwidth(a)));
  float powder=smoothstep(2.82,4.45,abs(crossT))*(1.-ice);
  float rem=1.-smoothstep(38.,130.,d);
  float high=smoothstep(7.,55.,eye.y);
  vec3 snow=vec3(.841,.864,.883)+n*(.79-.4*high)+powder*(.041*ridge+.032*wind+.027*r)*(1.-high*.54);
  snow+=high*vec3(.009,.006,.003)+high*(cloudValue(v*.038)-.5)*.064;
  snow-=high*vec3(.056,.032,.015)*smoothstep(0.,6.,bank);
  float crust=texture(nt,(a*vec2(24.,51.)+.5)/512.,-.75).g-.5;
  float scuff=texture(nt,(a*vec2(5.,21.)+.5)/512.,-.5).b-.5;
  snow+=vec3(.91,.96,1.)*(crust*.061+scuff*.041)*rem;
  snow+=vec3(.8,.91,1.)*smoothstep(.38,.5,crust)*.12*rem;
  // Foot-scale pressure ridges. A windward face is bright, its lee is blue.
  vec2 breeze=a*vec2(.68,2.65)+vec2(.27,.78)*sin(a.x*.5)+.52*co;
  float drift=co*.32,windward=m*.33;
  if(d<75.&&haze<1.22){
   drift=billows(breeze);
   windward=billows(breeze+vec2(.044,.34));
  }
  float striation=sin(17.*a.y+6.4*drift+2.4*m+co*3.)*(.33+1.1*abs(drift));
  float fadeR=1.-smoothstep(11.,74.,d);
  float driftLight=(windward-drift)*.23+.017*striation;
  float exposed=powder*.67+.33;
  snow+=(driftLight*fadeR+.039*drift)*exposed;
  snow+=vec3(.012,.013,.023)-vec3(.021,.014,.012)*(1.-smoothstep(-.083,.078,driftLight))*exposed*fadeR;
  snow-=vec3(.046,.038,.032)*smoothstep(.08,.32,cloudValue(v*.056)-.5+.15*co);
  float frostLayer=smoothstep(-.12,.28,co+scuff*.3);
  snow-=powder*vec3(.049,.043,.032)*(1.-frostLayer);

  {
   // Packed trail. Churned edges and worn paths are drawn in the same
   // coordinates as the sled physics. Avoid a dead-straight painted line.
   vec2 slabUV=mat2(.827,-.562,.562,.827)*v;
   vec4 slab=texture(slabMap,slabUV*.061+vec2(.016*m,.011*co),-.22);
   vec4 fine=texture(slabMap,mat2(.967,.255,-.255,.967)*slabUV*.312+vec2(.06*co,.012*m),-.15);
   vec2 grad=(slab.rg-.5)*1.34+(fine.rg-.5)*.64;
   float detail=dot(grad,vec2(-.64,.79));
   float breakage=slab.b-.38+(fine.b-.38)*.66;
   float driftWidth=co*.47+.28*r+.32*breakage;
   float x=crossT+.068*lay(v*1.4)+.024*f2;
   float ab=abs(x);
   float edge=1.-smoothstep(2.28,3.49,ab+driftWidth+.32*m);
   float corr=1.-smoothstep(11.,104.,d);
   float nearIce=(1.-smoothstep(33.,138.,d))*(1.-.92*ice);
   float trackNoise=lay(vec2(x*5.1,s*.32))+.46*lay(vec2(x*38.,s*2.9));
   float packedSnow=.061*trackNoise+.027*lay(vec2(x*12.,s*.054));
   float grooves=0.;
   float strafe=.21*sin(.056*s)+.038*sin(s*.375);
   float aa=clamp(fwidth(crossT)*.34,.002,.19);
   for(int j=0;j<3;j++){
    float jj=float(j);
    float center=(jj-1.)*1.44+.355*sin(.044*s+jj*33.)+.193*cos(.11*s+jj*5.)+strafe;
    float z=abs(crossT-center+.032*f+.016*f2);
    float wear=.45+.4*smoothstep(-.4,.28,lay(vec2(s*.066,jj*33.))+co*.56);
    float ripple=cos(37.*s+jj*2.22+z*3.2+co);
    float rut=1.-smoothstep(.163-aa,.221+aa,z);
    float tread=smoothstep(.14,.96,ripple)*(1.-smoothstep(.024,.16,fwidth(s)));
    float rail=g((z-.515)/(.051+aa)),lip=g((z-.584)/(.060+aa));
    packedSnow+=wear*(rut*(-.104+.063*tread)+.077*g((z-.234)/(.043+aa))-.154*rail+.107*lip);
    grooves+=wear*(rut+.87*rail);
   }
   snow+=edge*(packedSnow*(.11+.89*corr)-n*.31-vec3(.056,.046,.029));
   float torn=g((ab-3.16-driftWidth)*1.36);
   float fleck=smoothstep(.4,.86,fine.a)*max(.0,detail+.34);
   snow+=vec3(.88,.925,1.)*(detail*(.092+.068*sunlit)+breakage*.041+fleck*.116)*nearIce*(1.-edge*.48+.64*torn);
   snow-=vec3(.084,.059,.036)*nearIce*torn*(.81+1.2*slab.g);
   snow+=torn*(.055+.099*r+.12*breakage)*corr;
   snow-=vec3(.077,.055,.041)*exp(-max(0.,bank)*.18);

   // Shadows from the full survey persist across the edge of the near shadow map.
   vec4 ecology=textureLod(belts,vec2((crossT/1.35+256.)/512.,(s/3.25+32.)/4096.),0.);
   float shrub=ecology.b,rock=ecology.a;
   float toe=exp(-abs(bank+.37+co*.52+.18*f)*.97);
   float dirt=.5+cloudValue(v*.34+.45*f)-.51;
   float toeWear=toe*smoothstep(.245,.75,dirt+rock*.24+shrub*.28+.26*co);
   snow-=vec3(.18,.202,.21)*toeWear;
   if(bank<0.){
    vec3 slope=normalize(cross(dFdx(world),dFdy(world)));
    if(slope.y<0.)slope=-slope;
    float under=dot(slope,solar);
    snow+=sunlit*(under-.386)*vec3(.148,.112,.066);
    float erode=lay(v*.95+co*2.2);
    float relief=.52*cloudValue(v*.091)+.28*cloudValue(v*.47+co)+.2*dirt;
    float vein=lay(vec2(s*.92,world.y*5.4+co*1.87)+f2*.38);
    float bluff=smoothstep(.055,.55,1.-slope.y);
    float bar=1.-smoothstep(.9,7.5+relief*5.,-bank);
    float turf=shrub*(.35+.65*bar);
    vec2 cutUV=vec2(s*1.09,world.y*3.91+co*1.19);
    float strata=.57*lay(cutUV)+.28*lay(cutUV*3.07+f)+.15*lay(cutUV*7.6);
    float crust=.19*lay(v*3.5)+.18*strata+.09*erode;
    float bare=smoothstep(.68,.858,relief+.116*f+.18*vein+.207*bluff+.16*turf+.19*bar*rock+.173*toe+crust);
    float band=smoothstep(.60,.81,crust+relief+.15*vein+.17*erode+.13*turf)*(1.-smoothstep(1.5,16.,-bank));
    snow+=.031*co+.027*r+.047*erode-.017+.073*(under-.34);
    snow-=vec3(.105,.087,.076)*smoothstep(.03,.78,bluff)*(.58+.42*relief);
    vec3 clay=mix(vec3(.364,.302,.258),vec3(.572,.493,.388),rock);
    clay+=.217*strata+.14*erode+.108*vein+.123*(dirt-.5)+.093*under;
    float patches=lay(v*1.45+vec2(.29*co,.684*vein))+.65*lay(v*3.13);
    float ribs=lay(vec2(s*3.15,world.y*12.)+.42*patches);
    float dirtMask=smoothstep(.05,1.1,bare*.83+band*.30+.22*patches+.14*ribs);
    float cleft=lay(cutUV*vec2(1.4,3.8)+.38*vein);
    float facets=lay(v*6.+3.*cleft);
    clay+=.126*patches+.087*ribs+.132*cleft+.096*facets;
    clay*=vec3(.846,.819,.855);
    clay+=vec3(.058,.069,.092)*smoothstep(.13,.41,cleft+.34*facets);
    clay*=.80+.20*smoothstep(.05,.91,world.y+.19*co);
    dirtMask*=.74+.26*smoothstep(-.32,.07,cleft+.42*strata+.28*facets);
    clay*=.91+.09*smoothstep(.08,.82,-bank);
    // Erosion exposes narrow sediment beds. Water-darkened cuts stay below
    // the drier, rounded winter cornice. Broken crust collects on flatter ledges.
    vec2 faceUv=vec2(s*.41,world.y*1.35+.16*co+.13*strata+.21*bank);
    float seam=lay(faceUv*vec2(.48,3.16))+.45*lay(faceUv*vec2(1.35,12.));
    float runoff=lay(vec2(s*2.19+vein*.57,world.y*.95));
    float scarp=smoothstep(.0,.57,bluff+.19*strata-.141*runoff);
    float fringe=1.-smoothstep(.38,2.58,world.y+.85*co+.55*vein);
    float lip=smoothstep(.08,.29,seam+.34*patches+.25*vein);
    float puddle=clamp(.28+.5*runoff+fringe*.74-.2*lip,0.,1.);
    clay=mix(clay,clay*vec3(.73,.768,.84)+.108*puddle,puddle);
    clay+=.074*runoff+.09*seam-.061*scarp+.056*lip;
    float crustMask=smoothstep(.21,.53,.35*lip+.22*seam+.37*patches+.19*strata+.48*co+.084*ribs);
    float ledges=1.-smoothstep(.08,.45,bluff);
    dirtMask=clamp((dirtMask+.089*scarp)*(1.-.87*crustMask)-.06*ledges,0.,1.);
    snow=mix(snow-.033*seam,clay,dirtMask);
    snow-=vec3(.106,.077,.042)*max(.0,seam)*scarp;
    snow+=.048*facets*bar;
    float woods=ecology.r*(.78+.32*dirt+.30*erode);
    float edge=smoothstep(0.,1.6,-bank)*(1.-smoothstep(299.,335.,abs(crossT)));
    snow*=1.-edge*(vec3(.233,.211,.175)*woods+vec3(.281,.25,.208)*ecology.g);
    snow-=vec3(.093,.092,.09)*edge*shrub*bar*relief;
    snow+=.069*(cloudValue(v*.18+.61*relief)-.5);
   }else{
    // A broken snow lip and a hairline blue seam where shore meets river ice.
    float cut=bank-.63-.25*co-.11*r-.057*f-.28*cloudValue(v*.23);
    snow-=vec3(.139,.105,.075)*exp(-abs(cut)*5.2)*(.64+.46*dirt)*max(rock,shrub);
    snow+=.045*exp(-abs(cut-.33)*3.)*dirt;
    float ledge=bank-.21-.23*co-.27*lay(vec2(s*.73,r))-.082*f;
    snow-=vec3(.24,.203,.178)*(1.-smoothstep(.018,.26+min(.53,d*.002),abs(ledge)))*(.8+.4*co);
    snow-=vec3(.136,.099,.071)*exp(-max(bank,0.)*.61)*(.74+.47*r);
    if(bank<7.){
     float toeIce=1.-smoothstep(.34,2.12,bank+.73*co+.42*r+.31*f);
     float frost=lay(vec2(s*.74,bank*4.49+co))+.34*f2;
     float shelf=smoothstep(-.41,.31,frost+.31*m);
     vec3 pack=mix(vec3(.354,.422,.454),vec3(.766,.837,.884),shelf)+.13*co+.13*f2;
     snow=mix(snow,pack,toeIce*.67);
     snow-=vec3(.183,.144,.121)*g((ledge+.235*frost)*6.)*(.78+.22*r);
    }
   }

   float glint=pow(max(0.,dot(solar,normalize((world-eye)*vec3(1.,-1.,1.)))),13.);
   snow+=vec3(.091,.062,.029)*glint;
   // Thin windswept ice, refrozen seams and windrows along the trail.
   if(ice>.001){
    float glaze=clamp(ice*(.78+co*.38+r*.31+f*.21-.18*ridge),0.,.92);
    vec2 iceUV=a*vec2(.17,.34)+.034*co+.007*vec2(r,m);
    float seam=abs(fract(iceUV.y+.27*abs(fract(iceUV.x*2.3)-.5)+.041*lay(a*.45))-.5);
    float vein=abs(fract(iceUV.x+.45*abs(fract(iceUV.y*1.9)-.5)+.012*lay(a*.8))-.5);
    float line=(1.-smoothstep(.0,.005+crackAA,min(seam,vein+.0015)))*rem*(.006/(.006+crackAA));
    vec3 glass=mix(vec3(.322,.462,.544),vec3(.714,.790,.849),pow(1.-clamp(eye.y/max(.01,d),0.,1.),3.));
    glass+=.10*co+.083*m+.052*r+.022*f2+.38*line+.11*pow(abs(wind)*2.,4.);
    float grazing=1.-clamp(eye.y/max(.12,d),0.,1.);
    glass-=vec3(.082,.062,.045);
    float ticks=texture(nt,vec2(lateral*69.,s*.79)*.00195).r-.5;
    glass+=vec3(.08,.07,.06)*ticks*rem;
    glass+=glint*vec3(.418,.325,.24)*(.65+drift);
    // Reflected geometry is projected in world space and scattered by the ice.
    vec2 reflectUV=gl_FragCoord.xy*screen.xy;
    vec2 warp=vec2(m+.37*f,r+.75*drift+.23*ticks)*vec2(.009,.031);
    vec4 mirrored=textureLod(reflection,reflectUV+warp,0.);
    glass=mix(glass,mirrored.rgb*vec3(.78,.886,.978)+.043,
              (.19+.51*grazing)*mirrored.a*screen.z);
    vec3 V=normalize(eye-world);
    vec3 N=normalize(vec3(.052*grad.x,1.,.046*grad.y));
    vec3 skyRay=reflect(-V,N);
    float film=clamp(.12+.87*pow(1.-max(.0,dot(N,V)),4.),.08,1.);
    float depthNoise=texture(slabMap,v*.112).b;
    vec3 frost=mix(vec3(.222,.312,.346),vec3(.62,.734,.81),film)+.091*slab.b+.065*depthNoise;
    glass=mix(glass,frost,.44*(1.-mirrored.a*screen.z));
    glass+=.108*(fine.b-.42)+.085*detail+.134*line;
    glass-=.083*clamp(grooves,0.,1.)*rem;
    snow=mix(snow,glass,glaze);
    snow+=vec3(.07,.067,.05)*smoothstep(.34,.47,crust)*ice*fadeR;

   }
   // Glancing winter light and shadow on the upper crust. The large-scale
   // ripple is continuous across chunks and independent of the camera.
   vec2 draught=vec2(.78*v.x+.63*v.y,-.63*v.x+.78*v.y);
   float breakup=cloudValue(draught*vec2(.028,.055)+co*.21);
   float slide=lay(draught*vec2(.19,.86)+vec2(co,r*.35));
   float sastrugi=lay(draught*vec2(.047,.31)+breakup+vec2(m,.54*slide));
   float face=lay(draught*vec2(.047,.31)+breakup+vec2(m,.54*slide+.20))-sastrugi;
   float flatSnow=smoothstep(0.,6.,bank)*(1.-ice*.78);
   snow+=flatSnow*powder*(.069*face+.033*slide+.047*sastrugi);
   snow-=vec3(.12,.089,.052)*flatSnow*powder*smoothstep(.05,.33,sastrugi+.46*slide);
   snow+=vec3(.086,.085,.068)*flatSnow*powder*smoothstep(.21,.49,face+r*.18);
   if(s>510.&&s<1100.&&bank>0.&&crossT< -8.){
     // The ploughed lane turns off the west side. Its position changes each winter.
     float curve=clamp((641.-s)/82.,0.,1.);
     float pathX=-39.+sin(.018*(s-542.))*3.-44.*curve*curve;
     float laneX=crossT-pathX;
     float lane=abs(laneX+.32*co+.15*m);
     float approach=smoothstep(549.,568.,s)*(1.-smoothstep(1033.,1076.,s))*smoothstep(0.,1.5,bank);
     float clearing=(1.-smoothstep(3.24,4.32,lane))+.58*g((lane-12.)/6.5)*smoothstep(622.,654.,s);
     float tracks=.43*g((lane-1.12-.22*sin(s*.065))*6.5)+.38*g((lane-2.56+.24*cos(s*.041))*5.9);
     snow=mix(snow,vec3(.706,.753,.795)+.055*co+.081*r+.046*f2+.091*scuff-.16*tracks,clearing*approach);
     const vec4 vehicles[11]=vec4[11](vec4(140.116926,-610.839801,-0.963046,0.269336),vec4(114.971187,-625.813606,0.999785,0.020735),vec4(132.800132,-653.709222,-0.898567,0.438835),vec4(116.445327,-699.277756,-0.884267,0.466982),vec4(112.472856,-727.498498,0.965706,-0.259639),vec4(79.706698,-740.270915,-0.990877,0.134771),vec4(62.278558,-791.007646,-0.941789,0.336204),vec4(79.321529,-817.871445,0.891442,-0.453135),vec4(41.167964,-851.171965,-0.989814,0.142368),vec4(9.853298,-930.450542,-0.806158,0.591700),vec4(20.820920,-970.728191,0.846880,-0.531783));
     float matte=0.,press=0.;
     for(int j=0;j<11;j++){
      vec4 pose=vehicles[j];vec2 delta=v-pose.xy;
      if(dot(delta,delta)>225.)continue;
      vec2 axle=vec2(dot(delta,pose.zw),dot(delta,vec2(-pose.w,pose.z)));
      bool van=j==1||j==5||j==9;
      float z=axle.y,y=abs(z),wb=van?1.575:1.78,x=abs(axle.x);
      vec2 outside=max(vec2(x,y)-vec2(.7,van?2.05:2.24),0.);
      float cavity=.54*exp(-dot(outside,outside)*4.7);
      float sink=g((y-wb)*3.86)*g((x-.888)*4.73);
      matte=max(matte,min(.84,cavity+.51*sink));
      float curving=.029*pow(max(0.,z-2.),2.);
      float depth=abs(abs(axle.x+curving*(mod(float(j),2.)*2.-1.)+.012*f2)-.872);
      float stamp=smoothstep(-wb-.21,-wb,z)*(1.-smoothstep(5.,13.,z));
      float tread=.5+.5*sin(39.*z+19.*depth+3.*curving);
      press+=stamp*((.103+.051*tread+.036*f2)*(1.-smoothstep(.104,.179,depth))-.071*g((depth-.175)*24.));
      float stepId=floor((z+.4)/.607),bootX=axle.x-1.32-.197*mod(stepId,2.)+.054*sin(stepId);
      vec2 sole=vec2(bootX,(fract((z+.4)/.607)-.5)*.607);
      float printDist=length(sole*vec2(14.,6.4));
      press+=smoothstep(-3.1,-2.7,z)*(1.-smoothstep(.87,1.40,z))*(.123*g(printDist)-.049*g((printDist-1.1)*4.));
     }
     snow=snow*(1.-matte)-press*(.93+.22*r);
     float pull=abs(mod(s+sin(laneX*.12)*3.+.22*co,26.)-13.);
     float arc=abs(pull-4.-2.26*sin(lane*.17)+.076*m);
     float wheels=g((arc-.88)*5.)*(1.-smoothstep(.13,.82,fwidth(s)));
     float shoulders=smoothstep(1.,6.,lane)*(1.-smoothstep(15.,22.,lane));
     float stomp=smoothstep(.11,.43,lay(v*2.79)+.37*scuff-.23*co);
     snow-=approach*shoulders*(vec3(.078,.071,.067)*wheels+vec3(.107,.087,.062)*stomp+.047*(r+.49));
     snow+=approach*(.104*g((lane-4.26)*1.6)-.109*g((lane-4.99)*1.47))*(1.+r+.2*m);
   }
   float shade=cover(world);

   snow*=1.-shade*vec3(.251,.191,.122)*(.53+.47*sunlit);
   if(sunlit>.01){
    float softLight=smoothstep(.18,.74,cloudValue(v*.0061+vec2(3.,5.))+.162*breakup);
    vec3 sunlight=vec3(.116,.075,.029)*(.39+.61*softLight);
    snow+=sunlit*((1.-shade)*sunlight*(1.-.25*ice)-vec3(.043,.027,.006)*shade*max(.0,flatSnow));
    snow-=sunlit*vec3(.062,.039,.009)*(1.-softLight);
    snow+=sunlit*vec3(.14,.129,.081)*smoothstep(.426,.494,crust)*smoothstep(.08,.4,scuff)*rem;
    snow+=sunlit*vec3(.11,.079,.045)*glint;
   }
   if(dusk>.0){
    float bounce=smoothstep(.0,.67,cloudValue(v*.009+.12*breakage));
    float rim=1.-shade;
    vec3 warmth=mix(vec3(.057,.002,-.076),vec3(.109,.023,-.048),bounce);
    snow+=dusk*(warmth*rim-.043+vec3(-.078,-.017,.064)*shade);
    snow+=dusk*glint*vec3(.233,.121,.031)*rim;
    snow+=dusk*vec3(.22,.11,.035)*pow(max(0.,dot(solar,normalize((world-eye)*vec3(1.,-1.,1.)))),180.)*(.31+.66*ice);
   }
   snow-=bridge.w*vec3(.083,.072,.066)*exp(-pow(abs((s-bridge.x)/bridge.y),2.));
   vec2 w=v-sled.xy;
   vec2 rel=vec2(dot(w,sled.zw),dot(w,vec2(-sled.w,sled.z)));
   float sh=.49*exp(-rel.x*rel.x*2.19-rel.y*rel.y*.66)+.24*g(rel.x*3.87)*g((rel.y-.47)*1.13);
   sh+=.26*g((abs(rel.x)-.535)*10.)*g((rel.y+.93)*2.)+.14*g(rel.x*.72)*g(rel.y*.65);
   sh+=.094*g((rel.x-.48)*1.4)*g((rel.y+.25)*.93);
   // A second, softer lobe extends the runner and rider shadows away from the cloud break.
   vec2 soft=rel-vec2(dot((normalize(shadowDir)*.99),sled.zw),dot((normalize(shadowDir)*.99),vec2(-sled.w,sled.z)));
   float lobe=g(soft.x*1.44)*g(soft.y*.75);
   snow*=1.-sh*.80;
   snow*=1.-vec3(.195,.155,.105)*trackShade(world)*(1.-shade*.6);
   snow*=1.-vec3(.135,.11,.083)*lobe;
   snow*=vec3(.984,.993,1.0);
   float lightFalloff=max(.0,1.-length(vec2(rel.x*1.18,(rel.y+4.8)*.52))*.234);
   snow+=vec3(.089,.087,.065)*lightFalloff*lamp;

   vec2 wisp=a*vec2(.092,1.61)-clockTime*vec2(.77,.124);
   snow+=.056*powder*rem*smoothstep(.12,.49,lay(wisp)+.4*lay(wisp*.29));
   snow+=lamp*vec3(.16,.132,.083)*g((rel.y+4.)*.45)*g(rel.x*.61);
   snow+=vec3(.064,.004,.0)*g((rel.y-1.84)*2.1)*g(rel.x*2.2);
  }
  pix=vec4(mist(snow,d),1.);
 }`);
 const solid=program(common+`
 layout(location=0) in vec3 pos;
 layout(location=1) in vec3 nor;
 layout(location=2) in vec3 colour;
 uniform mat4 model;out vec3 partPos;out vec3 world,norm,albedo;flat out float finish;
 void main(){
 vec4 m=model*vec4(pos,1.);partPos=pos;world=m.xyz;norm=transpose(inverse(mat3(model)))*nor;finish=floor(colour.r*.5);albedo=colour-vec3(2.*finish,0.,0.);gl_Position=vp*m;
 }`,common+`
 in vec3 partPos;in vec3 world,norm,albedo;flat in float finish;out vec4 pix;
 uniform vec3 tint;uniform vec4 surface;
 uniform vec3 emit;float layBark(vec2 uv){return texture(nt,uv/512.).r-.5;}
 void main(){
  vec3 e=eye-world;float d=length(e);vec3 v=e/d;
  vec3 n=norm*inversesqrt(max(.000001,dot(norm,norm)));if(dot(n,v)<0.)n=-n;
  vec3 l=solar;
  float ndl=dot(n,l);
  float hemi=.76+.21*n.y+.125*ndl+.056*max(0.,-n.y);
  float metal=surface.x;float gloss=1.-surface.y;
  float fres=pow(clamp(1.-dot(n,v),0.,1.),3.);
  vec3 refl=reflect(-v,n);float skyLight=smoothstep(-.12,.29,refl.y);
  float shine=pow(max(dot(n,normalize(l+v)),0.),8.+gloss*66.);
  vec3 base=albedo*tint;
  float shadow=cover(world);
  shadow=max(shadow,.84*trackShade(world));
  vec3 c=base*hemi*vec3(1.005,1.01,1.026);
  float grit=texture(nt,world.xz*.035+world.y*vec2(.019,.088)).r-.5;
  float weave=texture(nt,world.xz*.334+world.y*vec2(.133,.148)).g-.5;
  float stone=texture(nt,(world.xz+world.y*.791)*.006).b-.5;
  float grain=(.062*grit+.047*weave+.084*stone)*surface.y;
  c+=grain*(.13+c)*smoothstep(2.3,9.,d);
  // Mineral streaks on porous walls, less pronounced near the top.
  float upright=1.-smoothstep(.14,.62,abs(n.y));
  float wet=(.5-texture(nt,(world.xz*1.22+vec2(world.y*.046,-world.y*.071))/512.).r);
  c+=vec3(.051,.046,.043)*upright*wet*surface.y*smoothstep(5.,22.,d);
  c-=vec3(.082,.065,.045)*upright*surface.y*(1.-smoothstep(.06,3.6,world.y+wet*.8));
  c+=weave*.023*surface.y*(1.-smoothstep(4.,12.,d));
  c*=1.-shadow*vec3(.164,.132,.104);
  vec3 rim=mix(vec3(1.),vec3(1.0000000,0.7885684,0.5979244),.59)*max(0.,dot(refl,l));
  c+=rim*(.033+metal*.14)*gloss;
  c+=vec3(.056,.067,.087)*pow(max(0.,-n.y),2.)*.46;
  c+=vec3(.74,.84,.97)*((.027+.151*gloss+.24*metal)*skyLight*(.31+.69*fres)+(.078+.23*gloss)*fres+(.06+.43*gloss)*shine);
  c*=1.-.23*(1.-smoothstep(.01,.47,world.y));
  // Metre-scale finishes. Filter each course as it approaches one pixel.
  if(finish>.5&&finish<7.5){
    vec2 tangent=normalize(vec2(norm.z+1.e-6,-norm.x));
    vec2 uv=vec2(dot(world.xz,tangent),world.y);
    vec2 fp=max(fwidth(uv),vec2(.002));
    float stria=texture(nt,uv*vec2(.035,.139)).r-.5;
    if(finish<2.5){
      bool rock=finish<1.5;
      vec2 span=rock?vec2(.55,.219):vec2(.219,.085);
      vec2 tile=uv/span;
      tile.x+=.5*mod(floor(tile.y),2.);
      if(rock)tile.x+=fract(sin(mod(floor(tile.y),37.)*73.)*211.);
      vec2 edge=min(fract(tile),1.-fract(tile))*span;
      vec2 seam=1.-smoothstep(-.38*fp,.38*fp+vec2(.008),edge-vec2(.004));
      float joint=max(seam.x,seam.y);
      float variation=texture(nt,(floor(tile)+.5)/512.).g-.5;
      float visibility=1.-smoothstep(.32,1.52,fp.y/span.y);
      float mortar=max(seam.x,seam.y)*visibility;
      float patina=cloudValue(uv*vec2(.84,.36)+.13*stria);
      float drip=layBark(uv*vec2(9.,.63)+.27*patina);
      float flake=smoothstep(.13,.41,grit+.27*weave+.24*drip);
      c+=vec3(.112,.083,.057)*(patina-.5)+.067*drip;
      c-=vec3(.073,.069,.052)*flake*(.28+.72*mortar);
      c=mix(c,vec3(.73,.68,.593)+.09*stria,mortar*.28);
      c*=1.+visibility*(variation*(rock?.33:.245)-.216*joint+stria*.16);
      c+=visibility*vec3(.032,.03,.027)*smoothstep(.82,.99,fract(tile.y));
      c+=(.09*stria+.07*wet)*vec3(.75,.72,.68);
    }else if(finish<4.5){
      bool siding=finish<3.5;
      float t=siding?uv.y/.172:uv.x/.255;
      float k=1.-smoothstep(.20,.89,siding?fp.y/.172:fp.x/.255);
      float head=fract(t);
      float seams=abs(fract(uv.x*.205+floor(t)*.37)-.5);
      float oxidation=smoothstep(.27,.5,layBark(uv*vec2(13.,1.31))+.29*stria);
      c-=.072*oxidation*vec3(.81,.94,1.);
      if(siding)c+=k*(.049*smoothstep(.77,.92,head)-.087*(1.-smoothstep(.002,.015,seams)));
      c*=1.+k*(.075*(.5-fract(t))-.19*smoothstep(.77,1.,fract(t))+.065*stria);
    }else if(finish>6.5){ c=vec3(.67); }else if(finish>5.5){
      vec2 barkUV=vec2(uv.x*23.+.34*stria,uv.y*2.2);
      float fiber=layBark(barkUV)+.44*layBark(barkUV*vec2(2.17,.71));
      c+=vec3(.17,.15,.125)*fiber+.052*grit;
      c*=.86+.16*smoothstep(.2,2.,world.y);
    }else{
      float hills=cloudValue(vec2(atan(refl.x,refl.z)*92.,.71*uv.y))-.5;
      float reflection=smoothstep(-.14,.15,refl.y+stria*.067+wet*.13+.17*hills);
      vec3 panes=mix(vec3(.092,.143,.169),vec3(.58,.68,.73),reflection);
      float curtains=cloudValue(vec2(floor(uv.x*.57),floor(uv.y*.32))*5.71);
      float veil=.5+.5*sin(uv.x*28.+.25*stria);
      float interior=smoothstep(.46,.71,curtains)*(.79+.21*veil);
      panes+=interior*vec3(.13,.095,.072);
      panes+=vec3(.062,.076,.097)*smoothstep(-.5,.09,refl.y+.25*hills)+.042*wet;
      float skyline=cloudValue(vec2(atan(refl.z,refl.x)*58.+.37*uv.x,uv.y*.52));
      float reflected=smoothstep(-.028,.064,refl.y+(skyline-.5)*.32+wet*.03);
      panes=mix(panes,vec3(.22,.295,.347)+.039*stria,.25+.25*reflected);
      panes+=.147*reflected+.031*veil*interior;
      c=mix(c,panes,.62+.20*fres)+.043*stria;
      c+=vec3(.19,.163,.114)*pow(max(0.,dot(refl,l)),21.);
      c*=.93+.15*smoothstep(-.05,.14,refl.y+.15*hills);
      c*=1.-.25*shadow;
    }
  }

  c+=emit;
  // Cool diffuse bounce and a broad, soft-edged reflection of the cloud break.
  vec3 key=solar;
  float wrap=smoothstep(-.2,.69,dot(n,key))*(1.-shadow);
  c*=mix(vec3(.902,.954,1.024),vec3(1.103,1.063,1.003),wrap);
  float lobe=pow(max(dot(key,refl),.0),10.+47.*gloss);
  c+=vec3(.71,.553,.391)*lobe*(.058+.38*gloss+.36*metal);
  c+=vec3(.162,.224,.27)*(1.-skyLight)*metal*fres;
  if(d>6.&&surface.y>.72){
    // Mineral streaks below the waterline, pores in weathered concrete.
    vec2 vert=vec2(world.x+world.z,world.y);
    float wet=(.75+.67*stone)*(1.-smoothstep(.63,3.06,world.y));
    float stain=texture(nt,vert*vec2(.024,.00056)).g-.5;
    c*=1.-(1.-abs(n.y))*(.28*wet+.22*stain+.076*grit);
  }
  if(surface.w>.5)c=base;
  if(surface.z<.99)c+=.28*skyLight+.064;
  float sparkle=pow(max(0.,dot(refl,l)),34.);
  c+=vec3(1.,.903,.815)*sparkle*gloss*(.093+.24*metal);
  if(finish<6.5&&base.b>.84&&base.r>.79&&n.y>.35&&surface.y>.68&&d>9.){
    c=min(c,vec3(.925,.945,.964)+.037*grit+.026*stone);
    vec2 rp=world.xz*vec2(.16,.39);
    float sweep=.65*cloudValue(rp)+.35*cloudValue(rp*.27);
    c-=.031*max(0.,wet)+vec3(.103,.082,.048)*smoothstep(.43,.83,sweep+.24*grit);
    c+=.023*weave;
    c-=vec3(.093,.071,.042)*shadow;
  }
  c*=mix(vec3(1.),mix(vec3(.842,.907,1.016),vec3(1.179,1.119,1.015),wrap),sunlit*.84);
  if(finish>4.5&&finish<5.5)c+=sunlit*vec3(.003,.067,.112)*(.48+.52*skyLight);
  if(finish>7.5){
    float Y=world.y;
    float farBank=cloudValue(vec2(atan(refl.x,refl.z)*17.,Y*4.))-.5;
    float line=refl.y+.105*farBank+.068*stone;
    float canopy=smoothstep(-.076,.12,line);
    vec3 env=mix(vec3(.176,.231,.256),vec3(.696,.795,.898),canopy);
    env=mix(env,vec3(.763,.807,.852),1.-smoothstep(-.49,-.135,line));
    float highlight=exp(-abs(line-.143)*13.);
    vec2 sheet=vec2(dot(world.xz,normalize(vec2(n.z+.0001,-n.x))),Y);
    float spatter=texture(nt,sheet*.106).g-.5;
    float salt=texture(nt,sheet*vec2(.043,.29)).b-.5;
    float spray=smoothstep(-.919,-.48,-Y+.18*spatter+.084*salt+.09*stone);
    float occlude=(1.-.153*shadow)*(.58+.42*smoothstep(.03,.41,Y));
    if(finish<8.5){
      c=base*clamp(.714+.19*ndl+.325*n.y,.37,1.19);
      c=mix(c,env,.137+.358*fres)+.128*highlight+.173*shine;
      c=mix(c,vec3(.531,.519,.492)+.163*weave,spray*(.462+.37*spatter+.27*salt));
    }else if(finish<9.5){
      c=base*(.309+env*.85)+.24*highlight+.27*shine;
    }else if(finish<10.5){
      float wash=smoothstep(1.22,1.93,Y);
      float silhouettes=cloudValue(vec2(atan(refl.z,refl.x)*42.,Y*2.8+2.*refl.y));
      c=base*.66+env*(.217+.25*wash+.21*fres)+.077*highlight+.056*farBank;
      c+=vec3(.067,.071,.073)*smoothstep(.44,.6,wash+.15*silhouettes)*smoothstep(.3,.61,silhouettes);
      c+=.034*smoothstep(.31,.48,spatter+.32*salt);
    }else{
      c=base*(.77+.264*ndl)+.031*weave+.024*grit+.056*fres;
      c+=.048*spray*smoothstep(-.22,.3,spatter+.4*salt);
    }
    c*=occlude;
  }
  if(finish>6.5&&finish<7.5){
    float w=albedo.b;
    float t=abs(albedo.g+.12*grit+.032*weave);
    float tyre=abs((w>5.4?abs(t-.244*w):t)-min(.83,w*.19));
    float shoulder=smoothstep(w*.5-.98,w*.5,t+.28*stone+.24*grit);
    float path=1.-smoothstep(.056,.271+min(fwidth(t),.41),tyre);
    float wear=(w>=6.?.119:.067)*path;
    vec3 road=mix(vec3(.592,.645,.692),vec3(.817,.854,.895),clamp(shoulder+.2*grit+.39*stone+.37*weave+(w<5.?.42:.1),0.,1.));
    c=(road-wear+.07*weave+.09*grit+.041*stone)*vec3(.982,.994,1.);
    c+=sunlit*vec3(.085,.058,.024);
    c*=1.-vec3(.34,.26,.17)*shadow;
  }
  c*=mix(vec3(1.),mix(vec3(.826,.876,.983),vec3(1.175,1.045,.889),wrap),dusk);
  c+=vec3(.173,.078,.013)*dusk*pow(max(dot(refl,solar),0.),24.)*gloss;
  c=clamp((c-.34)*1.061+.338,0.,1.);
  if(d<1.2&&surface.z<.99){
    vec2 uv=vec2(partPos.x,partPos.y);
    float rim=smoothstep(.15,.24,abs(uv.x))+.67*smoothstep(1.312,1.374,uv.y)+.35*smoothstep(-1.13,-1.02,-uv.y);
    float glaze=smoothstep(.51,.92,.51*cloudValue(uv*65.)+.41*cloudValue(uv*288.)+.16*rim)*clamp(rim,0.,1.);
    float strip=smoothstep(.72,.985,sin(uv.x*128.+uv.y*46.))*smoothstep(.154,.27,abs(uv.x));
    pix=vec4(mix(vec3(.29,.445,.54)+.22*uv.y,vec3(.977,.984,1.),min(1.,glaze+strip*.45)),.112+.49*glaze+.133*strip+.038*rim);
    return;
  }
  pix=vec4(mist(c,d),min(1.,surface.z+fres*.26));
 }`);
 const trees=program(common+`
 layout(location=0) in vec3 pos;layout(location=1) in vec3 tex;
 out vec2 uv;out float dist;out float shade;
 void main(){
   uv=tex.xy;dist=length(pos-eye);shade=tex.z;
   vec3 displaced=pos;
   float tip=clamp((1.-fract(tex.y*4.)-.006)*1.03,0.,1.);
   float cell=floor(tex.y*4.)*4.+floor(tex.x*4.);
   float herb=step(13.5,cell);
   float bough=step(9.5,cell)*(1.-step(12.5,cell));
   float phase=dot(pos.xz,vec2(.162,.089))-clockTime*1.51;
   float pulse=smoothstep(-.32,1.06,sin(phase)+.28*sin(.31*phase+pos.z*.081));
   float ripple=sin(phase*2.13+pos.z*.723+.72*cell);
   float flex=(.042+.083*herb-.027*bough)*(pulse+.31*ripple+.26*sin(phase*.51));
   displaced.xz+=vec2(.91,.44)*flex*tip*tip*(1.-smoothstep(66.,228.,dist));
   displaced.y-=abs(flex)*tip*tip*herb*.11;
   gl_Position=vp*vec4(displaced,1.);
 }
 `,common+`
 uniform sampler2D atlas;
 in vec2 uv;in float dist;in float shade;out vec4 pix;
 void main(){
  vec4 c=texture(atlas,uv,-.44);if(c.a<.034)discard;
  float cell=floor(uv.y*4.)*4.+floor(uv.x*4.);
  float brush=step(12.5,cell);
  float height=1.-fract(uv.y*4.);
  vec3 tree=mix(vec3(.286,.275,.27),c.rgb*vec3(1.08,1.04,1.025),smoothstep(.0,.64,c.a))*shade;
  vec3 twig=mix(vec3(.277,.253,.233),vec3(.415,.356,.279),brush);
  tree=mix(twig*shade,tree,smoothstep(.02,.79,c.a));
  tree*=.84+.21*height;
  tree+=vec3(.044,.041,.038)*smoothstep(.43,.91,height)*(1.-brush);
  tree*=mix(vec3(1.),vec3(1.08,1.03,.973),sunlit);
  tree*=mix(vec3(1.),vec3(1.13,1.,.907),dusk);
  pix=vec4(mist(tree,dist),smoothstep(.021,.746,c.a));
 }`);
 // Project the axial Gaussian crown lobes from the Spark build into screen space.
 const crowns=program(common+`
 layout(location=0) in vec3 pos;
 layout(location=1) in vec2 axes;
 layout(location=2) in vec4 tint;
 out vec4 rgba;
 out vec2 ratio;
 uniform float scale;
 void main(){
  gl_Position=vp*vec4(pos,1.);
  float d=distance(eye,pos);
  float dp=abs((eye.y-pos.y)/max(.1,d));
  vec2 sigma=vec2(axes.x,mix(axes.y,axes.x,dp*dp));
  float s=max(sigma.x,sigma.y);
  ratio=vec2(5.6*s)/sigma;
  float pixels=5.6*s*scale/max(.12,gl_Position.w);
  gl_PointSize=clamp(pixels,1.,96.);
  if(d>445.||pixels<.8||gl_Position.w<.12)gl_Position=vec4(2.,2.,2.,1.);
  rgba=vec4(mist(tint.rgb,d),tint.a*smoothstep(.8,3.,pixels)*(1.-smoothstep(190.,445.,d))*smoothstep(2.,8.,d));
 }`,`
 in vec4 rgba;in vec2 ratio; out vec4 pix;
 void main(){
  vec2 uv=(gl_PointCoord-.5)*ratio;
  float a=rgba.a*exp(-.5*dot(uv,uv));
  if(a<.003)discard;
  pix=vec4(rgba.rgb,a);
 }`);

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
 }`,`
 in vec2 motion;in float alpha;in float plume;out vec4 pix;
 void main(){
 vec2 uv=gl_PointCoord-.5;
 vec2 dir=normalize(motion+vec2(.0001));
 float q=length(vec2(dot(uv,dir),dot(uv,vec2(-dir.y,dir.x))*(1.+.67*min(2.8,length(motion)))))*2.;
 float fleck=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));
 float body=1.-smoothstep(.09,1.,q+.19*plume*(fleck-.5));
 vec3 spray=mix(vec3(.99,1.,1.),vec3(.62,.735,.824),smoothstep(-.04,.53,uv.y));
 pix=vec4(mix(vec3(.973,.984,1.),spray,plume),alpha*body);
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
  pix=vec4(vec3(.866,.899,.935)+n*.067,alpha);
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
  }`,`
  in float rear;
  uniform float brake;
  out vec4 pix;
  void main(){
    float g=length((gl_PointCoord-.5)*vec2(.93,1.48));
    float fade=(.18+.52*rear*brake)*exp(-g*7.)+.21*exp(-g*g*119.);
    pix=vec4(mix(vec3(.81,.928,1.),vec3(1.,.105,.044),rear),fade*(1.-smoothstep(.31,.45,g)));
  }`);
 const bulbs=mesh([-.103,.826,-.748,.103,.826,-.748,0.,.605,1.468],[3]);
 const trace=program(common+`
 layout(location=0) in vec3 pos; layout(location=1) in vec2 prop;out vec2 tex;
 void main(){tex=prop;gl_Position=vp*vec4(pos,1.);gl_Position.z-=.000015*gl_Position.w;}`,`
 in vec2 tex;out vec4 pix;
 void main(){float d=abs(tex.x);
 float fade=1.-smoothstep(.04,.135,fwidth(tex.y));
 float rib=cos(tex.y*46.+abs(tex.x)*14.+.51*sin(tex.y*9.));
 float groove=(1.-smoothstep(.164,.213,d))*(.37+.158*fade*rib+.049*sin(tex.y*7.9));
 groove+=.093*exp(-pow(abs((d-.181)*59.),2.));
 float carbide=.45*exp(-pow(abs((d-.54)*34.),2.));
 float lip=.52*exp(-pow(abs((d-.217)*52.),2.))+.46*exp(-pow(abs((d-.585)*51.),2.));
 pix=vec4(mix(vec3(.31,.402,.51),vec3(.974,.99,1.),step(groove+carbide,lip)),max(lip,groove+carbide));}
 `);
 // Reuse a local orthographic depth map as the rider moves down the river.
 const cast=program(`
 layout(location=0) in vec3 pos;
 layout(location=1) in vec3 attr;
 out vec2 uv;
 uniform vec2 shadowDir;uniform vec2 anchor;uniform mat4 model;
 void main(){
  vec3 world=(model*vec4(pos,1.)).xyz;
  uv=attr.xy;
  gl_Position=vec4((world.xz-anchor+shadowDir*world.y)/150.,-world.y/64.,1.);
 }`,`
 in vec2 uv;uniform float plants;uniform sampler2D atlas;
 out vec4 frag;
 void main(){if(plants>.5&&texture(atlas,uv).a<.5)discard;frag=vec4(1.);}
 `);
 const shadowSize=1536,fb=G.createFramebuffer(),depth=G.createTexture();
 G.activeTexture(G.TEXTURE0+2);G.bindTexture(G.TEXTURE_2D,depth);
 G.texImage2D(G.TEXTURE_2D,0,G.DEPTH_COMPONENT24,shadowSize,shadowSize,0,G.DEPTH_COMPONENT,G.UNSIGNED_INT,null);
 for(let key of [G.TEXTURE_MIN_FILTER,G.TEXTURE_MAG_FILTER])G.texParameteri(G.TEXTURE_2D,key,G.LINEAR);
 G.texParameteri(G.TEXTURE_2D,G.TEXTURE_COMPARE_MODE,G.COMPARE_REF_TO_TEXTURE);
 G.texParameteri(G.TEXTURE_2D,G.TEXTURE_COMPARE_FUNC,G.LEQUAL);
 for(let key of [G.TEXTURE_WRAP_S,G.TEXTURE_WRAP_T])G.texParameteri(G.TEXTURE_2D,key,G.CLAMP_TO_EDGE);
 G.bindFramebuffer(G.FRAMEBUFFER,fb);
 G.framebufferTexture2D(G.FRAMEBUFFER,G.DEPTH_ATTACHMENT,G.TEXTURE_2D,depth,0);
 G.drawBuffers([G.NONE]);G.readBuffer(G.NONE);
 const sunOK=G.checkFramebufferStatus(G.FRAMEBUFFER)===G.FRAMEBUFFER_COMPLETE;
 G.bindFramebuffer(G.FRAMEBUFFER,null);
 function lightProjection(p){
   const [x,y,z]=winterLights[weatherIndex];
   p.u('shadowDir',-x/y,-z/y)
 }
 let shadowWeather=-1;
 let shadowX=0,shadowZ=0,shadowWorld=null;
 function shadows(chunks,around,sim,world){
  if(!sunOK||(shadowWeather===weatherIndex&&shadowWorld===world&&hypot(shadowX-sim.x,shadowZ-sim.z)<19))return;
  shadowWeather=weatherIndex;shadowWorld=world;shadowX=sim.x;shadowZ=sim.z;
  G.bindFramebuffer(G.FRAMEBUFFER,fb);G.viewport(0,0,shadowSize,shadowSize);
  G.enable(G.DEPTH_TEST);G.depthMask(true);G.disable(G.BLEND);G.clear(G.DEPTH_BUFFER_BIT);
  cast.use();lightProjection(cast);cast.u('anchor',shadowX,shadowZ);cast.u('model',identity);cast.u('plants',0);cast.sam('atlas',1);
  for(let c of chunks)c.props.draw();
  function renderDepth(o,m){
    let tr=mul(m,compose(o));
    if(o.geometry){
      if(!o.geometry._gpu)o.geometry._gpu=putGeometry(o);
      cast.u('model',tr);o.geometry._gpu.draw()
    }
    for(let ch of o.children)renderDepth(ch,tr)
  }
  for(let p of around)if(abs(p.s-sim.s)<328)renderDepth(p.obj,p.matrix);
  cast.u('model',identity);cast.u('plants',1);for(let c of chunks)c.trees.draw();
  G.bindFramebuffer(G.FRAMEBUFFER,null)
 }

 const pool=G.createFramebuffer(),mirror=G.createTexture(),zMirror=G.createTexture();
 const reflectionSize=640;
 function attachPoolTexture(tex,unit,depth){
  G.activeTexture(G.TEXTURE0+unit);G.bindTexture(G.TEXTURE_2D,tex);
  G.texImage2D(G.TEXTURE_2D,0,depth?G.DEPTH_COMPONENT16:G.RGBA8,reflectionSize,reflectionSize,0,depth?G.DEPTH_COMPONENT:G.RGBA,depth?G.UNSIGNED_SHORT:G.UNSIGNED_BYTE,null);
  for(let k of [G.TEXTURE_MIN_FILTER,G.TEXTURE_MAG_FILTER])G.texParameteri(G.TEXTURE_2D,k,depth?G.NEAREST:G.LINEAR);
  for(let k of [G.TEXTURE_WRAP_S,G.TEXTURE_WRAP_T])G.texParameteri(G.TEXTURE_2D,k,G.CLAMP_TO_EDGE);
  G.framebufferTexture2D(G.FRAMEBUFFER,depth?G.DEPTH_ATTACHMENT:G.COLOR_ATTACHMENT0,G.TEXTURE_2D,tex,0);
 }
 G.bindFramebuffer(G.FRAMEBUFFER,pool);
 attachPoolTexture(mirror,3,false);attachPoolTexture(zMirror,4,true);
 const mirrorOK=G.checkFramebufferStatus(G.FRAMEBUFFER)===G.FRAMEBUFFER_COMPLETE;
 G.bindFramebuffer(G.FRAMEBUFFER,null);G.activeTexture(G.TEXTURE0);
 const flip=new Mat(identity);flip[5]=-1;
 const nearCast=program(`
 layout(location=0) in vec3 pos;
 uniform mat4 model;
 uniform vec2 shadowDir;uniform vec2 anchor;
 void main(){
   vec3 p=(model*vec4(pos,1.)).xyz;
   gl_Position=vec4((p.xz-anchor+shadowDir*p.y)/9.,-p.y*.25,1.);
 }`,`out vec4 frag;void main(){frag=vec4(1.);}`);
 const closeFbo=G.createFramebuffer(),contactMap=G.createTexture();
 G.activeTexture(G.TEXTURE0+5);G.bindTexture(G.TEXTURE_2D,contactMap);
 G.texImage2D(G.TEXTURE_2D,0,G.DEPTH_COMPONENT16,512,512,0,G.DEPTH_COMPONENT,G.UNSIGNED_SHORT,null);
 for(let key of [G.TEXTURE_MIN_FILTER,G.TEXTURE_MAG_FILTER])G.texParameteri(G.TEXTURE_2D,key,G.NEAREST);
 for(let key of [G.TEXTURE_WRAP_S,G.TEXTURE_WRAP_T])G.texParameteri(G.TEXTURE_2D,key,G.CLAMP_TO_EDGE);
 G.bindFramebuffer(G.FRAMEBUFFER,closeFbo);G.framebufferTexture2D(G.FRAMEBUFFER,G.DEPTH_ATTACHMENT,G.TEXTURE_2D,contactMap,0);
 G.drawBuffers([G.NONE]);G.readBuffer(G.NONE);
 const nearOK=G.checkFramebufferStatus(G.FRAMEBUFFER)===G.FRAMEBUFFER_COMPLETE;
 G.bindFramebuffer(G.FRAMEBUFFER,null);G.activeTexture(G.TEXTURE0);
 function castSled(ride,sim){
   G.bindFramebuffer(G.FRAMEBUFFER,closeFbo);G.viewport(0,0,512,512);
   G.enable(G.DEPTH_TEST);G.depthMask(true);G.disable(G.BLEND);G.clear(G.DEPTH_BUFFER_BIT);
   nearCast.use();lightProjection(nearCast);nearCast.u('anchor',sim.x,sim.z);
   function visit(o,m){
    if(!o.visible)return;
    const model=mul(m,compose(o));
    if(o.geometry&&o.material.opacity>=.97){
     if(!o.geometry._gpu)o.geometry._gpu=putGeometry(o);
     nearCast.u('model',model);o.geometry._gpu.draw();
    }
    for(const ch of o.children)visit(ch,model);
   }
   visit(ride.root,move(sim.x,sim.bounce,sim.z,sim.yaw,sim.pitch,sim.roll));
   G.bindFramebuffer(G.FRAMEBUFFER,null)
 }
 const traced=mesh(null,[3,2],true),flurry=mesh(null,[3,2],true);
 G.enable(G.DEPTH_TEST);G.depthFunc(G.LEQUAL);G.blendFunc(G.SRC_ALPHA,G.ONE_MINUS_SRC_ALPHA);
 function putGeometry(o){
  let a=o.geometry.attributes, p=a.position.array,n=a.normal?.array,c=a.color?.array,idx=o.geometry.index?.array,sz=idx?idx.length:p.length/3,buf=new Mat(sz*9);
  for(let i=0;i<sz;i++){
   let j=idx?idx[i]*3:i*3; for(let k=0;k<3;k++){buf[i*9+k]=p[j+k];buf[i*9+k+3]=n?n[j+k]:(k==1?1:0);buf[i*9+k+6]=c?c[j+k]:1}
  }
  return mesh(buf)
 }
 function object(o,m,trans){
  if(!o.visible)return;
  let world=mul(m,compose(o));
  if(o.geometry){
   if(o.material.opacity<.99)trans.push([o,world]);else drawObject(o,world);
  }
  for(let ch of o.children)object(ch,world,trans)
 }
 function drawObject(o,m){
  let mat=o.material,c=mat.color,e=mat.emissive;
  if(!o.geometry._gpu)o.geometry._gpu=putGeometry(o);
  solid.u('model',m);solid.u('surface',mat.metalness??.025,mat.roughness??.76,mat.opacity,mat.isMeshBasicMaterial?1:0);solid.u('tint',c.r,c.g,c.b);solid.u('emit',e?.r||0,e?.g||0,e?.b||0);o.geometry._gpu.draw()
 }
 function draw(cam,sim,world,ride,w,h,quality,particles,ribbon){
  const chunks=world.view(sim.s,cam,quality),around=world.places.filter(p=>abs(p.s-sim.s)<850);
  if(quality<1.24)shadows(chunks,around,cam.focus?{x:cam.focus.x,z:cam.focus.z,s:sim.s}:sim,world);
  const detailed=!cam.focus&&quality<1.1&&nearOK;
  if(detailed)castSled(ride,sim);
  G.viewport(0,0,w,h);G.clearColor(.82,.86,.9,1);G.depthMask(true);G.clear(G.COLOR_BUFFER_BIT|G.DEPTH_BUFFER_BIT);
  let vp=cameraMatrix(cam),t=tan(cam.fov/2);
  function use(p){p.use();p.u('vp',vp);p.u('eye',cam.x,cam.y,cam.z);p.u('haze',quality);p.u('sunlit',sunlit);p.u('solar',...winterLights[weatherIndex]);p.u('dusk',weatherIndex===0?sunlit:0);lightProjection(p);p.u('clockTime',sim.time);p.sam('sunTex',2);p.sam('closeSun',5);p.u('contactOrigin',sim.x,sim.z,detailed?1:0);p.u('sunCentre',shadowX,shadowZ,1/300,quality<1.24&&sunOK?1/shadowSize:0)}
  const reflect=mirrorOK&&quality<1.1&&(quality<.97||around.some(p=>p.bank==='C'&&abs(p.s-sim.s)<224)||abs(sim.offset)>2.5||sim.ice>.04);
  if(reflect){
   const tmp=vp;vp=mul(tmp,flip);
   G.bindFramebuffer(G.FRAMEBUFFER,pool);G.viewport(0,0,reflectionSize,reflectionSize);
   G.clearColor(0.,0.,0.,0.);G.depthMask(true);G.disable(G.BLEND);G.enable(G.DEPTH_TEST);
   G.clear(G.COLOR_BUFFER_BIT|G.DEPTH_BUFFER_BIT);
   use(solid);solid.u('eye',cam.x,-cam.y,cam.z);solid.u('tint',1,1,1);solid.u('emit',0,0,0);solid.u('surface',0,.86,1,0);solid.u('model',identity);
   const glass=[];
   for(let p of around)if(abs(p.s-sim.s)<280)object(p.obj,p.matrix,glass);
   if(!cam.focus)object(ride.root,move(sim.x,sim.bounce,sim.z,sim.yaw,sim.pitch,sim.roll),glass);
   if(quality<.97){
    solid.u('tint',1,1,1);solid.u('emit',0,0,0);solid.u('surface',0,.86,1,0);solid.u('model',identity);
    for(let c of chunks)c.props.draw();
    use(trees);trees.sam('atlas',1);
    for(let c of chunks)c.trees.draw();
   }
   vp=tmp;G.bindFramebuffer(G.FRAMEBUFFER,null);G.viewport(0,0,w,h);
  }
  G.disable(G.DEPTH_TEST);G.disable(G.BLEND);
  use(sky);sky.u('basis',move(0,0,0,cam.yaw,cam.pitch,cam.roll||0));sky.u('film',t*cam.aspect,t,cam.shiftX||0,cam.shiftY||0);skyTri.draw();
  G.enable(G.DEPTH_TEST);
  let shadow=around.find(p=>p.bank==='C'&&abs(p.s-sim.s)<155);
  use(surface);surface.u('sled',cam.focus?50000:sim.x,sim.z,cos(sim.yaw),sin(sim.yaw));surface.u('lamp',cam.focus?0:1);
  surface.sam('slabMap',7);surface.sam('belts',6);surface.sam('reflection',3);surface.u('screen',1/w,1/h,reflect?1:0);
  surface.u('bridge',shadow?.s||0,shadow?.s===0?13:9,0,shadow?1:0);
  surface.u('base',0);
  for(let c of chunks)c.terrain.draw();
  surface.u('base',1);world.shelf(cam,sim.s);
  use(solid);solid.u('tint',1,1,1);solid.u('emit',0,0,0);solid.u('surface',0,.87,1,0);solid.u('model',identity);
  for(let c of chunks)c.props.draw();
  const trans=[];
  for(let p of around)object(p.obj,p.matrix,trans);
  G.enable(G.BLEND);
  use(trees);trees.sam('atlas',1);
  for(let c of chunks)c.trees.draw();
  if(quality<1.29){
   G.depthMask(false);use(crowns);crowns.u('scale',h/(2*t));
   for(let c of chunks)c.splats.draw(G.POINTS);
   G.depthMask(true)
  }
  if(ribbon.length){G.depthMask(false);use(trace);traced.update(ribbon);traced.draw(G.TRIANGLE_STRIP);G.depthMask(true)}
  G.disable(G.BLEND);
  use(solid);
  if(!cam.focus){
   // Leave the entire rider present in the ice reflection and shadow pass.
   if(cam.cockpit)ride.torso.visible=false;
   object(ride.root,move(sim.x,sim.bounce,sim.z,sim.yaw,sim.pitch,sim.roll),trans);
   ride.torso.visible=true;
  }
  G.enable(G.BLEND);G.depthMask(false);
  for(let [o,m] of trans)drawObject(o,m);
  if(sim.s<178){
   const dam=around.find(p=>p.s===0);
   if(dam){use(vapour);vapour.u('underDam',dam.matrix);vapour.u('pixelF',h/(2*t));fogPuffs.draw(G.POINTS)}
  }
  use(optics);optics.u('pixelF',h/(2*t));optics.u('brake',sim.brake);
  optics.u('model',move(sim.x,sim.bounce+sim.heave,sim.z,sim.yaw,sim.pitch+sim.bodyPitch,sim.roll+sim.bodyRoll));
  if(!cam.focus&&!cam.cockpit)bulbs.draw(G.POINTS);
  use(flakes);flakes.u('breeze',.42*cos(cam.yaw)+.19*sin(cam.yaw),cam.focus?0:(sim.velocity||0)*.069);flakes.u('scale',h/(2*t));if(particles.length){flurry.update(particles);flurry.draw(G.POINTS)}
  G.depthMask(true)
 }
 return {mesh,texture,draw}
}

