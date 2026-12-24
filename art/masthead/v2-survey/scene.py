# The survey: dark hills, charted on one side of a wandering frontier.
#   blender -b --factory-startup -P scene.py -- pass=shade|lines [key=value ...]
# "shade" is the hills under light. "lines" is a mask, no light at all: contour
# lines in red, how charted the ground is in green, the frontier in blue, so
# compose.py can colour both themes without another render.
import math, os, sys, time
import bpy, numpy as np
from mathutils import Vector

A = dict(a.split('=', 1) for a in sys.argv[sys.argv.index('--') + 1:])
G = lambda k, d: float(A.get(k, d))
PASS = A.get('pass', 'shade'); LINES = PASS == 'lines'
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; col = sc.collection


def waves(x, y, f, seed, n, gain):
    r = np.random.default_rng(seed); o = 0
    for i in range(n):
        for _ in range(3):
            a = r.uniform(0, 6.283); o = o + np.sin((x * math.cos(a) + y * math.sin(a)) * f * 1.9 ** i + r.uniform(0, 6.283)) * gain ** i / 3
    return o


def hills(x, y):
    hill = lambda h, cx, sx, cy, sy: h * np.exp(-((x - cx) / sx) ** 2 - ((y - cy) / sy) ** 2)
    return (1.7 * waves(x, y, .20, 4, 6, .44) * (.3 + .7 * np.clip((y + 2) / 12, 0, 1))
            + hill(G('peak', 4.5), 12, 6.5, 17, 5.5) + hill(2.6, 24, 6, 24, 7) + hill(1.9, -17, 9, 28, 6))


m = bpy.data.materials.new('land'); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; n.clear(); out = n.new('ShaderNodeOutputMaterial')


def put(sock, v):
    if hasattr(v, 'links'): l.new(v, sock)
    else: sock.default_value = v


def f(op, *v):
    q = n.new('ShaderNodeMath'); q.operation = op
    for k, x in enumerate(v): put(q.inputs[k], x)
    return q.outputs[0]


def ramp(x, a, b, lo=0., hi=1.):
    q = n.new('ShaderNodeMapRange'); q.interpolation_type = 'SMOOTHSTEP'
    for k, v in enumerate((x, a, b, lo, hi)): put(q.inputs[k], v)
    return q.outputs[0]


if LINES:
    geo = n.new('ShaderNodeNewGeometry'); P = n.new('ShaderNodeSeparateXYZ'); l.new(geo.outputs['Position'], P.inputs[0]); x, y, z = P.outputs
    S = n.new('ShaderNodeSeparateXYZ'); l.new(geo.outputs['Normal'], S.inputs[0])
    wander = n.new('ShaderNodeTexNoise'); l.new(geo.outputs['Position'], wander.inputs['Vector']); wander.inputs['Scale'].default_value = .16; wander.inputs['Detail'].default_value = 2
    edge = f('ADD', f('ADD', x, f('MULTIPLY', y, -.42)), f('MULTIPLY', f('SUBTRACT', wander.outputs[0], .5), 7.)); at = G('edge', .9)
    off = f('ABSOLUTE', f('SUBTRACT', f('FRACT', f('MULTIPLY', z, G('lines', 6.5))), .5))
    # a line is as wide on a slope as on the flat, so its width in height follows the slope
    wide = f('MULTIPLY', f('SQRT', f('SUBTRACT', 1.0001, f('MULTIPLY', S.outputs[2], S.outputs[2]))), G('thin', .10))
    line = f('MULTIPLY', ramp(off, f('ADD', wide, .012), f('MULTIPLY', wide, .35)), ramp(y, 46., 8., .12, 1.))
    front = f('MULTIPLY', ramp(f('ABSOLUTE', f('SUBTRACT', edge, at)), .05, .012), ramp(y, 46., 8., .12, 1.))
    rgb = n.new('ShaderNodeCombineColor'); put(rgb.inputs[0], line); put(rgb.inputs[1], ramp(edge, at, at + G('spread', 9.))); put(rgb.inputs[2], front)
    e = n.new('ShaderNodeEmission'); l.new(rgb.outputs[0], e.inputs[0]); l.new(e.outputs[0], out.inputs[0])
else:
    b = n.new('ShaderNodeBsdfPrincipled'); b.inputs['Base Color'].default_value = (.0103, .0091, .0296, 1); b.inputs['Roughness'].default_value = .42; l.new(b.outputs[0], out.inputs[0])

xs, ys = np.linspace(-42, 42, int(G('nx', 1500))), np.linspace(-1, 52, int(G('ny', 900))); X, Y = np.meshgrid(xs, ys, indexing='ij')
q = np.arange(X.size).reshape(X.shape); q = np.stack([q[:-1, :-1], q[1:, :-1], q[1:, 1:], q[:-1, 1:]], -1).reshape(-1, 4)
me = bpy.data.meshes.new('land'); me.from_pydata(np.stack([X, Y, hills(X, Y)], -1).reshape(-1, 3), [], q.tolist()); me.shade_smooth(); me.materials.append(m)
col.objects.link(bpy.data.objects.new('land', me))


def aim(o, loc, to):
    o.location = loc; o.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); col.objects.link(o); return o


if not LINES:
    for loc, to, size, power, c in (((24, 40, 16), (4, 14, 0), 14, 15000, (.62, .58, 1)), ((-30, 34, 12), (-8, 12, 0), 12, 5000, (.21, .19, .69))):
        L = bpy.data.lights.new('sky', 'AREA'); L.size = size; L.energy = power; L.color = c; aim(bpy.data.objects.new('sky', L), loc, to).visible_camera = False
c = bpy.data.cameras.new('c'); sc.camera = aim(bpy.data.objects.new('c', c), (0, -11, 6.4), (0, 14, .6)); c.sensor_width = 36; c.lens = 36 * 18 / G('span', 25)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0, 0, 0, 1)

sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.samples = int(G('spp', 32)); cy.use_denoising = not LINES; cy.max_bounces = 0 if LINES else 3
sc.render.threads_mode = 'FIXED'; sc.render.threads = int(G('thr', 6))
sc.view_settings.view_transform = 'Raw' if LINES else 'Standard'
sc.render.resolution_x = int(G('w', 3724)); sc.render.resolution_y = int(G('h', 876)); sc.render.filepath = os.path.join(os.getcwd(), A.get('out', f'{PASS}.png')); sc.render.image_settings.file_format = 'PNG'
t = time.time(); bpy.ops.render.render(write_still=True); print('RENDERED', PASS, round(time.time() - t, 1), 's')
