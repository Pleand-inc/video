# For each cut's middle frame: which source frame is Premiere actually showing, versus the one planned?
import re,sys,json,subprocess,glob,os
import xml.etree.ElementTree as ET
ROOT='/Users/pleand/coding/video/premiere-test/'; D=[d for d in glob.glob(ROOT+'project/*/26.12.18*')][0]
x=ET.parse(ROOT+'media/xml/big.xml').getroot(); tr=x.find('./sequence/media/video/track'); out=[]
for i,c in enumerate(tr.findall('clipitem')):
    n=c.findtext('name')
    if not n.startswith('IMG'): continue
    s,e,a=[int(c.findtext(k)) for k in('start','end','in')]; ty=[f.findtext('effect/effectid') for f in c.findall('filter')]; sp=1.05 if 'timeremap' in ty else 1
    if 'crop' in ty or 'basic' in ty: continue
    m=(s+e)//2; out.append((i,n,m,a+round((m-s)*sp),a,e-s,sp))
print([o for o in out if o[2]-15<=2601<=o[2]+15]); json.dump(out,open(ROOT+'media/xml/content.json','w'))
for i,c in enumerate(tr.findall('clipitem')):
    if int(c.findtext('start'))<=2601<int(c.findtext('end')): print('black cut',i,c.findtext('name'),{k:c.findtext(k) for k in('start','end','in','out')},[f.findtext('effect/effectid') for f in c.findall('filter')])
