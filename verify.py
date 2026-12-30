"""Cross-check the experiment against an independent grid implementation."""
import hashlib
import io
import json
import tempfile
from contextlib import redirect_stdout
from itertools import combinations
from pathlib import Path
from random import Random

import grow


def options(i, walls):
    r, c = divmod(i, 5)
    for a, (row, col) in enumerate(((r, c+1), (r+1, c), (r, c-1), (r-1, c))):
        j = 5*row + col
        if 0 <= row < 5 and 0 <= col < 5 and j not in walls:
            yield a, j


def distance(walls):
    seen = {24}
    for k in range(25):
        if 0 in seen:
            return k
        seen |= {j for i in seen for _, j in options(i, walls)}


def steps(walls, q, rng=None):
    i = 0
    for k in range(1, 25):
        actions = list(options(i, walls))
        key = i * 16 + sum(2**a for a, _ in actions)
        row = q.get(str(key), (0,)*4)
        if rng is None:
            _, i = max(actions, key=lambda action: row[action[0]])
        else:
            _, i = rng.choice(actions)
        if i == 24:
            return k


def challenge(data):
    # Frozen-model follow-up. Exclude the original 96 boards and require a detour.
    rng, maps = Random(2028), []
    while len(maps) < 32:
        w = sorted(rng.sample(range(1, 24), 6))
        if w not in data["maps"] and w not in maps and (distance(w) or 0) > 8:
            maps.append(w)
    return maps


def inspect(data):
    boards = data["maps"]
    assert len(set(map(tuple, boards))) == len(boards) == 96
    for w in boards:
        assert len(set(w)) == 6 and 0 < min(w) <= max(w) < 24
        assert distance(w) == len(grow.shortest(w))-1 <= 24
    test = boards[64:]
    assert {distance(w) for w in test} == {8}
    hist = data["history"]
    assert hist[0]["n"] == 0 and hist[0]["q"] == {}
    assert data["limit"] == 24 and data["version"] == 1
    for stage in hist:
        for part, maps in [("train", boards[:64]), ("test", test)]:
            result = [steps(w, stage["q"]) for w in maps]
            assert stage[part] == [sum(bool(k) for k in result),
                                   sum(k == distance(w) for w, k in zip(maps, result))]
    random = [steps(w, {}, Random(7000+i)) for i, w in enumerate(test*16)]
    assert data["random"] == [sum(bool(k) for k in random),
                              sum(k == distance(w) for w, k in zip(test*16, random))]
    q = hist[-1]["q"]
    if data["witness"] is not None:
        case = set(data["witness"])
        assert any(case.issubset(w) and not steps(w, q) for w in test)
        assert distance(case) and not steps(case, q)
        for k in range(len(case)):
            for src in test:
                if not steps(src, q):
                    assert all(steps(w, q) for w in combinations(src, k))
    else:
        assert all(steps(w, q) for w in test)
    if hist[-1]["n"] == 1024:
        assert [hist[-1]["train"], hist[-1]["test"]] == [[51, 50], [20, 20]]
        assert data["witness"] == [8, 12]
        assert all(steps(w, q) for k in range(2) for w in combinations(range(1, 24), k))
        assert data["random"] == [62, 4]
        gains = sum(not steps(w, {}) and steps(w, q) is not None for w in test)
        losses = sum(steps(w, {}) is not None and not steps(w, q) for w in test)
        assert (gains, losses) == (7, 2)


def main():
    source = grow.FILE
    inspect(json.loads(source.read_bytes()))
    with tempfile.TemporaryDirectory(dir=source.parent) as folder, redirect_stdout(io.StringIO()):
        try:
            grow.FILE = Path(folder)/"growth.json"
            grow.main(1024)
            initial = grow.FILE.read_bytes()
            inspect(json.loads(initial))
            grow.FILE = Path(folder)/"resume.json"
            for n in [0, 32, 512, 1024, 1024, 128]:
                grow.main(n)
            assert initial == grow.FILE.read_bytes()
            grow.FILE = Path(folder)/"odd.json"
            grow.main(17)
            grow.main(1024)
            odd = json.loads(grow.FILE.read_bytes())
            odd["history"] = [s for s in odd["history"] if s["n"] != 17]
            assert odd == json.loads(initial)
        finally:
            grow.FILE = source
    data = json.loads(initial)
    followup = challenge(data)
    q = data["history"][-1]["q"]
    assert {distance(w) for w in followup} == {10, 12}
    assert sum(bool(steps(w, q)) for w in followup) == 3
    assert sum(bool(steps(w, {})) for w in followup) == 0
    assert sum(bool(steps(w, {}, Random(7000+i))) for i,w in enumerate(followup*16)) == 14
    page = source.with_name("index.html").read_text(encoding="utf-8")
    for key, expected in [("snapshot", data), ("challenge", followup)]:
        marker = '<script id="' + key + '" type="application/json">'
        assert json.loads(page.split(marker)[1].split("</script>")[0]) == expected
    print("PASS: detour sample, 3/32 vs 0/32 cold and 14/512 random, page records")
    print("PASS: 96 maps, all stages, baselines, witness, fresh and resumed training")
    print("1024 episodes sha256", hashlib.sha256(initial).hexdigest())


if __name__ == "__main__":
    main()
