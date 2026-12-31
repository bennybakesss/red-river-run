// Skies, sun, sky light and glossy sky reflections for the three weathers.
// winterLights in engine.js fixes the sun directions. The panoramas are Poly Haven
// photographs (CC0) turned to those directions, with the sun disc taken out:
//   0 table_mountain_2_puresky, 1 table_mountain_1_puresky, 2 kloofendal_overcast_puresky.
// Each image holds longitude across and elevation 90*v^1.4 down 512 rows, stored as
// (log2(radiance)+5.2)/6.95. Four 1024x64 strips under it hold the whole surroundings,
// snow and tree belt included, blurred for roughness .2 .4 .65 and 1.
// sun: irradiance/PI facing the sun. sh: irradiance/PI fitted to the same image plus
// light returned by the snow. haze: horizon colour every 30 degrees from the sun.
const LIGHTS=[
 {sun:[2.84,2.2,1.44],density:.00062,exposure:1.62,disc:[420,2.2,.5],
  sh:[[.3798,.369,.4099],[-.1627,-.1214,-.068],[.0405,.045,.0577],[-.0593,-.0615,-.0635],[-.0383,-.0396,-.042],[.0138,.0198,.0349],[.0074,.0087,.0099],[-.0618,-.0553,-.0411],[.0228,.0262,.0294]],
  haze:[[1.456,1.33,1.231],[.833,.804,.806],[.473,.483,.524],[.371,.386,.431],[.386,.399,.437],[.428,.434,.463],[.421,.426,.453],[.376,.381,.414],[.284,.289,.327],[.324,.333,.378],[.479,.483,.52],[.942,.89,.867]]},
 {sun:[2.55,2.33,2.02],density:.00042,exposure:1.12,disc:[520,2.2,.35],
  sh:[[.5633,.5768,.6637],[-.2959,-.2664,-.2195],[.0969,.098,.0997],[.0289,.0216,.0011],[.0268,.0218,.0053],[.0611,.0638,.0705],[.0261,.0269,.0266],[.0191,.018,.0159],[.0085,.013,.0201]],
  haze:[[1.193,1.245,1.348],[.732,.789,.895],[.434,.488,.589],[.337,.389,.486],[.359,.414,.514],[.43,.488,.593],[.431,.486,.587],[.394,.446,.546],[.317,.364,.46],[.31,.343,.422],[.506,.543,.628],[.92,.968,1.065]]},
 {sun:[.44,.415,.38],density:.00125,exposure:1.16,disc:[0,0,.1],
  sh:[[.5682,.5912,.6897],[-.0062,-.0011,.0107],[.0561,.0467,.0375],[-.078,-.0731,-.0723],[-.0619,-.0582,-.0578],[.0479,.0407,.0334],[.0037,.0016,-.0006],[-.0311,-.0274,-.0248],[.0004,-.0045,-.009]],
  haze:[[.421,.429,.474],[.434,.443,.492],[.406,.413,.459],[.386,.39,.429],[.343,.348,.385],[.329,.335,.374],[.325,.328,.365],[.322,.323,.359],[.352,.349,.382],[.354,.348,.378],[.358,.35,.378],[.359,.361,.397]]}];
for(const l of LIGHTS)l.fog=l.haze[4].slice();
// The far ground and the horizon share one haze colour per view. It follows the
// heading, warm towards the sun and blue away from it.
function skyHaze(l,yaw,sun){
 const turn=angle(yaw-atan2(sun[0],-sun[2])),x=((turn/TAU+1)%1)*12,i=floor(x)%12,t=x-floor(x);
 for(let c=0;c<3;c++)l.fog[c]=lerp(l.haze[i][c],l.haze[(i+1)%12][c],t)
}
const SKY_GLSL=`
 uniform highp sampler2DArray skyMap;uniform float skyLayer;
 vec3 skyDecode(vec3 c){return exp2(c*6.95-5.2);}
 float skyTurn(vec3 r){return fract(atan(r.x,-r.z)*.15915494);}
 // Photographed sky above the horizon, sun disc removed.
 vec3 skyTexel(vec3 r,vec2 shift){
  float e=asin(clamp(r.y,0.,1.))*.63661977;
  return textureLod(skyMap,vec3(skyTurn(r)+shift.x,clamp(pow(e,.7142857)+shift.y,.0015,.9965)*.8888889,skyLayer),0.).rgb;
 }
 vec3 skyPhoto(vec3 r){return skyDecode(skyTexel(r,vec2(0.)));}
 vec3 skyStrip(vec2 at,float k){return textureLod(skyMap,vec3((k+clamp(at.x,.002,.998))*.25,.8888889+clamp(at.y,.03,.97)*.1111111,skyLayer),0.).rgb;}
 // Radiance a glossy surface sees: photograph when smooth, blurred strips when rough.
 vec3 skyMirror(vec3 r,float rough){
  vec2 at=vec2(skyTurn(r),asin(clamp(r.y,-1.,1.))*.31830989+.5);
  float k=rough<.4?max(0.,rough-.2)*5.:rough<.65?1.+(rough-.4)*4.:2.+(min(rough,1.)-.65)*2.857;
  float i=min(floor(k),2.);
  vec3 c=skyDecode(mix(skyStrip(at,i),skyStrip(at,i+1.),k-i));
  if(rough<.2){
   vec3 s=skyPhoto(r);
   s=mix(s,fogColor*.5,1.-smoothstep(.022,.05,r.y)); // tree belt
   s=mix(skyDecode(skyStrip(vec2(at.x,.2),0.)),s,smoothstep(-.012,.004,r.y)); // snow
   c=mix(s,c,smoothstep(.04,.2,rough));
  }
  return c;
 }
`;
function makeSky(R){
 const {program,mesh,common}=R;
 if(!MATERIAL_SETS.some(m=>m.name==='sky'))MATERIAL_SETS.push({name:'sky',files:['sky/low','sky/midday','sky/flurries'],clampY:true});
 const sky=program(`
 layout(location=0) in vec2 xy;
 uniform mat4 basis;
 uniform vec4 film_;
 out vec3 dir;
 void main(){dir=mat3(basis)*vec3((xy-film_.zw)*film_.xy,-1.);gl_Position=vec4(xy,1.,1.);}`,common+`
 in vec3 dir;out vec4 pix;
 uniform vec3 disc; // sun disc strength, inner glow, wide glow
 void main(){
  vec3 r=normalize(dir);
  // One code value of still noise hides 8-bit steps in the smooth parts.
  float grain=(texelFetch(nt,ivec2(gl_FragCoord.xy)&511,0).g-.5)*.0045;
  // Four taps half a texel apart: smooth magnification without a linen pattern.
  vec2 t=vec2(.5)/vec2(textureSize(skyMap,0).xy);t.y*=1.125;
  vec3 c=skyDecode(.25*(skyTexel(r,t)+skyTexel(r,-t)+skyTexel(r,vec2(t.x,-t.y))+skyTexel(r,vec2(-t.x,t.y)))+grain);
  float away=acos(clamp(dot(r,solar),-1.,1.));
  vec3 warm=sunColor/max(sunColor.r,.001);
  float open=smoothstep(.0,.05,r.y);
  c+=warm*open*(disc.y*exp(-away*away*900.)+disc.z*exp(-away*9.));
  c+=warm*open*disc.x*(1.-smoothstep(.0062,.0082,away));
  // Lowest degrees dissolve into the haze that also swallows the far ground.
  c=mix(c,fogColor,exp(-max(r.y,0.)*26.));
  pix=vec4(film(c),1.);
 }`);
 const skyTri=mesh([-1,-1,3,-1,-1,3],[2]);
 return {draw(f){
  const {cam,use,t,light}=f;
  skyHaze(light,cam.yaw,winterLights[weatherIndex]);
  use(sky);sky.u('basis',move(0,0,0,cam.yaw,cam.pitch,cam.roll||0));sky.u('film_',t*cam.aspect,t,cam.shiftX||0,cam.shiftY||0);sky.u('disc',...light.disc);skyTri.draw();
 }}
}
