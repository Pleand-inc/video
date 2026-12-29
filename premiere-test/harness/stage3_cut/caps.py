import json
S="/private/tmp/claude-501/s/330925258719/scratchpad/s3/mg/"
C=[(0,50,"“전자레인지로 구움”"),(50,170,"“전자레인지로 구움”\r← 이 부분 안 믿김"),(170,275,"전자레인지는 원래\r음식 속 수분을 데움"),(275,335,"그래서 눅눅해짐"),(335,388,"근데 얘는 바닥판이"),(388,440,"마이크로파를 흡수해서"),(440,482,"열로 바꿈"),(482,539,"최대 230도까지 올라감"),(539,665,"닿은 면이\r프라이팬처럼 구워짐"),(665,760,"뚜껑이 수분을 잡아서"),(760,850,"속은 촉촉함"),(850,985,"전자레인지: 나도 내가\r이걸 할 줄 몰랐음")]
P=[dict(style="6536",text=t,out=S+f"{i:02d}.mogrt",s=a,e=b) for i,(a,b,t) in enumerate(C)]
P+=[dict(style="6536",text="이해를 돕기 위해 열을 표현한 장면",out=S+"note.mogrt",s=409,e=539,label=1),dict(style="6536",text="클레버리 전자레인지 그릴",out=S+"label.mogrt",s=985,e=1075,label=1)]
json.dump(P,open(S+"plan.json","w"),ensure_ascii=False)
