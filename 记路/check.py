"""Independent replay of all 384 boards, the legacy witness, and the page."""
import hashlib
import json
from pathlib import Path
from random import Random

import memory


HERE = Path(__file__).resolve().parent
PROTOCOL = "774ad622854ac50729ae0d31ba1ac0cf183b67f0425f5d46a3bc4d30d32be011"
RESULT = "09c52b4d21224fc1542b35ccac1d2b804c66bca20dd3497dde1eebf42ee94b41"


def neighbours(x, w):
    r, c = divmod(x, 5)
    for a, (i, j) in enumerate([(r,c+1), (r+1,c), (r,c-1), (r-1,c)]):
        y = 5*i + j
        if 0 <= i < 5 and 0 <= j < 5 and y not in w:
            yield a, y


def shortest(w):
    seen = {24}
    for depth in range(25):
        if 0 in seen:
            return depth
        larger = seen | {y for x in seen for _, y in neighbours(x, w)}
        if seen == larger:
            break
        seen = larger
    return 0


def fresh(seed, count, excluded, keep):
    rng = Random(seed)
    while count:
        w = tuple(sorted(rng.sample(list(range(1, 24)), 6)))
        if w not in excluded and keep(shortest(w)):
            yield w
            count -= 1
            excluded.add(w)


def check_draw(groups):
    first = json.loads((HERE.parent/"growth.json").read_bytes())
    assert first["maps"] == groups[0] + groups[1]
    known = set(map(tuple, first["maps"]))
    old = list(fresh(2028, 32, known, lambda n: n > 8))
    assert list(map(tuple, groups[2])) == old
    used = list(fresh(2026, 96, set(), bool))
    assert used[:64] == list(map(tuple, groups[0]))
    known.update(used)
    assert list(fresh(2029, 128, known, lambda n: n == 8)) == list(map(tuple, groups[3]))
    assert list(fresh(2030, 128, known, lambda n: n > 8)) == list(map(tuple, groups[4]))
    assert len({tuple(w) for g in groups for w in g}) == 384
    return next(h["q"] for h in first["history"] if h["n"] == 1024)


def replay(w, q, kind):
    # Calculate memory from the trajectory instead of updating counters.
    p = [0]
    for _ in range(24):
        x = p[-1]
        out = list(neighbours(x, w))
        key = str(x*16 + sum(2**a for a, _ in out))
        qrow = q.get(key, [0]*4)

        def rank(pair):
            a, y = pair
            times = [0, int(p[-2:-1] == [y]), p.count(y),
                     sum({i, j} == {x, y} for i, j in zip(p, p[1:]))][kind]
            return times, -qrow[a], a

        _, target = min(out, key=rank)
        p.append(target)
        if target == 24:
            break
    return p


def check_row(walls, steps, q):
    assert steps[-1] == shortest(walls) and 8 <= steps[-1] <= 24
    original = memory.exits
    try:
        for code in range(8):
            table = q if code >= 4 else {}
            ref = replay(walls, table, code % 4)
            # Give the subject an opaque board. Expose only the current exits.
            sequence = iter(ref[:-1])
            token = object()

            def local(x, board):
                assert board is token and x == next(sequence)
                return neighbours(x, walls)

            memory.exits = local
            assert memory.play(token, table, code % 4) == ref
            assert next(sequence, None) is None
            assert steps[code] == (len(ref)-1 if ref[-1] == 24 else 0)
    finally:
        memory.exits = original


def main():
    raw = (HERE/"memory.json").read_bytes()
    assert hashlib.sha256(raw).hexdigest() == RESULT
    assert hashlib.sha256((HERE/"实验约定.md").read_bytes()).hexdigest() == PROTOCOL
    data = json.loads(raw)
    groups = data["groups"]
    q = check_draw([[w for w,_ in g] for g in groups])
    assert q == data["q"]
    for group in groups + [[data["example"]]]:
        for w, steps in group:
            check_row(w, steps, q)
            assert memory.evaluate(w, q) == [w, steps]
    assert q == data["q"] and data["example"][0] == [8, 12]
    assert [i+1 for i, (_, s) in enumerate(groups[3]) if s[5] and not s[6]] == [81, 88, 127]
    assert [i+1 for i, (_, s) in enumerate(groups[4]) if s[3] and not s[7]] == [103, 106]
    assert [i+1 for i, (_, s) in enumerate(groups[4]) if not s[7]] == [31, 103, 106, 111]
    page = HERE/"index.html"
    if page.exists():
        marker = '<script type="application/json" id="data">'
        assert page.read_bytes().split(marker.encode())[1].split(b"</script>")[0] == raw
        print("PASS: embedded page data")
    print("PASS: frozen draw, local views, 385 x 9 replays, unchanged Q, paired exceptions")


if __name__ == "__main__":
    main()
