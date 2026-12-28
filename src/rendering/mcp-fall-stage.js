// The stage for the MCP's fall (mcp-fall.js), after the film's own shots: nothing of the maze
// is in them, so everything here is drawn on a layer of its own, FALL_LAYER, which the camera
// alone sees while the fall lasts. Metres from the tower's foot at the game's size, y up, the
// gate towards +z.
import * as T from 'three';

export const FALL_LAYER=7;
const RED=[.6,.0,.0],BLUE=[.0,.16,.85];
const hash=n=>{const s=Math.sin(n*91.7+4.1)*24634.6345;return s-Math.floor(s);};
const HASH='float hash(float n){return fract(sin(n*91.7+4.1)*24634.6345);}';

// Lines of light: camera-facing ribbons from a to b, their half width a share of the picture's
// height. `front` (metres from a) divides the colour: `behind` up to there, `ahead` past it.
function ribbon(a,b,width,{ahead=RED,behind=BLUE,core=.35,strength=1,solid=false}={}){
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute([0,-1,0, 0,1,0, 1,-1,0, 1,1,0],3));g.setIndex([0,2,1,1,2,3]);
 const uniforms={a:{value:new T.Vector3(...a)},b:{value:new T.Vector3(...b)},width:{value:width},front:{value:0},ahead:{value:new T.Vector3(...ahead)},behind:{value:new T.Vector3(...behind)},core:{value:core},strength:{value:strength}};
 const m=new T.Mesh(g,new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,blending:solid?T.NormalBlending:T.AdditiveBlending,side:T.DoubleSide,
  vertexShader:`uniform vec3 a,b;uniform float width;varying float across,along;void main(){
   vec4 p=projectionMatrix*modelViewMatrix*vec4(a,1.),q=projectionMatrix*modelViewMatrix*vec4(b,1.);
   float aspect=projectionMatrix[1][1]/projectionMatrix[0][0];
   vec2 d=(q.xy/q.w-p.xy/p.w)*vec2(aspect,1.);d=normalize(d+vec2(1e-6));
   vec4 c=mix(p,q,position.x);across=position.y;along=position.x*distance(a,b);
   c.xy+=vec2(-d.y/aspect,d.x)*position.y*width*c.w;gl_Position=c;}`,
  fragmentShader:`uniform float front,core,strength;uniform vec3 ahead,behind;varying float across,along;void main(){
   float x=abs(across),light=(1.-smoothstep(core*.6,core,x))+.35*pow(max(0.,1.-x),2.);
   gl_FragColor=vec4((along<front?behind:ahead)*${solid?'1.,min(1.,light)*strength':'light*strength,1.'});
   #include <colorspace_fragment>
  }`}));
 m.frustumCulled=false;m.renderOrder=3;return m;
}
// A soft white spark facing the camera, its size a share of the picture's height.
function spark(){
 const uniforms={at:{value:new T.Vector3()},size:{value:0}};
 const m=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,depthTest:false,blending:T.AdditiveBlending,
  vertexShader:`uniform vec3 at;uniform float size;varying vec2 p;void main(){p=position.xy;vec4 c=projectionMatrix*modelViewMatrix*vec4(at,1.);
   float aspect=projectionMatrix[1][1]/projectionMatrix[0][0];c.xy+=position.xy*vec2(1./aspect,1.)*size*c.w;gl_Position=c;}`,
  fragmentShader:`varying vec2 p;void main(){float r=length(p);gl_FragColor=vec4(vec3(1.1,1.08,.72)*(exp(-r*r*9.)*1.5+.35*pow(max(0.,1.-r),2.)),1.);
   #include <colorspace_fragment>
  }`}));
 m.frustumCulled=false;m.renderOrder=4;return m;
}
// The mesa the tower stands on: a drum of narrow vertical facets, `lit` lighting streaks down it.
function mesa(top,foot,height,{facets,dark,light}){
 const uniforms={lit:{value:0},dark:{value:new T.Color(...dark)},light:{value:new T.Color(...light)}};
 const m=new T.Mesh(new T.CylinderGeometry(top,foot,height,240,1,true),new T.ShaderMaterial({uniforms,side:T.FrontSide,
  vertexShader:'varying vec3 p,n;varying vec2 at;void main(){p=(modelViewMatrix*vec4(position,1.)).xyz;n=normalMatrix*normal;at=uv;gl_Position=projectionMatrix*vec4(p,1.);}',
  fragmentShader:`uniform float lit;uniform vec3 dark,light;varying vec3 p,n;varying vec2 at;${HASH}
   void main(){
    float f=at.x*${facets.toFixed(1)},i=floor(f),h=hash(i),side=1.-abs(dot(normalize(n),normalize(p)));
    vec3 c=mix(dark,light,clamp(h*h*.28+side*side*.8,0.,1.));
    c*=1.-.6*smoothstep(.86,.98,fract(f));
    if(at.y>.985)c*=step(.3,fract(f*.5))*.6;                       // the broken rim
    float run=1.-at.y,streak=step(.62,hash(i+71.))*step(run,lit*(.45+.9*hash(i+13.)))*smoothstep(.0,.25,fract(f))*smoothstep(1.,.75,fract(f));
    c+=vec3(.03,.3,.75)*streak*(.35+.65*hash(i+5.));
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
   }`}));
 m.position.y=-height/2;return m;
}
// Seen from above: dark teal ground under a web of red lines, each a tangent to one of a few circles.
function web(){
 const m=new T.Mesh(new T.CircleGeometry(2600,96),new T.ShaderMaterial({
  vertexShader:'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec2 p;${HASH}
   void main(){
    float r=length(p),th=atan(p.y,p.x),px=length(fwidth(p)),line=0.,cell=0.;
    for(int i=0;i<4;i++){
     float k=float(i),r0=i==0?22.:i==1?70.:i==2?128.:205.,n=i==0?44.:i==1?40.:i==2?34.:30.;
     if(r<r0)continue;
     float reach=sqrt(r*r-r0*r0),turn=acos(r0/r);
     for(int s=0;s<2;s++){
      float f=(th+(s==0?turn:-turn))/6.2831853*n+k*.37,i0=floor(f+.5);
      float d=abs(f-i0)/n*6.2831853*reach,w=.5+.8*hash(mod(i0,n)+k*17.);
      line=max(line,(1.-smoothstep(w,w+px*1.2,d))*min(1.,2.2*w/px));
      cell+=mod(floor(f),n)*(3.1+k*7.7+float(s)*2.3);
     }
    }
    float shade=hash(floor(cell));
    vec3 c=mix(vec3(.002,.008,.014),vec3(.004,.034,.045),shade);
    c+=vec3(.16,.13,.36)*(.4+.6*shade)*exp(-max(0.,r-60.)/52.);
    c=mix(c,vec3(.13,.004,.012),line*.6);
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
   }`}));
 m.rotation.x=-Math.PI/2;return m;
}
// The steel pole the beam leaves behind: bright down the middle, dark at its sides.
function pole(){
 const m=new T.Mesh(new T.LatheGeometry([[1.5,30],[4,42],[9.5,74],[9.5,1500]].map(p=>new T.Vector2(...p)),48),new T.ShaderMaterial({side:T.DoubleSide,
  vertexShader:'varying vec3 n,p;void main(){vec4 q=modelViewMatrix*vec4(position,1.);p=q.xyz;n=normalMatrix*normal;gl_Position=projectionMatrix*q;}',
  fragmentShader:`varying vec3 n,p;void main(){float x=normalize(n).x;
   float v=.05+.62*exp(-pow((x+.12)/.24,2.))+.16*exp(-pow((x-.62)/.16,2.));
   gl_FragColor=vec4(vec3(.93,.94,1.)*v,1.);
   #include <colorspace_fragment>
  }`}));
 return m;
}
// The walkway up to the gate, in stripes, and the pale points at the picture's lower corners.
function walkway(){
 const g=new T.BufferGeometry(),y0=31,y1=8;
 g.setAttribute('position',new T.Float32BufferAttribute([-13,y0,54, 13,y0,54, -46,y1,150, 46,y1,150],3));
 g.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,0,1,1,1],2));g.setIndex([0,2,1,1,2,3]);
 const strip=new T.Mesh(g,new T.ShaderMaterial({side:T.DoubleSide,
  vertexShader:'varying float x,w;void main(){w=mix(13.,46.,uv.y);x=(uv.x*2.-1.)*w;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying float x,w;${HASH}
   void main(){float f=x/w*9.,s=hash(floor(f)+3.);vec3 c=mix(vec3(.035,.025,.12),vec3(.22,.2,.44),s*s);
    c*=.35+.65*smoothstep(0.,.14,fract(f));if(abs(x)<(w-13.)*.2)c=vec3(.36,.46,.45);
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
   }`}));
 const points=new T.BufferGeometry();
 points.setAttribute('position',new T.Float32BufferAttribute([-92,33,60, -150,6,92, -118,6,104, 92,33,60, 118,6,104, 150,6,92],3));
 const group=new T.Group();group.add(strip,new T.Mesh(points,new T.MeshBasicMaterial({color:0x7f8f88,side:T.DoubleSide,fog:false})));
 return group;
}

/** The burst as seen from below the mesa's rim: slivers and rings thrown up in a fan, falling back. */
class Burst{
 constructor(){
  this.group=new T.Group();
  this.group.add(this.mesa=mesa(170,170,130,{facets:420,dark:[.012,.007,.05],light:[.13,.12,.42]}));
  this.group.add(ribbon([0,-5,0],[0,700,0],.0075,{ahead:[.62,.62,.5],core:.75,solid:true}));
  for(const side of [-1,1])this.group.add(ribbon([side*62,0,60],[side*330,64,-20],.0036,{ahead:[.3,.01,.0],core:.6,solid:true}));
  this.slivers=new T.InstancedMesh(new T.BoxGeometry(2.3,8.5,.5),new T.MeshBasicMaterial({color:0xffffff,fog:false}),44);this.slivers.frustumCulled=false;
  this.flights=Array.from({length:44},(_,i)=>{
   const outer=i<18,n=outer?18:26,k=outer?i:i-18;
   return {theta:(k+.5*hash(i))/n*2*Math.PI,out:outer?178+20*hash(i+9):104+34*hash(i+9),up:outer?62+8*hash(i+3):40+14*hash(i+3),size:outer?1.15:.8,spin:(hash(i+5)-.5)*5,turn:hash(i+7)*6};
  });
  this.group.add(this.slivers);
  this.rings=[[.35,95,58,2.1],[2.5,80,44,2.6],[4.4,60,50,1.7]].map(([theta,out,up,size])=>{const m=new T.Mesh(new T.TorusGeometry(size,.28,6,28),new T.MeshBasicMaterial({color:0x3a1206,fog:false}));this.group.add(m);return {m,theta,out,up};});
  this.pale=new T.Color(0xcfe3dc);this.grey=new T.Color(0x5c5a78);this.colour=new T.Color();
 }
 update(t){
  const m=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler(),p=new T.Vector3(),s=new T.Vector3();
  const spread=1-Math.exp(-t*1.5),place=(f)=>p.set(Math.sin(f.theta)*f.out*spread,2+f.up*(1-Math.exp(-t*2.6))*1.25-3.4*Math.max(0,t-.7)**2*(f.up/50),Math.cos(f.theta)*f.out*spread*.8);
  this.flights.forEach((f,i)=>{place(f);q.setFromEuler(e.set(-.9*spread+f.spin*t*.5,f.theta,f.spin*t*.35));this.slivers.setMatrixAt(i,m.compose(p,q,s.setScalar(f.size*Math.max(0,Math.min(1,(3.6-t)*1.6)))));});
  this.slivers.instanceMatrix.needsUpdate=true;
  this.slivers.material.color.copy(this.colour.copy(this.pale).lerp(this.grey,Math.max(0,Math.min(1,(t-1.4)/.8))));
  for(const r of this.rings){place(r);r.m.position.copy(p);r.m.rotation.set(t*2.1+r.theta,t*1.3,0);}
 }
}

/** The world lighting up again: the beam blue, and sparks running out along the red lines, which turn blue behind them. */
class Dawn{
 constructor(){
  this.group=new T.Group();
  const height=105,x=330,z=-600;
  this.mesa=mesa(92,118,height+40,{facets:190,dark:[.001,.006,.02],light:[.008,.11,.2]});this.mesa.position.set(x,(height-40)/2,z);this.group.add(this.mesa);
  this.group.add(ribbon([x,height-2,z],[x,1400,z],.075,{ahead:[.01,.16,.8],core:.17}));
  for(const [bx,bz,w] of [[-560,-700,.007],[-190,-820,.009],[640,-1500,.005]])this.group.add(ribbon([bx,2,bz],[bx,1500,bz],w*2.6,{ahead:[.01,.09,.55],core:.16}));
  // Out from the rim: one climbing towards us at the left, a sheaf along the ground, two at the right.
  const ends=[[-620,265,-420],[-760,152,-480],[-800,128,-560],[-830,112,-640],[-860,98,-730],[-840,82,-800],[-780,70,-900],[1080,190,-520],[1100,130,-640]];
  this.lines=ends.map((end,i)=>{
   const start=new T.Vector3(x,height,z),to=new T.Vector3(...end),direction=to.clone().sub(start),length=direction.length();direction.normalize();start.addScaledVector(direction,80);
   const line=ribbon(start.toArray(),end,i===0||i===7?.017:.0125,{core:.26,strength:.85}),dot=spark();this.group.add(line,dot);
   return {line,dot,start,direction,length:length-80,late:.12*hash(i+2),seed:i};
  });
  const floor=new T.Mesh(new T.PlaneGeometry(9000,9000),new T.ShaderMaterial({
   vertexShader:'varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
   fragmentShader:`varying vec3 p;
    float h(vec2 q){return fract(sin(dot(q,vec2(12.98,78.23)))*43758.5);}
    float n(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
    void main(){vec2 q=p.xz*.06;float v=n(q)*.55+n(q*2.7)*.3+n(q*6.1)*.15,far=length(p.xz-cameraPosition.xz);
     gl_FragColor=vec4(vec3(.004,.1,.12)*smoothstep(.36,.75,v)*exp(-far/620.),1.);
     #include <colorspace_fragment>
    }`}));
  floor.rotation.x=-Math.PI/2;this.group.add(floor);
 }
 update(t,reducedMotion){
  const run=Math.max(0,t-.45);
  this.mesa.material.uniforms.lit.value=Math.max(0,Math.min(1.4,(run-.4)*.8));
  for(const {line,dot,start,direction,length,late,seed} of this.lines){
   const u=Math.max(0,run-late)/1.9,front=length*Math.min(1,u*(.55+.45*u)),on=u>0&&u<1;
   line.material.uniforms.front.value=u>0?front:0;
   dot.material.uniforms.at.value.copy(start).addScaledVector(direction,front);
   dot.material.uniforms.size.value=on?.072*(reducedMotion?.8:.55+.45*Math.abs(Math.sin(t*5.2+seed*.35)))*(seed===0||seed===7?1.15:.85):0;
   dot.visible=on;
  }
 }
}

export class FallStage{
 /** `parent` is the tower's root, `scale` its size. */
 constructor(parent,scale){
  this.group=new T.Group();this.group.name='MCP fall stage';this.group.scale.setScalar(1/scale);parent.add(this.group);
  this.close=new T.Group();this.close.add(walkway());this.pole=pole();
  this.web=web();this.web.position.y=26;
  this.burst=new Burst();this.dawn=new Dawn();
  this.group.add(this.close,this.pole,this.web,this.burst.group,this.dawn.group);
  this.group.traverse(o=>o.layers.set(FALL_LAYER));
 }
 /** `scene`: 'close', 'above', 'burst' or 'dawn'; `t`: seconds since that shot began. */
 update(scene,t,reducedMotion){
  this.close.visible=scene==='close';this.web.visible=scene==='above';this.pole.visible=scene==='close'||scene==='above';
  this.burst.group.visible=scene==='burst';this.dawn.group.visible=scene==='dawn';
  if(scene==='burst')this.burst.update(t);
  if(scene==='dawn')this.dawn.update(t,reducedMotion);
 }
}
