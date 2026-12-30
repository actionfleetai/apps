"""Animals cut from coloured paper, in layers. They are drawn on a sheet of
100 × 100 with y down, as in an SVG. art.py lays the layers on each other with
a little air between, so that each throws its shadow on the one below."""
from cupboard import *

INK, WHITE, CREAM = '#2b2a33', '#fffaf0', '#f8e6c4'


def egg(x, y, wide, high=None, turn=0):
    """An ellipse with its middle at x, y."""
    return circle(1, 60).scale(wide, high or wide).turn(-turn).move(x, -y)


def cut_out(path):
    """What an SVG path goes round."""
    return Symbol([loop * (1, -1) for loop in trace(path)])


def other(symbol):
    """The same on the right half of the sheet as on the left."""
    return symbol.flip().move(100)


def pair(colour, *symbols):
    return [(colour, each) for symbol in symbols for each in (symbol, other(symbol))]


def eyes(x, y, size=3.4, colour=INK):
    """Both eyes, each with a glint."""
    return [*pair(colour, egg(x, y, size)), (WHITE, egg(x - size * 0.3, y - size * 0.35, size * 0.32)), (WHITE, egg(100 - x - size * 0.3, y - size * 0.35, size * 0.32))]


def eye(x, y, size=3.4):
    return [(INK, egg(x, y, size)), (WHITE, egg(x - size * 0.3, y - size * 0.35, size * 0.32))]


def stroke(points, width):
    return line([(x, -y) for x, y in points], width)


def curl(x, y, r, turns, width, start=0.0):
    """A spiral from the outside in."""
    t = np.linspace(0, 1, 70)
    a = math.radians(start) + t * turns * 2 * math.pi
    return stroke([(x + r * (1 - k * 0.88) * math.cos(b), y + r * (1 - k * 0.88) * math.sin(b)) for k, b in zip(t, a)], width)


def burst(x, y, r, points, inner=0.84):
    return star(points, r, inner).move(x, -y)


def fox():
    red = '#e8672c'
    return [
        *pair('#a63f1c', cut_out('M20 14 C17 32 20 44 28 54 L48 34 C40 24 30 17 20 14Z')), *pair('#f9d2b0', cut_out('M25 24 C24 34 26 42 30 47 L41 35 C36 30 31 26 25 24Z')),
        (red, cut_out('M50 28 C70 28 82 42 84 60 C74 74 60 86 50 88 C40 86 26 74 16 60 C18 42 30 28 50 28Z')),
        *pair(WHITE, cut_out('M16 60 C28 54 42 60 50 87 C40 86 26 74 16 60Z')), *eyes(35, 53), (INK, egg(50, 84, 6, 4.6)),
    ]


def owl():
    dark, light = '#6d4a86', '#a582bd'
    return [
        *pair('#e79a2b', egg(41, 91, 7, 4)), (dark, cut_out('M24 12 C32 20 40 22 50 22 C60 22 68 20 76 12 C82 30 84 50 80 66 C76 84 64 91 50 91 C36 91 24 84 20 66 C16 50 18 30 24 12Z')),
        ('#efe0f2', egg(50, 69, 20, 21)), *[(light, stroke([(x - 4, y), (x, y + 4), (x + 4, y)], 2.2)) for x, y in ((40, 64), (50, 64), (60, 64), (45, 72), (55, 72), (50, 80))],
        *pair(light, cut_out('M20 46 C13 60 16 78 28 86 C32 72 30 56 20 46Z')), *pair(WHITE, egg(36, 40, 15)), *pair('#f3b52f', egg(37, 40, 9.5)), *eyes(38, 40, 5.4), ('#e58a22', cut_out('M43 46 L57 46 L50 59Z')),
    ]


def whale():
    blue = '#2f6f9f'
    return [
        *[('#eaf7f8', stroke([(38, 28), (x, 16), (x + d, 20)], 4)) for x, d in ((30, -7), (46, 7))], ('#eaf7f8', stroke([(38, 32), (38, 12)], 4)),
        (blue, cut_out('M8 56 C10 36 34 28 54 36 C66 41 72 52 82 46 C80 38 76 32 78 24 C85 24 89 29 90 34 C93 30 97 28 99 30 C99 40 95 48 91 52 C90 70 72 82 48 82 C24 82 8 74 8 56Z')),
        ('#d8ecee', cut_out('M9 62 C24 68 50 70 70 74 C62 80 54 82 46 82 C24 82 11 74 9 62Z')), *[('#9fc3d0', stroke([(18 + n * 8, 69.500 + n * 1.0), (24 + n * 8, 78 + n * 0.3)], 1.6)) for n in range(5)],
        ('#1f5078', cut_out('M46 62 C54 64 58 74 54 86 C44 82 40 72 46 62Z')), *eye(24, 54, 3.6),
    ]


def frog():
    green, deep = '#5ea83c', '#3d7c2e'
    return [
        *pair(deep, egg(24, 82, 13, 7, -12)), *pair(green, egg(29, 31, 15)), (green, cut_out('M50 28 C76 28 90 44 90 60 C90 78 72 86 50 86 C28 86 10 78 10 60 C10 44 24 28 50 28Z')),
        ('#dcebae', cut_out('M14 62 C30 70 70 70 86 62 C84 78 68 84 50 84 C32 84 16 78 14 62Z')), *pair(WHITE, egg(29, 30, 10)), *eyes(30, 31, 5.6), (deep, stroke([(15, 60), (30, 67), (50, 69), (70, 67), (85, 60)], 2.8)),
        *pair('#f08d8d', egg(20, 56, 4.6, 3.2)), *pair(deep, egg(46, 51, 1.6, 2)),
    ]


def hedgehog():
    return [
        ('#5b3d2c', burst(56, 52, 39, 22, 0.8).scale(1, 0.86).move(0, -7.3)), ('#7d5740', burst(57, 54, 31, 19, 0.8).scale(1, 0.86).move(0, -7.6)), ('#a37a58', burst(58, 57, 22, 15, 0.78).scale(1, 0.84).move(0, -9)),
        ('#f1cfa2', cut_out('M4 72 C14 66 18 48 34 48 C44 50 48 62 46 72 C60 74 74 76 84 80 C78 86 44 87 28 85 C18 84 10 80 4 72Z')), ('#e2b27f', egg(37, 54, 6, 7, 20)),
        *[('#d9a878', egg(x, 86, 6, 3.6)) for x in (36, 68)], (INK, egg(6, 71.5, 4.4)), *eye(24, 64, 3.2),
    ]


def snail():
    return [
        ('#e8b05c', stroke([(20, 40), (12, 22)], 3.4)), ('#e8b05c', stroke([(26, 40), (30, 20)], 3.4)), ('#c77f35', egg(12, 21, 3.8)), ('#c77f35', egg(30, 19, 3.8)),
        ('#e8b05c', cut_out('M14 44 C14 34 32 34 33 46 C34 60 40 70 54 72 C70 74 84 74 96 84 C90 88 60 88 40 87 C22 86 14 70 14 44Z')), ('#c43d5a', egg(62, 51, 29)), ('#f2a0a6', egg(62, 51, 23.5)), ('#c43d5a', curl(62, 51, 19, 2.1, 5, 60)),
        *eye(20, 46, 2.8), ('#a8622a', stroke([(17, 56), (21, 58), (25, 56)], 1.9)),
    ]


def fish():
    gold, deep = '#f6b62c', '#7a3f9d'
    return [
        (deep, cut_out('M72 50 C80 42 84 30 92 26 C90 40 90 60 92 74 C84 70 80 58 72 50Z')), (deep, cut_out('M34 26 C46 8 62 14 70 32Z')), (deep, cut_out('M40 74 C48 88 60 86 66 70Z')),
        (gold, cut_out('M4 52 C14 32 34 22 50 24 C66 26 76 40 80 50 C76 62 66 76 50 77 C34 78 14 70 4 52Z')), ('#fff1cf', cut_out('M34 27 C43 40 43 64 34 74.500 C39 77 45 77 49 77 C57 62 57 40 49 24 C44 24 39 25 34 27Z')),
        ('#fff1cf', cut_out('M61 28 C67 42 67 60 61 72 C65 70 68 67 71 63 C74 54 74 46 71 37 C68 33 65 30 61 28Z')), (deep, cut_out('M42 52 C50 46 58 50 62 58 C54 64 46 62 42 52Z')), *eye(21, 46, 4), (deep, stroke([(7, 55), (14, 58)], 2)),
    ]


def ladybird():
    return [
        *[(INK, stroke(p, 3.4)) for x in (0, 1) for q in (((28, 40), (12, 32)), ((22, 56), (6, 56)), ((27, 72), (13, 82))) for p in [[(100 - a, b) if x else (a, b) for a, b in q]]],
        *[(INK, stroke(p, 2.4)) for p in (((44, 20), (37, 8)), ((56, 20), (63, 8)))], (INK, egg(50, 26, 19, 15)), *pair(WHITE, egg(40, 22, 4.6, 5.4)),
        *pair('#d9291f', cut_out('M49 24 C30 26 18 40 18 58 C18 78 34 90 49 91Z')), *pair(INK, egg(37, 44, 6), egg(29, 62, 5.6), egg(41, 74, 5.6)),
    ]


def butterfly():
    return [
        *pair('#2f5fb0', cut_out('M48 48 C40 22 22 10 8 14 C2 30 12 54 48 54Z'), cut_out('M48 54 C30 54 14 60 14 74 C18 90 40 90 48 62Z')), *pair('#6fb3e0', cut_out('M43 46 C36 28 24 20 14 21 C11 32 20 47 43 50Z'), cut_out('M43 59 C32 59 22 64 21 73 C24 83 37 82 43 64Z')),
        *pair('#f7d154', egg(22, 31, 5.6), egg(30, 71, 4.6)), *[(INK, stroke(p, 2)) for p in (((49, 30), (42, 16), (36, 13)), ((51, 30), (58, 16), (64, 13)))], (INK, egg(50, 56, 4, 27)), (INK, egg(50, 30, 5.6)),
    ]


def bee():
    return [
        ('#d3ecf4', egg(52, 26, 13, 22, 18)), ('#eef9fb', egg(66, 30, 11, 19, 42)), (INK, cut_out('M86 56 L98 60 L87 66Z')),
        ('#f7bd27', cut_out('M20 58 C20 42 38 36 56 36 C76 36 90 46 90 60 C90 74 76 82 56 82 C38 82 20 76 20 58Z')), (INK, cut_out('M44 37 C52 48 52 70 44 81 C48 82 52 82 57 82 C64 68 64 50 57 36 C52 36 48 36 44 37Z')),
        (INK, cut_out('M70 38 C77 50 77 68 70 80 C74 79 78 77 81 75 C86 66 86 52 81 43 C78 41 74 39 70 38Z')), ('#8a5a1c', egg(22, 57, 16, 17)), *[(INK, stroke(p, 2.4)) for p in (((18, 42), (10, 28)), ((25, 41), (24, 26)))],
        *eye(17, 55, 3.6), ('#f7e2b0', stroke([(12, 64), (17, 67), (22, 65)], 2)),
    ]


def octopus():
    pink, deep = '#d9568c', '#a93468'
    legs = [stroke([(34, 58), (20, 68), (12, 62), (8, 72)], 9), stroke([(40, 62), (28, 80), (18, 80), (16, 90)], 9), stroke([(46, 64), (42, 82), (34, 92)], 9)]
    return [
        *pair(deep, *legs[::2]), *pair(pink, legs[1]), (pink, cut_out('M50 8 C74 8 82 26 78 42 C76 52 74 58 72 66 C62 74 38 74 28 66 C26 58 24 52 22 42 C18 26 26 8 50 8Z')),
        *[('#f2a5c2', egg(x, y, r)) for x, y, r in ((36, 20, 4.4), (46, 15, 3), (63, 19, 3.6))], *pair(WHITE, egg(39, 44, 8)), *eyes(40, 45, 5), (deep, stroke([(44, 57), (50, 60), (56, 57)], 2.6)),
    ]


def turtle():
    skin, shell = '#8fb356', '#2f7d62'
    plates = [star(6, 10.5, 0.866).turn(30).move(x, -y) for x, y in ((50, 52), (50, 33.5), (50, 70.5))]
    return [
        *pair(skin, egg(20, 32, 15, 8, 35), egg(23, 77, 12, 7, -40)), (skin, cut_out('M46 82 L54 82 L50 96Z')), (skin, egg(50, 13, 10.5, 11.5)), (shell, egg(50, 52, 32, 36)), ('#59a883', egg(50, 52, 27, 31)),
        *[(shell, plate) for plate in plates], *pair(shell, star(6, 8.6, 0.866).turn(30).move(32.5, -43), star(6, 8.6, 0.866).turn(30).move(32.5, -61)), *eyes(45, 10, 1.9),
    ]


def penguin():
    coat = '#2b3a55'
    return [
        *pair('#f09a2a', egg(40, 91, 9, 4.6)), *pair(coat, cut_out('M26 44 C16 54 12 68 14 78 C24 74 30 64 32 54Z')), (coat, cut_out('M50 6 C68 6 74 20 74 34 C80 48 80 66 76 78 C72 90 62 92 50 92 C38 92 28 90 24 78 C20 66 20 48 26 34 C26 20 32 6 50 6Z')),
        (WHITE, cut_out('M50 26 C56 18 68 20 68 32 C66 40 72 52 71 66 C70 82 62 88 50 88 C38 88 30 82 29 66 C28 52 34 40 32 32 C32 20 44 18 50 26Z')), *eyes(41, 31, 3.2), ('#f09a2a', cut_out('M42 37 L58 37 L50 48Z')),
    ]


def rabbit():
    grey = '#fdf6ea'
    return [
        *pair(grey, egg(37, 26, 9.5, 25, -8)), *pair('#f3a9ae', egg(37, 28, 4.8, 18, -8)), (grey, cut_out('M50 38 C70 38 80 52 80 66 C80 82 66 91 50 91 C34 91 20 82 20 66 C20 52 30 38 50 38Z')),
        *pair('#f8c9c6', egg(30, 73, 6.4, 4.6)), *eyes(37, 61, 4), *pair('#ffffff', egg(43.5, 76, 8, 6.6)), ('#e8707a', cut_out('M44 66 C47 64 53 64 56 66 C55 71 52 73 50 73 C48 73 45 71 44 66Z')),
        *[('#c9b8a6', stroke(p, 1.3)) for y in (74, 79) for p in (((8, y - 2), (30, y)), ((92, y - 2), (70, y)))],
    ]


def bear():
    fur = '#8a5a3a'
    return [
        *pair(fur, egg(23, 26, 14)), *pair('#d99f74', egg(24, 27, 7.6)), (fur, cut_out('M50 16 C76 16 88 36 88 56 C88 78 70 88 50 88 C30 88 12 78 12 56 C12 36 24 16 50 16Z')),
        ('#edc9a0', egg(50, 66, 21, 17)), *eyes(33, 47, 3.8), (INK, egg(50, 58, 7.6, 5.4)), (INK, stroke([(50, 62), (50, 70)], 2)), (INK, stroke([(41, 71), (45.5, 74), (50, 70), (54.5, 74), (59, 71)], 2)),
    ]


def cat():
    fur = '#35323f'
    return [
        *pair(fur, cut_out('M16 10 C12 28 12 42 18 54 L46 32 C38 20 28 12 16 10Z')), *pair('#e98fa0', cut_out('M21 20 C19 30 20 37 23 43 L36 32 C32 27 27 22 21 20Z')),
        (fur, cut_out('M50 28 C74 28 88 42 88 60 C88 78 70 88 50 88 C30 88 12 78 12 60 C12 42 26 28 50 28Z')), *pair('#b9d94c', cut_out('M21 54 C26 46 38 46 43 56 C36 64 26 63 21 54Z')), *pair(INK, egg(32.5, 55, 2.6, 7)),
        ('#e98fa0', cut_out('M45 65 L55 65 L50 71Z')), *[('#f4eee6', stroke(p, 1.5)) for y, d in ((68, -3), (74, 1)) for p in (((4, y + d), (34, y)), ((96, y + d), (66, y)))], ('#f4eee6', stroke([(42, 75), (46, 78), (50, 73), (54, 78), (58, 75)], 1.9)),
    ]


def elephant():
    skin, deep = '#8f9bb0', '#6c7890'
    return [
        *pair(deep, cut_out('M36 22 C18 8 2 22 4 44 C6 62 22 70 36 58Z')), *pair('#eeb6bb', cut_out('M32 28 C20 18 9 28 11 44 C13 56 23 61 32 54Z')), *pair(WHITE, cut_out('M36 64 C32 74 32 80 26 84 C36 86 42 78 43 68Z')),
        (skin, cut_out('M50 14 C70 14 78 28 76 46 C75 58 68 66 61 69 C61 78 60 82 64 86 C68 88 71 85 71 81 C76 81 79 85 77 90 C73 98 58 98 51 90 C45 84 40 78 39 69 C32 66 25 58 24 46 C22 28 30 14 50 14Z')),
        *[(deep, stroke([(43 + n * 0.8, 70 + n * 6), (50, 72 + n * 6), (58 - n * 0.3, 70 + n * 6)], 1.7)) for n in range(3)], *eyes(37, 44, 3.4),
    ]


def lion():
    return [
        ('#b5531c', burst(50, 50, 46, 18, 0.84)), ('#dd7f24', burst(50, 50, 37, 18, 0.86).turn(0)), *pair('#f4bf55', egg(27, 29, 8)), ('#f4bf55', egg(50, 53, 28, 29)), *pair('#fff0d2', egg(43, 67, 9, 7.6)),
        ('#8a3d17', cut_out('M41 56 C46 53 54 53 59 56 C57 62 53 65 50 65 C47 65 43 62 41 56Z')), *eyes(38, 46, 3.4), ('#8a3d17', stroke([(50, 64), (50, 70)], 2)), *pair('#b5531c', egg(39, 67, 1.1), egg(43, 70, 1.1)),
    ]


def crab():
    red, deep = '#dc4a2c', '#ac2f1a'
    return [
        *[(deep, stroke([(100 - x, y) if side else (x, y) for x, y in p], 4.4)) for side in (0, 1) for p in (((30, 66), (14, 66), (8, 76)), ((32, 72), (18, 78), (15, 88)), ((36, 76), (28, 86), (28, 93)))],
        *pair(deep, stroke([(28, 56), (14, 48), (16, 36)], 6)), *pair(red, cut_out('M16 38 C2 34 2 14 16 8 C15 16 18 20 22 22 C24 18 28 14 32 14 C36 26 30 40 16 38Z')), *pair(red, stroke([(42, 46), (40, 32)], 3.6)),
        (red, cut_out('M50 40 C74 40 86 52 84 64 C82 78 66 84 50 84 C34 84 18 78 16 64 C14 52 26 40 50 40Z')), *pair(WHITE, egg(40, 30, 6.4)), *eyes(41, 30, 3.6), *[('#f39a78', egg(x, y, r)) for x, y, r in ((34, 54, 4), (46, 49, 2.6), (64, 53, 3.4))],
        (deep, stroke([(41, 67), (50, 72), (59, 67)], 2.6)),
    ]


def duck():
    gold, deep = '#f8ce3a', '#dda01f'
    return [
        (gold, cut_out('M8 46 C12 40 22 40 28 46 C40 50 62 50 74 50 C84 50 90 46 95 38 C99 58 90 82 62 82 L40 82 C22 82 14 70 18 56Z')), (gold, egg(30, 32, 20)), ('#ec7a24', cut_out('M13 30 C6 28 0 32 -1 38 C4 42 12 42 17 38Z')),
        (deep, cut_out('M42 56 C56 52 72 56 82 54 C80 70 66 76 54 74 C46 72 42 66 42 56Z')), *eye(24, 28, 3.6), ('#3f83b5', cut_out('M2 78 C8 72 14 72 20 78 C26 84 32 84 38 78 C44 72 50 72 56 78 C62 84 68 84 74 78 C80 72 88 72 97 78 C92 90 76 96 50 96 C24 96 8 90 2 78Z')),
    ]


def mouse():
    grey = '#a9a3a8'
    return [
        *pair(grey, egg(22, 28, 19)), *pair('#f3b3b8', egg(23, 29, 12.5)), (grey, cut_out('M50 26 C68 26 80 42 78 56 C76 72 60 86 50 90 C40 86 24 72 22 56 C20 42 32 26 50 26Z')), ('#e4dfe0', cut_out('M50 58 C60 60 66 68 63 77 C58 84 53 88 50 89.500 C47 88 42 84 37 77 C34 68 40 60 50 58Z')),
        *eyes(37, 52, 4), *[('#6e686e', stroke(p, 1.4)) for y, d in ((76, -4), (80, 2)) for p in (((14, y + d), (42, y)), ((86, y + d), (58, y)))], ('#e0607a', egg(50, 87, 5.4, 4.4)),
    ]


def flamingo():
    pink, deep = '#f17f98', '#d4506f'
    return [
        (deep, stroke([(56, 60), (56, 95), (48, 95)], 2.8)), (deep, stroke([(62, 60), (74, 74), (58, 78)], 2.8)),
        (pink, stroke([(40, 56), (30, 44), (38, 32), (44, 22), (38, 12), (29, 13)], 7)), (pink, egg(30, 14, 7.6)), (WHITE, cut_out('M25 10 C18 12 15 17 16 23 L23 20Z')), (INK, cut_out('M16 21 C15 26 16 30 18 32 C21 29 23 25 23 19Z')),
        (pink, cut_out('M36 54 C42 42 62 40 74 46 C84 48 92 48 97 44 C95 58 80 68 62 68 C46 68 36 64 36 54Z')), (deep, cut_out('M50 50 C62 46 76 50 90 50 C84 60 72 63 62 62 C54 61 50 56 50 50Z')), *eye(31, 12.5, 2),
    ]


def jellyfish():
    return [
        *[(colour, stroke([(x, 48), (x + 5, 60), (x - 4, 72), (x + 3, 84), (x, 93 - abs(x - 50) * 0.35)], 4.2)) for x, colour in ((30, '#f3a0c8'), (43, '#fbe2ef'), (56, '#f3a0c8'), (69, '#fbe2ef'))],
        ('#e874ae', cut_out('M50 8 C76 8 88 28 88 48 C84 56 79 56 75 50 C71 57 65 57 62 50 C58 57 53 57 50 50 C47 57 42 57 38 50 C35 57 29 57 25 50 C21 56 16 56 12 48 C12 28 24 8 50 8Z')),
        ('#f6b3d3', cut_out('M50 14 C64 14 74 22 78 34 C62 28 38 28 22 34 C26 22 36 14 50 14Z')), *eyes(40, 40, 3.2), ('#a8316f', stroke([(46, 45), (50, 47.500), (54, 45)], 2)),
    ]


def toucan():
    coat = '#26282e'
    return [
        ('#7a4d2c', stroke([(12, 86), (92, 82)], 5.4)), (coat, cut_out('M60 70 L72 98 L84 96 L74 62Z')), (coat, cut_out('M52 12 C70 12 78 26 78 40 C84 56 82 74 70 82 C56 86 42 78 40 62 C38 50 36 42 34 32 C34 20 42 12 52 12Z')),
        (WHITE, cut_out('M36 34 C44 34 60 32 60 42 C60 54 50 60 42 58 C40 50 37 42 36 34Z')), ('#f39a1e', cut_out('M40 18 C24 10 4 18 2 44 C8 36 22 38 38 40Z')), ('#d8402a', cut_out('M2 44 C2 36 4 31 7 27 C10 30 11 33 11 37.500 C7 39 4 41 2 44Z')), ('#f7cf4a', stroke([(37, 29), (22, 27), (11, 32)], 2.2)),
        ('#3f9fd0', egg(49, 26, 7)), *eye(49, 26, 3.8), *[('#e8a13a', stroke([(x, 80), (x, 87)], 3.4)) for x in (56, 63)],
    ]


# In this order they are picture-1 to picture-24, each on a round of its own colour.
ANIMALS = [
    ('A fox', fox, '#bfe0d8'), ('An owl', owl, '#f6d272'), ('A whale', whale, '#f3b9a4'), ('A frog', frog, '#f7cfd6'), ('A hedgehog', hedgehog, '#b7d79a'), ('A snail', snail, '#cfc6ea'),
    ('A yellow fish', fish, '#2f7f95'), ('A ladybird', ladybird, '#9fcf8a'), ('A butterfly', butterfly, '#fbe3a6'), ('A bee', bee, '#8cc7e2'), ('An octopus', octopus, '#a5e0d6'), ('A turtle', turtle, '#f2d6a4'),
    ('A penguin', penguin, '#a9d6ee'), ('A rabbit', rabbit, '#c94f6d'), ('A bear', bear, '#bfe3c4'), ('A black cat', cat, '#f29a4a'), ('An elephant', elephant, '#f8d9a8'), ('A lion', lion, '#7fb4d8'),
    ('A crab', crab, '#c5e6ee'), ('A yellow duck', duck, '#f2b0a0'), ('A mouse', mouse, '#f8d667'), ('A flamingo', flamingo, '#5fae93'), ('A jellyfish', jellyfish, '#2c3f6e'), ('A toucan', toucan, '#a9d468'),
]
