"""Build the MCP architecture in glTF coordinates. Python 3.9+ or Blender 4.2.
Run check_interior.py on the binary for geometry and integration tests.
"""
from collections import defaultdict
from math import cos, sin, sqrt, tau, radians
from pathlib import Path
import json
import struct

ROOT = Path(__file__).resolve().parent
STEP = tau/32
ROOM, SPRING, DRUM = 27.32, 25.22, 25.5
LEDGE, WALL, CLEAR = 6.56, 7.16, 10.55
GATE, RIDGE = (12.6, 34.5), 11.82
FLOOR, INLAY = .03, .06
BEAM, JOIN, POINT = 7, 10.5, (0, 3, 0)
UP, DOWN = (0, 1, 0), (0, -1, 0)

# One material per optical behaviour. Colours in the palette are sRGB.
# The optional tints in the geometry below are constant across entire polygons.
materials = {}


def material(name, rgb, emit=None, alpha=1, rough=.85, metal=.05):
    def decode(c):
        v = c/255
        return v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4
    pbr = dict(baseColorFactor=[*(decode(v) for v in bytes.fromhex(rgb)), alpha],
               roughnessFactor=rough, metallicFactor=metal)
    item = dict(name='MCP_'+name, pbrMetallicRoughness=pbr)
    if emit:
        item['emissiveFactor'] = emit
    if alpha < 1:
        item.update(alphaMode='BLEND')
    materials[name] = item
    return name


DECK = material('Deck', '90b1d6')
RAMP = material('Ramp', '8faed7')
CASING = material('Casing', '172347', (.002, .003, .008))
STEP_EDGE = material('Detail_Step', '516d93')
SPINE = material('Detail_RampSpine', '405d88')
RAMP_RED = material('Detail_RampRed', '843947')
LAMP = material('Detail_CasingLamp', 'd9ebff', (.65, .78, .95))
SILL = material('Detail_CasingRail', '659bcc', (.15, .34, .6))

PANELS = material('Interior_Panels', '314572', (.002, .004, .012))
GLASS = material('Detail_PanelSlot', 'b3d5fc', (.6, .84, 1))
PILOT = material('Detail_PanelPilot', '779fcd', (.16, .38, .68))
TRACE = material('Detail_PanelLine', '416190', (.029, .084, .165))
VAULT = material('Interior_Vault', 'aacbea', (.003, .005, .014))
CONTACT = material('Interior_Contact', 'ffe9cb', (1, .245, .09))
SHAFT_RING = material('Detail_ShaftRing', 'ffe9cb', (1, .245, .09))
SHAFT_LIGHT = material('Detail_ShaftLight', '91bade', (.18, .41, .76))
SHAFT_RED = material('Detail_ShaftRed', 'cd5039', (.91, .14, .072))
CIRCUIT = material('Interior_Circuit', '202c48', (.006, .009, .016))
LANE = material('Approach', '263859', (.006, .01, .021))
LANE_EDGE = material('Detail_ApproachLight', '73a2ce', (.107, .237, .4))
LANE_JOINT = material('Detail_ApproachJoint', '17243e')
DIAL = material('Interior_Dial', '645a86', (.03, .009, .025))
APRON = material('Interior_Apron', '8a364a', (.123, .018, .024))
JOINT = material('Detail_DialJoint', '1c213e', (.006, .007, .015))
INDEX = material('Detail_DialIndex', '9faddd', (.34, .35, .59))
STOP = material('Detail_Stop', 'ffc6aa', (1, .52, .29))
STATUS = material('Detail_DialRed', 'e97661', (.72, .175, .103))
ORBIT = material('Interior_Orbit', '343e61', (.01, .014, .032))
MARK = material('Detail_OrbitRed', '973042', (.17, .014, .022))
RIM = material('Detail_OrbitLight', '5e83ac', (.06, .126, .24))

PLATE = material('Shield_Plate', 'd9d5ff', (.384, .391, .642), rough=.58, metal=.14)
WING = material('Shield_Flank', 'afb4eb', (.223, .236, .46))
BEVEL = material('Shield_Bevel', '727cc0', (.084, .09, .24))
RETURN = material('Shield_Return', '423f70', (.036, .029, .098))
INNER = material('Shield_Inner', '8f75b5', (.11, .068, .176))
LIP = material('Shield_Lip', 'efdbff', (.716, .56, .79))
CORE = material('Interior_Core', '4f3232', (1, .86, .73), rough=.46, metal=0)
HALO = material('Interior_Halo', 'ff3920', (1, .075, .024), .018, metal=0)
VEIL = material('Interior_FluxVeil', 'ff9254', (1, .31, .1), .24, metal=0)
RAYS, FLUX = [], []
for suffix, light, opacity in [
        ('',        (1., .731, .34), .72),
        ('Amber',   (1., .148, .019), .93),
        ('Scarlet', (.463, .009, .004), .983)]:
    RAYS.append(material('Nexus_Rays'+suffix, '39120b', light, metal=0))
    FLUX.append(material('Interior_Flux'+suffix, '39120b', light, opacity, metal=0))


def mix(a, b, t):
    return tuple(x+(y-x)*t for x, y in zip(a, b))


def radial(i, r):
    return r*sin(i*STEP), r*cos(i*STEP)


def pt(p, y):
    return p[0], y, p[1]


def polar(i, r, y):
    return pt(radial(i, r), y)


def diff(a, b):
    return tuple(x-y for x, y in zip(a, b))


def dot(a, b):
    return sum(x*y for x, y in zip(a, b))


def normal(a, b, c):
    x, y, z = diff(b, a)
    u, v, w = diff(c, a)
    n = y*w-z*v, z*u-x*w, x*v-y*u
    length = sqrt(dot(n, n))
    assert length > 1e-6, (a, b, c)
    return tuple(round(k/length, 7) for k in n)


class Mesh:
    def __init__(self, name):
        self.name = 'MCP_'+name
        self.groups = defaultdict(list)

    def face(self, points, toward, mat, tint=None):
        # Triangles from a quad remain adjacent within the primitive.
        # Preserve the same first vertex when reversing a mirrored quad.
        p = [tuple(round(x, 7) or 0. for x in v) for v in points]
        if dot(normal(*p[:3]), toward) < 0:
            p = p[:1]+p[:0:-1]
        color = (255,)*3 if tint is None else (round(tint*255),)*3
        for j in range(1, len(p)-1):
            tri = p[0], p[j], p[j+1]
            n = normal(*tri)
            assert dot(n, toward) > 0, (mat, tri)
            self.groups[mat].extend((v, n, color) for v in tri)


plinth, column, cones, plate = [Mesh(k) for k in
                              ('Plinth', 'Beam_Column', 'Nexus', 'Shield_Plate')]
face = plinth.face


def panel(a, b, y, h, toward, mat, tint=None):
    face([pt(a, y), pt(b, y), pt(b, h), pt(a, h)], toward, mat, tint)


def band(i, j, r, h, s, k, toward, mat, tint=None):
    face([polar(i, r, h), polar(j, r, h), polar(j, s, k), polar(i, s, k)],
         toward, mat, tint)


def paving(points, mat=CIRCUIT, tint=None):
    face([pt(p, FLOOR if mat == CIRCUIT else INLAY) for p in points], UP, mat, tint)


# Keep the four nominal tread radii, with a broad bevel at each drop.
# Chord cuts are shared by all adjacent pieces, including the ramp spandrels.
PROFILE = [(25.5, 7.29), (35.3, 5.916), (36.7, 5.53), (46.2, 4.136),
           (47.6, 3.74), (57.2, 2.282), (58.6, 1.88), (70., .24)]


def collision():
    # Match the existing winding, six-place rounding and ordering. There
    # are two rim chords per chamber bay, with the two ramps closing the arc.
    regions = [[radial(i,ROOM), radial(i,70), radial(i+.5,70),
                radial(i+1,70), radial(i+1,ROOM)] for i in range(3,29)]
    cheek = [radial(3,ROOM), GATE]+[radial(i,70) for i in (1.5,2,2.5,3)]
    regions.extend([cheek,[(-x,z) for x,z in reversed(cheek)]])
    solids = [[[round(x,6),round(z,6)] for x,z in reversed(region)] for region in regions]
    return dict(solids=solids,beam=dict(x=0,z=0,radius=BEAM),
                entrance=dict(x=0,z=GATE[1],width=2*GATE[0]))


def outside():
    for m in range(6, 58):
        i, j = m/2, (m+1)/2
        out = polar((i+j)/2, 1, 0)
        # Two chords share one colour, for a 32-panel pitch. Confine the
        # red lines to the steeper ramps where they keep their screen width.
        sector = min(m,63-m)
        shade = (.82, .99, .72, .91, .84, 1., .77, .92)[(sector//2) % 8]
        for k, ((r, h), (s, y)) in enumerate(zip(PROFILE, PROFILE[1:])):
            if k % 2:
                band(i, j, r, h, s, y, UP, STEP_EDGE)
            else:
                band(i, j, r, h, s, y, UP, DECK, shade)
        # The cut edge uses the deck finish, without a dark outline.
        band(i, j, 70, 0, 70, .24, out, DECK, shade)
        a, b = radial(i, DRUM), radial(j, DRUM)
        if sector % 2 or sector==6:
            panel(a, b, 7.29, 14.85, out, CASING)
        else:
            left, right = mix(a,b,.25), mix(a,b,.75)
            low, high = (9.1, 13.04) if sector % 4 else (9.75, 12.39)
            panel(a, b, 7.29, low, out, CASING)
            panel(a, left, low, high, out, CASING)
            panel(left, right, low, high, out, LAMP)
            panel(right, b, low, high, out, CASING)
            panel(a, b, high, 14.85, out, CASING)

    for m in range(64):
        i, j = m/2, (m+1)/2
        band(i, j, DRUM, 14.85, 26.8, 15.44, polar(i+.25, 1, 0), DECK, .64)
        band(i, j, 26.8, 15.44, 20.22, 15.44, UP, CASING)


def split_ramp(sign):
    def side(r):
        return radial(sign*(3-(r-36.7)/33.3), r)

    a, g, p = radial(sign*3, ROOM), (sign*GATE[0], GATE[1]), radial(sign*1.5, 70)
    b = side(36.7)
    inward = (-sign, 0, 0)
    def ramp_section(r):
        f = (r-36.7)/33.3
        y = RIDGE+(.24-RIDGE)*f
        return pt(mix(g, p, f), y), pt(side(r), y)

    for k in range(2, len(PROFILE)-1):
        r, h = PROFILE[k]
        s, y = PROFILE[k+1]
        # Fill the widening transition between the split ramp and the disc.
        def row(radius, height):
            q = 3-.5*(radius-36.7)/33.3
            return [pt(side(radius), height), polar(sign*q, radius, height),
                    polar(sign*3, radius, height)]
        lo, hi = row(r, h), row(s, y)
        for j in (0, 1):
            points = [lo[j], hi[j], hi[j+1]]
            if k != 2:
                points.append(lo[j+1])
            face(points, UP, STEP_EDGE if k % 2 else DECK, None if k % 2 else .91)
        l0, r0 = ramp_section(r)
        l1, r1 = ramp_section(s)
        abutment = [lo[0], r0, r1]
        if s < 70:
            abutment.append(hi[0])
        face(abutment, (sign, 0, 0), CASING)
        for u, v, mat, tint in [(0, .32, RAMP, 1.), (.32, .54, SPINE, None),
                                (.54, .74, RAMP_RED, None), (.74, 1, RAMP, .86)]:
            face([mix(l0,r0,u), mix(l0,r0,v), mix(l1,r1,v), mix(l1,r1,u)],
                 UP, mat, tint)
    panel(p, side(70), 0, .24, (0,0,1), RAMP)
    for i in (2,2.5):
        band(sign*i,sign*(i+.5),70,0,70,.24,(0,0,1),DECK,.91)
    # Shoulder and joint at the side of the drum.
    e, d = polar(sign*3, DRUM, 7.29), polar(sign*3, DRUM, 14.85)
    face([pt(g, RIDGE), pt(b, RIDGE), d], UP, RAMP, .62)
    face([pt(b, RIDGE), pt(b, 5.53), e, d], (sign, 0, 0), CASING)

    # Cheek. The long rail stops before the wall gets too low. Each
    # light occupies a real opening in the surrounding dark panel.
    def along(t):
        return mix(g, p, t)
    def cheek(u, v, lo, hi, mat=CASING):
        panel(along(u), along(v), lo, hi, inward, mat)
    def roof(t):
        return pt(along(t), RIDGE+(.24-RIDGE)*t)
    cheek(0, .66, 0, 1.35)
    cheek(0, .66, 1.35, 2.55, SILL)
    cheek(0, .4, 2.55, 3.85)
    for j in range(3):
        t = .05+j*.125
        cheek(j*.125, t, 3.85, 5.85)
        cheek(t, t+.04, 3.85, 5.85, LAMP)
        cheek(t+.04, (j+1)*.125, 3.85, 5.85)
    cheek(.375, .4, 3.85, 5.85)
    for u, v, h in [(0, .4, 5.85), (.4, .66, 2.55), (.66, 1, 0)]:
        face([pt(along(u),h), pt(along(v),h), roof(v), roof(u)], inward, CASING)
    # Gate returns inside the jamb, above and below the stepped spring.
    end = radial(sign*3, SPRING)
    for x, z, y0, y1 in [(a,a,0,LEDGE), (a,end,LEDGE,WALL), (end,end,WALL,CLEAR)]:
        face([pt(g,y0),pt(x,y0),pt(z,y1),pt(g,y1)], inward, PANELS)
    def inset(t):
        x, z = mix(g, a, t)
        return x-sign*.05, z
    panel(inset(.12), inset(.24), 1.4, 5.1, inward, PILOT)


def entrance():
    for sign in (-1, 1):
        split_ramp(sign)
    for m in range(-6, 6):
        i, j = m/2, (m+1)/2
        g, h = [(GATE[0]*k/3, GATE[1]) for k in (i, j)]
        face([pt(g,RIDGE),pt(h,RIDGE),polar(j,DRUM,14.85),polar(i,DRUM,14.85)],
             UP, RAMP, (.66, .91, 1., .83, .97, .67)[int(abs(m+.5))])
        panel(g, h, CLEAR, RIDGE, (0,0,1), LAMP if m in (-5,4) else CASING)
    for i in range(-3, 3):
        j = i+1
        g, h = [(GATE[0]*k/3, GATE[1]) for k in (i,j)]
        paving([g, h, radial(j,ROOM), radial(i,ROOM)])
        face([pt(v,CLEAR) for v in (g,h,radial(j,SPRING),radial(i,SPRING))],
             DOWN, PANELS, 1. if i in (-2,1) else .63)

    # Approach tiles extend under the bridge as far as the circular register.
    left, front = radial(-1.5, 70), radial(1.5, 70)
    paving([left, front, GATE, (-GATE[0], GATE[1])])
    for sign in (-1, 1):
        def lane_point(row, col):
            w, z = row
            x = (0, w*.63, w*.63+1.35, w)[col]
            return sign*x, z
        g, p = GATE, front
        rows = [(12.6, 25.2), g]+[mix(g,p,t) for t in (.215,.256,.465,.506,.715,.756,1.)]
        for i, (lo, hi) in enumerate(zip(rows, rows[1:])):
            for j in range(3):
                mat = LANE_EDGE if j == 1 else (LANE_JOINT if i in (2,4,6) else LANE)
                paving([lane_point(lo,j), lane_point(lo,j+1),
                        lane_point(hi,j+1), lane_point(hi,j)], mat,
                       .48 if mat == LANE and j == 2 else None)


def chamber_floor():
    # Open the floor inside the lower cone's swept radius. No hidden disc
    # crosses the rays, and no upward face competes with the host ground.
    for i in range(32):
        a, b = radial(i, ROOM), radial(i+1, ROOM)
        for j in (0, 1):
            k = i+j/2
            paving([radial(k,7.2),radial(k+.5,7.2),mix(a,b,(j+1)/2),mix(a,b,j/2)])

    # A single tessellated layer. Cut sectors on common chords instead of
    # drawing one ring on another. Opposite halves of each key are mirrored.
    for i in range(16):
        for sign in (-1, 1):
            def loc(t, r):
                a = int(t >= .5)*.5
                return mix(radial(2*i+sign*a,r), radial(2*i+sign*(a+.5),r), 2*(t-a))

            def tile(r, s, a, b, mat, tint=None):
                cuts = [a,.5,b] if a < .5 < b else [a,b]
                for u, v in zip(cuts, cuts[1:]):
                    paving([loc(u,r),loc(v,r),loc(v,s),loc(u,s)],mat,tint)
            tile(7.2, 7.52, 0, 1, STOP)
            tile(7.52, 8.12, 0, .86, APRON, .75 if i%2 else 1.)
            tile(8.12, 8.35, 0, 1, STATUS)
            tile(9.08, 9.35, 0, .87, INDEX)
            tile(9.35, 11.66, 0, .87, DIAL, .72 if i%2 else 1.)
            tile(11.66, 11.96, 0, 1, JOINT)
            tile(11.96, 12.23, 0, .41, STATUS)
            tile(12.23, 12.63, 0, 1, JOINT)
            # Stepped joints divide the broad blue orbit into 16 bays.
            for r, s, edge in [(12.63,17.4,.953),(17.4,19.26,.88),(19.26,21.7,.953)]:
                fill = .68 if i%2 else .84
                tile(r,s,0,.062, MARK if r>15 and i%2==0 else JOINT)
                tile(r,s,.062,.68, ORBIT, fill)
                tile(r,s,.68,.81, ORBIT, 1. if i%2==0 else .85)
                tile(r,s,.81,edge, ORBIT, fill)
            tile(21.7, 22.06, 0, 1, JOINT)
            tile(22.06, 22.32, 0, .86, RIM)
            tile(22.32, 23.73, 0, .95, ORBIT, .49)
            tile(23.73, 24.13, 0, 1, JOINT)


def walls():
    # Half bays, from the centreline of a luminous slit to the next post.
    # Fold the chamfer out into the solid (+radius) for a recessed reveal.
    for m in range(3,29):
        i, j = (m,m+1) if m%2==0 else (m+1,m)
        inside = polar(m+.5,-1,0)

        def line(t, r=ROOM):
            return mix(radial(i,r), radial(j,r), t)

        def wall(u,v,y,h,mat=PANELS,tint=None,r=ROOM):
            panel(line(u,r),line(v,r),y,h,inside,mat,tint)

        wall(0,1,0,.55,PANELS,.18)
        wall(0,1,.55,.78,TRACE)
        wall(0,1,.78,1.03,PANELS,.35)
        wall(.64,.84,1.03,LEDGE,PANELS,.89)
        wall(.84,1,1.03,LEDGE,PANELS,.43)
        wall(.59,.64,1.03,LEDGE,TRACE)
        # The recessed bay narrows at its head. Tie its four bevels
        # directly into the frame and leave the middle open for the lamp.
        def reveal(t,y,depth=0):
            return pt(line(t,ROOM+depth),y)
        for y, h, u, v in [(1.03,2.24,.51,.51),(2.24,5.37,.51,.26),(5.37,6.31,.26,.26)]:
            face([reveal(u,y),reveal(v,h),reveal(.59,h),reveal(.59,y)],inside,PANELS,.51)
            lo, hi = max(1.26,y), min(6.08,h)
            a = reveal(u-.055,lo,.21)
            b = reveal(v-.055,hi,.21)
            face([reveal(u,y),reveal(v,h),b,a],inside,PANELS,.98)
            face([reveal(.049,lo,.21),a,b,reveal(.049,hi,.21)],inside,PANELS,.16)
        for y,h,w in [(1.03,1.26,.51),(6.31,6.08,.26)]:
            face([reveal(0,y),reveal(w,y),reveal(w-.055,h,.21),reveal(0,h,.21)],
                 inside,PANELS,.56)
        wall(0,.049,1.26,2.0,PANELS,.16,ROOM+.21)
        wall(0,.049,2.,5.84,GLASS,None,ROOM+.21)
        wall(0,.049,5.84,6.08,PANELS,.16,ROOM+.21)
        wall(0,.59,6.31,LEDGE,PANELS,.44)
        band(m,m+1,ROOM,LEDGE,SPRING,WALL,DOWN,VAULT,.39)
        wall(0,1,WALL,7.38,TRACE,None,SPRING)
        wall(0,.05,7.38,8.09,PANELS,.49,SPRING)
        wall(0,.05,8.09,9.27,PILOT,None,SPRING)
        wall(0,.05,9.27,CLEAR,PANELS,.49,SPRING)
        wall(.05,.43,7.38,CLEAR,PANELS,.28,SPRING)
        for u,v,tint in [(.43,.67,.48),(.67,.75,.95),(.75,1.,.48)]:
            wall(u,v,7.38,9.12,PANELS,tint,SPRING)
            wall(u,v,9.12,9.36,TRACE,None,SPRING)
            wall(u,v,9.36,CLEAR,PANELS,tint,SPRING)


def ceiling():
    # Pleated annular soffit. The rib and its neighbours share a profile
    # edge at each fold, so there are no buried ribs crossing the liner.
    spine = [(SPRING,CLEAR),(24.45,10.84),(20.4,11.05),(16.72,13.12),
             (16.72,16.),(16.72,17.36),(19.85,22.5)]
    valley = [(SPRING,CLEAR),(24.45,11.95),(20.4,15.),(20.15,15.4),
              (20.15,16.),(18.65,17.1),(19.85,17.1)]
    for i in range(0,32,2):
        for sign in (-1,1):
            def profile(k, shape):
                return [polar(k,r,h) for r,h in shape]
            l = profile(i,spine)
            r = profile(i+sign*.217,spine)
            v = profile(i+sign,valley)
            r[0] = mix(l[0], v[0], .217)
            for k in range(len(spine)-1):
                toward = DOWN if k<3 else polar(i,-1,0)
                face([l[k],r[k],r[k+1],l[k+1]], toward, VAULT,
                     (.61,.54,.92,.51,.46,.38)[k])
                slope = (-1,-1,-1,-.09,-.09,1)[k]
                face([r[k],v[k],v[k+1],r[k+1]], polar(i+sign,-1,slope), VAULT,
                     (.47,.21,.16,.32,.28,.18)[k]*(1 if sign>0 else .64))

            # Angular flutes in the bore, with a pale line and a warm
            # rectangular contact at the top of the long recessed field.
            inside = polar(i+.5*sign,-1,0)
            def shaft(u,v,lo,hi,mat,tint=None):
                a,b = i+sign*u, i+sign*v
                band(a,b,19.85,lo,19.85,hi,inside,mat,tint)
            shaft(0,.217,22.5,33.4,SHAFT_LIGHT)
            shaft(0,.217,33.4,34.2,PANELS)
            shaft(0,.217,34.2,35.05,SHAFT_RED)
            shaft(0,.217,35.05,36.4,PANELS)
            face([r[-1],v[-1],polar(i+sign,19.85,36.4),
                  polar(i+sign*.217,19.85,36.4)],inside,PANELS,.51)
            # Cut to the same chords as the wall at the top of the shaft.
            q = polar(i,17.45,36.4)
            end = polar(i+sign,17.45,36.4)
            t = polar(i+sign*.217,19.85,36.4)
            face([q,polar(i,19.85,36.4),t,mix(q,end,.217)],DOWN,VAULT,.52)
            face([mix(q,end,.217),t,polar(i+sign,19.85,36.4),end],DOWN,VAULT,.52)

    for i in range(32):
        inside = polar(i+.5,-1,0)
        for r,h,s,y,mat,c in [
            (17.45,36.4,17.45,37.4,VAULT,.22),
            (17.45,37.4,17.76,37.4,SHAFT_RING,None),
            (17.76,37.4,17.76,39,VAULT,.54),
            (17.76,39,16.42,39,VAULT,.37),
            (16.42,39,16.42,48,PANELS,.54 if i%2 else 1.),
            (16.42,48,14.35,48,VAULT,.67),
            (14.35,48,14.35,49.7,VAULT,.23),
            (14.35,49.7,12.38,49.7,VAULT,.48),
            (12.38,49.7,12.38,51.4,VAULT,.18),
            (12.38,51.4,9.94,51.4,CONTACT,None),
            (9.94,51.4,9.94,54,VAULT,.22)]:
            band(i,i+1,r,h,s,y,inside if r==s else (UP if s>r else DOWN),mat,c)


def beam():
    # Sixteen unequal light crests. The shoulders and troughs use precisely
    # the same angles on the two cones and the full-height fluted jacket.
    for j in range(16):
        mid = 2*j
        w = (.265,.158,.204,.172)[j%4]
        h = (.59,.45,.55,.49)[j%4]
        cuts = [-1,-h,-w,w,h,1]
        for u,v,tone in zip(cuts,cuts[1:],(2,1,0,1,2)):
            i, k = mid+u, mid+v
            out = polar((i+k)/2,1,0)
            for y in (0,JOIN):
                cones.face([POINT,polar(i,BEAM,y),polar(k,BEAM,y)],out,RAYS[tone])
            column.face([polar(i,BEAM,JOIN),polar(k,BEAM,JOIN),polar(k,BEAM,66),polar(i,BEAM,66)],
                        out,FLUX[tone])

    # The luminous inner cylinder is visible from below. Single-sided
    # shells prevent the far side of a band showing through a near one.
    for m in range(48):
        i, j = 32*m/48, 32*(m+1)/48
        out = polar((i+j)/2,1,0)
        for r,h,s,y,mat in [(4.581,JOIN,4.62,30,CORE),(4.62,30,4.62,66,CORE),
                            (4.86,JOIN,4.86,66,VEIL),(5.34,JOIN,5.34,66,VEIL),
                            (7.32,JOIN,7.32,53,HALO),(7.82,JOIN,7.82,53,HALO),
                            (8.50,JOIN,8.50,53,HALO),(9.38,JOIN,9.38,53,HALO),
                            (10.5,JOIN,10.5,48,HALO),(10.5,48,9.64,51.4,HALO),
                            (9.64,51.4,9.64,53,HALO)]:
            column.face([polar(i,r,h),polar(j,r,h),polar(j,s,y),polar(i,s,y)],out,mat)
        column.face([(0,61.98,0),polar(i,1.54,61.98),polar(j,1.54,61.98)],DOWN,CORE)


def shield():
    # One closed, bevelled sector. Four contour loops travel around the
    # perimeter from the front field to its inner, beam-facing counterpart.
    def vertex(a, r, y):
        return r*sin(radians(a)), y-4.6, r*cos(radians(a))-11.3
    def rect(r,w,y):
        return [vertex(t*w,r,h) for h in (y,9.2-y) for t in (-1,-.72,0,.72,1)]
    front = rect(11.6,10.88,.84)
    bevel = rect(11.43,12,.6)
    lip = rect(11.17,12,.6)
    back = rect(11,10.88,.84)
    for grid, d, mat in [(front,1,PLATE),(back,-1,INNER)]:
        for j in range(4):
            surface = WING if d==1 and j in (0,3) else mat
            plate.face([grid[j],grid[j+1],grid[j+6],grid[j+5]],(0,0,d),surface)
    for a,b,side,edge in [(front,bevel,BEVEL,BEVEL),(bevel,lip,RETURN,BEVEL),(lip,back,LIP,LIP)]:
        for start,end,toward,mat in [(0,5,(-1,0,0),side),(4,9,(1,0,0),side)]+[
                (k,k+1,DOWN if k<4 else UP,edge) for k in (0,1,2,3,5,6,7,8)]:
            plate.face([a[start],a[end],b[end],b[start]],toward,mat)


def write_glb(path):
    scene = [dict(name='MCP_Plinth',mesh=0),
             dict(name='MCP_Beam_Spin',children=[3,4]),
             dict(name='MCP_Shield',children=list(range(6,18))),
             dict(name='MCP_Beam_Column',mesh=1),
             dict(name='MCP_Nexus',mesh=2,children=[5]),
             dict(name='MCP_Nexus_Point',translation=POINT)]
    for i in range(12):
        a = tau*i/12
        scene.append(dict(name=f'MCP_Shield_Plate_{i:02}', mesh=3,
                          translation=[11.3*sin(a),4.6,11.3*cos(a)],
                          rotation=[0,sin(a/2),0,cos(a/2)]))
    doc = dict(asset=dict(version='2.0',generator='MCP interior'), scene=0,
               scenes=[dict(nodes=[0,1,2])], nodes=scene, materials=list(materials.values()),
               meshes=[], accessors=[], bufferViews=[])
    blob = bytearray()

    def view(raw, **props):
        blob.extend(bytes(-len(blob)%4))
        doc['bufferViews'].append(dict(buffer=0,byteOffset=len(blob),byteLength=len(raw),**props))
        blob.extend(raw)
        return len(doc['bufferViews'])-1

    def attr(buffer,offset,count,typ,fmt=5126,**data):
        doc['accessors'].append(dict(bufferView=buffer,byteOffset=offset,count=count,
                                     componentType=fmt,type=typ,**data))
        return len(doc['accessors'])-1

    for mesh in (plinth,column,cones,plate):
        primitives = []
        for index, mat in enumerate(materials):
            if mat not in mesh.groups:
                continue
            vertices = {}
            ids = [vertices.setdefault(v,len(vertices)) for v in mesh.groups[mat]]
            tinted = any(c!=(255,255,255) for p,n,c in vertices)
            data = bytearray()
            for p,n,c in vertices:
                data.extend(struct.pack('<6f',*p,*n))
                if tinted:
                    data.extend(bytes((*c,255)))
            v = view(data,byteStride=28 if tinted else 24,target=34962)
            count = len(vertices)
            dims = list(zip(*(struct.unpack('<3f',struct.pack('<3f',*p)) for p,n,c in vertices)))
            attrs = dict(POSITION=attr(v,0,count,'VEC3',min=list(map(min,dims)),max=list(map(max,dims))),
                         NORMAL=attr(v,12,count,'VEC3'))
            if tinted:
                attrs['COLOR_0'] = attr(v,24,count,'VEC4',5121,normalized=True)
            ib = view(struct.pack('<%dH'%len(ids),*ids),target=34963)
            primitives.append(dict(material=index,attributes=attrs,
                                   indices=attr(ib,0,len(ids),'SCALAR',5123)))
        doc['meshes'].append(dict(name=mesh.name,primitives=primitives))
        print(mesh.name, sum(len(g)//3 for g in mesh.groups.values()),'triangles')
    blob.extend(bytes(-len(blob)%4))
    doc['buffers'] = [dict(byteLength=len(blob))]
    meta = json.dumps(doc,separators=(',',':')).encode()
    meta += b' '*(-len(meta)%4)
    path.write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(meta)+len(blob),len(meta),b'JSON')
                     +meta+struct.pack('<I4s',len(blob),b'BIN\0')+blob)
    print(path.name, path.stat().st_size, 'bytes')


if __name__ == '__main__':
    outside()
    entrance()
    chamber_floor()
    walls()
    ceiling()
    beam()
    shield()
    write_glb(ROOT/'mcp_interior.glb')
    path = ROOT/'collision.json'
    payload = (json.dumps(collision(),indent=2)+'\n').encode()
    if not path.exists() or path.read_bytes()!=payload:
        path.write_bytes(payload)
