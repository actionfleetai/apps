"""Draws the hands, their tables, the cover and the icon: blender/run games/rock-paper-scissors/art.py

Every hand is one set of bones, so that both skins show the same throws: carved
round in wood, or cut from layers of paper. It lies palm up, 1 wide and 1.25 high,
the wrist at the bottom and the thumb to the left."""
from cupboard import *

art = Art(__file__)
SIZE, PX = (1, 1.25), (400, 500)

# ---------- the bones ----------
# A finger is a line of (x, y, z, thickness). z is up, away from the table.

# Where each finger leaves the palm, from the first to the little one.
ROOTS = [(-0.135, 0.03), (-0.043, 0.055), (0.052, 0.045), (0.14, 0.005)]


def straight(n, x, y, r=0.06, z=0.13):
    """A finger stretched out to (x, y)."""
    a, b = ROOTS[n]
    return [(a, b - 0.02, z, 0.055), (a + (x - a) * 0.45, b + (y - b) * 0.45, z + 0.018, r), (x, y, z + 0.004, r * 0.88)]


def folded(n, high=0.0):
    """A finger bent over the palm: its middle bones are what is seen."""
    a, b = ROOTS[n]
    a *= 1.02
    top = b + 0.115 + high
    return [(a, b, 0.13, 0.06), (a, top, 0.215, 0.054), (a * 0.98, top - 0.075, 0.285, 0.053), (a * 0.94, top - 0.225, 0.262, 0.05)]


def round_about(cx, cy, r, z, start, end, thick, thin=None):
    """A finger curled round a hole, from one angle to another."""
    thin = thin or thick
    turn = np.radians(np.linspace(start, end, 20))
    return [(cx + r * math.cos(a), cy + r * math.sin(a), z, thick + (thin - thick) * k / 19) for k, a in enumerate(turn)]


PALM = [[(0.07 * (n - 1.5) * 0.8, -0.42, 0.12, 0.082), (x * 0.98, y - 0.05, 0.125, 0.079)] for n, (x, y) in enumerate(ROOTS)] + [[(-0.06, -0.36, 0.14, 0.09), (-0.135, -0.2, 0.16, 0.088)], [(0.09, -0.34, 0.14, 0.08), (0.12, -0.16, 0.15, 0.075)]]

HANDS = {
    'rock': [folded(n) for n in range(4)] + [[(-0.125, -0.25, 0.19, 0.08), (-0.185, -0.15, 0.28, 0.068), (-0.125, -0.07, 0.345, 0.063), (0.045, -0.06, 0.368, 0.057)]],
    'paper': [straight(0, -0.25, 0.42), straight(1, -0.068, 0.52), straight(2, 0.118, 0.475), straight(3, 0.29, 0.31, 0.053), [(-0.13, -0.2, 0.16, 0.08), (-0.25, -0.06, 0.15, 0.068), (-0.375, 0.09, 0.14, 0.056)]],
    'scissors': [straight(0, -0.235, 0.49), straight(1, 0.125, 0.53), folded(2), folded(3), [(-0.125, -0.25, 0.19, 0.08), (-0.18, -0.15, 0.27, 0.066), (-0.1, -0.07, 0.34, 0.06), (0.065, -0.05, 0.37, 0.055)]],
    'well': [
        round_about(0.035, 0.12, 0.225, 0.11, -48, 118, 0.056, 0.05),
        round_about(0.02, 0.12, 0.21, 0.2, -48, 112, 0.056, 0.05),
        [(0.125, -0.3, 0.13, 0.08), *round_about(0.005, 0.115, 0.195, 0.285, -62, 98, 0.06, 0.05)],
        [(-0.13, -0.24, 0.17, 0.08), *round_about(0.005, 0.115, 0.2, 0.27, 222, 112, 0.066, 0.05)],
    ],
    'leaf': [straight(0, -0.045, 0.44, 0.058), straight(1, 0.0, 0.535, 0.056), straight(2, 0.04, 0.45, 0.056), straight(3, 0.082, 0.31, 0.052), [(-0.12, -0.2, 0.16, 0.08), (-0.2, -0.05, 0.15, 0.058), (-0.165, 0.1, 0.15, 0.047)]],
}
# The well's hole takes the place of the upper palm.
HEEL = [[(0.07 * (n - 1.5) * 0.8, -0.42, 0.12, 0.082), (0.075 * (n - 1.5), -0.125, 0.12, 0.08)] for n in range(4)]


def bone(x, y, z, a, b):
    """How far each point is from a rounded bone, thick at one end and thin at the other."""
    ax, ay, az, ra = a
    dx, dy, dz = b[0] - ax, b[1] - ay, b[2] - az
    t = np.clip(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / max(dx * dx + dy * dy + dz * dz, 1e-9), 0, 1)
    return np.sqrt((x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2 + (z - az - t * dz) ** 2) - (ra + t * (b[3] - ra))


def limb(x, y, z, line, soft=0.012):
    if len(line) > 6:
        soft = 1e-4  # An arc of many short bones is smooth already.
    whole = bone(x, y, z, line[0], line[1])
    for a, b in zip(line[1:], line[2:]):
        whole = melt(whole, bone(x, y, z, a, b), soft)
    return whole


# ---------- carved ----------

BOX = ((-0.47, -0.47, 0.0), (0.47, 0.61, 0.5))
# A fist is small beside an open hand. In the picture it should fill as much.
LARGER = {'rock': 1.2, 'closed': 1.2, 'well': 1.1}


def grown(field, by):
    """The same shape, larger, with its wrist where it was."""
    return lambda x, y, z=0.0: field(x / by, (y + 0.42) / by - 0.42, z / by) * by


def hand_field(kind):
    def field(x, y, z):
        palm = None
        for line in HEEL if kind == 'well' else PALM:
            one = limb(x, y, z, line)
            palm = one if palm is None else melt(palm, one, 0.05)
        # The palm flows into each finger, and the cut between two fingers stays.
        whole = palm
        for line in HANDS[kind]:
            whole = np.minimum(whole, melt(palm, limb(x, y, z, line), 0.022))
        return whole

    return grown(field, LARGER.get(kind, 1))


def back_field(x, y, z):
    """A closed hand seen from behind: nobody can tell what it will be."""
    whole = None
    for n, (a, b) in enumerate(ROOTS):
        back = limb(x, y, z, [(0.055 * (n - 1.5), -0.42, 0.13, 0.085), (a, b - 0.02, 0.235, 0.074)])
        whole = back if whole is None else melt(whole, back, 0.035)
    for a, b in ROOTS:
        whole = melt(whole, limb(x, y, z, [(a, b, 0.24, 0.064), (a, b + 0.1, 0.175, 0.058), (a, b + 0.1, 0.08, 0.05)]), 0.018)
    return melt(whole, limb(x, y, z, [(-0.12, -0.24, 0.14, 0.08), (-0.215, -0.08, 0.13, 0.066), (-0.2, 0.05, 0.1, 0.055)]), 0.03)


def cuff(cloth, band, by=1):
    """A turned sleeve at the wrist, with a ring round it."""
    def tube(low, high, grow, soft):
        def field(x, y, z):
            across = np.sqrt((x / (0.195 * by + grow)) ** 2 + ((z - 0.13 * by) / (0.13 * by + grow)) ** 2) - 1
            side = np.maximum(across * 0.14, np.abs(y - (low + high) / 2) - (high - low) / 2)
            return side - soft

        return sculpt(field, ((-0.3, low - 0.03, -0.02), (0.3, high + 0.03, 0.36)), 0.0052, None)

    return [paint(tube(-0.575, -0.41, 0.0, 0.012), cloth, 'cuff', 'x'), paint(tube(-0.475, -0.455, 0.012, 0.008), band, 'band', 'x')]


def veins(x, y):
    """The distance to the lines of a leaf, drawn on the hand."""
    flat = lambda a, b, r: bone(x, y, 0.0, (*a, 0, r), (*b, 0, r * 0.55))
    whole = flat((0.0, -0.3), (0.0, 0.5), 0.0135)
    for low, reach, rise in ((-0.19, 0.125, 0.11), (-0.07, 0.15, 0.13), (0.06, 0.13, 0.14), (0.19, 0.085, 0.13)):
        for side in (-1, 1):
            whole = np.minimum(whole, flat((0, low), (side * reach, low + rise), 0.0095))
    return whole


STEP = 0.02 if art.ask.draft else 0.0085


def carved(kind, skin):
    if kind == 'closed':
        return [sculpt(grown(back_field, LARGER[kind]), BOX, STEP, skin.wood, 'closed', 'y'), *cuff(skin.plain, skin.ring, 1.08)]
    field = hand_field(kind)
    things = [sculpt(field, BOX, STEP, skin.wood, kind, 'y'), *cuff(skin.cuffs[kind], skin.ring, 1.08 if kind == 'rock' else 1)]
    if kind == 'leaf':
        things.append(sculpt(lambda x, y, z: np.maximum(np.maximum(field(x, y, z) - 0.004, veins(x, y)), 0.12 - z), BOX, 0.0055, skin.cuffs['leaf'], 'veins'))
    if kind == 'well':
        things.append(place(disc(0.2, 0.05, skin.water, edge=0.01), 0.0055, 0.1685, 0.0))
    return things


# ---------- cut from paper ----------

THICK = 0.016


def cut_out(field, level, material, seed, by=1):
    """One flat piece of card, `level` sheets above the table."""
    z0 = 0.004 + level * THICK * 1.5
    return place(sculpt(lambda x, y, z: np.maximum(grown(lambda a, b, _: field(a, b), by)(x, y), np.abs(z - THICK / 2 - 0.004) - THICK / 2), ((-0.49, -0.61, -0.004), (0.49, 0.61, THICK + 0.012)), 0.0052, material, seed, smooth=40), 0, 0, z0)


def flat(line, wide=1.0):
    seen = [(x, y, 0, r * wide) for x, y, _, r in line]
    return lambda x, y: limb(x, y, 0.0, seen)


def either(*fields):
    def whole(x, y):
        out = fields[0](x, y)
        for one in fields[1:]:
            out = melt(out, one(x, y), 0.05)
        return out

    return whole


def box2(cx, cy, w, h, r=0.02):
    def field(x, y):
        a, b = np.abs(x - cx) - w / 2 + r, np.abs(y - cy) - h / 2 + r
        return np.sqrt(np.maximum(a, 0) ** 2 + np.maximum(b, 0) ** 2) + np.minimum(np.maximum(a, b), 0) - r

    return field


def cutouts(kind, skin):
    base = skin.inks[kind]
    tint = lambda by: card(shade(base, by))
    bones = HANDS.get(kind)
    palm = either(*(flat(line) for line in (HEEL if kind == 'well' else PALM)))
    by = LARGER.get(kind, 1)
    things = []
    if kind == 'closed':
        back = either(palm, flat([(-0.12, -0.24, 0, 0.08), (-0.215, -0.08, 0, 0.066), (-0.2, 0.03, 0, 0.055)]))
        # Nothing dark may show between the fingers: a sheet of the same card lies under them.
        things.append(cut_out(flat([(a, b + 0.02, 0, 0.05) for a, b in ROOTS]), 0, tint(-0.24), 'under', by))
        things += [cut_out(flat([(a, b - 0.05, 0, 0.055), (a, b + 0.09, 0, 0.055)]), 1 + n % 2, tint(-0.06 - 0.07 * (n % 2)), n, by) for n, (a, b) in enumerate(ROOTS)]
        things.append(cut_out(back, 3, tint(0), 'back', by))
        things += [cut_out(flat([(a - 0.024, b - 0.05, 0, 0.01), (a + 0.024, b - 0.05, 0, 0.01)]), 4, tint(-0.2), f'knuckle{n}', by) for n, (a, b) in enumerate(ROOTS)]
    elif kind == 'well':
        things.append(cut_out(lambda x, y: np.sqrt((x - 0.005) ** 2 + (y - 0.115) ** 2) - 0.19, 0, card(skin.deep), 'water', by))
        things.append(cut_out(flat([(-0.07, 0.075, 0, 0.009), (-0.01, 0.075, 0, 0.009)]), 1, card(shade(skin.deep, 0.3)), 'ripple', by))
        things.append(cut_out(flat([(0.02, 0.135, 0, 0.009), (0.09, 0.135, 0, 0.009)]), 1, card(shade(skin.deep, 0.3)), 'ripples', by))
        things.append(cut_out(flat(bones[0]), 1, tint(-0.14), 'third', by))
        things.append(cut_out(flat(bones[1]), 2, tint(-0.07), 'second', by))
        things.append(cut_out(palm, 3, tint(0), 'palm', by))
        things.append(cut_out(flat(bones[2][1:]), 4, tint(0.04), 'first', by))
        things.append(cut_out(flat(bones[3]), 5, tint(0.1), 'thumb', by))
    else:
        bent = [n for n in range(4) if bones[n][-1][2] > 0.2]
        things += [cut_out(flat(bones[n]), n % 2, tint(-0.05 * (n % 2)), n, by) for n in range(4) if n not in bent]
        things.append(cut_out(palm, 2, tint(0), 'palm', by))
        things += [cut_out(flat(bones[n][1:], 1.06), 3 + n % 2, tint(-0.05 - 0.06 * (n % 2)), n, by) for n in bent]
        things.append(cut_out(flat(bones[4]), 5 if bent else 3, tint(0.1), 'thumb', by))
        if kind == 'leaf':
            things.append(cut_out(veins, 4, tint(0.45), 'veins', by))
    things.append(cut_out(box2(0, -0.49, 0.41, 0.17), 6, card(skin.sleeve), 'cuff'))
    things.append(cut_out(box2(0, -0.44, 0.41, 0.028, 0.005), 7, card(skin.trim), 'trim'))
    return things


# ---------- the pictures ----------

ABOUT = {
    'rock': 'Rock: a fist', 'paper': 'Paper: an open hand', 'scissors': 'Scissors: two fingers apart',
    'well': 'Well: finger and thumb round a hole', 'leaf': 'Leaf: a hand closed to a point', 'closed': 'A hand that has not been shown yet. It must not look like any of the throws',
}
PAINTS = {'rock': painted('#7d8794'), 'paper': painted('#ece3cf'), 'scissors': painted('#c5523a'), 'well': painted('#3f7fae'), 'leaf': painted('#5f9a4a')}
SKINS = dict(
    carved=dict(
        name='Carved Wood', across=(8, 8), show=['scissors', 'rock'], draw=carved, wood=boxwood(coat=0.2), cuffs=PAINTS, plain=walnut(), ring=brass(), water=glaze('#4fa9dc'), ground=lambda: plank(9, 9, painted('#28463e', coat=0.1), 0.1, edge=0, corner=0, strips=4, seed=3),
        colors={'table': '#213b36', 'ink': '#f5efe2', 'mark': '#ffd27a', 'last': '#e0a94a', 'good': '#a9dc8f', 'bad': '#f0957f', 'press': '#35564f', 'up': '#17332c'}),
    cutouts=dict(
        name='Paper Cut-outs', across=(16, 16), show=['paper', 'scissors'], draw=cutouts, sleeve='#2f3a56', trim='#f6f0e2', deep='#1f5f8c',
        inks={'rock': '#7f8aa0', 'paper': '#fffaf0', 'scissors': '#e8654a', 'well': '#58a9d6', 'leaf': '#6cb05a', 'closed': '#eeb03f'},
        ground=lambda: plank(17, 17, paper('#ecc9a6'), 0.1, edge=0, corner=0),
        colors={'table': '#ecc9a6', 'ink': '#2c3350', 'mark': '#2a5fa3', 'last': '#a9713a', 'good': '#2f7a3c', 'bad': '#b8371f', 'press': '#d8a878', 'up': '#ffffff'}),
)

for s in art.skins(**SKINS):
    for kind, about in ABOUT.items():
        s.sprite(kind, lambda: s.draw(kind, s), about, size=SIZE, px=PX)
    s.picture('table', s.ground, 'Behind everything', size=s.across, px=1000)


class Wood:
    """The carved skin's own things, for the cover."""
    wood, cuffs, plain, ring, water = (SKINS['carved'][name] for name in ('wood', 'cuffs', 'plain', 'ring', 'water'))


def scene():
    put = lambda kind, x, y, turn: [place(join(*carved(kind, Wood)), x, y, 0, turn=turn, vary=0)]
    return put('rock', -0.7, -0.2, 16) + put('scissors', -0.03, 0.2, 2) + put('paper', 0.7, -0.14, -12)


art.cover(scene, table=stained('#29453f'), look=(0, -0.02, 0.1), distance=5.8, height=66, turn=0, fstop=11)
art.icon(lambda: [join(*carved('scissors', Wood))], table=stained('#29453f'), look=(0, -0.02, 0.1), distance=3.0, height=80, turn=0, fstop=16)
