// HDR scene target and the film pass. Scene alpha: 1 = moving scenery, 0 = the rider's own sled.
// Passes: MSAA resolve, contact occlusion with sun shafts (half size), a small glare
// pyramid, then one full-size pass for lens, motion blur, mist, grade and grain.
function makePost(R){
 const {G,program,mesh,common}=R;
 const float=G.getExtension('EXT_color_buffer_float')||G.getExtension('EXT_color_buffer_half_float');
 G.getExtension('OES_texture_float_linear');
 const SHUTTER=.008,LEVELS=5;
 let W=0,H=0,ok=!!float,samples=-1,limit=null;
 const ms=G.createFramebuffer(),flat=G.createFramebuffer(),colorRb=G.createRenderbuffer(),depthRb=G.createRenderbuffer();
 const occFb=G.createFramebuffer(),glareFb=[];for(let i=0;i<LEVELS;i++)glareFb.push(G.createFramebuffer());
 let color=null,depth=null,occ=null,glare=[];
 function target(unit,fb,format,w,h,filter,attachment){
  const t=G.createTexture();G.activeTexture(G.TEXTURE0+unit);G.bindTexture(G.TEXTURE_2D,t);G.texStorage2D(G.TEXTURE_2D,1,format,w,h);
  for(const k of [G.TEXTURE_MIN_FILTER,G.TEXTURE_MAG_FILTER])G.texParameteri(G.TEXTURE_2D,k,filter);
  for(const k of [G.TEXTURE_WRAP_S,G.TEXTURE_WRAP_T])G.texParameteri(G.TEXTURE_2D,k,G.CLAMP_TO_EDGE);
  G.bindFramebuffer(G.FRAMEBUFFER,fb);G.framebufferTexture2D(G.FRAMEBUFFER,attachment,G.TEXTURE_2D,t,0);
  return t
 }
 function wanted(){
  // The sharpest phones keep four samples. Reduced modes use two.
  const q=typeof quality==='number'?quality:1,small=typeof touch==='boolean'&&touch;
  if(!limit){const s=G.getInternalformatParameter(G.RENDERBUFFER,G.RGBA16F,G.SAMPLES);limit=s&&s.length?s[0]:min(4,G.getParameter(G.MAX_SAMPLES)||0)||0}
  return min(limit,small?(q<1?4:2):q>1.2?2:4)
 }
 function resize(w,h){
  if(!ok)return;
  const n=wanted();
  if(w===W&&h===H&&n===samples)return;
  const same=w===W&&h===H;W=w;H=h;samples=n;
  // Respecifying a renderbuffer releases its previous storage.
  G.bindFramebuffer(G.FRAMEBUFFER,ms);
  G.bindRenderbuffer(G.RENDERBUFFER,colorRb);G.renderbufferStorageMultisample(G.RENDERBUFFER,samples,G.RGBA16F,w,h);
  G.framebufferRenderbuffer(G.FRAMEBUFFER,G.COLOR_ATTACHMENT0,G.RENDERBUFFER,colorRb);
  G.bindRenderbuffer(G.RENDERBUFFER,depthRb);G.renderbufferStorageMultisample(G.RENDERBUFFER,samples,G.DEPTH_COMPONENT24,w,h);
  G.framebufferRenderbuffer(G.FRAMEBUFFER,G.DEPTH_ATTACHMENT,G.RENDERBUFFER,depthRb);
  ok=ok&&G.checkFramebufferStatus(G.FRAMEBUFFER)===G.FRAMEBUFFER_COMPLETE;
  if(!same){
   for(const t of [color,depth,occ,...glare])if(t)G.deleteTexture(t);
   color=target(13,flat,G.RGBA16F,w,h,G.LINEAR,G.COLOR_ATTACHMENT0);
   depth=target(14,flat,G.DEPTH_COMPONENT24,w,h,G.NEAREST,G.DEPTH_ATTACHMENT);
   ok=ok&&G.checkFramebufferStatus(G.FRAMEBUFFER)===G.FRAMEBUFFER_COMPLETE;
   occ=target(12,occFb,G.RGBA16F,max(1,w>>1),max(1,h>>1),G.NEAREST,G.COLOR_ATTACHMENT0);
   glare=glareFb.map((fb,i)=>target(15,fb,G.RGBA16F,max(1,w>>i+2),max(1,h>>i+2),G.LINEAR,G.COLOR_ATTACHMENT0));
  }
  G.bindFramebuffer(G.FRAMEBUFFER,null);G.activeTexture(G.TEXTURE0);
 }
 const full=`layout(location=0) in vec2 xy;out vec2 uv;void main(){uv=xy*.5+.5;gl_Position=vec4(xy,0.,1.);}`;
 // Camera-relative position from the resolved depth.
 const LENS=`
  uniform highp sampler2D sceneDepth;uniform mat4 basis;uniform vec4 film_;uniform vec2 clip_;uniform vec2 size_;
  float metres(float z){return 2.*clip_.y*clip_.x/(clip_.y+clip_.x-(z*2.-1.)*(clip_.y-clip_.x));}
  vec3 ray(vec2 uv){return mat3(basis)*vec3((uv*2.-1.-film_.zw)*film_.xy,-1.);}
  float reach(vec2 uv){return metres(textureLod(sceneDepth,uv,0.).r);}
  float dither(vec2 p){p+=fract(clockTime*7.13)*vec2(47.,17.);return fract(52.9829189*fract(dot(floor(p),vec2(.06711056,.00583715))));}
 `;
 const contact=program(full,common+LENS+`
  out vec4 pix;uniform vec4 sunSpot;
  vec2 snap(vec2 p){return (floor(p*size_)+.5)/size_;}
  void main(){
   vec2 uv=(floor(gl_FragCoord.xy)*2.+.5)/size_; // texel centres keep depth and ray in step
   float d=reach(uv);vec3 p=ray(uv)*d;float ao=1.,j=dither(gl_FragCoord.xy);
   float px=2.2/(d*film_.y*2.)*size_.y;
   if(px>1.6&&d>.9&&d<420.){
    vec2 e=2./size_;
    vec3 r=ray(uv+vec2(e.x,0.))*reach(uv+vec2(e.x,0.))-p,l=p-ray(uv-vec2(e.x,0.))*reach(uv-vec2(e.x,0.));
    vec3 u=ray(uv+vec2(0.,e.y))*reach(uv+vec2(0.,e.y))-p,b=p-ray(uv-vec2(0.,e.y))*reach(uv-vec2(0.,e.y));
    vec3 n=normalize(cross(dot(r,r)<dot(l,l)?r:l,dot(u,u)<dot(b,b)?u:b));
    float R=min(px,70.),reachM=2.2*R/px,s=0.;
    for(int i=0;i<9;i++){
     float a=(float(i)+j)*2.39996+j*6.283;vec2 q=snap(uv+vec2(cos(a),sin(a))*R*sqrt((float(i)+.6)/9.)/size_);
     vec3 v=ray(q)*reach(q)-p;float vv=dot(v,v);
     s+=max(0.,dot(v,n)-.015-.0016*d)*pow(max(0.,1.-vv/(reachM*reachM)),2.)/(vv+.03)*sqrt(vv+.03);
    }
    ao=mix(1.,clamp(1.-s*.62,.22,1.),smoothstep(1.6,4.,px));
   }
   // Light scattered from open sky between this pixel and the sun.
   float shaft=0.;
   if(sunSpot.z>0.){
    vec2 stride=(sunSpot.xy-uv)*.85/10.;
    for(int i=0;i<10;i++){vec2 q=uv+stride*(float(i)+j);shaft+=step(900.,reach(clamp(q,0.,1.)))*(1.-float(i)*.06);}
    shaft*=.137*sunSpot.z;
   }
   pix=vec4(ao,min(d,1500.),shaft,1.);
  }`);
 const shrink=program(full,`
  in vec2 uv;out vec4 pix;uniform sampler2D scene;uniform vec2 texel;uniform float first;
  vec4 take(vec2 o){vec3 c=min(textureLod(scene,uv+o*texel,0.).rgb,vec3(22.));return vec4(c,1.)/mix(1.,1.+.35*max(c.r,max(c.g,c.b)),first);}
  void main(){vec4 s=take(vec2(-1.,-1.))+take(vec2(1.,-1.))+take(vec2(-1.,1.))+take(vec2(1.,1.));pix=vec4(s.rgb/s.w,1.);}`);
 const grow=program(full,`
  in vec2 uv;out vec4 pix;uniform sampler2D scene;uniform vec2 texel;
  void main(){
   vec3 c=vec3(0.);
   for(int i=0;i<4;i++){float s=i<2?-1.:1.,t=(i&1)==0?-1.:1.;c+=textureLod(scene,uv+vec2(s,t)*texel*.5,0.).rgb*2.+textureLod(scene,uv+(i<2?vec2(t,0.):vec2(0.,t))*texel,0.).rgb;}
   pix=vec4(c/12.,1.);
  }`);
 const final=program(full,common+LENS+`
  in vec2 uv;out vec4 pix;
  uniform sampler2D scene;uniform sampler2D occlusion;uniform sampler2D glare;
  uniform mat4 was;uniform vec4 blur_;uniform vec4 look_;
  // look_: rider lens, flurries, occlusion, sharpen. blur_: shutter ratio, limit, taps, spare.
  float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.547);}
  vec3 squash(vec3 c){return c/(1.+c);}
  void main(){
   float aspect=size_.x/size_.y;
   vec2 q=(uv-.5)*vec2(aspect,1.);float r2=dot(q,q)/(.25*(aspect*aspect+1.));
   // Slight barrel distortion of an action camera, zoomed to keep the corners filled.
   vec2 at=.5+(uv-.5)*mix(1.,(1.+.045*r2)/1.045,look_.x);
   // A few melted flakes on the lens.
   float drop=0.,rim=0.;vec2 bend=vec2(0.);
   if(look_.x*look_.y>.5){
    vec2 g=uv*vec2(aspect,1.)*3.6,cell=floor(g);
    float beat=clockTime*.085+hash(cell+3.1),turn=floor(beat),life=fract(beat);
    vec2 h=vec2(hash(cell+turn*7.3),hash(cell*1.7+turn*3.9+11.));
    vec2 o=fract(g)-.22-.56*h;o.y*=.82+.16*sin(o.x*31.+h.x*9.);
    float rad=(.022+.062*h.y*h.y)*(1.-.45*life);
    float m=length(o)/rad;
    float on=step(.70,hash(cell*3.3+turn*1.9))*smoothstep(0.,.012,life)*(1.-smoothstep(.55,1.,life))*smoothstep(.10,.34,r2);
    drop=on*(1.-smoothstep(.72,1.,m));rim=smoothstep(.35,1.,m)*sign(o.y+.0001)*min(1.,abs(o.y)/rad);bend=-o/3.6*vec2(1./aspect,1.)*1.7*drop;
   }
   at=clamp(at,.5/size_,1.-.5/size_);
   vec4 c=textureLod(scene,at,0.);
   float d=reach(at);vec3 dir=ray(at),p=dir*d;float dist=length(p);dir=p/dist;
   // Where this point of the scene was one shutter time earlier.
   vec4 old=was*vec4(p,1.);
   vec2 vel=blur_.x>0.&&old.w>.02?(at-(old.xy/old.w*.5+.5))*blur_.x:vec2(0.);
   float span=length(vel*vec2(aspect,1.));vel*=min(1.,blur_.y/max(span,1e-6));span=min(span,blur_.y)*size_.y;
   vel*=smoothstep(.6,1.6,span);
   float own=smoothstep(.02,.98,c.a);
   // Antialiased rim of the sled: its own resolve is already right, leave it alone.
   if(c.a<.97){
    vec2 e=1.5/size_;
    float edge=min(min(textureLod(scene,at+vec2(e.x,0.),0.).a,textureLod(scene,at-vec2(e.x,0.),0.).a),min(textureLod(scene,at+vec2(0.,e.y),0.).a,textureLod(scene,at-vec2(0.,e.y),0.).a));
    own*=smoothstep(.05,.4,edge);
   }
   float j=dither(gl_FragCoord.xy);
   vec3 col=c.rgb;
   float still=1.-smoothstep(.7,2.5,span)*own;
   if(still>0.&&look_.w>0.){
    vec2 e=1./size_;vec3 k=squash(c.rgb);
    vec3 n=squash(textureLod(scene,at+vec2(e.x,0.),0.).rgb),s=squash(textureLod(scene,at-vec2(e.x,0.),0.).rgb);
    vec3 t=squash(textureLod(scene,at+vec2(0.,e.y),0.).rgb),b=squash(textureLod(scene,at-vec2(0.,e.y),0.).rgb);
    vec3 lo=min(k,min(min(n,s),min(t,b))),hi=max(k,max(max(n,s),max(t,b)));
    k=clamp(k+(k*4.-n-s-t-b)*look_.w*still*smoothstep(.4,.5,abs(c.a-.5)),lo*.92,min(hi*1.05,vec3(.995)));
    col=k/(1.-k);
   }
   if(span>.7&&own>0.){
    float taps=clamp(ceil(span*.42),3.,blur_.z);vec4 sum=vec4(c.rgb,1.)*.02;
    for(float i=0.;i<taps;i++){
     vec2 u=at+vel*((i+j)/taps-.5);vec4 s=textureLod(scene,u,0.);
     float w=smoothstep(.55,1.,s.a);sum+=vec4(min(s.rgb,vec3(40.)),1.)*w;
    }
    col=mix(col,sum.rgb/sum.w,own*smoothstep(.7,2.,span));
   }
   if(look_.x>.5){
    vec2 o=(at-.5)*r2*r2*.0022;float k=1.-.6*smoothstep(1.,8.,span);
    col.r=max(0.,col.r+(textureLod(scene,at+o,0.).r-c.r)*k);col.b=max(0.,col.b+(textureLod(scene,at-o,0.).b-c.b)*k);
   }
   float shaft=0.;
   if(look_.z>0.){
    vec3 s=vec3(0.);float ws=0.;ivec2 lim=textureSize(occlusion,0)-1;
    vec2 g=at*vec2(lim+1)-.5;
    for(int i=0;i<9;i++){
     vec2 o=vec2(i%3-1,i/3-1);
     vec3 t=texelFetch(occlusion,clamp(ivec2(floor(g+.5+o)+vel*(float(i)/8.-.5)*vec2(lim)),ivec2(0),lim),0).rgb;
     float w=1./(.02+abs(t.g-d)/d);s+=vec3(t.r,1.,t.b)*w;ws+=w;
    }
    s/=ws;col*=mix(1.,s.r,look_.z*mix(.35,1.,own));shaft=s.b;
   }
   // Ice fog lying a few metres deep on the river.
   float rise=dir.y*dist/2.6,low=exp(-eye.y/2.6)*(abs(rise)>1e-3?(1.-exp(-clamp(rise,-20.,40.)))/rise:1.);
   float facing=max(0.,dot(dir,solar)),glow=.25*(1.-.64)/pow(1.64-1.6*facing,1.5);
   float murk=(1.-exp(-low*max(0.,dist-6.)*mix(.00075,.00048,sunlit)))*own;
   vec3 air_=fogColor*.94+sunColor*glow*.12;
   col=mix(col,air_,min(murk,.5));
   col+=sunColor*shaft*own*(.012+.05*pow(facing,6.))*(1.-exp(-dist*.004));
   vec3 halo=textureLod(glare,at,0.).rgb;
   if(drop>0.){vec3 wet=textureLod(glare,clamp(at+bend,0.,1.),0.).rgb;col=mix(col,wet*(1.04-.34*rim),drop*.8);}
   col=mix(col,halo,mix(.05,.075,dusk)+.02*look_.y);
   col*=1.-.30*smoothstep(.15,1.25,r2);
   // Expose for the snow, then part the light: warm where the sun lands, blue where only the sky does.
   float key=dot(col,vec3(.2126,.7152,.0722))*exposure;
   float lit=smoothstep(.28,1.35,key);
   vec3 shade=mix(vec3(.95,1.005,1.05),mix(vec3(.92,.99,1.08),vec3(.83,.965,1.16),dusk),sunlit);
   vec3 warm=mix(vec3(.985,1.,1.01),mix(vec3(1.03,1.,.945),vec3(1.085,.985,.855),dusk),sunlit);
   vec3 k=tone(col*mix(shade,warm,lit)*mix(.70,mix(.62,.60,dusk),sunlit));
   // Print: muted colour, blue shade, warm light and a gentle shoulder.
   float y=dot(k,vec3(.2126,.7152,.0722));
   k=mix(vec3(y),k,.87-.24*smoothstep(.04,.30,k.b-k.r));
   k=mix(k,k*k*(3.-2.*k),.22);
   k+=vec3(-.010,.0005,.016)*(1.-smoothstep(.0,.62,y))*smoothstep(.0,.12,y)+vec3(.012,.004,-.013)*smoothstep(.45,.95,y);
   ivec2 f=ivec2(gl_FragCoord.xy)+ivec2(fract(clockTime*vec2(9.37,5.71))*511.);
   vec4 z=texelFetch(nt,f&511,0);
   float grain=(z.r+z.g+z.b+z.a)*.5-1.;
   k+=grain*(.008+.030*y*(1.-y)*2.);
   pix=vec4(k,1.);
  }`);
 const tri=mesh([-1,-1,3,-1,-1,3],[2]);
 // Relative motion of the last two distinct moments. Kept while time stands still,
 // so a paused picture and a 144 Hz screen between physics steps stay unchanged.
 let motion=null;
 function track(f){
  const {cam,last,vp,sim}=f;
  if(!last||cam.focus){motion=null;return}
  const dt=sim.time-last.time;
  if(dt<=0)return;
  if(dt>.2){motion=null;return}
  const m=new Mat(last.vp),x=cam.x-last.x,y=cam.y-last.y,z=cam.z-last.z;
  for(let i=0;i<4;i++)m[12+i]=m[i]*x+m[4+i]*y+m[8+i]*z;
  motion={was:m,ratio:SHUTTER/dt}
 }
 function bind(unit,t){G.activeTexture(G.TEXTURE0+unit);G.bindTexture(G.TEXTURE_2D,t);G.activeTexture(G.TEXTURE0)}
 function lens(p,f){
  const {cam,t,w,h}=f;
  p.sam('sceneDepth',14);p.u('basis',move(0,0,0,cam.yaw,cam.pitch,cam.roll||0));p.u('film_',t*cam.aspect,t,cam.shiftX||0,cam.shiftY||0);
  p.u('clip_',cam.cockpit?.076:.18,1350);p.u('size_',w,h)
 }
 function sunSpot(f){
  const d=winterLights[weatherIndex],m=f.vp,w=m[3]*d[0]+m[7]*d[1]+m[11]*d[2];
  if(!sunlit||w<.05)return [0,0,0,0];
  const x=(m[0]*d[0]+m[4]*d[1]+m[8]*d[2])/w*.5+.5,y=(m[1]*d[0]+m[5]*d[1]+m[9]*d[2])/w*.5+.5;
  return [x,y,smooth(1.9,.7,hypot(x-.5,y-.5)),0]
 }
 return {
  get ok(){return ok},
  // Bind the framebuffer the scene is drawn into.
  begin(w,h){resize(w,h);G.bindFramebuffer(G.FRAMEBUFFER,ok?ms:null)},
  end(f){
   track(f);
   if(!ok)return;
   const {w,h,use,cam,quality}=f,rich=quality<1.1;
   G.bindFramebuffer(G.READ_FRAMEBUFFER,ms);G.bindFramebuffer(G.DRAW_FRAMEBUFFER,flat);
   G.blitFramebuffer(0,0,w,h,0,0,w,h,G.COLOR_BUFFER_BIT|G.DEPTH_BUFFER_BIT,G.NEAREST);
   G.invalidateFramebuffer(G.READ_FRAMEBUFFER,[G.COLOR_ATTACHMENT0,G.DEPTH_ATTACHMENT]);
   G.disable(G.DEPTH_TEST);G.disable(G.BLEND);
   bind(13,color);bind(14,depth);
   if(rich){
    G.bindFramebuffer(G.FRAMEBUFFER,occFb);G.viewport(0,0,max(1,w>>1),max(1,h>>1));
    use(contact);lens(contact,f);contact.u('sunSpot',...sunSpot(f));tri.draw()
   }
   const n=rich?LEVELS:LEVELS-1,wide=i=>max(1,w>>i+2),tall=i=>max(1,h>>i+2);
   shrink.use();
   for(let i=0;i<n;i++){
    G.bindFramebuffer(G.FRAMEBUFFER,glareFb[i]);G.viewport(0,0,wide(i),tall(i));
    if(i)bind(15,glare[i-1]);
    shrink.sam('scene',i?15:13);shrink.u('first',i?0:1);
    shrink.u('texel',i?.5/wide(i-1):1/w,i?.5/tall(i-1):1/h);tri.draw()
   }
   grow.use();grow.sam('scene',15);G.enable(G.BLEND);G.blendFunc(G.CONSTANT_ALPHA,G.ONE_MINUS_CONSTANT_ALPHA);G.blendColor(0,0,0,.62);
   for(let i=n-2;i>=0;i--){
    G.bindFramebuffer(G.FRAMEBUFFER,glareFb[i]);G.viewport(0,0,wide(i),tall(i));
    bind(15,glare[i+1]);grow.u('texel',1/wide(i+1),1/tall(i+1));tri.draw()
   }
   G.disable(G.BLEND);G.blendFuncSeparate(G.SRC_ALPHA,G.ONE_MINUS_SRC_ALPHA,G.ZERO,G.ONE);
   G.bindFramebuffer(G.FRAMEBUFFER,null);G.viewport(0,0,w,h);
   use(final);lens(final,f);bind(12,occ);bind(15,glare[0]);
   final.sam('scene',13);final.sam('occlusion',12);final.sam('glare',15);
   final.u('was',motion?motion.was:f.vp);
   final.u('blur_',motion?motion.ratio:0,.062,rich?14:7,0);
   final.u('look_',cam.cockpit&&!cam.focus?1:0,sunlit?0:1,rich?.85:0,rich?.09:.13);
   tri.draw();G.enable(G.DEPTH_TEST)
  }}
}
