/** Where a..b meets the floor, as a fraction of its length: {t, ground: raised or sloping ground's own t}; t is null if it doesn't. */
export function floorIntersection(world,a,b){
 // The floor: the Grid at y = 0, or raised ground (the MCP's plinth).
 const groundT=world.groundIntersection?.(a,b)??null;
 let flatT=b.y<0?(a.y<=0?0:a.y/(a.y-b.y)):null;
 // Over sunken ground (the canyon's pit) the Grid's level isn't there to hit.
 if(flatT!==null&&world.groundAt&&world.groundAt(a.x+(b.x-a.x)*flatT,a.s+(b.s-a.s)*flatT)<-.5)flatT=null;
 return {t:groundT!==null&&(flatT===null||groundT<flatT)?groundT:flatT,ground:groundT};
}
// Surface information for the existing swept wall/floor collision, in x/y/s.
export function surfaceImpact(world,a,b){
 const wallT=world.wallIntersection(a,b),{t:floorT,ground:groundT}=floorIntersection(world,a,b);
 const floor=floorT!==null&&(wallT===null||floorT<wallT),t=floor?floorT:wallT;
 if(t===null)return null;
 const point={x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,s:a.s+(b.s-a.s)*t};
 let normal={x:0,y:1,z:0};
 if(floor&&floorT===groundT){const n=world.groundNormal(point.x,point.s);normal={x:n.x,y:n.y,z:-n.s};}
 const deck=floor?null:world.deckNormal?.(point);
 if(deck)normal={x:deck.x,y:deck.y,z:-deck.s};
 else if(!floor){
  let nearest=Infinity;
  for(const wall of world.nearbyWalls(point.x,point.s,.01)){
   const roof=Math.abs(point.y-wall.height);
   if(roof<nearest){nearest=roof;normal={x:0,y:1,z:0};}
   for(const edge of wall.edges){
    const dx=edge.b.x-edge.a.x,ds=edge.b.s-edge.a.s,length=dx*dx+ds*ds;
    const u=Math.max(0,Math.min(1,((point.x-edge.a.x)*dx+(point.s-edge.a.s)*ds)/length));
    const distance=Math.hypot(point.x-edge.a.x-u*dx,point.s-edge.a.s-u*ds);
    if(distance<nearest){nearest=distance;normal={x:edge.nx,y:0,z:-edge.ns};}
   }
  }
 }
 return {type:'hit',subject:'surface',...point,normal};
}
