"""Build the escape route, export its reusable meshes and render the study views.
Run with Blender 4.2 -b --factory-startup -P build_canyon.py
Optional: append -- 2776 2787 plan to render only those views, or -- glb for no views.
"""
import bpy
import json
import math
import struct
import sys
from collections import OrderedDict
from pathlib import Path
from mathutils import Vector, Matrix

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "renders"
OUT.mkdir(exist_ok=True)
ARGS = set(sys.argv[sys.argv.index("--")+1:]) if "--" in sys.argv else set()
for obj in list(bpy.data.objects):
    bpy.data.objects.remove(obj,do_unlink=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
# Survey coordinates in metres. (0,0,0) is the small shoulder on the cliff.
# The arena gate is at (46,390,0). Rotate to game coordinates at export.
GATE = (46,390,0)
W,T,F,G,N,S = ("Canyon_"+s for s in ("Wall","Top","Floor","GridFloor","Notch","Stripe"))
PALETTE = OrderedDict([(W,"090810"),(T,"212c39"),(F,"1b2531"),(G,"090813"),(N,"010103"),(S,"141f29")])
def linear(rgb):
    def f(char):
        c = int(char,16)/255
        return c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4
    return tuple(f(rgb[i:i+2]) for i in (0,2,4))

def rect(x0,y0,x1,y1):
    return [(x0,y0),(x1,y0),(x1,y1),(x0,y1)]
def at(r,z):
    return [(x,y,z) for x,y in r]

class Part:
    """Each face is an outline. Only the exported index buffers need triangles."""
    def __init__(self,name):
        self.name = name
        self.faces = []
        self.mesh = None
    def face(self,points,material=W):
        self.faces.append((material,points))
    def cap(self,poly,z=0,mat=T):
        self.face(at(poly,z),mat)
    def side(self,a,b,bottom,top,mat=W):
        self.face(at([a,b],bottom)+at([b,a],top),mat)
    def sides(self,ring,lo,hi,mat=W,skip=()):
        for i,p in enumerate(ring):
            if i not in skip:
                self.side(p,ring[(i+1)%len(ring)],lo,hi,mat)
    def block(self,poly,top,base=0,skip=(),mat=W,roof=T):
        self.sides(poly,base,top,mat,skip)
        self.cap(poly,top,roof)
    def box(self,x0,y0,x1,y1,top,**kw):
        self.block(rect(x0,y0,x1,y1),top,**kw)
    def well(self,poly):
        # Holes in the deck have four real returns and a dark bottom.
        self.sides(poly[::-1],-6,0,N)
        self.cap(poly,-6,N)
    def make(self):
        if self.mesh is None:
            self.materials = list(dict.fromkeys(m for m,p in self.faces))
            verts = {}
            loops = [[verts.setdefault(tuple(pt),len(verts)) for pt in poly] for m,poly in self.faces]
            me = bpy.data.meshes.new(self.name)
            me.from_pydata(list(verts),[],loops)
            assert not me.validate(), self.name
            me.update()
            for face,(mat,_) in zip(me.polygons,self.faces):
                face.material_index = self.materials.index(mat)
                face.use_smooth = False
                assert face.area > .00001, self.name
            me.calc_loop_triangles()
            self.mesh = me
        return self.mesh

groups = OrderedDict()
def space(name):
    p = Part("Canyon_"+name)
    groups[p] = []
    return p
def place(parent,p,x,y,z=0,reverse=False):
    groups[parent].append((p,(x,y,z),reverse))

def paired_walls(parent,low,high,start,stop,thickness,height):
    piece = Part(parent.name+"_Wall")
    piece.box(0,0,thickness,stop-start,height)
    place(parent,piece,low-thickness,start)
    place(parent,piece,high,start)

# 2690–2709. The gate is open. There are no collision strips down the lane.
corr = space("Corridor")
corr.cap(rect(38,294,54,390),mat=F)
paired_walls(corr,38,54,294,390,4,34)
# 2744–59. Flared staging area, crossing and very tall straight cut.
tank = space("TankCanyon")
for a,b,mat in [(134,255,F),(255,268,S),(268,294,F)]:
    tank.cap(rect(30,a,62,b),mat=mat)
paired_walls(tank,30,62,134,294,5,62)
jamb = Part('Canyon_Jamb')
jamb.box(0,0,8,23,36,skip=(3,))
place(tank,jamb,30,232)
place(tank,jamb,62,255,reverse=True)
# One projecting course on the left when seen looking back down the canyon.
tank.box(30,134,33,232,16,base=11,skip=(3,))
tank.cap(rect(30,134,33,232)[::-1],11,W)
pier = Part("Canyon_Pier")
pier.box(0,0,1.5,2,57,skip=(3,))
split = Part("Canyon_SplitPier")
split.sides(rect(0,0,1.5,2),0,11,skip=(3,))
split.box(0,0,1.5,2,57,base=16,skip=(3,))
for y in range(140,231,14):
    place(tank,split,30,y)
    place(tank,pier,62,y+2,reverse=True)
# 2766–74. Open court, blunt projecting end and the staggered foot of the wall.
court = space("Approach")
court.cap(rect(12,36,70,134),mat=F)
paired_walls(court,12,70,39,134,3,46)
court.box(12,134,25,137,46)
court.box(67,134,70,137,46)
court.block([(36,70),(56,70),(56,92),(54,92),(54,94),(52,94),
             (52,95),(50,95),(50,96),(38,96),(38,97),(37,97),(37,94),(36,94)],52)
for y in (47,63,79,95,111):
    place(court,pier,12,y)
    place(court,pier,70,y+2,reverse=True)

# 2776–97. Stepped L in plan, with a triangular secondary shelf at -8.5.
deck = space("Plateau")
A,B,C,D = (0,0),(13.5,-20),(35.5,-20),(35.5,0)
E,Q = (-3,0),(2.16,-3.2)
deck.side((-60,0),E,-25,0)
deck.side(E,A,-8.5,0)
deck.side(A,Q,-8.5,0)
deck.side(Q,B,-25,0)
deck.side(E,Q,-25,-8.5)
deck.cap([E,Q,A],-8.5)
for a,b in [(B,C),(C,D),(D,(120,0)),((120,0),(120,36))]:
    deck.side(a,b,-25,0)
deck.side((-60,24),(-60,0),-25,0)
deck.box(-60,36,20,39,48)
deck.box(42,36,120,39,48)
# Lay two courses of slots. One bay is solid for the crossing, in the
# part of the row obscured by the vehicle in 2787. Clear span is 12.6.
slot = Part("Canyon_Slot")
slot.well(rect(-1.7,0,1.7,14))
left = [3.25-8*i for i in reversed(range(8))]
right = [22+8*i for i in range(12) if i!=1]
for x in left+right:
    place(deck,slot,x,7.5)
# Keep the continuous banks single polygons. Split the deck between holes,
# leaving no hidden fill plane across their mouths.
# The rhombus interrupts the cadence and extends beyond both ends of the row.
# Split the two banks at the points of the diamond rather than overlay it.
h0,h1,h2,h3 = (13.25,1),(15.75,15),(13.25,23),(10.75,9)
def cut(a,b,y):
    return (a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]),y)
bl,br,tl,tr = cut(h0,h3,7.5),cut(h0,h1,7.5),cut(h3,h2,21.5),cut(h1,h2,21.5)
deck.cap([(-60,0),A,B,C,D,(120,0),(120,7.5),br,h0,bl,(-60,7.5)])
deck.cap([(-60,21.5),tl,h2,tr,(120,21.5),(120,36),(-60,36)])
for row in (left,right):
    for a,b in zip(row,row[1:]):
        deck.cap(rect(a+1.7,7.5,b-1.7,21.5))
deck.cap(rect(-60,7.5,left[0]-1.7,21.5))
deck.cap(rect(right[-1]+1.7,7.5,120,21.5))
deck.cap([(left[-1]+1.7,7.5),bl,h3,tl,(left[-1]+1.7,21.5)])
deck.cap([br,(right[0]-1.7,7.5),(right[0]-1.7,21.5),tr,h1])
deck.well([h0,h1,h2,h3])

# The grid is just a material on a continuous lower bed. The dark aprons
# below the side wings leave the line of the grid visible behind the point.
basin = space("GridFloor")
I = (13.5*13/20,-13)
basin.cap([(-60,-40),(168,-40),(168,-13),(35.5,-13),C,B,I,(-60,-13)],-25,G)
basin.cap([(-60,-13),I,Q,E,(-60,0)],-25,W)
basin.cap(rect(35.5,-13,120,0),-25,W)
basin.box(-60,-44,168,-40,48,base=-25)
basin.box(168,-40,172,-13,22,base=-25)
basin.box(120,-13,168,-9,22,base=-25)
basin.box(-64,-40,-60,0,22,base=-25)

# 2803–16. Square outside corner with 12 m clear on both arms.
ledge = space("Ledge")
ledge.cap([(-280,24),(-60,24),(-60,36),(-268,36),(-268,240),(-280,240)],mat=F)
ledge.side((-280,24),(-60,24),-48,0)
ledge.side((-280,240),(-280,24),-48,0)
ledge.block([(-268,36),(-60,36),(-60,39),(-265,39),(-265,240),(-268,240)],60,skip=(1,4))
# 2817. A sloping shoulder, with a full-height, clear road in front of it.
turn = space("SlopedBlock")
turn.cap(rect(-318,240,-268,260),mat=F)
turn.side((-318,240),(-280,240),-48,0)
turn.box(-268,240,-265,260,60,skip=(0,))
turn.box(-318,260,-265,264,26,skip=(3,))
foot = rect(-309,254,-297.75,260)
crown = rect(-307.75,255,-299.75,260)
turn.cap(crown,5)
for i in (0,1,3):
    j=(i+1)%4
    turn.face(at([foot[i],foot[j]],0)+at([crown[j],crown[i]],5))
# 2820–22. A single facade. Paired marks are entirely shader driven.
end = space("LongWall")
end.cap(rect(-462,240,-318,260),mat=F)
end.side((-462,240),(-318,240),-48,0)
end.box(-462,260,-318,264,26,skip=(1,))

# Small direct glTF writer: identical parts share mesh indices, even across
# spaces. Generate only POSITION, NORMAL and 16-bit triangle index buffers.
def game(p):
    return (-p[0],p[2],p[1])
def export():
    buf = bytearray()
    doc = dict(asset=dict(version="2.0",generator="Canyon / Blender 4.2"),
               scene=0,scenes=[dict(name="Canyon",nodes=[])],buffers=[],
               nodes=[],meshes=[],materials=[],accessors=[],bufferViews=[])
    def add(key,value):
        doc[key].append(value)
        return len(doc[key])-1
    def align():
        buf.extend(bytes(-len(buf)%4))
    def accessor(values,position=False,index=False):
        align()
        off = len(buf)
        if index:
            buf.extend(struct.pack("<%dH"%len(values),*values))
        else:
            for p in values:
                buf.extend(struct.pack("<3f",*p))
        view = add("bufferViews",dict(buffer=0,byteOffset=off,byteLength=len(buf)-off,
                                     target=34963 if index else 34962))
        acc = dict(bufferView=view,componentType=5123 if index else 5126,
                   count=len(values),type="SCALAR" if index else "VEC3")
        if position:
            acc.update(min=list(map(min,zip(*values))),max=list(map(max,zip(*values))))
        return add("accessors",acc)
    for name,color in PALETTE.items():
        item = dict(name=name,pbrMetallicRoughness=dict(
            baseColorFactor=[*linear(color),1],roughnessFactor=1,metallicFactor=0))
        if name==S:
            item["emissiveFactor"] = [.025,.038,.05]
            item["extras"] = dict(pattern="crossing",pitchMeters=4)
        if name==G:
            item["extras"] = dict(pattern="square grid",pitchMeters=4)
        add("materials",item)
    cache = {}
    def geom(p):
        if p in cache:
            return cache[p]
        me = p.make()
        prims = []
        for mi,mat in enumerate(p.materials):
            lookup,idx = {},[]
            for tri in me.loop_triangles:
                if tri.material_index!=mi:
                    continue
                n = game(me.polygons[tri.polygon_index].normal)
                assert abs(Vector(n).length-1)<1e-5
                for vi in tri.vertices:
                    pos = game(me.vertices[vi].co)
                    idx.append(lookup.setdefault((pos,n),len(lookup)))
            pos,norm = zip(*lookup)
            attrs = dict(POSITION=accessor(pos,True),NORMAL=accessor(norm))
            prims.append(dict(attributes=attrs,indices=accessor(idx,index=True),
                              material=list(PALETTE).index(mat)))
        cache[p]=add("meshes",dict(name=p.name,primitives=prims))
        return cache[p]
    count=0
    for p,children in groups.items():
        node = dict(name=p.name,mesh=geom(p),translation=game([-a for a in GATE]))
        doc["scenes"][0]["nodes"].append(add("nodes",node))
        if p==end:
            node["extras"]=dict(pattern="paired slashes",pitchMeters=6.3,
                                bandBottom=1.12,bandTop=5.92)
        n = len(p.mesh.loop_triangles)
        for i,(piece,offset,reverse) in enumerate(children):
            child = dict(name="%s_%s_%02d"%(p.name,piece.name.split("_")[-1],i+1),mesh=geom(piece),translation=game(offset))
            if reverse:
                child["rotation"]=[0,1,0,0]
            node.setdefault("children",[]).append(add("nodes",child))
            n+=len(piece.mesh.loop_triangles)
        print(p.name,len(p.mesh.loop_triangles),"+",n-len(p.mesh.loop_triangles),"=",n,flush=True)
        count+=n
    assert count<5000
    print(count,"triangles placed,",sum(len(p.mesh.loop_triangles) for p in cache),"unique",flush=True)
    align()
    doc["buffers"]=[dict(byteLength=len(buf))]
    meta=json.dumps(doc,separators=(",",":"),allow_nan=False).encode()
    meta+=b" "*(-len(meta)%4)
    with (ROOT/"canyon.glb").open("wb") as out:
        out.write(struct.pack("<4sIII4s",b"glTF",2,28+len(meta)+len(buf),len(meta),b"JSON"))
        out.write(meta)
        out.write(struct.pack("<I4s",len(buf),b"BIN\0"))
        out.write(buf)

export()

# Everything below this point is the EEVEE study, never exported.
# Thin lines come from face distances, so long quads don't get diagonals.
def edge_distances(me):
    if me.attributes.get("border"):
        return
    d=me.attributes.new("border","FLOAT_COLOR","CORNER")
    for f in me.polygons:
        ids=f.loop_indices
        v=[me.vertices[me.loops[i].vertex_index].co for i in ids]
        for i,p in zip(ids,v):
            edge=[1e3]*4
            if len(v)<=4:
                for j,b in enumerate(v):
                    a=v[j-1]
                    edge[j]=(p-a).cross((b-a).normalized()).length
            # There is no crease where the small cliff step meets a
            # coplanar face. Suppress those artificial seams in the ink.
            if me.name=="Canyon_Plateau" and len(v)==4 and max(a.z for a in v)==0:
                for j,b in enumerate(v):
                    a=v[j-1]
                    if a.xy==b.xy and (abs(a.x+3)<.001 or abs(a.x-2.16)<.001):
                        if max(a.z,b.z)==0:
                            edge[j]=1e3
            d.data[i].color=edge

def node(typ,**opts):
    o=nt.nodes.new("ShaderNode"+typ)
    for k,v in opts.items():
        setattr(o,k,v)
    return o
def feed(o,i,value):
    if isinstance(value,bpy.types.NodeSocket):
        nt.links.new(value,o.inputs[i])
    else:
        o.inputs[i].default_value=value
def op(typ,*values):
    n=node("Math",operation=typ)
    for i,a in enumerate(values):
        feed(n,i,a)
    return n.outputs[0]
def plus(a,b): return op("ADD",a,b)
def sub(a,b): return op("SUBTRACT",a,b)
def mul(a,b): return op("MULTIPLY",a,b)
def lo(a,b): return op("MINIMUM",a,b)
def hi(a,b): return op("MAXIMUM",a,b)
def lt(a,b): return op("LESS_THAN",a,b)
def absolute(a): return op("ABSOLUTE",a)
def sq(a): return mul(a,a)
def band(a,start,stop): return mul(lt(start,a),lt(a,stop))
def repeat(a,pitch): return sub(op("FLOORED_MODULO",plus(a,pitch/2),pitch),pitch/2)
def mix(f,c0,c1):
    s=node("MixRGB")
    for i,c in enumerate((f,c0,c1)):
        feed(s,i,(*linear(c),1) if isinstance(c,str) else c)
    return s.outputs[0]
def xyz(s):
    n=node("SeparateXYZ")
    feed(n,0,s)
    return n.outputs[:3]
def begin(name):
    global nt
    mat=bpy.data.materials.new(name)
    mat.use_nodes=True
    nt=mat.node_tree
    nt.nodes.clear()
    return mat
def finish(mat,c,intensity=1.0):
    e=node("Emission")
    feed(e,0,(*linear(c),1) if isinstance(c,str) else c)
    feed(e,1,intensity)
    feed(node("OutputMaterial"),0,e.outputs[0])
    return mat
def solid(c):
    return finish(begin(c),c)
def edge():
    a=node("Attribute",attribute_name="border")
    i,j,k=xyz(a.outputs["Color"])
    return lo(lo(i,j),lo(k,a.outputs["Alpha"]))
def shading(key):
    mat=begin(key)
    geo=node("NewGeometry")
    x,y,z=xyz(geo.outputs["Position"])
    nx,ny,nz=xyz(geo.outputs["Normal"])
    u,v,_=xyz(node("TexCoord").outputs["Window"])
    distance=node("CameraData").outputs["View Z Depth"]
    falloff=hi(.24,sub(1.08,plus(mul(1.65,sq(sub(u,.56))),mul(.8,sq(sub(v,.42))))))
    outline=lt(edge(),mul(distance,.00067))
    if key==W:
        c=mix(plus(.5,mul(.47,ny)),"030306","07060c")
        c=mix(outline,c,"22202f")
        flutes=mul(lt(y,-39.9),lt(absolute(repeat(x,4)),.047))
        c=mix(flutes,c,"141423")
    elif key=="crosswall":
        front=lt(.9,ny)
        dx=absolute(sub(x,58))
        dz=absolute(sub(z,2.93))
        light=mul(lt(dx,1.42),lt(dz,.06))
        light=mul(light,lt(absolute(repeat(x,.29)),.127))
        glow=op("EXPONENT",mul(-4,plus(sq(dz),sq(hi(0,sub(dx,1.05))))))
        c=mix(front,"06070d",mix(plus(light,mul(.1,glow)),"17242d","bcd5eb"))
    elif key=="marked":
        # A pair of broken strokes crosses each edge of the broad blue band.
        d=repeat(plus(x,398),6.3)
        body=band(z,1.12,5.92)
        k=sub(z,hi(1.12,lo(z,5.92)))
        drift=sub(d,mul(.84,k))
        pair=absolute(sub(absolute(drift),.23))
        ends=lo(absolute(sub(z,1.12)),absolute(sub(z,5.92)))
        tick=band(ends,0,.53)
        stroke=mul(tick,lt(pair,.076))
        rim=mul(tick,band(pair,.076,.087))
        c=mix(body,"030305","223a41")
        c=mix(stroke,c,"1c313b")
        c=mix(hi(rim,lt(ends,.009)),c,"43515c")
        # Oblique header at the top of the shot.
        r=sub(z,mul(sub(x,-387.6),.5))
        c=mix(mul(lt(6.3,z),band(r,6.55,7.03)),c,"1d333d")
    elif key==T:
        c=mix(lt(nz,0),"1d2734","111825")
    elif key=="shelf":
        c=mix(lo(1,hi(0,mul(.0105,sub(distance,146)))),"1f2b35","0b0914")
    elif key=="turn":
        c=mix(hi(mul(band(y,259.99,260.01),lt(ny,-.9)),lt(-268.01,x)),"07060c","202f39")
        c=mix(outline,c,"201e28")
        c=mix(mul(lt(-268.01,x),band(plus(sub(y,260),mul(.34,z)),-.6,.2)),c,"080810")
    elif key=="teal":
        c="223940"
    elif key==N:
        c="010102"
    elif key==G:
        grid=lo(absolute(repeat(x,4)),absolute(repeat(y,4)))
        c=mix(lt(grid,.086),"050409","302f3d")
    elif key==S:
        path=sub(y,mul(.46,hi(-1.8,lo(1.8,sub(x,52.5)))))
        path=sub(path,mul(.54,hi(0,sub(50.7,x))))
        on=mul(band(path,256,267),band(x,42,61))
        c=mix(mul(on,lt(absolute(repeat(sub(path,261),4)),.106)),"131d26","d6e0ec")
    elif key=="entry":
        c=mix(lt(absolute(sub(x,42)),.46),"293448","101322")
    elif key.startswith("box"):
        side,top,bright=key[3:].split("/")
        c=mix(plus(.5,mul(.46,nx)),side,bright)
        c=mix(lt(.8,nz),c,top)
        c=mix(outline,c,bright)
    else:
        c="1b2531"
    return finish(mat,c,falloff)

# One film material for each distinct shader treatment.
film={}
def attach(part,offset=(0,0,0),reverse=False):
    me=part.make()
    if not me.materials:
        edge_distances(me)
        for m in part.materials:
            style={(end,W):"marked",(end,F):"teal",(turn,F):"teal",(turn,W):"turn",
                   (ledge,F):"shelf",(jamb,W):"crosswall",(corr,F):"entry"}.get((part,m),m)
            if style not in film:
                film[style]=shading(style)
            me.materials.append(film[style])
    obj=bpy.data.objects.new(part.name,me)
    scene.collection.objects.link(obj)
    obj.location=offset
    if reverse:
        obj.rotation_euler.z=math.pi
    return obj

if ARGS != {"glb"}:
    for p,instances in groups.items():
        attach(p)
        for piece,offset,reverse in instances:
            attach(piece,offset,reverse)

scene.render.engine="BLENDER_EEVEE_NEXT"
scene.eevee.taa_render_samples=32
scene.render.resolution_x=1280
scene.render.resolution_y=720
scene.render.resolution_percentage=100
scene.render.image_settings.file_format="PNG"
scene.render.image_settings.color_mode="RGB"
scene.render.film_transparent=False
scene.render.use_file_extension=True
scene.view_settings.view_transform="Standard"
scene.view_settings.look="None"
scene.render.dither_intensity=.65
if not scene.world:
    scene.world=bpy.data.worlds.new("Void")
scene.world.use_nodes=False
scene.world.color=linear("030305")
cam=bpy.data.cameras.new("Study")
camera=bpy.data.objects.new("Study",cam)
scene.collection.objects.link(camera)
scene.camera=camera
cam.clip_start=.06
cam.clip_end=1500
cam.sensor_width=36
cam.sensor_fit="HORIZONTAL"

def axes(yaw,dip,roll):
    a,b,r=map(math.radians,(yaw,dip,roll))
    right=Vector((math.cos(a),-math.sin(a),0))
    up=Vector((math.sin(a)*math.sin(b),math.cos(a)*math.sin(b),math.cos(b)))
    return (right*math.cos(r)-up*math.sin(r),up*math.cos(r)+right*math.sin(r),right.cross(up))

def pose(eye,yaw,dip,focal,roll=0):
    right,up,back=axes(yaw,dip,roll)
    camera.matrix_world=Matrix((right,up,back)).transposed().to_4x4()
    camera.location=eye
    cam.lens=focal*36/1280

def survey(base,yaw,dip,distance,focal,dx,dy,roll):
    # dx,dy are offsets of the survey origin along the image plane in metres.
    right,up,back=axes(yaw,dip,roll)
    pose(Vector(base)+back*distance-right*dx-up*dy,yaw,dip,focal,roll)

def render(name):
    scene.render.filepath=str(OUT/(name+".png"))
    bpy.ops.render.render(write_still=True)

# Cycle proxies are plain rectangular solids, 3.6 by .9 by 1.2 m.
BOX=["box786832/d9c56e/ada157","box983804/ed8133/c75d16","box78031c/d71a38/9c0c28"]
proxies=[]
def boxes(specs):
    for obj in proxies:
        bpy.data.objects.remove(obj,do_unlink=True)
    proxies.clear()
    for i,x,y,angle in specs:
        a=math.radians(angle)
        # Bearings are measured clockwise from survey +Y.
        p=Part("Scale only")
        p.box(-.45,-1.8,.45,1.8,1.2,mat=BOX[i],roof=BOX[i])
        obj=attach(p,(x,y,0))
        obj.rotation_euler.z=-a
        proxies.append(obj)
        shadow=Part("Contact")
        shadow.cap(rect(-.51,-1.88,.51,1.88),.009,N)
        s=attach(shadow,(x+.26,y-.21,0))
        s.rotation_euler.z=-a
        proxies.append(s)

def shot(n,view,markers=(),fit=False):
    if ARGS and str(n) not in ARGS:
        return
    boxes(markers)
    (survey if fit else pose)(*view)
    render("match-"+str(n))

origin=(0,0,0)
shot(2776,(origin,47.340,60.247,28.306,590.77,-20.687,.525,.297),
     [(0,20.82,-17.52,188)],True)
shot(2787,(origin,25.850,40.762,47.956,667.04,-15.972,-.358,-.385),fit=True)
shot(2778,(origin,41.918,53.557,39.095,590.96,-20.634,1.977,-.416),
     [(0,21.16,-17.46,188),(1,26.23,-16.06,-65),(2,25.15,-6.25,197)],True)
shot(2794,(origin,50.524,62.10,45.98,643.05,-21.693,-5.521,1.331),fit=True)
shot(2768,((46.8,118,1.63),182,.87,940),
     [(0,47.18,108.55,184)])
shot(2774,((-.75,35.75,2.12),180.5,5.85,974),
     [(0,-.56,27.16,180)])
shot(2805,((-280,24,0),52.953,36.83,135.145,1097.04,18.169,-10.714,-2.499),
     [(0,-271,67.7,0),(1,-269.5,33.4,-42),(2,-242.3,32,-90)],True)
shot(2820,((-398,260,0),50.277,-8.377,14.0954,1321.45,-1.818,-2.311,-.517),
     [(2,-385.17,256.21,-90)],True)
shot(2754,((49,271.5,1.40),155,1.22,1070),
     [(1,52.8,257.4,178),(0,51.6,246,181)])
shot(2756,((46,133,.55),0,-11.8,1170))
shot(2700,((46,381,7.4),180,22,895),[(0,46,368,180),(1,46,348,180),(2,46,333,180)])
shot(2811,((-336,-18,1.67),51,-2.39,2100),
     [(0,-274,57,0),(1,-274,51,0),(2,-274,45,0)])
shot(2817,((-311.294,241.35,.23),44.14,-11.11,822.14),[(0,-306.29,247.62,-130)])
shot(2822,((-398,260,0),50.277,-8.377,14.0954,1321.45,-1.818,-2.311,-.517),
     [(2,-401.62,256.55,-90),(1,-401.31,254.88,-90),(0,-400.43,252.33,-106)],True)

def plan():
    """Orthographic render of the same meshes, with a route and scale overlay."""
    boxes([])
    camera.matrix_world=Matrix.Rotation(math.pi,4,"Z")
    camera.location=(-150,174,700)
    cam.type="ORTHO"
    cam.ortho_scale=752
    scene.render.resolution_x=2256
    scene.render.resolution_y=1692
    scene.world.color=linear("0a121e")
    # Lighter value key than the stills. Caps above the road show solid walls.
    ink={}
    def color(c):
        if c not in ink:
            ink[c]=solid(c)
        return ink[c]
    wall=begin("Plan height")
    z=xyz(node("NewGeometry").outputs["Position"])[2]
    finish(wall,mix(lt(.2,z),mix(lt(z,-.2),"7daac0","416079"),"2f4358"))
    grid=begin("Plan grid")
    x,y,_=xyz(node("NewGeometry").outputs["Position"])
    d=lo(absolute(repeat(x,4)),absolute(repeat(y,4)))
    finish(grid,mix(lt(d,.13),"102639","38657c"))
    for p,children in groups.items():
        for piece in [p]+[i[0] for i in children]:
            for n,m in enumerate(piece.materials):
                if m==S: continue
                piece.mesh.materials[n]={W:color("193247"),F:color("6690a8"),
                       T:wall,G:grid,N:color("091321")}[m]

    def point(x,y,z=75):
        return (46-x,390-y,z)
    white,pale,blue,gold,rule="eef5fa","a8bfd3","70d9ef","ffcf66","46667c"
    def label(x,y,value,size=9,tint=white,align="LEFT",tracking=1):
        f=bpy.data.curves.new("Legend","FONT")
        f.body=value
        f.size=size
        f.align_x=align
        f.align_y="CENTER"
        f.space_character=tracking
        f.materials.append(color(tint))
        ob=bpy.data.objects.new("Key",f)
        scene.collection.objects.link(ob)
        ob.location=point(x,y,85)
        ob.rotation_euler.z=math.pi
    def poly(pts,tint,z=75):
        me=bpy.data.meshes.new("Overlay")
        me.from_pydata([point(*a,z) for a in pts],[],[list(range(len(pts)))])
        me.materials.append(color(tint))
        scene.collection.objects.link(bpy.data.objects.new("Map",me))
    def line(pts,tint=rule,width=.5,z=75):
        for a,b in zip(pts,pts[1:]):
            u,v=Vector(a),Vector(b)
            n=Vector((v.y-u.y,u.x-v.x)).normalized()*(width/2)
            poly([u+n,v+n,v-n,u-n],tint,z)
    def arrow(x,y,angle):
        a=math.radians(angle)
        d=Vector((math.cos(a),math.sin(a)))
        n=Vector((-d[1],d[0]))
        p=Vector((x,y))
        poly([p+d*4,p-d*3+n*2.75,p-d*2,p-d*3-n*2.75],gold,81)
    def note(x,y,name,detail):
        label(x,y,name,10.8)
        label(x,y-11,detail,7.7,pale)
    label(-155,475,"Canyon escape",19.5)
    label(546,473,"ROUTE PLAN     /     METRES",8.5,blue,"RIGHT",1.14)
    line([(-155,454),(546,454)])
    path=[(0,0),(0,267),(16,283),(16,336),(13,344),(13,397),
          (17,401),(23,401),(27,397),(27,391),(19,383),(19,366),
          (25,360),(316,360),(320,356),(320,146),(325,141),(508,141)]
    line(path,"243a48",2.4,78)
    line(path,gold,1.35,79)
    for a in [(0,40,90),(0,102,90),(0,191,90),(0,259,90),(16,316,90),
              (13,383,90),(19,373,-90),(77,360,0),(207,360,0),(310,360,0),
              (320,275,-90),(320,175,-90),(385,141,0),(503,141,0)]:
        arrow(*a)
    poly([(-2,-2),(2,-2),(2,2),(-2,2)],gold,81)
    label(0,-15,"ENTRY    /    0, 0, 0",8.7,gold,"CENTER")
    label(508,115,"EXIT",8.7,gold,"CENTER")
    note(-150,62,"Arena corridor","96 m long    /    16 m clear")
    line([(-53,58),(-18,58),(-10,50)])
    note(-150,209,"Tank canyon","62 m walls")
    line([(-79,205),(-22,205)])
    note(-150,146,"Crossing","Emissive stripes")
    line([(-86,141),(-43,141),(-31,129),(-17,129)])
    note(-150,306,"Approach","Stepped wall end")
    line([(-86,302),(-48,302),(-40,310),(-10,310)])
    note(130,418,"Lower grid","25 m below the rim")
    line([(121,411),(98,411)])
    note(99,312,"Plateau","12.6 m crossing between slots")
    line([(92,320),(71,341),(61,374)])
    note(348,365,"V-shaped ledge","12 m wide on both arms")
    line([(327,359),(342,359)])
    note(351,255,"Wall run","216 m to the next turn")
    line([(327,249),(345,249)])
    note(256,91,"Sloped block","14 m clear")
    line([(328,91),(338,91),(349,107),(349,132)])
    note(408,194,"Long wall","144 m marked face")
    line([(436,174),(436,151)])
    line([(103,44),(546,44)])
    line([(104,17),(125,17)],gold,1.4)
    arrow(120,17,0)
    label(132,17,"Cycle route",8.7)
    for x,c,t in [(205,"7daac0","Deck"),(273,"2f4358","Wall top"),(347,"193247","Lower floor")]:
        poly(rect(x,13,x+8,21),c)
        label(x+13,17,t,8.7)
    line([(439,14),(539,14)],white,.75)
    for i in (0,50,100):
        line([(439+i,12),(439+i,17)],white,.75)
        label(439+i,25,str(i),7.6,pale,"CENTER")
    label(105,-21,"+X     RIGHT        /        -Z     UP",7.6,blue,tracking=1.11)
    render("plan")

if not ARGS or "plan" in ARGS:
    plan()
