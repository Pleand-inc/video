# 28 identical 20-frame pieces of one 1.8 s clip: piece 0 is the untouched reference, each other piece gets one effect or transition.
src=open('mkxml.py').read().split("inner=f'")[0]; exec(src); N=28
v=a=''; f=lambda:F('f',M(2938),108)
for i in range(N): v+=clip('IMG_2938.MOV',f(),i*20,i*20+20,40,60); a+=clip('IMG_2938.MOV',f(),i*20,i*20+20,40,60,extra='<sourcetrack><mediatype>audio</mediatype><trackindex>1</trackindex></sourcetrack>')
open(ROOT+'media/xml/ctl.xml','w').write(f'<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE xmeml><xmeml version="4"><sequence id="main"><name>CTL</name><duration>{N*20}</duration>{R}<media><video>{FMT}<track>{v}</track></video><audio><track>{a}</track></audio></media></sequence></xmeml>')
