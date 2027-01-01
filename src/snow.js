// River snow, the packed trail and the banks, in linear light. Relief comes from scanned
// snow and from baked wind drifts, as slopes that are added up before one lighting step.
// uvs = across-river offset, station s, distance inside the bank (negative on land).
const SNOW_LAYERS=['snow/fresh','snow/churn','snow/drift','snow/trail'];
MATERIAL_SETS.push({name:'snowRelief',files:SNOW_LAYERS},{name:'bankColor',srgb:true,files:['snow/soil','snow/straw']});
const SNOW_GLSL=`
 uniform highp sampler2D belts;uniform highp sampler2DArray relief;uniform highp sampler2DArray bankMap;
 uniform vec4 sled,bridge;uniform float lamp,base,bulbY;
 float g(float x){return exp(-x*x);}
 // Slopes (rg), openness (b) and height (a) of one layer. m turns world metres into tile units.
 vec4 relieved(float layer,mat2 m,vec2 p,float range){
  vec4 t=texture(relief,vec3(m*p,layer));
  vec2 q=(t.rg-.5)*2.*range;
  mat2 turn=transpose(m)/sqrt(abs(determinant(m)));
  return vec4(turn*q,t.b,t.a);
 }
 // Sparse facets on a world grid whose cells grow with the pixel footprint.
 float facets(vec2 p,float level,vec3 h){
  vec2 q=p/(.012*exp2(level));vec2 i=floor(q);
  vec4 r=texelFetch(nt,ivec2(i+level*37.)&511,0);
  float body=1.-smoothstep(.12,.42,length(q-i-.25-.5*r.xy));
  float a=6.2832*r.w,c=sqrt(1.-r.z*r.z);
  return body*smoothstep(.9970,.9995,dot(vec3(c*cos(a),r.z,c*sin(a)),h));
 }
 float glitter(vec2 p,float px,vec3 h){
  float l=max(0.,log2(px*2.4/.012)),k=floor(l);
  return mix(facets(p,k,h),facets(p,k+1.,h),l-k);
 }
`;
function makeGround(R){
 const {program,common}=R;
 const surface=program(common+`
 layout(location=0) in vec3 pos;
 layout(location=1) in vec3 extra;
 layout(location=2) in vec3 slope;
 uniform float base;out vec3 world,uvs,lean;
 void main(){world=pos;uvs=extra;lean=slope;gl_Position=vp*vec4(world,1.0);if(base>.5)gl_Position.z=.999999*gl_Position.w;}
 `,common+SNOW_GLSL+ICE_GLSL+`
 in vec3 world,uvs,lean;out vec4 pix;
 const mat2 DRIFT=mat2(.0319,-.0215,.0215,.0319);   // 26 m tile, wind from the northwest
 const mat2 DUNE=mat2(.0063,-.0062,.0062,.0063);    // the same forms at 113 m
 const mat2 GRAIN=mat2(.443,.232,-.232,.443);       // 2 m scan
 const mat2 FINE=mat2(1.21,-1.34,1.34,1.21);        // the same scan at 0.55 m
 const mat2 CHURN=mat2(.369,-.241,.241,.369);
 void main(){
  vec2 v=world.xz;
  float crossT=uvs.x,s=uvs.y,bank=uvs.z,d=length(world-eye);
  bool land=bank<0.;
  vec2 dx=dFdx(v),dy=dFdy(v);
  float px=sqrt(max(dot(dx,dx),dot(dy,dy)));
  // Take gradients before diverging into the trail and lane branches.
  // The gradient of offset in world space follows each river bend, even
  // while looking back or viewing a landmark far from the sled.
  vec2 ux=dFdx(uvs.xy),uy=dFdy(uvs.xy);
  float det=dx.x*dy.y-dx.y*dy.x;
  vec2 across=vec2(ux.x*dy.y-uy.x*dx.y,uy.x*dx.x-ux.x*dy.x);
  across=dot(across,across)>1.e-24?normalize(across)*sign(det):vec2(1.,0.);
  vec2 along=vec2(across.y,-across.x);
  vec3 V=(eye-world)/d,N=vec3(0.,1.,0.);
  if(dot(lean,lean)>.25)N=normalize(lean);
  else if(land){N=normalize(cross(dFdx(world),dFdy(world)));if(N.y<0.)N=-N;}

  // Wind. Exposure varies slowly over the river, so smooth fields alternate with sastrugi.
  float field=cloudValue(v*.0125+3.7),patchy=cloudValue(v*.061+11.3);
  float exposed=smoothstep(.22,.78,.66*field+.34*patchy);
  float ab=abs(crossT),ragged=(patchy-.5)*1.1+(cloudValue(v*.83)-.5)*.55;
  float packed=(1.-smoothstep(2.35,3.15,ab+ragged*.7))*(1.-base);
  float loose=1.-packed;
  vec2 bent=v+1.3*sin(v.yx*vec2(.071,.053)+vec2(.4,2.));
  vec4 drift=relieved(2.,DRIFT,bent,.6),dune=relieved(2.,DUNE,v,.6);
  float gust=(.62+.68*exposed)*(1.-.86*packed)*(land?.55:1.);
  vec2 slope=drift.xy*gust+dune.xy*(.34+.5*field)*loose;
  float open=mix(1.,drift.b,.7*gust);

  // Grain: one snow scan at two scales, a lumpy crust where wind or machines broke it.
  vec4 grain=relieved(0.,GRAIN,v,.6),fine=relieved(0.,FINE,v,.6),churn=relieved(1.,CHURN,v,1.6);
  float berm=g((ab-3.05+ragged)*1.55)*(1.-base);
  float shoreline=g((bank-.5-ragged)*.62);
  float crust=smoothstep(.38,.92,patchy*.55+cloudValue(v*.21+5.)*.45);
  float broken=clamp(.05+.16*crust*loose+.62*berm+.09*packed+.34*shoreline,0.,.8);
  slope+=grain.xy*(.52+.25*loose)+fine.xy*.40+churn.xy*broken;
  open*=mix(1.,churn.b,min(1.,broken*1.3))*mix(1.,grain.b,.55);

  // Packed trail. The three passes share their centrelines with the ruts in dynamics.js.
  // Two older tracks wander off beside it and are partly drifted over.
  float pressed=0.,compressed=0.,rutShade=0.;
  if(ab<16.&&d<260.&&base<.5&&!land){
   float best=9.,id=0.,wander=.08*(cloudValue(vec2(s*.31,7.))-.5)+.018*(cloudValue(vec2(s*1.3,19.))-.5);
   for(int j=0;j<5;j++){
    float k=float(j),c=j<3?(k-1.)*1.67+.23*sin(.053*s+k*33.)+.16*cos(.093*s+k*5.)
      :(j==3?7.6+2.7*sin(.0137*s)+1.1*sin(.041*s+2.):-9.3+3.1*sin(.0113*s+1.)+.9*cos(.037*s));
    float x=crossT-c+wander;
    if(abs(x)<abs(best)){best=x;id=k;}
   }
   if(abs(best)<.98){
    vec2 m=vec2(.5,.25);
    vec2 tile=vec2(best,s)*m+vec2(.5,id*.37);
    vec4 t=textureGrad(relief,vec3(tile,3.),ux*m,uy*m);
    float wear=smoothstep(.16,.62,cloudValue(vec2(s*.071+id*9.,id*33.+4.))*.7+cloudValue(vec2(s*.31+id*5.,crossT*.9))*.3)*.68+.24;
    if(id>2.5)wear*=.72*smoothstep(.35,.6,cloudValue(vec2(s*.023,id*17.)));
    vec2 q=(t.rg-.5)*2.4*wear;
    // The trail scan encodes height in A, with unbroken snow near 164/255.
    // Compacted snow loses the roughness of loose grains inside the ruts.
    compressed=wear*smoothstep(.025,.29,.645-t.a);
    slope=slope*(1.-.58*compressed)+across*q.x+along*q.y;
    // Check the up-sun lip of the groove. One extra tap close to the
    // rider in clear weather, none in flurries or reduced detail.
    if(sunlit>.01&&d<32.&&haze<1.1){
     vec2 ray=normalize(solar.xz);
     vec2 stepUV=.064*m*vec2(dot(ray,across),dot(ray,along));
     float lip=textureGrad(relief,vec3(tile+stepUV,3.),ux*m,uy*m).a;
     float reach=.064*solar.y/length(solar.xz);
     rutShade=.64*wear*smoothstep(.0,.021,(lip-t.a)*.085-reach)*(1.-smoothstep(14.,32.,d));
    }
    open*=mix(1.,t.b,wear)*(1.-.065*compressed);
    pressed=wear*(1.-smoothstep(.6,.9,abs(best)));
   }
   // The outer passes push up a low, crumbling bank.
   float rim=(ab-3.05+ragged)*1.55;
   slope+=across*sign(crossT)*(-2.*rim*berm*1.55*.045);
  }
  vec3 snowTint=mix(vec3(.885,.888,.892),vec3(.845,.848,.852),max(packed*.6,pressed*.5));
  snowTint*=.965+.05*exposed;
  vec3 albedo=snowTint*mix(vec3(1.),vec3(.89,.929,.965),compressed);

  // Canopies and foundations from the survey, and the open sky under a bridge deck.
  vec4 ecology=base>.5?vec4(0.):textureLod(belts,vec2((crossT/1.35+256.)/512.,(s/3.25+32.)/4096.),0.);
  float inland=smoothstep(-2.,2.,-bank)*(1.-smoothstep(299.,335.,ab));
  float sky=1.-inland*(.34*ecology.r+.42*ecology.g);
  sky*=1.-.55*bridge.w*g((s-bridge.x)/bridge.y);

  float bare=0.;
  if(bank<1.6){
   // Snow stays on ledges and level ground. Cuts, the toe and sun-facing ribs lose it.
   float shrub=ecology.b,rock=ecology.a,steep=1.-N.y;
   float low=(1.-smoothstep(-.6,1.,bank))*(1.-smoothstep(3.,13.,-bank+6.*(field-.5)));
   float n1=cloudValue(v*.37+7.)-.5,n2=cloudValue(v*1.43)-.5;
   float cutW=smoothstep(.22,.42,steep);
   vec2 flat2=v*.77,side2=vec2(s,world.y*1.25)*.77;
   vec2 warp=vec2(n1,n2)*.21;
   vec4 soil=texture(bankMap,vec3(flat2+warp,0.)),straw=texture(bankMap,vec3(flat2*.62+warp,1.));
   if(cutW>.01)soil=mix(soil,texture(bankMap,vec3(side2+warp,0.)),cutW);
   float ledge=cloudValue(vec2(s*.17+3.,world.y*2.3+1.7*n1))-.5;
   // Only a steep face sheds snow. Rounded lips keep it, and so does the hollow under one.
   float face=(1.-smoothstep(.72,.85,N.y+.10*n2))*smoothstep(-.02,.12,N.y);
   float keep=.03+.30*face+low*(.17*rock+.15*shrub+.05)+.22*dot(N.xz,normalize(solar.xz))*step(.02,steep);
   float turf=smoothstep(.12,.5,shrub*(.5+n1)+.25*n2+.1);
   float grit=mix(soil.a,straw.a,turf);
   float score=keep+.62*(cloudValue(vec2(s*.055+9.,world.y*.4))-.5)+.60*n1+.36*n2+.52*ledge*smoothstep(.04,.2,steep)+.62*(grit-.6)-.18*(drift.a-.5)-.11*grain.a;
   float aa=.05+min(.25,px*.6);
   bare=smoothstep(.44-aa,.44+aa,score)*smoothstep(.0,.35,face)*(1.-smoothstep(.2,1.5,bank));
   vec3 earth=mix(soil.rgb*mix(vec3(1.),vec3(.86,.93,1.02),rock),straw.rgb,turf);
   // Meltwater darkens the toe. Frost fills the hollows.
   earth*=1.-.30*(1.-smoothstep(.0,.9,world.y));
   earth=mix(earth,snowTint*.8,.55*(1.-smoothstep(.42,.72,grit))*(1.-cutW*.6));
   albedo=mix(albedo*(1.-.10*low*smoothstep(-.1,.4,score)),earth,bare);
   slope=mix(slope,slope*.35,bare);
   if(bare>.02&&d<48.&&haze<1.1){
    // Clods and stones, from the height stored with the scan.
    vec2 q=flat2+warp;float e=.006,h0=texture(bankMap,vec3(q,0.)).a;
    vec2 k=vec2(textureLod(bankMap,vec3(q+vec2(e,0.),0.),log2(max(1.,px*394.))).a,textureLod(bankMap,vec3(q+vec2(0.,e),0.),log2(max(1.,px*394.))).a)-h0;
    slope+=clamp(k*vec2(5.5),-1.,1.)*bare*(1.-smoothstep(20.,48.,d));
   }
   open*=mix(1.,.55+.45*grit,bare);
  }

  if(s>510.&&s<1100.&&bank>0.&&crossT<-8.&&base<.5){
   // The ploughed lane turns off the west side. Its position changes each winter.
   float curve=clamp((641.-s)/82.,0.,1.);
   float laneX=crossT+39.-sin(.018*(s-542.))*3.+44.*curve*curve,lane=abs(laneX+.7*ragged);
   float approach=smoothstep(549.,568.,s)*(1.-smoothstep(1033.,1076.,s))*smoothstep(0.,1.5,bank);
   float clearing=min(1.,(1.-smoothstep(3.1,4.3,lane))+.55*g((lane-12.)/6.5)*smoothstep(622.,654.,s))*approach;
   slope*=1.-.62*clearing;
   float ridge=(lane-4.6)*1.3;
   slope+=approach*(across*sign(laneX)*(-2.*ridge*g(ridge)*1.3*.16)+churn.xy*.5*g(ridge*.8));
   float tyres=g((lane-1.12-.22*sin(s*.065))*6.5)+g((lane-2.56+.24*cos(s*.041))*5.9);
   albedo*=1.-clearing*(.09+.05*tyres);open*=1.-.16*clearing*tyres;
   const vec4 vehicles[11]=vec4[11](vec4(140.116926,-610.839801,-0.963046,0.269336),vec4(114.971187,-625.813606,0.999785,0.020735),vec4(132.800132,-653.709222,-0.898567,0.438835),vec4(116.445327,-699.277756,-0.884267,0.466982),vec4(112.472856,-727.498498,0.965706,-0.259639),vec4(79.706698,-740.270915,-0.990877,0.134771),vec4(62.278558,-791.007646,-0.941789,0.336204),vec4(79.321529,-817.871445,0.891442,-0.453135),vec4(41.167964,-851.171965,-0.989814,0.142368),vec4(9.853298,-930.450542,-0.806158,0.591700),vec4(20.820920,-970.728191,0.846880,-0.531783));
   float matte=0.,press=0.;
   for(int j=0;j<11;j++){
    vec4 pose=vehicles[j];vec2 delta=v-pose.xy;
    if(dot(delta,delta)>225.)continue;
    vec2 axle=vec2(dot(delta,pose.zw),dot(delta,vec2(-pose.w,pose.z)));
    bool van=j==1||j==5||j==9;
    float z=axle.y,wb=van?1.575:1.78;
    vec2 outside=max(abs(axle)-vec2(.7,van?2.05:2.24),0.);
    matte=max(matte,min(.92,.70*exp(-dot(outside,outside)*4.2)+.55*g((abs(z)-wb)*3.86)*g((abs(axle.x)-.888)*4.73)));
    float bend=.029*pow(max(0.,z-2.),2.);
    float rut=abs(abs(axle.x+bend*(mod(float(j),2.)*2.-1.))-.872);
    float stamp=smoothstep(-wb-.21,-wb,z)*(1.-smoothstep(5.,13.,z)),blur=1.-smoothstep(.04,.14,px);
    press+=stamp*(.75+.25*sin(39.*z+19.*rut)*blur)*(1.-smoothstep(.10,.18,rut));
    float stepId=floor((z+.4)/.607);
    vec2 sole=vec2(axle.x-1.32-.197*mod(stepId,2.)+.054*sin(stepId),(fract((z+.4)/.607)-.5)*.607);
    press+=smoothstep(-3.1,-2.7,z)*(1.-smoothstep(.87,1.40,z))*g(length(sole*vec2(14.,6.4)));
   }
   sky*=1.-matte;open*=1.-.36*min(1.,press);albedo*=1.-.05*min(1.,press);
  }

  // Shade: cached map, the moving sled, and relief that blocks a low sun.
  float thrown=max(cover(world),trackShade(world)),shadow=max(thrown,rutShade);
  if(sunlit>.01&&haze<1.1&&d<70.&&base<.5&&shadow<.98){
   vec2 ray=normalize(solar.xz);float climb=solar.y/length(solar.xz),top=0.;
   vec2 q=DRIFT*bent,r=DRIFT*ray;
   for(int j=0;j<4;j++){
    float t=.16*exp2(float(j)*.95);
    float rise=(textureLod(relief,vec3(q+r*t,2.),0.).a-drift.a)*.50*gust;
    top=max(top,(rise-t*climb)/(.012+.05*t));
   }
   shadow=max(shadow,.85*smoothstep(0.,1.,top)*(1.-smoothstep(38.,70.,d))*(1.-bare));
  }

  vec3 n=normalize(N-vec3(slope.x,0.,slope.y));
  // Sled contact. The skis and the track press out the sky light first.
  vec2 w=v-sled.xy;
  vec2 rel=vec2(dot(w,sled.zw),dot(w,vec2(-sled.w,sled.z)));
  float touch=.55*exp(-rel.x*rel.x*2.19-rel.y*rel.y*.66)+.30*g(rel.x*3.87)*g((rel.y-.47)*1.13);
  touch+=.34*g((abs(rel.x)-.535)*10.)*g((rel.y+.93)*2.);
  sky*=1.-min(.9,touch);

  // Light inside the snow softens the terminator and tints it blue.
  float nl=dot(n,solar),lit=1.-shadow;
  vec3 wrap=mix(vec3(.05,.075,.10),vec3(.01),bare);
  vec3 sunny=(nl+wrap)/(1.+wrap);sunny=.5*(sunny+sqrt(sunny*sunny+.0016));
  float ao=sky*mix(1.,open*open,mix(.95,.7,sunlit));
  vec3 level=ambient(vec3(0.,1.,0.))*sky+sunColor*solar.y*lit;
  vec3 light=ambient(n)*ao+level*.45*(1.-n.y)*open+sunColor*sunny*lit*mix(1.,open,.45)*(1.-.5*min(1.,touch));
  // Old snow scatters forward: a low sun ahead brightens the crust.
  float ahead=max(0.,dot(-V,solar));
  float forward=pow(1.-max(0.,dot(n,V)),3.)*ahead*ahead*(1.-bare);
  light+=sunColor*solar.y*lit*forward*.55;
  // Match the headlamp midpoint in spray.js. Project in X,Y,Z order:
  // the vertical term is Y, even on bends where the sled points east.
  vec3 localLight=vec3(0.);
  if(lamp>.5){
   vec2 q=rel+vec2(0.,.655);float rise=bulbY-world.y,r2=dot(q,q)+rise*rise;
   if(q.y<.2&&r2<900.){
    vec2 delta=-(sled.zw*q.x+vec2(-sled.w,sled.z)*q.y);
    vec3 to=vec3(delta.x,rise,delta.y)*inversesqrt(max(.001,r2));
    float side=q.x/max(.3,-q.y),beam=exp(-side*side*4.2)*(1.-smoothstep(-1.6,.2,q.y));
    vec3 flux=vec3(1.,.97,.90)*.75*beam/(1.+r2*.16);
    light+=flux*max(0.,dot(n,to)+.02);
    localLight=flux*max(0.,to.y);
   }
   vec3 tail=vec3(.10,.004,.002)*g((rel.y-1.95)*1.5)*g(rel.x*1.5);
   light+=tail*open;localLight+=tail;
  }
  vec3 c=albedo*light;
  if(d<15.&&haze<1.2&&sunlit>.01&&base<.5){
   vec3 h=normalize(V+solar);
   c+=sunColor*lit*(1.-bare)*glitter(v,sqrt(length(dx)*length(dy)),h)*3.2*(1.-smoothstep(5.,15.,d))*mix(1.,.45,packed);
  }
  if(base<.5){vec4 ice=iceLook(world,V,uvs,thrown,d,localLight);c=mix(c,ice.rgb,ice.a);}
  pix=vec4(film(air(c,d)),1.);
 }`);
 return {draw(f){
  const {cam,sim,world,use,chunks,around}=f;
  const shadow=around.find(p=>p.bank==='C'&&abs(p.s-sim.s)<155);
  use(surface);surface.u('sled',cam.focus?50000:sim.x,sim.z,cos(sim.yaw),sin(sim.yaw));surface.u('lamp',cam.focus?0:1);
  surface.u('bulbY',.862+(sim.bounce||0)+(sim.heave||0));
  surface.sam('belts',6);surface.map('relief',9,'snowRelief');surface.map('bankMap',10,'bankColor');
  if(typeof iceUniforms==='function')iceUniforms(surface,f);
  surface.u('bridge',shadow?.s||0,shadow?.s===0?13:9,0,shadow?1:0);
  surface.u('base',0);
  for(const c of chunks)c.terrain.draw();
  surface.u('base',1);world.shelf(cam,sim.s);
 }}
}
