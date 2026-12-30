"""Where pictures go: a game's `art/` folder, a skin at a time, each with the
skin.json that says what is in it. The format is in kit/web/skin.ts."""
import argparse
import fnmatch
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

from . import studio

WORDS = ('name', 'by', 'license', 'show', 'from', 'colors', 'sounds')


def _image(picture):
    whole = (np.clip(picture, 0, 1) * 255 + 0.5).astype('uint8')
    return Image.fromarray(whole if whole.shape[2] == 4 and whole[..., 3].min() < 255 else whole[..., :3])


def save(picture, path, quality=86):
    """Numbers from the studio, or a PIL image, as a WebP file."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    image = picture if isinstance(picture, Image.Image) else _image(picture)
    image.save(path, 'WEBP', quality=quality, method=6, alpha_quality=90)
    print(f'{path.parent.name}/{path.name}  {image.width} × {image.height}  {path.stat().st_size / 1024:.0f} KB', flush=True)
    return path


class Art:
    """The pictures of one game: `art = Art(__file__)` in its art.py.

    `blender/run games/chess/art.py` draws them all. After it, name some to draw
    only those: `walnut/white-*  cover`. `--draft` is quick and rough. `--proof DIR`
    puts each skin on its table, at the sizes of a phone and a desk, to look at."""

    def __init__(self, script, quality=86):
        self.home = Path(script).resolve().parent / 'art'
        self.quality = quality
        take = argparse.ArgumentParser(description=self.__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
        take.add_argument('names', nargs='*', help='only these: board, walnut/*, cover')
        take.add_argument('--draft', action='store_true')
        take.add_argument('--proof', metavar='DIR')
        take.add_argument('--out', metavar='DIR', help='another place than art/')
        self.ask = take.parse_args(sys.argv[1:])
        if self.ask.out:
            self.home = Path(self.ask.out).resolve()
        studio.DRAFT = self.ask.draft

    def wants(self, name):
        """Whether this one is to be drawn now: 'walnut/board', 'cover'."""
        return not self.ask.names or any(fnmatch.fnmatch(name, ask) or fnmatch.fnmatch(name.split('/')[-1], ask) for ask in self.ask.names)

    def skins(self, **every):
        """Goes round once for each skin: `for s in art.skins(walnut=dict(name='Walnut', white=maple()), …)`.
        name, by, license, show, from_, colors and sounds go into skin.json; the rest is
        yours, as `s.white`. The loop's end writes the file."""
        for name, what in every.items():
            skin = Skin(self, name, what)
            yield skin
            skin.write()

    def cover(self, things, quality=None, **how):
        """The picture of the game, 1200 × 900: art/cover.webp. `how` is that of `photograph`."""
        if self.wants('cover'):
            picture = studio.photograph(things() if callable(things) else things, **{'px': (1200, 900), **how})
            save(picture, self.home / 'cover.webp', quality or self.quality)

    def icon(self, things, quality=None, **how):
        """The same scene, nearer: art/icon.webp, 256 × 256."""
        if self.wants('icon'):
            picture = studio.photograph(things() if callable(things) else things, **{'px': (512, 512), 'samples': 32, **how})
            save(_image(picture).resize((256, 256), Image.LANCZOS), self.home / 'icon.webp', quality or self.quality)


class Skin:
    """One skin, while it is drawn."""

    def __init__(self, art, name, what):
        self.art, self.id, self.folder = art, name, art.home / name
        what = {key.rstrip('_'): value for key, value in what.items()}
        file = self.folder / 'skin.json'
        self.old = json.loads(file.read_text()) if file.exists() else {}
        self.words = {key: what[key] for key in WORDS if key in what}
        self.stuff = {key: value for key, value in what.items() if key not in WORDS}
        self.parts, self.cells, self.places = {}, {}, None

    def __getattr__(self, name):
        try:
            return self.__dict__['stuff'][name]
        except KeyError:
            raise AttributeError(f'skin {self.id!r} has no {name!r}') from None

    def __getitem__(self, name):
        return self.stuff[name]

    def wants(self, name):
        return self.art.wants(f'{self.id}/{name}')

    def sprite(self, name, things, about='', size=(1, 1), px=None, camera='top', shadow=1.0, quality=None, **how):
        """One part: the things on nothing, with their shadow. `size` is in cells and
        gives the pixels: 256 for the longer side, at most 192 to a cell. `things` may
        be a function, called only if the part is drawn."""
        size = (size, size) if isinstance(size, (int, float)) else size
        px = px or min(192, 256 / max(size))
        px = tuple(round(side * px) for side in size) if isinstance(px, (int, float)) else px
        self.parts[name] = {'file': f'{name}.webp', 'about': about, 'size': list(px)}
        self.cells[name] = size
        if self.wants(name):
            things = things() if callable(things) else things
            save(studio.shoot(things, size, px, camera, shadow, vary=f'{self.id}/{name}', **how), self.folder / f'{name}.webp', quality or self.art.quality)

    def picture(self, name, things, about='', size=(8, 8), px=1200, places=None, **how):
        """A part without a shadow, such as a board: `size` in cells, `px` for the longer side.
        `places` is (cols, rows) of the cells or points for pieces, for `--proof`: as many as fit, if left out."""
        if name == 'board':
            self.places = places
        self.sprite(name, things, about, size, px / max(size) if isinstance(px, (int, float)) else px, **{'shadow': 0, 'samples': 20, 'quality': 80, **how})

    def file(self, name, about='', size=None, file=None):
        """A part made some other way, already in the folder."""
        self.parts[name] = {'file': file or f'{name}.webp', 'about': about, **({'size': list(size)} if size else {})}

    def write(self):
        """skin.json, from what is in the folder. Colours in the file, written by hand, stay as they are."""
        old = self.old
        drawn = {name: part for name, part in self.parts.items() if (self.folder / part['file']).exists()}
        missing = [name for name in self.parts if name not in drawn]
        whole = {'name': self.id.capitalize(), 'by': 'Actionfleet', 'license': 'CC0-1.0', **{k: v for k, v in old.items() if k in WORDS}, **self.words}
        whole['colors'] = {**self.words.get('colors', {}), **old.get('colors', {})}
        kept = {name: part for name, part in old.get('parts', {}).items() if name not in self.parts and (self.folder / part['file']).exists()}
        whole['parts'] = {**drawn, **kept}
        if missing and not whole['parts']:
            # Nothing was asked of this skin, and there is nothing of it yet.
            return
        order = [key for key in ('name', 'by', 'license', 'show', 'from', 'parts', 'colors', 'sounds') if whole.get(key)]
        rows = []
        for key in order:
            value = whole[key]
            text = json.dumps(value, ensure_ascii=False)
            if key in ('parts', 'sounds'):
                text = '{\n' + ',\n'.join(f'    {json.dumps(name)}: {json.dumps(part, ensure_ascii=False)}' for name, part in value.items()) + '\n  }'
            elif key == 'colors':
                text = '{\n' + ',\n'.join(f'    {json.dumps(name)}: {json.dumps(part)}' for name, part in value.items()) + '\n  }'
            rows.append(f'  {json.dumps(key)}: {text}')
        self.folder.mkdir(parents=True, exist_ok=True)
        (self.folder / 'skin.json').write_text('{\n' + ',\n'.join(rows) + '\n}\n')
        files = [self.folder / part['file'] for part in whole['parts'].values()]
        total = sum(file.stat().st_size for file in files) / 1024
        print(f'{self.id}: {len(files)} parts, {total:.0f} KB' + (' (more than 300)' if total > 300 else '') + (f', not drawn yet: {", ".join(missing)}' if missing else ''), flush=True)
        if self.art.ask.proof:
            proof(self.folder, Path(self.art.ask.proof) / f'{self.id}.png', self.cells, places=self.places)


def _set_out(folder, skin, cells, scale, places):
    """The parts in `show` on the board, two rows at each side: each stands on light and on dark."""
    wide, high = cells.get('board') or (8, 8)
    whole = Image.open(Path(folder) / skin['parts']['board']['file']).convert('RGBA').resize((round(wide * scale), round(high * scale)), Image.LANCZOS)
    cols, rows = places or (max(1, int(wide + 0.01)), max(1, int(high + 0.01)))
    show = [name for name in skin.get('show', []) if name in skin['parts'] and name != 'board' and skin['parts'][name]['file'].endswith('.webp')]
    for row in range(rows):
        if not show or (rows > 4 and 2 <= row < rows - 2):
            continue
        for col in range(cols):
            name = show[col % len(show)]
            image = Image.open(Path(folder) / skin['parts'][name]['file']).convert('RGBA')
            w, h = cells.get(name) or [side / 192 for side in image.size]
            image = image.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.LANCZOS)
            # What is taller than its cell stands with its foot in it.
            x, y = (wide - cols) / 2 + col + (1 - w) / 2, (high - rows) / 2 + row + (1 - h if h > 1 else (1 - h) / 2)
            whole.alpha_composite(image, (max(0, round(x * scale)), max(0, round(y * scale))))
    return whole


def proof(folder, path, cells=None, table=None, places=None):
    """Every part of a skin on its table, 45 and 90 points to a cell, and then those in
    `show` on its `board`. Look at it."""
    skin = json.loads((Path(folder) / 'skin.json').read_text())
    ground = table or skin.get('colors', {}).get('table', '#20352c')
    sheet, x, y, high = Image.new('RGB', (1400, 6000), ground), 10, 10, 0
    for scale in (45, 90):
        for name, part in skin['parts'].items():
            file = Path(folder) / part['file']
            if file.suffix != '.webp' or not file.exists():
                continue
            image = Image.open(file).convert('RGBA')
            size = (cells or {}).get(name) or [side / 192 for side in image.size]
            w, h = (max(1, round(side * scale)) for side in size)
            if w > 1380:
                w, h = 1380, round(h * 1380 / w)
            if x + w > 1390:
                x, y, high = 10, y + high + 10, 0
            image = image.resize((w, h), Image.LANCZOS)
            sheet.paste(image, (x, y), image)
            x, high = x + w + 10, max(high, h)
        x, y, high = 10, y + high + 24, 0
    board = skin['parts'].get('board')
    if board and (Path(folder) / board['file']).suffix == '.webp':
        for scale in (45, 90):
            done = _set_out(folder, skin, cells or {}, scale, places)
            if done.width > 1380:
                done = done.resize((1380, round(done.height * 1380 / done.width)), Image.LANCZOS)
            if x + done.width > 1390:
                x, y, high = 10, y + high + 10, 0
            sheet.paste(done, (x, y), done)
            x, high = x + done.width + 10, max(high, done.height)
        y += high + 24
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    sheet.crop((0, 0, 1400, min(6000, y))).save(path)
    print(path, flush=True)
