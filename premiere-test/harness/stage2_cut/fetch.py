import ctypes, os, sys, time, unicodedata, shutil
nf=lambda s: unicodedata.normalize("NFC",s); ctypes.CDLL(None).setiopolicy_np(3,0,2)
import glob
R=glob.glob(os.path.expanduser("~/Library/CloudStorage/GoogleDrive-*/공유 드라이브/클레버리_콘텐츠작업"))[0]
def real(rel):
    p=R
    for x in rel.split("/"): p=next(e.path for e in os.scandir(p) if nf(e.name)==nf(x))
    return p
p=real(sys.argv[1])
for k in range(20):
    try: d=open(p,"rb").read(); break
    except OSError as e:
        if e.errno!=11 or k==19: raise
        time.sleep(1.5)
open(sys.argv[2],"wb").write(d); print(len(d))
