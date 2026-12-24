# chiVe 1.3 mc90（Works Applications, Apache License 2.0）の上位語を、96次元・8bitに小さくする
#   使い方: python convert.py chive-1.3-mc90.txt kotoba.gz
import sys,re,gzip,struct,numpy as np
W=[];V=[]
for i,l in enumerate(open(sys.argv[1],encoding='utf-8')):
    if not i:continue
    p=l.rstrip('\n').split(' ')
    if len(p)!=301:continue
    w=p[0]
    if not re.fullmatch(r'[ぁ-んァ-ヴー一-龠々ヶ]{1,8}|[A-Za-z]{3,12}',w) or re.fullmatch(r'[ぁ-ん]+|[ァ-ヴー]|[一二三四五六七八九十百千万]+',w):continue
    W.append(w);V.append(np.array(p[1:],np.float32))
    if len(W)>=45000:break
V=np.stack(V);V/=np.linalg.norm(V,axis=1,keepdims=True);V-=V.mean(0)
u,s,vt=np.linalg.svd(V[:20000],full_matrices=False)
V=V-(V@vt[:2].T)@vt[:2]           # どの言葉にも共通する成分を除く
F=V/np.linalg.norm(V,axis=1,keepdims=True)
P=V@vt[2:98].T;P/=np.linalg.norm(P,axis=1,keepdims=True)
Q=np.clip(np.round(P*254),-127,127).astype(np.int8)
r=np.random.default_rng(0).integers(0,len(W),(4000,2));a=(F[r[:,0]]*F[r[:,1]]).sum(1);b=(P[r[:,0]]*P[r[:,1]]).sum(1);print(len(W),'元との相関',np.corrcoef(a,b)[0,1])
t='\n'.join(W).encode();open(sys.argv[2],'wb').write(gzip.compress(struct.pack('<III',len(W),96,len(t))+t+Q.tobytes(),9))
