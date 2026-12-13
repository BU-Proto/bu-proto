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
# And src/assets/hand/bones.png, the same size: how much each dot goes with the thumb (red), the
# index finger (green) and the curled fingers (blue) as they bend at their joints, soft at their
# edges so the hand bends and doesn't tear. The palm and the heel of the hand stay where they are. Above the reference's own top edge it adds PAD rows of the air carried on out from the ball,
# fading, for screens taller than the picture. It prints the numbers HAND_ART takes.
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

# The hand's outline in the reference's px, traced by eye at 5x: the index finger out to the left,
# the fingers round the ball's left side, across inside the ball, along the top of the palm's dark
# hollow, up round the thumb, round the heel of the palm and back under the curled fingers. Where
# it runs inside the ball, the ball cuts it.
HAND = [
    (166, 224), (174, 216), (200, 212), (214, 206), (222, 178), (245, 165), (270, 178),
    (374, 180), (369, 245),
    (385, 250), (440, 248),
    (437, 230), (436, 195), (443, 170), (452, 157), (468, 153), (482, 160), (500, 175), (520, 195),
    (540, 225), (556, 255), (566, 290), (566, 325), (556, 348), (530, 358), (480, 358), (430, 352),
    (395, 348), (370, 342), (352, 330), (340, 312),
    (330, 325), (318, 330), (305, 318), (296, 322), (282, 316), (262, 290), (246, 270), (232, 258),
    (205, 247), (182, 240), (168, 230),
]

# The parts of the hand that move, in the reference's px, traced by eye at 3x: each one's outline,
# the joint it bends at, and its tip. The thumb stands up on the right, bending where it meets the
# heel of the hand; the index finger reaches out under the ball's left side from the knuckle
# under the ball; the curled fingers lie along its lower left, from their knuckles at the palm.
BONES = [
    ('thumb', [(422, 148), (455, 146), (475, 165), (495, 195), (515, 228), (535, 258), (522, 285),
               (492, 296), (462, 284), (446, 258), (428, 228), (420, 190)], (505, 305), (447, 155)),
    ('index', [(160, 210), (208, 206), (245, 218), (268, 238), (272, 262), (245, 262), (210, 252),
               (178, 244), (160, 232)], (300, 262), (168, 224)),
    ('fingers', [(200, 250), (232, 252), (268, 262), (305, 272), (318, 300), (312, 332), (288, 338),
                 (262, 325), (238, 300), (214, 276)], (330, 335), (215, 258)),
]
# How soft a part's edge is, in dots: the gaussian's spread. Wider than any part moves, so the
# dots just past a finger's edge go with it.
SOFT = 3.0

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
    carried = np.interp(x0, np.arange(w) + 0.5, top, left=0, right=0) * np.exp(-(d - d0) / FADE)

    picture = np.zeros((PAD + h, w, 4), np.uint8)
    picture[..., 3] = 255
    picture[PAD:, :, 0] = np.where(hand, tone, 0)
    # Under the hand, the air round it carried in: each dot the air's tone near it, weighed by
    # nearness, so a finger that moves aside shows the glow or the dark that was round it.
    near = blur(np.where(air, cells(bits), 0), 4) / np.maximum(blur(air.astype(float), 4), 1e-3)
    under = np.where(blur(air.astype(float), 4) > 0.02, near, 0)
    picture[PAD:, :, 1] = np.where(air, tone, np.where(hand, np.round(np.clip(under, 0, 1) * 255), rim))
    picture[PAD:, :, 2] = np.where(hand, 255, 0)
    picture[:PAD, :, 1] = np.clip(np.round(carried), 0, 255).astype(np.uint8)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(picture, 'RGBA').save(OUT, optimize=True)

    # The moving parts' weights, soft at their edges, never more than one in all.
    weights = np.zeros((h, w, 3))
    for b, (_, poly, _, _) in enumerate(BONES):
        weights[..., b] = blur(inside([((x - px) / sx, (y - py) / sy) for x, y in poly], h, w).astype(float), SOFT)
    total = weights.sum(-1, keepdims=True)
    weights = np.where(total > 1, weights / np.maximum(total, 1e-6), weights)
    rig = np.zeros((PAD + h, w, 3), np.uint8)
    rig[PAD:] = np.round(weights * 255).astype(np.uint8)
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
    for name, _, joint, tip in BONES:
        print(f"  {{ name: '{name}', joint: {dot(*joint)}, tip: {dot(*tip)} }},")


if __name__ == '__main__':
    sys.exit(main())
