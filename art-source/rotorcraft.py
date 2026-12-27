"""Export the pilot-free flight model with two animated rotors, in metres.
Run from monsoon-rescue after extracting the source PBR atlas with extract.mjs.
"""
import numpy as np
import json,struct
from pathlib import Path
from math import pi,sin,cos
parts=Path('art-source/rotorcraft')
output=Path('../Monsoon Rescue - SAR 07.glb')
doc=dict(asset={'version':'2.0','generator':'Kora Rescue / Tripo Studio and Three.js game rig'},scene=0,
    scenes=[dict(nodes=[0,1,2])],bufferViews=[],accessors=[],nodes=[],meshes=[],materials=[],images=[],textures=[],buffers=[])
data=bytearray()
def append(buf):
    data.extend(bytes((-len(data))%4))
    doc['bufferViews'].append(dict(buffer=0,byteOffset=len(data),byteLength=len(buf)))
    data.extend(buf)
    return len(doc['bufferViews'])-1
def accessor(values,indices=False):
    values=np.asarray(values,dtype='<u4' if indices else '<f4')
    assert np.isfinite(values).all()
    n=values.shape[1] if values.ndim>1 else 1
    item=dict(bufferView=append(values.tobytes()),componentType=5125 if indices else 5126,
            count=len(values),type=['','SCALAR','VEC2','VEC3','VEC4'][n])
    if n==1 or n==3:
        item.update(min=values.reshape(-1,n).min(0).tolist(),max=values.reshape(-1,n).max(0).tolist())
    doc['accessors'].append(item)
    return len(doc['accessors'])-1
def node(name,origin,attrs,indices,mat):
    i=len(doc['meshes'])
    doc['meshes'].append(dict(name=name,primitives=[dict(attributes=attrs,indices=accessor(indices,True),material=mat)]))
    doc['nodes'].append(dict(name=name,translation=origin,mesh=i))
for i in range(3):
    doc['textures'].append(dict(source=i))
    doc['images'].append(dict(bufferView=append((parts/f'g{i}').read_bytes()),mimeType='image/png' if i==2 else 'image/jpeg'))
doc['materials']=[dict(name='Vermilion lacquer',pbrMetallicRoughness=dict(baseColorTexture=dict(index=0),metallicRoughnessTexture=dict(index=1),metallicFactor=.7,roughnessFactor=.76),normalTexture=dict(index=2,scale=.84)),dict(name='Graphite blades',pbrMetallicRoughness=dict(metallicFactor=.4,roughnessFactor=.34),doubleSided=True)]
with open('dist/assets/airframe.bin','rb') as f:
    nv,ni=struct.unpack('<II',f.read(8))
    def get(t,n):
        return np.fromfile(f,t,count=nv*n).reshape(-1,n).astype(np.float32)
    def normalized(v):
        return v/np.maximum(np.linalg.norm(v,axis=1,keepdims=True),1e-9)
    pos,normal,tangent=get('<i2',3)/3600,normalized(get('b',3)),get('b',4)
    tangent[:,:3]=normalized(tangent[:,:3])
    tangent[:,3]=np.sign(tangent[:,3])
    f.read(f.tell()%2)
    uv=get('<u2',2)/65535
    f.read((-f.tell())%4)
    index=np.fromfile(f,'<u4')
    assert len(index)==ni and max(index)<nv
node('SAR 07',[0,1.635,0],dict(POSITION=accessor(pos),NORMAL=accessor(normal),TANGENT=accessor(tangent),TEXCOORD_0=accessor(uv)),index,0)
anim=dict(name='Flight',samplers=[],channels=[])
for main in (True,False):
    xyz=[]; normals=[]; colors=[]; idx=[]
    def section(origin,axis,w,h,col,segments=12):
        origin=np.array(origin)
        a=np.array(axis)
        b=np.cross(a,[0,1,0] if abs(a[1])<.001 else [1,0,0])
        b=b/np.linalg.norm(b)
        c=normalized(np.cross(a,b).reshape(1,-1))[0]
        base=len(xyz)
        for j in range(segments+1):
            q=j*2*pi/segments
            n=normalized((b*cos(q)/w+c*sin(q)/h).reshape(1,-1))[0]
            for end in [0,1]:
                v=origin+a*end+b*w*cos(q)+c*h*sin(q)
                xyz.append(v if main else [v[1],-v[0],v[2]])
                normals.append(n if main else [n[1],-n[0],n[2]])
                colors.append(col)
            k=base+j*2
            if j:idx.extend([k-2,k,k+1,k+1,k-1,k-2])
        for j in range(1,segments-1):
            k=base+j*2
            idx.extend([base,k+2,k,base+1,k+1,k+3])
    black=[.011,.017,.021]; steel=[.17,.19,.22]
    count=4 if main else 10
    section([0,-.095,0],[0,.21,0],.145,.145,steel,24)
    for i in range(count):
        a=2*pi*i/count; axis=np.array([sin(a),0.,cos(a)])
        if main:
            for start,end,w,h,col in [(.12,.85,.073,.073,steel),(.39,.48,.084,.084,black),(.63,.95,.089,.089,black),(.84,5.67,.155,.03,black),(5.67,5.79,.155,.03,[1.,.92,.58]),(5.79,5.9,.155,.03,black),(5.9,6.18,.155,.03,[1.,.11,.012]),(6.18,6.26,.155,.03,[1.,.91,.57])]:
                section(axis*start,axis*(end-start),w,h,col)
        else: section(axis*.09,axis*.433,.044,.022,black)
    node('Main rotor' if main else 'Enclosed fan',[0,3.249,.326] if main else [0,2.057,7.127],
         dict(POSITION=accessor(xyz),NORMAL=accessor(normals),COLOR_0=accessor(colors)),idx,1)
    turns=11 if main else 17
    times=np.linspace(0,2,turns*8+1)
    values=[[0,sin(t*turns*pi/2),0,cos(t*turns*pi/2)] if main else [sin(t*turns*pi/2),0,0,cos(t*turns*pi/2)] for t in times]
    anim['channels'].append(dict(sampler=len(anim['samplers']),target=dict(node=len(doc['nodes'])-1,path='rotation')))
    anim['samplers'].append(dict(input=accessor(times),output=accessor(values),interpolation='LINEAR'))
doc['animations']=[anim]
data.extend(bytes(-len(data)%4));doc['buffers']=[dict(byteLength=len(data))]
meta=json.dumps(doc,separators=(',',':')).encode()
meta+=b' '*(-len(meta)%4)
output.write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(meta)+len(data),len(meta),b'JSON')+meta+struct.pack('<I4s',len(data),b'BIN\0')+data)
print('Animated GLB bytes',output.stat().st_size)
