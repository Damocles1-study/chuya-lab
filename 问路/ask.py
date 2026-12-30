"""python -I -B -S ask.py path/to/memory.json path/to/look.py"""
from base64 import b64encode
from collections import Counter
from hashlib import sha256
from importlib.util import spec_from_file_location, module_from_spec
from pathlib import Path
from random import Random
import json
import sys

HERE = Path(__file__).resolve().parent
LIMIT = 12
MEMORY = "09c52b4d21224fc1542b35ccac1d2b804c66bca20dd3497dde1eebf42ee94b41"


def b64(raw):
    return b64encode(raw).decode("ascii")


def exits(x, w):
    return {a: y for a, y in enumerate([x+1, x+5, x-1, x-5])
            if 0 <= y < 25 and abs(x % 5 - y % 5) <= 1 and y not in w}


def best(w):
    queue, seen = [[0]], {0}
    for p in queue:
        if p[-1] == 24:
            return p
        for y in exits(p[-1], w).values():
            if y not in seen:
                seen.add(y)
                queue.append(p+[y])
    raise ValueError("no route")


def walk(w, q, label=None, fee=0):
    p, roads, fork = [0], Counter(), None
    for i in range(LIMIT-fee):
        x = p[-1]
        out = exits(x, w)
        key = 16*x + sum(1 << a for a in out)
        row = q.get(str(key), [0]*4)
        edges = {a: tuple(sorted([x, y])) for a, y in out.items()}
        pick = min(out, key=lambda a: (roads[edges[a]], -row[a], a))
        if fork is None and len(out) >= (3 if i else 2):
            fork = i
            if label in out:
                pick = label
        roads[edges[pick]] += 1
        p.append(out[pick])
        if p[-1] == 24:
            break
    return fork, p


def make(data, eye):
    q = data["q"]
    models = eye.fit(eye.training())
    predict = eye.classifier(models, eye.EXPOSURES)
    rngs = [Random(2031), Random(2032)]
    cases = []
    for w, old in data["groups"][4]:
        k, base = walk(w, q)
        route = best(w)
        if k is None or base[:k+1] != route[:k+1]:
            raise ValueError("missing fork")
        truth = [1, 5, -1, -5].index(route[k+1]-route[k])
        pictures, scores, paths = [], [], [base]
        for fee, rng in enumerate(rngs):
            dx, dy = rng.choice(eye.offsets(2-fee))
            image = eye.photo(truth, dx, dy, eye.GROUPS[-1], rng)
            pred = predict([j for j, v in enumerate(eye.mask(image)) if v])
            pictures.append(b64(image))
            scores.append(pred)
            paths.append(walk(w, q, pred[-1], fee)[1])
        cases.append(dict(w=w, k=k, truth=truth, route=route, photos=pictures,
                          scores=scores, paths=paths))
    weights = b"".join(x for label in models for x in label)
    return dict(q=q, weights=b64(weights), cases=cases, limit=LIMIT)


def main(memory, look):
    raw = Path(memory).read_bytes()
    if sha256(raw).hexdigest() != MEMORY:
        raise ValueError("wrong memory.json")
    spec = spec_from_file_location("eye", look)
    eye = module_from_spec(spec)
    spec.loader.exec_module(eye)
    result = make(json.loads(raw), eye)
    rows = result["cases"]
    print("forks", len(rows))
    print("readings", *(sum(c["scores"][i][-1] == c["truth"] for c in rows)
                        for i in range(2)))
    print("wins memory trust retake", *(sum(c["paths"][i][-1] == 24 for c in rows)
                                         for i in range(3)))
    raw = json.dumps(result, separators=(",", ":"), sort_keys=True).encode()
    tmp = HERE/"ask.tmp"
    tmp.write_bytes(raw)
    tmp.replace(HERE/"ask.json")
    print("ask.json", sha256(raw).hexdigest())


if __name__ == "__main__":
    main(*sys.argv[1:])
