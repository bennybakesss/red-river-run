// Skies, sun, sky light and mirror-like sky reflections for the three weathers.
// winterLights in engine.js fixes the sun directions.
const LIGHTS=[
 {sun:[3.1,2.0,1.12],sh:[[.20,.23,.31],[.10,.12,.18],[.05,.03,.01]],fog:[.62,.54,.50],density:.00075,exposure:1.05},
 {sun:[2.05,1.88,1.62],sh:[[.25,.31,.42],[.12,.16,.24],[.03,.025,.02]],fog:[.58,.66,.78],density:.00055,exposure:.8},
 {sun:[.16,.155,.145],sh:[[.48,.52,.58],[.26,.28,.31],[.03,.03,.02]],fog:[.60,.64,.69],density:.0011,exposure:.92}];
for(const l of LIGHTS)while(l.sh.length<9)l.sh.push([0,0,0]);
// skyMirror(direction, roughness): sky radiance as seen by a glossy surface.
const SKY_GLSL=`
 uniform vec3 sh_[1];
 vec3 skyMirror(vec3 r,float rough){return mix(fogColor*.9,fogColor*vec3(.42,.6,.9),smoothstep(-.02,.5,r.y));}
`.replace(' uniform vec3 sh_[1];\n','');
function makeSky(R){
 const {program,mesh,common}=R;
 const sky=program(`
 layout(location=0) in vec2 xy;
 uniform mat4 basis;
 uniform vec4 film_;
 out vec3 dir;
 void main(){dir=mat3(basis)*vec3((xy-film_.zw)*film_.xy,-1.);gl_Position=vec4(xy,1.,1.);}`,common+`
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
  pix=vec4(film(lin(skyOut)),1.);
 }`);
 const skyTri=mesh([-1,-1,3,-1,-1,3],[2]);
 return {draw(f){
  const {cam,use,t}=f;
  use(sky);sky.u('basis',move(0,0,0,cam.yaw,cam.pitch,cam.roll||0));sky.u('film_',t*cam.aspect,t,cam.shiftX||0,cam.shiftY||0);skyTri.draw();
 }}
}
