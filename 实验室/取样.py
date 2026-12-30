"""Build the offline browser inputs from immutable local evidence. Default is read-only."""
from base64 import b64decode, b64encode
from hashlib import sha256
from itertools import combinations
import json
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
PINS = {
    "growth.json": "723d00bba256638cad3b4d4d5e03625ff959d503b1f95f3804316c54ba4f9c58",
    "记路/memory.json": "09c52b4d21224fc1542b35ccac1d2b804c66bca20dd3497dde1eebf42ee94b41",
    "问路/ask.json": "72eafb7db57bbfd815686a6a95f8ffd794e4eb01ec450f995173996c1dc8bf4e",
    "看路/GPU.json": "a5c309ddc3b360ac5c9abeffb548b942fd5a45fe82e3233463a0ac6d4ff76ced",
    "看路/index.html": "41cad0f77651c95620ad5382b8305d247c4024fd9bdd56dc3c409b658d5d783e",
    "惜电/index.html": "4f86f083b116c8a9f782d6d64095c1c205b3386f4dbbc1efd3cb522526070665",
}


def read(name):
    source = (ROOT / name).read_bytes()
    if sha256(source).hexdigest() != PINS[name]:
        raise ValueError(f"原始文件已变化，未更新数据 {name}")
    if name.endswith(".html"):
        name = b'snapshot' if name.startswith('看路') else b'data'
        marker = b'<script type="application/json" id="' + name + b'">'
        if source.count(marker) != 1:
            raise ValueError("未找到唯一的页面记录")
        source = source.split(marker)[1].split(b'</script>')[0]
    return json.loads(source)


def schedule_observations(original):
    # Independently rebuild membership. The browser uses these maps for new paired traces,
    # and the immutable device receipt only for the 720-schedule count series.
    receipt = (HERE / "orders.json").read_bytes()
    if sha256(receipt).hexdigest() != "2a4e7c623556c76a30544641381ebb1b9f183f51bc9759dcecb7f78e7d643a8b":
        raise ValueError("双机记录已变")
    report = json.loads(receipt)

    def reachable(w):
        free = set(range(25)).difference(w)
        wave = {0}
        while wave:
            if 24 in wave:
                return True
            free.difference_update(wave)
            wave = {a for a in free if any(
                abs(a // 5 - b // 5) + abs(a % 5 - b % 5) == 1 for b in wave)}
        return False

    exclude = {tuple(w) for w in original}
    rank = lambda w: sha256(b"qishan/replay/v1/" + bytes(w)).digest()
    maps = []
    for w in sorted(combinations(range(1, 24), 6), key=rank):
        if w not in exclude and reachable(w):
            maps.append(w)
        if len(maps) == 512:
            break
    digest = sha256(b"".join(map(bytes, maps))).hexdigest()
    if digest != report["holdout_sha256"] or len(maps) != report["holdout_size"]:
        raise ValueError("额外复查图名单不符")
    return dict(maps=maps, counts=report["counts"], total=report["total"])


def collect():
    seed, roads, ask, gpu, signs, saving = map(read, PINS)
    if (seed["history"][-1]["n"] != 1024 or
            seed["history"][-1]["q"] != roads["q"] or roads["q"] != ask["q"] or
            signs["model"] != ask["weights"] or
            signs["report"]["inputs_sha256"] != gpu["inputs_sha256"]):
        raise ValueError("旧表、相机模板或图像来源不一致")

    def samples(key, width):
        raw = b64decode(signs[key])
        if len(raw) != 2000 * width:
            raise ValueError("相机数量不符")
        return b64encode(raw[1600 * width:]).decode("ascii")

    def forks(rows):
        # Give the browser observations only. It must compute its own paths, no target direction.
        return [dict(w=row['w'], scores=[s[:5] for s in row['scores']]) for row in rows]

    return dict(replay=schedule_observations(seed["maps"]), test=seed["maps"][64:], history=[dict(n=h["n"], q=h["q"]) for h in seed["history"]],
                roads=[w for w, _ in roads["groups"][3]], asks=forks(ask["cases"]),
                saves=forks(saving["cases"]), look=dict(
                    photos=samples("photos", 256), truth=samples("targets", 1),
                    signs=signs["signs"], weights=signs["model"]))


if __name__ == "__main__":
    if sys.argv[1:] not in ([], ["--write"]):
        sys.exit("取样.py [--write]")
    data = json.dumps(collect(), separators=(",", ":"), ensure_ascii=True, allow_nan=False)
    source = ("// Local synthetic observations, built with 取样.py\n"
              "globalThis.SproutData=" + data + ";\n").encode()
    out = HERE / "observations.js"
    if sys.argv[1:]:
        out.write_bytes(source)
    if not out.is_file() or out.read_bytes() != source:
        sys.exit("合成数据与原始证据不一致")
    print("OK", out.name, len(source), sha256(source).hexdigest())
