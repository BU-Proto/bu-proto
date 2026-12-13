# The hand the globe comes to rest in at the end of the landing's story (see src/lib/pixelHand.ts):
# a right hand cupped round a ball, modelled as signed distances, raymarched and lit from the ball
# and by a key light from beyond it. It's our own, posed after a reference the team gave and fitted to it by
# overlay: the ball held up on the curled fingers, the index finger reaching out past it, the palm
# open beside it and the thumb standing up beyond, the arm running off down and to the right.
#
# Writes src/assets/hand/hand.webp, 1000 × 1000, the ball 100 px across its radius at (250, 230):
# red is the ball's light, green the key light, blue where the hand is in front of the ball, alpha the
# hand's shape. The arm runs off the picture's right edge, and only that edge. It prints how far the
# hand, not counting the arm, reaches from the ball, in its radii, for HAND_ART.
#
# Needs Python 3 with numpy and Pillow. From the repository's root:
#   python3 scripts/hand/render.py
#
# Units are cm. Hand space: x along the fingers, z out of the palm, y toward the little finger.
import json, sys
import numpy as np
from PIL import Image

def unit(v):
    v = np.asarray(v, float)
    return v / np.linalg.norm(v)

def rot(axis, deg):
    x, y, z = unit(axis)
    a = np.radians(deg)
    c, s, C = np.cos(a), np.sin(a), 1 - np.cos(a)
    return np.array([[c + x*x*C, x*y*C - z*s, x*z*C + y*s],
                     [y*x*C + z*s, c + y*y*C, y*z*C - x*s],
                     [z*x*C - y*s, z*y*C + x*s, c + z*z*C]])

POSE = {
    'orb': [7.0, -0.5, 5.6],
    'orb_r': 2.8,
    'fingers': {
        'index': {"base": [4.5, -2.6, 0.15], "len": [4.4, 2.7, 2.2], "r": [1.04, 0.92, 0.82, 0.7], "spread": -18, "curl": [2, 16, 12]},
        'middle': {"base": [4.7, -0.85, 0.2], "len": [4.7, 3.0, 2.35], "r": [1.06, 0.94, 0.84, 0.72], "spread": -3, "curl": [14, 26, 18]},
        'ring': {"base": [4.4, 0.95, 0.15], "len": [4.4, 2.85, 2.25], "r": [1.0, 0.89, 0.8, 0.68], "spread": 6, "curl": [20, 30, 20]},
        'pinky': {"base": [3.8, 2.6, 0.05], "len": [3.6, 2.2, 1.95], "r": [0.9, 0.8, 0.71, 0.6], "spread": 16, "curl": [24, 34, 22]},
    },
    'thumb': {"base": [-3.5, -2.7, -0.1], "dirs": [[0.35, -0.72, 0.6], [0.2, -0.3, 0.93], [0.4, -0.05, 0.92]], "len": [3.9, 2.6, 2.3], "r": [1.5, 1.24, 1.08, 0.82]},
    'palm': {"centre": [0.3, 0.0, -0.1], "half": [4.5, 3.9, 0.95], "round": 1.0, "cup": 0.05},
    'wrist': {"from": [-4.0, 0.1, -0.3], "length": 40.0, "bend": 28.0, "r": [2.9, 5.3], "squash": 0.72},
    'world': {"fingers": [-0.8, 0.3, 0.2], "palm": [-0.2, 0.6, 0.75]},
    'camera': {"distance": 58.0, "fov": 26.0, "height": 15.0, "look": [2.5, -4.5, 0.0]},
    'blend': 0.7,
}

def chain(base, dirs, lens, radii):
    """Bones as tapered capsules from a base along unit directions."""
    bones, p = [], np.asarray(base, float)
    for i, (d, l) in enumerate(zip(dirs, lens)):
        q = p + unit(d) * l
        bones.append((p, q, radii[i], radii[i + 1]))
        p = q
    return bones

def finger_bones(f):
    turn = rot([0, 0, 1], f['spread'])
    d, side = turn @ np.array([1.0, 0, 0]), turn @ np.array([0, 1.0, 0])
    dirs = []
    for c in f['curl']:
        # Curl toward the palm side (+z): about the finger's side axis.
        d = rot(side, -c) @ d
        dirs.append(d)
    return chain(f['base'], dirs, f['len'], f['r'])

def bones_of(pose):
    bones = []
    for f in pose['fingers'].values():
        bones += finger_bones(f)
    t = pose['thumb']
    bones += chain(t['base'], t['dirs'], t['len'], t['r'])
    return bones

def capsule(P, a, b, ra, rb):
    pa, ba = P - a, b - a
    h = np.clip((pa @ ba) / (ba @ ba), 0, 1)
    return np.linalg.norm(pa - h[:, None] * ba, axis=1) - (ra + (rb - ra) * h)

def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)

def ellipsoid(P, c, r):
    q = (P - c) / r
    k0 = np.linalg.norm(q, axis=1)
    k1 = np.linalg.norm(q / r, axis=1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-9)

def rbox(P, c, half, rr):
    q = np.abs(P - c) - (np.asarray(half) - rr)
    return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(axis=1), 0) - rr

def hand_sdf(P, pose, bones):
    pm = pose['palm']
    Q = P.copy()
    # The palm cups: its sides rise.
    Q[:, 2] -= pm['cup'] * (Q[:, 1] - pm['centre'][1]) ** 2
    d = rbox(Q, np.array(pm['centre']), pm['half'], pm['round'])
    k = pose['blend']
    # The heel of the thumb and of the little finger.
    d = smin(d, ellipsoid(Q, np.array([-1.6, -2.2, 0.55]), np.array([2.9, 1.7, 1.25])), k)
    d = smin(d, ellipsoid(Q, np.array([-1.9, 2.5, 0.35]), np.array([2.8, 1.3, 1.05])), k)
    w = pose['wrist']
    a = np.array(w['from'], float)
    bend = np.radians(w['bend'])
    b = a + w['length'] * np.array([-np.cos(bend), 0.0, -np.sin(bend)])
    # Flattened across the palm's thickness, as a wrist is.
    S = P.copy()
    S[:, 2] = a[2] + (S[:, 2] - a[2]) / w['squash']
    d = smin(d, capsule(S, a, b * [1, 1, 1] + [0, 0, (b[2] - a[2]) * (1 / w['squash'] - 1)], w['r'][0], w['r'][1]) * w['squash'], 1.3)
    for i, (a, b, ra, rb) in enumerate(bones):
        d = smin(d, capsule(P, a, b, ra, rb), 0.45 if i % 3 else k)
    return d

def world_frame(pose):
    x = unit(pose['world']['fingers'])
    z = unit(pose['world']['palm'])
    z = unit(z - x * (z @ x))
    y = np.cross(z, x)
    return np.stack([x, y, z], axis=1)  # columns: hand axes in the world

def render(pose, W, H, focal_px=None, principal=None):
    bones = bones_of(pose)
    R = world_frame(pose)
    orb = np.array(pose['orb'])
    # World to hand: p_hand = R^T (p_world) + orb (the ball sits at the world's origin).
    cam = pose['camera']
    eye = np.array([0.0, cam['height'], cam['distance']])
    look = np.array(cam['look'], float)
    fwd = unit(look - eye)
    right = unit(np.cross(fwd, [0, 1.0, 0]))
    up = np.cross(right, fwd)
    f = 1 / np.tan(np.radians(cam['fov']) / 2)
    # Pixels to the image plane: by default the frame's middle and its half height at the fov.
    fp = focal_px if focal_px else f * (H / 2)
    px0, py0 = principal if principal else (W / 2, H / 2)
    ys, xs = np.mgrid[0:H, 0:W]
    u = (xs + 0.5 - px0) / fp * f
    v = -(ys + 0.5 - py0) / fp * f
    D = (fwd[None, :] * f + u.reshape(-1, 1) * right + v.reshape(-1, 1) * up)
    D /= np.linalg.norm(D, axis=1, keepdims=True)
    O = np.broadcast_to(eye, D.shape)
    # Into hand space.
    Oh = O @ R + orb
    Dh = D @ R
    n = len(Dh)
    t = np.full(n, 30.0)
    hit = np.zeros(n, bool)
    live = np.ones(n, bool)
    for _ in range(160):
        idx = np.nonzero(live)[0]
        if not len(idx):
            break
        P = Oh[idx] + Dh[idx] * t[idx, None]
        d = hand_sdf(P, pose, bones)
        t[idx] += d * 0.85
        done = d < 0.01
        hit[idx[done]] = True
        live[idx[done | (t[idx] > 110)]] = False
    # Where the ray meets the ball, if it does.
    oc = Oh - orb
    b = np.einsum('ij,ij->i', oc, Dh)
    c = np.einsum('ij,ij->i', oc, oc) - pose['orb_r'] ** 2
    disc = b * b - c
    t_orb = np.where(disc > 0, -b - np.sqrt(np.maximum(disc, 0)), np.inf)
    idx = np.nonzero(hit)[0]
    P = Oh[idx] + Dh[idx] * t[idx, None]
    e = 0.004
    N = np.stack([hand_sdf(P + [e, 0, 0], pose, bones) - hand_sdf(P - [e, 0, 0], pose, bones),
                  hand_sdf(P + [0, e, 0], pose, bones) - hand_sdf(P - [0, e, 0], pose, bones),
                  hand_sdf(P + [0, 0, e], pose, bones) - hand_sdf(P - [0, 0, e], pose, bones)], axis=1)
    N /= np.linalg.norm(N, axis=1, keepdims=True)
    # The ball's light: a sphere light, wrapped a little as skin lets light through.
    L = orb - P
    dist = np.linalg.norm(L, axis=1)
    L /= dist[:, None]
    rr = pose['orb_r']
    ndl = np.einsum('ij,ij->i', N, L)
    wrap = 0.35
    lam = np.clip((ndl + wrap) / (1 + wrap), 0, 1)
    fall = (rr / np.maximum(dist, rr)) ** 2
    # Soft shadow toward the ball's near side.
    sh = np.ones(len(idx))
    s = np.full(len(idx), 0.08)
    reach = np.maximum(dist - rr, 0.05)
    Ps = P + N * 0.03
    for _ in range(40):
        go = s < reach
        if not go.any():
            break
        Q = Ps[go] + L[go] * s[go, None]
        d = hand_sdf(Q, pose, bones)
        sh[go] = np.minimum(sh[go], np.clip(6 * d / s[go], 0, 1))
        s[go] += np.clip(d, 0.04, 0.6)
    light = lam * fall * (0.25 + 0.75 * sh)
    # A rim from behind and above, faint, so the far edge of the hand reads on the dark.
    V = -Dh[idx]
    rim = np.clip(1 - np.einsum('ij,ij->i', N, V), 0, 1) ** 3 * 0.12
    # The key: a light from up and to the left of the ball and in front, where the reference's glow
    # is, so the finger nearest it and the thumb's face toward it catch it, and the ball's shadow
    # falls across the open palm beside it, as the reference's dark hollow. Shadowed by the ball,
    # with a soft edge, and by the hand itself; and dying away along the arm from the wrist, so the
    # arm goes into the dark as the reference's does.
    key = pose.get('key', {'at': [-0.45, 0.55, 0.7], 'arm': 3.0})
    Lk = R.T @ unit(key['at'])
    fill = np.clip((N @ Lk + 0.2) / 1.2, 0, 1)
    oc = P - orb
    along = oc @ Lk
    miss = np.sqrt(np.maximum(np.einsum('ij,ij->i', oc, oc) - along ** 2, 0))
    fill *= np.where(along < 0, np.clip((miss - rr) / (0.35 * rr), 0, 1), 1)
    sk = np.ones(len(idx))
    s = np.full(len(idx), 0.08)
    for _ in range(48):
        go = (s < 30) & (sk > 0.01)
        if not go.any():
            break
        Q = Ps[go] + Lk[None, :] * s[go, None]
        d = hand_sdf(Q, pose, bones)
        sk[go] = np.minimum(sk[go], np.clip(8 * d / s[go], 0, 1))
        s[go] += np.clip(d, 0.05, 0.8)
    fill *= sk * np.exp(np.minimum(P[:, 0] - pose['wrist']['from'][0], 0) / key['arm'])
    out = np.zeros(n)
    out[idx] = light + rim
    fill_out = np.zeros(n)
    fill_out[idx] = fill
    front = np.zeros(n, bool)
    front[idx] = t[idx] < t_orb[idx]
    orb_seen = np.isfinite(t_orb)
    depth = np.full(n, np.inf)
    depth[idx] = t[idx]
    # Where the ball's centre and rim land on the image.
    to = -eye
    zc = to @ fwd
    cx = (to @ right) / zc * fp + px0
    cy = -(to @ up) / zc * fp + py0
    rpx = rr / np.sqrt(max(zc * zc - rr * rr, 1e-9)) * fp
    return {'light': out.reshape(H, W), 'fill': fill_out.reshape(H, W), 'hit': hit.reshape(H, W), 'front': front.reshape(H, W),
            'orb_seen': orb_seen.reshape(H, W), 'orb': [float(cx), float(cy), float(rpx)]}

def picture(pose, radius=100, size=(1000, 1000), ball=(250, 230)):
    """The page's picture: the ball `radius` px across at `ball`, in a frame of `size` px."""
    probe = render(pose, 147, 84)
    cx0, cy0, r0 = probe['orb']
    k = radius / r0
    fp = (1 / np.tan(np.radians(pose['camera']['fov']) / 2)) * 42 * k
    W, H = size
    principal = (ball[0] - (cx0 - 147 / 2) * k, ball[1] - (cy0 - 42) * k)
    r = render(pose, W, H, focal_px=fp, principal=principal)
    # The hand alone, its arm cut back to a stub, for how far it reaches.
    stub = json.loads(json.dumps(pose))
    stub['wrist']['length'] = 0.5
    alone = render(stub, W, H, focal_px=fp, principal=principal)
    rgba = np.zeros((H, W, 4), np.uint8)
    rgba[..., 0] = np.clip(r['light'] / 1.1 * 255, 0, 255).round()
    rgba[..., 1] = np.clip(r['fill'] * 255, 0, 255).round()
    rgba[..., 2] = r['front'] * 255
    rgba[..., 3] = r['hit'] * 255
    ys, xs = np.nonzero(alone['hit'])
    reach = {'left': (ball[0] - xs.min()) / radius, 'top': (ball[1] - ys.min()) / radius,
             'right': (xs.max() - ball[0]) / radius, 'bottom': (ys.max() - ball[1]) / radius}
    # The arm has to be cut by the picture's right edge, the one the page keeps off the screen, and
    # not end inside the picture or leave it by another edge.
    assert r['hit'][:, W - 1].any(), 'the arm ends inside the picture'
    assert not r['hit'][H - 1].any() and not r['hit'][0].any() and not r['hit'][:, 0].any(), 'the hand leaves by another edge'
    return Image.fromarray(rgba, 'RGBA'), r['orb'], reach


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else 'src/assets/hand/hand.webp'
    image, orb, reach = picture(POSE)
    image.save(out, lossless=True, quality=100, method=6)
    print('ball', [round(float(v), 2) for v in orb], 'reach', {k: round(float(v), 2) for k, v in reach.items()})
