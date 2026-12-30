"""Independent sampler, model provenance and old-classifier checks. Read only."""
import base64
from hashlib import sha256
from itertools import combinations
from pathlib import Path
from types import FunctionType
import json
import runpy
import sys

HERE = Path(__file__).resolve().parent
LOCKS = {
    "run.py": "70a40cd2a0490d62048b6a0ba26132876a4aae4838a599e6d7d179ec9eb17b6a",
    "协议.md": "4552b570c272823d844a98982d3030b49f6d206a6fcaef161ba39d8c187565f5",
    "../看路/look.py": "15251434eed77377a7615c30b2271de4b790320cf1a87ce9768b9b27e8cb1f02",
    "../记路/memory.json": "09c52b4d21224fc1542b35ccac1d2b804c66bca20dd3497dde1eebf42ee94b41",
    "../问路/ask.json": "72eafb7db57bbfd815686a6a95f8ffd794e4eb01ec450f995173996c1dc8bf4e",
}
CANONICAL = "022773104abde33d969965a938ae897d9c2e0a7a7776c5668725e37222c64f27"
ADJ = [[y for y in range(25) if abs(x%5-y%5)+abs(x//5-y//5) == 1] for x in range(25)]


def dump(value):
    return json.dumps(value, ensure_ascii=True, separators=(",", ":"), sort_keys=True).encode()


def short(w):
    marked = set(w) | {0}
    frontier = [0]
    for d in range(1, 13):
        nxt = []
        for cell in frontier:
            for y in ADJ[cell]:
                if y == 24:
                    return d
                if y not in marked:
                    marked.add(y)
                    nxt.append(y)
        if not nxt:
            return None
        frontier = nxt


def sample(report, data):
    bins = {8: [], 10: [], 12: []}
    for w in combinations(range(1, 24), 7):
        d = short(w)
        if d:
            bins[d].append(w)
    assert [len(bins[k]) for k in bins] == report["census"] == [149784, 2474, 220]
    splits = {key: [] for key in ("dev", "test")}
    for d, part in bins.items():
        rank = sorted((sha256(b"hexing-01/"+bytes(w)).hexdigest(), list(w)) for w in part)
        n = 64 if d == 12 else 224
        splits["dev"].extend(w for _, w in rank[:n])
        splits["test"].extend(w for _, w in rank[n:3*n])
    for key, sha in (("dev", "train_sha256"), ("test", "test_sha256")):
        assert splits[key] == data[key]
        assert sha256(dump(splits[key])).hexdigest() == report[sha]
    print("PASS 245157 seven-stone combinations, full census, 512 + 1024 selected maps")


def main(receipt="report.json"):
    if not __debug__:
        raise RuntimeError("requires assertions")
    for name, known in LOCKS.items():
        assert sha256((HERE/name).read_bytes()).hexdigest() == known, name
    report = json.loads((HERE/receipt).read_text(encoding="utf-8-sig"))
    assert sha256(dump(report)).hexdigest() == CANONICAL, "noncanonical output"
    data = json.loads((HERE/"data.js").read_text(encoding="ascii").partition("=")[2].rstrip().rstrip(";"))
    sample(report, data)
    original = runpy.run_path(str(HERE/"../看路/look.py"))
    core = runpy.run_path(str(HERE/"run.py"))
    memory = json.loads((HERE/"../记路/memory.json").read_bytes())
    ask = json.loads((HERE/"../问路/ask.json").read_bytes())
    q, raw = core["model"]()
    models = original["fit"](original["training"]())
    assert q == data["q"] == ask["q"] == memory["q"]
    assert raw == b"".join(w for m in models for w in m) == base64.b64decode(ask["weights"])
    assert sha256(raw).hexdigest() == report["weights"]
    assert sha256(dump([q,ask["weights"]])).hexdigest() == report["model"]
    print("PASS 165 Q states and 45 templates regenerated from 看路")
    old_predict = original["classifier"](models, 10)
    count = 0
    for group in ("normal", "rotated"):
        for index, (w, frames) in report[group]["proofs"].items():
            assert data["test"][int(index)] == w
            for x, shot, sign, scores, pixels in frames:
                raw = base64.b64decode(pixels, validate=True)
                assert len(raw) == 256
                used = [i for i, bit in enumerate(original["mask"](raw)) if bit]
                assert tuple(scores) == old_predict(used)[:5]
                count += 1
    print("PASS", count, "witness photos with original classifier")
    # The actual controller still runs with no access to terrain, labels or
    # unpurchased second exposures. Also check the order of observe and decide.
    isolated = FunctionType(core["decide"].__code__, {"__builtins__": {"sorted": sorted, "range": range}})
    observations, calls = [], []
    def observe(x, s):
        observations.append((x, s, len(calls)))
        return (999, 999, 0, 999, 999) if not s else (0, 999, 999, 999, 999)
    def hooked(*args):
        calls.append(args)
        return isolated(*args)
    walk = FunctionType(core["walk"].__code__, dict(core["walk"].__globals__, decide=hooked))
    out, _, *_ = core["make_terrain"]([], None, False)
    path, seen = walk(q, out, observe, "select", [0, 3])
    assert observations[:2] == [(0, 0, 0), (0, 1, 1)]
    assert [s for _, s, _ in observations].count(1) == 1
    assert path[:2] == [0, 1] and seen[:2] == [(0, 0, 2), (0, 1, 0)]
    assert isolated((0, 100, 777, 777, 777), out[0], (0,), 11, False, "select", (100, 3)) == (False, 0)
    assert isolated((0, 99, 777, 777, 777), out[0], (0,), 11, False, "select", (100, 3)) == (True, 0)
    assert isolated((0, 99, 777, 777, 777), out[0], (0,), 10, False, "select", (100, 3)) == (False, 0)
    print("PASS isolated controller, payment before capture, one retake and threshold bounds")


if __name__ == "__main__":
    main(*sys.argv[1:])
