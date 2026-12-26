"""Trip-level inference and held-out scoring. Python 3.11+."""
import math, json, csv, random, sys, itertools
from collections import defaultdict
from statistics import mean,median
from pathlib import Path
M=['B0','B1','B2','B3','P']
ALL=M+['noAge','noMedian']
GAPS=[0,10,20,30]

def q(a,p):
    b=sorted(a)
    x=(len(b)-1)*p
    i=int(x)
    return b[i]+(x-i)*(b[math.ceil(x)]-b[i])

def group(a,key):
    d=defaultdict(list)
    for r in a: d[key(r)].append(r)
    return d

def band(r):
    return (sum(r['age']>x for x in (10,20)),r['accuracy']>30)

def calibrate(rows,m):
    a=[r for r in rows if r[m] is not None]
    bins=group(a,band)
    bins[None]=a
    model={}
    for k,b in bins.items():
        if k is not None and (len(b)<30 or len({r['id'] for r in b})<3):continue
        if not b:continue
        e=[r[m]-r['y'] for r in b]
        model[k]=(q(e,.1),q(e,.9))
    return model

def interval(y,model,key):
    pair=model.get(key,model.get(None))
    return None if pair is None else (max(0,y-pair[1]),max(0,y-pair[0]))

def metrics(rows,m):
    e=[r[m]-r['y'] for r in rows]
    return dict(mae=mean(map(abs,e)),med=median(map(abs,e)),rmse=math.sqrt(mean(x*x for x in e)),bias=mean(e)) if e else dict.fromkeys(['mae','med','rmse','bias'])

def signed(d):
    # Exact conditional sign randomization of nonzero midranks, doubled for ties.
    a=sorted((abs(x),x>0) for x in d if x)
    if not a:return None
    ranks=[];obs=0
    for _,block in itertools.groupby(a,lambda z:z[0]):
        b=list(block)
        r=2*len(ranks)+len(b)+1
        obs+=r*sum(v for _,v in b)
        ranks.extend([r]*len(b))
    total=sum(ranks)
    tail=min(obs,total-obs)
    if len(a)>120:
        return math.erfc(max(0,abs(obs-total/2)-1)/math.sqrt(sum(r*r for r in ranks)/2))
    counts=[1]+[0]*tail
    for r in ranks:
        for j in range(tail,r-1,-1):counts[j]+=counts[j-r]
    return min(1,2*sum(counts)/2**len(a))

def bootstrap(d,fn=median):
    if len(d)<2:return (None,None)
    rng=random.Random(433)
    values=[fn(rng.choices(d,k=len(d))) for _ in range(2000)]
    return q(values,.025),q(values,.975)

def compare(rows,gap):
    trips=group(rows,lambda r:r['id'])
    results=[]
    for m in M[:-1]:
        d=[metrics(b,'P')['med']-metrics(b,m)['med'] for b in trips.values()]
        hl=median((x+y)/2 for x,y in itertools.combinations_with_replacement(d,2)) if d else None
        lo,hi=bootstrap(d)
        results.append(dict(gap=gap,baseline=m,n=len(d),nonzero=sum(x!=0 for x in d),median_delta=median(d) if d else None,HL=hl,median_low=lo,median_high=hi,p=signed(d),holm=None))
    last=0
    for i,r in enumerate(sorted(results,key=lambda r:r['p'] if r['p'] is not None else 2)):
        if r['p'] is not None:
            last=max(last,min(1,(4-i)*r['p']))
            r['holm']=last
    return results

def pct(a,b):return 100*a/b if b else None

def score(data):
    records=[];stats=[];strata=[];ablation=[];details=[];age_effects=[]
    for gap in GAPS:
        test=[r for r in data['test'] if r['gap']==gap]
        cal=[r for r in data['calibration'] if r['gap']==gap]
        common=[r for r in test if all(r[m] is not None for m in M)]
        stats.extend(compare(common,gap))
        for alt in ALL[5:]:
            paired=[r for r in test if r['P'] is not None and r[alt] is not None]
            ablation.append(dict(gap=gap,alternative=alt,n=len(paired),P=metrics(paired,'P'),other=metrics(paired,alt)))
        for m in ALL:
            ans=[r for r in test if r[m] is not None]
            model=calibrate(cal,m)
            bounds=[(r,interval(r[m],model,band(r))) for r in ans]
            widths=[u-l for r,b in bounds if b for l,u in [b]]
            hits=sum(b[0]<=r['y']<=b[1] for r,b in bounds if b)
            record=dict(dataset=data['id'],kind=data['kind'],gap=gap,estimator=m,trips=len(set(r['id'] for r in test)),eligible=len(test),answered=len(ans),common=len(common))
            if m in M:record.update(metrics(common,m))
            else:record.update(metrics([],m))
            record.update(end_to_end_availability=pct(sum(r['selected']==r['k'] for r in ans),len(test)),availability=pct(len(ans),len(test)),intervals=len(widths),coverage=pct(hits,len(widths)),width=mean(widths) if widths else None,correct_target_answers=sum(r['selected']==r['k'] for r in ans),**{'all_'+k:v for k,v in metrics(ans,m).items()})
            base=record['mae']
            record['gain_seconds']=base-metrics(common,'P')['mae'] if base is not None else None
            record['gain_pct']=pct(record['gain_seconds'],base)
            records.append(record)
            if m not in M:continue
            slopes=[]
            for b in group(ans,lambda r:r['id']).values():
                x=mean(r['age'] for r in b)
                ss=sum((r['age']-x)**2 for r in b)
                if ss>0:slopes.append(sum((r['age']-x)*abs(r[m]-r['y']) for r in b)/ss)
            age_effects.append(dict(gap=gap,method=m,trips=len(slopes),median_s_per_s=median(slopes) if slopes else None,ci=bootstrap(slopes)))
            for label,key in [('age',lambda r:'none' if r['age'] is None else str(sum(r['age']>x for x in [10,20,30]))),('accuracy',lambda r:'none' if r['accuracy'] is None else str(r['accuracy']>30)),('condition',lambda r:r['state']),('route',lambda r:r['route']),('device',lambda r:r['device']),('horizon',lambda r:sum(r['y']>=v for v in [120,300,600]))]:
                for value,b in group(test,key).items():
                    answered=[r for r in b if r[m] is not None]
                    trips=group(answered,lambda r:r['id'])
                    trip_mae=[metrics(a,m)['mae'] for a in trips.values()]
                    strata.append(dict(gap=gap,estimator=m,dimension=label,band=value,eligible=len(b),answered=len(answered),availability=pct(len(answered),len(b)),trips=len(trips),mean_trip_mae=mean(trip_mae) if trips else None,**metrics(answered,m)))
        stops=[s for s in data['stops'] if s['gap']==gap]
        details.append(dict(gap=gap,missed=sum(len(s['missed']) for s in stops),targets=sum(s['total'] for s in stops),wrong=sum(r['selected']!=r['k'] for r in test),approaching=sum(r['status']=='approaching' for r in test),no_fix=sum(r['age'] is None for r in test)))
    return dict(records=records,stats=stats,strata=strata,ablation=ablation,tracking=details,age_effects=age_effects)

def output(data,out):
    pending=data is None
    if pending:
        data=dict(kind='field',id='Pending',test=[],calibration=[],stops=[])
    result=score(data)
    result['settings']={k:v for k,v in data.items() if k not in ['test','calibration','stops','development','hist']}
    result['settings'].update(step_seconds=5,development_trips=len(data.get('development',[])),calibration_trips=len(set(r['id'] for r in data['calibration'])),status='Pending' if pending else data['kind'])
    if pending:
        for table in ('records','stats','tracking'):
            for row in result[table]:
                for key in row.keys()-{'gap','estimator','baseline','kind','dataset'}:row[key]='Pending'
        result['ablation']=[];result['age_effects']=[]
    out.mkdir(exist_ok=True,parents=True)
    (out/'figures').mkdir(exist_ok=True)
    (out/'experimental_results.json').write_text(json.dumps(result,indent=2,allow_nan=False))
    for name,key in [('experimental_results','records'),('statistical_analysis','stats')]:
        with (out/(name+'.csv')).open('w',newline='') as f:
            rows=result[key]
            writer=csv.DictWriter(f,['experiment']+list(rows[0]))
            writer.writeheader()
            for row in rows:writer.writerow(dict(experiment=f"{data['kind']}-{data['id']}-{row['gap']}s",**row))
    def fmt(v):
        return 'NA' if v is None else f'{v:.2f}' if isinstance(v,float) else str(v)
    text=['# '+('SYNTHETIC SOFTWARE CHECK ONLY' if data['kind']=='synthetic' else 'Next-stop evaluation'),'',
          'Dataset '+data['id']+'. '+('No field observations supplied. All measurements are pending.' if pending else 'Settings '+json.dumps(result['settings'])), '',
          'Queries every 5 s. Table A uses the five-way common numeric set. Bias is predicted minus observed time. Gain is baseline MAE minus P MAE. Table B uses each method’s issued intervals and all eligible queries for availability. NA means undefined. Counts include repeated queries within trips.','','See experimental_results.json for paired ablations, target errors and strata. Statistical contrasts are P minus baseline, in seconds.']
    for gap in GAPS:
        text+=['',f"## {data['kind']}-{data['id']}-{gap}s | "+('Recorded timing' if not gap else f'Replay with {gap} s masks'),'']
        rows=[r for r in result['records'] if r['gap']==gap and r['estimator'] in M]
        text+=[f"Trips {rows[0]['trips']} · Eligible {rows[0]['eligible']} · Common {rows[0]['common']}",'']
        for title,columns in [('A. Prediction accuracy','estimator mae med rmse bias gain_seconds gain_pct'),('B. Prediction reliability','estimator coverage width availability answered intervals')]:
            text+=['### '+title,'','| Method | MAE (s) | Median AE (s) | RMSE (s) | Bias (s) | Gain (s) | Gain (%) |' if title[0]=='A' else '| Method | Coverage (%) | Width (s) | Availability (%) | Answers | Intervals |','|'+'---|'*len(columns.split())]
            text+=['| '+' | '.join(fmt(r[c]) for c in columns.split())+' |' for r in rows]+['']
    (out/'EXPERIMENTAL_RESULTS.md').write_text('\n'.join(text),encoding='utf8')
    if not pending:
        from figures import draw
        draw(data,result,out/'figures')
    return result

if __name__=='__main__':
    if sys.argv[1]=='--pending':output(None,Path('.'))
    else:
        data=json.loads(Path(sys.argv[1]).read_text())
        dest=Path('private')/(data['kind']+'-'+data['id'])
        dest.mkdir(parents=True,exist_ok=False)
        output(data,dest)
