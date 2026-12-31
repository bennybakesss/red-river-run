// Lower Red, looking downstream. Pass game station / scale, in metres from the dam.
// Negative side is river left, positive right. Follow the bends (do not sort by longitude).
// Limits of interpretation: September 2003 shore observations predate floodway expansion,
// building changes and Dutch elm losses. No individual trees, houses, heights, ice or
// winter access conditions are surveyed. Numbers 0..1 below are relative drawing weights,
// not canopy percentages. For a snowy scene the default tree is deciduous and leafless.
// slope and upland are approximate HORIZONTAL metres per 1 m rise, when published.
// The first is edge relief, the second is the land behind it. Neither is bank height.
// No-data fields are null. Preserve the existing main-channel geometry.
//
// Evidence references: F = Manitoba Floodway EIS, Aug 2004, Appendix 6D Table 6D-8,
// PDF p.58. UTM 14 N endpoints projected to nearest segment in the V2 route. Distances
// rounded. Survey tracks run in both directions and overlap at the outlet. They are not
// horizontal control points on the actual shore. Slopes are visual field estimates.
// A = same study, Appendix 6E p.70, PDF p.78, historical air photo and substrate plot.
// L = Red River Planning District Lockport Secondary Plan maps 1A/1B. Woodland boundaries
// interpreted on the left bank only. Future designations are not existing tree cover.
// M = Manitoba Red River chart, sheet 1. P = Parks Canada self-guided fort tour.
// G = Manitoba city map of Selkirk and the golf club's course description.
// B = Manitoba Transportation PR 204 round 1 study (2024), air photo on slide 8.
// S = City of Selkirk park trail map (2023). H = MHS historical generating-station point.
// Confidence indicates evidence for land cover / feature type, NOT the accuracy of station
// boundaries. "context" includes artistic interpolation and the least certain reaches.
// Art parameters: tree is edge stand density, back is second row beyond the bank,
// scrub is low branching growth, reeds includes dry grass/sedge, rock is exposed stone,
// spruce is share of conifer silhouettes, homes is the relative eligibility of house lots.
// Dampen procedural planting in the open zones instead of adding full-height trees behind.
const shoreProfile = (() => {
 const table = rows => rows.map(([start,tree,back,scrub,reeds,rock,spruce,homes,slope,upland,feature,source,confidence]) =>
   ({start,tree,back,scrub,reeds,rock,spruce,homes,slope,upland,feature,source,confidence}));
 const left=table([
 // m     tree back low  sedge rock fir  homes edge upland
 [0,      .02,.08,.00,.00,.73,.00,0,null,null,'Lock and west approach','L M','map'],
 [128,    .10,.17,.08,.08,.96,.01,0,30,10,'Stone apron below the concrete edge','F L','field'],
 [230,    .33,.21,.19,.17,.63,.02,.04,30,10,'Meadow and scattered hardwoods','F','field'],
 [558,    .13,.28,.13,.04,.08,.03,0,20,50,'Boat-launch gap, gravel lane, sand margin','F L','field'],
 [780,    .71,.52,.54,.18,.66,.02,.24,20,10,'Deciduous strip opposite outlet','F','field'],
 [1180,   .86,.64,.49,.25,.72,.02,.11,20,10,'Wooded frontage and side drainage','F L','field'],
 [1520,   .49,.21,.31,.23,.68,.02,.38,20,10,'Thinner trees and cleared lots','F L','field'],
 [1693,   .18,.10,.04,.31,.57,.04,.4,20,20,'Short grass opening','F','field'],
 [1760,   .73,.59,.39,.25,.62,.03,.24,20,10,'Hardwoods returning on upper slope','F L','field'],
 [1975,   .52,.47,.26,.18,.60,.06,0,20,10,'Little Britain church and cemetery grounds','F L','field'],
 [2159,   .30,.23,.29,.11,.56,.43,.57,25,10,'Ornamental spruce among open yards','F L','field'],
 [2410,   .21,.20,.19,.15,.40,.13,.38,null,null,'Short lot clearings','L','map'],
 [2530,   .71,.68,.45,.23,.50,.04,.08,null,null,'Wooded belt at the south edge of fort property','L','map'],
 [2740,   .16,.04,.2,.21,.46,.01,0,null,null,'Open heritage grounds','L P','map'],
 [2970,   .44,.42,.51,.44,.52,.01,0,null,null,'Monkman’s Creek draw, position approximate','P L','map'],
 [3090,   .05,.03,.13,.11,.58,0,0,null,null,'Fort sightline, limestone and open ground','L P','map'],
 [3360,   .34,.11,.23,.14,.55,.01,0,null,null,'Narrow fringe in front of fort grounds','L','map'],
 [3600,   .88,.85,.59,.19,.62,.03,.03,null,null,'Woodlot north of the fort','L A','map'],
 [4010,   .75,.24,.50,.14,.63,.04,.23,null,null,'Shore belt below cleared lots','L A','map'],
 [4370,   .23,.16,.22,.15,.56,.04,.18,null,null,'Open strip at bend with woodland farther inland','L','map'],
 [4710,   .71,.48,.47,.16,.63,.02,.15,null,null,'Woodland fingers touching the water','L','map'],
 [5130,   .26,.20,.22,.22,.52,.04,.20,null,null,'River Road and broad open frontage','L A','map'],
 [5630,   .11,.19,.19,.14,.48,.02,.08,null,null,'Cleared lots inside the turn','L','map'],
 [6060,   .69,.28,.49,.18,.49,.05,.12,null,null,'Slim wooded shelf below road','L','map'],
 [6340,   .51,.15,.27,.16,.43,.04,0,null,null,'Mapleton cemetery and church approach','L','map'],
 [6560,   .83,.62,.42,.15,.53,.05,.07,null,null,'Wooded wedge before city boundary','L A','map'],
 [6840,   .43,.31,.28,.14,.47,.09,.45,null,null,'Dispersed riverfront yards','A G','context'],
 [7590,   .35,.20,.24,.23,.22,.06,.11,null,null,'Fields and edge of recreation lands','A G','context'],
 [8160,   .16,.08,.16,.21,.08,.01,0,null,null,'Wide clearing in inside bend','A G','context'],
 [8970,   .79,.57,.46,.26,.14,.03,0,null,null,'Tree belt around golf course bend','A G','map'],
 [9550,   .43,.25,.19,.19,.23,.04,0,null,null,'Fairway openings and high ground','A G','context'],
 [10220,  .59,.25,.36,.23,.28,.04,.06,null,null,'Mixed park and urban edge','A B','context'],
 [10750,  .16,.19,.14,.06,.23,.03,.21,null,null,'Open turf above the outer bank','B','aerial'],
 [11060,  .56,.54,.26,.09,.29,.08,.86,null,null,'Tree-lined residential lots to bridge','B','aerial'],
 [11420,  .14,.13,.07,.03,.47,.03,0,null,null,'Bridge approach and Queen’s Park','B','aerial'],
 [11570,  .02,.14,.02,.00,.05,0,0,null,null,'Broad paved wharf with open lawns, town behind','B','aerial'],
 [11970,  .16,.18,.09,.03,.14,.02,0,null,null,'Museum grounds and entrance paths','B S','map'],
 [12260,  .27,.22,.18,.17,.18,.03,0,null,null,'Riverside day-use lawns and parking','S','map'],
 [12640,  .08,.13,.09,.08,.18,.01,0,null,null,'Park boat launch opening','M S','map'],
 [12860,  .52,.64,.28,.21,.16,.03,0,null,null,'Campground tree ribbons and race oval','S','map']
 ]);
 const right=table([
 [0,      .03,.16,.04,.01,.53,0,0,null,null,'East abutment and park','M L','map'],
 [224,    .17,.17,.01,.00,.63,0,0,500,50,'Mown park with scattered deciduous trees','F','field'],
 [346,    .64,.54,.02,.00,.22,0,0,25,10,'Ash, elm and oak above sand and cobble','F','field'],
 [529,    .79,.56,.04,.00,.67,0,0,25,10,'Deciduous fringe above cobble and gravel','F','field'],
 [848,    .15,.11,.41,.28,.64,0,0,50,null,'Floodway mouth, low willow and poplar shoulders','F M','field'],
 [1093,   .56,.11,.43,.37,.60,0,0,250,25,'Post-outlet fringe, grass behind','F','field'],
 [1227,   .68,.39,.23,.52,.53,.01,.05,100,50,'Ash, poplar, willow, elm and lower sedges','F','field'],
 [1839,   .67,.49,.18,.39,.54,.01,.13,100,10,'Patchy willow and ash, lawn gaps','F','field'],
 [2410,   .57,.32,.18,.34,.59,.01,.34,100,10,'Residential openings behind hardwoods','F A','field'],
 [3450,   .32,.14,.21,.19,.56,.05,.37,null,null,'Cultivated river lots and roadside openings','A L','context'],
 [4110,   .49,.16,.33,.20,.53,.03,.25,null,null,'Thin edge trees, long fields behind','A L','context'],
 [4980,   .37,.21,.28,.18,.47,.04,.41,null,null,'Rural properties on outside of bend','A L','context'],
 [5790,   .58,.19,.42,.24,.54,.05,.28,null,null,'Intermittent tree belts below open plots','A L','context'],
 [6530,   .61,.34,.46,.26,.46,.02,.23,null,null,'Wooded frontage with fields inland','A','context'],
 [7480,   .60,.38,.40,.30,.26,.02,.09,null,null,'Outer bend with low ground behind bank','A G','context'],
 [8350,   .65,.41,.37,.32,.20,.03,.03,null,null,'PR 204 roadside fringe','A G','context'],
 [9310,   .42,.13,.24,.18,.25,.03,.04,null,null,'Road and open former industrial lands','A G H','context'],
 [10120,  .33,.12,.22,.18,.17,.02,0,null,null,'Road corridor below open ground','A B','context'],
 [10560,  .64,.36,.54,.29,.11,.01,0,null,null,'Woods approaching the inside of the bend','B','aerial'],
 [10940,  .97,.95,.77,.27,.09,.01,0,null,null,'Continuous woods with inland backwater','B G','aerial'],
 [11447,  .08,.09,.15,.12,.47,.00,0,null,null,'Bridge road cut through trees','B','aerial'],
 [11513,  .97,.99,.74,.21,.09,.01,0,null,null,'Dense forest opposite the wharf','B','aerial'],
 [12160,  .91,.86,.73,.29,.11,.01,0,null,null,'Wooded strip between river and slough','A M G','map'],
 [12990,  .69,.55,.73,.63,.07,.00,0,null,null,'Lower scrub at approach to slough mouth','M G','context']
 ]);
 const lookup=(d,side)=>{
  if(!Number.isFinite(d)||d<0||d>13200||(side!==1&&side!==-1))return null;
  const rows=side<0?left:right;
  let lo=0,hi=rows.length;
  while(lo+1<hi){const i=(lo+hi)>>>1;if(d<rows[i].start)hi=i;else lo=i}
  return rows[lo]
 };
 lookup.left=left;lookup.right=right;
 return lookup
})();
