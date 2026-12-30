"""初芽 · 合行 01. Offline paired camera + navigation experiment.
Python 3.9+ stdlib, no files required. See 协议.md for the frozen design.
  python -I -B -S -X utf8 run.py            one canonical ASCII JSON line
  python -I -B -S -X utf8 run.py --train    calibration only
  python -I -B -S -X utf8 run.py --web      JS inputs for the offline replay
"""
import base64
import hashlib
import itertools
import json
import sys
import zlib

PROTOCOL = "4552b570c272823d844a98982d3030b49f6d206a6fcaef161ba39d8c187565f5"
BUDGET = 12
PENALTY = 24
TRAIN_SIZE = (224, 224, 64)
TEST_SIZE = (448, 448, 128)
POLICIES = ("memory", "once", "fixed", "select", "oracle")
GRID = [(-1, 0)] + list(itertools.product((0, 50, 100, 200, 400, 800, 1600, 3200), (1, 3)))
# Frozen q + weights from 问路/ask.json. 45 templates each have 256 byte counts.
PACKED = (
    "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"
    "cCw2Icqcra4C+cLIwks9rqkYkktxMwUCmQlBwxakSX6BaKDT5XUO4pK6djlfQUJanATMCGPEIh+GqiHvIyWBlK6Oo5eGAhCh"
    "eNk9//v/fv2xln9e6+DPvq7HvuGLm3x78O93/8y6Pm8v+f92fX5fb6/vJ8anZ+Iaxzeefce51vXBZ66/8tkWv34/0//jYHx9"
    "fPP5c4yslcY+ivF5X81n59747JrWX8/9nfPdm/HpzOt1hmSHV/H1um95jaOzTfEcDHnsAxt/P4vv01zRToU9s22OfJZ4/vVd"
    "2OlOO8W/tIv4C2eJds/2js++y+ee157v0bbHf55xf2mfa/Tp2p6hHJv/PDs4HYXds7320o4lhrZubP39n/Uze+Pn9RG/pj2v"
    "fWH/2/nMVu4/2nS/FZ8/y7NmjCb8ynP8/sLpGQP8/p4/O2S9ZP9k7+I80f/RT9WZOXeHpWpsxtJ3Y7N9W9cP8Vzavvo++6Ef"
    "e+y9P6o/74SP7Zpjb+JxvfDT+VLiNz1zv/gg23Qt7Pk859gEv/m5d1rvUfuqWn+7OGGv/V9x4X7u47TLa8gJW8EBW4PbC9cd"
    "hr/XAUf0tpIzv/sYWl+nrTLWCl5cL1sdlw1kL0dh02SXo+Hfxve1re7xnK1Nc6wk7rsXXNFhruTcAv8NJ4xivtzbca/591Xt"
    "extj/cQ7Y+qvPZ7pqPj/1q5/a3ntSPkrx+qjxuqaYv0ROfgV7S/jyzyX7V9ydWH/vbF/FSvPy655X9jHvjX2wj5Gdt0b2+69"
    "Ha/8MuKNfM6Lh2Jc9blS4jPzcZXXj4sP8vnbvHRku97OfFjG9Vaf9V3Y6n7FdZn/j3L/da65vUb8duaOKi72rcPVX4Pc9sq4"
    "3hosD/Nb4rn1VWgKxn/vw2jTer0t5vCCzy6s3fO5j+8y3uu8Rm2QNUDNFSfWtpJz6jPdS17fIk/cC12wDnTBJ34c/myUe8af"
    "vZp47597Xtx8+ejK6aWfS/7Le7pnXXDsaxX/WRt/j3Rt0qmPy/7l+MsnVV664qeIv++1zd3V2GMv43fr8NzZseKEreKWteSE"
    "+4mH+pkYj/tl/4sntwF2H9d6habtdfq91r8y3//WNt23S2td+a+oC+45roTv89jyzOf6e6M/74122MfS51hvle461h/+fBcY"
    "qfc60HnPW8cZgrNWWxTa/4y9dnzk2YfY49T7RSw/sqZKaW8t64Q910UJvw1HPs71t74m2ON8x0cN32vxn+yX8XmvqLN+qKqT"
    "+txZ2v9V2X+rdGLKMUcXj5/9d+wl9p5lnBc2fZRxEfPc+1HMeyvmGPFBx4GFdq7xOsr/x4hv72O9f1R80nDqXp7/0fYPynr+"
    "Wr/hhOPSoJdu2LP2vb3afXL8q7HHu9b/x74Vtn8UWr/oKZTnrPRYzh0Nn5TaZ1ynHpU+2Ib56ahrygsD79ZWePZV1P+Zw0qs"
    "boX/E9a3XJtEvJU1Tqu/tpM/R/2TWNdevN7Ye+irbWir4yddv3/SVOXPf879R/d1rPnHfE38POv6bF9znXmUee3qnXRcd3RY"
    "f9xebbxVcb5Vmuyoel2Pxv5bzSFVnV3WbmvFIa/c60iadcBfH3PYVvPrpddHNWkfA9+PWn9Ibj/z0gDrmT/uha3ehU4v7XTZ"
    "INrp3db1j3GtX+b6tdB5r65PGPFexU+bVwq+229Vv/T4kLOO9QOmEz7bvP7d+GB/Vlg71qKP1PYac565FXsRTd/7r+S1Vn8m"
    "HbFXWL24ptIKW9oDxt0vrOxjXZP5/f0c16Ell+4tltJ3f/7YE+zs3/UEpabP8fOqYrPsc561fa9rLq1Y9CKq8VkLNrouzlfY"
    "NfWDyvp3LWya6rWyTnmevYVanx/N/ktd0Gqvrv+6jnqAsX7tdNd+9hS62mNrdUPX5zs6TVvWn4++Jn3XPYGj0lS5h1+MLbVR"
    "nWelHqUOTbFzr+J2oOlSnbr1emlv477sq9yGPYQLzwX29yLOu0GPusbbL51/lP2I/ezpJ1sJpz6u2mdQ59da/8TY66wDzjx8"
    "NDrzuLhinFObe6RXqj3P3ulxL2qke5/Lj6YP/fqgWY9hP7vuvR5NT/q6x5I804+nTfZaBx/vQT++7PM1fZKjyt+N/n/X2qm2"
    "/1poz1tf47d3IKN+sPRZP+idT33WvebJMp8fwzuVn+4R1koP5ph6d2NyL3qt+lYd/st+4Ml1jaZ/F31C9q3ejU54t5ywZT4+"
    "2nz+LvTUZYMC/yUHPCudeXzqCe5rf7eS6tLeloOabiswUvQo3w1/7i1XrlX/uarXXw0u65oez98vW0mf59Gcca16/0elCdem"
    "/yFz9FjZr7+v9l5pr+P9xz5Kc+96ZF326Y5qq+5v+pze9buy3Y6rn5s59ijn+3509q+winlkjv9cti/60lX//8rXbU9iq/vZ"
    "e2XPMVb3q88W73Nb3N3q2in5bs+5/3b0NVufK7u8sBW8Vt9nHFUMEyNbZ6tUe/X907XST6I5rh7WsNdW1vnHXu4/jf3zPPPz"
    "0vY5lm81podceGvwfRtqhd/1EMu78qOsAbtahNgp7q5G/cP2vYr39a5EcdcfsbavRU56nPddtz6HDftPOdaFK157e69x+f9V"
    "niHl5X37eBc1yj0f+WB413077yHr3veR1m/vz0a6po215vxH2xP5LjRn/VmjC07fvLbiXvDqt1Z13r4OaqoBr5W924s/s9Yd"
    "3vfftzEuP/pkK96fKDVFn8OPKy81OjudNfcnizz/GPdEqt7qPef+4/Jt3dMb9nrrdzqOkd5YGy35fg77qmtZj+7b57p/L+qh"
    "e/OeUWW/4oz3+l7/9d1qwqZ/Wd2pPpre0aOoM7eCV39z/1D1v9v3PEZ15vN2jPpE3/dbjbvtQ9xugx7qD3eCe/8+0fCe+/0c"
    "xUl9/qb/W9fTj0qDXbmr0EnlHXXW8duFa3LfPwuuTPXAvlU94aPrnZz3Wj+8J3Odi/r3Uefw3CcZ9KH3terr57vmj1z7w53W"
    "PtBPe9vTzlzf2LTVSi1PtL2/q349qr5SxZuDnvpv7t/2MX67+5996/i/1Bcl1x4Dm58+7++Zm7uOxi5lj7zrE+X6qboTXVMu"
    "P3P9o9cKe6W5R/x99mS36/5uX4ueWKW1W+ynPl+lFX7S8cff6OeN71lGdwbbT3PEM9XvuvXvhOW+6KMae3zXPblOvw/q16Tj"
    "j6zfPmHt79z1fejJj7TC+3n674MP9p9sfYv1+rvIY/vWrdXk9U7r1+//rOU7vel9ga4vdfwYl1vX0z8GuvTqbY3uamK/p6jr"
    "Gqw2WNvHd6Pxfavto21bnH5+F2s772rqtV5DXX+9P5p6mGWv/uKrov5/P5v7z0d/t1zeU+/Jrqf971uxz77/3eniNL68v0jv"
    "NrGP8x7dq651vvrNu0FJzxzr72qE/l3M4931Vdbcpyv7NvU76Vf/4/te++X97HtNRU/gqHve+ftXW0O092fVex1NDd3q8qIe"
    "/lwXbtU7Ip900/Hb+qp4b3KE/5Tr311dXsR50VPuOCHp1FO/vlM/4tHcCWxV/RBxufXvYHT1W/G7Cv3vLAxt8vqgRcd9gcF7"
    "6//cftdDbXxQ9D7r93zOOindt5zvn79LrbDV+SfFdPvu2XUfnt//r3N3957fdR+4/9CP3+se6PD+ZP9cM32M5073l+9A3Mb3"
    "rD/Y+thLTdjfs+d6vOWDpqd8NLaqcP5ueyfl72RsjX4ocZXeaRlppc95/Fh/r7fq2mP0nspW6NiftMOW6+CjuPsZ4qHGZYmP"
    "tnca3+XtNW1z11Lkzet3Xbrf1ajjf/ROxW293n0f1DzN+2uVPir5Yq/zUXkv+No//z5F9d5FXYPV9xwlrt6pB9j2T0qsPQob"
    "bmU+aLG6/dW+/9Pw5/mOZp8Tyz7+pxjr+kfj96JG76X+nTuAz9p1nLM6ntg/9HEzBh+99nzn3ml/V7UPeoLvJqbPGvjqf90H"
    "uLzeFaxisMDqMeLRoSbdPtb16wfezf21fcTd3Tsa9bsjqX9ZxnVROxxVvG3Xvai8Q7L1sZpz0DYYf2rid2ureIc7fId2dOdc"
    "3V0Nfr9qcD/16bnh+5X7b+6lynkG2C17Fa+ur1n2+dNdx2/y0qmV1ub9k/z7Znv1e1V1r+yzrvv8/tOor/+j/vnpd/+2TmeU"
    "70Pl97j27ce7mHrN+p2u6g5qgKlKV38X7599l+9ljOx/r99fu7f9/9F7Mc07INW7cutnLZb7UduQ8/D8H//+f3gJPJc="
)
LOCK = "75bb806cc02f6cb46fd35dda2b82136c40bc8028838512182f254231a40d9ecd"


def encode(x):
    return json.dumps(x, sort_keys=True, separators=(",", ":"), ensure_ascii=True)


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def model():
    raw = zlib.decompress(base64.b64decode(PACKED))
    if digest(raw) != LOCK:
        raise ValueError("model payload changed")
    q, weights = json.loads(raw)
    w = base64.b64decode(weights)
    if len(w) != 45*256 or max(w) > 10 or len(q) != 165:
        raise ValueError("model shape")
    return q, w


def maps():
    """Three shortest-distance strata; no model or observed outcomes needed here."""
    left = sum(1 << j for j in range(0, 25, 5))
    right = left << 4
    pools = [[], [], []]
    for w in itertools.combinations(range(1, 24), 7):
        mask = 0x1ffffff ^ sum(1 << x for x in w)
        reached = 1
        for n in range(1, 13):
            new = (reached | ((reached & ~right) << 1) | ((reached & ~left) >> 1)
                   | (reached << 5) | (reached >> 5)) & mask
            if new == reached:
                break
            if new >> 24:
                pools[(n-8)//2].append(w)
                break
            reached = new
    size = list(map(len, pools))
    if size != [149784, 2474, 220]:
        raise ValueError("unexpected census")
    dev, test = [], []
    for pool, n, k in zip(pools, TRAIN_SIZE, TEST_SIZE):
        pool.sort(key=lambda w: hashlib.sha256(b"hexing-01/"+bytes(w)).digest())
        dev.extend(pool[:n])
        test.extend(pool[n:n+k])
    if len(set(dev+test)) != 1536:
        raise ValueError("sample overlap")
    return dev, test, size


# Same glyph geometry as 看路/look.py. The stone class is a possible false alarm.
def glyphs():
    arrow = {(x, y) for x in range(2, 9) for y in range(6, 10)}
    arrow.update((x, y) for x in range(8, 14) for y in range(x-6, 22-x))
    result = []
    for _ in range(4):
        result.append(arrow)
        arrow = {(15-y, x) for x, y in arrow}
    return result


SIGNS = glyphs()
OFFSET = [[(u, v) for u in range(-r, r+1) for v in range(-r, r+1)
           if max(abs(u), abs(v)) == r] for r in (2, 1)]


def camera(mask, x, shot, label, roll):
    """Address each exposure independently of policy order or time of arrival."""
    state = (1 << 31) | (shot << 30) | (x << 25) | mask

    def draw():
        nonlocal state
        state ^= (state << 13) & 0xffffffff
        state ^= state >> 17
        state ^= (state << 5) & 0xffffffff
        return state

    for _ in range(8):
        draw()
    shifts = OFFSET[shot]
    dx, dy = shifts[(draw()*len(shifts)) >> 32]
    low = 12 + ((draw()*34) >> 32)
    high = low + 38 + ((draw()*28) >> 32)
    glyph = SIGNS[label]
    image = bytearray(256)
    for i in range(256):
        u, v = i % 16, i // 16
        lit = (u-dx, v-dy) in glyph
        flip = draw() < 644245094  # floor(0.15 * 2**32)
        value = high if lit != flip else low
        image[(u*16+15-v) if roll else i] = value + ((draw()*25) >> 32) - 12
    return bytes(image)


def classifier(weights):
    """Squared distances identical to 看路; retain the five class scores."""
    bank = []
    for i in range(45):
        w = weights[256*i:256*(i+1)]
        bank.append((sum(v*v for v in w), w))

    def predict(image):
        cut = sum(image) // 256
        lit = [i for i, v in enumerate(image) if v > cut]
        base = len(lit)*100
        all_scores = [base + norm - 20*sum(map(w.__getitem__, lit)) for norm, w in bank]
        return tuple(min(all_scores[i:i+9]) for i in range(0, 45, 9))
    return predict


def make_terrain(w, predict, roll):
    """Environment owns hidden distances, labels and unpurchased exposures."""
    mask = sum(1 << x for x in w)
    out = [tuple(y if 0 <= y <= 24 and abs(y%5-x%5) <= 1 and y not in w else None
                 for y in (x+1, x+5, x-1, x-5)) for x in range(25)]
    queue, dist = [24], {24: 0}
    for x in queue:
        for y in out[x]:
            if y is not None and y not in dist:
                queue.append(y)
                dist[y] = dist[x]+1
    signs = {x: next(a for a, y in enumerate(out[x]) if dist.get(y) == dist[x]-1)
             for x in queue if x != 24}
    shots = {}

    def camera_at(x, shot):
        key = (x, shot)
        if key not in shots:
            pixels = camera(mask, x, shot, signs[x], roll)
            shots[key] = (predict(pixels), digest(pixels))
        return shots[key][0]

    optimum = [0]
    while optimum[-1] != 24:
        x = optimum[-1]
        optimum.append(out[x][signs[x]])
    return out, camera_at, optimum, signs, shots


def memory(q, x, exits, visits):
    actions = [a for a, y in enumerate(exits) if y is not None]
    row = q.get(str(16*x + sum(1 << a for a in actions)), (0, 0, 0, 0))
    return min(actions, key=lambda a: (visits.get(edge(x, exits[a]), 0), -row[a], a))


def edge(x, y):
    return min(x, y)*25 + max(x, y)


def decide(scores, exits, prefix, energy, used, mode, params):
    """No access to pixels from later shots, hidden labels, distances or outcomes."""
    rank = sorted(range(5), key=scores.__getitem__)
    a = rank[0]
    if a == 4 or exits[a] is None or exits[a] in prefix:
        a = None
    if used or energy < 2 or mode == "once":
        return False, a
    if mode == "fixed":
        return True, a
    threshold, reserve = params
    x = prefix[-1]
    slack = energy - (8 - x//5 - x%5)
    gap = scores[rank[1]] - scores[rank[0]]
    return threshold >= 0 and slack >= reserve and (a is None or gap < threshold), a


def walk(q, out, observe, mode, params):
    visits, prefix, seen = {}, [0], []
    used, energy = False, BUDGET
    while prefix[-1] != 24 and energy:
        x = prefix[-1]
        exits = out[x]
        choice = memory(q, x, exits, visits)
        if mode != "memory" and sum(y is not None and y not in prefix for y in exits) >= 2:
            scores = observe(x, 0)
            pay, action = decide(scores, exits, prefix, energy, used, mode, params)
            seen.append((len(prefix)-1, 0, scores.index(min(scores))))
            if pay:
                used = True
                energy -= 1
                scores = observe(x, 1)
                _, action = decide(scores, exits, prefix, energy, True, mode, params)
                seen.append((len(prefix)-1, 1, scores.index(min(scores))))
            if action is not None:
                choice = action
        target = exits[choice]
        k = edge(x, target)
        visits[k] = visits.get(k, 0)+1
        prefix.append(target)
        energy -= 1
    return prefix, seen


def outcome(run):
    path, seen = run
    retakes = sum(s for _, s, _ in seen)
    spent = len(path)-1+retakes
    win = int(path[-1] == 24)
    return win, retakes, spent, spent + PENALTY*(1-win)


def fit(q, predict, dev):
    grid = [[t, r, 0, 0, 0, 0] for t, r in GRID]
    for w in dev:
        out, observe, *_ = make_terrain(w, predict, False)
        for row in grid:
            result = outcome(walk(q, out, observe, "select", row[:2]))
            for j, v in enumerate(result, 2):
                row[j] += v
    best = min(grid, key=lambda v: (v[5], -v[2], v[3], v[0], -v[1]))
    return best[:2], grid


def profile(row, label):
    v = dict(wins=0, retakes=0, energy=0, cost=0, reads=0, errors=0, final_errors=0)
    for run, signs in zip(row, label):
        path, seen = run
        for key, val in zip(("wins", "retakes", "energy", "cost"), outcome(run)):
            v[key] += val
        v["reads"] += len(seen)
        final = {}
        for k, shot, pred in seen:
            final[k] = int(signs[path[k]] != pred)
            v["errors"] += final[k]
        v["final_errors"] += sum(final.values())
    return v


def pair(left, right):
    delta = [int(a[0][-1] == 24) - int(b[0][-1] == 24) for a, b in zip(left, right)]
    both = sum(a[0][-1] == b[0][-1] == 24 for a, b in zip(left, right))
    return dict(gain=delta.count(1), loss=delta.count(-1), both=both, neither=delta.count(0)-both)


def compact(group):
    # A..Y = cell 0..24. The final two numbers are zero-based positions
    # in the fixed/select paths where a second frame was bought; -1 = none.
    paths = ["".join(chr(65+x) for x in path) for path, _ in group]
    return paths + [next((k for k, shot, _ in group[j][1] if shot), -1) for j in (2, 3)]


def proof(w, predict, roll, pair):
    _, _, _, labels, _ = make_terrain(w, predict, roll)
    mask = sum(1 << x for x in w)
    entries = sorted({(path[k], shot) for path, reads in pair for k, shot, _ in reads})
    photos = []
    for x, shot in entries:
        raw = camera(mask, x, shot, labels[x], roll)
        photos.append([x, shot, labels[x], predict(raw), base64.b64encode(raw).decode("ascii")])
    return [w, photos]


def evaluate(q, predict, test, params, roll):
    rows = {p: [] for p in POLICIES}
    signs, traces = [], hashlib.sha256()
    for w in test:
        out, observe, best, labels, shots = make_terrain(w, predict, roll)
        group = [walk(q, out, observe, p, params) for p in POLICIES[:-1]] + [(best, [])]
        for policy, run in zip(POLICIES, group):
            rows[policy].append(run)
        signs.append(labels)
        reads = [[x, shot, labels[x], scores, h] for (x, shot), (scores, h) in sorted(shots.items())]
        traces.update((encode([w, reads, group])+"\n").encode("ascii"))
    result = dict(metrics={p: profile(rows[p], signs) for p in POLICIES},
                  paired={p: pair(rows["select"], rows[p]) for p in POLICIES if p != "select"},
                  by_distance={}, examples={}, trace_sha256=traces.hexdigest())
    start = 0
    for d, n in zip((8, 10, 12), TEST_SIZE):
        chunk = slice(start, start+n)
        result["by_distance"][str(d)] = pair(rows["select"][chunk], rows["once"][chunk])
        start += n
    for i, (sel, once) in enumerate(zip(rows["select"], rows["once"])):
        win = int(sel[0][-1] == 24)
        diff = win - int(once[0][-1] == 24)
        label = "gain" if diff > 0 else "loss" if diff < 0 else ""
        if not label and not win and any(k for j, k, p in sel[1] if p != signs[i][sel[0][j]]):
            label = "miss_again"
        if not label and diff == 0 and sel[0] == once[0] and outcome(sel)[1]:
            label = "same_path"
        if label and label not in result["examples"]:
            result["examples"][label] = [i, sel, once]
    result["paths"] = [compact(group) for group in zip(*rows.values())]
    return result, rows["select"]


def main(mode=""):
    if mode not in ("", "--train", "--web"):
        raise SystemExit("usage: run.py [--train | --web]")
    q, weights = model()
    predict = classifier(weights)
    dev, test, census = maps()
    params, grid = fit(q, predict, dev)
    report = dict(id="chuya-hexing-01", protocol=PROTOCOL, model=LOCK, weights=digest(weights),
                  census=census, train=len(dev), test=len(test), train_sha256=digest(encode(dev).encode()),
                  test_sha256=digest(encode(test).encode()), choice=params, grid=grid)
    if mode == "--train":
        print(encode(report))
        return
    if params != [0, 3]:
        raise ValueError("frozen calibration mismatch")
    report["normal"], normal = evaluate(q, predict, test, params, False)
    report["rotated"], rotated = evaluate(q, predict, test, params, True)
    report["rotation_vs_normal"] = pair(rotated, normal)
    for i, (a, b) in enumerate(zip(normal, rotated)):
        if a[0][-1] == 24 and b[0][-1] != 24:
            report["normal"]["examples"]["rotation"] = [i, a]
            report["rotated"]["examples"]["rotation"] = [i, b]
            break
    report["order"] = POLICIES
    if mode == "--web":
        for k in ("normal", "rotated"):
            del report[k]["paths"]
        data = dict(q=q, weights=base64.b64encode(weights).decode("ascii"), dev=dev, test=test, report=report)
        print("globalThis.HeXingData="+encode(data)+";")
    else:
        for k, roll in (("normal", False), ("rotated", True)):
            report[k]["proofs"] = {str(i): proof(test[i], predict, roll, group)
                                    for i, *group in report[k]["examples"].values()}
        print(encode(report))


if __name__ == "__main__":
    main(*sys.argv[1:])
