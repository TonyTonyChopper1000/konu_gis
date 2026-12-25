"""Village outlines for the search areas, dissolved from the parcel data in the repo."""
import json,re,sys,pyarrow.parquet as pq
from shapely.geometry import Polygon,mapping
from shapely.ops import unary_union
import shapely
OUT='data/areas.json'
WANT={'Kokapet':'Kokapet','Gachibowli':'Gachibowli','Puppalguda':'Puppalguda','Narsingi':'Narsingi','Manikonda':'Manikonda','Gopanpally':'Gopanpally','Khanapur':'Khanapur','Nallagandla':'Nallagandla','Kondapur':'Kondapur','Madhapur':'Madhapur','Raidurg':'Raidurg','Rayadurg':'Raidurg','Shankarpally':'Shankarpally','Bachupally':'Bachupally','Miyapur':'Miyapur','Kollur':'Kollur','Tellapur':'Tellapur','Shamshabad':'Shamshabad','Adibatla':'Adibatla','Kompally':'Kompally','Ghatkesar':'Ghatkesar','Uppal':'Uppal','Mokila':'Mokila','Tukkuguda':'Tukkuguda','Bandlaguda':'Bandlaguda','Osman Nagar':'Osman Nagar','Vattinagulapally':'Vattinagulapally','Maheshwaram':'Maheshwaram','Pocharam':'Pocharam','Nanakramguda':'Nanakramguda',}
cand={}
def rings(x):
    c=x['coords'];p=0
    for n in x['ring_sizes']:
        X=Y=0;r=[]
        for i in range(n): X+=c[2*(p+i)];Y+=c[2*(p+i)+1];r.append((X/1e6,Y/1e6))
        p+=n
        yield r
allp=[]
for f in ['parcels/rangareddy','parcels/sangareddy','parcels/medchal-malkajgiri','ghmc/orr/rangareddy','ghmc/orr/medak']:
    t=pq.read_table(f'public/data/{f}.parquet');v='village' if 'village' in t.schema.names else 'area'
    names=t[v].to_pylist();man=t['mandal'].to_pylist();orr='orr' in f
    pick=[i for i,n in enumerate(names) if n and (orr or any(n.lower().startswith(k.lower()) for k in WANT))]
    for x in t.take(pick).to_pylist():
        n=x[v]
        ps=[Polygon(r).buffer(0) for r in rings(x) if len(r)>3]
        for k,lab in WANT.items():
            if n.lower().startswith(k.lower()): cand.setdefault((lab,f,n,x['mandal']),[]).extend(ps)
        if orr: allp.append(shapely.union_all(ps).envelope if False else ps[0].centroid if ps else None)
BAD={'Kandukur','Kondapur','Chevella','Ibrahimpatnam','Patancheruvu','Medipally'}   # same village name, wrong place
KEEP={'Adibatla'}
best={}
for (lab,f,n,m),ps in cand.items():
    g=unary_union(ps).buffer(.0004).buffer(-.0004)
    if (m in BAD and lab not in KEEP) or (lab=='Kondapur' and m!='Serilingampalle'): continue
    c=g.centroid
    if not(78.0<c.x<78.75 and 17.1<c.y<17.7): continue
    print(lab,'|',n,'|',m,f,len(ps),round(g.area*111*111*.954,1),'km2',round(c.x,3),round(c.y,3))
    if g.area*12300*.954<.4: continue
    if lab not in best or g.area>best[lab][0].area: best[lab]=(g,f,n,m)
out=[]
def clean(g,tol):
    if g.geom_type=='MultiPolygon': g=max(g.geoms,key=lambda a:a.area)
    g=Polygon(g.exterior).simplify(tol)
    return [[round(a,5),round(b,5)] for a,b in g.exterior.coords]
for lab,(g,f,n,m) in sorted(best.items()):
    out.append({'id':lab.lower().replace(' ','-'),'name':lab,'mandal':m.replace('_',' '),'kind':'locality','source':f'Dissolved from parcel outlines in public/data/{f}.parquet','ring':clean(g,.0002)})
pts=shapely.MultiPoint([p for p in allp if p])
city=shapely.concave_hull(pts,ratio=.08).buffer(.003)
out.insert(0,{'id':'inside-orr','name':'Hyderabad, inside the ORR','mandal':'','kind':'city','source':'Outline around the ORR cadastral parcels in public/data/ghmc/orr','ring':clean(city,.0015)})
import os;os.makedirs('data',exist_ok=True);json.dump(out,open(OUT,'w'),separators=(',',':'))
print([(a['id'],len(a['ring'])) for a in out],os.path.getsize(OUT))
