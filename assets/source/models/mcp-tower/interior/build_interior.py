"""Blender 4.2 -b --factory-startup --python-exit-code 1 -P build_interior.py
Metres, glTF coordinates throughout. The signed angle starts at the gate (+Z).
"""
from collections import defaultdict
from math import cos, sin, tau, hypot, radians
from pathlib import Path
import json
import struct
import zlib

import bpy
import numpy as np

ROOT = Path(__file__).resolve().parent
STEP = tau/32
ROOM = 27.32
DRUM = 25.5
SPRING = 25.22
LEDGE = 6.56
WALL = 7.16
GATE = (12.6, 34.5)
CLEAR = 10.55
BEAM = 7
JOIN = 10.5
POINT = (0,3,0)
COUNT, ARC, FACETS = 12, radians(24), 6
INNER, OUTER = 11, 11.6
BOTTOM, TOP = .6, 8.6
PIVOT, MID_Y = (INNER+OUTER)/2, (BOTTOM+TOP)/2
SLICES = 48
PROFILE = [(DRUM,7.29), (36.7,5.72), (36.7,5.53), (47.6,3.93),
           (47.6,3.74), (58.6,2.07), (58.6,1.88), (70,.24), (70,0)]


def radial(i,r):
    return sin(i*STEP)*r, cos(i*STEP)*r


def pt(xz,y):
    return xz[0], y, xz[1]


def ring(i,r,y):
    return pt(radial(i,r),y)


def mix(a,b,t):
    return tuple(i*(1-t)+j*t for i,j in zip(a,b))


def linear(rgb):
    return [(x/255/12.92 if x <= 10 else ((x/255+.055)/1.055)**2.4)
            for x in bytes.fromhex(rgb)]


def png(pixels):
    """RGB(A) texture, top row first. No time stamps or external files."""
    h,w,n = pixels.shape
    def chunk(kind,blob):
        return struct.pack('>I',len(blob)) + kind + blob + struct.pack('>I',zlib.crc32(kind+blob))
    head = struct.pack('>IIBBBBB',w,h,8,2 if n==3 else 6,0,0,0)
    raw = np.clip(pixels+.5,0,255).astype(np.uint8).reshape(h,w*n)
    raw[:,n:] -= raw[:,:-n]
    data = np.column_stack((np.ones(h,np.uint8),raw)).tobytes()
    return b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',head)+chunk(b'IDAT',zlib.compress(data,8))+chunk(b'IEND',b'')


def grid(w,h):
    return (np.arange(w,dtype='f')[None,:]+.5)/w,(np.arange(h,dtype='f')[:,None]+.5)/h


def paint(w,h,color):
    image = np.empty((h,w,3),dtype='f')
    image[:] = color
    return image


def glow(img,value,color):
    for channel,intensity in enumerate(color):
        img[:,:,channel] += intensity*value


def floor_map():
    # One continuous inlay, including the approach. Work in strips for memory.
    w,h = 3072,5120
    u,v = grid(w,h)
    x = abs(60*u-30)
    result = []
    for start in range(0,h,128):
        z = 100*v[start:start+128]-30
        r = np.hypot(x,z)
        a = np.arctan2(x,z)/STEP
        sector = np.floor((a+1)/2)
        d = np.abs((a+1)%2-1)
        t = d*r*STEP
        edge = (1-d)*r*STEP
        img = paint(w,len(z),(22,35,64))
        ramp = (z>0)&(r>24)
        img[ramp] = (32,50,78)
        img[ramp & (x<7.4)] = (38,58,88)
        rail = 7.65 + .14*np.maximum(0,z-36)
        panel = (z+np.maximum(0,x-5)*.68)%8.8
        img[ramp & ((panel<.13)|(abs(x-rail)<.36)|(abs(x-4.6)<.06))] = (6,12,30)
        img[ramp & (x>rail+.36)] *= .70
        img[ramp & (x>rail+2.7)] *= .58
        img[ramp & (abs(x-rail)<.079)] = (153,205,242)
        img[ramp & (abs(x-rail-.56)<.095) & (panel<2.55)] = (96,160,211)
        glow(img,ramp*np.exp(-abs(x-rail)*2.55),(14,40,60))
        # Shouldered dark joints follow the 16 tower fins.
        img[r<=26.35] = (33,51,83)
        img[(r<23.9)&(sector%2==1)] = (39,58,92)
        img[(r<23.9)&(r>21.8)] *= .75
        img[(r<23.9)&(d>.61)&(d<.89)] *= 1.23
        img[(r<24.15)&(edge<.10+np.clip(.36-abs(r-19)*.28,0,.24))] = (5,9,23)
        img[(r<23.9)&(t<.062)&(r>11)] = (10,17,40)
        img[(abs(r-23.98)<.13)|(abs(r-21.8)<.075)|(abs(r-12.55)<.14)] = (8,12,29)
        img[(abs(r-22.25)<.058)&(d<.89)] = (90,133,178)
        img[(r>16.8)&(r<21.8)&(t<.057)&(sector%2==0)] = (122,35,64)
        # A broken pale register around the continuous red stop circle.
        img[(r<12.35)&(r>8)] = (16,21,48)
        img[(r<11.86)&(r>9.2)&(d<.84)] = (66,82,120)
        img[(r<11.86)&(r>9.2)&(d<.84)&(sector%2==1)] = (47,63,101)
        img[(abs(r-9.25)<.092)&(d<.84)] = (181,198,237)
        img[(abs(r-12.04)<.06)&(d<.38)] = (239,142,110)
        img[abs(r-8.12)<.045] = (197,91,80)
        img[r<7] = (152,59,49)
        glow(img,np.exp(-np.maximum(0,r-6.2)*.193),(121,32,27))
        glow(img,np.exp(-abs(r-7)*1.52),(91,50,25))
        glow(img,np.exp(-abs(r-26.7)*1.3)*np.exp(-t*1.3)*(a>3),(19,47,72))
        glow(img,(z>6.7)*np.exp(-abs(x)*.32)*np.exp(-abs(z-7)*.089),(94,25,16))
        img[abs(r-7)<.14] = (255,218,171)
        result.append(img.reshape(len(z)//2,2,w//2,2,3).mean((1,3)))
    return png(np.concatenate(result))


def panels():
    """Two-column atlas. Cell coordinates run left to right, bottom to top."""
    w,h = 1024,512
    u,v = grid(w,h)
    v = 1-v
    d = abs(u-.5)*2
    bay = paint(w,h,(21,26,57))
    shoulder = .24+.33*np.clip((.73-v)/.5,0,1)
    bay[d<shoulder] = (31,44,81)
    bay[d<shoulder-.045] = (14,18,43)
    bay[(d>.63)&(d<.96)&(v>.08)&(v<.96)] = (42,59,96)
    bay[(d>.63)&(d<.66)&(v>.08)&(v<.96)] = (93,139,181)
    bay[(d>.87)&(v<.13)] = (51,78,121)
    bay[((v<.062)|(v>.937))[:,0]] *= .48
    bay[(v>.069)&(v<.083)&(d>=0)] = (78,128,170)
    bay[(v>.86)&(v<.872)&(d>.42)] = (112,162,201)
    bay[(v>.93)&(d<.12)] = (92,29,50)
    slot = paint(w,h,(0,0,0))
    f = np.hypot(d,np.maximum(0,abs(v-.48)-.235)*2)
    glow(slot,np.exp(-f*8.4),(48,103,152))
    slot[(d<.039)&(abs(v-.48)<.235)] = (238,250,255)
    slot[(d<.035)&(v>.782)&(v<.865)] = (110,175,255)
    slot[(d>.64)&(d<.81)&(v>.071)&(v<.081)] = (112,182,243)
    drum = paint(w,h,(18,25,57))
    lamp = paint(w,h,(0,0,0))
    for x in (.125,.375,.625,.875):
        long = x in (.125,.625)
        mask = (abs(u-x)<(.015 if long else .01)) & (abs(v-.46)<(.27 if long else .16))
        lamp[mask] = (244,249,255)
        if long:
            drum[(abs(u-x)<.015)&(v>.86)&(v<.973)] = (162,195,230)
    lamp[v[:,0]<.024] = (198,219,255)
    deck = paint(w,h,(9,15,34))
    for i in range(24):
        c = [(120,155,192),(148,175,196),(141,175,201),(105,127,168),(151,184,216)][(i*7+i//4)%5]
        width = .75+(i*11%5)*.029
        deck[:,((u*24>=i)&(u*24<i+width))[0]] = c
        if i%6==3:
            deck[:,((u*24>=i+width)&(u*24<i+1))[0]] = (80,8,20)
    deck[v[:,0]<.034] *= .24
    # Split ramp and gate bridge carry the original stepped joints.
    ramp = paint(w,h,(7,13,30))
    for j in range(6):
        shift=.2+(j*11%5)*.047
        cut=.087+.12*((abs(v-shift)<.05)|(abs(v-shift-.39)<.028))
        ramp[(u*6-j>cut)&(u*6-j<.94)] = [(119,155,199),(73,99,140),(141,164,201)][j%3]
        if j%2:
            ramp[:,(abs(u*6-j)<.044)[0]] = (119,20,39)
    cheek = paint(w,h,(25,34,69))
    cheek[((v>.135)&(v<.82))[:,0]] = (41,58,95)
    cheek[(v>.16)&(v<.77)&(u<.91)] = (17,25,54)
    cheek[((v>.884)&(v<.931))[:,0]] = (155,193,221)
    cheek[v[:,0]>.983] = (96,134,189)
    cheek_lit = paint(w,h,(0,0,0))
    cheek_lit[((v>.126)&(v<.145))[:,0]] = (113,179,242)
    for j in range(4):
        t = .13+j*.215
        cheek_lit[(abs(u-t)<.005)&(v>.31)&(v<.59)] = (185,224,255)
    flute = paint(w,h,(43,48,95))
    s = .37+.47*np.minimum(1,abs(v-.56)*2.4)
    flute[d<s] = (20,27,61)
    flute[:,(d>.92)[0]] = (13,18,47)
    flute[abs(d-s)<.031] = (99,145,191)
    flute[:,(d<.13)[0]] = (47,68,108)
    flute_light = paint(w,h,(0,0,0))
    flute_light[(d<.027)&(v>.19)&(v<.835)] = (121,176,231)
    flute_light[(d<.069)&(v>.884)&(v<.931)] = (255,116,81)
    lintel = paint(w,h,(18,26,59))
    lintel[:,(d>.74)[0]] = (60,81,131)
    lintel[:,(d>.96)[0]] = (142,186,216)
    lintel[((v<.039)|(v>.974))[:,0]] = (103,145,183)
    line = paint(w,h,(0,0,0))
    line[(v>.08)&(v<.107)&(d<.85)] = (120,191,247)
    line[(d>.791)&(d<.82)&(v>.24)&(v<.84)] = (217,242,255)
    shelf = paint(w,h,(50,66,97))
    shelf[v[:,0]>.79] = (103,144,186)
    rail = paint(w,h,(0,0,0))
    rail[((v>.81)&(v<.876))[:,0]] = (78,123,174)
    rail[(d<.048)&(v>.58)&(v<.87)] = (126,185,237)
    black = paint(w,h,(0,0,0))
    def pack(cells):
        return png(np.vstack([np.hstack(cells[i:i+2]) for i in range(0,len(cells),2)]))
    return (pack([bay,drum,deck,ramp,cheek,flute,lintel,shelf]),
            pack([slot,lamp,black,black,cheek_lit,flute_light,line,rail]))


def flutes(angle,r):
    """Vary the width and exposure of adjacent rays, repeating every 60°."""
    phase = angle*6
    crest = .5+.5*np.cos(4*phase)
    peak = crest**(1.9+.72*np.cos(phase)+.48*np.sin(phase))
    peak *= .78-.14*np.cos(2*phase)-.16*np.sin(phase)+.08*np.cos(phase)
    # Let the bands dissolve at the tip, where they would be subpixel.
    energy = (1-np.exp(-r*11))*(.53+.47*r**.8)
    img = np.empty((*np.broadcast_shapes(angle.shape,r.shape),3),dtype='f')
    img[:] = (132,20,16)
    glow(img,energy*(.24+.76*crest),(107,62,16))
    glow(img,energy*peak**.54,(91,84,34))
    glow(img,energy*peak**2.2,(0,101,142))
    glow(img,np.exp(-r*9),(118,87,9))
    glow(img,np.exp(-r*39),(34,143,162))
    return img


def beam_map():
    # Four broad flutes per repeat at the join fade into the old filaments.
    u,v = grid(512,512)
    rgba = np.empty((512,512,4),dtype='f')
    rgba[:,:,:3] = (255,177,113)
    a = 25+16*np.cos(u*tau*3)
    for i,width in ((.12,.007),(.16,.004),(.44,.021),(.68,.005),(.84,.011)):
        stripe = np.exp(-abs(u-i)/width)
        a += 143*stripe
        glow(rgba[:,:,:3],stripe,(8,85,158))
    rgba[:,:,3] = a+61*np.exp(-v*17)
    foot = np.exp(-((1-v)*13)**2)
    rgba[:,:,:3] += foot[:,:,None]*(flutes(u*tau/6,np.ones_like(u))-rgba[:,:,:3])
    rgba[:,:,3] += foot*(255-rgba[:,:,3])
    return png(rgba)


def rays_map():
    """Polar UVs keep each flute aimed at the exact tip, even within a triangle."""
    # A 60° wedge, padded for bilinear filtering, repeats six times.
    u,v = grid(256,256)
    x,z = (u-.5)/.96,(v-.02)/.96
    r = np.hypot(x,z)
    return png(flutes(np.arctan2(x,z),np.minimum(1,r)))


def plate_map():
    """Outer enamel, bright inner surface and the cut edges share one atlas."""
    u,v = grid(256,256)
    x = abs(2*u-1)
    y = abs(2*v-1)
    outer = paint(256,256,(96,107,161))
    glow(outer,np.exp(-((v-.54)*2.25)**2-.21*x**2),(121,123,99))
    glow(outer,x**5,(-61,-63,-49))
    glow(outer,np.exp((x-1)*65),(-82,-80,-86))
    glow(outer,np.exp((y-1)*65),(-26,-26,-24))
    glow(outer,np.exp(-abs(x-.976)*190),(33,36,47))
    glow(outer,np.exp((y-1)*8),(40,28,21))
    # The inside reflects more of the warm beam at the wide ends of the cones.
    inner = paint(256,256,(42,52,109))
    glow(inner,np.exp(-((v-.33)*3.8)**2-.55*x**2),(57,53,42))
    glow(inner,np.exp(-v*4.1)+np.exp(-(1-v)*7.5),(150,101,67))
    glow(inner,x**8,(-44,-46,-42))
    glow(inner,np.exp((y-1)*31),(31,36,38))
    # End returns and upper/lower lips. U points towards the source.
    edge = paint(256,256,(29,34,73))
    glow(edge,u**1.8,(114,96,116))
    glow(edge,np.exp((u-1)*9),(100,86,53))
    glow(edge,np.exp(-abs(u-.085)*54),(92,99,109))
    lip = paint(256,256,(88,97,152))
    glow(lip,v**1.3,(148,125,94))
    return png(np.vstack((np.hstack((outer,inner)),np.hstack((edge,lip)))))


# Shared material factors match context/build_mcp_tower.py.
DARK,MID,EDGE,SKIN,FLOOR,FLUX,HALO,COPPER,CORE,EMITTER,RAYS,PLATE = range(12)
# name, albedo, roughness, metal, linear emission, alpha, diffuse/emission maps
MATS = [
    ('Surface_Dark','3c477b',.77,.12,None,1,None,None),
    ('Surface_Mid','a1c3ed',.82,.06,None,1,None,None),
    ('Edge_Light','d1edff',.62,.15,None,1,None,None),
    ('Interior_Panels','ffffff',.85,.05,(.93,.96,1.),1,0,1),
    ('Interior_Circuit','e4dce2',.9,.07,(.32,.23,.20),1,2,2),
    ('Interior_Flux','ffb689',.82,0,(1,.65,.48),1,3,3),
    ('Interior_Halo','ff3920',.88,0,(1,.075,.024),.037,None,None),
    ('Interior_Contact','ffe9cb',.69,0,(1,.245,.09),1,None,None),
    ('Interior_Core','4f3232',.46,0,(1,.86,.73),1,None,None),
    ('Beam_Core','4f3232',.46,0,(1,.86,.73),1,None,None),
    ('Nexus_Rays','963e31',.85,0,(1,.93,.87),1,4,4),
    ('Shield_Plate','f3eaff',.48,.2,(.52,.48,.59),1,5,5),
]


def uv(cell,u,v):
    return ((cell%2+.004+.992*u)/2,(cell//2+.008+.984*(1-v))/4)


def sub(cell,u0=0,u1=1,v0=0,v1=1):
    return [uv(cell,u,v) for u,v in ((u0,v0),(u1,v0),(u1,v1),(u0,v1))]


UP,DOWN = (0,1,0),(0,-1,0)
faces = defaultdict(list)
totals = defaultdict(int)
section = 'outside'


def face(points,direction,mat=DARK,tint='ffffff',coords=None):
    """Fan triangulate convex panels with split geometric normals."""
    if coords is None:
        coords = [(0,0)]*len(points)
    colors = [tint]*len(points) if isinstance(tint,str) else tint
    for i in range(1,len(points)-1):
        ids = [0,i,i+1]
        a,b,c = (points[j] for j in ids)
        n = np.cross(np.subtract(b,a),np.subtract(c,a))
        length = np.linalg.norm(n)
        assert length > 1e-6, points
        if np.dot(n,direction)<0:
            ids.reverse()
            n = -n
        n = tuple(np.round(n/length,7))
        for j in ids:
            color = tuple(min(1,v/base) for v,base in zip(linear(colors[j]),linear(MATS[mat][1])))
            faces[mat].append((points[j],n,color,coords[j]))
        totals[section] += 1


def band(i,j,r,h,s,k,mat,tint='ffffff',coords=None,inward=True):
    direction = ring((i+j)/2, -1 if inward else 1, -1 if inward else 1)
    face([ring(i,r,h),ring(j,r,h),ring(j,s,k),ring(i,s,k)],direction,mat,tint,coords)


def ground(poly):
    face([pt(p,0) for p in poly],UP,FLOOR,coords=[((x+30)/60,(z+30)/100) for x,z in poly])


def mirror(p,sign):
    return sign*p[0],p[1]


def solids():
    # 26 annular sectors. Two outer chords to each inner wall panel.
    a,g,p = radial(3,ROOM),GATE,radial(1.5,70)
    regions = [[radial(i,ROOM),radial(i,70),radial(i+.5,70),radial(i+1,70),
                radial(i+1,ROOM)] for i in range(3,29)]
    cheek = [a,g,p,radial(2,70),radial(2.5,70),radial(3,70)]
    regions += [cheek,[mirror(m,-1) for m in cheek[::-1]]]
    polygons = []
    for region in regions:
        poly = [[round(x,6),round(z,6)] for x,z in region[::-1]]
        for i,b in enumerate(poly):
            a,c = poly[i-1],poly[(i+1)%len(poly)]
            assert (b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0])>0
        polygons.append(poly)
    return dict(solids=polygons,beam=dict(x=0,z=0,radius=BEAM),
                entrance=dict(x=0,z=g[1],width=2*g[0]))


def outside():
    # Faceted skirt follows the original four rises. Leave space for the
    # two sloping halves of the split ramp between the skirt and portal.
    for m in range(6,58):
        i,j = m/2,(m+1)/2
        for (r,h),(s,k) in zip(PROFILE,PROFILE[1:]):
            if r==s:
                band(i,j,r,h,s,k,DARK,'141d39',inward=False)
            else:
                a = i%4/4
                band(i,j,r,h,s,k,SKIN,coords=sub(2,a,a+.125),inward=False)
        # Keep the original vertical drum and its alternation of 48 slots.
        u = ((m-6)%6)/6
        band(i,j,DRUM,7.29,DRUM,14.85,SKIN,coords=sub(1,u,u+1/6),inward=False)
    for m in range(64):
        i,j = m/2,(m+1)/2
        band(i,j,25.5,14.85,26.8,15.08,MID,'577caa',inward=False)
        band(i,j,26.8,15.08,26.8,15.44,MID,'7ca2c1',inward=False)
        band(i,j,26.8,15.44,20.22,15.44,DARK,'121632',inward=False)


def entrance():
    global section
    front = radial(1.5,70)
    top = 11.82
    for sign in (-1,1):
        a,g,p = [mirror(x,sign) for x in (radial(3,ROOM),GATE,front)]
        # Land the outer edge of each split ramp at the next chord of the
        # circular rim. The remaining wedge stitches into the stepped skirt.
        def side(r):
            f = (r-36.7)/(70-36.7)
            return radial(sign*(3-f),r)
        b = side(36.7)
        for (r,h),(s,k) in zip(PROFILE[1:],PROFILE[2:]):
            def row(r,h):
                return [pt(side(r),h),ring(sign*(3-.5*(r-36.7)/33.3),r,h),ring(sign*3,r,h)]
            lo,hi = row(r,h),row(s,k)
            for j in (0,1):
                edge = [lo[j],lo[j+1],hi[j+1],hi[j]]
                if r==36.7:
                    if s==r:
                        continue
                    edge.pop(1)
                if s==r:
                    face(edge,(sign*.5,0,1),DARK,'141d39')
                else:
                    face(edge,UP,SKIN,coords=[uv(2,.75+(q-1)*.125*(rad-36.7)/33.3,v)
                        for q,rad,v in ([(j,r,0),(j+1,s,1),(j,s,1)] if r==36.7 else
                                        [(j,r,0),(j+1,r,0),(j+1,s,1),(j,s,1)])])
        # Match the side wall to every vertical riser. The ramp itself is
        # continuous above them. Its visible inner edge runs from g to p.
        def ridge(r):
            return top+(.24-top)*(r-36.7)/33.3
        for (r,h),(s,k) in zip(PROFILE[2:],PROFILE[3:]):
            if r==s:
                continue
            f0,f1 = (r-36.7)/33.3,(s-36.7)/33.3
            face([pt(mix(g,p,f0),ridge(r)),pt(side(r),ridge(r)),
                  pt(side(s),ridge(s)),pt(mix(g,p,f1),ridge(s))],UP,SKIN,coords=sub(3,0,1,f0,f1))
            sidewall = [pt(side(r),h),pt(side(s),k),pt(side(s),ridge(s)),pt(side(r),ridge(r))]
            if s==70:
                sidewall.pop(2)
            face(sidewall,(sign,0,0),MID,'293c68')
        face([pt(p,0),pt(side(70),0),pt(side(70),.24),pt(p,.24)],(0,0,1),DARK,'141d39')
        # Joint to the drum along the 33.75 degree radial cut.
        d = ring(sign*3,25.5,14.85)
        e = ring(sign*3,DRUM,7.29)
        face([pt(g,top),pt(b,top),d],UP,MID,'526d99')
        face([pt(b,top),pt(b,5.72),e],(sign,0,0),DARK,'243558')
        face([pt(b,top),e,d],(sign,0,0),MID,'314a76')
        section = 'gate'
        face([pt(p,0),pt(g,0),pt(g,top),pt(p,.24)],(-sign,0,0),SKIN,coords=sub(4))
        # Beyond the jamb, the shelf steps outwards below the skirt. Keep the
        # soffit full-height right to the spring of the vault.
        end = radial(sign*3,SPRING)
        for p0,p1,y0,y1 in [(a,a,0,LEDGE),(a,end,LEDGE,WALL),(end,end,WALL,CLEAR)]:
            edge = [pt(g,y0),pt(p0,y0),pt(p1,y1),pt(g,y1)]
            face(edge,(-sign,0,0),SKIN,coords=sub(6,0,1,y0/CLEAR,y1/CLEAR))
        section = 'outside'
    section = 'gate'
    # The portal's soffit runs exactly from the mouth to the chamber arc.
    for m in range(-6,6):
        i,j = m/2,(m+1)/2
        l,r = (GATE[0]*k/3 for k in (i,j))
        u0,u1 = (m+6)/12,(m+7)/12
        g,h = (l,GATE[1]),(r,GATE[1])
        face([pt(g,top),pt(h,top),ring(j,25.5,14.85),ring(i,25.5,14.85)],
             UP,SKIN,coords=sub(3,u0,u1))
        face([pt(g,CLEAR),pt(h,CLEAR),pt(h,top),pt(g,top)],(0,0,1),SKIN,coords=sub(6,u0,u1))
    for i in range(-3,3):
        j = i+1
        l,r = (GATE[0]*k/3 for k in (i,j))
        g,h = (l,GATE[1]),(r,GATE[1])
        arc = [radial(k,ROOM) for k in (j,i)]
        ground([g,h,*arc])
        ceiling = (g,h,radial(j,SPRING),radial(i,SPRING))
        face([pt(v,CLEAR) for v in ceiling],DOWN,SKIN,coords=sub(5,(i%2)/2,(i%2+1)/2))
    ground([mirror(front,-1),front,GATE,mirror(GATE,-1)])


def chamber():
    global section
    section = 'chamber'
    ground([radial(i,ROOM) for i in range(32)])
    for i in range(3,29):
        u = (i-3)%2/2
        band(i,i+1,ROOM,0,ROOM,LEDGE,SKIN,coords=sub(0,u,u+.5,0,.756))
        band(i,i+1,ROOM,LEDGE,SPRING,WALL,SKIN,coords=sub(7,u,u+.5))
        band(i,i+1,SPRING,WALL,SPRING,CLEAR,SKIN,coords=sub(0,u,u+.5,.756,1))
    # Fold the springing of the vault into sixteen deep teeth. There are
    # no freestanding columns. All relief begins above the driving envelope.
    for i in range(32):
        j = i+1
        a,b = (11.95 if k%2 else 10.86 for k in (i,j))
        c,d = (15.0 if k%2 else 12.15 for k in (i,j))
        face([ring(i,SPRING,CLEAR),ring(j,SPRING,CLEAR),ring(j,24.45,b),ring(i,24.45,a)],
             DOWN,MID,'354f82' if i%2 else '5f79a4')
        face([ring(i,24.45,a),ring(j,24.45,b),ring(j,20.15,d),ring(i,20.15,c)],
             DOWN,MID,'2f4371' if i%2 else '1e2c56')
        face([ring(i,20.15,c),ring(j,20.15,d),ring(j,20.15,16),ring(i,20.15,16)],
             ring(i+.5,-1,0),MID,'516891' if i%2 else '3d5380')
        band(i,j,20.15,16,18.65,16,MID,'7797b9')
        band(i,j,18.65,16,18.65,17.1,DARK,'161937')
        band(i,j,18.65,17.1,19.85,17.1,EDGE,'99bfe2')
    # Solid prismatic ribs in radial planes. The feet merge into the vault
    # while the inner ends climb back against the shaft liner.
    contour = [(25.32,10.63),(20.4,11.05),(16.72,13.12),(16.72,17.36),
               (19.9,22.5),(25.32,14.3)]
    for i in range(0,32,2):
        tangent = ring(i+8,1,0)
        def rib(x):
            return [tuple(a+x*b for a,b in zip(ring(i,r,h),tangent)) for r,h in contour]
        left,right = rib(-.8),rib(.8)
        face(left,ring(i-8,1,0),MID,'263962')
        face(right,tangent,MID,'476296')
        for j,c in enumerate(('617da4','accae3','7496c8','436499','273968','1c294a')):
            k = (j+1)%len(contour)
            r,h = contour[j]
            s,y = contour[k]
            face([left[j],right[j],right[k],left[k]],ring(i,h-y,s-r),EDGE,c)

    section = 'shaft'
    for i in range(32):
        j = i+1
        u = (i+1)%2/2
        band(i,j,19.85,17.1,19.85,36.4,SKIN,coords=sub(5,u,u+.5))
        for r,h,s,k,mat,c in [
            (19.85,36.4,17.45,36.4,MID,'66557d'),
            (17.45,36.4,17.45,37.4,DARK,'2d1b3e'),
            (17.45,37.4,17.76,37.4,COPPER,'ffffff'),
            (17.76,37.4,17.76,39,MID,'66547a'),
            (17.76,39,16.42,39,MID,'433969'),
            (16.42,39,16.42,48,SKIN,'ffffff'),
            (16.42,48,14.35,48,MID,'8e6185'),
            (14.35,48,14.35,49.7,DARK,'301b41'),
            (14.35,49.7,12.38,49.7,MID,'794568'),
            (12.38,49.7,12.38,51.4,DARK,'332040'),
            (12.38,51.4,9.94,51.4,COPPER,'ffffff'),
            (9.94,51.4,9.94,54,DARK,'2e1637')]:
            band(i,j,r,h,s,k,mat,c,sub(5,u,u+.5) if mat==SKIN else None)


def beam():
    global section
    section = 'beam'
    # Complete each blended shell before drawing the next. At an oblique
    # view, adjacent angular sectors overlap in projection. Interleaving the
    # shells lets the inner filament cover the outside of the next sector.
    for r in (4.63,5.34,BEAM):
        foot = 1 if r==BEAM else .82
        for i in range(SLICES):
            a,b = 32*i/SLICES,32*(i+1)/SLICES
            u = (i%8)/8
            band(a,b,r,JOIN,r,66,FLUX,coords=[(u,foot),(u+.125,foot),(u+.125,0),(u,0)],
                 inward=False)
    for i in range(SLICES):
        a,b = 32*i/SLICES,32*(i+1)/SLICES
        for r in (7.32,7.82,8.5,9.38,10.5):
            band(a,b,r,JOIN,r,53,HALO,inward=False)
        band(a,b,4.56+.06*JOIN/30,JOIN,4.62,30,CORE,inward=False)
        band(a,b,4.62,30,4.62,66,CORE,inward=False)
        face([(0,61.98,0),ring(a,1.54,61.98),ring(b,1.54,61.98)],DOWN,EMITTER)


def nexus():
    global section
    section = 'nexus'
    for i in range(SLICES):
        a,b = 32*i/SLICES,32*(i+1)/SLICES
        # Use the same rim vertices as the last shell of the shaft.
        offset = (i+4)%8-4
        coords = [(.5,.02)]+[(.5+.96*sin(k*tau/SLICES),.02+.96*cos(k*tau/SLICES))
                             for k in (offset,offset+1)]
        for height in (0,JOIN):
            points = [POINT,ring(a,BEAM,height),ring(b,BEAM,height)]
            face(points,ring((a+b)/2,1,0),RAYS,coords=coords)


def shield_plate():
    """One closed annular sector in pivot space, with its outer face along +Z."""
    global section
    section = 'plate'
    def vertex(i,r,y):
        angle = ARC*(i/FACETS-.5)
        return r*sin(angle),y-MID_Y,r*cos(angle)-PIVOT

    def panel(points,normal,cell,u0=0,u1=1):
        coords = [((cell%2+.004+.992*u)/2,(cell//2+.004+.992*v)/2)
                  for u,v in ((u0,0),(u1,0),(u1,1),(u0,1))]
        face(points,normal,PLATE,coords=coords)

    for i in range(FACETS):
        j = i+1
        for r,sign,cell in [(OUTER,1,0),(INNER,-1,1)]:
            panel([vertex(i,r,TOP),vertex(j,r,TOP),vertex(j,r,BOTTOM),vertex(i,r,BOTTOM)],
                  (0,0,sign),cell,i/FACETS,j/FACETS)
        for y,normal in [(TOP,UP),(BOTTOM,DOWN)]:
            panel([vertex(i,OUTER,y),vertex(j,OUTER,y),vertex(j,INNER,y),vertex(i,INNER,y)],
                  normal,3,i/FACETS,j/FACETS)
    for i,sign in [(0,-1),(FACETS,1)]:
        panel([vertex(i,OUTER,TOP),vertex(i,INNER,TOP),
               vertex(i,INNER,BOTTOM),vertex(i,OUTER,BOTTOM)],(sign,0,0),2)


def write_glb(path):
    """Fixed order, little-endian glTF 2.0, interleaved indexed triangles."""
    blob = bytearray()
    doc = dict(asset=dict(version='2.0',generator='MCP interior'),scene=0,scenes=[dict(nodes=[0,1,2])],
               nodes=[dict(name='MCP_Plinth',mesh=0),
                      dict(name='MCP_Nexus',mesh=1,children=[3]),
                      dict(name='MCP_Shield',children=list(range(4,4+COUNT))),
                      dict(name='MCP_Nexus_Point',translation=POINT)],
               meshes=[dict(name=name,primitives=[]) for name in
                       ('MCP_Plinth','MCP_Nexus','MCP_Shield_Plate')],
               materials=[],accessors=[],bufferViews=[],images=[],textures=[],
               samplers=[dict(magFilter=9729,minFilter=9987,wrapS=10497,wrapT=33071)])
    for i in range(COUNT):
        a = i*tau/COUNT
        doc['nodes'].append(dict(name=f'MCP_Shield_Plate_{i:02}',mesh=2,
                                translation=[PIVOT*sin(a),MID_Y,PIVOT*cos(a)],
                                rotation=[0,sin(a/2),0,cos(a/2)]))

    def add(array,element):
        array.append(element)
        return len(array)-1

    def view(raw,**props):
        blob.extend(bytes(-len(blob)%4))
        index = add(doc['bufferViews'],dict(buffer=0,byteOffset=len(blob),byteLength=len(raw),**props))
        blob.extend(raw)
        return index

    def attr(buffer,offset,count,typ,fmt=5126,**data):
        return add(doc['accessors'],dict(bufferView=buffer,byteOffset=offset,count=count,
                                         componentType=fmt,type=typ,**data))

    for image in (*panels(),floor_map(),beam_map(),rays_map(),plate_map()):
        src = add(doc['images'],dict(mimeType='image/png',bufferView=view(image)))
        doc['textures'].append(dict(sampler=0,source=src))
    for m in [DARK,MID,EDGE,SKIN,FLOOR,COPPER,EMITTER,CORE,FLUX,HALO,RAYS,PLATE]:
        name,color,rough,metal,light,alpha,texture,emit = MATS[m]
        pbr = dict(baseColorFactor=[*linear(color),alpha],roughnessFactor=rough,metallicFactor=metal)
        material = dict(name='MCP_'+name,pbrMetallicRoughness=pbr)
        if texture is not None:
            pbr['baseColorTexture'] = dict(index=texture)
        if emit is not None:
            material['emissiveTexture'] = dict(index=emit)
        if light:
            material['emissiveFactor'] = light
        if alpha<1 or m in (FLUX,CORE):
            material.update(alphaMode='BLEND',doubleSided=(m!=CORE))
        mat = add(doc['materials'],material)
        vertices = {}
        ids = [vertices.setdefault(vertex,len(vertices)) for vertex in faces[m]]
        buf = bytearray()
        for xyz,n,col,st in vertices:
            if m in (CORE,HALO):
                # Ease in the faint outer shells above the seam so they
                # don't make five horizontal cut lines against the ceiling.
                opacity = min(1,.62+.38*xyz[1]/30) if m==CORE else (xyz[1]-JOIN)/(53-JOIN)
                buf.extend(struct.pack('<3f3f4ff',*xyz,*n,1,1,1,opacity,0))
            else:
                buf.extend(struct.pack('<3f3f3f2f',*xyz,*n,*col,*st))
        coords = np.array([p for p,_,_,_ in vertices],dtype='f')
        n = len(vertices)
        vb = view(buf,byteStride=44,target=34962)
        attributes = dict(POSITION=attr(vb,0,n,'VEC3',min=coords.min(0).tolist(),max=coords.max(0).tolist()),
                          NORMAL=attr(vb,12,n,'VEC3'))
        if texture is not None:
            attributes['TEXCOORD_0'] = attr(vb,36,n,'VEC2')
        if m in (CORE,HALO):
            attributes['COLOR_0'] = attr(vb,24,n,'VEC4')
        elif m<=EDGE:
            attributes['COLOR_0'] = attr(vb,24,n,'VEC3')
        ib = view(struct.pack('<%dH'%len(ids),*ids),target=34963)
        mesh_index = {RAYS:1,PLATE:2}.get(m,0)
        doc['meshes'][mesh_index]['primitives'].append(dict(material=mat,attributes=attributes,
                                                   indices=attr(ib,0,len(ids),'SCALAR',5123)))
    blob.extend(bytes(-len(blob)%4))
    doc['buffers'] = [dict(byteLength=len(blob))]
    meta = json.dumps(doc,separators=(',',':')).encode()
    meta += b' '*(-len(meta)%4)
    path.write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(meta)+len(blob),len(meta),b'JSON')
                     +meta+struct.pack('<I4s',len(blob),b'BIN\0')+blob)


def verify(mesh,data):
    """Test the glTF after Blender's import, in tower coordinates."""
    from collections import Counter
    from mathutils.bvhtree import BVHTree

    def edge(a,b):
        return tuple(sorted(tuple(round(x,4) for x in p) for p in (a,b)))

    # The shared radial edges of the solids cancel. Everything else must
    # match a wall segment in the GLB at y = 0, including both ramp feet.
    borders = Counter(edge(poly[i-1],p) for poly in data['solids'] for i,p in enumerate(poly))
    assert set(borders.values())=={1,2}
    outline = {e for e,n in borders.items() if n==1}
    points = [(v.co.x,v.co.z,-v.co.y) for v in mesh.vertices]
    walls,triangles = set(),[]
    for face in mesh.polygons:
        material = mesh.materials[face.material_index].name
        xyz = [points[i] for i in face.vertices]
        if material=='MCP_Interior_Circuit':
            assert all(y==0 for _,y,_ in xyz)
            continue
        if material in ('MCP_Interior_Halo','MCP_Interior_Flux','MCP_Interior_Core','MCP_Beam_Core'):
            continue
        triangles.append(tuple(face.vertices))
        base = [(x,z) for x,y,z in xyz if y==0]
        if len(base)==2:
            walls.add(edge(*base))
    assert walls==outline, walls^outline
    tree = BVHTree.FromPolygons(points,triangles,all_triangles=True)

    def height(x,z):
        return tree.ray_cast((x,.001,z),UP)[3]

    # Check across the entire gate, along the full approach and around the
    # beam, including vertical clearance at the sides of the collision disc.
    for x in np.linspace(-GATE[0]+.01,GATE[0]-.01,51):
        for z in np.linspace(0,70,141):
            assert (height(x,z) or 100) > CLEAR-.002,(x,z)
    for i in range(720):
        for r in (13.5,17,20.5):
            assert (height(*radial(i*32/720,r)) or 100)>CLEAR-.002
    # Minimum radial distance to a wall bounds a complete circular orbit.
    def distance(a,b):
        dx,dz = b[0]-a[0],b[1]-a[1]
        f = max(0,min(1,-(a[0]*dx+a[1]*dz)/(dx*dx+dz*dz)))
        return hypot(a[0]+f*dx,a[1]+f*dz)
    inner = min(distance(*e) for e in outline)
    assert inner-BEAM>20 and 17+3.5<inner and 17-3.5>BEAM
    for y in (.1,3,10.5):
        for x in (-12.59,0,12.59):
            assert tree.ray_cast((x,y,80),(0,0,-1),80)[0] is None
    print(f'{len(walls)} boundary edges match. Minimum wall radius {inner:.4f} m. Gate and orbit clear.')


def verify_assembly():
    """Measure world-space geometry after importing the finished asset."""
    from mathutils import Vector
    from collections import Counter

    def xyz(p):
        return p.x,p.z,-p.y  # Blender Z-up to glTF Y-up

    def vertices(obj):
        return np.array([xyz(obj.matrix_world @ v.co) for v in obj.data.vertices])

    def rounded(points):
        return {tuple(p) for p in np.round(points,5)}

    def check(value,expected):
        np.testing.assert_allclose(value,expected,rtol=0,atol=1e-5)

    scene = bpy.context.scene.objects
    roots = {obj.name for obj in scene if obj.parent is None}
    assert roots=={'MCP_Plinth','MCP_Shield','MCP_Nexus'}
    for name in roots:
        check(np.array(scene[name].matrix_world),np.eye(4))
    nexus,point,shield = (scene[key] for key in ('MCP_Nexus','MCP_Nexus_Point','MCP_Shield'))
    assert point.parent==nexus and point.type=='EMPTY' and len(nexus.children)==1
    check(xyz(point.matrix_world.translation),(0,3,0))
    assert not nexus.data.validate(verbose=True)
    assert nexus.data.materials[0].name=='MCP_Nexus_Rays'
    cone = vertices(nexus)
    assert len(nexus.data.polygons)==totals['nexus']
    for tri in nexus.data.polygons:
        p = cone[list(tri.vertices)]
        tip = np.isclose(p[:,1],3)
        assert tip.sum()==1
        check(p[tip][0],(0,3,0))
        rim = p[~tip]
        assert rim[0,1]==rim[1,1] and rim[0,1] in (0,10.5)
        check(np.hypot(rim[:,0],rim[:,2]),7)
        assert np.dot(np.cross(p[1]-p[0],p[2]-p[0]),rim[0]*[1,0,1])>0
    assert len(rounded(cone[cone[:,1]==0]))==SLICES
    join = rounded(cone[cone[:,1]==10.5])
    assert len(join)==SLICES
    plinth = scene['MCP_Plinth']
    positions = vertices(plinth)
    for layer in ('Core','Flux','Halo'):
        indices = {i for f in plinth.data.polygons
                   if plinth.data.materials[f.material_index].name=='MCP_Interior_'+layer
                   for i in f.vertices}
        p = positions[list(indices)]
        assert p[:,1].min()==10.5
        if layer=='Flux':
            assert join==rounded(p[(p[:,1]==10.5)&(np.hypot(p[:,0],p[:,2])>6.9)])

    assert shield.type=='EMPTY' and len(shield.children)==12
    shared = scene['MCP_Shield_Plate_00'].data
    assert not shared.validate(verbose=True) and len(shared.polygons)==totals['plate']
    assert shared.materials[0].name=='MCP_Shield_Plate'
    intervals = []
    for i in range(12):
        obj = scene[f'MCP_Shield_Plate_{i:02}']
        assert obj.parent==shield and obj.data==shared
        origin = xyz(obj.matrix_world.translation)
        a = radians(30*i)
        check(origin,(11.3*sin(a),4.6,11.3*cos(a)))
        check(xyz(obj.matrix_world.to_3x3() @ Vector((0,-1,0))),(sin(a),0,cos(a)))
        p = vertices(obj)
        r = np.hypot(p[:,0],p[:,2])
        check(np.unique(np.round(r,4)),[11,11.6])
        check(np.unique(np.round(p[:,1],4)),[.6,8.6])
        angle = np.degrees(np.arctan2(p[:,0],p[:,2]))
        angle = (angle-30*i+180)%360-180+30*i
        check([angle.min(),angle.max()],[30*i-12,30*i+12])
        intervals.append((angle.min(),angle.max()))
        assert r.max()<17-3.5
    check([(intervals[(i+1)%12][0]-end)%360 for i,(_,end) in enumerate(intervals)],6)
    # Every directed edge of the plate must have one opposite, even across UV seams.
    pts = [tuple(v.co) for v in shared.vertices]
    edges = Counter((pts[f.vertices[j-1]],pts[k]) for f in shared.polygons
                    for j,k in enumerate(f.vertices))
    assert all(n==1 and edges[b,a]==1 for (a,b),n in edges.items())
    print('Nexus tips and column joint match. 12 shared plates, 24° arcs, 6° gaps, 1.9 m orbit clearance.')


if __name__ == '__main__':
    outside()
    entrance()
    chamber()
    beam()
    nexus()
    shield_plate()
    data = solids()
    glb = ROOT/'mcp_interior.glb'
    write_glb(glb)
    (ROOT/'collision.json').write_text(json.dumps(data,indent=2)+'\n')
    plinth_total = sum(totals.values())-totals['nexus']-totals['plate']
    new_total = totals['nexus']+COUNT*totals['plate']
    print(dict(totals),new_total,'added,',plinth_total+new_total,'drawn,',glb.stat().st_size,'bytes')
    assert new_total<3000
    # Load the actual binary in Blender for inspection and round-trip checks.
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(glb))
    mesh = bpy.data.objects['MCP_Plinth'].data
    assert len(mesh.polygons)==plinth_total<6000
    assert not mesh.validate(verbose=True)
    verify(mesh,json.loads((ROOT/'collision.json').read_text()))
    verify_assembly()
