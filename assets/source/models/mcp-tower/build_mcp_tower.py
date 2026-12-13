"""Build the mesa and MCP in metres. Run with Blender 4.2 -b --factory-startup -P build_mcp_tower.py.
The mesh generator and binary glTF writer also run in plain Python for headless builds.
"""
from collections import defaultdict
from functools import lru_cache
from math import tau, sin, cos, hypot, radians, sqrt, log
from pathlib import Path
import json
import random
import struct
import sys

ROOT = Path(__file__).resolve().parent
GLB = ROOT / 'mcp_tower.glb'
DARK, MID, EDGE, RED, CORE, GLOW, SLOT = range(7)

# sRGB albedo, roughness, metallic, linear emission, alpha. The lighting is
# kept out of the asset. The opaque materials carry local albedo in COLOR_0.
PALETTE = [
    ('Surface_Dark', '3c477b', .77, .12, None, 1.0),
    ('Surface_Mid',  'a1c3ed', .82, .06, None, 1.0),
    ('Edge_Light',   'd1edff', .62, .15, None, 1.0),
    ('Line_Red',     '27030a', .84, .00, (.049, .00035, .0012), 1.0),
    ('Beam_Core',    '4f3232', .46, .00, (1.0, .86, .73), 1.0),
    ('Beam_Glow',    '602414', .76, .00, (1.0, .088, .031), .205),
    ('Slot_Light',   'c1d8fc', .44, .00, (.76, .91, 1.), 1.0),
]


def linear(h):
    def decode(v):
        return v / 12.92 if v <= .04045 else ((v + .055) / 1.055)**2.4
    return tuple(decode(b / 255) for b in bytes.fromhex(h))


ALBEDOS = [linear(p[1]) for p in PALETTE]


def polar(a, r, z, x=0):
    """Zero azimuth faces -Y, with x along the tangent."""
    c, s = cos(a), sin(a)
    return (r*s + x*c, -r*c + x*s, z)


def normal(a, b, c):
    x, y, z = (v-u for u, v in zip(a, b))
    i, j, k = (v-u for u, v in zip(a, c))
    n = (y*k-z*j, z*i-x*k, x*j-y*i)
    length = sqrt(sum(u*u for u in n))
    return tuple(u/length for u in n)


@lru_cache(maxsize=None)
def tint(m, h):
    if not h:
        return (65535,)*4
    return tuple(round(65535*min(1, v/base)) for v, base in zip(linear(h), ALBEDOS[m])) + (65535,)


class Part:
    """One origin-centred mesh. Deduplicate only vertices sharing a split normal and colour."""
    def __init__(self, name):
        self.name = 'MCP_' + name
        self.groups = defaultdict(lambda: ({}, []))

    def face(self, m, points, colour=None, reverse=False):
        if len(points)>3:
            first = normal(*points[:3])
            for i in range(2,len(points)-1):
                next_n = normal(points[0],points[i],points[i+1])
                if sum(a*b for a,b in zip(first,next_n)) < .9999999:
                    for j in range(1,len(points)-1):
                        idx = (0,j,j+1)
                        col = tuple(colour[k] for k in idx) if isinstance(colour,tuple) else colour
                        self.face(m,[points[k] for k in idx],col,reverse)
                    return
        n = normal(*points[:3])
        if reverse:
            n = tuple(-v for v in n)
        n = tuple(round(v, 7) for v in n)
        colours = colour if isinstance(colour, tuple) else (colour,)*len(points)
        lut, indices = self.groups[m]
        vs = []
        for pos, col in zip(points, colours):
            key = (pos, n, tint(m, col))
            vs.append(lut.setdefault(key, len(lut)))
        for i in range(1, len(vs)-1):
            tri = (vs[0], vs[i], vs[i+1])
            indices.extend(tri[::-1] if reverse else tri)

    def lathe(self, segments, profile, phase=0):
        """Walk up the outside, then back down the bore. Each row colours the following band."""
        for i in range(segments):
            a, b = (phase + tau*j/segments for j in (i, i+1))
            for (r, z, m, col), (s, w, *_) in zip(profile, profile[1:]):
                p = [polar(a, r, z), polar(b, r, z), polar(b, s, w), polar(a, s, w)]
                if not r:
                    p.pop(0)
                if not s:
                    p.pop()
                self.face(m, p, col)

    def box(self, a, x0, x1, r0, r1, z0, z1, m, col, side=None, top=None):
        rings = [[polar(a, r, z, x) for r, x in ((r1,x0),(r1,x1),(r0,x1),(r0,x0))]
                 for z in (z0,z1)]
        bottom, lid = rings
        self.face(m, lid, top or col)
        self.face(m, bottom, col, True)
        for j in range(4):
            self.face(m, [bottom[j-1], bottom[j], lid[j], lid[j-1]], (side if j%2==0 else None) or col)


def build_mesa():
    body = Part('Mesa')
    rng = random.Random(4850)
    # A continuous tapered wall under the flutes. Variable angular pitch,
    # cap height and relief break up the specular bands at grazing angles.
    count = 448
    weights = [rng.uniform(.52,1.49) for _ in range(count)]
    scale = tau/sum(weights)
    a = 0
    for w in weights:
        b = a + w*scale
        col = rng.choice(['57678a','657595','7286a2','6a7d9b','5c7193','697f9d'])
        body.face(MID, [polar(a,900,-400),polar(b,900,-400),polar(b,600,0),polar(a,600,0)], col)
        body.face(DARK, [(0,0,-400),polar(b,900,-400),polar(a,900,-400)],'0e132c')
        depth = rng.uniform(1.1,4.7)
        start = rng.uniform(123,149)
        end = rng.uniform(318,347)
        width = rng.uniform(.54,.92)
        cols = [rng.choice(['829abe','9ab3d5','697ea6']), rng.choice(['495778','6479a0','788caf','54688d']),
                rng.choice(['131934','273150','354063'])]
        rows = []
        for h, frac, d in ((start,width*.62,.19),(start+rng.uniform(2,11),width,depth),
                           (end,width,depth),(end+3,.968,depth+1.1),(400,.968,depth+1.1)):
            left = a + (b-a)*.024
            right = left + (b-a)*frac
            r = 600 + .75*h
            rows.append([polar(u,r+offset,-h) for u,offset in
                         ((left,-.26),(left,d),(right,d),(right,-.26))])
        for hi, lo in zip(rows, rows[1:]):
            for j in range(3):
                body.face(MID,[lo[j],lo[j+1],hi[j+1],hi[j]],cols[j])
        body.face(MID, rows[0], col)
        body.face(DARK, rows[-1], '12172d', True)
        a = b
    # Inset parapet and slightly overhanging rectangular merlons.
    body.lathe(384, [(599.9,-.65,MID,'7187ac'), (600,.38,EDGE,'a2bcdd'),
                     (595,.38,MID,'607c9d'),(595,-.1,None,None)])
    for i in range(112):
        a = i*tau/112
        body.box(a,-11.4,11.4,594,600.1,.32,2.38,MID,'65799e','92aed8','94b6de')
    return body


def build_plaza():
    floor = Part('Plaza')
    # A subtle radial value falloff, like the airbrushed blue around the hub.
    rows = [(0,'6d8bbd'),(68,'6d8bbd'),(95,'495f90'),(157,'344876'),
            (277,'203057'),(410,'192a47'),(600,'101c37')]
    for i in range(448):
        a,b = i*tau/448, (i+1)*tau/448
        for (r,c), (s,d) in zip(rows, rows[1:]):
            m = MID if r < 157 else DARK
            if not r:
                floor.face(m, [(0,0,0),polar(a,s,0),polar(b,s,0)],c)
            else:
                floor.face(m,[polar(a,r,0),polar(a,s,0),polar(b,s,0),polar(b,r,0)],(c,d,d,c))
    return floor


def build_lines():
    lines = Part('Plaza_Lines')
    rng = random.Random(5247)
    # Offset the centreline along its normal, so that a sharp spiral has
    # the same physical width as a near-radial trace.
    def ribbon(points, width, z):
        edges = []
        for j,(x,y,_) in enumerate(points):
            if points[0]==points[-1] and j in (0,len(points)-1):
                p,q = points[-2],points[1]
            else:
                p,q = points[max(0,j-1)],points[min(j+1,len(points)-1)]
            dx,dy = q[0]-p[0],q[1]-p[1]
            s = .5*width/hypot(dx,dy)
            edges.append(((x+dy*s,y-dx*s,z),(x-dy*s,y+dx*s,z)))
        for (a,b),(c,d) in zip(edges,edges[1:]):
            lines.face(RED,[a,c,d,b])

    def link_radius(r, angle):
        return r*(1+.015*sin(angle*16)+.003*sin(angle*32))

    # The last family branches from the second link ring.
    families = [(64,.43,.0,.012,68.8),(64,-.40,.29,.014,68.8),
                (48,.095,.61,.016,68.8),(32,-.125,.54,.017,68.8),
                (48,.025,.32,.019,114.0)]
    for count, turn, shift, z, inner in families:
        for i in range(count):
            phase = tau*(i+shift+rng.uniform(-.145,.145))/count
            start = link_radius(inner,phase-.22) if inner==114 else inner
            twist = turn + rng.uniform(-.105,.105)
            tangent = rng.uniform(-.22,.23)
            bend = rng.uniform(-.13,.13) - turn*.52
            points = []
            for j in range(57):
                r = start * (599.15/start)**(j/56)
                theta = phase + twist*log(r/start) + tangent*(1-start/r) + bend*(r-start)/530
                points.append(polar(theta,r,z))
            ribbon(points,rng.uniform(1.12,1.35),z)
    # Short tangential links register the different scales of the web.
    for k,r in enumerate((70,114,191,316,500)):
        n = 96 if k<2 else 128
        points = [polar(tau*i/n+.22*k,link_radius(r,tau*i/n),0) for i in range(n)]
        ribbon(points+[points[0]],1.36,.018)
    return lines


def build_plinth():
    p = Part('Plinth')
    rng = random.Random(4955)
    # Each pair of stripes shares a four-stage stepped slope and a dark riser.
    profile = [(70,0),(70,.24),(58.6,1.88),(58.6,2.07),(47.6,3.74),
               (47.6,3.93),(36.7,5.53),(36.7,5.72),(25.3,7.32)]
    for i in range(192):
        a,c = tau*i/192,tau*(i+1)/192
        b = a + (c-a)*rng.uniform(.69,.89)
        col = rng.choice(['789bc0','94afc4','8dafc9','697fa8','97b8d8'])
        for t,u,m,h in [(a,b,MID,col),(b,c,DARK,'0a1021')]:
            for (r,z),(s,w) in zip(profile,profile[1:]):
                if m==DARK and i%6==3 and s!=r:
                    p.face(RED,[polar(t,r,z),polar(u,r,z),polar(u,s,w),polar(t,s,w)])
                else:
                    p.face(m,[polar(t,r,z),polar(u,r,z),polar(u,s,w),polar(t,s,w)],h if r!=s else '1b2541')
    p.lathe(128,[(25.5,6.87,DARK,'182342'),(25.5,7.34,SLOT,None),(25.5,7.54,DARK,'121939'),
                 (25.5,14.85,MID,'577caa'),(26.8,15.08,MID,'7ca2c1'),(26.8,15.44,DARK,'131939'),
                 (0,15.44,None,None)])
    for i in range(48):
        if i in (0,1,47):
            continue
        a = tau*i/48
        if i%2:
            p.box(a,-.135,.135,25.43,25.56,9.12,11.45,SLOT,None)
        else:
            p.box(a,-.21,.21,25.43,25.56,8.67,12.95,SLOT,None)
            p.box(a,-.19,.19,25.43,25.56,13.95,14.75,EDGE,'a6c6eb')
    # The broad front causeway climbs to the lintel above the light slots.
    # Dark, flared circuit joints split the individual inlaid treads.
    def ramp(u,v,h=0):
        return (u*(7.88-2.18*v),-70.5+46.3*v,.14+14.63*v+h)
    p.face(DARK,[ramp(-1,0),ramp(1,0),ramp(1,1),ramp(-1,1)],'090f22')
    for sign in (-1,1):
        p.face(DARK,[ramp(sign,0),ramp(sign,1),ramp(sign,1,-10),ramp(sign,0,-.14)],'182446',sign>0)
    for j in range(10):
        l = j/5-1
        c = rng.choice(['688699','486287','849fb4','516d81','6487a0'])
        t = rng.uniform(.20,.44)
        rows = [(0,.012), (t-.03,.012),(t,.037),(t+.058,.037),(t+.075,.012),
                (t+.34,.012),(t+.354,.033),(t+.41,.033),(t+.43,.012),(1,.012)]
        for (v,g),(w,h) in zip(rows,rows[1:]):
            p.face(MID,[ramp(l+g,v,.044),ramp(l+.18,v,.044),
                        ramp(l+.18,w,.044),ramp(l+h,w,.044)],c)
        if j in (1,3,5,7,9):
            p.face(RED,[ramp(l-.006,0,.029),ramp(l+.006,0,.029),
                        ramp(l+.006,1,.029),ramp(l-.006,1,.029)])
    return p


def build_tower():
    t = Part('Tower')
    pitch = tau/16
    # Open steel well inside the crown, with a dark bore behind the staggered shields.
    t.lathe(96,[(26.8,15.01,DARK,'101831'),(26.8,73.5,MID,'83a3cb'),
                (26.38,73.5,MID,'415d83'),(26.38,62,DARK,'0b0e21'),(0,62,None,None)])
    for i in range(16):
        seam = i*pitch
        a = seam + pitch/2
        # Thin segmented channel liners, visible above and below the main shields.
        for j in range(8):
            lo = seam+.002 + (pitch-.004)*j/8
            hi = seam+.002 + (pitch-.004)*(j+1)/8
            h = ('769ac5','7da3ce','8cafd4','92b7d2','97b9e3','8daed1','83a3d1','7498c3')[j]
            for r,z,s,w,m,col in [(26.73,15.2,27.48,15.55,EDGE,'9fc6e4'),
                                   (27.48,15.55,27.48,73.85,MID,h),
                                   (27.48,73.85,27.32,74.15,EDGE,'c2e2ff'),
                                   (27.32,74.15,26.36,74.15,EDGE,'92c5ec'),
                                   (26.36,74.15,26.36,73.42,MID,'7b99bc')]:
                t.face(m,[polar(lo,r,z),polar(hi,r,z),polar(hi,s,w),polar(lo,s,w)],col)
        # The long bright spline behind each joint meets the entrance ramp at i=0.
        t.box(seam,-.115,.115,26.69,27.64,15.18,74.08,EDGE,'a8cee9')
        t.box(seam,-.12,.12,27.48,36.64,34.35,54.65,MID,'809bbc','4c618c')
        if i==0:
            t.box(seam,-.32,.32,27.62,27.69,15.4,34.4,RED,None)
            t.box(seam,-.125,.125,36.61,36.73,34.4,54.6,RED,None)
            t.box(seam,-.125,.125,27.62,27.69,54.6,74.11,RED,None)
            t.box(seam,-.09,.09,27.68,27.71,15.4,34.4,SLOT,None)
        # Each heavy shield is made from sections across its thickness. The
        # shoulders widen through a series of facets into the middle belt.
        front = ('10173b','101735','0e1533','141c40')[i%4]
        edge = ('293456','38476b','2e3960','1c284b')[i%4]
        lower = [(15.44,27.42,.17),(21.6,36.55,3.18),(26.6,36.55,3.4),
                 (28.8,36.55,3.52),(30.7,36.55,4.03),(32.1,36.55,4.78),
                 (33.27,36.55,5.61),(34.15,36.55,7.14)]
        rows = lower+[(89-z,r,w) for z,r,w in reversed(lower)]
        loops = []
        for z,r,w in rows:
            # Small bevels carry the blue edge line, the two sides fall back
            # to the liner and leave an actual gap between neighbouring blades.
            bevel = min(.14,w*.33)
            loops.append([polar(a,rad,z,x) for x,rad in
                          ((-w+bevel,r),(w-bevel,r),(w,r-bevel),(.75*w,26.82),
                           (-.75*w,26.82),(-w,r-bevel))])
        for k,(low,high) in enumerate(zip(loops,loops[1:])):
            tip = k in (0,len(loops)-2)
            for j in range(6):
                mat,col = [(DARK,front),(MID,'41557d'),(MID,edge),(DARK,'0f1631'),
                           (MID,'536789'),(MID,'6b85ad')][j]
                if tip and j in (2,4):
                    col = '1e2c4c' if j==2 else '5a759e'
                t.face(mat,[low[j],low[(j+1)%6],high[(j+1)%6],high[j]],col)
        t.face(DARK,loops[0],front,True)
        t.face(DARK,loops[-1],front)
        # Twin blades project beyond each shield. Their hooked ends face in
        # opposite directions on the crown and on the skirt.
        for side in (-1,1):
            for up in (False,True):
                def blade(x,r,z):
                    return polar(a,r,89-z if up else z,x*side)
                x0,x1 = 1.96,3.16
                contour = [(26.95,15.51),(35.7,19.67),(40.12,21.94),
                           (40.12,31.93),(35.51,33.26),(26.95,32.9)]
                inside = [blade(x0,r,z) for r,z in contour]
                outside = [blade(x1,r,z) for r,z in contour]
                flip = (side>0) != up
                t.face(DARK,inside,'161e40',not flip)
                t.face(MID,outside,edge,flip)
                for j in range(len(contour)):
                    k = (j+1)%len(contour)
                    h = ('192446','2c3962','18244a','3c5077','1e2949','101632')[j]
                    t.face(MID,[inside[j],inside[k],outside[k],outside[j]],h,flip)
        if i%2==0:
            t.box(a,-.56,.56,36.5,36.67,43.56,45.44,DARK,'080d1c')
            t.box(a,-.39,.39,36.65,36.73,43.98,45.02,RED,None)
    # Recessed concentric rings and the three bevelled violet lips of the emitter.
    t.lathe(96,[(6.05,69,DARK,'0e1630'),(23.6,74.28,DARK,'181632'),
                (23.6,75.93,DARK,'38315a'),(21.92,76.95,DARK,'242045'),
                (21.92,77.75,DARK,'3a335c'),(20.16,78.64,DARK,'201a3d'),
                (20.16,79.48,DARK,'382e52'),(18.41,80.4,DARK,'302646'),
                (10.87,80.4,DARK,'14132e'),(10.87,79.23,DARK,'382952'),
                (10.17,79.23,DARK,'19122f'),(10.17,77.85,DARK,'422e5c'),
                (9.49,77.85,DARK,'14122c'),(9.49,71,MID,'694776'),(6.05,69,None,None)])
    t.lathe(72,[(10.4,62,DARK,'202040'),(10.4,70,DARK,'12172c'),(0,70,None,None)])
    return t


def build_beam():
    beam, pole = Part('Beam'), Part('Beam_Pole')
    z,top = 66,1566
    # Shorter sections near the lens prevent very narrow 1.5 km triangles.
    levels = [z,96,168,360,720,top]
    pole.lathe(32,[(0,62,DARK,'212b4a'),(1.5,62,MID,'6785a5')]+
               [(1.5,h,MID,'6785a5') for h in levels[1:-1]]+
               [(1.5,top+.25,EDGE,'bbd9f1'),(0,top+.25,None,None)])
    beam.lathe(64,[(1.48,z,CORE,None)]+[(4.62,h,CORE,None) for h in levels]+[(1.48,top,None,None)])
    # The back half of each shell shows only beyond the opaque white core.
    # All shells have the same tint so their blending order is immaterial.
    for r in (4.90,5.15,5.52,5.98,6.51,7.22):
        beam.lathe(48,[(r,h,GLOW,None) for h in reversed(levels)])
    return beam,pole


def build():
    return [build_mesa(),build_plaza(),build_lines(),build_plinth(),build_tower(),*build_beam()]


def yup(p):
    return p[0],p[2],-p[1]


def export_glb(parts):
    """Write the same indexed primitives in Blender and in command-line Python.
    Interleaved position, split normal and normalized RGBA16, no extensions.
    """
    doc = dict(asset=dict(version='2.0',generator='MCP procedural mesh builder'),
               scene=0,scenes=[dict(nodes=list(range(len(parts))))],
               materials=[],nodes=[],meshes=[],accessors=[],bufferViews=[])
    data = bytearray()
    for i,(name,_,rough,metal,emit,alpha) in enumerate(PALETTE):
        mat = dict(name='MCP_'+name, pbrMetallicRoughness=dict(
            baseColorFactor=[*ALBEDOS[i],alpha], metallicFactor=metal,roughnessFactor=rough))
        if emit:
            mat.update(emissiveFactor=list(emit))
        if alpha<1:
            mat.update(alphaMode='BLEND')
        doc['materials'].append(mat)

    def start():
        data.extend(bytes(-len(data)%4))
        return len(data)

    def view(offset,target,**kwargs):
        doc['bufferViews'].append(dict(buffer=0,byteOffset=offset,byteLength=len(data)-offset,
                                       target=target,**kwargs))
        return len(doc['bufferViews'])-1

    def accessor(v,offset,n,fmt,t,**kwargs):
        doc['accessors'].append(dict(bufferView=v,byteOffset=offset,count=n,
                                     componentType=fmt,type=t,**kwargs))
        return len(doc['accessors'])-1

    for number,part in enumerate(parts):
        prims = []
        doc['nodes'].append(dict(name=part.name,mesh=number))
        doc['meshes'].append(dict(name=part.name,primitives=prims))
        for m,(vertices,indices) in sorted(part.groups.items()):
            n = len(vertices)
            off = start()
            coloured = m<=EDGE
            pack = struct.Struct('<6f4H' if coloured else '<6f')
            for pos,norm,colour in vertices:
                data.extend(pack.pack(*yup(pos),*yup(norm),*(colour if coloured else ())))
            vb = view(off,34962,byteStride=pack.size)
            xyz = list(zip(*(struct.unpack_from('<3f',data,off+j*pack.size) for j in range(n))))
            attr = dict(POSITION=accessor(vb,0,n,5126,'VEC3',min=list(map(min,xyz)),max=list(map(max,xyz))),
                        NORMAL=accessor(vb,12,n,5126,'VEC3'))
            if coloured:
                attr['COLOR_0'] = accessor(vb,24,n,5123,'VEC4',normalized=True)
            off = start()
            assert n<65536
            data.extend(struct.pack('<%dH'%len(indices),*indices))
            ib = view(off,34963)
            prims.append(dict(attributes=attr,indices=accessor(ib,0,len(indices),5123,'SCALAR'),material=m))
    doc['buffers'] = [dict(byteLength=start())]
    meta = json.dumps(doc,separators=(',',':')).encode()
    meta += b' '*(-len(meta)%4)
    with GLB.open('wb') as f:
        f.write(struct.pack('<4sIII4s',b'glTF',2,28+len(meta)+len(data),len(meta),b'JSON'))
        f.write(meta)
        f.write(struct.pack('<I4s',len(data),b'BIN\0'))
        f.write(data)
    total = sum(len(ind)//3 for p in parts for _,ind in p.groups.values())
    print(f'{GLB.name}: {total:,} triangles / {GLB.stat().st_size:,} bytes')
    assert total < 80000 and GLB.stat().st_size < 6000000


# Shot number, orbit radius, altitude, target altitude, azimuth, bank,
# horizontal focal length in pixels, image coordinate of target.
SHOTS = [
    (4875,310,19,38.5,2,0,990,755,350),
    (4955,115,1.85,7.9,-.55,0,1380,717,424),
    (5135,219,165,46,3.6,6,1788,893,451),
    (5247,222,395,40,14,14,839,898,324),
    # A shifted lens compresses the apparent taper of the 600 to 900 m wall.
    (4850,5980,-480,-11726.744,0,0,1546.39,640,3760.53),
]

# Direction towards the light, irradiance, colour. All fill lights are
# unshadowed. The key casts the long sharp shadows between the blades.
SUNS = [
    ((.92,-.34,.56), 2.58, (.91,.96,1.)),
    ((-.81,.45,.25), 1.63, (.68,.81,1.)),
    ((-.32,-1.,.12), .57, (.64,.76,1.)),
    ((.03,.02,1.), .65, (.81,.87,1.)),
    ((.45,-.65,-.73), 1.17, (.50,.82,1.)),
]


# Unshadowed grazing light picks out the narrow ribs on both sides in 4850.
WALL_SUNS = [
    ((1.,.14,.11), 6.10, (.89,.95,1.)),
    ((-.81,.45,.25), .048, (.62,.68,1.)),
    ((-.32,-1.,.12), .038, (.36,.52,1.)),
    ((.03,.02,1.), .047, (.52,.57,1.)),
    ((.35,-.7,-.72), .035, (.55,.71,1.)),
]


def build_scene(parts):
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = 1
    scene.render.engine = 'BLENDER_EEVEE_NEXT'
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.render.film_transparent = False
    scene.render.dither_intensity = 0
    scene.eevee.taa_render_samples = 32
    scene.view_settings.view_transform = 'Standard'
    scene.world = bpy.data.worlds.new('Black')
    scene.world.color = (0,0,0)

    mats = []
    for i,(name,_,rough,metal,emit,opacity) in enumerate(PALETTE):
        mat = bpy.data.materials.new('MCP_'+name)
        mat.use_nodes = True
        mat.use_backface_culling = True
        mat.diffuse_color = (*ALBEDOS[i],opacity)
        tree = mat.node_tree
        bsdf = tree.nodes.get('Principled BSDF')
        bsdf.inputs['Base Color'].default_value = (*ALBEDOS[i],1)
        bsdf.inputs['Metallic'].default_value = metal
        bsdf.inputs['Roughness'].default_value = rough
        bsdf.inputs['Alpha'].default_value = opacity
        if emit:
            bsdf.inputs['Emission Color'].default_value = (*emit,1)
            bsdf.inputs['Emission Strength'].default_value = 1
        else:
            colour = tree.nodes.new('ShaderNodeVertexColor')
            colour.layer_name = 'Albedo'
            colour.location = (-460,300)
            tree.links.new(colour.outputs['Color'],bsdf.inputs['Base Color'])
        if opacity < 1:
            mat.surface_render_method = 'BLENDED'
            if hasattr(mat, 'use_transparency_overlap'):
                mat.use_transparency_overlap = True
        mats.append(mat)

    for part in parts:
        coords, faces, albedo, slots = [], [], [], []
        for m,(vertices,indices) in sorted(part.groups.items()):
            offset = len(coords)
            for pos,_,colour in vertices:
                coords.append(pos)
                albedo.extend([a*b/65535 for a,b in zip(ALBEDOS[m],colour)]+[1.0])
            for j in range(0,len(indices),3):
                faces.append(tuple(offset+v for v in indices[j:j+3]))
                slots.append(m)
        mesh = bpy.data.meshes.new(part.name)
        mesh.from_pydata(coords,[],faces)
        mesh.polygons.foreach_set('use_smooth',[False]*len(faces))
        for mat in mats:
            mesh.materials.append(mat)
        mesh.polygons.foreach_set('material_index',slots)
        attribute = mesh.color_attributes.new(name='Albedo',type='FLOAT_COLOR',domain='POINT')
        attribute.data.foreach_set('color',albedo)
        mesh.update()
        obj = bpy.data.objects.new(part.name,mesh)
        scene.collection.objects.link(obj)

    return scene


def set_lighting(scene, lights, *, shadows=True):
    import bpy
    from mathutils import Vector
    for obj in list(scene.objects):
        if obj.type=='LIGHT':
            bpy.data.objects.remove(obj,do_unlink=True)
    for i,(direction,power,colour) in enumerate(lights):
        data = bpy.data.lights.new('Studio %d'%i,'SUN')
        data.energy = power
        data.color = colour
        # Keep grazing reflections from washing out the dark red plaza strips.
        data.specular_factor = 0.04
        data.use_shadow = shadows and i == 0
        data.angle = radians(1.5)
        sun = bpy.data.objects.new(data.name,data)
        scene.collection.objects.link(sun)
        sun.rotation_euler = Vector(direction).to_track_quat('Z','Y').to_euler()
        sun.location = Vector(direction)*100



def render_views(scene):
    import bpy
    from mathutils import Vector, Quaternion
    output = ROOT / 'renders-eevee'
    output.mkdir(exist_ok=True)
    for number,dist,height,aim,az,roll,f,cx,cy in SHOTS:
        wall = number == 4850
        set_lighting(scene, WALL_SUNS if wall else SUNS, shadows=not wall)
        name = 'match-%s'%number
        cam = bpy.data.cameras.new(name)
        cam.type = 'PERSP'
        cam.clip_start,cam.clip_end = 1.0,4500
        cam.sensor_fit = 'HORIZONTAL'
        cam.sensor_width = 36
        cam.lens = f*36/1280
        cam.shift_x,cam.shift_y = (640-cx)/1280,(cy-360)/1280
        obj = bpy.data.objects.new(name,cam)
        scene.collection.objects.link(obj)
        obj.location = polar(radians(az),dist,height)
        view = Vector((0,0,aim))-obj.location
        obj.rotation_mode = 'QUATERNION'
        obj.rotation_quaternion = view.to_track_quat('-Z','Y') @ Quaternion((0,0,1),radians(roll))
        scene.camera = obj
        scene.render.filepath = str(output / (name + '.png'))
        bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    model = build()
    export_glb(model)
    try:
        import bpy
    except ModuleNotFoundError:
        pass  # Plain Python exports the same GLB without the Blender previews.
    else:
        world = build_scene(model)
        if '--export-only' not in sys.argv:
            render_views(world)
