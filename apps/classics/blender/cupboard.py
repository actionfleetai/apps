"""The cupboard: everything a game's art.py needs, by `from cupboard import *`.

    from cupboard import *

    art = Art(__file__)
    for s in art.skins(walnut=dict(name='Walnut', piece=walnut()), jade=dict(name='Jade', piece=jade())):
        s.sprite('counter', disc(0.42, 0.16, s.piece, rim=0.07), 'A counter')

README.md says how it goes together, and shows what is on the shelves."""

# At hand for every script.
import math
from pathlib import Path

import numpy as np

# What things are made of.
from workshop.materials import (
    WOODS, boxwood, brass, card, cherry, clay, copper, cork, driftwood, ebony, enamel, felt, glass, glaze, gold, granite, ink, ivory, jade, lacquer, leather, linen,
    maple, marble_black, marble_white, materials, oak, painted, paper, pebble, picture, pine, plastic, rubber, sandstone, slate, stained, steel, terracotta, walnut, wax,
)
from workshop.nodes import blend, shade

# Flat outlines.
from workshop.symbols import Strokes, Symbol, circle, font, letter, line, outline, rect, ring, star, svg, trace

# Shapes, and what can be done to them.
from workshop.shapes import (
    chance, coin, cut, disc, emboss, engrave, extrude, extrude_svg, from_outline, from_symbol, groove, holes, inlay, join, lathe, lay, less, melt, paint, pebble_shape,
    place, profile, rounded_box, sculpt, sheet, slab, solid, sphere, stone, tile, top_of, top_under,
)
from workshop.boards import PIPS, at, chequered, die, frame, grid, plank, ruled, tray
from workshop.figures import CHESSMEN, CROSS, bishop, chessman, figure, king, knight, pawn, queen, rook

# The studio, and where its pictures go.
from workshop.studio import STAND, photograph, shoot
from workshop.skins import Art, Skin, proof, save
