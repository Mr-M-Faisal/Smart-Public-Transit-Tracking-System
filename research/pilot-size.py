"""Run on a separate pilot evaluation, never the main study test split."""
from analysis import *
from statistics import stdev, NormalDist
data=json.loads(Path(sys.argv[1]).read_text())
delta=float(sys.argv[2])
assert delta>0 and data['id'].startswith('PILOT_') and data['kind']=='field'
trips=group([r for r in data['test'] if r['gap']==0 and all(r[m]!=None for m in M)],lambda r:r['id'])
assert len(trips)>=2
z=NormalDist().inv_cdf(1-.05/8)+NormalDist().inv_cdf(.8)
for m in M[:-1]:
    sd=stdev(metrics(t,'P')['med']-metrics(t,m)['med'] for t in trips.values())
    print(m,'pilot pairs',len(trips),'SD (s)',sd,'approximate test trips',math.ceil((z*sd/delta)**2) if sd else 'insufficient variation')
