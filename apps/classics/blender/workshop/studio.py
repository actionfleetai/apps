"""The studio: the light, the cameras, and how a picture gets to a file.

The light is one picture of a room, far away on all sides, so every thing at
every place is lit alike and parts of one game fit together to the pixel."""
import math
import os
import tempfile

import bpy
import numpy as np
from mathutils import Matrix, Vector

from .nodes import Graph
from .scene import quiet, scene, stage

# How far the standing camera looks down, in degrees.
STAND = 34.0
DRAFT = False
_ready = {}


def _box(d, middle, width, height, soft):
    """A soft window in the room: 1 inside it, seen from the table, sizes in degrees."""
    middle = np.array(middle, float) / np.linalg.norm(middle)
    right = np.cross((0, 0, 1.0), middle)
    right /= np.linalg.norm(right)
    up = np.cross(middle, right)
    ahead = d @ middle
    x, y = np.degrees(np.arctan2(d @ right, ahead)), np.degrees(np.arctan2(d @ up, ahead))
    side = lambda v, half: np.clip((half + soft / 2 - np.abs(v)) / soft, 0, 1)
    k = side(x, width / 2) * side(y, height / 2) * (ahead > 0)
    return k * k * (3 - 2 * k)


def _room(across):
    """The light from every side, as a picture 512 × 256. `across` is the room of the
    standing camera, which also sees the fronts of things."""
    h, w = 256, 512
    v, u = np.meshgrid((np.arange(h) + 0.5) / h, (np.arange(w) + 0.5) / w, indexing='ij')
    a, e = -(u - 0.5) * 2 * math.pi, (v - 0.5) * math.pi
    d = np.stack([np.cos(e) * np.cos(a), np.cos(e) * np.sin(a), np.sin(e)], -1)
    grey = lambda k, colour=(1, 1, 1): k[..., None] * np.array(colour, float)
    z = d[..., 2]
    towards = d @ (np.array((-1, 1, 1.2)) / 1.86)
    # Walls: brighter overhead and on the side of the window.
    room = grey(0.13 + 0.18 * np.clip(z, 0, 1) + 0.2 * np.clip(towards, 0, 1) ** 2, (0.97, 0.99, 1.03))
    room = np.where(z[..., None] < 0, grey(0.1 + 0 * z, (1.03, 1.0, 0.95)), room)
    # Its edges are soft: a straight cone shows them all the way down, and would look cut with a knife.
    key = _box(d, (-1, 1, 1.75), 46, 40, 30)
    fill = _box(d, (1.0, -0.6, 1.1), 60, 34, 24)
    rim = _box(d, (0.62, -1, 0.42), 14, 54, 8)
    side = _box(d, (-0.9, -0.75, 0.35), 16, 60, 10)
    if across:
        # A pale wall in front, for the faces towards the camera.
        room = room + grey(_box(d, (-0.95, -0.32, 0.45), 80, 46, 44) * 1.9, (1.0, 0.99, 0.96))
    return room + grey(key * 12.0, (1.0, 0.975, 0.93)) + grey(fill * 0.42, (0.94, 0.98, 1.06)) + grey(rim * 1.6, (1, 1, 1)) + grey(side * 0.9)


def _light(turn=0.0, power=1.0, across=False, card=1.0):
    """Hangs the room about the table. `turn` moves the window round it. `card` is how
    much of what is seen through glass is a plain bright card."""
    if 'room' not in _ready:
        world = bpy.data.worlds.new('room')
        world.use_nodes = True
        scene.world = world
        g = Graph(world.node_tree)
        rooms = []
        for one in (False, True):
            image = bpy.data.images.new('room', 512, 256, float_buffer=True, is_data=True)
            room = _room(one)
            # So bright that white paper on the table is white.
            v = (np.arange(256) + 0.5) / 256
            e = (v - 0.5) * math.pi
            flat = (room.mean(2) * (np.clip(np.sin(e), 0, 1) * np.cos(e))[:, None]).sum() * (math.pi / 256) * (2 * math.pi / 512)
            image.pixels.foreach_set(np.concatenate([room * math.pi / flat, np.ones((256, 512, 1))], 2).astype('f').ravel())
            rooms.append(image)
        way = g.node('ShaderNodeMapping', {'Vector': g.node('ShaderNodeTexCoord', out='Generated')}, vector_type='POINT')
        walls = g.node('ShaderNodeTexEnvironment', {'Vector': way}, image=rooms[0])
        light = g.node('ShaderNodeBackground', {'Color': walls, 'Strength': 1.0})
        # Through glass the window is a storm of bright points, and the dark half of the room only dark.
        high = g.split(g.node('ShaderNodeTexCoord', out='Generated'))[2]
        plain = g.node('ShaderNodeBackground', {'Color': (1.0, 1.0, 1.0), 'Strength': g.smooth(high, -0.6, 0.9, 0.5, 1.0)})
        much = g.math('MULTIPLY', g.node('ShaderNodeLightPath', out='Is Transmission Ray'), 1.0)
        g.node('ShaderNodeOutputWorld', {'Surface': g.node('ShaderNodeMixShader', {0: much, 1: light, 2: plain})})
        world.cycles.sampling_method, world.cycles.sample_map_resolution = 'MANUAL', 512
        _ready['room'] = (way.s.node, light.s.node, walls.s.node, much.s.node, rooms)
    way, light, walls, much, rooms = _ready['room']
    walls.image = rooms[across]
    much.inputs[1].default_value = card
    # For the materials: whether this is a part of a skin, or a photograph.
    scene['sprite'] = card
    way.inputs['Rotation'].default_value = (0, 0, math.radians(-turn))
    light.inputs['Strength'].default_value = power


def _set_up():
    if 'camera' in _ready:
        return
    r, c = scene.render, scene.cycles
    r.engine, c.device = 'CYCLES', 'CPU'
    r.use_persistent_data, r.film_transparent = True, True
    r.resolution_percentage = 100
    r.image_settings.file_format, r.image_settings.color_mode = 'OPEN_EXR', 'RGBA'
    r.image_settings.color_depth, r.image_settings.exr_codec = '32', 'NONE'
    c.use_adaptive_sampling, c.adaptive_threshold, c.adaptive_min_samples = True, 0.05, 12
    c.use_denoising, c.denoiser, c.denoising_input_passes, c.denoising_prefilter = True, 'OPENIMAGEDENOISE', 'RGB_ALBEDO_NORMAL', 'FAST'
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transmission_bounces, c.transparent_max_bounces = 7, 2, 3, 7, 8
    c.caustics_reflective = c.caustics_refractive = False
    c.sample_clamp_indirect, c.blur_glossy, c.filter_width = 4.0, 0.6, 1.2
    c.film_transparent_glass = False
    # Two lights at most: a tree of them costs more than it saves.
    c.use_light_tree = False
    camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
    scene.collection.objects.link(camera)
    scene.camera = _ready['camera'] = camera


def _shoot(px, samples):
    """What the camera sees, as light: rows from the top, colours times alpha."""
    want = px
    if DRAFT:
        px, samples = (max(8, px[0] // 2), max(8, px[1] // 2)), max(8, samples // 4)
    scene.render.resolution_x, scene.render.resolution_y = px
    scene.cycles.samples = samples
    path = os.path.join(tempfile.gettempdir(), f'shot-{os.getpid()}.exr')
    scene.render.filepath = path
    with quiet():
        bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(path, check_existing=False)
    out = np.empty(px[0] * px[1] * 4, 'f')
    image.pixels.foreach_get(out)
    bpy.data.images.remove(image)
    os.remove(path)
    out = out.reshape(px[1], px[0], 4)[::-1]
    return out if px == want else _larger(out, want)


# ---------- from light to a screen ----------


def tone(light):
    """Colours as they are up to white, and highlights that fade into it softly
    (the neutral curve of the Khronos group)."""
    light = np.maximum(light, 0)
    low = light.min(-1, keepdims=True)
    light = light - np.where(low < 0.036, low - 13.9 * low * low, 0.018)
    peak = np.maximum(light.max(-1, keepdims=True), 1e-9)
    start = 0.76
    d = 1 - start
    new = 1 - d * d / (np.maximum(peak, start) + d - start)
    g = 1 - 1 / (0.15 * (peak - new) + 1)
    bright = light * (new / peak) * (1 - g) + new * g
    light = np.where(peak < start, light, bright)
    return np.where(light <= 0.0031308, light * 12.92, 1.055 * np.maximum(light, 1e-9) ** (1 / 2.4) - 0.055)


def deeper(colour, much=0.06):
    """Darker darks and lighter lights, about a middle that stays."""
    return np.clip(colour - much * np.sin(np.clip(colour, 0, 1) * 2 * math.pi) * 0.5, 0, 1)


def look_down(size, middle=(0, 0)):
    """The camera "top": straight down, `size` cells across and high."""
    camera = _camera(size)
    camera.location = (*middle, 20)
    camera.rotation_euler = (0, 0, 0)
    _light(0)


def look_across(size, foot=0.33, tilt=STAND):
    """The camera "stand": the middle of the foot is `foot` cells above the lower edge."""
    camera = _camera(size)
    a = math.radians(90 - tilt)
    camera.rotation_euler = (a, 0, 0)
    up, back = Vector((0, math.cos(a), math.sin(a))), Vector((0, -math.sin(a), math.cos(a)))
    camera.location = back * 20 + up * (size[1] / 2 - foot)
    # The window is to the left here too, and a little in front, to light the face of a thing.
    _light(62, across=True)


def _camera(size):
    _set_up()
    camera = _ready['camera']
    data = camera.data
    data.type, data.clip_end, data.sensor_fit = 'ORTHO', 100, 'HORIZONTAL'
    data.ortho_scale = size[0]
    data.dof.use_dof = False
    camera.rotation_mode = 'XYZ'
    return camera


def _floor():
    if 'floor' not in _ready:
        mesh = bpy.data.meshes.new('floor')
        mesh.from_pydata([(-60, -60, 0), (60, -60, 0), (60, 60, 0), (-60, 60, 0)], [], [(0, 1, 2, 3)])
        mat = bpy.data.materials.new('floor')
        mat.use_nodes = True
        g = Graph(mat.node_tree)
        plain = g.node('ShaderNodeBsdfDiffuse', {'Color': (0.3, 0.3, 0.3)}, out='BSDF')
        # Glass is photographed on a bright card, or it is only dark.
        steep = g.split(g.node('ShaderNodeNewGeometry', out='Incoming'))[2]
        card = g.node('ShaderNodeEmission', {'Color': (1.0, 1.0, 1.0), 'Strength': g.smooth(steep, 0.1, 0.97, 0.4, 1.05)}, out='Emission')
        through = g.node('ShaderNodeLightPath', out='Is Transmission Ray')
        g.node('ShaderNodeOutputMaterial', {'Surface': g.node('ShaderNodeMixShader', {0: through, 1: plain, 2: card})})
        mesh.materials.append(mat)
        _ready['floor'] = bpy.data.objects.new('floor', mesh)
    return _ready['floor']


def _flat(things):
    out = []
    for thing in things if isinstance(things, (list, tuple)) else [things]:
        out += _flat(thing) if isinstance(thing, (list, tuple)) else [thing]
    return out


def _lowest(things):
    return min((thing.matrix_world @ Vector(corner)).z for thing in things for corner in thing.bound_box)


def _larger(a, px):
    """The same picture with other numbers of points, by straight lines between them."""
    for axis, n in ((0, px[1]), (1, px[0])):
        m = a.shape[axis]
        x = np.clip((np.arange(n) + 0.5) * m / n - 0.5, 0, m - 1)
        k = np.minimum(x.astype(int), m - 2)
        t = (x - k).reshape((-1, 1, 1) if axis == 0 else (1, -1, 1))
        a = a.take(k, axis) * (1 - t) + a.take(k + 1, axis) * t
    return a


def _empty_floor(key):
    """The light on the bare table: what a shadow is measured against."""
    if key not in _ready:
        with stage(_floor()):
            _floor().visible_camera = True
            _ready[key] = _shoot((16, 16), 512)[..., :3].mean((0, 1))
    return _ready[key]


def shoot(things, size=(1, 1), px=(256, 256), camera='top', shadow=1.0, samples=64, foot=0.33, tilt=STAND, middle=(0, 0), vary=None):
    """The picture as numbers from 0 to 1, with alpha. The heart of `sprite`."""
    from .shapes import chance

    things = _flat(things)
    if vary is not None:
        # Two parts of a skin are never from the same piece of wood.
        for thing in things:
            if 'vary' not in thing:
                thing['vary'] = float(chance(vary).uniform(-1, 1))
    look_down(size, middle) if camera == 'top' else look_across(size, foot, tilt)
    floor = _floor()
    with stage(*things, floor):
        # A hair lower: what lies in one plane with it shows through glass as a web.
        floor.location.z = _lowest(things) - 0.0005
        floor.visible_camera = False
        light = _shoot(px, samples)
        alpha = np.clip(light[..., 3:], 0, 1)
        colour = deeper(tone(light[..., :3] / np.maximum(alpha, 1e-4))) * (alpha > 1e-4)
        if not shadow:
            # What fills the picture fills it to the last point.
            return np.concatenate([colour, np.ones_like(alpha) if alpha.min() > 0.4 else alpha], 2)
        floor.visible_camera = True
        stood = [thing.matrix_world.copy() for thing in things]
        # What throws it is pressed flat to half its height, so that it stays in its own cell.
        ground = Matrix.Translation((0, 0, floor.location.z))
        low_ = ground @ Matrix.Diagonal((1, 1, 0.55, 1)) @ ground.inverted()
        for thing in things:
            thing.visible_camera = False
            thing.matrix_world = low_ @ thing.matrix_world
        try:
            # A shadow is soft: half the size does.
            dark = _larger(_shoot(((px[0] + 1) // 2, (px[1] + 1) // 2), max(24, samples * 2 // 3))[..., :3], px)
        finally:
            for thing, was in zip(things, stood):
                thing.visible_camera, thing.matrix_world = True, was
    share = np.clip(dark / _empty_floor((camera, tilt if camera != 'top' else 0)), 0, 1) ** (1 / 2.2)
    # As black with alpha, and what colour is left in the shadow as light on it.
    low = share.min(2, keepdims=True)
    depth = 1 - low
    # The faint far end of a shadow is cut off, and nothing reaches the edge.
    depth = np.clip((depth - 0.025) / 0.975, 0, 1) * shadow
    h, w = depth.shape[:2]
    def near(n):
        k = np.clip(np.minimum(np.arange(n) + 0.5, n - np.arange(n) - 0.5) / (0.17 * min(w, h)), 0, 1)
        return k * k * (3 - 2 * k)

    depth = depth * np.outer(near(h), near(w))[..., None]
    tint = np.clip((share - low) * 0.55 / np.maximum(1 - low, 1e-3), 0, 0.5)
    whole = alpha + depth * (1 - alpha)
    colour = (colour * alpha + tint * depth * (1 - alpha)) / np.maximum(whole, 1e-6)
    return np.concatenate([colour, whole], 2)


# ---------- the photograph ----------


def photograph(things, table=None, look=(0, 0, 0.4), distance=13.0, height=30.0, turn=0.0, lens=80.0, fstop=8.0, focus=None, light=10.0, power=1.0, key=0.75, dark=0.35, px=(1200, 900), samples=48, shift=(0, 0)):
    """The things on a table, through a lens. A cell is taken to be 5 cm.

    `look` is the point in the middle of the picture; the camera is `distance` cells
    from it, `height` degrees up and `turn` degrees round to the right. `lens` is in mm
    on full frame: longer is calmer. `fstop` is how deep it is sharp: 4 melts all but
    one piece, 16 keeps a board sharp. `focus` is the point that is sharp, `look` if
    left out. `light` turns the window, in degrees: 0 is from the left and behind,
    60 from the left and in front. `power` is how light the picture is, `key` how much
    of that comes from the window and not from all round. `dark` is how far the corners
    fall off. `table` is a material, which lies under whatever is lowest, or things of
    your own."""
    things = _flat(things)
    camera = _camera((1, 1))
    data = camera.data
    data.type, data.lens, data.sensor_width = 'PERSP', lens, 36
    data.shift_x, data.shift_y = shift
    a, b = math.radians(height), math.radians(turn)
    back = Vector((math.sin(b) * math.cos(a), -math.cos(b) * math.cos(a), math.sin(a)))
    camera.location = Vector(look) + back * distance
    camera.rotation_mode = 'QUATERNION'
    camera.rotation_quaternion = back.to_track_quat('Z', 'Y')
    data.dof.use_dof = True
    data.dof.focus_distance = max(0.1, (camera.location - Vector(focus or look)) @ back)
    data.dof.aperture_fstop, data.dof.aperture_blades = fstop * 0.05, 0
    _light(turn + light - 10, power=power * 0.45, card=0.0)
    more = []
    with stage(*things):
        low = _lowest(things)
    if table is None or isinstance(table, bpy.types.Material):
        from .boards import plank
        from .materials import WOODS, walnut

        table = table or walnut(0.15)
        # A wooden table is of planks; cloth and stone are of one piece.
        top = plank(96, 96, table, 1, edge=0, corner=0, strips=24 if table.name.split('.')[0] in WOODS else 1, seed=5)
        top.location = (0, 0, low - 0.0005)
        more.append(top)
    else:
        more += _flat(table)
    # A window near by, so that the light falls off across the table as in a room.
    if 'window' not in _ready:
        _ready['window'] = bpy.data.objects.new('window', bpy.data.lights.new('window', 'AREA'))
    window = _ready['window']
    a, b = math.radians(turn + light + 125), math.radians(38)
    way = Vector((math.cos(a) * math.cos(b), math.sin(a) * math.cos(b), math.sin(b)))
    window.data.shape, window.data.size, window.data.size_y = 'RECTANGLE', 9, 7
    window.data.color = (1.0, 0.965, 0.91)
    # As much light at the middle of the picture as the room gives, times `key`.
    window.data.energy = power * key * math.pi**2 * 18**2 / way.z
    window.location = Vector(look) + way * 18
    window.rotation_mode = 'QUATERNION'
    window.rotation_quaternion = way.to_track_quat('Z', 'Y')
    more.append(window)
    c = scene.cycles
    c.denoising_prefilter, c.adaptive_threshold = 'ACCURATE', 0.07
    with stage(*things, *more):
        light_ = _shoot(px, samples)[..., :3]
    c.denoising_prefilter, c.adaptive_threshold = 'FAST', 0.05
    data.shift_x = data.shift_y = 0
    # The corners of a lens are darker, and lead the eye in.
    h, w = light_.shape[:2]
    y, x = np.meshgrid(np.linspace(-1, 1, h), np.linspace(-1, 1, w), indexing='ij')
    light_ = light_ * (1 - dark * np.clip((x * x + y * y) / 2, 0, 1) ** 1.2)[..., None]
    return deeper(tone(light_), 0.1)
