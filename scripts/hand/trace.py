# The hand the globe comes to rest in at the end of the landing's story (see src/lib/pixelHand.ts),
# taken dot for dot from the reference the team gave, scripts/hand/reference.png: a hand holding a
# glowing ball, white dots on black, in a 4 x 4 ordered dither.
#
# The reference is a picture of 478 x 273 dots enlarged a little over 1.5 times and saved as a JPEG,
# so its dots have soft edges. This reads each dot back off it, works out the tone each dot stood
# for, and writes the tones out, so that drawing them again in the same dither gives the reference's
# own dots back, and drawing them dimmer brings the light up as the reference's would. The globe
# takes the ball's place, the whole glowing ball: none of the ball's own dots are kept.
#
# Writes src/assets/hand/hand.png, one pixel per dot: red is the hand's tone, green the tone of the
# light in the air round the ball (its rays, the spray and the stars), blue where the hand is. Under
# the hand, green is the air filled in from round it, so a finger that moves shows what's behind it.
#
# And src/assets/hand/bones.png, the same size: which part each dot of the hand is, in red, 50 for
# the thumb, 100 the index finger, 150 the middle finger and 200 the ring finger, each the whole of
# the part; and in green how much of its part's turn it takes, all of it but near the seam where the
# part grows out of the palm. Every other dot of the hand is the palm and the heel, which stay where
# they are. Under the ball's edge, the fingers are carried on a little, so a finger that turns out
# from under the globe shows more of itself.
#
# Above the reference's own top edge it adds PAD rows of the air carried on out from the ball,
# fading, for screens taller than the picture. It prints the numbers HAND_ART and HAND_BONES take.
#
# Needs Python 3 with numpy and Pillow. From the repository's root:
#   python3 scripts/hand/trace.py
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
REFERENCE = HERE / 'reference.png'
OUT = HERE.parent.parent / 'src' / 'assets' / 'hand' / 'hand.png'
RIG = OUT.with_name('bones.png')

# The dots' grid in the reference, in its px: across and down a dot, and where the first starts.
# Found by searching scale and offset for the dots that come out nearest pure black and white; the
# 4 x 4 lattice's Fourier peaks agree (a cell is 6.14 px).
GRID = (1.5345, 1.534, 1.198, 1.007)
# The dither: the usual 4 x 4 matrix, a row out of step with the dots' grid.
BAYER = np.array([0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]).reshape(4, 4)
PHASE = (0, 1)  # (across, down) added to a dot's place before reading the matrix

# The ball, the whole of it, glow and all: its middle and radius in the reference's px. Found by
# walking out from its middle in 120 directions, blurred a little, to where it first stays dark,
# and fitting a circle to those edges, leaving out the ones that run into the dark markings on its
# face or out along a ray, then again from the circle's middle until it held.
BALL = (303.3, 192.5, 88.7)

# The hand's outline in the reference's px, traced by eye at 5x over its dots: the index finger out
# to the left, the fingers round the ball's left side, across inside the ball, along the top of the
# palm's dark hollow, up the thumb's lit edge and round it, round the heel of the palm and back under
# the curled fingers, the lit edge of the lowest one with them. Where it runs inside the ball, the
# ball cuts it.
HAND = [
    (166, 224), (174, 216), (200, 212), (214, 206), (222, 178), (245, 165), (270, 178),
    (374, 180), (369, 245),
    (385, 250), (440, 248),
    (436, 244), (429, 236), (422, 222), (419, 204), (420, 186), (425, 170), (433, 158), (444, 151), (458, 149), (470, 152),
    (482, 160), (500, 175), (520, 195),
    (540, 225), (556, 255), (566, 290), (566, 325), (556, 348), (530, 358), (480, 358), (430, 352),
    (395, 348), (370, 342), (352, 330), (340, 312),
    (330, 325), (318, 330), (305, 318), (296, 323), (282, 325), (268, 331), (257, 331), (249, 326), (242, 318),
    (236, 308), (230, 298), (224, 286), (218, 274), (212, 262), (205, 252),
    (182, 240), (168, 230),
]

# The parts of the hand that move, in the reference's px, traced by eye at 5x over its dots: each
# one's outline, the whole of it, its dark side too; the joint it bends at; its tip; and the seam
# where it grows out of the palm, if it does outside the ball: for the thumb, along its foot and up
# its inner edge to where the palm's dark hollow begins. The thumb stands up on the right,
# bending where it meets the heel of the hand; the index finger reaches out under the ball's left
# side from the knuckle under the ball; the curled fingers lie along its lower left: the middle
# finger, the lit line from under the index finger's root down to the hand's lower edge, and the
# ring finger, the lit knuckle on its right under the ball, growing out of the palm. The dark gap
# between those two is where they part. Where two overlap, the index finger is in front, then the
# middle finger, then the ring finger.
BONES = [
    ('thumb', [(410, 140), (445, 138), (478, 143), (508, 163), (538, 193), (568, 233), (588, 278), (594, 300),
               (545, 298), (505, 295), (470, 293), (464, 284), (459, 272), (454, 260), (447, 248), (440, 238), (414, 230)],
     (505, 305), (447, 155), [(461, 276), (464, 284), (470, 293), (505, 295), (545, 298), (594, 300)]),
    ('index', [(152, 204), (200, 197), (236, 199), (264, 214), (288, 240), (294, 262), (262, 262), (240, 258), (220, 254),
               (203, 250), (182, 244), (160, 237), (150, 222)],
     (300, 262), (168, 224), None),
    ('middle', [(203, 250), (220, 254), (240, 258), (245, 259), (257, 285), (266, 310), (272, 338), (262, 337), (246, 330),
                (234, 312), (220, 290), (208, 270), (198, 256)],
     (278, 350), (213, 258), None),
    ('ring', [(244, 259), (262, 262), (300, 270), (318, 292), (322, 318), (312, 336), (290, 338), (271, 338), (265, 310),
              (256, 285)],
     (330, 335), (272, 276), [(318, 292), (322, 318), (312, 336)]),
]
# The parts back to front, as they're laid over each other.
BACK_TO_FRONT = (0, 3, 2, 1)
# How far from its seam a part takes the whole of its turn, in dots. Nearer, it turns less, so it
# bends out of the palm and doesn't tear from it; past that it turns whole, its dots as they are.
HINGE = 10
# How far under the ball's edge the fingers that go under it are carried on, in dots: each dot there
# the tone of the finger a little further along it, out past the edge, in the dither. So a finger
# that turns out from under the globe shows more of itself, not the edge it was cut at. The
# reference has no dots of its own there, the ball's being over them, so these are the only ones
# the hand has that it doesn't give.
UNDER = 10

# Rows of air added above the picture, a whole number of cells; how far, in dots, the light carried
# out of the top fades over.
PAD = 120
FADE = 40


def dots(ref):
    """Each dot's value off the reference: its middle and four quarter points, read between px."""
    sx, sy, px, py = GRID
    H, W = ref.shape
    w = int((W - px) / sx)
    h = int((H - py) / sy)
    J, I = np.mgrid[0:h, 0:w]
    cx = px + (I + 0.5) * sx
    cy = py + (J + 0.5) * sy

    def at(x, y):
        x = np.clip(x, 0, W - 1.001)
        y = np.clip(y, 0, H - 1.001)
        x0, y0 = x.astype(int), y.astype(int)
        fx, fy = x - x0, y - y0
        return (ref[y0, x0] * (1 - fx) * (1 - fy) + ref[y0, x0 + 1] * fx * (1 - fy)
                + ref[y0 + 1, x0] * (1 - fx) * fy + ref[y0 + 1, x0 + 1] * fx * fy)

    q = sx / 4
    return (2 * at(cx, cy) + at(cx - q, cy - q) + at(cx + q, cy - q) + at(cx - q, cy + q) + at(cx + q, cy + q)) / 6


def thresholds(h, w, phase=PHASE):
    J, I = np.mgrid[0:h, 0:w]
    return (BAYER[(J + phase[1]) % 4, (I + phase[0]) % 4] + 0.5) / 16


def cells(bits):
    """Each dot's tone: the share lit in the 4 x 4 cells that hold it, averaged; each cell holds the
    whole matrix once, so a flat tone comes back exactly."""
    h, w = bits.shape
    p = np.pad(bits.astype(float), 4, mode='edge')
    ii = np.zeros((p.shape[0] + 1, p.shape[1] + 1))
    ii[1:, 1:] = p.cumsum(0).cumsum(1)
    out = np.zeros((h, w))
    rows = np.arange(h)[:, None] + 4
    cols = np.arange(w)[None, :] + 4
    for oy in range(-3, 1):
        for ox in range(-3, 1):
            y0, x0 = rows + oy, cols + ox
            out += (ii[y0 + 4, x0 + 4] - ii[y0, x0 + 4] - ii[y0 + 4, x0] + ii[y0, x0]) / 16
    return out / 16


def keep(tone, bits, need):
    """The tone as a byte, moved only as far as makes the dither give back each dot as it was."""
    t = np.round(tone * 255)
    edge = np.floor(need * 255)
    t = np.where(bits & (t <= edge), edge + 1, t)
    t = np.where(~bits & (t > edge), edge, t)
    return t.astype(np.uint8)


def blur(a, sigma):
    """A gaussian blur, one way and then the other, the edges held."""
    k = np.exp(-0.5 * (np.arange(-int(3 * sigma), int(3 * sigma) + 1) / sigma) ** 2)
    k /= k.sum()
    n = len(k) // 2
    a = np.pad(a, n, mode='edge')
    a = np.apply_along_axis(lambda r: np.convolve(r, k, mode='valid'), 1, a)
    return np.apply_along_axis(lambda c: np.convolve(c, k, mode='valid'), 0, a)


def inside(poly, h, w):
    m = Image.new('L', (w, h), 0)
    ImageDraw.Draw(m).polygon(poly, fill=255)
    return np.asarray(m) > 127


def main():
    ref = np.asarray(Image.open(REFERENCE).convert('L')).astype(float) / 255
    sx, sy, px, py = GRID
    v = dots(ref)
    bits = v > 0.5
    h, w = bits.shape
    need = thresholds(h, w)
    tone = keep(cells(bits), bits, need)
    back = tone.astype(float) / 255 > need
    clear = (v < 0.2) | (v > 0.8)
    print(f'dots {w} x {h}; {np.mean(~clear):.3f} of them unclear in the reference; '
          f'the matrix explains {np.mean((cells(bits) > need) == bits):.3f} of them as a smooth tone; '
          f'given back exactly: {np.array_equal(back, bits)}')

    # The ball and the hand on the dots' grid: a dot is [i, i + 1) across, so a point x px is at (x - px) / sx.
    bx, by, br = (BALL[0] - px) / sx, (BALL[1] - py) / sy, BALL[2] / ((sx + sy) / 2)
    J, I = np.mgrid[0:h, 0:w]
    ball = (I + 0.5 - bx) ** 2 + (J + 0.5 - by) ** 2 <= br * br
    hand = inside([((x - px) / sx, (y - py) / sy) for x, y in HAND], h, w) & ~ball
    air = ~hand & ~ball
    # The globe covers whole cells, so a cell at its edge can fall just inside the ball and not be
    # covered. There, none of the ball: the light just past its edge, carried in, so the light
    # meets the globe's cells with no gap. Each dot inside takes the tone two dots out past the
    # edge, straight out from the middle.
    Jb, Ib = np.nonzero(ball)
    dx, dy = Ib + 0.5 - bx, Jb + 0.5 - by
    reach = (br + 2) / np.maximum(np.hypot(dx, dy), 1e-6)
    ox = np.clip(np.round(bx + dx * reach - 0.5).astype(int), 0, w - 1)
    oy = np.clip(np.round(by + dy * reach - 0.5).astype(int), 0, h - 1)
    edge = np.where(air[oy, ox], cells(bits)[oy, ox], 0)
    rim = np.zeros((h, w), np.uint8)
    rim[Jb, Ib] = np.round(edge * 255).astype(np.uint8)

    # Above the top edge, the air carried straight on out from the ball's middle, fading.
    top = np.where(air, tone, 0).astype(float)[:6].mean(0)
    top = np.convolve(np.pad(top, 2, mode='edge'), np.ones(5) / 5, mode='valid')
    J2, I2 = np.mgrid[-PAD:0, 0:w]
    x0 = bx + (I2 + 0.5 - bx) * by / (by - (J2 + 0.5))
    d0 = np.hypot(x0 - bx, by)
    d = np.hypot(I2 + 0.5 - bx, J2 + 0.5 - by)
    carried_out = np.interp(x0, np.arange(w) + 0.5, top, left=0, right=0) * np.exp(-(d - d0) / FADE)

    # Which part each dot of the hand is: -1 the palm, else the part's number; the index finger over
    # the middle finger over the ring finger over the thumb.
    shape = lambda pts: inside([((x - px) / sx, (y - py) / sy) for x, y in pts], h, w)
    owner = np.full((h, w), -1)
    for b in BACK_TO_FRONT:
        owner[shape(BONES[b][1])] = b

    # Under the ball's edge, the fingers carried on: each dot there the finger's tone a little way on
    # along it, whichever way along it first comes out past the edge; the tone of the hand's own
    # dots round there, none of the ball's glow, so the dither draws it as evenly as the finger's.
    depth = br - np.hypot(I + 0.5 - bx, J + 0.5 - by)
    outline = shape(HAND)
    smooth = cells(bits & hand) / np.maximum(cells(hand), 1e-6)
    tone_under = np.zeros((h, w), np.uint8)
    carried = np.zeros((h, w), bool)
    for b in (1, 2, 3):
        _, _, (jx, jy), (tx, ty), _ = BONES[b]
        ux, uy = (tx - jx) / sx, (ty - jy) / sy
        n = np.hypot(ux, uy)
        ys, xs = np.nonzero(ball & outline & (owner == b) & (depth <= UNDER))
        best = np.full(len(xs), np.inf)
        fy, fx = np.zeros(len(xs), int), np.zeros(len(xs), int)
        for dx, dy in ((ux / n, uy / n), (-ux / n, -uy / n)):
            done = np.zeros(len(xs), bool)
            for k in range(1, 160):
                mx = np.clip(np.round(xs + dx * k).astype(int), 0, w - 1)
                my = np.clip(np.round(ys + dy * k).astype(int), 0, h - 1)
                out = ~done & (depth[my, mx] < -2.5)
                good = out & hand[my, mx] & (owner[my, mx] == b) & (k < best)
                best[good] = k
                fx[good], fy[good] = mx[good], my[good]
                done |= out
        ok = np.isfinite(best)
        ys, xs, fy, fx = ys[ok], xs[ok], fy[ok], fx[ok]
        carried[ys, xs] = True
        tone_under[ys, xs] = np.round(np.clip(smooth[fy, fx], 0, 1) * 255)
    held = hand | carried

    picture = np.zeros((PAD + h, w, 4), np.uint8)
    picture[..., 3] = 255
    picture[PAD:, :, 0] = np.where(hand, tone, tone_under)
    # Under the hand, the air round it carried in: each dot the air's tone near it, weighed by
    # nearness, so a finger that moves aside shows the glow or the dark that was round it.
    near = blur(np.where(air, cells(bits), 0), 4) / np.maximum(blur(air.astype(float), 4), 1e-3)
    under = np.where(blur(air.astype(float), 4) > 0.02, near, 0)
    picture[PAD:, :, 1] = np.where(air, tone, np.where(hand, np.round(np.clip(under, 0, 1) * 255), rim))
    picture[PAD:, :, 2] = np.where(held, 255, 0)
    picture[:PAD, :, 1] = np.clip(np.round(carried_out), 0, 255).astype(np.uint8)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(picture, 'RGBA').save(OUT, optimize=True)
    # Drawn at full light, the hand where it is and the air elsewhere, it's the reference's dots.
    drawn = np.where(held, picture[PAD:, :, 0], picture[PAD:, :, 1]).astype(float) / 255 > need
    print(f'drawn back off the ball exactly: {np.array_equal(drawn[~ball], bits[~ball])}')

    # Each part's dots and how much of its turn each takes: all of it, but less near its seam.
    rig = np.zeros((PAD + h, w, 3), np.uint8)
    for b, (name, _, _, _, seam) in enumerate(BONES):
        mine = held & (owner == b)
        take = np.ones((h, w))
        if seam:
            d = np.full((h, w), np.inf)
            pts = [((x - px) / sx, (y - py) / sy) for x, y in seam]
            for (ax, ay), (cx, cy) in zip(pts, pts[1:]):
                ex, ey = cx - ax, cy - ay
                t = np.clip(((I + 0.5 - ax) * ex + (J + 0.5 - ay) * ey) / (ex * ex + ey * ey), 0, 1)
                d = np.minimum(d, np.hypot(I + 0.5 - ax - t * ex, J + 0.5 - ay - t * ey))
            t = np.clip(d / HINGE, 0, 1)
            take = t * t * (3 - 2 * t)
        rig[PAD:, :, 0][mine] = 50 * (b + 1)
        rig[PAD:, :, 1][mine] = np.round(np.maximum(take, 1 / 255) * 255)[mine]
        print(f'{name}: {mine.sum()} dots, {(carried & mine).sum()} of them carried under the ball, '
              f'{(mine & (take < 1)).sum()} bending at the seam')
    Image.fromarray(rig, 'RGB').save(RIG, optimize=True)

    # The hand with the globe in it, the box the screen has to hold.
    ys, xs = np.nonzero(hand | ball)
    lit = bits & air & ((I < 60) | (I > w - 60))
    print('wrote', OUT.relative_to(HERE.parent.parent), f'{OUT.stat().st_size} bytes')
    print(f"HAND_ART: width {w}, height {PAD + h}, pad {PAD}, phase {{ x: {PHASE[0]}, y: {(PHASE[1] + PAD) % 4} }}, "
          f"ball {{ x: {bx:.2f}, y: {by:.2f}, r: {br:.2f} }}, hand {{ left: {xs.min()}, top: {ys.min()}, right: {xs.max() + 1}, bottom: {ys.max() + 1} }}")
    print(f'stars at the sides: {lit.sum() / ((I < 60) | (I > w - 60)).sum():.4f} of dots lit')
    print('wrote', RIG.relative_to(HERE.parent.parent), f'{RIG.stat().st_size} bytes')
    dot = lambda x, y: f'{{ x: {(x - px) / sx:.1f}, y: {(y - py) / sy:.1f} }}'
    print('HAND_BONES:')
    for name, _, joint, tip, _ in BONES:
        print(f"  {{ name: '{name}', joint: {dot(*joint)}, tip: {dot(*tip)} }},")


if __name__ == '__main__':
    sys.exit(main())
