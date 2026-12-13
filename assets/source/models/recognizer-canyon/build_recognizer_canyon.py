"""Build with Blender 4.2, -b --factory-startup -P build_recognizer_canyon.py
Optional: append -- 57m20 55m09 plan to render only selected shots, or -- glb.
Coordinates in the builder are (right, station along flight, elevation), in metres.
"""
import json
import math
import struct
import sys
from collections import defaultdict
from math import sin, cos, pi, radians, atan
from pathlib import Path

import bpy
from mathutils import Vector, Matrix, Euler
from mathutils.geometry import tessellate_polygon

ROOT = Path(__file__).resolve().parent
OUT = ROOT / 'renders'
OUT.mkdir(exist_ok=True)
W, P, T, F, L = 'Wall', 'PanelWall', 'Top', 'Floor', 'Ledge'
PREFIX = 'RCanyon_'
PIT, LINK, PLAIN, CUT = 'Pit', 'Passage', 'SlabPlain', 'Canyon'
spaces = {name: [] for name in (PIT, LINK, PLAIN, CUT)}
PIT_S = -640
RADIUS = 28
RUN = 1600
CHANGE = 1280
VEHICLE = ROOT / 'vehicles' / 'tron_1982_recognizer.glb'
# Colours for the game's neutral, untextured fallback materials.
PALETTE = {W: '111d30', P: '223751', T: '536d88', F: '445f7c', L: '1c3048'}


def rgb(code):
    def linear(c):
        c = c / 255
        return c / 12.92 if c <= .04045 else ((c + .055) / 1.055)**2.4
    return tuple(linear(i) for i in bytes.fromhex(code))


class Part:
    """One reusable mesh. Ink flags identify visible edges for the preview only."""
    def __init__(self, name):
        self.name = name
        self.faces = []

    def face(self, points, mat, ink='', kind=''):
        self.faces.append((tuple(tuple(p) for p in points), mat, ink, kind))

    def horizontal(self, shape, z, mat, ink='', kind='', down=False):
        pts = [(x, s, z) for x, s in shape]
        area = sum(x*b-s*a for (x,s),(a,b) in zip(shape, shape[1:]+shape[:1]))
        if (area < 0) != down:
            pts.reverse()
        self.face(pts, mat, ink, kind)

    def deck(self, x0, x1, s0, s1, z, mat, ink='', kind='', down=False):
        self.horizontal([(x0,s0),(x1,s0),(x1,s1),(x0,s1)], z, mat, ink, kind, down)

    def side(self, a, b, low, high, mat=W, ink='0123', kind=''):
        # The visible side is to the right when walking from a to b.
        self.face([(*a,low),(*b,low),(*b,high),(*a,high)], mat, ink, kind)

    def mirror(self, first=0):
        for pts, mat, ink, kind in self.faces[first:]:
            # Reflect about the flight line, preserving outward winding.
            self.face([(-x,s,z) for x,s,z in reversed(pts)], mat,
                      ''.join(str((len(pts)-2-int(i)) % len(pts)) for i in ink), kind)

    def slab(self, shape, height, base=0, kind='slab'):
        # Clockwise or counterclockwise footprint, no buried bottom.
        if sum(x*b-s*a for (x,s),(a,b) in zip(shape,shape[1:]+shape[:1])) < 0:
            shape = shape[::-1]
        self.horizontal(shape, height, T, kind=kind)
        for a, b in zip(shape, shape[1:]+shape[:1]):
            self.side(a, b, base, height, W, '0123', kind)

    def place(self, group, at=(0,0,0), name=None):
        spaces[group].append((name or self.name, self, at))
        return self


def rail(part, x, depth, reach, a, b, lo, hi):
    """One continuous projecting fascia, including the exposed horizontal faces."""
    lip = x - reach
    part.side((lip,b), (lip,a), lo, hi, L, '02', 'rail')
    part.deck(lip, x+depth, a,b, hi, L, '13', 'rim')
    part.deck(lip, x+depth, a,b, lo, L, '13', 'rim', down=True)
    part.side((lip,a), (x,a), lo, hi, L)
    part.side((x,b), (lip,b), lo, hi, L)


def bay(name, x, pitch, gap, depth, ceiling, kind, cap):
    """Both sides of one bay. The only divisions in the panel are real setbacks."""
    part = Part(name)
    start = pitch-gap
    back = x+depth
    # Each vertical surface continues behind the projecting rail as a single quad.
    part.side((x,start), (x,0), 0,ceiling, P, '123', kind)
    part.side((back,start), (x,start), 0,ceiling, W, '13','return')
    part.side((back,pitch), (back,start), 0,ceiling, P, '123','well')
    part.side((x,pitch), (back,pitch), 0,ceiling, W, '13','return')
    if cap:
        part.deck(x, back, start, pitch, ceiling, W, '0123', 'soffit', down=True)
    part.mirror()
    return part


def canyon():
    # The aft returns are deeper and open at the top, as at 57:36.
    a = bay('Standard', 24,64,2.7,1.3,43.45,'main',True)
    b = bay('Deep', 24,64,8,3.2,44,'last',False)
    for i in range(RUN//64-1):
        template = a if i*64 < CHANGE else b
        template.place(CUT, (0,i*64,0), f'{template.name}_{i+1:02d}')
    shell = Part('Banks')
    shell.side((24,CHANGE),(24,0),43.45,44,P,'2','header')
    shell.side((24,RUN),(24,RUN-64),0,44,P,'123','exit')
    shell.deck(24,120,0,CHANGE,44,T)
    shell.deck(27.2,120,CHANGE,RUN,44,T)
    for s in range(CHANGE,RUN,64):
        shell.deck(24,27.2,s,s+(64 if s==RUN-64 else 56),44,T)
    shell.side((120,0),(120,RUN),0,44)
    shell.side((24,0),(120,0),0,44)
    shell.side((120,RUN),(24,RUN),0,44)
    rail(shell,24,3.2,1.2,0,RUN,8.25,15.0)
    shell.mirror()
    shell.place(CUT)
    bed = Part('Bed')
    bed.deck(-27.2,27.2,0,RUN,0,F,'','main')
    bed.place(CUT)


def passage():
    a,b = -576,-384
    module = bay('Gallery',28,32,16,1.5,36,'gallery',True)
    pad = Part('Pad')
    pad.slab([(-23,0),(23,0),(23,18),(-23,18)], .72,kind='pad')
    for i in range(6):
        if i<5:
            module.place(LINK, (0,a+32*i,0), f'Gallery_{i+1:02d}')
        pad.place(LINK, (0,a+32*i,0), f'Pad_{i+1:02d}')
    shell = Part('GalleryShell')
    rail(shell,28,1.5,1.2,a,b,8,20.4)
    shell.side((28,b),(28,b-32),0,36,P,'123','exit')
    shell.side((28,b),(28,a),36,37.5,P,'2','header')
    shell.deck(28,46,a,b,37.5,T)
    shell.side((46,a),(46,b),0,37.5)
    shell.side((28,a),(46,a),0,37.5)
    shell.side((46,b),(28,b),0,37.5)
    shell.mirror()
    shell.deck(-29.5,29.5,a,b,0,F)
    shell.place(LINK)


def pit():
    # A high back wall and a low broken collar share a single round well.
    r, t, n = RADIUS, .75, 64
    def arc(i, radius=r):
        return (radius*sin(i*2*pi/n), radius*cos(i*2*pi/n))
    def rim(i):
        if -2 <= i < 5:
            return 0
        if -11 <= i < -7 or -16 <= i < -14:
            return 4.5
        return 8.2
    chamber = Part('Drum')
    chamber.horizontal([arc(i) for i in range(n)],-14,F,kind='sump')
    for i in range(-16,48):
        back = i >= 16
        h = 40 if back else rim(i)
        a,b = arc(i),arc(i+1)
        chamber.side(a,b,-14,h,P if back else W, '02','drum' if back else 'inner')
        if back or not h:
            continue
        c,d = arc(i,r+t),arc(i+1,r+t)
        chamber.side(d,c,0,h,W,'02','outer')
        chamber.horizontal([a,b,d,c],h,T,'02','collar')
        if i > -16 and h > rim(i-1):
            chamber.side(c,a,rim(i-1),h,W)
        if i < 15 and h > rim(i+1):
            chamber.side(b,d,rim(i+1),h,W)
    chamber.place(PIT,(0,PIT_S,0))

    room = Part('Court')
    rear = [arc(i) for i in range(16,49)]
    room.horizontal(rear+[(-46,0),(-46,-43),(46,-43),(46,0)],40,T)
    room.side((-46,-43),(46,-43),0,40)
    room.side((46,-43),(46,0),0,40)
    room.side((r+t,0),(r,0),0,40,P,'0123','court')
    # The apron's inner boundary follows the outside of the collar and its breach.
    lip = [arc(i,r+t) for i in range(-16,-1)]+[arc(i) for i in range(-2,6)]
    lip += [arc(i,r+t) for i in range(5,17)]
    room.horizontal(lip+[(46,0),(46,64),(-46,64),(-46,0)],0,F,kind='apron')
    # Short shoulders open out into the straight gallery.
    first = len(room.faces)
    room.side((r+t,49),(r+t,0),0,40,P,'0123','court')
    room.side((46,49),(r+t,49),0,40,P,'0123','court')
    room.side((46,0),(46,49),0,40)
    room.deck(r+t,46,0,49,40,T)
    room.mirror(first)
    room.side((-46,0),(-46,-43),0,40)
    room.side((-r,0),(-r-t,0),0,40,P,'0123','court')
    room.place(PIT,(0,PIT_S,0))


def plain():
    # Broad plates broken up by real rectangular channels. u runs along the
    # flight path, v runs across it. The open lane is centred on world x=0.
    ground = Part('Apron')
    ground.deck(-340,340,-384,0,0,F,'','plain')
    ground.place(PLAIN)
    field = Part('Plates')
    def plate(z, pts):
        field.slab([(200-v, u-64) for u,v in pts], z)
    def block(z,u,v,du,dv):
        plate(z,[(u,v),(u+du,v),(u+du,v+dv),(u,v+dv)])

    plate(9,[(-24.9,-30),(20,-30),(20,16),(-15.25,16),(-15.25,18.75),
             (20,18.75),(20,36.8),(-15,36.8),(-15,39.6),(-9,39.6),
             (-9,52),(-6,52),(-6,39.6),(20,39.6),(20,72),(-24.9,72)])
    plate(9.37,[(-58,-24),(-25,-24),(-25,43),(-57,43),(-57,16),
               (-34,16),(-34,10.6),(-58,10.6)])
    block(9.35,-137,-26,78.5,67)
    block(9,-136,44,109,28)
    block(8.6,21,44,26,103)
    # The oblique cut visible across the far side of the plain.
    plate(8.6,[(-184,247),(-118,206),(-115,210),(-99,200),(-102,196),
               (-79,181),(-76,185),(-65,178),(-68,174),(-17,143),
               (-9,159),(-58,191),(-58,251),(-184,300)])
    block(8.5,-50,263,57,128)
    block(8.6,-212,307,156,72)
    block(8.6,-185,22,46,174)
    block(8.7,-292,18,101,148)
    block(8.4,-292,243,66,136)
    block(8.7,-220,390,255,146)
    block(9,-316,-134,190,149)
    block(8.7,-120,-133,169,95)
    block(8.4,-315,387,89,148)
    block(7,8,271,48,112)
    field.place(PLAIN)
    # Reuse the broad, low steps on the run out of the passage.
    tile = Part('ApproachPlate')
    tile.slab([(-18,0),(18,0),(18,25),(-18,25)],1.0)
    for i in range(4):
        tile.place(PLAIN,(0,-370+40*i,0),f'Approach_{i+1:02d}')


def gltf(v):
    x,s,h = v
    return [x,h,-s]


def triangles(pts):
    if len(pts)==4:
        return [(0,1,2),(0,2,3)]
    if len(pts)==3:
        return [(0,1,2)]
    faces = tessellate_polygon([[Vector(p) for p in pts]])
    assert len(faces)==len(pts)-2
    return faces


def export_glb():
    """Pack only positions, flat normals, indices and the five material slots.
    Explicit serialization keeps the scene hierarchy and mesh sharing stable
    across versions of the Blender exporter. No preview data enters this file.
    """
    data = bytearray()
    mats = [{'name':PREFIX+m,'pbrMetallicRoughness':{
        'baseColorFactor':[*rgb(c),1], 'metallicFactor':0,'roughnessFactor':1}}
        for m,c in PALETTE.items()]
    nodes, meshes, views, accessors = [],[],[],[]
    graph = {'asset':{'generator':'Recognizer canyon','version':'2.0'},
             'scene':0,'scenes':[{'name':'Recognizer Canyon','nodes':[]}],
             'nodes':nodes,'meshes':meshes,'materials':mats,
             'accessors':accessors,'bufferViews':views}
    def array(items, idx=False):
        offset = len(data)
        vals = items if idx else [v for row in items for v in row]
        data.extend(struct.pack('<'+str(len(vals))+('H' if idx else 'f'), *vals))
        views.append(dict(buffer=0,byteOffset=offset,byteLength=len(data)-offset,
                          target=34963 if idx else 34962))
        data.extend(bytes(-len(data)%4))
        acc = dict(bufferView=len(views)-1,componentType=5123 if idx else 5126,
                   count=len(items),type='SCALAR' if idx else 'VEC3')
        if not idx:
            # Bounds use the actual stored float32 values.
            packed = list(struct.iter_unpack('<3f',data[offset:]))
            acc.update(min=list(map(min,zip(*packed))),max=list(map(max,zip(*packed))))
        accessors.append(acc)
        return len(accessors)-1

    cache = {}
    def mesh(part):
        if part in cache:
            return cache[part]
        prims, tally = [],0
        groups = defaultdict(list)
        for pts,mat,*_ in part.faces:
            groups[mat].append(pts)
        for mat,faces in groups.items():
            table,coords,normals,indices = {},[],[],[]
            for pts in faces:
                vs = list(map(Vector,pts))
                tris = triangles(pts)
                # Polygon normal from the area vector also handles concave outlines.
                normal = sum((a.cross(b) for a,b in zip(vs,vs[1:]+vs[:1])),Vector()).normalized()
                assert normal.length > .99
                for i,j,k in tris:
                    n = (vs[j]-vs[i]).cross(vs[k]-vs[i])
                    assert n.length > .00001,(part.name,pts[i],pts[j],pts[k])
                    if n.dot(normal)<0:
                        j,k = k,j
                    for p in (i,j,k):
                        key = (pts[p],tuple(normal))
                        if key not in table:
                            table[key] = len(coords)
                            coords.append(gltf(pts[p]))
                            normals.append(gltf(normal))
                        indices.append(table[key])
                tally += len(tris)
            prims.append(dict(attributes={'POSITION':array(coords),'NORMAL':array(normals)},
                              indices=array(indices,True), material=list(PALETTE).index(mat)))
        cache[part] = len(meshes),tally
        meshes.append(dict(name=PREFIX+part.name,primitives=prims))
        return cache[part]

    total = 0
    for group,instances in spaces.items():
        subtotal = 0
        graph['scenes'][0]['nodes'].append(len(nodes))
        root = dict(name=PREFIX+group,children=[])
        nodes.append(root)
        for name,part,offset in instances:
            index,count = mesh(part)
            root['children'].append(len(nodes))
            nodes.append(dict(name=PREFIX+name,mesh=index,translation=gltf(offset)))
            subtotal += count
            print(name,count)
        print(PREFIX+group,subtotal)
        total += subtotal
    print('Instanced triangles:',total,' Unique:',sum(v[1] for v in cache.values()))
    assert total < 6000
    graph['buffers'] = [dict(byteLength=len(data))]
    desc = json.dumps(graph, separators=(',',':'),allow_nan=False).encode()
    desc += b' '*(-len(desc)%4)
    with (ROOT/'recognizer_canyon.glb').open('wb') as fp:
        fp.write(struct.pack('<4sIII4s',b'glTF',2,28+len(desc)+len(data),len(desc),b'JSON'))
        fp.write(desc)
        fp.write(struct.pack('<I4s',len(data),b'BIN\0'))
        fp.write(data)

# ---------- EEVEE proof views. Keep the vehicle out of the canyon GLB. ----------

# Horizontal focal length in pixels, longitudinal vanishing point in the 1280x581
# scan, direction and eye. Keep the scan's width and reveal
# 69.5 pixels above and below for the 16:9 deliverables.
SHOTS = {
    '57m13': (800,1275,385,1,(200,-64,13)),
    '57m16': (820,855,424,-1,(17.55,1218.65,40.45)),
    '57m18': (810,708,402,-1,(7.5,1206,27.6)),
    '57m20': (800,623,374,-1,(2.15,1198,18.2)),
    '57m36': (805,613,409,1,(5.7,1280,10.7)),
    '57m37': (805,613,409,1,(5.7,1280,10.7)),
    '55m09': (1050,784,-329,-1,(0,-570,38.6)),
    '55m12': (600,355,-420,1,(1,-616,43)),
    '55m28': (900,2080,399,1,(20,-556,7.6)),
    '54m43': (945,640,564,-1,(0,-617,-1)),
    'entry': (790,225,-15,1,(-51,-103,62)),
}

# Centre of the unrotated bounds, then pitch, bank and heading (XYZ degrees).
# Matched to the scan's roof tips, crossbar and surviving foot. The intact game
# mesh is deliberately used even in the shots with extensive damage.
POSES = {
    '54m43': ((.8,-644,6.45), (2.3,-.25,-46.3)),
    '55m09': ((2.45,-628,7.7), (-.8,-.5,-27.7)),
    '55m12': ((4.82,-602.35,22.6), (-8.8,-1.2,-17)),
    '55m28': ((-10.18,-510.14,13.6), (4,.6,182.3)),
    'entry': ((-18,-34,21), (1,-5,-16)),
    '57m16': ((-3.81,913,15.6), (0,-7.4,-.5)),
    '57m18': ((-7.39,999,19.65), (.5,.6,-1.1)),
    '57m20': ((4.05,1079.7,30.49), (.15,-7.94,-.45)),
    '57m36': ((2.95,1314.78,17.67), (-.7,-7.06,4.35)),
    '57m37': ((-1.82,1354.62,14.56), (-.64,6.86,-4.83)),
}


def setup():
    scene = bpy.context.scene
    for obj in list(scene.objects):
        bpy.data.objects.remove(obj,do_unlink=True)
    scene.render.engine = 'BLENDER_EEVEE_NEXT'
    scene.eevee.taa_render_samples = 48
    scene.render.resolution_x, scene.render.resolution_y = 1280,720
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    # These PNG metadata fields change even when every sample is identical.
    scene.render.use_stamp_date = False
    scene.render.use_stamp_render_time = False
    scene.render.film_transparent = False
    scene.view_settings.view_transform = 'Standard'
    scene.render.filter_size = 1.35
    scene.render.dither_intensity = 1.4
    scene.world = bpy.data.worlds.new('Void')
    scene.world.color = rgb('060608')
    cam = bpy.data.cameras.new('Lens')
    cam.sensor_fit = 'HORIZONTAL'
    cam.sensor_width = 36
    cam.clip_start,cam.clip_end = .25,3500
    scene.camera = bpy.data.objects.new('Camera',cam)
    scene.collection.objects.link(scene.camera)
    return scene


def frame(shot,scene):
    f,px,py,d,eye = SHOTS[shot]
    pitch = atan((py-290.5)/f)
    yaw = atan((640-px)*cos(pitch)/f)+(pi if d < 0 else 0)
    if shot == '57m13':
        yaw -= pi/2
    sa,ca,sp,cp = sin(yaw),cos(yaw),sin(pitch),cos(pitch)
    axes = Matrix([(ca,-sa,0),(-sa*sp,-ca*sp,cp),(-sa*cp,-ca*cp,-sp)])
    camera = scene.camera
    camera.data.lens = f*36/1280
    camera.matrix_world = Matrix.Translation(eye) @ axes.transposed().to_4x4()
    scene.world.color = rgb('080811' if shot.startswith('55') else '060607')
    # For each vertex store homogeneous image coordinates. This lets a material
    # draw a hairline of constant screen width along a selected edge, independent
    # of foreshortening, without wire meshes, duplicated faces or triangle lines.
    def project(p):
        a,b,c = axes @ (Vector(p)-Vector(eye))
        return Vector((f*a,f*b,-c))
    return project


def face_colour(shot,group,mat,kind,n):
    nx,ns,nz = n
    if shot == 'entry':
        if nz>.5:
            if mat == L: return '8aadda'
            if mat == F: return '304a69' if group == PLAIN else '577598'
            return '4a688b' if group == PLAIN else '334d71'
        if mat==L: return '1a3556'
        if ns<-.5: return '162639'
        if nx<-.5: return '0e182a'
        return '243e5a'
    if shot == '57m13':
        if group != PLAIN: return '060607'
        if nz > .6: return '526e8a' if mat == T else '425c76'
        if ns<-.85: return '17293b'
        if abs(nx)>.9: return '253346'
        return '050609'
    if shot in ('55m09','54m43'):
        if kind == 'sump': return '182741'
        if kind == 'drum': return '14223a' if ns>.45 else '0a1323'
        if kind == 'inner': return '0c1728'
        if kind == 'outer': return '1c3054'
        if kind == 'collar': return '304770'
        if mat == F: return '304771'
        if nz > .6: return '29416a'
        return '192746' if abs(nx)>.5 else '111d36'
    if shot == '55m12':
        if nz>.5: return '2c446b' if kind=='pad' else '31496f'
        if abs(ns)>.5 or nx>.5 or kind=='pad': return '06060c'
        return '1c2e4e'
    if shot == '55m28':
        if mat == F or nz>.5: return '293e60'
        if abs(ns)>.5 or nz<-.5: return '060812'
        if kind == 'well': return '132339'
        if mat == L: return '1a3153'
        return '192e50'
    if group != CUT:
        return '101928' if nz>.5 else '050609'
    late = shot in ('57m36','57m37')
    if mat == F: return '3e5573' if late else '516d88'
    if nz>.6: return '657c99' if mat==L else '526d88'
    if nz<-.6: return '060609'
    if abs(ns) > .5:
        if kind=='return':
            return '101f2b' if late else '1b2b3d'
        return '070810'
    lit = nx > 0 if late else nx < 0
    if not lit: return '050507'
    if kind=='well': return '0c1520' if late else '152639'
    if late: return '172438' if mat==L else '19273a'
    return '1d3045' if mat==L else '243b51'


class Graph:
    """Small helpers for the proof materials."""
    def __init__(self,name):
        self.mat = bpy.data.materials.new(name)
        self.mat.use_nodes = True
        self.mat.use_backface_culling = True
        self.tree = self.mat.node_tree
        self.tree.nodes.clear()

    def node(self,typ,**params):
        n = self.tree.nodes.new('ShaderNode'+typ)
        for key,value in params.items():
            setattr(n,key,value)
        return n

    def connect(self,node,*args):
        for i,value in enumerate(args):
            if isinstance(value,bpy.types.NodeSocket):
                self.tree.links.new(value,node.inputs[i])
            else:
                node.inputs[i].default_value = value
        return node.outputs[0] if node.outputs else None

    def op(self,op,*args):
        return self.connect(self.node('Math',operation=op), *args)

    def mix(self,fac,a,b):
        if isinstance(a,str): a = (*rgb(a),1)
        if isinstance(b,str): b = (*rgb(b),1)
        return self.connect(self.node('MixRGB'),fac,a,b)

    def attr(self,name):
        return self.node('Attribute',attribute_name=name).outputs['Vector']

    def split(self,vec):
        n = self.node('SeparateXYZ')
        self.connect(n,vec)
        return list(n.outputs)

    def emit(self,color):
        shader = self.connect(self.node('Emission'),color,1)
        self.connect(self.node('OutputMaterial'),shader)
        return self.mat


def proof_material(shot):
    g = Graph('Proof • '+shot)
    op,mix = g.op,g.mix
    def sub(a,b): return op('SUBTRACT',a,b)
    def mul(a,b): return op('MULTIPLY',a,b)
    def near(a,b): return op('LESS_THAN',a,b)
    def absval(a): return op('ABSOLUTE',a)
    def ramp(a,start,end):
        return g.connect(g.node('MapRange',interpolation_type='SMOOTHSTEP'), a,start,end,0,1)
    depth = g.node('CameraData').outputs['View Z Depth']
    x,s,z = g.split(g.node('NewGeometry').outputs['Position'])
    tint = g.attr('Tint')
    line = g.attr('Ink')
    a,b,c = g.split(g.attr('Edges'))
    d,joint,stroke = g.split(g.attr('Rules'))
    floor,drum,_ = g.split(g.attr('Mask'))
    dist = op('MINIMUM',op('MINIMUM',a,b),op('MINIMUM',c,d))
    edge = near(dist,mul(stroke,depth))
    seam = near(absval(joint),mul(.53,depth))
    fill = tint
    if shot in ('57m16','57m18','57m20'):
        # The dark bars across the otherwise flat bed and the narrow joints
        # above them are a material treatment on the same 64 m repeat.
        across = op('MODULO',s,64)
        width = op('MAXIMUM',3.25,mul(.017,depth))
        dark = mul(floor,near(across,width))
        fill = mix(dark,fill,'081424')
        fill = mix(mul(floor,near(absval(sub(across,13)),.34)),fill,'647f99')
    if shot in ('55m09','54m43'):
        # Staggered recessed motifs on the drum, entirely in the shader.
        theta = op('ARCTAN2',x,sub(PIT_S,s))
        divisions = 14
        phase = mul(theta,divisions/(2*pi))
        u = mul(absval(sub(op('FRACT',phase),.5)),2*pi*RADIUS/divisions)
        if shot=='54m43':
            wall = mix(ramp(absval(theta),.08,.79),'152939','070d19')
        else:
            wall = mix(ramp(absval(theta),.52,1.5),'14223a','060c19')
        fill = mix(drum,fill,wall)
        alt = op('FRACT',mul(op('FLOOR',phase),.5))
        v = absval(sub(z,op('ADD',1.0,mul(1.7,alt))))
        slot = op('MAXIMUM',sub(u,4.85),sub(v,.48))
        groove = op('MAXIMUM',sub(sub(pi*RADIUS/divisions,u),.48),sub(3.75,z))
        relief = op('MINIMUM',slot,groove)
        fill = mix(mul(drum,near(relief,0)),fill,'080e1b')
        fill = mix(mul(drum,mul(near(slot,0),near(z,op('ADD',1.08,mul(1.7,alt))))),fill,'27395a')
        edge = op('MAXIMUM',edge,mul(drum,near(absval(relief),mul(depth,.00053))))
    color = mix(mul(seam,.6),fill,line)
    color = mix(edge,color,line)
    if shot in ('57m36','57m37'):
        color = mix(ramp(depth,40,285),color,'07070c')
    elif shot=='57m13':
        color = mix(ramp(depth,305,465),color,'060607')
        color = mix(mul(ramp(depth,205,280),ramp(z,9.6,13)),color,'060607')
    elif shot in ('57m20','57m16','57m18'):
        color = mix(mul(.74,ramp(depth,370,1460)),color,'101a29')
    elif shot == 'entry':
        color = mix(ramp(depth,260,1550),color,'060607')
    # Optical fall-off.
    tex = g.node('TexCoord').outputs['Window']
    u,v,_ = g.split(tex)
    radius = op('ADD',op('POWER',absval(sub(u,.5)),2),op('POWER',absval(sub(v,.5)),2))
    color = mix(mul(radius,.65),color,'04060b')
    return g.emit(color)

def ink_settings(shot):
    if shot=='57m13': return '415474',.22
    if shot=='55m28': return '495f89',.55
    if shot in ('54m43','55m09','55m12'): return '516689',.6
    if shot in ('57m36','57m37'): return '334059',.48
    return '536782',.58


def signed_line(a,b):
    line = a.cross(b)
    return line/max(.00001,math.hypot(line.x,line.y))


def proof_geometry(scene,shot,project):
    verts,polys = [],[]
    layers = {k:[] for k in ('Tint','Ink','Edges','Rules','Mask')}
    for group,parts in spaces.items():
        for _,part,offset in parts:
            for pts,mat,ink,kind in part.faces:
                points = [Vector(v)+Vector(offset) for v in pts]
                mid = sum(points,Vector())/len(points)
                n = (points[1]-points[0]).cross(points[2]-points[0]).normalized()
                if mat in (F,T): n=Vector((0,0,1))
                colour = rgb(face_colour(shot,group,mat,kind,n))
                code,stroke = ink_settings(shot)
                if shot=='57m13' and group!=PLAIN:
                    stroke = 0
                line = rgb(code)
                q = [project(p) for p in points]
                if shot=='55m12' and mat==T and kind=='pad':
                    ink = '0123'
                edges = []
                for i in range(4):
                    if str(i) in ink and len(pts)==4:
                        e = signed_line(q[i],q[(i+1)%4])
                        if e.dot(q[(i+2)%4]) < 0: e.negate()
                        edges.append(e)
                    else:
                        edges.append(None)
                seam = None
                if kind in ('main','last') and mat==P:
                    s = offset[1]+(13 if kind=='main' else 16)
                    seam = signed_line(project((mid.x,s,0)),project((mid.x,s,44)))
                if kind == 'court':
                    seam = signed_line(project((mid.x,mid.y,11)),project((mid.x+1,mid.y+1,11)))
                mask = (float(mat==F and kind=='main'),float(kind=='drum'),0.)
                start = len(verts)
                for pt,h in zip(points,q):
                    verts.append(pt)
                    ds = [e.dot(h) if e is not None else 1e8 for e in edges]
                    layers['Tint'].extend(colour)
                    layers['Ink'].extend(line)
                    layers['Edges'].extend(ds[:3])
                    layers['Rules'].extend((ds[3],seam.dot(h) if seam is not None else 1e8,stroke))
                    layers['Mask'].extend(mask)
                polys.append(tuple(range(start,len(verts))))
    mesh = bpy.data.meshes.new('Proof')
    mesh.from_pydata(verts,[],polys)
    for name,values in layers.items():
        attr = mesh.attributes.new(name,'FLOAT_VECTOR','CORNER')
        attr.data.foreach_set('vector',values)
    mesh.update()
    mesh.materials.append(proof_material(shot))
    ob = bpy.data.objects.new('Camera proof',mesh)
    scene.collection.objects.link(ob)


# The scan has a dark blue key, a brighter top plane and almost black
# undersides. Colours below are sRGB swatches, converted by rgb() for EEVEE.
BODY, ROOF, SHADE = '233550', '365583', '050611'
BLUE, EYE = '435fc4', '3685e0'
CREASE, WIDTH = 35, 1.08       # degrees between face normals, full width in px
APPROACH = ('57m16','57m18','57m20')

# Light rays in metres across and along the route for every metre of drop.
SHADOW = {
    '55m09': (.15,-.15), '55m12': (.41,-.25), '55m28': (-.68,.24),
    '57m16': (.36,.36), '57m18': (.30,.30), '57m20': (.29,-.065),
    '57m36': (-.25,0), '57m37': (-.25,0), 'entry': (-.2,0),
}


def export_vehicle_look():
    """Keep all accessor, node and author metadata and the entire BIN chunk."""
    content = VEHICLE.read_bytes()
    magic,version,length,size,chunk = struct.unpack_from('<4sIII4s',content)
    assert (magic,version,length,chunk)==(b'glTF',2,len(content),b'JSON')
    doc = json.loads(content[20:20+size])
    mats = {m['name']:m for m in doc['materials']}
    assert set(mats)=={'Base','Light'}
    mats['Base']['pbrMetallicRoughness']['baseColorFactor'] = [*rgb(BODY),1]
    light = mats['Light']
    light['pbrMetallicRoughness']['baseColorFactor'] = [0,0,0,1]
    light['emissiveFactor'] = rgb(EYE)
    light['extensions']['KHR_materials_emissive_strength']['emissiveStrength'] = 1
    desc = json.dumps(doc,separators=(',',':'),allow_nan=False).encode()
    desc += b' '*(-len(desc)%4)
    rest = content[20+size:]
    header = struct.pack('<4sIII4s',magic,version,20+len(desc)+len(rest),len(desc),chunk)
    VEHICLE.with_name('recognizer_canyon_look.glb').write_bytes(header+desc+rest)


def flat_mesh(scene,name,verts,polys,code):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],polys)
    mat = Graph(name).emit((*rgb(code),1))
    mat.use_backface_culling = False
    mesh.materials.append(mat)
    scene.collection.objects.link(bpy.data.objects.new(name,mesh))


def body_tone(shot,n,mid):
    # Use the face normal in the craft's level frame. Preserve the hard
    # transition between the band of light on the bridge and the eaves.
    x,s,z = n
    if z < -.28 or (mid.z<0 and shot=='55m12'):
        return SHADE
    if abs(mid.x)<1 and mid.y>.5 and 5.42<mid.z<5.72 and s>.95:
        return SHADE    # slot under the illuminated brow
    if abs(mid.x)<.78 and mid.z>7.15 and s>.5:
        return EYE
    if z > .32:
        return '2b4461' if shot in ('57m36','57m37','54m43') else ROOF
    if shot=='55m12':
        return '04040a'
    if abs(x)>.7:
        if x*mid.x<0 and shot in ('54m43','55m28','55m09'):
            return SHADE
        return {'54m43':'2a4359','55m28':'20345c','55m09':'172e4b'}.get(shot,'0b1325')
    if shot in ('54m43','55m09','55m28'):
        if mid.z < 1:
            return {'54m43':'192f43','55m28':'172b50','55m09':'223e65'}[shot]
        if mid.z < 2.45 or 4.2<mid.z<5.15:
            return SHADE
        if abs(mid.x)>5.8: return BODY
        return {'54m43':'2b425b','55m28':'294570','55m09':'314f7f'}[shot]
    if shot in APPROACH:
        return '385d8d' if mid.z>2.4 else '101e37'
    if shot in ('57m36','57m37') and mid.z>5: return '2b4461'
    return '172a41' if shot=='57m37' else BODY


class Recognizer:
    """Import once. Retain both original indexed meshes and all node transforms."""
    def __init__(self):
        bpy.ops.import_scene.gltf(filepath=str(VEHICLE),merge_vertices=False)
        sources = [o for o in bpy.context.selected_objects if o.type=='MESH']
        raw = [(o.data,o.matrix_world.copy()) for o in sorted(sources,key=lambda obj:obj.name)]
        bounds = [m@v.co for mesh,m in raw for v in mesh.vertices]
        lo = Vector(map(min,zip(*bounds)))
        hi = Vector(map(max,zip(*bounds)))
        scale = 15/(hi.z-lo.z)
        print('Recognizer scale:',scale,'dimensions (X, station, height):',tuple((hi-lo)*scale))
        fit = Matrix.Scale(scale,4) @ Matrix.Translation(-(hi+lo)/2)
        self.parts = []
        # Flat normals and UV seams split the same position across many indices
        # and both materials. Join by position for adjacency only.
        edges = defaultdict(list)
        for mesh,m in raw:
            local = fit@m
            points = [local@v.co for v in mesh.vertices]
            keys = [tuple(round(c,4) for c in p) for p in points]
            light = mesh.materials[0].name=='Light'
            faces = []
            for face in mesh.polygons:
                i,j,k = face.vertices
                a,b,c = points[i],points[j],points[k]
                n = (b-a).cross(c-a).normalized()
                faces.append((n,(a+b+c)/3))
                for u,v in ((i,j),(j,k),(k,i)):
                    edges[tuple(sorted((keys[u],keys[v])))].append(n)
            # The projecting lips cast sharp shadows on the end blocks and legs
            # in the pit sequence. Project toward the key in level craft space.
            # Interpolate the two signed distances before testing the boundary.
            distances = []
            for p in points:
                if p.z<.8 and abs(p.x)>4:
                    height,span,reach = 1.725,8.55,1.216
                elif 2.15<p.z<4.05 and abs(p.x)>5:
                    height,span,reach = 4.33,9.19,1.06
                else:
                    distances.extend((-1,-1,0))
                    continue
                dz = height-p.z
                distances.extend((p.x-.36*dz+span,reach-p.y-.264*dz,p.z))
            mesh.attributes.new('Overhang','FLOAT_VECTOR','POINT').data.foreach_set('vector',distances)
            g = Graph('Recognizer • '+mesh.materials[0].name)
            u,v,h = g.split(g.attr('Overhang'))
            shadow = g.op('GREATER_THAN',g.op('MINIMUM',u,v),0)
            # The wing's shadow stops at the lower half of the end block.
            band = g.op('MAXIMUM',g.op('LESS_THAN',h,1),g.op('GREATER_THAN',h,3.02))
            shadow = g.op('MULTIPLY',shadow,band)
            strength = g.node('Value').outputs[0]
            mat = g.emit(g.mix(g.op('MULTIPLY',strength,shadow),g.attr('Tone'),SHADE))
            mat.use_backface_culling = False
            mesh.materials[0] = mat
            mesh.attributes.new('Tone','FLOAT_VECTOR','FACE')
            self.parts.append((mesh,local,light,faces,strength))
        self.edges = [(Vector(a),Vector(b),ns) for (a,b),ns in edges.items() if a!=b]

    def place(self,scene,shot,project):
        centre,angles = POSES[shot]
        pose = Matrix.Translation(centre) @ Euler(tuple(map(radians,angles))).to_matrix().to_4x4()
        for mesh,local,light,faces,strength in self.parts:
            strength.default_value = float(shot in ('54m43','55m09','55m28'))
            tones = []
            for n,mid in faces:
                tone = Vector(rgb(body_tone(shot,n,mid)))
                if light:
                    # Light is a network of physical strips, including the eye.
                    # Leave most of the trim dim under the screen-space stroke.
                    eye = abs(mid.x)<1.05 and mid.z>5.35 and mid.y>.32
                    tone = tone.lerp(Vector(rgb(EYE)),1 if eye else .02)
                tones.extend(tone)
            mesh.attributes['Tone'].data.foreach_set('vector',tones)
            mesh.update()
            obj = bpy.data.objects.new(mesh.name,mesh)
            obj.matrix_world = pose @ local
            scene.collection.objects.link(obj)
        self.outlines(scene,shot,pose,project)
        if shot in SHADOW:
            self.shadow(scene,shot,pose)

    def shadow(self,scene,shot,pose):
        """Project the posed triangles onto the floor, or up the gallery wall.
        Secondary receivers hide the projection on the floor by depth testing.
        """
        ray = Vector((*SHADOW[shot],-1))
        points,tris = [],[]
        for mesh,local,*_ in self.parts:
            matrix = pose@local
            offset = len(points)
            points.extend(matrix@v.co for v in mesh.vertices)
            tris.extend(tuple(offset+i for i in face.vertices) for face in mesh.polygons)

        def cast(axis,plane):
            return [p+ray*((plane-p[axis])/ray[axis]) for p in points]

        floor = -14 if shot=='55m09' else 0
        ink = {'55m09':'0e192e','entry':'101d31'}.get(shot,'050609')
        flat_mesh(scene,'Floor shadow',cast(2,floor+.01),tris,ink)
        if shot=='55m28':
            flat_mesh(scene,'Wall shadow',cast(0,-27.99),tris,ink)
            # The shadow straddles the left edge of the raised pad.
            pts = cast(2,.73)
            clipped = []
            for tri in tris:
                face = []
                for i,j in zip(tri,tri[1:]+tri[:1]):
                    a,b = pts[i],pts[j]
                    if a.x>=-23:
                        face.append(i)
                    if (a.x>=-23)!=(b.x>=-23):
                        face.append(len(pts))
                        pts.append(a.lerp(b,(-23-a.x)/(b.x-a.x)))
                if len(face)>=3:
                    clipped.append(face)
            flat_mesh(scene,'Pad shadow',pts,clipped,ink)

    def outlines(self,scene,shot,pose,project):
        """Depth-tested ribbons perpendicular to the projected edge. Offset in
        camera space at each endpoint's own depth to hold a constant pixel width.
        The original meshes are the occluders, including the insides of the legs.
        """
        f,_,_,_,eye = SHOTS[shot]
        viewer = pose.inverted()@Vector(eye)
        view = scene.camera.matrix_world.to_3x3()
        half = (1.35 if shot in APPROACH else WIDTH)/2
        limit = cos(radians(CREASE))
        verts,polys = [],[]
        for a,b,ns in self.edges:
            if len(ns)==2 and ns[0].dot(ns[1])>limit:
                # Even a shallow fold can form a silhouette.
                if ns[0].dot(viewer-a)*ns[1].dot(viewer-a)>=0:
                    continue
            start,end = pose@a,pose@b
            p,q = project(start),project(end)
            delta = q.xy/q.z-p.xy/p.z
            if delta.length<.1:
                continue
            along = delta.normalized()*half
            perp = Vector((-along.y,along.x))
            first = len(verts)
            for v,z,cap in ((start,p.z,-along),(end,q.z,along)):
                for sign in (-1,1):
                    u,w = cap+perp*sign
                    # Small pull toward the camera keeps the centre of a stroke
                    # clear of the face that owns it, including at grazing angles.
                    verts.append(v+(view@Vector((u,w,.5)))*(z/f))
            polys.append((first,first+1,first+3,first+2))
        colour = {'54m43':'3855a0','57m36':'566fc3','57m37':'486bcd','entry':'486bcd'}.get(shot,BLUE)
        if shot in APPROACH:
            colour = '3c82dc'
        flat_mesh(scene,'Recognizer outlines',verts,polys,colour)

    def elevation(self,scene,cx,cy,scale):
        # Orthographic projection of the actual craft in the plan's section.
        for mesh,local,light,*_ in self.parts:
            pts = [local@v.co for v in mesh.vertices]
            verts = [(cx-scale*p.x,720-cy+scale*p.z,70+p.y) for p in pts]
            flat_mesh(scene,'Elevation',verts,[tuple(f.vertices) for f in mesh.polygons],
                      'b9e3ff' if light else '628fff')


def render(scene,filename):
    scene.render.filepath = str(OUT/filename)
    bpy.ops.render.render(write_still=True)



def plan(craft):
    """Orthographic plan and enlarged detail from the same instanced surfaces."""
    scene = setup()
    scene.world.color = rgb('080f1e')
    scene.render.filter_size = .95
    scene.render.dither_intensity = .25
    scene.camera.data.type = 'ORTHO'
    scene.camera.data.ortho_scale = 1280
    scene.camera.location = (640,360,800)
    scene.camera.rotation_euler = (0,0,0)
    white, muted, rule, cyan, gold = 'edf5ff','a6bdd6','405470','5ee8ed','ffd081'
    inks = {}
    def flat(code):
        if code not in inks:
            inks[code] = Graph('Map '+code).emit((*rgb(code),1))
            inks[code].use_backface_culling = False
        return inks[code]
    faces = defaultdict(list)
    def poly(pts,code,h=60):
        faces[code].append([(x,720-y,h) for x,y in pts])
    def rect(x0,y0,x1,y1,code,h=60):
        poly([(x0,y0),(x1,y0),(x1,y1),(x0,y1)],code,h)
    def line(x0,y0,x1,y1,code=rule,w=1,h=65):
        d = math.hypot(x1-x0,y1-y0)
        dx,dy = (y0-y1)*w/(2*d),(x1-x0)*w/(2*d)
        poly([(x0+dx,y0+dy),(x1+dx,y1+dy),(x1-dx,y1-dy),(x0-dx,y0-dy)],code,h)
    def disc(x,y,r,code=cyan,h=70):
        poly([(x+r*cos(i*pi/16),y+r*sin(i*pi/16)) for i in range(32)],code,h)
    def label(x,y,txt,size=18,code=white,align='LEFT',tracking=1):
        font = bpy.data.curves.new(txt,'FONT')
        font.body = txt
        font.size = size
        font.align_x = align
        font.align_y = 'CENTER'
        font.space_character = tracking
        obj = bpy.data.objects.new(txt,font)
        obj.location = (x,720-y,90)
        font.materials.append(flat(code))
        scene.collection.objects.link(obj)

    def footprint(groups,origin,y,k):
        for group in groups:
            for _,mesh,offset in spaces[group]:
                for pts,mat,ink,kind in mesh.faces:
                    z = pts[0][2]+offset[2]
                    if mat not in (T,F,L) or any(p[2]!=pts[0][2] for p in pts):
                        continue
                    if mat==L and z<12: continue
                    shape = [(origin+k*(p[1]+offset[1]),y+k*(p[0]+offset[0])) for p in pts]
                    code = {F:'182d48',T:'38557a',L:'9ebfef'}[mat]
                    if kind=='sump': code = '0c1b32'
                    if kind=='collar': code = 'bddafd'
                    if kind=='pad': code = '2a4567'
                    if kind=='slab':
                        code = '47678e' if z>=8.65 else '35537b'
                        if z<3: code='304e70'
                    poly(shape,code,z)
                    if kind in ('sump','pad','slab'):
                        for p,q in zip(shape,shape[1:]+shape[:1]):
                            line(*p,*q,'88a9d1' if kind=='sump' else '1b3554',
                                 1 if k>1 else .7,z+.02)

    def route(x1,x2,y):
        x=x1
        while x<x2-10:
            line(x,y,min(x+10,x2-10),y,cyan,1.8)
            x+=16
        poly([(x2,y),(x2-12,y-5),(x2-10,y),(x2-12,y+5)],cyan,69)
        disc(x1,y,3.6)
    def dimension(x0,x1,y):
        line(x0,y,x1,y,muted)
        for x in (x0,x1):
            line(x,y-5,x,y+5,muted)
    # Main map. Flight is to the right, with world +X down the page.
    label(48,42,'Recognizer canyon',35)
    label(1232,42,'FLIGHT PLAN    /    METRES',16,cyan,'RIGHT',1.2)
    line(48,74,1232,74)
    origin,y,k = 410,269,.5
    footprint(spaces,origin,y,k)
    route(90,1210,y)
    for x in (520,750,980):
        poly([(x+7,y),(x-4,y-5),(x-4,y+5)],cyan,70)
    label(90,201,'Pit',19,white,'CENTER')
    line(90,218,90,241,muted)
    label(169,163,'Passage',19,white,'CENTER')
    line(169,181,169,241,muted)
    label(48,395,'Slab plain',19)
    line(145,395,212,395,muted)
    dimension(410,1210,184)
    label(810,155,'Straight canyon   /   1,600 m',22,white,'CENTER')
    disc(410,y,7,gold)
    disc(410,y,3,'0a1527',72)
    line(410,y+8,410,367,gold,1.2,70)
    line(410,367,439,367,gold,1.2,70)
    label(450,367,'Entry   (0, 0, 0)',18,gold)
    label(1210,361,'Open end',18,muted,'RIGHT')
    label(760,367,'Flight along -Z',18,cyan)
    line(760,389,875,389,cyan,1.6)
    poly([(880,389),(869,384),(869,394)],cyan,68)
    for i in range(5):
        rect(1060+30*i,419,1090+30*i,423,white if i%2==0 else rule)
    label(1059,403,'0',15,muted)
    label(1210,403,'300 m',15,muted,'RIGHT')
    line(48,456,1232,456)
    line(660,478,660,685)
    # Enlarged court and passage. The same top faces are rendered at 4x.
    label(48,483,'01    /    PIT AND PASSAGE',16,cyan,tracking=1.14)
    label(646,483,'4x',16,muted,'RIGHT')
    footprint([PIT,LINK],1414,598,2)
    route(134,642,598)
    dimension(78,190,672)
    label(134,572,'56 m',17,white,'CENTER')
    # Section cuts normally through an unrecessed panel.
    label(683,483,'02    /    CANYON SECTION',16,cyan,tracking=1.14)
    cx,base,scale = 854,683,3.55
    xl,xr,top = cx-24*scale,cx+24*scale,base-44*scale
    for x,sign in ((xl,1),(xr,-1)):
        rect(x,top,x-sign*32,base,'38557a')
        line(x,top,x,base,muted)
        rect(x,base-15*scale,x+sign*1.2*scale,base-8.25*scale,'9ebfef',67)
    line(xl-32,base,xr+32,base,muted,1.3)
    line(xl-49,top,xl-49,base,muted)
    for t in (top,base):
        line(xl-54,t,xl-44,t,muted)
    label(xl-58,(top+base)/2,'44 m',16,muted,'RIGHT')
    dimension(xl,xr,top-8)
    label(cx,top-21,'48 m',16,white,'CENTER')
    craft.elevation(scene,cx,base-20*scale,scale)
    line(cx+9*scale,base-20*scale,981,base-20*scale,'628fff',1,68)
    label(996,547,'45.6 m',23)
    label(996,572,'Clear between ledges',17,muted)
    label(996,612,'18.4 x 15 m',23)
    label(996,637,'Recognizer',17,muted)
    for code,group in faces.items():
        verts,polys = [],[]
        for face in group:
            polys.append(tuple(range(len(verts),len(verts)+len(face))))
            verts.extend(face)
        mesh = bpy.data.meshes.new('Plan')
        mesh.from_pydata(verts,[],polys)
        mesh.materials.append(flat(code))
        scene.collection.objects.link(bpy.data.objects.new('Plan',mesh))
    render(scene,'plan.png')


def main():
    pit()
    passage()
    plain()
    canyon()
    export_glb()
    selected = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    export_vehicle_look()
    if selected==['glb']:
        return
    craft = Recognizer()
    for shot in SHOTS:
        if not selected or shot in selected:
            scene = setup()
            project = frame(shot,scene)
            proof_geometry(scene,shot,project)
            if shot in POSES:
                craft.place(scene,shot,project)
            render(scene,'entry.png' if shot=='entry' else 'match-00h'+shot+'.0s.png')
    if not selected or 'plan' in selected:
        plan(craft)


if __name__ == '__main__':
    main()
