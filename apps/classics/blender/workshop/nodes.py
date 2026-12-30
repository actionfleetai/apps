"""Shader nodes written as sums: `g.noise(p * (40, 40, 2)) * .2 + .8`."""
import bpy


def linear(colour):
    """'#c8452f', or three numbers from 0 to 1 as on a screen, as the light it stands for."""
    if isinstance(colour, str):
        colour = [int(colour.lstrip('#')[n : n + 2], 16) / 255 for n in (0, 2, 4)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in colour[:3])


def shade(colour, by):
    """The same colour, lighter (by > 0) or darker (by < 0), from -1 to 1."""
    c = [int(colour.lstrip('#')[n : n + 2], 16) for n in (0, 2, 4)]
    c = [round(x + (255 - x) * by) if by > 0 else round(x * (1 + by)) for x in c]
    return '#%02x%02x%02x' % tuple(c)


def blend(a, b, t=0.5):
    """A colour between two."""
    c = [[int(x.lstrip('#')[n : n + 2], 16) for n in (0, 2, 4)] for x in (a, b)]
    return '#%02x%02x%02x' % tuple(round(x + (y - x) * t) for x, y in zip(*c))


class Value:
    """What comes out of a node."""

    def __init__(self, graph, socket):
        self.g, self.s = graph, socket
        self.many = socket.type in ('VECTOR', 'RGBA')

    def _do(self, how, other, swap=False):
        a, b = (other, self) if swap else (self, other)
        if self.many or isinstance(other, tuple) or getattr(other, 'many', False):
            both = [x if isinstance(x, (tuple, Value)) and not (isinstance(x, Value) and not x.many) else (x if isinstance(x, Value) else (x, x, x)) for x in (a, b)]
            return self.g.node('ShaderNodeVectorMath', {0: both[0], 1: both[1]}, operation=how)
        return self.g.node('ShaderNodeMath', {0: a, 1: b}, operation=how)

    def __add__(self, o): return self._do('ADD', o)
    def __radd__(self, o): return self._do('ADD', o)
    def __sub__(self, o): return self._do('SUBTRACT', o)
    def __rsub__(self, o): return self._do('SUBTRACT', o, True)
    def __mul__(self, o): return self._do('MULTIPLY', o)
    def __rmul__(self, o): return self._do('MULTIPLY', o)
    def __truediv__(self, o): return self._do('DIVIDE', o)
    def __pow__(self, o): return self._do('POWER', o)


class Graph:
    """One material, or one world, being wired."""

    def __init__(self, tree):
        self.tree = tree
        tree.nodes.clear()
        self.nodes = tree.nodes

    def node(self, kind, inputs=None, out=0, **props):
        node = self.nodes.new(kind)
        for name, value in props.items():
            setattr(node, name, value)
        for name, value in (inputs or {}).items():
            if value is None:
                continue
            socket = node.inputs[name]
            if isinstance(value, Value):
                self.tree.links.new(value.s, socket)
            elif socket.type == 'RGBA' and not isinstance(value, float):
                socket.default_value = (*(linear(value) if isinstance(value, str) else value[:3]), 1)
            else:
                socket.default_value = value
        return Value(self, node.outputs[out]) if len(node.outputs) else None

    def math(self, how, *args):
        return self.node('ShaderNodeMath', dict(enumerate(args)), operation=how)

    def attribute(self, name, of='GEOMETRY', out='Vector'):
        return self.node('ShaderNodeAttribute', out=out, attribute_name=name, attribute_type=of)

    def split(self, v):
        node = self.nodes.new('ShaderNodeSeparateXYZ')
        self.tree.links.new(v.s, node.inputs[0])
        return [Value(self, o) for o in node.outputs]

    def join(self, x, y, z):
        return self.node('ShaderNodeCombineXYZ', {0: x, 1: y, 2: z})

    def seen(self, v):
        """A way in the world, as in the picture: x to the right, y up."""
        return self.node('ShaderNodeVectorTransform', {0: v}, vector_type='NORMAL', convert_from='WORLD', convert_to='CAMERA')

    def ends(self):
        """How far a surface cuts across its grain: 0 along it, 1 where the wood ends."""
        across = self.node('ShaderNodeVectorMath', {0: self.attribute('grain'), 1: self.node('ShaderNodeTexCoord', out='Normal')}, out='Value', operation='DOT_PRODUCT')
        return self.math('ABSOLUTE', across)

    def length(self, v):
        return self.node('ShaderNodeVectorMath', {0: v}, out='Value', operation='LENGTH')

    def noise(self, p, scale=1.0, detail=2.0, rough=0.5, distort=0.0, colour=False):
        """Clouds, from 0 to 1 about 0.5."""
        return self.node('ShaderNodeTexNoise', {'Vector': p, 'Scale': scale, 'Detail': detail, 'Roughness': rough, 'Distortion': distort}, out='Color' if colour else 0)

    def cells(self, p, scale=1.0, feature='F1', out='Distance', random=1.0):
        inputs = {'Vector': p, 'Scale': scale, 'Randomness': random}
        return self.node('ShaderNodeTexVoronoi', inputs, out=out, feature=feature)

    def white(self, w):
        """A number of chance for each number."""
        return self.node('ShaderNodeTexWhiteNoise', {'W': w}, noise_dimensions='1D')

    def smooth(self, x, low, high, to_low=0.0, to_high=1.0):
        """From one level to another as x goes from low to high, without corners."""
        return self.node('ShaderNodeMapRange', {'Value': x, 'From Min': low, 'From Max': high, 'To Min': to_low, 'To Max': to_high}, interpolation_type='SMOOTHSTEP')

    def ridge(self, x):
        """1 where a noise passes its middle: for veins."""
        return 1 - self.math('ABSOLUTE', x * 2 - 1)

    def mix(self, a, b, t):
        node = self.nodes.new('ShaderNodeMix')
        node.data_type = 'RGBA'
        for socket, value in ((node.inputs[0], t), (node.inputs[6], a), (node.inputs[7], b)):
            if isinstance(value, Value):
                self.tree.links.new(value.s, socket)
            else:
                socket.default_value = (*linear(value), 1) if socket.type == 'RGBA' else value
        return Value(self, node.outputs[2])

    def ramp(self, t, stops):
        """Colours along a line: [(0, '#…'), (1, '#…')]."""
        value = self.node('ShaderNodeValToRGB', {0: t})
        band = value.s.node.color_ramp
        while len(band.elements) < len(stops):
            band.elements.new(1)
        for element, (at, colour) in zip(band.elements, stops):
            element.position = at
        for element, (at, colour) in zip(band.elements, stops):
            element.color = (*linear(colour), 1)
        return value

    def bump(self, height, depth, normal=None):
        """`depth` is how deep a height of 1 is, in cells."""
        return self.node('ShaderNodeBump', {'Height': height, 'Distance': depth, 'Strength': 1.0, 'Normal': normal})

    def surface(self, colour, rough=0.5, **more):
        names = {'coat': 'Coat Weight', 'coat_rough': 'Coat Roughness', 'coat_normal': 'Coat Normal', 'coat_tint': 'Coat Tint', 'metal': 'Metallic', 'normal': 'Normal', 'sheen': 'Sheen Weight', 'sheen_rough': 'Sheen Roughness', 'sheen_tint': 'Sheen Tint', 'inside': 'Subsurface Weight', 'inside_scale': 'Subsurface Scale', 'inside_radius': 'Subsurface Radius', 'clear': 'Transmission Weight', 'ior': 'IOR', 'shine': 'Specular IOR Level', 'shine_tint': 'Specular Tint', 'brushed': 'Anisotropic', 'brush_turn': 'Anisotropic Rotation'}
        return self.node('ShaderNodeBsdfPrincipled', {'Base Color': colour, 'Roughness': rough, **{names[k]: v for k, v in more.items()}}, out='BSDF')
