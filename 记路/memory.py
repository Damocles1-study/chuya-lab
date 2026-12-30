"""Run once next to the first experiment's folder: python -B memory.py"""
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
from random import Random

HERE = Path(__file__).resolve().parent
EXPECTED = "897a3a5f395e6005a3e5c584c28a02b0c7f12e0954ff01271b1c66d6e75a02b2"


def encode(obj):
    return json.dumps(obj, sort_keys=True, separators=(",", ":")).encode()


def exits(x, walls):
    for a, y in enumerate((x+1, x+5, x-1, x-5)):
        if 0 <= y < 25 and abs(x % 5 - y % 5) <= 1 and y not in walls:
            yield a, y


def distance(walls):
    queue, seen = [(0, 0)], {0}
    for x, depth in queue:
        if x == 24:
            return depth
        for _, y in exits(x, walls):
            if y not in seen:
                seen.add(y)
                queue.append((y, depth+1))
    return 0


def sample(seed, n, banned, kind=None):
    rng, found = Random(seed), []
    while len(found) < n:
        w = sorted(rng.sample(range(1, 24), 6))
        if tuple(w) in banned:
            continue
        d = distance(w)
        if d and (kind is None or (d > 8) == kind):
            found.append(w)
            banned.add(tuple(w))
    return found


def play(walls, q, rule):
    path, cost = [0], Counter()
    if rule == 2:
        cost[0] = 1
    for _ in range(24):
        x = path[-1]
        options = dict(exits(x, walls))
        key = 16*x + sum(1 << a for a in options)
        row = q.get(str(key), [0]*4)

        def mark(y):
            return (min(x, y), max(x, y)) if rule == 3 else y

        a = min(options, key=lambda i: (cost[mark(options[i])], -row[i], i))
        y = options[a]
        if rule == 1:
            cost = Counter([x])
        elif rule in (2, 3):
            cost[mark(y)] += 1
        path.append(y)
        if y == 24:
            break
    return path


def evaluate(w, q):
    paths = [play(w, table, r) for table in ({}, q) for r in range(4)]
    steps = [len(p)-1 if p[-1] == 24 else 0 for p in paths]
    return [w, steps+[distance(w)]]


def main():
    d = json.loads((HERE.parent/"growth.json").read_bytes())
    q = next(h["q"] for h in d["history"] if h["n"] == 1024)
    maps = d["maps"]
    if sha256(encode([maps, q])).hexdigest() != EXPECTED:
        raise ValueError("Expected the original 1024-episode model and maps")
    banned = set(map(tuple, maps))
    old = sample(2028, 32, banned, True)
    banned.update(map(tuple, sample(2026, 96, set())))
    groups = [maps[:64], maps[64:], old, sample(2029, 128, banned, False),
              sample(2030, 128, banned, True)]
    rows = [[evaluate(w, q) for w in group] for group in groups]
    print("wins:       cold prev cell edge   Q prev cell edge  BFS")
    for label, group in zip(("train", "test", "detour", "new", "stress"), rows):
        wins = [sum(bool(v) for v in col) for col in zip(*(s for _, s in group))]
        print("%-7s %3d" % (label, len(group)), *("%4d" % n for n in wins))
    raw = encode(dict(q=q, groups=rows, example=evaluate([8, 12], q)))
    tmp = HERE/"memory.tmp"
    tmp.write_bytes(raw)
    tmp.replace(HERE/"memory.json")
    print("memory.json", sha256(raw).hexdigest())


if __name__ == "__main__":
    main()
