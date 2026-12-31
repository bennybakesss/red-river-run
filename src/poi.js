// The public location register and 3D world share metre coordinates.
const fleetPoint=makePoint(50.146362,-96.864964);
function makePoint(lat,lon){return {lat,lon,...llPoint(lat,lon),s:river.toS(lat,lon)}}
function buildingPoint(id){
 const b=SURVEY.buildings.find(q=>q.id===id);
 if(!b)throw new Error('Missing map feature '+id);
 const n=b.ring.length,x=b.ring.reduce((v,p)=>v+p[0],0)/n,z=b.ring.reduce((v,p)=>v+p[1],0)/n;
 return {x,z,s:river.nearest(x,z).s,...geoPoint(x,z),building:id}
}
const GUIDE=(()=>{
 const list=[];
 const add=(p,name,category,confidence,detail)=>list.push({...p,name:name||p.name,category,confidence,detail});
 const lot=(id,name,category,detail,conf='Mapped footprint')=>add(buildingPoint(id),name,category,conf,detail);
 add(bridges[0],null,'Crossing','Mapped alignment','Highway 44 crosses the St. Andrews lock and dam. The lock chamber is on the west side. The ride starts just downstream.');
 lot('w303695813','Lockport Grocery & General Store','Business','23029 Highway 44. Set well east of the dam, behind the riverbank.');
 lot('w183921681','A&W Lockport','Business','23022 Highway 44, on the east side of the river. The site sits inland from the bridge.');
 add(facilities[0],null,'Boat launch','Mapped slipway','Commercial boat launch on the west bank below the dam. The grade and winter parking area are modelled. Floating docks are seasonal.');
 lot('w638361981','Red River Cats','Business','The launch and the store are separate features. The store is set back from the ramp on the west side.','Matched to site');
 {const p=river.at(755),[x,,z]=from(p,-38);add({x,z,...geoPoint(x,z),s:p.s},'Lockport ice village','Winter scene','Seasonal estimate','Fishing shelters and pickups inspired by local winter aerials. The layout is fictional and changes in real life.')}
 {const p=river.at(873),[x,,z]=from(p,p.r);add({x,z,...geoPoint(x,z),s:p.s},'Red River Floodway outlet','Waterway','Approximate mouth','East-bank junction near Lockport. The main channel follows the mapped shoreline. The upstream floodway is outside this ride.')}
 add(churches[0],null,'Heritage','Mapped footprint','Stone church on River Road. The building stands behind the steep west bank and trees.');
 lot('w154201291','Lower Fort Garry visitor centre','Historic site','Visitor facilities sit south of the fort. The stone walls are farther downstream.');
 lot('w154200917','Ross Cottage','Historic site','A small structure south of the fort enclosure.');
 lot('w154200920','Farm Manager’s House','Historic site','Historic farm building outside the main enclosure.');
 lot('w154200918','Blacksmith’s Shop','Historic site','The shop is on the approach to Lower Fort Garry, outside the stone walls.');
 add(fortCentre,null,'Historic site','Four mapped corners','The four bastions locate the enclosure. The fort walls, flagstaff, gates and tower are reconstructed around mapped buildings.');
 lot('w154198936','Big House','Historic site','The main residence sits inside the walls of Lower Fort Garry.');
 lot('w154200184','Furloft and Saleshop','Historic site','The long stone building inside the enclosure at Lower Fort Garry.');
 lot('w154200185','Men’s House','Historic site','Long building inside the Lower Fort Garry enclosure.');
 lot('w154200188','Retail Store and Museum','Historic site','Mapped building at Lower Fort Garry. The label identifies its historic use.');
 lot('w154200180','Warehouse','Historic site','Historic storage building inside the fort.');
 lot('w154200179','Doctor’s Office','Historic site','Small building in the fort enclosure.');
 lot('w1102724917','St. Clements Church Hall','Landmark','The hall stands inland from St. Clement’s Anglican Church.');
 add(churches[1],null,'Heritage','Mapped footprint','St. Clement’s Anglican Church sits inland on the west side of the river. Its square bell tower rises above the nave.');
 add(makePoint(50.12460,-96.88928),'Thomas Bunn House','Heritage','Heritage coordinates','A stone house on the east bank. The model follows heritage photos. Its footprint and orientation under the trees are estimates.');
 lot('w1044424344','Red River Place','Landmark','133 Manchester Avenue. The large building is set behind the slope on the Selkirk bank.','Matched to site');
 lot('w1359600610','Manitoba Hydro Laboratories','Landmark','Mapped laboratory building on the outside of the bend. No active power station is simulated.');
 lot('w1044416940','Selkirk Golf & Country Club','Recreation','The clubhouse sits inland from the bend. The course runs beside the river.','Matched to site');
 add(makePoint(50.13951,-96.87373),'Selkirk War Memorial','Heritage','Heritage coordinates','The memorial grounds are on Eveline Street. The model approximates the monument from archival photographs.');
 lot('w642311527','No Frills','Business','Selkirk Town Plaza at 366 Main Street, inland from the lift bridge.');
 lot('w537211911','Red River Manor','Landmark','Apartment building west of the lift bridge.');
 add(makePoint(50.14193,-96.87081),'Queen’s Park','Park','Approximate site','Riverside green space just upstream of the bridge approach.');
 add(bridges[1],null,'Crossing','Mapped alignment','Eaton Avenue and PR 204 cross the Red River here. The lift towers, piers and steel trusses follow the bridge alignment.');
 lot('w1044416895','Former railway ticket office','Heritage','360 Eveline Street, on the river side north of the bridge approach.','Matched to site');
 lot('w1044416893','Sake Japanese Restaurant','Business','380 Eveline Street. The street address is confirmed. The pin marks the likely commercial building near the waterfront.','Likely footprint');
 lot('m859','Merchant’s Hotel','Heritage','Historic hotel building at 383 Eveline Street. The brickwork is an interpretation of the building.','Likely footprint');
 lot('lidar-bank','Traders Bank Building','Heritage','The former bank at 389 Eveline Street. Its roof is visible in the elevation survey. The outline is traced from that surface.','LiDAR outline');
 lot('m869','Riverside Grill','Business','386 Eveline Street. The address and business are documented. The storefront outline is approximate.','Likely footprint');
 add(facilities[1],null,'Waterfront','Mapped bank','The sheet pile quay runs along the west bank below the lift bridge. Lights, ladders and bollards are illustrative.');
 add(facilities[2],null,'Heritage','Mapped slipway','The marine railway and cradle served the historic dry dock. The public boat launch is farther downstream at Selkirk Park.');
 lot('w156555190','Parkview Manor','Landmark','The apartment building sits west of the historic dry dock.');
 add(fleetPoint,'Marine Museum of Manitoba','Museum','LiDAR site match','The grounded ships are on land by the park entrance. The fleet is represented by two large vessels and a lighthouse. Smaller craft are omitted.');
 add(facilities[3],null,'Boat launch','Approximate ramp toe','The municipal ramp lines up with the access loop at Selkirk Park. Its width and winter layout are estimated. The summer docks are removed.');
 return list.sort((a,b)=>a.s-b.s)
})();
