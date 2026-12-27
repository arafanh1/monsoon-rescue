from pathlib import Path
import numpy as np, struct
from PIL import Image
root=Path(__file__).parent
out=Path('dist/assets')
def raw(i,t,cols): return np.fromfile(root/('g'+str(i)),t).reshape(-1,cols)
v=raw(3,'f',3)
id=raw(7,'I',3)
n=raw(4,'b',4).astype(float)[:,:3]/127
t=raw(5,'b',4).astype(float)/127
uv=raw(6,'f',2)
x,y,z=v[id].mean(1).T
remove=((x+.407)**2+(y-.0115)**2<.046**2)
id=id[~remove]
a,u=np.unique(id,return_inverse=True)
s=np.array([11.05,11.63,11.85])
def rot(a):return a[:,[2,1,0]]*[1,1,-1]
def unit(a):
 return np.rint(127*a/(np.linalg.norm(a,axis=1,keepdims=True)+1e-12)).astype('b')
p=rot((v[a]-[.238,-.025,0.])*s)
p[:,0]*=1.-.128*np.clip((-p[:,1]-1.015)/.42,0,1)
print('bounds',p.min(0),p.max(0),len(a),len(id))
with open(out/'airframe.bin','wb') as f:
 f.write(struct.pack('<II',len(a),id.size))
 # signed fixed-point, 0.28mm resolution
 assert np.max(abs(p))*3600<32767 and len(a)>65535
 np.rint(p*3600).astype('<i2').tofile(f)
 unit(rot(n[a]/s)).tofile(f)
 np.column_stack([unit(rot(t[a,:3]*s)),np.rint(t[a,3]*127)]).astype('b').tofile(f)
 if f.tell()%2: f.write(bytes(1))
 print(uv.min(),uv.max())
 np.rint(np.clip(uv[a],0,1)*65535).astype('<u2').tofile(f)
 while f.tell()%4: f.write(bytes(1))
 u.astype('<I').tofile(f)
import sys
if '--mesh-only' in sys.argv: sys.exit(0)
for i,file in enumerate(['enamel','finish','panels']):
 im=Image.open(root/('g'+str(i)))
 print(im.size,im.mode)
 if i: im.thumbnail((2048,2048),Image.Resampling.LANCZOS)
 im.save(out/(file+'.webp'),quality=[94,88,94][i],method=4)
