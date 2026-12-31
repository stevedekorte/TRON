# The film's I/O tower, fitted to its canyon shot (NOTES.md; the same measurements as src/experiments/io-tower-model.js). Run:
#   /Applications/Blender.app/Contents/MacOS/Blender -b -P build_io_tower.py [-- pictures]
# Metres; in the GLB, Y is up and the open front faces +Z. The origin is on the ground, at the back of the trough.
import bpy,bmesh,math,os,sys
from mathutils import Vector,Matrix
HERE=os.path.dirname(os.path.abspath(__file__))
H=142.0          # the unit, the trough's radius at the top, in metres; the film gives only proportions
TOP=1.2          # height; at least 1.11 shows in the canyon
FLARE,WALL,FIN=.261,.0909,.052   # how much wider the trough is, a unit higher; the shell's thickness; half the fin's
FRONT,LEAN=.7227,.4369           # the shell's front edges at the top: how far out, and how much farther a unit higher
FIN_FRONT,FIN_LEAN=.7066,.5176   # the fin's
SHELF,SHELF_Z,SHELF_T=TOP-.3479,.4482,.007   # the shelf: its height, its straight edge, its thickness
BEAM,BEAM_LEAN=FIN_FRONT+.016,FIN_LEAN   # the beam, just before the fin's front edge and parallel to it
R=lambda y:1+FLARE*(y-TOP)       # the trough's radius at a height, and how far its middle is from its upright back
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
arc=lambda y,more=0,by=1:[((R(y)+more)*by*math.sin(a),R(y)-(R(y)+more)*by*math.cos(a)) for a in (math.pi/2*(i/N) for i in range(-N,N+1))]
at=lambda y,o:[(x,y,z) for x,z in o]
def inside(y):return at(y,arc(y)+[(R(y),3),(-R(y),3)])
tower=prism('IOTower',at(0,arc(0,WALL)),at(TOP,arc(TOP,WALL)))
boolean(tower,prism('trough',inside(-.1),inside(TOP+.1)),'DIFFERENCE')
front=lambda y:FRONT+LEAN*(y-TOP)
cut=[(front(-.2),-.2),(3,-.2),(3,TOP+.2),(front(TOP+.2),TOP+.2)]
boolean(tower,prism('front',[(-3,y,z) for z,y in cut],[(3,y,z) for z,y in cut]),'DIFFERENCE')
fin=[(-WALL/2,0),(FIN_FRONT-FIN_LEAN*TOP,0),(FIN_FRONT,TOP),(-WALL/2,TOP)]
boolean(tower,prism('fin',[(-FIN,y,z) for z,y in fin],[(FIN,y,z) for z,y in fin]),'UNION')
def ledge(y):
    c=R(SHELF);k=(c-SHELF_Z)/c;a=math.acos(k);return [(1.004*c*math.sin(a*i/N),y,c-1.004*c*math.cos(a*i/N)) for i in range(-N,N+1)]
boolean(tower,prism('shelf',ledge(SHELF-SHELF_T),ledge(SHELF)),'UNION')
m=bmesh.new();m.from_mesh(tower.data);bmesh.ops.remove_doubles(m,verts=m.verts,dist=.002)
bmesh.ops.dissolve_limit(m,angle_limit=.002,verts=m.verts,edges=m.edges);bmesh.ops.triangulate(m,faces=m.faces);bmesh.ops.recalc_face_normals(m,faces=m.faces)
bad=[e for e in m.edges if len(e.link_faces)!=2]
# The lines the film draws: real corners.
lines=[(e.verts[0].co.copy(),e.verts[1].co.copy()) for e in m.edges if len(e.link_faces)==2 and e.calc_face_angle(0)>math.radians(25)]
m.to_mesh(tower.data);print('TRIANGLES',len(m.faces),'OPEN EDGES',len(bad),'LINES',len(lines),'SIZE',[round(d,1) for d in tower.dimensions]);m.free()
def material(name,color,emit=0):
    k=bpy.data.materials.new(name);k.use_nodes=True;b=k.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(*color,1);b.inputs['Roughness'].default_value=1
    if emit:b.inputs['Emission Color'].default_value=(*color,1);b.inputs['Emission Strength'].default_value=emit
    return k
# Flat colours that need no light, measured in the arena still (0:42:29), as in src/experiments/io-tower.js.
def flat(name,hexa):
    k=material(name,(0,0,0));b=k.node_tree.nodes['Principled BSDF'];c=[int(hexa[i:i+2],16)/255 for i in (0,2,4)]
    b.inputs['Emission Color'].default_value=(*[v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in c],1);b.inputs['Emission Strength'].default_value=1
    b.inputs['Specular IOR Level'].default_value=0;return k
tower.data.materials.clear()
for name,c in (('Inside','5d777e'),('Fin','32454f'),('Dark','171717'),('Under','161a1c'),('ShelfEdge','5a6974')):tower.data.materials.append(flat(name,c))
def face(f):
    x,y,z=f.center.x/H,f.center.z/H,-f.center.y/H;nx,ny,nz=f.normal.x,f.normal.z,-f.normal.y
    if ny>.99:return 0
    if ny<-.99:return 3
    if ny<-.3 and nz>.8:return 2                                    # the slanting fronts
    if abs(nx)>.999 and abs(x)<FIN+.001:return 1
    if nz>.999 and SHELF-SHELF_T-.001<y<SHELF+.001:return 4
    return 0 if nx*x+nz*(z-R(y))<0 else 2                           # the trough, or the shell's outside
for f in tower.data.polygons:f.material_index=face(f)
print('FACES',[sum(f.material_index==i for f in tower.data.polygons) for i in range(5)])
me=bpy.data.meshes.new('IOTowerEdges');me.from_pydata([v for l in lines for v in l],[(2*i,2*i+1) for i in range(len(lines))],[]);edges=bpy.data.objects.new('IOTowerEdges',me);scene.collection.objects.link(edges)
# The beam: from the foot of the fin's front edge, along it, and on.
a=Vector(P(0,0,BEAM-BEAM_LEAN*TOP));b=Vector(P(0,6,BEAM+BEAM_LEAN*(6-TOP)));d=b-a
bpy.ops.mesh.primitive_cylinder_add(vertices=16,radius=.0085*H,depth=d.length,location=(a+b)/2,rotation=d.to_track_quat('Z','Y').to_euler());beam=bpy.context.object;beam.name='IOBeam';beam.data.materials.append(flat('Beam','ff2524'))
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=os.path.join(HERE,'io_tower.glb'),export_format='GLB',use_selection=True,export_yup=True,export_apply=True)
print('GLB',os.path.getsize(os.path.join(HERE,'io_tower.glb')))

# Pictures: from the film's camera in the canyon, and two more.
if '--' not in sys.argv:sys.exit()
cu=bpy.data.curves.new('ink','CURVE');cu.dimensions='3D';cu.bevel_depth=.0016*H
for p,q in lines:
    s=cu.splines.new('POLY');s.points.add(1);s.points[0].co=(*p,1);s.points[1].co=(*q,1)
ink=bpy.data.objects.new('ink',cu);cu.materials.append(flat('Ink','32454f'));scene.collection.objects.link(ink);edges.hide_render=True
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
# The canyon's camera, fitted: its tilt, turn and the tower's; the tower's top from it; focal length and vanishing centre in pixels.
def canyon(turn,at,pitch,yaw,f,x0,y0,W,HH):
    back=lambda v:(math.cos(turn)*v[0]-math.sin(turn)*v[2],v[1],math.sin(turn)*v[0]+math.cos(turn)*v[2])
    F=(-math.sin(yaw)*math.cos(pitch),math.sin(pitch),-math.cos(yaw)*math.cos(pitch));Q=(math.cos(yaw),0,-math.sin(yaw));e=back([-v for v in at])
    shoot('canyon',back(Q),back(F),(e[0],e[1]+TOP,e[2]),f,x0,y0,W,HH,(.2,.3,1))
canyon(.7981,(-.6467,1.1832,-5.7774),.13552,.01724,4141.3,875.5,648.7,1500,1190)
def look(name,at,to,f,light):
    F=(Vector(to)-Vector(at)).normalized();R=F.cross(Vector((0,1,0))).normalized();shoot(name,tuple(R),tuple(F),at,f,700,500,1400,1000,light)
look('front-right',(2.6,1.2,3.6),(0,.55,.3),1500,(.4,.5,1))
look('above',(-1.2,3.6,2.6),(0,.5,.35),1400,(.4,.8,1))
