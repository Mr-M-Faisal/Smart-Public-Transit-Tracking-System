"""Summarize decrypted driver JSON in private storage. Never export locations."""
import json,sys
from collections import Counter
from pathlib import Path
from analysis import group,q

def summary(a):
    return dict(n=len(a),p10=q(a,.1),median=q(a,.5),p90=q(a,.9)) if a else dict(n=0)

def summarize(rows):
    finals={r['ref']:r for r in rows if r['type']=='upload'}
    by={}
    for r in rows:
        if r['type']!='fix':continue
        status=finals.get(r['uid'],{})
        label=(r['route'],r['direction'],r['device'],r['ua'],r['visibility'],r['online'])
        b=by.setdefault(label,dict(outcomes=Counter(),age_ms=[],accuracy_m=[],receipt_ms=[],ack_ms=[],gap_ms=[]))
        b['outcomes'][str(status.get('result','unknown'))]+=1
        if r.get('acc') is not None:b['accuracy_m'].append(r['acc'])
        if r.get('c') is not None:
            b['age_ms'].append(r['at']-r['c'])
            if status.get('result')=='accepted':
                b['ack_ms'].append(status['at']-r['c'])
                if status.get('receipt') is not None:b['receipt_ms'].append(status['receipt']-r['c']-r['offset'])
    for trip in group([r for r in rows if r['type']=='fix'],lambda r:r['id']).values():
        for prev,r in zip(trip,trip[1:]):
            by[r['route'],r['direction'],r['device'],r['ua'],r['visibility'],r['online']]['gap_ms'].append(r['at']-prev['at'])
    return dict(errors=Counter(r.get('code') for r in rows if r['type']=='gps_error'),groups=[dict(stratum=k,outcomes=b['outcomes'],**{f:summary(v) for f,v in b.items() if f!='outcomes'}) for k,b in by.items()])

if __name__=='__main__':
    rows=[r for p in sys.argv[1:] for r in json.loads(Path(p).read_text())]
    print(json.dumps(summarize(rows),indent=2))
