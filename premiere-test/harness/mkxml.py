# Build one FCP7 XML timeline holding everything that was unstable when done step by step:
# cut, 1.05x speed, crop, still image with an exact length, freeze, scale/position keyframes, dissolve, nested sequence, audio level.
import urllib.parse,json,sys,glob,unicodedata,os
R='<rate><timebase>60</timebase><ntsc>TRUE</ntsc></rate>'; ROOT='/Users/pleand/coding/video/premiere-test/'
D=[d for d in glob.glob(ROOT+'project/*/26.12.18*')][0]
url=lambda p:'file://localhost'+urllib.parse.quote(p); files={}
def F(key,path,frames,still=False):
    if key in files: return f'<file id="{key}"/>'
    files[key]=1; aud='' if still else '<audio><channelcount>1</channelcount></audio>'
    return f'<file id="{key}"><name>{os.path.basename(path)}</name><pathurl>{url(path)}</pathurl>{R}<duration>{frames}</duration><media><video><samplecharacteristics>{R}<width>1080</width><height>1920</height></samplecharacteristics></video>{aud}</media></file>'
def par(i,v,kf=None,rng=''):
    body=''.join(f'<keyframe><when>{w}</when><value>{x}</value></keyframe>' for w,x in kf) if kf else f'<value>{v}</value>'
    return f'<parameter authoringApp="PremierePro"><parameterid>{i}</parameterid><name>{i}</name>{rng}{body}</parameter>'
def fx(name,eid,cat,typ,ps,mt='video'): return f'<filter><effect><name>{name}</name><effectid>{eid}</effectid><effectcategory>{cat}</effectcategory><effecttype>{typ}</effecttype><mediatype>{mt}</mediatype>{ps}</effect></filter>'
speed=lambda s:fx('Time Remap','timeremap','motion','motion',par('variablespeed',0)+par('speed',s)+par('reverse','FALSE'))
crop=lambda l=0,t=0,r=0,b=0:fx('Crop','crop','motion','motion',par('left',l)+par('right',r)+par('top',t)+par('bottom',b))
motion=lambda scale=100,kf=None,c=(0,0),rot=0:fx('Basic Motion','basic','motion','motion',par('scale',scale,kf,'<valuemin>0</valuemin><valuemax>1000</valuemax>')+par('rotation',rot)+par('center',f'<horiz>{c[0]}</horiz><vert>{c[1]}</vert>'))
level=lambda v:fx('Audio Levels','audiolevels','audiolevels','audiolevels',par('level',v),'audio')
n=[0]
def clip(name,f,s,e,a,b,fl='',kind='v',extra=''):
    n[0]+=1; return f'<clipitem id="c{n[0]}"><name>{name}</name><enabled>TRUE</enabled><duration>{b}</duration>{R}<start>{s}</start><end>{e}</end><in>{a}</in><out>{b}</out>{f}{fl}{extra}</clipitem>'
FMT=f'<format><samplecharacteristics>{R}<width>1080</width><height>1920</height><pixelaspectratio>square</pixelaspectratio></samplecharacteristics></format>'
src='<sourcetrack><mediatype>audio</mediatype><trackindex>1</trackindex></sourcetrack>'
M=lambda k:f'{D}/IMG_{k}.MOV'; PNG=ROOT+'exports/freeze.png'
A=lambda: F('f2925',M(2925),614); B=lambda:F('f2922',M(2922),615); P=lambda:F('png',PNG,300,True)
def dis(at,d=18): return f'<transitionitem>{R}<start>{at-d//2}</start><end>{at+d//2}</end><alignment>center</alignment><effect><name>Cross Dissolve</name><effectid>Cross Dissolve</effectid><effectcategory>Dissolve</effectcategory><effecttype>transition</effecttype><mediatype>video</mediatype></effect></transitionitem>'
inner=f'<sequence id="nest1"><name>XML_INNER</name><duration>120</duration>{R}<media><video>{FMT}<track>'+clip('IMG_2922.MOV',B(),0,60,0,60)+clip('IMG_2922.MOV',B(),60,120,300,360)+'</track></video><audio><track>'+clip('IMG_2922.MOV',B(),0,60,0,60,extra=src)+clip('IMG_2922.MOV',B(),60,120,300,360,extra=src)+'</track></audio></media></sequence>'
v1=clip('IMG_2925.MOV',A(),0,120,0,126,speed(105))+dis(120)+clip('IMG_2922.MOV',B(),120,240,60,180,crop(t=20,b=20))+clip('IMG_2925.MOV',A(),240,360,200,320,motion(100,[(200,100),(320,160)]))+clip('freeze.png',P(),360,450,0,90)+clip('XML_INNER',inner,450,570,0,120)
v2=clip('freeze.png',P(),270,315,0,45,motion(40,c=(0.2,-0.2)))
a1=clip('IMG_2925.MOV',A(),0,120,0,126,speed(105)+level(0.5),extra=src)+clip('IMG_2922.MOV',B(),120,240,60,180,extra=src)+clip('IMG_2925.MOV',A(),240,360,200,320,extra=src)+clip('XML_INNER','<sequence id="nest1"/>',450,570,0,120,extra=src)
open(ROOT+'media/xml/all.xml','w').write(f'<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE xmeml><xmeml version="4"><sequence id="main"><name>{sys.argv[1]}</name><duration>570</duration>{R}<media><video>{FMT}<track>{v1}</track><track>{v2}</track></video><audio><track>{a1}</track></audio></media></sequence></xmeml>')
