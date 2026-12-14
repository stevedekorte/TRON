"""Audit the on-disk glTF, including all instances. Use Python with NumPy,
or run as a background Blender 4.2 script for an additional import test.
"""
from collections import Counter, defaultdict
from pathlib import Path
import json
import struct
import sys
import numpy as np

ROOT = Path(__file__).resolve().parent
GLB = ROOT/'mcp_interior.glb'
EPS = 1.e-5


def close(a,b):
    np.testing.assert_allclose(a,b,atol=EPS,rtol=0)


def read_glb():
    raw = GLB.read_bytes()
    magic,version,size,n,kind = struct.unpack_from('<4sIII4s',raw)
    assert (magic,version,size,kind) == (b'glTF',2,len(raw),b'JSON')
    doc = json.loads(raw[20:20+n])
    blob = raw[28+n:]
    assert struct.unpack_from('<I4s',raw,20+n) == (len(blob),b'BIN\0')
    assert not {'images','textures','samplers'}.intersection(doc)
    assert 'Texture' not in json.dumps(doc['materials'])
    assert 'TEXCOORD' not in json.dumps(doc['meshes'])

    def fetch(index):
        a = doc['accessors'][index]
        v = doc['bufferViews'][a['bufferView']]
        fmt = np.dtype({5121:'u1',5123:'<u2',5126:'<f4'}[a['componentType']])
        k = {'SCALAR':1,'VEC3':3,'VEC4':4}[a['type']]
        stride = v.get('byteStride',k*fmt.itemsize)
        start = v.get('byteOffset',0)+a.get('byteOffset',0)
        data = np.ndarray((a['count'],k),fmt,blob,start,(stride,fmt.itemsize))
        if 'min' in a:
            close(data.min(0),a['min'])
            close(data.max(0),a['max'])
        assert np.isfinite(data).all()
        return data

    meshes = []
    for m in doc['meshes']:
        groups = {}
        for p in m['primitives']:
            assert p.get('mode',4)==4
            mat = doc['materials'][p['material']]['name']
            attr = p['attributes']
            assert set(attr) <= {'POSITION','NORMAL','COLOR_0'}
            ids = fetch(p['indices']).reshape(-1,3)
            if 'COLOR_0' in attr:
                c = fetch(attr['COLOR_0'])[ids]
                assert (c[:,0:1]==c).all(), mat
            v = fetch(attr['POSITION'])[ids].astype(float)
            n = normals(v)
            assert (np.sum(n[:,None,:]*fetch(attr['NORMAL'])[ids],axis=2)>.99999).all()
            assert mat not in groups
            groups[mat] = v
        meshes.append(groups)
    print('GLB 2.0 | 0 images, 0 textures, 0 UV sets. All vertex colours flat per triangle.')
    return doc,meshes


def normals(p):
    v = np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
    length = np.linalg.norm(v,axis=-1)
    assert (length > 1.e-6).all()
    return v/length[:,None]


def assembly(doc,meshes):
    nodes = doc['nodes']
    names = {n['name']:n for n in nodes}
    def children(n):
        return [nodes[i]['name'] for i in n.get('children',[])]
    roots = children(dict(children=doc['scenes'][doc['scene']]['nodes']))
    assert set(roots)=={'MCP_Plinth','MCP_Beam_Spin','MCP_Shield'}
    assert set(children(names['MCP_Beam_Spin']))=={'MCP_Beam_Column','MCP_Nexus'}
    assert children(names['MCP_Nexus'])==['MCP_Nexus_Point']
    assert 'mesh' not in names['MCP_Nexus_Point']
    close(names['MCP_Nexus_Point']['translation'],[0,3,0])
    assert len(names)==len(nodes)==18
    spin = {'MCP_Nexus','MCP_Beam_Column'}
    groups = {}
    shared = set()
    labels, tris = [], []
    for name in roots+children(names['MCP_Beam_Spin'])+['MCP_Nexus_Point']:
        n = names[name]
        assert 'matrix' not in n
        if name!='MCP_Nexus_Point':
            close(n.get('translation',[0,0,0]),[0,0,0])
        close(n.get('rotation',[0,0,0,1]),[0,0,0,1])
        close(n.get('scale',[1]*3),[1]*3)
    plates = children(names['MCP_Shield'])
    assert plates == [f'MCP_Shield_Plate_{i:02}' for i in range(12)]
    spans = []
    for name,n in names.items():
        if 'mesh' not in n:
            continue
        world = {}
        for material,faces in meshes[n['mesh']].items():
            v = faces
            if name in plates:
                assert not {'matrix','scale'}.intersection(n)
                i = plates.index(name)
                a = np.pi*i/6
                s,c = np.sin(a),np.cos(a)
                close(n['translation'],[11.3*s,4.6,11.3*c])
                close(n['rotation'],[0,np.sin(a/2),0,np.cos(a/2)])
                v = faces @ np.array([[c,0,-s],[0,1,0],[s,0,c]])+n['translation']
                shared.add(n['mesh'])
            beam = material.startswith(('MCP_Beam','MCP_Nexus','MCP_Interior_Core',
                                        'MCP_Interior_Flux','MCP_Interior_Halo'))
            assert beam == (name in spin), material
            labels.extend([(name,material)]*len(v))
            tris.extend(v)
            world[material] = v
        groups[name] = world
        if name in plates:
            points = np.concatenate(list(world.values())).reshape(-1,3)
            r = np.hypot(points[:,0],points[:,2])
            close([r.min(),r.max(),points[:,1].min(),points[:,1].max()],[11,11.6,.6,8.6])
            angles = (np.degrees(np.arctan2(points[:,0],points[:,2]))-30*i+180)%360-180
            close([angles.min(),angles.max()],[-12,12])
            spans.append((angles.min()+30*i,angles.max()+30*i))
    assert len(shared)==1
    close([(spans[(i+1)%12][0]-b)%360 for i,(_,b) in enumerate(spans)],[6]*12)
    edges = Counter((tuple(a),tuple(b)) for part in groups[plates[0]].values()
                    for f in part for a,b in zip(f,np.roll(f,1,axis=0)))
    assert all(n==1 and edges[b,a]==1 for (a,b),n in edges.items())
    print('Shield | 12 instances of one closed mesh. Pivots, +Z axes, 24/6 degrees, radii and heights OK.')
    column,cone = groups['MCP_Beam_Column'],groups['MCP_Nexus']
    assert len(cone)==3
    rims = [set(),set()]
    join = set()
    def key(edge, tone):
        return tone, tuple(sorted(tuple(p) for p in edge[:,[0,2]]))
    for mat,v in cone.items():
        for f in v:
            tip = f[:,1]==3
            assert tip.sum()==1
            close(f[tip][0],[0,3,0])
            edge = f[~tip]
            h = edge[0,1]
            assert h in (0,10.5) and h==edge[1,1]
            close(np.hypot(edge[:,0],edge[:,2]),[7,7])
            rims[int(h>0)].add(key(edge,mat.removeprefix('MCP_Nexus_Rays')))
    for mat,v in column.items():
        for f in v:
            edge = f[f[:,1]==10.5]
            if len(edge)==2 and abs(np.hypot(*edge[0,[0,2]])-7)<EPS:
                join.add(key(edge,mat.removeprefix('MCP_Interior_Flux')))
    assert rims[0]==rims[1]==join
    peaks = sum(k=='' for k,e in join)
    assert 12<=peaks<=24
    y = np.concatenate(list(column.values()))[:,:,1]
    close([y.min(),y.max()],[10.5,66])
    print(f'Beam | Identity spin root. Tip (0, 3, 0), r=7 at 0/10.5 m, {peaks} aligned crests to y=66.')
    stored = sum(len(g) for m in meshes for g in m.values())
    print(f'Triangles | {stored:,} stored, {len(tris):,} drawn with all plates.')
    assert len(tris)<25000
    return np.array(tris),labels,groups['MCP_Plinth']


def pairs(tri):
    # Spatial hash of expanded triangle boxes. Enumerate each pair only once.
    lo = tri.min(1)-.01001
    hi = tri.max(1)+.01001
    cells = defaultdict(list)
    left,right = [],[]
    for i,(a,b) in enumerate(zip(np.floor(lo/4).astype(int),np.floor(hi/4).astype(int))):
        potential = set()
        for x in range(a[0],b[0]+1):
            for y in range(a[1],b[1]+1):
                for z in range(a[2],b[2]+1):
                    cell = cells[x,y,z]
                    potential.update(cell)
                    cell.append(i)
        if not potential:
            continue
        p = np.fromiter(potential,dtype=int)
        p = p[((lo[p]<=hi[i]) & (hi[p]>=lo[i])).all(axis=1)]
        left.extend([i]*len(p))
        right.extend(p)
    return np.array(left),np.array(right)


def checks(tri,labels):
    # Use actual facet planes, not normals in the file. A common point or
    # edge is legal. Project on all six edge axes to require positive area.
    a,b = pairs(tri)
    n = normals(tri)
    parallel = np.linalg.norm(np.cross(n[a],n[b]),axis=1)<EPS
    i,j = a[parallel],b[parallel]
    dist = abs(np.sum((tri[i,0]-tri[j,0])*n[i],axis=1))
    use = dist<.02-EPS
    i,j,dist = i[use],j[use],dist[use]
    x,y = tri[i],tri[j]
    overlap = np.ones(len(x),dtype=bool)
    for f in (x,y):
        for k in range(3):
            axis = np.cross(n[i],f[:,k]-f[:,k-1])
            axis /= np.linalg.norm(axis,axis=1)[:,None]
            p,q = (np.einsum('ijk,ik->ij',v,axis) for v in (x,y))
            overlap &= (np.minimum(p.max(1),q.max(1))-np.maximum(p.min(1),q.min(1)))>EPS

    def report(title,u,v):
        print(title,len(u))
        if len(u):
            print(Counter((labels[l][1],labels[r][1]) for l,r in zip(u,v)).most_common(12))
            for l,r in list(zip(u,v))[:3]:
                print(labels[l],tri[l],labels[r],tri[r])

    for title, mask in [('Coplanar overlaps (all mesh and material pairs, including self) |',dist<EPS),
                        ('Parallel overlaps above zero and below 0.02 m |',dist>=EPS)]:
        bad = overlap & mask
        report(title,i[bad],j[bad])

    # Proper transverse intersection requires both triangles to straddle
    # the opposite plane, then their cuts on the common line to overlap.
    i,j = a[~parallel],b[~parallel]
    def side(i,j):
        return np.einsum('ijk,ik->ij',tri[i]-tri[j,0:1],n[j])
    def straddles(d):
        return (d.min(1)<-EPS)&(d.max(1)>EPS)
    p,q = side(i,j),side(j,i)
    ok = straddles(p)&straddles(q)
    i,j,p,q = i[ok],j[ok],p[ok],q[ok]
    line = np.cross(n[i],n[j])
    line /= np.linalg.norm(line,axis=1)[:,None]
    def interval(f,d):
        t = np.einsum('ijk,ik->ij',f,line)
        a,b = np.roll(d,1,axis=1),np.roll(t,1,axis=1)
        s = (a*d<=0)&(a!=d)
        v = (t*a-b*d)/np.where(s,a-d,1.)
        return np.where(s,v,np.inf).min(1),np.where(s,v,-np.inf).max(1)
    l,h = interval(tri[i],p)
    m,r = interval(tri[j],q)
    bad = np.minimum(h,r)-np.maximum(l,m)>EPS
    report('Transverse face crossings |',i[bad],j[bad])
    assert not overlap.any() and not bad.any()


def ground(tri,labels,plinth):
    assert tri[:,:,1].min()==0
    assert not np.any(np.all(tri[:,:,1]==0,axis=1))
    # At zero height only contact edges are allowed. Match every plinth
    # edge against the exposed perimeter of the previous collision polygons.
    raw = (ROOT/'collision.json').read_bytes()
    assert raw==(ROOT/'previous'/'collision.json').read_bytes()
    data = json.loads(raw)
    borders = Counter(tuple(sorted((tuple(poly[i-1]),tuple(p))))
                      for poly in data['solids'] for i,p in enumerate(poly))
    outline = np.array([e for e,n in borders.items() if n==1])
    coverage = defaultdict(list)
    for f,(node,mat) in zip(tri,labels):
        foot = f[f[:,1]==0][:,[0,2]]
        if not len(foot):
            continue
        if node=='MCP_Nexus':
            close(np.linalg.norm(foot,axis=1),np.full(len(foot),7.))
            continue
        assert node=='MCP_Plinth' and abs(normals(f[None])[0,1])<EPS, mat
        a = outline[:,0]
        b = outline[:,1]-a
        t = np.einsum('ijk,ik->ij',foot[None,:,:]-a[:,None,:],b)/np.sum(b*b,axis=1)[:,None]
        d = a[:,None,:]+np.clip(t,0,1)[:,:,None]*b[:,None,:]-foot
        idx = np.where(np.max(abs(d),axis=(1,2))<EPS)[0]
        assert len(idx)>0, (mat,foot)
        if len(foot)==2:
            assert len(idx)==1
            coverage[idx[0]].append(sorted(t[idx[0]]))
    assert len(coverage)==len(outline)==88
    for intervals in coverage.values():
        end = 0
        for start,stop in sorted(intervals):
            close(start,end)
            end = stop
        close(end,1)
    print('Ground | 0 faces at y=0. Only solid foot edges and the specified lower cone rim touch zero.')
    print('Collision | Byte-identical. All 88 exposed boundary edges accounted for.')
    close(plinth['MCP_Interior_Circuit'][:,:,1],.03)
    inlays = []
    for name,v in plinth.items():
        if name=='MCP_Interior_Circuit':
            continue
        flat = np.ptp(v[:,:,1],axis=1)<EPS
        low = v[:,:,1].max(1)<.5
        if np.any(flat & low):
            inlays.extend(v[flat & low,:,1].ravel())
    close(inlays,.06)
    assert len(inlays)>0
    print('Floor | y=0.030 m, all inlays at 0.060 m. Separation 0.030 m.')


def quad_width(faces):
    # Reassemble the two triangles emitted for each cutout. Use the
    # perpendicular clear width, not just the lengths of the end edges.
    a,b = faces[::2],faces[1::2]
    close(a[:,0],b[:,0])
    close(a[:,2],b[:,1])
    quad = np.stack([a[:,0],a[:,1],a[:,2],b[:,2]],axis=1)
    def distance(p,x,y):
        d = y-x
        t = np.sum((p-x)*d,axis=1)/np.sum(d*d,axis=1)
        return np.linalg.norm(p-x-d*np.clip(t,0,1)[:,None],axis=1)
    widths = []
    for i in range(4):
        for j in (i-2,i-1):
            widths.append(distance(quad[:,j],quad[:,i],quad[:,(i+1)%4]))
    return np.min(widths,axis=0)


def widths(plinth):
    exterior,interior = {},{}
    exterior_names = ('Step','RampSpine','RampRed','CasingLamp',
                      'CasingRail','ApproachLight','ApproachJoint')
    for name,faces in plinth.items():
        if not name.startswith('MCP_Detail_'):
            continue
        label = name.removeprefix('MCP_Detail_')
        dest = exterior if label in exterior_names else interior
        dest[label] = quad_width(faces).min()
    assert set(exterior)==set(exterior_names)
    # Include the solid coloured lanes and the spaces between the lamps.
    # Separate structural cut edges from features crossing the deck.
    exterior['Approach'] = quad_width(plinth['MCP_Approach']).min()
    ramps = plinth['MCP_Ramp']
    roof = ramps[normals(ramps)[:,1]>.5]
    # Each ramp has 2 fields x 5 quads and a triangular shoulder.
    assert len(roof)==2*21+24
    exterior['Ramp'] = quad_width(np.concatenate((roof[:20],roof[21:41],roof[42:]))).min()
    deck = plinth['MCP_Deck']
    # Paired facets of full-width treads, excluding the unstriped
    # triangular transitions and the structural return at the rim.
    tread = deck[(normals(deck)[:,1]>.5)&(deck[:,:,1].max(1)<7.3)]
    main = tread[:52*4*2]
    exterior['Deck'] = quad_width(main).min()
    assert len(tread)==len(main)+2*(2+2*4)
    # On each shoulder the two transition triangles have the same colour
    # as their neighbour. The last four quads continue those broad fields.
    for side in tread[len(main):].reshape(2,10,3,3):
        assert quad_width(side[2:]).min()>=1.
    lamps = plinth['MCP_Detail_CasingLamp'].reshape(-1,6,3)
    cheek = lamps[(lamps[:,:,1].max(1)<6)&(lamps[:,:,0].min(1)>0)]
    assert len(cheek)==3
    xy = cheek[:,:,[0,2]]
    exterior['LampGap'] = min(np.linalg.norm(a[:,None,:]-b[None,:,:],axis=2).min()
                             for a,b in zip(xy,xy[1:]))
    # Drum and lintel lamps are much farther apart than the cheek lamps.
    for subset in [lamps[lamps[:,:,1].max(1)>12],
                   lamps[np.isclose(lamps[:,:,1].max(1),11.82)]]:
        assert len(subset)>1
        for k,lamp in enumerate(subset):
            assert np.linalg.norm(lamp[:,None,:]-np.delete(subset,k,axis=0).reshape(1,-1,3),
                                  axis=2).min()>1.2
    for loc,values,lower in [('Outside',exterior,1),('Inside',interior,.15)]:
        k = min(values,key=values.get)
        print(f'{loc} | Minimum measured feature {values[k]:.4f} m ({k}).')
        assert values[k]>=lower-EPS, values
    if '--widths' in sys.argv:
        for name,value in {**exterior,**interior}.items():
            print(f'  {name:<20} {value:.5f} m')


def blender_check():
    import bpy
    from mathutils.bvhtree import BVHTree
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(GLB))
    objects = bpy.context.scene.objects
    plates = [objects[f'MCP_Shield_Plate_{i:02}'] for i in range(12)]
    assert all(o.data==plates[0].data for o in plates)
    assert objects['MCP_Nexus_Point'].type=='EMPTY'
    for mesh in bpy.data.meshes:
        assert not mesh.uv_layers and not mesh.validate(verbose=True)
    mesh = objects['MCP_Plinth'].data
    xyz = [(v.co.x,v.co.z,-v.co.y) for v in mesh.vertices]
    tree = BVHTree.FromPolygons(xyz,[f.vertices[:] for f in mesh.polygons],all_triangles=True)
    def overhead(x,z):
        distance = tree.ray_cast((x,.1,z),(0,1,0))[3]
        if distance is not None:
            assert distance+.1>=10.55-EPS,(x,z,distance)
    for x in np.linspace(-12.59,12.59,51):
        for z in np.linspace(0,70,141):
            overhead(x,z)
    for t in np.linspace(0,np.pi*2,720,endpoint=False):
        for radius in (13.5,17,20.5):
            overhead(np.sin(t)*radius,np.cos(t)*radius)
    print('Blender | Import OK. Shared plates, clear gate and 17 m orbit, minimum headroom 10.55 m.')


def frames(compare):
    import bpy
    def pixels(path):
        img = bpy.data.images.load(str(path),check_existing=False)
        assert tuple(img.size)==(1280,720)
        img.colorspace_settings.name = 'Non-Color'
        rgb = np.empty(720*1280*4,dtype=np.float32)
        img.pixels.foreach_get(rgb)
        bpy.data.images.remove(img)
        return np.rint(255*rgb.reshape(720,1280,4)[::-1,:,:3]).astype(np.int16)

    captures = {f.stem:pixels(f) for f in (ROOT/'renders').glob('*.png')}
    assert {'gate','foot','shield','base-150m-a','base-150m-b'}<=captures.keys()
    print(f'Renders | {len(captures)} PNGs at 1280 x 720.')
    spins = [captures['beam-'+a] for a in ('0','7.5','15')]
    for a,b in zip(spins,spins[1:]):
        delta = abs(b-a)
        # Static wall, central column, upper and lower cone crops.
        assert delta[355:490,50:210].mean()<.5
        for y,h in [(12,80),(180,160),(555,40)]:
            assert delta[y:y+h,550:730].mean()>10
    print('Spin | Column and both cones change in each step. Wall stays fixed.')
    if not compare:
        return
    # Two fixed footprints entirely within the disc, two within the ramp
    # lanes, one across the approach. Include silhouette motion of the
    # internal features. No registration, AA, bloom or detail fade.
    y,x = np.indices((720,1280))
    u = np.minimum(x,1279-x)
    crops = {'disc':(u>=288)&(u<400)&(y>=396)&(y<424),
             'ramps':(y>=344)&(y<430)&(u+y>=848)&(u+y<878),
             'approach':(u>=550)&(y>=407)&(y<440)}
    old = abs(pixels(ROOT/'.work/prev-a.png')-pixels(ROOT/'.work/prev-b.png'))
    new = abs(captures['base-150m-a']-captures['base-150m-b'])
    for k,mask in crops.items():
        print(f'Frame change | {k}, {mask.sum()} pixels, mean absolute RGB delta '
              f'{old[mask].mean():.2f} -> {new[mask].mean():.2f} / 255')


if __name__ == '__main__':
    tri,labels,plinth = assembly(*read_glb())
    ground(tri,labels,plinth)
    checks(tri,labels)
    widths(plinth)
    if 'bpy' in sys.modules:
        blender_check()
    if '--frames' in sys.argv or '--compare' in sys.argv:
        frames('--compare' in sys.argv)
