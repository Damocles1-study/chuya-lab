"""Audit photos, scores, cost and routes by direct integer arithmetic."""
from base64 import b64decode
from hashlib import sha256
from pathlib import Path
from random import Random
import json
import runpy

HERE = Path(__file__).resolve().parent
EXPECTED = "72eafb7db57bbfd815686a6a95f8ffd794e4eb01ec450f995173996c1dc8bf4e"


def options(x, w=()):
    i,j = divmod(x, 5)
    for a,(r,c) in enumerate([(i,j+1),(i+1,j),(i,j-1),(i-1,j)]):
        if 0 <= r < 5 and 0 <= c < 5 and 5*r+c not in w:
            yield a, 5*r+c


def distance(w):
    d = {24:0}
    for _ in range(25):
        d.update({x:d[y]+1 for y in list(d) for _,x in options(y,w) if x not in d})
    return d


def replay(w, q, label, charge):
    p = [0]
    at = None
    for _ in range(12-charge):
        x = p[-1]
        out = dict(options(x,w))
        onward = set(out.values()).difference(p)
        key = str(x*16 + sum(2**i for i in out))
        values = q.get(key, [0]*4)

        def rank(a):
            times = sum({u,v} == {x,out[a]} for u,v in zip(p,p[1:]))
            return times, -values[a], a

        pick = min(out, key=rank)
        if at is None and len(onward) > 1:
            at = len(p)-1
            if label in out:
                pick = label
        p.append(out[pick])
        if p[-1] == 24:
            break
    return at,p


def distances(bank, image):
    lit = [10*int(256*x>sum(image)) for x in image]
    results = [sum((v-weight)**2 for v,weight in zip(lit,bank[j:j+256]))
               for j in range(0,len(bank),256)]
    scores = [min(results[j:j+9]) for j in range(0,45,9)]
    return scores + [scores.index(min(scores))]


def main():
    raw = (HERE/"ask.json").read_bytes()
    assert sha256(raw).hexdigest() == EXPECTED
    data = json.loads(raw)
    old = json.loads((HERE.parent/"记路"/"memory.json").read_bytes())
    look = runpy.run_path(str(HERE.parent/"看路"/"look.py"))
    assert data["q"] == old["q"] and data["limit"] == 12
    bank = b64decode(data["weights"])
    independent = bytearray(5*9*256)
    for label, pose, img in look["training"]():
        threshold = sum(img)/256
        for j,v in enumerate(img):
            independent[(9*label+pose)*256+j] += int(v>threshold)
    assert bank == independent
    rng = [Random(2031), Random(2032)]
    rows = data["cases"]
    assert len(rows) == len(old["groups"][4]) == 128
    for c,(w,_) in zip(rows, old["groups"][4]):
        assert c["w"] == w
        d = distance(w)
        route = [0]
        while route[-1] != 24:
            x = route[-1]
            route.append(next(y for _,y in options(x,w) if d.get(y)==d[x]-1))
        assert route == c["route"] and 10 <= d[0] <= 12
        k = c["k"]
        assert dict(options(route[k],w))[c["truth"]] == route[k+1]
        for fee,r in enumerate(rng):
            radius = 2-fee
            offsets = [(x,y) for x in range(-radius,radius+1) for y in range(-radius,radius+1)
                       if max(abs(x),abs(y)) == radius]
            image = look["photo"](c["truth"],*r.choice(offsets),look["GROUPS"][-1],r)
            assert image == b64decode(c["photos"][fee])
            assert distances(bank,image) == c["scores"][fee]
        labels = [None] + [scores[-1] for scores in c["scores"]]
        for j,(p,pred) in enumerate(zip(c["paths"],labels)):
            charge = int(j==2)
            assert (k,p) == replay(w,data["q"],pred,charge)
            assert p[:k+1]==route[:k+1]
            assert len(p)-1+charge <= 12
            assert p[-1]==24 or len(p)-1+charge == 12
    outcomes = [[p[-1]==24 for p in c["paths"]] for c in rows]
    assert [sum(col) for col in zip(*outcomes)] == [61,62,52]
    assert [i+1 for i,(_,a,b) in enumerate(outcomes) if not a and b] == [11,115,126]
    assert sum(a and not b for _,a,b in outcomes) == 13
    assert [outcomes[i-1] for i in (11,14,126)] == [
        [True,False,True], [False,True,False], [False,False,True]]
    page = HERE/"index.html"
    if page.exists():
        marker = b'<script type="application/json" id="data">'
        assert page.read_bytes().split(marker)[1].split(b"</script>")[0] == raw
    print("PASS: 450 training images, 256 scores, 384 paths, 128 shortest routes and fees")
    print("Retake rescues 3, loses 13. Source SHA-256",EXPECTED)


if __name__ == "__main__":
    main()
