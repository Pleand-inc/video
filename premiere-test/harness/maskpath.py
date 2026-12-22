import gzip,re,base64,struct,sys
x=gzip.open(sys.argv[1]).read().decode('utf-8','replace'); seen=set(); n=0
for m in re.finditer(r'<Name>Path</Name>',x):
    s=x.rfind('\n\t<',0,m.start()); e=x.index('\n\t</',m.end()); q=x[s:e]; v=re.search(r'Value[^>]*Encoding="base64"[^>]*>([^<]+)<',q)
    if not v or v[1] in seen: continue
    seen.add(v[1]); d=base64.b64decode(v[1]); n+=1
    if n==1: print(re.sub(r'\s+',' ',re.sub(r'>[A-Za-z0-9+/=]{60,}','>B64',q))[:900]); print(d.hex())
    if n<=5: print(len(d),'off2',[round(f,3) for f in struct.unpack('<%df'%((len(d)-22)//4),d[22:22+(len(d)-22)//4*4])])
print('distinct',n)
