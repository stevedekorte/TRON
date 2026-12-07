// The route out of the cycle arena: the exit tunnel along the gold team's wall and
// the pit floor beyond it (work in progress; docs "Exit route outside the arena").
//
// EXIT_ROUTE.enabled is the switch. While it is false, none of the route's code or
// models load (they are only reached through the dynamic imports below and in
// View.attachExitRoute), and nothing outside the arena changes: escaped cycles ride
// the open grid as before. In development, ?outsideScene=1 turns it on for one page.
export const EXIT_ROUTE=Object.freeze({enabled:false});

export function exitRouteEnabled(search=globalThis.location?.search??''){
  return EXIT_ROUTE.enabled||!!import.meta.env?.DEV&&new URLSearchParams(search).get('outsideScene')==='1';
}

/** Loads the route's collision into the simulation and follow camera, when it is on. Returns whether it is. */
export async function loadExitRoute(){
  if(!exitRouteEnabled())return false;
  const [route,{installOutsideRouteContact},{installOutsideRouteCamera}]=await Promise.all([
    import('../../shared/simulation/outside-route.js'),
    import('../../shared/simulation/light-cycles.js'),
    import('../rendering/arena-camera-collision.js'),
  ]);
  installOutsideRouteContact(route.outsideRouteContact);
  installOutsideRouteCamera(route.OUTSIDE_ROUTE_BOXES);
  return true;
}
