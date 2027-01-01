// Clear river ice for the ground shader in snow.js.
// iceLook() returns linear radiance in rgb and visible bare-ice coverage in a.
// Coverage follows onIce() in dynamics.js, which sets the grip. ICE_FIELD holds the
// two field values where grip starts to fade in and where it is fully ice.
// The packed trail keeps V9's rarer ice, so timed rides grip as before: ICE_TRAIL is added to the
// threshold on the trail and fades out between 2.6 and 6.5 m from its centre.
const ICE_FIELD=[.60,.72],ICE_TRAIL=.118;
const ICE_GLSL=`
 uniform sampler2D reflection;uniform vec3 screen;
 uniform sampler2D iceMap; // crack planes, hairlines, bubbles, scratches
 // Light scattered by a sheet that continues down along the refracted ray. The
 // filter footprint is stretched along the ray, so one fetch covers the whole wall.
 float iceWall(vec2 uv,vec2 ray,float foot){
  float l=max(length(ray),1e-5);vec2 d=ray/l;
  return textureGrad(iceMap,uv+ray*.5,vec2(-d.y,d.x)*foot,d*max(l,foot)).r;
 }
 vec4 iceLook(vec3 world,vec3 v,vec3 uvs,float shadow,float dist,vec3 localLight){
  float x=uvs.x,s=uvs.y,bank=uvs.z;
  if(bank<=0.)return vec4(0.);
  // The same scoured bands as the traction calculation.
  float u=s+3.2*sin(.19*x-.048*s)+.69*sin(.55*x+.327*s),l=x+.65*sin(.234*s+.17*x)+.26*sin(1.64*s-.43*x);
  vec2 q=vec2(l*.117+u*.034,u*.063-l*.036);
  float ny=max(v.y,.012),near=dist*.0011,foot=near/ny;
  // Every term fades to its mean once a pixel covers more than about half its period.
  float field=.57*cloudValue(q)+.30*mix(cloudValue(q*2.34+vec2(15.,36.)),.5,smoothstep(4.,11.,foot))+.13*mix(cloudValue(q*5.71+4.72),.5,smoothstep(1.2,4.5,foot));
  float edge=field-${((ICE_FIELD[0]+ICE_FIELD[1])/2).toFixed(4)}-${ICE_TRAIL.toFixed(4)}*(1.-smoothstep(2.6,6.5,abs(x)));
  if(edge<-.075)return vec4(0.);
  // Keep the matching physics field intact. Only the edges of scoured patches
  // break up under the wind. The middle of the grip transition stays at 50%.
  float margin=edge;
  vec2 p=world.xz,w=mat2(.83,-.558,.558,.83)*p; // w.x runs with the wind
  // Drifted tongues along the wind, then hand-sized breakup close to the rider.
  float t1=(cloudValue(w*vec2(.17,.52)+11.)-.5)*(1.-smoothstep(1.8,6.,foot)),t2=(cloudValue(w*vec2(.62,1.9)+vec2(.8*t1,31.))-.5)*(1.-smoothstep(.4,2.,foot));
  float t3=cloudValue(w*vec2(2.6,6.7)+t2)-.5,t4=cloudValue(w*vec2(13.,23.)+5.)-.5;
  float b3=1.-smoothstep(.12,.7,foot),b4=1.-smoothstep(.03,.18,foot);
  float breakup=.030*t1+.030*t2+.015*t3*b3+.006*t4*b4;
  edge+=clamp(breakup,-.7*abs(margin),.7*abs(margin));
  edge-=.05*(1.-smoothstep(0.,2.4,bank));
  float soft=.012+.012*min(foot,2.);
  float bare=smoothstep(-soft,soft,edge);
  if(bare<=0.)return vec4(0.);

  // Refracted view ray: horizontal travel for each metre of depth.
  vec2 h=v.xz/1.31;float cosT=sqrt(1.-dot(h,h));vec2 ray=-h/cosT;
  vec2 bend=vec2(sin(p.y*.21+1.3*sin(p.x*.083)),sin(p.x*.17+1.1*sin(p.y*.071)))*.55;
  const mat2 turnA=mat2(.94,.342,-.342,.94),turnB=mat2(-.53,.848,-.848,-.53);
  vec2 ua=turnA*(p+bend)/10.3,ub=turnB*(p-bend)/8.3+.37;
  vec2 ra=turnA*ray/10.3,rb=turnB*ray/8.3;
  float region=cloudValue(p*.075+3.),ga=.35+.9*smoothstep(.25,.62,region),gb=.3+.9*(1.-smoothstep(.38,.72,region));
  float path=1./cosT+1.35;                       // light goes in and out
  const vec3 murk=vec3(2.7,1.2,.98);
  float core=texture(iceMap,ua).r,crisp=1.-smoothstep(.006,.03,near/ny);
  // Broken white faces along each line once the camera is close enough to resolve them.
  core=mix(core,smoothstep(.20,.80,core*(.72+.62*texture(nt,p*37./512.).r)),.75*crisp);
  float top=core*ga;
  float wall=iceWall(ua,ra*.09,near/10.3)*ga;
  vec3 seen=vec3(1.0)*top+wall*.75*exp(-murk*.045*path);
  seen+=iceWall(ua+ra*.09,ra*.20,near/10.3)*ga*.62*exp(-murk*.19*path);
  seen+=iceWall(ub+rb*.13,rb*.14,near/8.3)*gb*.75*exp(-murk*.20*path);
  // Hairlines just below the surface and bubbles frozen in at two depths.
  float hair=texture(iceMap,turnB*(p+.3*bend)/4.3).g*(.45+.8*t1+.4);
  seen+=hair*.55*exp(-murk*.02*path);
  if(haze<1.1){
   vec2 ue=turnA*p/3.1;
   seen+=texture(iceMap,ue+turnA*ray*.10/3.1).b*.42*smoothstep(.35,.7,region+.3*t1)*exp(-murk*.10*path);
   seen+=texture(iceMap,ue.yx*.71+.4+(turnA*ray*.30/3.1).yx*.71,.6).b*.5*(1.-smoothstep(.3,.62,region))*exp(-murk*.30*path);
  }
  // Milky zones where slush froze into the sheet.
  float milk=smoothstep(.42,.86,.6*cloudValue(p*.31+bend)+.4*region+.2*t2);
  float sun=1.-shadow;
  vec3 light=ambient(vec3(0.,1.,0.))+sunColor*sun*max(solar.y,.22)+localLight;
  vec3 c=light*(vec3(.0035,.0105,.0145)+milk*vec3(.010,.021,.025));
  c+=light*.72*(1.-exp(-seen*1.25));

  // Surface: long swells from freezing, fine ripple from the wind.
  vec2 m1=texture(nt,p*1.7/512.).rg-.5,m2=texture(nt,w*vec2(9.,17.)/512.).gb-.5,m3=texture(nt,p*61./512.).rb-.5;
  vec2 tilt=m1*.020+m2*.024+m3*mix(.030,.052,b3);
  vec3 n=normalize(vec3(tilt.x,1.,tilt.y));
  float fr=1.-min(1.,ny+.055),F=.02+.98*fr*fr*fr*fr*fr;
  vec3 r=reflect(-v,n);r.y=abs(r.y)+.02;
  vec3 mirror=skyMirror(normalize(r),.10);
  if(screen.z>.5){
   // Rough ice stretches a reflection vertically. The stretch closes up at grazing angles.
   vec2 at=gl_FragCoord.xy*screen.xy+vec2(tilt.x*.22,tilt.y*.55);
   float st=.004+.028*ny;
   vec4 g=textureLod(reflection,at,0.)*.4+textureLod(reflection,at-vec2(0.,st),0.)*.36+textureLod(reflection,at-vec2(0.,st*2.3),0.)*.24;
   mirror=mirror*(1.-g.a)+g.rgb;
  }
  c=c*(1.-F)+mirror*F;
  c+=sunColor*sun*solar.y*(sunSpec(n,v,.092,vec3(.02))+.10*sunSpec(n,v,.27,vec3(.02)));

  // Scratches: skate and ski marks follow the trail, a few cross the open ice.
  float lane=1.-smoothstep(2.4,5.2,abs(x+t1));
  float cut=max(texture(iceMap,vec2(s,x)/6.3).a-.05,0.)*lane*.6+max(texture(iceMap,(w+bend)/9.1).a-.05,0.)*.38*ga;
  // Frost and blown snow: ragged film near the drifts, streaks along the wind.
  float veil=mix(cloudValue(w*vec2(.33,1.25)+vec2(1.6*t1,3.)),.5,smoothstep(.7,3.,foot)),streak=texture(nt,(w*vec2(1.1,5.2)+vec2(2.4*t2,1.7*t1))/512.).r;
  float grain=texture(nt,p*47./512.).r*.6+texture(nt,p*151./512.).b*.4;
  float rim=1.-smoothstep(0.,.045,edge);
  float dust=smoothstep(.56,.98,.62*veil+.34*streak+.22*(grain-.5)+.12*rim)*.55;
  dust+=rim*rim*.62*smoothstep(.25,.75,grain+.5*t3+.35*rim);
  // The first exposed ice has a brushed strip of wind-packed frost. Split
  // its windward edge into fine streamers, using the filtered streaks above.
  // The middle of the patch keeps the clear reflection and submerged cracks.
  float feather=streak+.23*(grain-.5)+.17*t2+.09*t3*b3;
  float border=1.-smoothstep(-.012,.082,edge+.017*t2);
  float fringe=smoothstep(.53,.82,feather)*b3;
  dust+=border*(.09+.48*fringe)*(.42+.58*veil);
  // Carbides chip the ruts to a paler frost where a packed pass crosses ice.
  dust+=cut*lane*.50*(1.-dust);
  dust+=.045*smoothstep(.45,.8,grain)+cut*.55;
  dust=clamp(dust,0.,.93);
  c=mix(c,light*vec3(.80,.83,.86),dust);
  c*=mix(.69,1.,smoothstep(-.008,.018+.01*b3,edge));  // foot of the drift
  return vec4(c,bare);
 }
`;
// Bind everything iceLook() reads. Call it after use(program).
function iceUniforms(p,f){
 p.sam('reflection',3);p.u('screen',1/f.w,1/f.h,f.reflect?1:0);p.map('iceMap',11,'iceCracks');
}
// materials.js may come later in the bundle. Textures are decoded after the script has run.
queueMicrotask(()=>MATERIAL_SETS.push({name:'iceCracks',flat:true,files:['ice/cracks']}));
