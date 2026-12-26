"""Vector drawings in points, 89 mm wide. Raster export at 600 dpi."""
from reportlab.graphics.shapes import Drawing, Line, String, Circle, Rect
from reportlab.graphics import renderPDF,renderSVG
from reportlab.lib.colors import HexColor
import pypdfium2 as pdf
from analysis import M,GAPS,metrics,bootstrap,group,q,median,mean

def draw(data,result,out):
    ink=HexColor('#203043')
    colors=list(map(HexColor,['#255589','#AC511C','#127469','#804682','#BD234B']))
    rows=data['test']
    common=[r for r in rows if all(r[m]!=None for m in M)]
    field=[r for r in common if r['gap']==0]
    trips=group(field,lambda r:r['id'])
    synth=data['kind']=='synthetic'
    def chart(name,title,unit,labels,series,legend=False,percent=False,ref=None):
        values=[x for seq in series for v in seq if v for x in v if x is not None]
        if not values:return
        low=min(0,min(values));high=max(1,max(values)) if not percent else 100
        d=Drawing(252,186)
        def txt(x,y,s,size=8,color=ink,anchor='middle'):
            d.add(String(x,y,str(s),fontName='Helvetica',fontSize=size,fillColor=color,textAnchor=anchor))
        def line(x,y,z,w,c=ink,l=.6):
            d.add(Line(x,y,z,w,strokeColor=c,strokeWidth=l))
        def Y(v):return 34+109*(v-low)/(high-low)
        def X(i):return 36+207*(i+.5)/len(labels)
        txt(36,172,title,9,ink,'start')
        txt(36,157,unit,8,ink,'start')
        for i in range(5):
            v=low+(high-low)*i/4
            line(36,Y(v),243,Y(v),HexColor('#CFD8DF'))
            txt(32,Y(v)-3,f'{v:.2g}',7,ink,'end')
        if ref!=None:line(36,Y(ref),243,Y(ref))
        if low<0:line(36,Y(0),243,Y(0))
        for i,label in enumerate(labels):txt(X(i),21,label)
        for j,seq in enumerate(series):
            prev=None
            if legend:txt(132+j*23,157,M[j],8,colors[j])
            for i,item in enumerate(seq):
                if not item:
                    prev=None
                    continue
                v,a,b=item
                x=X(i);y=Y(v);c=colors[j if legend else i%5]
                if legend and prev:line(*prev,x,y,c,1)
                if a!=None:
                    line(x,Y(a),x,Y(b),c,1.3)
                    for bound in [a,b]:line(x-3,Y(bound),x+3,Y(bound),c,1)
                d.add(Circle(x,y,2.4,fillColor=c,strokeColor=None))
                prev=x,y
        txt(126,5,'SYNTHETIC / SOFTWARE TEST ONLY' if synth else data['id']+'   |   '+name,7)
        path=str(out/name)
        renderSVG.drawToFile(d,path+'.svg')
        renderPDF.drawToFile(d,path+'.pdf')
        doc=pdf.PdfDocument(path+'.pdf')
        doc[0].render(scale=600/72).to_pil().save(path+'.png',dpi=(600,600))
        doc.close()
    for key,label in [('mae','Mean absolute error'),('med','Median absolute error')]:
        def cluster(m):
            e=[[abs(r[m]-r['y']) for r in a] for a in trips.values()]
            if not e:return None
            fn=mean if key=='mae' else median
            def pooled(groups):return fn([x for g in groups for x in g])
            return pooled(e),*bootstrap(e,pooled)
        chart(key,label,'Seconds, 95% trip bootstrap CI',M,[[cluster(m) for m in M]])
    def spread(e):
        return (median(e),q(e,.1),q(e,.9)) if e else None
    chart('distribution','Signed error distribution','Seconds, median and 10th to 90th percentile',M,[[spread([r[m]-r['y'] for r in field]) for m in M]])
    def simple(v):return (v,None,None) if v!=None else None
    chart('age','Absolute error by fix age (s)','MAE (s)',['0-5','>5-10','>10-15','>15-20','>20-25','>25-30'],[[simple(metrics([r for r in field if (i*5<r['age']<=(i+1)*5 or i==0 and r['age']==0)],m)['mae']) for i in range(6)] for m in M],True)
    chart('gaps','Update mask duration (s)','MAE (s)',GAPS,[[simple(metrics([r for r in common if r['gap']==g],m)['mae']) for g in GAPS] for m in M],True)
    for key,title in [('coverage','Prediction interval coverage'),('width','Mean interval width'),('availability','ETA availability')]:
        chart(key,title,'Seconds' if key=='width' else 'Percent',M,[[simple(r[key]) for r in result['records'] if r['gap']==0 and r['estimator'] in M]],percent=key!='width',ref=80 if key=='coverage' else None)
    def delta(m):
        d=[metrics(a,'P')['med']-metrics(a,m)['med'] for a in trips.values()]
        return (median(d),*bootstrap(d)) if d else None
    chart('paired','Paired trip differences in median AE','P minus baseline (s), median and 95% CI',M[:-1],[[delta(m) for m in M[:-1]]])
