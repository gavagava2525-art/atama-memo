# PP-OCRv6 small（rapidocr 3.10.1 の wheel に入っているもの）の重みを16bitにして小さくする
import onnx,numpy as np,gzip,onnxruntime as o
from onnx import numpy_helper as H,helper as h,TensorProto as T
for f in('det','rec'):
    m=onnx.load(f'rapid/rapidocr/models/PP-OCRv6_{f}_small.onnx');g=m.graph;new=[];n=0
    for i in list(g.initializer):
        if i.data_type==T.FLOAT:
            a=H.to_array(i)
            if a.size>=256 and np.abs(a).max()<6e4:
                nm=i.name;g.initializer.remove(i);g.initializer.append(H.from_array(a.astype(np.float16),nm+'_h'));new.append(h.make_node('Cast',[nm+'_h'],[nm],to=T.FLOAT));n+=1
    for k in list(g.node):
        if k.op_type=='Constant' and k.attribute[0].name=='value' and k.attribute[0].t.data_type==T.FLOAT:
            a=H.to_array(k.attribute[0].t)
            if a.size>=256 and np.abs(a).max()<6e4:k.attribute[0].t.CopyFrom(H.from_array(a.astype(np.float16)));out=k.output[0];k.output[0]=out+'_h';new.append((k,h.make_node('Cast',[out+'_h'],[out],to=T.FLOAT)));n+=1
    nodes=[]
    late={id(x[0]):x[1] for x in new if isinstance(x,tuple)}
    nodes=[x for x in new if not isinstance(x,tuple)]
    for k in g.node:
        nodes.append(k)
        if id(k) in late:nodes.append(late[id(k)])
    nodes=[onnx.NodeProto.FromString(x.SerializeToString()) for x in nodes]
    del g.node[:];g.node.extend(nodes)
    ch=[p.value for p in m.metadata_props if p.key=='character']
    if ch:open('model/dict.txt','w').write(ch[0])
    del m.metadata_props[:]
    onnx.save(m,f'model/{f}.onnx');b=open(f'model/{f}.onnx','rb').read();z=gzip.compress(b,9);open(f'model/{f}.onnx.gz','wb').write(z)
    x=np.random.default_rng(0).random((1,3,48,320) if f=='rec' else (1,3,320,320),np.float32)
    r=[o.InferenceSession(p).run(None,{'x':x})[0] for p in(f'rapid/rapidocr/models/PP-OCRv6_{f}_small.onnx',f'model/{f}.onnx')]
    print(f,n,len(b),len(z),'maxdiff',np.abs(r[0]-r[1]).max(),m.opset_import[0].version)
