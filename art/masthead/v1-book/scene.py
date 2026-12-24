# blender -b --factory-startup -P scene.py -- key=value ...
import bpy, numpy as np, sys, math, time
from mathutils import Vector
A=dict(a.split('=',1) for a in sys.argv[sys.argv.index('--')+1:]) if '--' in sys.argv else {}
W=int(A.get('w',1500)); H=int(A.get('h',560)); SPP=int(A.get('spp',48)); OUT=A.get('out','test.png')
THEME=A.get('theme','dark'); DUST=int(A.get('dust',350000)); LEAVES=int(A.get('leaves',40)); DEV=A.get('dev','CPU')
G=lambda k,d: float(A.get(k,d)); rng=np.random.default_rng(7); CURL=G('curl',.9)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene; col=sc.collection
lin=lambda h:[(c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4) for c in (int(h[i:i+2],16)/255 for i in(1,3,5))]
dark=THEME=='dark'
BG=lin('#0d0c17' if dark else '#f2eee6'); INDIGO=lin('#6a60ff' if dark else '#2f2b9e')

# the form: leaves fanned round a vertical axis, each curling as it leaves the spine
C=np.array([0,0,1.66]); R=G('R',1.25); HH=G('hh',.92)
tx,ty=math.radians(G('tx',30)),math.radians(G('ty',-12))
T=np.array([[math.cos(ty),0,math.sin(ty)],[0,1,0],[-math.sin(ty),0,math.cos(ty)]])@np.array([[1,0,0],[0,math.cos(tx),-math.sin(tx)],[0,math.sin(tx),math.cos(tx)]])
_r=np.random.default_rng(11); JA=_r.normal(0,G('jit',.035),LEAVES+1); JC=_r.normal(0,.10,LEAVES+1); JW=_r.normal(0,.018,LEAVES+1)
def leaf(a,u,v):
    i=np.rint(np.asarray(a)/(2*np.pi/LEAVES)).astype(int)%LEAVES
    r=.035+u*(R*(1+JW[i])-.035)
    t=r/R; ang=a+JA[i]*t+(CURL+JC[i])*(t**2-.45*t)+.05*np.sin(1.7*v+a*3)*t**2
    return np.stack([r*np.cos(ang),r*np.sin(ang),v*HH*np.ones_like(r)],-1)@T.T+C
N=np.array([.80,-.34,.42]); N/=np.linalg.norm(N); D=-.06      # the bound: the plane the hoop lies in
g=lambda p:(p-C)@N-D
angs=np.linspace(0,2*np.pi,LEAVES,endpoint=False)
def leaves_mesh(name):
    nu,nv=46,90; U,V=np.meshgrid(np.linspace(0,1,nu),np.linspace(-.995,.995,nv),indexing='ij')
    P=np.concatenate([leaf(a,U,V).reshape(-1,3) for a in angs])
    q=np.arange(nu*nv).reshape(nu,nv); q=np.stack([q[:-1,:-1],q[1:,:-1],q[1:,1:],q[:-1,1:]],-1).reshape(-1,4)
    F=np.concatenate([q+i*nu*nv for i in range(LEAVES)])
    m=bpy.data.meshes.new(name); m.from_pydata(P,[],F.tolist()); m.shade_smooth()
    uv=m.uv_layers.new(name='page'); L=np.empty(len(m.loops),np.int32); m.loops.foreach_get('vertex_index',L)
    st=np.tile(np.stack([U,(V+1)/2],-1).reshape(-1,2),(LEAVES,1)); st[:,0]=st[:,0]*.999+np.repeat(np.arange(LEAVES),nu*nv)
    uv.data.foreach_set('uv',st[L].astype(np.float32).ravel())
    o=bpy.data.objects.new(name,m); col.objects.link(o); return o
def mat(name):
    m=bpy.data.materials.new(name); m.use_nodes=True; m.node_tree.nodes.clear(); return m,m.node_tree.nodes,m.node_tree.links
def leaf_mat(name,keep_inside):
    m,n,l=mat(name); out=n.new('ShaderNodeOutputMaterial'); mix=n.new('ShaderNodeMixShader'); tr=n.new('ShaderNodeBsdfTransparent')
    b=n.new('ShaderNodeBsdfPrincipled'); b.inputs['Base Color'].default_value=(*lin('#d9d4e6' if dark else '#d3cdec'),1)
    b.inputs['Roughness'].default_value=.5; b.inputs['Metallic'].default_value=0
    def M(op,x,y=0.,z=0.):
        q=n.new('ShaderNodeMath'); q.operation=op
        for k,vv in enumerate((x,y,z)):
            if isinstance(vv,(int,float)): q.inputs[k].default_value=vv
            else: l.new(vv,q.inputs[k])
        return q.outputs[0]
    uvn=n.new('ShaderNodeUVMap'); uvn.uv_map='page'; sp=n.new('ShaderNodeSeparateXYZ'); l.new(uvn.outputs[0],sp.inputs[0]); x,y=sp.outputs[0],sp.outputs[1]
    ROWS=G('rows',19); row=M('FLOOR',M('MULTIPLY',y,ROWS)); fy=M('FRACT',M('MULTIPLY',y,ROWS)); fx=M('FRACT',x); line=M('MULTIPLY',M('GREATER_THAN',fy,.36),M('LESS_THAN',fy,.62))
    cb=n.new('ShaderNodeCombineXYZ'); l.new(M('MULTIPLY',x,15.),cb.inputs[0]); l.new(M('MULTIPLY',row,7.3),cb.inputs[1]); wn=n.new('ShaderNodeTexNoise'); wn.inputs['Scale'].default_value=1; wn.inputs['Detail'].default_value=0; l.new(cb.outputs[0],wn.inputs['Vector'])
    ink=M('MULTIPLY',M('MULTIPLY',line,M('GREATER_THAN',wn.outputs[0],.40)),M('MULTIPLY',M('MULTIPLY',M('GREATER_THAN',fx,.16),M('LESS_THAN',fx,.90)),M('MULTIPLY',M('GREATER_THAN',y,.09),M('LESS_THAN',y,.92))))
    mc=n.new('ShaderNodeMix'); mc.data_type='RGBA'; l.new(M('MULTIPLY',ink,.8),mc.inputs[0]); mc.inputs[6].default_value=b.inputs['Base Color'].default_value; mc.inputs[7].default_value=(*lin('#241f55'),1); l.new(mc.outputs[2],b.inputs['Base Color'])
    if not keep_inside: b.inputs['Emission Color'].default_value=(*INDIGO,1); b.inputs['Emission Strength'].default_value=G('ghost',.05 if dark else 0)
    tl=n.new('ShaderNodeBsdfTranslucent'); tl.inputs['Color'].default_value=(*lin('#b9b2ff' if dark else '#e6e1ff'),1)
    mt=n.new('ShaderNodeMixShader'); mt.inputs[0].default_value=.28; l.new(b.outputs[0],mt.inputs[1]); l.new(tl.outputs[0],mt.inputs[2])
    geo=n.new('ShaderNodeNewGeometry'); dot=n.new('ShaderNodeVectorMath'); dot.operation='DOT_PRODUCT'; dot.inputs[1].default_value=N
    noi=n.new('ShaderNodeTexNoise'); noi.inputs['Scale'].default_value=26; noi.inputs['Detail'].default_value=6
    ma=n.new('ShaderNodeMath'); ma.operation='MULTIPLY_ADD'; ma.inputs[1].default_value=.16; ma.inputs[2].default_value=-.08 
    ad=n.new('ShaderNodeMath'); ad.operation='ADD'; gt=n.new('ShaderNodeMath'); gt.operation='GREATER_THAN' if keep_inside else 'LESS_THAN'; gt.inputs[1].default_value=float(C@N+D)
    l.new(geo.outputs['Position'],dot.inputs[0]); l.new(geo.outputs['Position'],noi.inputs['Vector']); l.new(noi.outputs[0],ma.inputs[0])
    l.new(dot.outputs['Value'],ad.inputs[0]); l.new(ma.outputs[0],ad.inputs[1]); l.new(ad.outputs[0],gt.inputs[0]); l.new(gt.outputs[0],mix.inputs[0])
    l.new(tr.outputs[0],mix.inputs[1]); l.new(mt.outputs[0],mix.inputs[2]); l.new(mix.outputs[0],out.inputs[0]); return m
solid=leaves_mesh('solid'); solid.data.materials.append(leaf_mat('leaf',True))
ghost=leaves_mesh('ghost'); ghost.data.materials.append(leaf_mat('ghost',False))
ghost.visible_camera=ghost.visible_diffuse=ghost.visible_shadow=ghost.visible_transmission=False   # it exists only in the reflection

# the undefined half, as dust that loosens with its distance from the bound
k=DUST*3; a=rng.choice(angs,k); u=rng.random(k)**.75; v=rng.uniform(-1,1,k); p=leaf(a,u,v); p=p[g(p)<.03]; s=np.clip(-g(p),0,None)
def field(q,f,seed):
    r=np.random.default_rng(seed); o=np.zeros_like(q)
    for i in range(5):
        K=r.normal(size=(3,3))*f*1.55**i; o+=np.sin(q@K.T+r.uniform(0,6.28,3))/1.5**i
    return o
keep=rng.random(len(p))<np.exp(-s*.55); p,s=p[keep],s[keep]
p=p+(field(p,1.1,3)*.17+field(p,3.4,5)*.045)*(s**1.5)[:,None]-N*(s**2.1*.55)[:,None]*rng.gamma(1.6,.6,len(p))[:,None]+rng.normal(size=p.shape)*(.004+.035*s**2)[:,None]
p=p[p[:,2]>.02][:DUST]
rad=rng.lognormal(math.log(.0021),.42,len(p)).clip(.0009,.008)
pc=bpy.data.pointclouds.new('dust'); pc.resize(len(p)) if hasattr(pc,'resize') else None
pc.attributes['position'].data.foreach_set('vector',p.astype(np.float32).ravel())
(pc.attributes.get('radius') or pc.attributes.new('radius','FLOAT','POINT')).data.foreach_set('value',rad.astype(np.float32))
d=bpy.data.objects.new('dust',pc); col.objects.link(d); d.visible_glossy=False; d.visible_shadow=False
m,n,l=mat('dust'); o=n.new('ShaderNodeOutputMaterial'); b=n.new('ShaderNodeBsdfPrincipled'); b.inputs['Base Color'].default_value=(*lin('#cfc9ea' if dark else '#3a3658'),1); b.inputs['Roughness'].default_value=.6; b.inputs['Emission Color'].default_value=(*lin('#b6b0ff'),1)
pi=n.new('ShaderNodeObjectInfo'); gi=n.new('ShaderNodeNewGeometry'); mr=n.new('ShaderNodeMapRange'); mr.inputs[1].default_value=.93; mr.inputs[2].default_value=1; mr.inputs[3].default_value=.02; mr.inputs[4].default_value=G('spark',1.6)
l.new(gi.outputs['Random Per Island'],mr.inputs[0]); 
if dark: l.new(mr.outputs[0],b.inputs['Emission Strength'])
l.new(b.outputs[0],o.inputs[0]); pc.materials.append(m)

# the hoop
def emit(name,c,s):
    m,n,l=mat(name); o=n.new('ShaderNodeOutputMaterial'); e=n.new('ShaderNodeEmission'); e.inputs[0].default_value=(*c,1); e.inputs[1].default_value=s; l.new(e.outputs[0],o.inputs[0]); return m
bpy.ops.mesh.primitive_torus_add(major_radius=G('hoop',1.55),minor_radius=G('wire',.0075),major_segments=512,minor_segments=12,location=C+N*D); hoop=bpy.context.object
hoop.rotation_mode='QUATERNION'; hoop.rotation_quaternion=Vector(N).to_track_quat('Z','Y'); hm=emit('hoop',INDIGO,1); hoop.data.materials.append(hm)
hn,hl=hm.node_tree.nodes,hm.node_tree.links; lp=hn.new('ShaderNodeLightPath'); e2=hn.new('ShaderNodeEmission'); e2.inputs[0].default_value=(*lin('#c3bdff' if dark else '#2f2b9e'),1); e2.inputs[1].default_value=1
e1=next(x for x in hn if x.type=='EMISSION' and x!=e2); e1.inputs[1].default_value=G('glow',5 if dark else 1); mx=hn.new('ShaderNodeMixShader'); hl.new(lp.outputs['Is Camera Ray'],mx.inputs[0]); hl.new(e1.outputs[0],mx.inputs[1]); hl.new(e2.outputs[0],mx.inputs[2]); hl.new(mx.outputs[0],next(x for x in hn if x.type=='OUTPUT_MATERIAL').inputs[0])

# the ink
bpy.ops.mesh.primitive_plane_add(size=400); fl=bpy.context.object; m,n,l=mat('ink'); o=n.new('ShaderNodeOutputMaterial'); b=n.new('ShaderNodeBsdfPrincipled')
b.inputs['Base Color'].default_value=(*([0,0,0] if dark else BG),1); b.inputs['Roughness'].default_value=.045; b.inputs['IOR'].default_value=G('ior',2.8)
no=n.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value=1.1; no.inputs['Detail'].default_value=2; bu=n.new('ShaderNodeBump'); bu.inputs['Strength'].default_value=G('bump',.012); bu.inputs['Distance'].default_value=.08
tc=n.new('ShaderNodeTexCoord'); l.new(tc.outputs['Object'],no.inputs['Vector']); l.new(no.outputs[0],bu.inputs['Height']); l.new(bu.outputs[0],b.inputs['Normal']); l.new(b.outputs[0],o.inputs[0]); fl.data.materials.append(m)
if not dark:   # paper: a faint mirror over a ground that is the page's own colour, so the backdrop is flat
    e=n.new('ShaderNodeEmission'); e.inputs[0].default_value=(*BG,1); gl=n.new('ShaderNodeBsdfGlossy'); gl.inputs['Roughness'].default_value=.03; gl.inputs['Color'].default_value=(1,1,1,1); mx=n.new('ShaderNodeMixShader'); mx.inputs[0].default_value=G('mirror',.34)
    l.new(bu.outputs[0],gl.inputs['Normal']); l.new(e.outputs[0],mx.inputs[1]); l.new(gl.outputs[0],mx.inputs[2]); l.new(mx.outputs[0],o.inputs[0]); fl.visible_diffuse=False

def area(name,loc,to,size,power,c):
    L=bpy.data.lights.new(name,'AREA'); L.size=size; L.energy=power; L.color=c; o=bpy.data.objects.new(name,L); o.location=loc
    o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); col.objects.link(o); o.visible_camera=False; o.visible_glossy=False; return o
f=1 if dark else G('lf',.9)
area('key',(4.2,1.2,5.2),C,1.3,G('key',620)*f,(1,.95,.88)); g_=area('ghostlight',(-3.5,-4.5,5),C,2,G('gl',420) if dark else 0,(.86,.84,1)); area('fill',(-5,-3,3),C,4,38*f,(.62,.60,1))
WB=[0,0,0] if dark else BG; gc=bpy.data.collections.new('gl'); gc.objects.link(ghost); g_.light_linking.receiver_collection=gc; w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(*WB,1); w.node_tree.nodes['Background'].inputs[1].default_value=1

if not dark:
    wn,wl=w.node_tree.nodes,w.node_tree.links; lp=wn.new('ShaderNodeLightPath'); mr=wn.new('ShaderNodeMapRange'); mr.inputs[3].default_value=1; mr.inputs[4].default_value=G('amb',.25); wl.new(lp.outputs['Is Diffuse Ray'],mr.inputs[0]); wl.new(mr.outputs[0],wn['Background'].inputs[1])
cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); col.objects.link(co); sc.camera=co
dist=16; co.location=(0,-dist,G('cz',3.6)); co.rotation_euler=(math.pi/2,0,0)
cam.sensor_width=36; cam.lens=36*dist/G('span',21); cam.shift_x=G('sx',-.236); cam.shift_y=(G('mid',1.42)-G('cz',3.6))/G('span',21)
cam.dof.use_dof=True; cam.dof.focus_distance=dist-.7; cam.dof.aperture_fstop=G('f',.35)
sc.render.engine='CYCLES'; cy=sc.cycles
if DEV!='CPU':
    pr=bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type=DEV; pr.get_devices()
    for x in pr.devices: x.use=x.type==DEV; print('DEVICE',x.name,x.type,x.use)
    cy.device='GPU'
cy.samples=SPP; cy.use_denoising=True; cy.denoiser='OPENIMAGEDENOISE'; cy.transparent_max_bounces=24; cy.max_bounces=6; cy.sample_clamp_indirect=6
sc.render.threads_mode='FIXED'; sc.render.threads=int(A.get('thr',7))
sc.view_settings.view_transform='Standard'; sc.render.resolution_x=W; sc.render.resolution_y=H; sc.render.filepath=bpy.path.abspath(OUT) if OUT.startswith('/') else __import__('os').path.join(__import__('os').getcwd(),OUT)
sc.render.image_settings.file_format='PNG'; sc.render.image_settings.color_depth='16'
if 'crop' in A:
    q=[float(c) for c in A['crop'].split(',')]; sc.render.use_border=sc.render.use_crop_to_border=True; sc.render.border_min_x,sc.render.border_max_x=q; sc.render.border_min_y,sc.render.border_max_y=0,1
t=time.time(); bpy.ops.render.render(write_still=True); print('RENDERED',OUT,round(time.time()-t,1),'s dust',len(p))
