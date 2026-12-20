import sys, json, os, math
from pxr import Usd, UsdGeom, Gf
def las(path):
    st = Usd.Stage.Open(path)
    cache = UsdGeom.XformCache()
    out = {'sektioner': [], 'saker': []}
    for p in st.Traverse():
        n = p.GetName(); pp = str(p.GetPath())
        if '/Section_grp/' in pp and p.GetParent().GetName() == 'Section_grp':
            m = cache.GetLocalToWorldTransform(p); t = m.ExtractTranslation()
            out['sektioner'].append({'namn': n, 'pos': [t[0], t[2]]})
        if p.IsA(UsdGeom.Mesh):
            # kategori från sökvägen
            kat = None
            for part in pp.split('/'):
                if part.endswith('_grp') and part not in ('Mesh_grp','Arch_grp','Object_grp','Section_grp','Floor_grp'):
                    kat = part[:-4]
            if kat is None:
                kat = 'Floor' if 'Floor' in pp else p.GetParent().GetName()
            pts = UsdGeom.Mesh(p).GetPointsAttr().Get()
            if not pts: continue
            m = cache.GetLocalToWorldTransform(p)
            w = [m.Transform(Gf.Vec3d(*q)) for q in pts]
            xs=[q[0] for q in w]; ys=[q[1] for q in w]; zs=[q[2] for q in w]
            # riktning: lokala x-axeln i världen
            ax = m.TransformDir(Gf.Vec3d(1,0,0)); yaw = math.degrees(math.atan2(ax[2], ax[0]))
            lx=[q[0] for q in pts]; ly=[q[1] for q in pts]; lz=[q[2] for q in pts]
            c = m.Transform(Gf.Vec3d((max(lx)+min(lx))/2,(max(ly)+min(ly))/2,(max(lz)+min(lz))/2))
            sc = [Gf.Vec3d(*m.TransformDir(Gf.Vec3d(1,0,0))).GetLength(), Gf.Vec3d(*m.TransformDir(Gf.Vec3d(0,1,0))).GetLength(), Gf.Vec3d(*m.TransformDir(Gf.Vec3d(0,0,1))).GetLength()]
            out['saker'].append({'kat': kat, 'namn': n, 'sti': pp, 'c': [c[0], c[1], c[2]], 'storlek': [(max(lx)-min(lx))*sc[0], (max(ly)-min(ly))*sc[1], (max(lz)-min(lz))*sc[2]], 'yaw': yaw,
                'golv': [[q[0], q[2]] for q in w] if kat == 'Floor' or 'Floor' in pp else None,
                'y': [min(ys), max(ys)]})
    return out
res = {}
for d in sorted(os.listdir(sys.argv[1])):
    f = os.path.join(sys.argv[1], d, 'usd', 'RoomPlan.usda')
    if os.path.exists(f): res[d] = las(f)
json.dump(res, open(sys.argv[2], 'w'), indent=1)
for d, r in res.items():
    kats = {}
    for s in r['saker']: kats[s['kat']] = kats.get(s['kat'], 0) + 1
    golv = [s for s in r['saker'] if s['golv']]
    bb = ''
    if golv:
        g = golv[0]['golv']; xs=[p[0] for p in g]; zs=[p[1] for p in g]
        bb = '%.2f x %.2f m' % (max(xs)-min(xs), max(zs)-min(zs))
    print(d, [s['namn'] for s in r['sektioner']], bb, kats)
