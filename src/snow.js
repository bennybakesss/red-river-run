// River surface and banks. uvs = across-river offset, station s, distance inside the bank (negative on land).
function makeGround(R){
 const {program,common}=R;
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
 return {draw(f){
  const {cam,sim,world,use,w,h,chunks,around,reflect}=f;
  const shadow=around.find(p=>p.bank==='C'&&abs(p.s-sim.s)<155);
  use(surface);surface.u('sled',cam.focus?50000:sim.x,sim.z,cos(sim.yaw),sin(sim.yaw));surface.u('lamp',cam.focus?0:1);
  surface.sam('slabMap',7);surface.sam('belts',6);surface.sam('reflection',3);surface.u('screen',1/w,1/h,reflect?1:0);
  surface.u('bridge',shadow?.s||0,shadow?.s===0?13:9,0,shadow?1:0);
  surface.u('base',0);
  for(const c of chunks)c.terrain.draw();
  surface.u('base',1);world.shelf(cam,sim.s);
 }}
}
