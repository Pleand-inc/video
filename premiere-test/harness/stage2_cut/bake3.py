src=open("/private/tmp/claude-501/s/180990478285/scratchpad/s2/bake2.py",encoding="utf-8").read().split("\nKO=[")[0]; exec(src)
ko=swap(blob("3754"),"TDTDCloudGo","GmarketSansBold"); en=blob("3765"); P=json.load(open(D+"mg2/plan.json"))
for c in P: bake(swap(ko if c["lang"]=="ko" else en,"1. 자꾸 다침" if c["lang"]=="ko" else "Keeps getting hurt",c["text"]),c["text"],c["out"])
print("baked",len(P))
