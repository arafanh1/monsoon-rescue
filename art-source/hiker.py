# Original Monsoon Rescue alpine hiker. Geometry dimensions in millimetres.
import bpy,math,json,os
from pathlib import Path
from math import cos,sin,pi
from mathutils import Vector
os.chdir(Path(__file__).parent)
scene=bpy.data.scenes.new('Ridge | survivor')
bpy.context.window.scene=scene
bpy.context.preferences.filepaths.save_version=0
colors={'ink':'111c28','boot':'47362e','web':'27343c','pant':'243c50','knee':'40627b','fire':'f93c19','amber':'ff8a12','sun':'ffbf16','reflect':'fffcde','lime':'dcff56','metal':'7397a5','skin':'b86845','shade':'59322b','ocean':'0c7597','blue':'144667','lens':'20637a','snow':'9de5ee'}
mats={}
for key,c in colors.items():
 m=bpy.data.materials.new(key)
 m.diffuse_color=[((int(c[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4)]+[1]
 m.use_nodes=True
 m.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=m.diffuse_color
 mats[key]=m
def bl(pt): return Vector((pt[0],-pt[2],pt[1]))*.001
def xyz(pt): return [round(q*1000) for q in (pt.x,pt.z,-pt.y)]
rig={};payload=[]
def limb(name,parent,x,y,z):
 global verts,faces,tones,part
 part=(name,parent,Vector((x,y,z)))
 verts=[];faces=[];tones=[]
def finish():
 name,parent,piv=part
 mesh=bpy.data.meshes.new(name)
 mesh.from_pydata([bl(v-piv) for v in verts],[],faces)
 pal=list(dict.fromkeys(tones))
 for k in pal: mesh.materials.append(mats[k])
 for f,t in zip(mesh.polygons,tones): f.material_index=pal.index(t)
 mesh.validate();mesh.update()
 obj=bpy.data.objects.new(name,mesh);scene.collection.objects.link(obj)
 if parent: obj.parent=rig[parent][0]
 obj.location=bl(piv-(rig[parent][1] if parent else Vector()))
 rig[name]=(obj,piv)
 mesh.calc_loop_triangles()
 data=[name,parent,xyz(obj.location),[],[]]
 for v in mesh.vertices:data[3].extend(xyz(v.co+bl(piv)))
 for tri in mesh.loop_triangles:data[4].extend([*tri.vertices,list(colors).index(pal[tri.material_index])])
 payload.append(data)
def shell(c,rings):
 b=len(verts);n=len(rings[0])
 for r in rings:verts.extend(r)
 def add(face):
  faces.append(face);tones.append(c)
 add(tuple(range(b+n-1,b-1,-1)))
 for j in range(len(rings)-1):
  k=b+j*n
  for i in range(n):
   a=k+i;d=k+(i+1)%n
   add((a,d,d+n,a+n))
 e=b+(len(rings)-1)*n
 add(tuple(range(e,e+n)))
def loft(c,x,z,rows,n=10,p=.83):
 def w(t):return math.copysign(abs(t)**p,t)
 rings=[]
 for y,a,b,*o in rows:
  dx,dz=o if o else (0,0)
  rings.append([Vector((x+dx+a*w(cos(i*2*pi/n)),y,z+dz-b*w(sin(i*2*pi/n)))) for i in range(n)])
 shell(c,rings)
def line(c,A,B,r,s=None,n=6):
 a,b=Vector(A),Vector(B);axis=(b-a).normalized()
 u=axis.orthogonal().normalized();v=axis.cross(u)
 shell(c,[[p+(u*cos(i*2*pi/n)+v*sin(i*2*pi/n))*rad for i in range(n)] for p,rad in ((a,r),(b,s or r))])
def box(c,x,y,z,w,h,d):
 shell(c,[[Vector((x+i*w/2,sy,z+j*d/2)) for i,j in [(1,1),(1,-1),(-1,-1),(-1,1)]] for sy in (y-h/2,y+h/2)])
def band(c,x,y,z,a,b,h): loft(c,x,z,[(y-h/2,a,b),(y+h/2,a,b)])
limb('hip',None,0,956,0)
loft('pant',0,0,[(867,141,93),(906,180,128),(990,183,123),(1040,159,117)])
finish()
limb('torso','hip',0,997,0)
loft('sun',0,0,[(960,185,135),(1000,207,144),(1078,184,134),(1165,181,139),(1250,200,146),(1343,222,155),(1430,228,145),(1499,200,123),(1540,110,87)],12)
loft('fire',0,0,[(1398,230,156),(1450,231,148),(1508,196,129),(1549,112,95)],12)
loft('fire',0,-21,[(1470,170,145),(1545,172,161),(1590,138,141)])
band('ink',0,1581,0,110,108,63)
band('reflect',0,1338,0,227,159,43)
band('lime',0,1365,0,228,159,15)
band('web',0,1040,0,211,150,73)
band('ink',0,1040,0,216,153,34)
box('metal',0,1041,157,80,51,15)
box('ink',0,1041,167,52,31,9)
line('web',(0,1083,133),(0,1421,159),8)
line('web',(0,1421,159),(0,1540,141),8)
# Weatherproof rucksack with compression straps, cover and transverse bedroll
loft('blue',0,-201,[(1026,158,88),(1090,204,116),(1480,197,116),(1560,159,87)],10,.57)
loft('ocean',0,-229,[(1080,166,101),(1145,190,117),(1430,194,116),(1509,185,111),(1545,167,95)],10,.53)
loft('fire',0,-219,[(1430,208,149),(1513,216,150),(1566,177,117)],10,.55)
box('reflect',0,1477,-368,112,27,10)
line('amber',(-251,1600,-230),(251,1600,-230),74,n=10)
for s in [-1,1]:
 line('ink',(s*126,1600,-230),(s*154,1600,-230),78,n=10)
 line('fire',(s*251,1600,-230),(s*255,1600,-230),55)
 box('ink',s*114,1270,-340,29,330,15)
 box('reflect',s*114,1321,-350,29,73,8)
 box('web',s*191,1194,-220,77,186,149)
 box('metal',s*191,1294,-220,52,30,90)
 for a,b,r in [((145,1518,-179),(146,1523,71),34),((146,1523,71),(127,1410,144),32),((127,1410,144),(110,1220,132),29),((110,1220,132),(155,1054,108),20)]:
  line('web',(a[0]*s,*a[1:]),(b[0]*s,*b[1:]),r)
 box('metal',s*114,1251,161,48,41,12)
 box('ink',s*114,1251,168,33,17,8)
 line('fire',(s*70,1138,135),(s*143,1180,116),10)
box('ink',0,1312,164,249,22,14)
box('metal',0,1312,173,43,35,17)
box('ink',-132,1417,172,54,99,33)
box('ocean',-132,1437,191,41,22,6)
line('ink',(-147,1452,176),(-151,1550,149),6)
finish()
limb('head','torso',0,1580,0)
loft('skin',0,19,[(1595,52,61,0,22),(1624,77,84,0,11),(1675,98,100),(1738,100,99),(1782,89,84)],12)
loft('shade',0,26,[(1590,53,64,0,22),(1622,80,95,0,8),(1643,88,95)],12)
loft('skin',0,114,[(1655,19,20),(1666,21,28),(1704,12,9)],6)
band('ink',0,1710,13,106,111,49)
for s in [-1,1]:
 line('skin',(s*85,1685,5),(s*110,1685,5),27)
 line('ink',(s*103,1730,17),(s*70,1620,44),9)
 loft('lens',s*47,116,[(1685,30,19),(1704,47,24),(1731,43,26)],8)
 line('snow',(s*29,1721,142),(s*59,1723,140),4)
loft('fire',0,7,[(1733,119,126),(1762,125,138),(1815,116,122),(1851,86,95),(1869,46,61)],12)
band('ink',0,1770,7,127,140,25)
band('reflect',0,1798,7,123,132,15)
box('web',0,1772,147,94,53,32)
line('snow',(0,1772,161),(0,1772,172),21,n=8)
finish()
for s,suffix in [(-1,'L'),(1,'R')]:
 x=242*s
 limb('arm'+suffix,'torso',x,1430,0)
 loft('amber',x,0,[(1096,58,58,26*s,0),(1140,74,77,26*s,0),(1173,68,69,28*s,0),(1245,74,77,25*s,0),(1367,87,95,14*s,0),(1420,89,93),(1477,72,75),(1508,40,46,-10*s,0)])
 loft('fire',x,0,[(1344,93,97,14*s,0),(1421,95,97),(1480,75,79),(1508,47,48,-10*s,0)])
 band('reflect',x+18*s,1301,0,87,96,45)
 band('lime',x+18*s,1268,0,84,90,20)
 finish()
 x=268*s
 limb('forearm'+suffix,'arm'+suffix,x,1120,0)
 loft('sun',x,0,[(873,46,51,5*s,15),(889,62,64,5*s,15),(910,54,62,6*s,13),(978,65,70,4*s,8),(1031,75,79),(1089,69,73),(1135,66,66),(1170,44,43)])
 band('reflect',x+4*s,956,9,68,72,32)
 band('web',x+5*s,869,15,53,58,43)
 loft('ink',x+5*s,16,[(715,15,25,-11*s,8),(738,32,48,-8*s,3),(791,39,57),(824,42,55),(862,35,39)],8)
 line('web',(x,825,50),(x-20*s,767,92),23,16)
 line('fire',(x+34*s,825,-22),(x+34*s,825,56),8)
 finish()
 x=s*109
 limb('thigh'+suffix,'hip',x,956,0)
 loft('pant',x,0,[(484,64,66),(526,78,87),(570,77,82),(621,85,85),(715,87,105),(812,97,109),(917,103,117),(974,87,95)])
 band('web',x,817,0,104,114,62)
 band('fire',x,819,0,105,116,19)
 line('ink',(x+s*69,810,88),(x+s*35,977,102),19)
 box('knee',x+s*83,691,-3,43,130,133)
 box('ink',x+s*90,738,-3,42,49,144)
 box('amber',x+s*114,736,28,4,25,36)
 finish()
 limb('shin'+suffix,'thigh'+suffix,x,526,0)
 loft('pant',x,0,[(138,59,58),(205,64,65),(302,69,81,0,-6),(380,81,86,0,-9),(447,71,79),(485,83,88),(535,77,80),(566,58,65)])
 loft('knee',x,52,[(444,41,35),(478,72,54),(535,74,54),(578,56,44)],8)
 loft('web',x,0,[(119,76,88),(171,72,83),(236,74,81),(310,80,93,0,-7)],8)
 band('amber',x,294,-6,82,95,26)
 band('reflect',x,247,0,77,85,19)
 finish()
 limb('boot'+suffix,'shin'+suffix,x,110,0)
 loft('ink',x,56,[(0,78,143),(24,83,154),(44,81,151)],10,.54)
 loft('boot',x,55,[(42,78,147),(72,75,146),(97,72,128,0,-15),(133,68,96,0,-40),(182,64,78,0,-56)],10,.61)
 loft('web',x,139,[(39,78,71),(68,74,68),(83,60,58)],8,.56)
 for j in range(3):
  line('amber',(x-41,94+14*j,139-21*j),(x+41,94+14*j,139-21*j),6)
 finish()
limb('sling','hip',0,1040,0)
for s in [-1,1]:
 line('lime',(s*167,1040,99),(s*213,1450,138),17)
 line('lime',(s*213,1450,138),(0,2070,0),16)
 line('amber',(s*172,1040,-96),(s*203,1500,-115),15)
 line('amber',(s*203,1500,-115),(0,2070,0),14)
for j in range(8):
 a,b=j*pi/4,(j+1)*pi/4
 line('metal',(39*cos(a),2102+49*sin(a),0),(39*cos(b),2102+49*sin(b),0),12)
finish()
# Export validated triangulated Blender data and local bone offsets.
source=Path('player.mjs').read_text(encoding='utf-8-sig') if Path('player.mjs').is_file() else None
if source: Path('survivors.js').write_text(source.replace('/*BONES*/',json.dumps(payload,separators=(',',':'))).replace('/*COLORS*/',str([int(c,16) for c in colors.values()])),encoding='utf-8')
print('TRIANGLES',sum(len(p[4])//4 for p in payload))
def pose(n,x=0,y=0,z=0):
 o=rig[n][0]
 o.rotation_mode='XYZ'
 o.rotation_euler=(x,-z,y)
pose('armR',-.21,0,2.38)
pose('forearmR',-.39,0,.55)
pose('armL',-.13,0,-.2)
pose('forearmL',-.32,0,-.06)
pose('head',-.23,-.21)
rig['sling'][0].hide_render=True
rig['sling'][0].hide_set(True)
def link(name,data,pos):
 o=bpy.data.objects.new(name,data);scene.collection.objects.link(o);o.location=pos;return o
camdata=bpy.data.cameras.new('Portrait')
cam=link('Camera',camdata,(2.7,-6,2.6))
target=Vector((0,0,1.05))
cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
camdata.type='ORTHO';camdata.ortho_scale=2.53;scene.camera=cam
world=bpy.data.worlds.new('High clouds')
world.color=(.31,.41,.52);scene.world=world
for pt,power,size,c in [((-3,-4,5),475,4,(1,.9,.78)),((3,1,4),550,3,(.63,.84,1)),((2,-3,1.9),140,4,(.84,.94,1))]:
 l=bpy.data.lights.new('Softbox','AREA');l.energy=power;l.shape='DISK';l.size=size;l.color=c
 o=link('Lamp',l,pt);o.rotation_euler=(target-o.location).to_track_quat('-Z','Y').to_euler()
floor=bpy.data.meshes.new('Floor')
floor.from_pydata([(-50,-50,0),(50,-50,0),(50,50,0),(-50,50,0)],[],[(0,1,2,3)])
floor.materials.append(mats['knee']);link('Slate floor',floor,(0,0,-.001))
scene.render.engine='CYCLES';scene.cycles.samples=5;scene.cycles.use_denoising=True
scene.render.resolution_x=600;scene.render.resolution_y=800;scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
scene.view_settings.view_transform='AgX'
scene.render.filepath='//hiker.png'
for area in bpy.context.screen.areas:
 if area.type=='VIEW_3D':
  area.spaces.active.region_3d.view_perspective='CAMERA'
  area.spaces.active.shading.color_type='MATERIAL'
  area.spaces.active.overlay.show_overlays=False
bpy.ops.wm.save_as_mainfile(filepath=str(Path('hiker.blend').absolute()),compress=True)
bpy.ops.render.render(write_still=True)
cam.location=(-3,5.5,4.5)
cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
scene.render.filepath='//back.png'
bpy.ops.render.render(write_still=True)


