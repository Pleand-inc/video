"""usage: prune.py in.prproj out.prproj ids.json   Drops these sequences, and what only they used, from a closed project."""
import gzip,re,sys,json,unicodedata,collections
t=gzip.open(sys.argv[1]).read().decode("utf-8"); drop=set(json.load(open(sys.argv[3])))
parts=re.split(r"(?m)^(?=\t<[A-Za-z])",t); head=parts[0]; body=parts[1:]; objs={}
for i,b in enumerate(body):
    m=re.match(r'\t<(\w+)[^>]*?Object(U?ID)="([^"]+)"',b)
    if m: objs[m[3]]=i
refs=lambda b:set(re.findall(r'Object(?:U?Ref)="([^"]+)"',b))
def reach(bodies):
    todo=[i for i,b in enumerate(bodies) if b is not None and (i not in set(objs.values()) or re.match(r"\t<(Project|RootProjectItem) ",b))]; seen=set(todo)
    while todo:
        for r in refs(bodies[todo.pop()]):
            j=objs.get(r)
            if j is not None and j not in seen: seen.add(j); todo.append(j)
    return seen
old=reach(body); seqi={objs[d] for d in drop}; assert len(seqi)==5 and all(body[i].startswith("\t<Sequence ") for i in seqi)
# project items whose own chain (master clip, clip, source) leads to one of the five sequences
items=[i for i,b in enumerate(body) if b.startswith("\t<ClipProjectItem ")]; kill={}
for i in items:
    m=re.search(r'<MasterClip ObjectURef="([^"]+)"',body[i]); seen=set(); todo=[objs[m[1]]] if m else []
    for _ in range(6):
        nx=[]
        for j in todo:
            if j in seen: continue
            seen.add(j)
            if j in seqi: kill[i]=j
            if not body[j].startswith("\t<Sequence "): nx+=[objs[r] for r in refs(body[j]) if r in objs]
        todo=nx
print("items leading to them:",len(kill)); assert len(kill)==5
new=list(body); uid={re.match(r'\t<\w+[^>]*?ObjectU?ID="([^"]+)"',body[i])[1] for i in kill}
for i,b in enumerate(new):
    if re.match(r"\t<(BinProjectItem|RootProjectItem) ",b):
        def fix(m):
            rows=[r for r in re.findall(r'[ \t]*<Item Index="\d+" [^>]*/>\r?\n',m[2]) if not any(u in r for u in uid)]
            return m[1]+"".join(re.sub(r'Index="\d+"',f'Index="{k}"',r) for k,r in enumerate(rows))+m[3]
        new[i]=re.sub(r"(<Items [^>]*>\r?\n)(.*?)([ \t]*</Items>)",fix,b,flags=re.S)
live=reach(new); gone=old-live; print("left reachable of the five:",len(seqi&live)); 
if seqi&live:
    for i in seqi&live: u=re.search(r'ObjectUID="([^"]+)"',body[i])[1]; print([new[j][:90] for j in live if u in refs(new[j])]); 
    sys.exit(1)
print("objects removed",len(gone),collections.Counter(re.match(r"\t<(\w+)",body[i])[1] for i in gone).most_common(8)); assert not any(body[i].startswith("\t<Media ") for i in gone),"media lost"
tail=body[-1][body[-1].rfind("</PremiereData>"):] if "</PremiereData>" in body[-1] and len(body)-1 in gone else ""
out=head+"".join(b for i,b in enumerate(new) if i not in gone)+tail
import xml.etree.ElementTree as E; E.fromstring(out)
with gzip.open(sys.argv[2],"wb") as f: f.write(out.encode("utf-8"))
