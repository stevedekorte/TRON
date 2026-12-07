import test from 'node:test';
import assert from 'node:assert/strict';
import {resetCycleRound,updateCycleRace,installOutsideRouteContact} from '../../shared/simulation/light-cycles.js';
import {LIGHT_CYCLES as C} from '../../shared/simulation/config/light-cycles.js';
import {OUTSIDE_ROUTE,OUTSIDE_ROUTE_LAYOUT,OUTSIDE_ROUTE_BOXES,outsideRouteContact,outsideRoutePit} from '../../shared/simulation/outside-route.js';
import {OUTSIDE_ARENA_FLOOR} from '../../studies/outside-arena/floor.js';
import {OUTSIDE_ARENA_REVIEW_WALL} from '../../src/rendering/outside-arena-scene.js';

// Escaped player cycle at arena-local meters (x,z), heading yaw (0 = -Z).
function rider({x,z,yaw,speed,route=true}){
 const r={site:{x:0,s:0},time:0,seed:1982,scores:[0,0],round:0,playerId:1,outsideRoute:route};resetCycleRound(r);r.phase='racing';r.arenaPaused=true;
 const b=r.cycles[1];Object.assign(b,{escaped:true,x:x/C.cellMeters,z:z/C.cellMeters,previousX:x/C.cellMeters,previousZ:z/C.cellMeters,progress:1,yaw,roadSpeed:speed,targetRoadSpeed:speed,roadHealth:1,steering:0,lean:0,cornerLean:0});
 return {r,b,ride:seconds=>{for(let i=0;i<seconds*120&&b.alive;i++)updateCycleRace(r,1/120,0,false,false,{cruise:true});}};
}
installOutsideRouteContact(outsideRouteContact);
const meters=b=>({x:b.x*C.cellMeters,z:b.z*C.cellMeters});

test('route numbers match the study floor and wall they collide for',()=>{
 const s=OUTSIDE_ROUTE.pitFloor;
 assert.equal(s.widthMeters,OUTSIDE_ARENA_FLOOR.widthMeters);assert.equal(s.depthMeters,OUTSIDE_ARENA_FLOOR.apronDepthMeters);
 assert.equal(s.tileMeters,OUTSIDE_ARENA_FLOOR.tileMeters);assert.equal(s.wellWidthMeters,OUTSIDE_ARENA_FLOOR.wellWidthMeters);
 assert.equal(s.wallHeightMeters,OUTSIDE_ARENA_REVIEW_WALL.heightMeters);assert.equal(s.doorwayTunnelMeters,OUTSIDE_ARENA_REVIEW_WALL.tunnelDepthMeters);
 assert.equal(OUTSIDE_ROUTE.tunnel.portalWidthMeters,OUTSIDE_ARENA_REVIEW_WALL.portalWidthMeters);
 assert.equal(OUTSIDE_ROUTE_LAYOUT.tunnelCenterZ,-477);assert.equal(OUTSIDE_ROUTE_LAYOUT.pitFloorWallX,488);
 for(const b of OUTSIDE_ROUTE_BOXES)for(const k of ['x','y','z'])assert(b.min[k]<b.max[k]);
});
test('pits occupy the pit floor wells except the row beside the wall',()=>{
 const z=OUTSIDE_ROUTE_LAYOUT.tunnelCenterZ-OUTSIDE_ROUTE.pitFloor.widthMeters/2+20; // a well-centre column
 assert(!outsideRoutePit(508,z),'first row has no wells');
 assert(outsideRoutePit(548,z));assert(!outsideRoutePit(548,z+20),'grid line between wells');
 assert(!outsideRoutePit(548-20,z),'grid line between rows');assert(!outsideRoutePit(470,z),'not on the pit floor');
});
test('contact blocks the tunnel wall and doorway jambs but lets cycles through the doorway',()=>{
 const zc=OUTSIDE_ROUTE_LAYOUT.tunnelCenterZ;
 assert.deepEqual(outsideRouteContact({x:0,z:-485},{x:0,z:-490},.8),{normal:{x:0,z:1}});
 assert.equal(outsideRouteContact({x:0,z:-480},{x:30,z:-480},.8),null,'riding along the tunnel');
 assert.equal(outsideRouteContact({x:460,z:zc},{x:500,z:zc},.8),null,'through the doorway');
 assert(outsideRouteContact({x:460,z:zc+8},{x:500,z:zc+8},.8)?.normal,'into the jamb');
 assert.equal(outsideRouteContact({x:0,z:-487.5},{x:0,z:-486},.8),null,'can always back away from a wall');
});
test('cycles slide off the tunnel wall gently and crash into it hard',()=>{
 const gentle=rider({x:0,z:-480,yaw:.3,speed:12});gentle.ride(2);
 assert(gentle.b.alive);assert(meters(gentle.b).z>-488+.8-1e-6,'stays inside the tunnel');
 const hard=rider({x:0,z:-480,yaw:0,speed:40});hard.ride(1);
 assert(!hard.b.alive);assert(meters(hard.b).z>-488,'crashes at the wall, not through it');
 const off=rider({x:0,z:-480,yaw:0,speed:12,route:false});off.ride(1);
 assert(off.b.alive&&meters(off.b).z<-488,'no route collision without ?outsideScene=1');
});
test('the pit floor is walled on all four sides; cycles pass only through the near and far doorways',()=>{
 const pf=OUTSIDE_ROUTE.pitFloor,x0=OUTSIDE_ROUTE_LAYOUT.pitFloorWallX,x1=x0+pf.depthMeters,zc=OUTSIDE_ROUTE_LAYOUT.tunnelCenterZ,zs=zc-pf.widthMeters/2,zn=zc+pf.widthMeters/2;
 assert(outsideRouteContact({x:x1-5,z:zc+60},{x:x1+5,z:zc+60},.8)?.normal,'far wall');
 assert(outsideRouteContact({x:x0+5,z:zs+5},{x:x0+5,z:zs-5},.8)?.normal,'side wall -Z');
 assert(outsideRouteContact({x:x1-5,z:zn-5},{x:x1-5,z:zn+5},.8)?.normal,'side wall +Z, at the corner');
 assert(outsideRouteContact({x:x0+5,z:zc+60},{x:x0-5,z:zc+60},.8)?.normal,'near wall from inside');
 assert(outsideRouteContact({x:x1+30,z:zc+40},{x:x1+10,z:zc+40},.8)?.normal,'far wall from outside');
 assert.equal(outsideRouteContact({x:x1-10,z:zc},{x:x1+30,z:zc},.8),null,'out through the far doorway, opposite the tunnel');
 assert(outsideRouteContact({x:x1-10,z:zc+8},{x:x1+30,z:zc+8},.8)?.normal,'far doorway jamb');
 const wall=rider({x:x1-30,z:zc+20,yaw:-Math.PI/2,speed:40});wall.ride(2);
 assert(!wall.b.alive);assert(meters(wall.b).x<x1,'crashes at the far wall, not through it');
});
test('riding into a pit is fatal; riding along a grid line is not',()=>{
 const z=OUTSIDE_ROUTE_LAYOUT.tunnelCenterZ-OUTSIDE_ROUTE.pitFloor.widthMeters/2+20;
 const pit=rider({x:500,z,yaw:-Math.PI/2,speed:15});
 for(let i=0;i<600&&!pit.b.pitFall;i++)updateCycleRace(pit.r,1/120,0,false,false,{cruise:true});
 assert(pit.b.alive&&pit.b.pitFall,'riding over the edge starts a fall');
 pit.ride(.3);assert(pit.b.alive&&pit.b.fallY<-.2&&pit.b.fallY>-OUTSIDE_ROUTE.pitFloor.wellDepthMeters,'still falling, below the floor');
 pit.ride(4);
 assert(!pit.b.alive);assert(pit.b.fellIntoPit);assert(outsideRoutePit(meters(pit.b).x,meters(pit.b).z));
 const crash=pit.r.crashes.find(c=>c.id===pit.b.id);assert(crash);assert(crash.y<-1,'explodes down in the pit');
 const line=rider({x:500,z:z+20,yaw:-Math.PI/2,speed:15});line.ride(4);
 assert(line.b.alive);assert(meters(line.b).x>540);
});
test('road turbo clearly accelerates from the cruise speed limit',async()=>{
 const {advanceRoadCycle,enterRoadMode,ROAD_CYCLE}=await import('../../shared/simulation/cycle-road.js');
 const b={x:0,z:0,previousX:0,previousZ:0,dir:0,speedMultiplier:1,alive:true};enterRoadMode(b);
 b.roadSpeed=b.targetRoadSpeed=ROAD_CYCLE.maxSpeedMetersPerSecond;b.turboCharge=1;
 for(let i=0;i<360;i++)advanceRoadCycle(b,1/120,{cruise:true,turbo:true},()=>true);
 assert(b.roadSpeed>ROAD_CYCLE.maxSpeedMetersPerSecond+15,`3 s of turbo from cruise reaches ${b.roadSpeed.toFixed(1)} m/s`);
 assert(b.roadSpeed<=ROAD_CYCLE.turboMaxSpeedMetersPerSecond);
});
