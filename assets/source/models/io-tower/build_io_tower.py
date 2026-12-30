# The film's I/O tower, built from measurements in three of its shots (NOTES.md). Run:
#   /Applications/Blender.app/Contents/MacOS/Blender -b -P build_io_tower.py [-- cameras.txt]
# Metres; in the GLB, Y is up and the open front faces +Z. The origin is on the ground, at the back of the trough.
import bpy,bmesh,math,os,sys
from mathutils import Vector,Matrix
HERE=os.path.dirname(os.path.abspath(__file__))
H=130.0          # height; the film gives only the proportions below, in heights
RX,RZ=1.089,1.229   # the trough: half an ellipse in plan, across and deep
ZB,LEAN=.384,.504   # the front edges: how far out at the ground, and how much farther at the top
FIN,WALL=.055,.085   # half the fin's thickness; the shell's
SHELF,SHELF_Z,SHELF_T=.52,.446,.022   # the shelf: its height, its straight edge, its thickness
u=lambda z:RX*math.sqrt(max(0,1-((RZ-min(z,RZ))/RZ)**2))
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
P=lambda x,y,z:(x*H,-z*H,y*H)      # to Blender's axes
def prism(name,a,b):
    """A solid between two outlines of as many points."""
    m=bmesh.new();va=[m.verts.new(P(*p)) for p in a];vb=[m.verts.new(P(*p)) for p in b]
    m.faces.new(va);m.faces.new(vb[::-1]);n=len(va)
    for i in range(n):m.faces.new((va[i],va[(i+1)%n],vb[(i+1)%n],vb[i]))
    bmesh.ops.recalc_face_normals(m,faces=m.faces);me=bpy.data.meshes.new(name);m.to_mesh(me);o=bpy.data.objects.new(name,me);scene.collection.objects.link(o);return o
def boolean(o,other,op):
    m=o.modifiers.new('b','BOOLEAN');m.object=other;m.operation=op;m.solver='EXACT'
    bpy.context.view_layer.objects.active=o;o.select_set(True);bpy.ops.object.modifier_apply(modifier='b');bpy.data.objects.remove(other)
N=48
curve=[(RX*math.sin(a),RZ-RZ*math.cos(a)) for a in (math.pi/2*(i/N) for i in range(-N,N+1))]
# A curved wall as thick everywhere, standing upright, its front cut off aslant.
outer=[((RX+WALL)*math.sin(a),RZ-(RZ+WALL)*math.cos(a)) for a in (math.pi/2*(i/N) for i in range(-N,N+1))]
tower=prism('IOTower',[(x,0,z) for x,z in outer],[(x,1,z) for x,z in outer])
boolean(tower,prism('trough',[(x,-.1,z) for x,z in curve+[(RX,RZ+1),(-RX,RZ+1)]],[(x,1.1,z) for x,z in curve+[(RX,RZ+1),(-RX,RZ+1)]]),'DIFFERENCE')
boolean(tower,prism('fin',[(-FIN,y,z) for z,y in ((-WALL/2,0),(RZ,0),(RZ,1),(-WALL/2,1))],[(FIN,y,z) for z,y in ((-WALL/2,0),(RZ,0),(RZ,1),(-WALL/2,1))]),'UNION')
cut=[(ZB-LEAN*.2,-.2),(3,-.2),(3,1.2),(ZB+LEAN*1.2,1.2)]
boolean(tower,prism('front',[(-3,y,z) for z,y in cut],[(3,y,z) for z,y in cut]),'DIFFERENCE')
half=[(x*1.004,z-.004) for x,z in curve if z<SHELF_Z];x=u(SHELF_Z)*1.004;half=[(-x,SHELF_Z)]+half+[(x,SHELF_Z)]
boolean(tower,prism('shelf',[(x,SHELF-SHELF_T,z) for x,z in half],[(x,SHELF,z) for x,z in half]),'UNION')
m=bmesh.new();m.from_mesh(tower.data);bmesh.ops.remove_doubles(m,verts=m.verts,dist=.002*H/130)
bmesh.ops.dissolve_limit(m,angle_limit=.002,verts=m.verts,edges=m.edges);bmesh.ops.triangulate(m,faces=m.faces);bmesh.ops.recalc_face_normals(m,faces=m.faces)
bad=[e for e in m.edges if len(e.link_faces)!=2]
# The lines the film draws: real corners.
lines=[(e.verts[0].co.copy(),e.verts[1].co.copy()) for e in m.edges if len(e.link_faces)==2 and e.calc_face_angle(0)>math.radians(25)]
m.to_mesh(tower.data);print('TRIANGLES',len(m.faces),'OPEN EDGES',len(bad),'LINES',len(lines),'SIZE',[round(d,1) for d in tower.dimensions]);m.free()
def material(name,color,emit=0):
    k=bpy.data.materials.new(name);k.use_nodes=True;b=k.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(*color,1);b.inputs['Roughness'].default_value=1
    if emit:b.inputs['Emission Color'].default_value=(*color,1);b.inputs['Emission Strength'].default_value=emit
    return k
tower.data.materials.clear();tower.data.materials.append(material('Tower',(.10,.16,.24)))
me=bpy.data.meshes.new('IOTowerEdges');me.from_pydata([v for l in lines for v in l],[(2*i,2*i+1) for i in range(len(lines))],[]);edges=bpy.data.objects.new('IOTowerEdges',me);scene.collection.objects.link(edges)
# The beam: from the foot of the fin's front edge, along it, and on.
off=.018;a=Vector(P(0,0,ZB+off));b=Vector(P(0,5,ZB+LEAN*5+off));d=b-a
bpy.ops.mesh.primitive_cylinder_add(vertices=16,radius=.009*H,depth=d.length,location=(a+b)/2,rotation=d.to_track_quat('Z','Y').to_euler());beam=bpy.context.object;beam.name='IOBeam';beam.data.materials.append(material('Beam',(.12,.45,1),6))
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=os.path.join(HERE,'io_tower.glb'),export_format='GLB',use_selection=True,export_yup=True,export_apply=True)
print('GLB',os.path.getsize(os.path.join(HERE,'io_tower.glb')))

# Pictures: from the film's cameras, and two more.
if '--' not in sys.argv:sys.exit()
c=eval(open(sys.argv[sys.argv.index('--')+1]).read())
for i,l in enumerate(lines):pass
cu=bpy.data.curves.new('ink','CURVE');cu.dimensions='3D';cu.bevel_depth=.0016*H
for p,q in lines:
    s=cu.splines.new('POLY');s.points.add(1);s.points[0].co=(*p,1);s.points[1].co=(*q,1)
ink=bpy.data.objects.new('ink',cu);cu.materials.append(material('Ink',(.35,.42,.75),1));scene.collection.objects.link(ink);edges.hide_render=True
w=bpy.data.worlds.new('w');scene.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.02,.02,.03,1)
sun=bpy.data.objects.new('sun',bpy.data.lights.new('sun','SUN'));scene.collection.objects.link(sun);sun.data.energy=4;sun.data.use_shadow=False
for e in ('BLENDER_EEVEE_NEXT','BLENDER_EEVEE'):
    try:scene.render.engine=e;break
    except TypeError:pass
scene.view_settings.view_transform='Standard'
cam=bpy.data.objects.new('cam',bpy.data.cameras.new('cam'));scene.collection.objects.link(cam);scene.camera=cam;cam.data.clip_end=1e5
def shoot(name,right,fwd,at,f,x0,y0,W,HH,light):
    R=Vector(P(*right))/H;F=Vector(P(*fwd))/H;U=R.cross(F)
    cam.matrix_world=Matrix.Translation(Vector(P(*at)))@Matrix((R,U,-F)).transposed().to_4x4()
    cam.data.sensor_width=36;cam.data.lens=36*f/W;cam.data.sensor_fit='HORIZONTAL';cam.data.shift_x=(W/2-x0)/W;cam.data.shift_y=(y0-HH/2)/W
    scene.render.resolution_x=int(W);scene.render.resolution_y=int(HH);sun.rotation_euler=(-Vector(P(*light))).to_track_quat('-Z','Y').to_euler()
    scene.render.filepath=os.path.join(HERE,'renders',name+'.png');bpy.ops.render.render(write_still=True)
def fitted(name,v,x0,y0,W,HH,light):
    yaw,lf,cx,cy,cz=v;co,si=math.cos(yaw),math.sin(yaw);r=(co,0,-si);f=(-si,0,-co);d=math.exp(cz)
    shoot(name,r,f,tuple(-cx*r[i]-d*f[i]+(cy if i==1 else 0) for i in range(3)),math.exp(lf),x0,y0,W,HH,light)
fitted('canyon',c[0:5],820,1290,1500,1190,(.2,.3,1))
fitted('side',c[5:10],1174,885,1500,1066,(-.7,.4,.6))
fitted('arena',c[10:15],c[15]*1000-1842,625/.786,921,1081,(-.5,.4,.8))
def look(name,at,to,f,light):
    F=(Vector(to)-Vector(at)).normalized();R=F.cross(Vector((0,1,0))).normalized();shoot(name,tuple(R),tuple(F),at,f,700,500,1400,1000,light)
look('front-right',(2.6,1.0,3.6),(0,.45,.3),1600,(.4,.5,1))
look('above',(-1.2,3.6,2.6),(0,.4,.35),1500,(.4,.8,1))
