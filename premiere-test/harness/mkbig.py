# A realistic-size plan: 100 cuts (every one at 1.05x unless zoomed), crops, zooms, 2 nested parts, 40 captions. Writes XML + caption plan + expected times.
import subprocess,glob,json,random
src=open('mkxml.py').read().split("inner=f'")[0].replace("[d for d in glob","[d for d in glob"); exec(src)
random.seed(7); L={}
for k in (2907,2922,2925,2931,2933,2934,2938,2940):
    d=subprocess.run(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=duration','-of','csv=p=0',M(k)],capture_output=True,text=True).stdout.strip().strip(','); L[k]=int(float(d)*60000/1001)-4
print(L); f=lambda k:F(f'f{k}',M(k),L[k]); ks=[k for k in L if L[k]>70]; v=a='' ; t=0; exp=[]
inner=lambda i,k:f'<sequence id="nest{i}"><name>BIG_NEST{i}</name><duration>40</duration>{R}<media><video>{FMT}<track>'+clip(f'IMG_{k}.MOV',f(k),0,20,0,20)+clip(f'IMG_{k}.MOV',f(k),20,40,30,50)+'</track></video><audio><track>'+clip(f'IMG_{k}.MOV',f(k),0,20,0,20,extra=src2)+clip(f'IMG_{k}.MOV',f(k),20,40,30,50,extra=src2)+'</track></audio></media></sequence>'
src2='<sourcetrack><mediatype>audio</mediatype><trackindex>1</trackindex></sourcetrack>'
for i in range(100):
    if i in (30,70):
        n_='BIG_NEST%d'%(1 if i==30 else 2); v+=clip(n_,inner(1 if i==30 else 2,2925 if i==30 else 2922),t,t+40,0,40); a+=clip(n_,f'<sequence id="nest{1 if i==30 else 2}"/>',t,t+40,0,40,extra=src2); exp.append([n_,t,t+40,1]); t+=40; continue
    k=random.choice(ks); d=random.randint(20,40); zoom=i%10==5; s=100 if zoom else 105; use=d if zoom else round(d*1.05); st=random.randint(0,L[k]-use-2)
    fl=motion(100,[(st,100),(st+use,130)]) if zoom else speed(105)+(crop(t=15,b=15) if i%10==7 else '')
    i0=st if zoom else round(st/1.05); o0=i0+d  # Premiere multiplies a sped-up clip's in point by the speed, so divide it here
    v+=clip(f'IMG_{k}.MOV',f(k),t,t+d,i0,o0,fl); a+=clip(f'IMG_{k}.MOV',f(k),t,t+d,i0,o0,'' if zoom else speed(105),extra=src2); exp.append([f'IMG_{k}.MOV',t,t+d,s/100,st,bool(zoom or i%10==7)]); t+=d
open(ROOT+'media/xml/big.xml','w').write(f'<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE xmeml><xmeml version="4"><sequence id="main"><name>BIG</name><duration>{t}</duration>{R}<media><video>{FMT}<track>{v}</track></video><audio><track>{a}</track></audio></media></sequence></xmeml>')
W=['생선 냄새','걱정 없이','집에서 굽는','노르웨이 고등어','겉은 바삭','속은 촉촉','무연그릴 하나로','전자레인지에 쏙','기름 튐 없이','설거지도 간편하게']; caps=[]; step=t//40
for i in range(40): caps.append({'style':['6536','6494','3026'][i%3 if i%7 else 0],'text':f'{W[i%10]} {i+1}','out':ROOT+f'media/mogrt/big{i+1:02d}.mogrt','s':i*step,'e':(i+1)*step})
json.dump({'cuts':exp,'caps':caps,'total':t},open(ROOT+'media/xml/big.json','w'),ensure_ascii=False); json.dump(caps,open(ROOT+'media/xml/big_caps.json','w'),ensure_ascii=False); print('cuts',len(exp),'frames',t,'=',round(t*1001/60000,1),'s, captions',len(caps))
