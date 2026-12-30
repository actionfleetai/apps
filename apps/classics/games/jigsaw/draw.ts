// Pieces as pictures: each is cut once out of the whole picture, with a round
// edge that catches the light, and kept. Turned pieces are drawn again, so that
// the light always comes from the top left.
import { boundsOf, HIGH, homeOf, pathOf, WIDE, type Cut } from './cut.ts';

/** Points of a piece's picture for each step of the grid. */
const FINE = 0.6;
/** A shadow is soft: a quarter of the points does. */
const SOFT = 0.15;
/** Room round a piece's picture for its line and the edge of its shadow. */
const RIM = 5;

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export class Pieces {
  readonly cut: Cut;
  private whole: HTMLCanvasElement;
  private paths = new Map<number, Path2D>();
  private boxes: Box[];
  private kept = new Map<string, HTMLCanvasElement>();
  private pen = document.createElement('canvas').getContext('2d')!;

  constructor(cut: Cut, picture: CanvasImageSource & { naturalWidth: number; naturalHeight: number }) {
    this.cut = cut;
    this.boxes = Array.from({ length: cut.cols * cut.rows }, (_, piece) => {
      const { left, top, right, bottom } = boundsOf(cut, piece);
      const home = homeOf(cut, piece);
      return { x: left - RIM - home.x, y: top - RIM - home.y, w: right - left + 2 * RIM, h: bottom - top + 2 * RIM };
    });
    // Any photo will do: what does not fit 4 to 3 is cut off evenly.
    this.whole = document.createElement('canvas');
    this.whole.width = WIDE * FINE;
    this.whole.height = HIGH * FINE;
    const [w, h] = [picture.naturalWidth || 4, picture.naturalHeight || 3];
    const k = Math.min(w / WIDE, h / HIGH);
    const ctx = this.whole.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    if (picture.naturalWidth) ctx.drawImage(picture, (w - WIDE * k) / 2, (h - HIGH * k) / 2, WIDE * k, HIGH * k, 0, 0, this.whole.width, this.whole.height);
  }

  private path(piece: number): Path2D {
    let path = this.paths.get(piece);
    if (!path) this.paths.set(piece, (path = new Path2D(pathOf(this.cut, piece))));
    return path;
  }
  /** What a turned piece covers with its knobs, on the grid about the middle of its cell. */
  box(piece: number, turn: number): Box {
    let { x, y, w, h } = this.boxes[piece]!;
    for (let n = 0; n < turn; n++) [x, y, w, h] = [-y - h, x, h, w];
    return { x, y, w, h };
  }
  /** The longest side of any piece. */
  get longest(): number {
    return Math.max(...this.boxes.map((box) => Math.max(box.w, box.h)));
  }
  /** Whether a piece covers this point of the picture. */
  covers(piece: number, x: number, y: number): boolean {
    return this.pen.isPointInPath(this.path(piece), x, y);
  }

  /** Puts the picture of a piece, or of its shadow, on a canvas. */
  put(on: HTMLCanvasElement, piece: number, turn: number, shadow: boolean): void {
    const name = `${piece}/${turn}/${shadow}`;
    let from = this.kept.get(name);
    if (!from) this.kept.set(name, (from = shadow ? this.shadow(piece, turn) : this.piece(piece, turn)));
    on.width = from.width;
    on.height = from.height;
    on.getContext('2d')!.drawImage(from, 0, 0);
  }
  /** A canvas whose zero is the piece's middle, turned as the piece is, in steps of the grid. */
  private fresh(piece: number, turn: number, fine: number): { ctx: CanvasRenderingContext2D; place(): void } {
    const canvas = document.createElement('canvas');
    const { x, y, w, h } = this.box(piece, turn);
    canvas.width = Math.ceil(w * fine);
    canvas.height = Math.ceil(h * fine);
    const ctx = canvas.getContext('2d')!;
    const home = homeOf(this.cut, piece);
    const place = () => {
      ctx.setTransform(1, 0, 0, 1, -x * fine, -y * fine);
      ctx.rotate((turn * Math.PI) / 2);
      ctx.scale(fine, fine);
      ctx.translate(-home.x, -home.y);
    };
    return { ctx, place };
  }
  private piece(piece: number, turn: number): HTMLCanvasElement {
    const { ctx, place } = this.fresh(piece, turn, FINE);
    const path = this.path(piece);
    place();
    ctx.save();
    ctx.clip(path);
    ctx.drawImage(this.whole, 0, 0, WIDE, HIGH);
    // Everything but the piece throws a shadow into it: a light one from the top left, a dark one from below.
    const around = new Path2D();
    around.rect(-WIDE, -HIGH, 3 * WIDE, 3 * HIGH);
    around.addPath(path);
    for (const [at, blur, colour] of [[2.2, 2.5, 'rgb(255 255 255 / 0.5)'], [-2.4, 3, 'rgb(0 0 0 / 0.5)']] as const) {
      ctx.shadowOffsetX = ctx.shadowOffsetY = at;
      ctx.shadowBlur = blur;
      ctx.shadowColor = colour;
      ctx.fill(around, 'evenodd');
    }
    ctx.restore();
    ctx.strokeStyle = 'rgb(20 12 4 / 0.42)';
    ctx.lineWidth = 1.6;
    ctx.stroke(path);
    return ctx.canvas;
  }
  private shadow(piece: number, turn: number): HTMLCanvasElement {
    const { ctx, place } = this.fresh(piece, turn, SOFT);
    place();
    // Only the shadow falls on the canvas: what throws it is far to the left.
    const far = 4000;
    ctx.shadowOffsetX = far;
    ctx.shadowBlur = 5;
    ctx.shadowColor = '#000';
    const back = ctx.getTransform();
    back.e -= far;
    ctx.setTransform(back);
    ctx.fill(this.path(piece));
    return ctx.canvas;
  }
}
