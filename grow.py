"""First sprout. Run python grow.py [target_episodes]. No third-party packages."""
from itertools import combinations
from pathlib import Path
from random import Random
import json
import sys

FILE = Path(__file__).with_name("growth.json")
LIMIT = 24
BOARDS = 64


def moves(x, walls):
    for a, y in enumerate((x + 1, x + 5, x - 1, x - 5)):
        if 0 <= y < 25 and abs(x % 5 - y % 5) <= 1 and y not in walls:
            yield a, y


def shortest(walls):
    queue, seen = [[0]], {0}
    for path in queue:
        if path[-1] == 24:
            return path
        for _, y in moves(path[-1], walls):
            if y not in seen:
                seen.add(y)
                queue.append(path + [y])


def boards():
    result = []
    for seed, end in [(2026, BOARDS), (2027, BOARDS + 32)]:
        rng = Random(seed)
        while len(result) < end:
            wall = sorted(rng.sample(range(1, 24), 6))
            if wall not in result and shortest(wall):
                result.append(wall)
    return result


def look(x, walls):
    exits = dict(moves(x, walls))
    return str(16 * x + sum(1 << a for a in exits)), exits


def run(q, walls, rng=None, learn=False):
    path = [0]
    for _ in range(LIMIT):
        state, exits = look(path[-1], walls)
        row = q.get(state, [0.] * 4)
        if rng and (not learn or rng.random() < .25):
            a = rng.choice(list(exits))
        else:
            a = max(exits, key=row.__getitem__)
        y = exits[a]
        path.append(y)
        if learn:
            target = 12
            if y != 24:
                next_s, opts = look(y, walls)
                values = q.get(next_s, [0.] * 4)
                target = -1 + .90 * max(values[b] for b in opts)
            row[a] += .10 * (target - row[a])
            q[state] = row
        if y == 24:
            break
    return path


def score(q, maps, rand=False):
    wins = best = 0
    for i, wall in enumerate(maps):
        path = run(q, wall, Random(7000 + i) if rand else None)
        if path[-1] == 24:
            wins += 1
            best += len(path) == len(shortest(wall))
    return [wins, best]


def shrink(q, tests):
    failed = [w for w in tests if run(q, w)[-1] != 24]
    for size in range(7):
        for walls in failed:
            for cut in combinations(walls, size):
                if run(q, cut)[-1] != 24:
                    return cut


def main(n):
    maps = boards()
    train, test = maps[:BOARDS], maps[BOARDS:]
    data = dict(version=1, maps=maps, limit=LIMIT, history=[])
    if FILE.exists():
        saved = json.loads(FILE.read_text())
        if any(saved[k] != data[k] for k in ("maps", "version", "limit")):
            raise ValueError("Incompatible growth.json")
        data = saved
    hist = data["history"]
    start = hist[-1]["n"] if hist else -1
    q = {k: v[:] for k, v in hist[-1]["q"].items()} if hist else {}
    print("episodes   train/64   test/32  shortest/32")
    if hist:
        print("%8d %10d %9d %12d" % (start, hist[-1]["train"][0], *hist[-1]["test"]))
        if n <= start:
            print("Already trained. Set a larger target to continue.")
            return
    for i in range(start + 1, n + 1):
        if i:
            run(q, train[(i-1) % BOARDS], Random(10000 + i), True)
        if i == n or i & (i-1) == 0:
            tr, te = score(q, train), score(q, test)
            print("%8d %10d %9d %12d" % (i, tr[0], *te))
            hist.append(dict(n=i, train=tr, test=te, q=q))
            q = {k: v[:] for k, v in q.items()}
    data["random"] = score({}, test * 16, True)
    print("random/512", data["random"], "oracle/32", len(test))
    data["witness"] = shrink(q, test)
    print("small failure:", data["witness"])
    tmp = FILE.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, separators=(",", ":")))
    tmp.replace(FILE)


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 1024)
