import re,sys,os
src=open('/Users/pleand/coding/video/premiere-test/harness/mkxml.py',encoding='utf-8').read().split("M=lambda k:")[0]
src=re.sub(r"\nD=\[.*?\]\[0\]\n","\n",src); exec(src)
R='<rate><timebase>24</timebase><ntsc>TRUE</ntsc></rate>'; M='/Users/pleand/coding/video/premiere-test/rebuild/media/'
def FF(key,name,frames,w=0,h=0,ch=0):
    if key in files: return f'<file id="{key}"/>'
    files[key]=1; v=f'<video><samplecharacteristics>{R}<width>{w}</width><height>{h}</height></samplecharacteristics></video>' if w else ''
    a=f'<audio><channelcount>{ch}</channelcount></audio>' if ch else ''
    return f'<file id="{key}"><name>{name}</name><pathurl>{url(M+name)}</pathurl>{R}<duration>{frames}</duration><media>{v}{a}</media></file>'
fmt=lambda w,h:f'<format><samplecharacteristics>{R}<width>{w}</width><height>{h}</height><pixelaspectratio>square</pixelaspectratio></samplecharacteristics></format>'
def dis(at,d=18): return f'<transitionitem>{R}<start>{at-d//2}</start><end>{at+d//2}</end><alignment>center</alignment><effect><name>Cross Dissolve</name><effectid>Cross Dissolve</effectid><effectcategory>Dissolve</effectcategory><effecttype>transition</effecttype><mediatype>video</mediatype></effect></transitionitem>'
GS=lambda:FF('grill','grill_smoke.mp4',217,480,854,2); RAW=lambda:FF('raw','raw.png',300,941,1672); CK=lambda:FF('ck','cooked.png',300,941,1671)
OIL=lambda:FF('oil3','oil3.png',300,1080,1920); OM=lambda:FF('om','oil_motion.mp4',240,720,1280); SM=lambda:FF('sm','smoke_pr.mov',120,1088,1920)
aud=lambda k,n,f,c:FF(k,n,f,ch=c)
def seq(i,name,d,w,h,tracks,at=''): return f'<sequence id="{i}"><name>{name}</name><duration>{d}</duration>{R}<media><video>{fmt(w,h)}'+''.join(f'<track>{t}</track>' for t in tracks)+f'</video><audio>{at}</audio></media></sequence>'
still=lambda h:motion(80,c=(0,0.1125*1920/h))
X=20  # cut point of raw -> cooked, 28-frame dissolve centred on it
grill=seq('n_grill','GRILL_E',54,1080,1920,[clip('raw.png',RAW(),0,X,30,30+X,still(1672))+dis(X,28)+clip('cooked.png',CK(),X,54,30,30+54-X,still(1671))])
oil=seq('n_oil','OIL_E',23,720,1280,[clip('oil_motion.mp4',OM(),0,21,23,44),clip('oil3.png',OIL(),0,23,0,23,motion(66))])
zoom=lambda:motion(145,[(0,145),(54,150.8)],c=(0,0.3401-0.5))
v1=clip('grill_smoke.mp4',GS(),0,54,122,176,motion(225))+clip('GRILL_E',grill,54,108,0,54,zoom())
v2=clip('OIL_E',oil,54,77,0,23,motion(55,c=(0,(0.52708+0.36562-0.5-0.5)*1920/1280)))
v3=''
vS=clip('shadow.png',FF('sh','shadow.png',300,1080,1920),0,54,0,54)
v4=clip('GRILL_E','<sequence id="n_grill"/>',54,108,0,54,zoom())
smoke=lambda:clip('smoke_pr.mov',SM(),0,16,0,16)+clip('smoke_pr.mov',SM(),16,20,7,11,speed(225))+clip('smoke_pr.mov',SM(),20,27,6,13,speed(450))+clip('smoke_pr.mov',SM(),27,38,15,26,speed(450))
v5=smoke(); v6=smoke()
def st(i): return f'<sourcetrack><mediatype>audio</mediatype><trackindex>{i}</trackindex></sourcetrack>'
OD=lambda:aud('od','oil_down.mp4',241,2)
import math
db=lambda d:level(round(10**(d/20),5)); W=[[],[],[],[],[]]
FI={'grill':lambda:GS(),'od':lambda:OD(),'bgm':lambda:aud('bgm','bgm.mp3',2626,2),'drip':lambda:aud('drip','drip.mp3',59,2),'sw':lambda:aud('sw','swosh.mp3',10,2),'ns':lambda:aud('ns','nar_smoke.mp3',92,1),'na':lambda:aud('na','nar_all.mp3',135,1)}
P=[(0,'grill',0,54,122,-6.9),(0,'od',54,108,52,0),(1,'bgm',0,107,426,-15.4),(1,'bgm',107,108,2558,-15.4),(2,'drip',54,108,0,-9.4),(3,'sw',74,84,0,-16.7),(4,'ns',0,20,2,0),(4,'ns',20,40,23,0),(4,'ns',52,71,50,1.7),(4,'na',74,95,67,1.7)]
def atr(t):
    st2=t<4; o=''
    for ch in ((1,2) if st2 else (1,)):
        b=''.join(clip(k,FI[k](),s0,e0,a0,a0+e0-s0,db(d),extra=st(ch)).replace('<clipitem ','<clipitem premiereChannelType="%s" '%('stereo' if st2 else 'mono'),1) for q,k,s0,e0,a0,d in P if q==t)
        o+='<track currentExplodedTrackIndex="%d" totalExplodedTrackCount="%d" premiereTrackType="Stereo">%s</track>'%(ch-1,2 if st2 else 1,b)
    return o
main=f'<sequence id="main"><name>MAIN_E</name><duration>108</duration>{R}<media><video>{fmt(1080,1920)}'+''.join(f'<track>{t}</track>' for t in (v1,vS,v3,v2,v4,v5,v6))+'</video><audio>'+''.join(atr(t) for t in range(5))+'</audio></media></sequence>'
open('/Users/pleand/coding/video/premiere-test/rebuild/build/main_e.xml','w').write(f'<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE xmeml><xmeml version="4">{main}</xmeml>'); print('xml ok')
