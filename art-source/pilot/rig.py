# Run in Blender 5.3 with the decompressed Tripo mesh in this directory.
from pathlib import Path
import os,bpy,json,struct,math
os.chdir(Path(__file__).parent)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.import_scene.gltf(filepath=str(Path('crew.gltf').absolute()))
pilot=next(o for o in bpy.context.scene.objects if o.type=='MESH')
pilot.name='Kora | Flight crew'
bpy.context.view_layer.objects.active=pilot
pilot.scale=(1.82,)*3
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.remove_doubles(threshold=.00003)
bpy.ops.object.mode_set(mode='OBJECT')
m=pilot.modifiers.new('Lightweight field rig','DECIMATE')
m.ratio=.128
m.use_collapse_triangulate=True
bpy.ops.object.modifier_apply(modifier=m.name)
geo=pilot.data
geo.calc_loop_triangles()
for p in geo.polygons:p.use_smooth=True
def smooth(x):
    t=max(0,min(1,x))
    return t*t*(3-2*t)
rig=[('pelvis',-1,[0,.891,-.014]),('torso',0,[0,1.008,0]),('head',1,[0,1.524,.005])]
for n,s in enumerate([-1,1]):
    k=len(rig)
    rig.extend([('hip'+str(n),0,[s*.121,.891,-.014]),('knee'+str(n),k,[s*.136,.488,-.021]),('boot'+str(n),k+1,[s*.155,.116,-.065]),('shoulder'+str(n),1,[s*.193,1.438,0]),('elbow'+str(n),k+3,[s*.302,1.118,-.005])])
weights=[]
groups=[pilot.vertex_groups.new(name=n) for n,_,_ in rig]
for v in geo.vertices:
    z,x,y=v.co
    k=3 if x<0 else 8
    if y>1.48 and abs(x)<.168:
        i,j,t=1,2,smooth((y-1.48)/.112)
    elif y>.694 and y<1.506 and abs(x)>.218+max(0,1.34-y)*.07:
        if y>1.25:i,j,t=k+3,1,smooth((y-1.322)/.175)*(.93-.77*smooth((abs(x)-.17)/.15))
        else:i,j,t=k+4,k+3,smooth((y-1.06)/.142)
    elif y>.96:i,j,t=0,1,smooth((y-.96)/.24)
    elif y>.68:i,j,t=k,0,smooth((y-.76)/.179)
    elif y>.27:i,j,t=k+1,k,smooth((y-.374)/.227)
    else:i,j,t=k+2,k+1,smooth((y-.083)/.148)
    for idx,w in [(i,1-t),(j,t)]:
        if w>0:groups[idx].add([v.index],w,'REPLACE')
    weights.append((i,j,round(t*255)))
arm=bpy.data.armatures.new('Kora joints')
obj=bpy.data.objects.new('Pilot rig',arm)
bpy.context.collection.objects.link(obj)
bpy.context.view_layer.objects.active=obj
obj.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
bones=[]
for i,(name,parent,(x,y,z)) in enumerate(rig):
    bone=arm.edit_bones.new(name)
    bone.head=(z,x,y)
    child=next((a[2] for a in rig if a[1]==i),[x,y+.12,z])
    if 'elbow' in name:child=[x*1.14,.786,z+.03]
    if 'boot' in name:child=[x,.065,.121]
    bone.tail=(child[2],child[0],child[1])
    if parent>=0:bone.parent=bones[parent]
    bones.append(bone)
bpy.ops.object.mode_set(mode='OBJECT')
pilot.parent=obj
pilot.modifiers.new('Pose','ARMATURE').object=obj
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(Path('KoraPilot.blend').absolute()),compress=True)
tex=geo.uv_layers.active.data
geo.calc_loop_triangles()
verts={}; indices=[];data=bytearray()
for tri in geo.loop_triangles:
    for l in tri.loops:
        idx=geo.loops[l].vertex_index
        v=geo.vertices[idx]
        z,x,y=v.co
        nz,nx,ny=v.normal
        u,t=tex[l].uv
        key=(idx,round(u,6),round(t,6))
        if key not in verts:
            verts[key]=len(verts)
            data.extend(struct.pack('<3h2H3b3B',round(x*16000),round(y*16000),round(z*16000),round(max(0,min(1,u))*65535),round(max(0,min(1,t))*65535),round(nx*127),round(ny*127),round(nz*127),*weights[idx]))
        indices.append(verts[key])
print('PRODUCTION',len(verts),len(indices)//3,len(data))
with open('pilot.bin','wb') as f:
    f.write(struct.pack('<II',len(verts),len(indices)))
    f.write(data)
    f.write(struct.pack('<%dH'%len(indices),*indices))
Path('rig.json').write_text(json.dumps(rig))

