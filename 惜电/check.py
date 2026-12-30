"""Read-only verifier. python -I -B -S -X utf8 check.py"""
from base64 import b64encode, b64decode
from collections import Counter
from hashlib import sha256
from itertools import combinations, product
from pathlib import Path
from random import Random
import json
import runpy

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
CONTRACT = "2e0bf1afbbe0393a774eded1e08951553ba54594df39fda4a6e2169ead9c9f33"
MEMORY = "09c52b4d21224fc1542b35ccac1d2b804c66bca20dd3497dde1eebf42ee94b41"
ASK = "72eafb7db57bbfd815686a6a95f8ffd794e4eb01ec450f995173996c1dc8bf4e"
LOOK = "15251434eed77377a7615c30b2271de4b790320cf1a87ce9768b9b27e8cb1f02"


def source(path, expected):
    raw = path.read_bytes()
    if sha256(raw).hexdigest() != expected:
        raise ValueError("source mismatch: "+path.name)
    return raw


def encode(data):
    return json.dumps(data, sort_keys=True, separators=(",", ":")).encode()


def decide(scores, exits, prefix, energy, goal, threshold, reserve, guard=True):
    """0 use memory, 1 trust initial reading, 2 pay for a new reading."""
    def distance(cell):
        return abs(cell//5-goal[0]) + abs(cell%5-goal[1])

    rank = sorted(range(5), key=scores.__getitem__)
    prediction = rank[0]
    remaining = distance(prefix[-1])
    target = exits[prediction] if prediction < 4 else None
    if guard and (target is None or target in prefix or distance(target) > remaining):
        return 0
    gap = scores[rank[1]]-scores[prediction]
    return 2 if gap < threshold and energy-remaining >= reserve else 1


def moves(x, walls=()):
    return tuple(y if 0 <= y < 25 and abs(x%5-y%5)<=1 and y not in walls else None
                 for y in [x+1,x+5,x-1,x-5])


def variants(obs, t, r):
    if obs is None:
        return [0]*7
    return [0, 1, 2, decide(*obs,t,r), decide(*obs,t,r,False),
            decide(*obs,0,r), decide(*obs,t,0)]


def train(old):
    records = []
    for c in old["cases"]:
        p = tuple(c["paths"][0][:c["k"]+1])
        obs = (tuple(c["scores"][0][:5]), moves(p[-1],c["w"]), p, 13-len(p), (4,4))
        records.append((obs,[int(path[-1]==24) for path in c["paths"]]))
    grid = []
    for t,r in product([0,50,100,200,400,800,1600],[1,3,5]):
        choices = [decide(*obs,t,r) for obs,_ in records]
        wins = sum(label[a] for a,(_,label) in zip(choices,records))
        grid.append([t,r,wins,choices.count(2)])
    t,r,*_ = max(grid,key=lambda row:(row[2],-row[3],-row[0],row[1]))
    details = [(variants(obs,t,r),labels) for obs,labels in records]
    return t,r,grid,report(details)


def report(records):
    results = []
    for j in range(7):
        states = [(labels[actions[j]],labels[1],actions[j]) for actions,labels in records]
        results.append([sum(h for h,_,_ in states),sum(a==2 for _,_,a in states),
                        sum(h>b for h,b,_ in states),sum(h<b for h,b,_ in states)])
    return results


def route(w):
    seen, queue = {0}, [[0]]
    for path in queue:
        if path[-1]==24:
            return path
        for y in moves(path[-1],w):
            if y is not None and y not in seen:
                seen.add(y)
                queue.append(path+[y])
    return []


def unseen(memory):
    old = {tuple(w) for group in memory["groups"] for w,_ in group}
    discarded, rng = set(), Random(2026)
    while len(discarded)<96:
        w=tuple(sorted(rng.sample(range(1,24),6)))
        if route(w): discarded.add(w)
    ban = old | discarded
    counts, pool = Counter(), []
    for w in combinations(range(1,24),6):
        n=len(route(w))-1
        if n>8:
            counts[n]+=1
            if w not in ban: pool.append(w)
    if counts != {10:812,12:46}:
        raise ValueError("grid census mismatch")
    return Random(2040).sample(pool,384),len(pool)


def fork(w):
    p=[0]
    while p[-1]!=24:
        onward = [y for y in moves(p[-1],w) if y is not None and y not in p]
        if len(onward)>1: return tuple(p)
        if not onward: raise ValueError("unreachable")
        p.append(onward[0])
    return None


def run(w, q, signal, fee):
    seen, p, heard = Counter(),[0],False
    while p[-1]!=24 and len(p)+fee<=12:
        x=p[-1]
        out={a:y for a,y in enumerate(moves(x,w)) if y is not None}
        key=16*x+sum(1<<a for a in out)
        row=q.get(str(key),[0]*4)
        roads={a:tuple(sorted((x,y))) for a,y in out.items()}
        pick=min(out,key=lambda a:(seen[roads[a]],-row[a],a))
        if not heard and len(out)>=(2 if x==0 else 3):
            heard=True
            if signal in out: pick=signal
        seen[roads[pick]]+=1
        p.append(out[pick])
    return p


def experiment(memory, old, eye, calibration):
    t,r,grid,dev=calibration
    q=memory["q"]
    model=eye["fit"](eye["training"]())
    predict=eye["classifier"](model,eye["EXPOSURES"])
    weights=b"".join(m for g in model for m in g)
    if q!=old["q"] or weights!=b64decode(old["weights"]):
        raise ValueError("model mismatch")
    fresh,pool=unseen(memory)
    streams=[Random(2041),Random(2042)]

    def photo(label,fee):
        rng=streams[fee]
        dx,dy=rng.choice(eye["offsets"](2-fee))
        img=eye["photo"](label,dx,dy,eye["GROUPS"][-1],rng)
        scores=predict([j for j,v in enumerate(eye["mask"](img)) if v])
        return b64encode(img).decode(),scores[:5]

    rows=[]
    for w in fresh:
        optimum=route(w)
        p=fork(w)
        row=dict(w=w,opt=optimum,k=-1,photos=[],scores=[],truth=None)
        labels=[None]*3
        if p:
            available=moves(p[-1],w)
            truth=available.index(optimum[len(p)])
            first,s1=photo(truth,0)
            obs=(s1,available,p,13-len(p),(4,4))
            actions=variants(obs,t,r)  # commit before taking the second photo
            second,s2=photo(truth,1)
            row.update(k=len(p)-1,truth=truth,photos=[first,second],scores=[s1,s2])
            labels=[None,s1.index(min(s1)),s2.index(min(s2))]
        else:
            actions=variants(None,t,r)
        paths=[run(w,q,a,int(i==2 and bool(p))) for i,a in enumerate(labels)]
        row.update(paths=paths,actions=actions)
        rows.append(row)
    def stats(n=0):
        subset=[(c["actions"],[int(path[-1]==24) for path in c["paths"]])
                for c in rows if not n or len(c["opt"])==n+1]
        return [len(subset),report(subset)]
    return dict(t=t,r=r,grid=grid,dev=dev,pool=pool,cases=rows,
                total=stats(),short=stats(10),long=stats(12))


EXPECTED = "68c7faa15c632be4d5d19f1b5d27de3fc0ca5d200527a0c7ff7b390b70109737"


def audit(data, old):
    # Rebuild the local decision in isolation. No globals hold maps or labels.
    from types import FunctionType
    isolated = FunctionType(decide.__code__,{"__builtins__":dict(
        sorted=sorted, range=range, abs=abs)},argdefs=decide.__defaults__)
    for c in data["cases"]:
        p=c["paths"][0][:c["k"]+1]
        if c["k"]<0: continue
        obs=(tuple(c["scores"][0]),moves(p[-1],c["w"]),tuple(p),13-len(p),(4,4))
        assert isolated(*obs,data["t"],data["r"])==c["actions"][3]
        assert all(path[:len(p)]==p for path in c["paths"])
        assert c["opt"][:len(p)]==p
        assert c["w"]==tuple(sorted(set(c["w"]))) and len(c["w"])==6
        assert all(len(path)-1+(i==2)<=12 and
                   (path[-1]==24 or len(path)-1+(i==2)==12)
                   for i,path in enumerate(c["paths"]))
    assert len(set(c["w"] for c in data["cases"]))==384
    assert not set(c["w"] for c in data["cases"]) & set(tuple(c["w"]) for c in old["cases"])
    # Boundary checks. The threshold is strict and the reserve is inclusive.
    start=((1,5,None,None),(0,),12,(4,4))
    assert isolated((0,99,500,600,700),*start,100,4)==2
    assert isolated((0,100,500,600,700),*start,100,4)==1
    assert isolated((0,99,500,600,700),*start,100,5)==1
    assert isolated((99,50,0,99,99),*start,100,3)==0
    assert isolated((99,50,0,99,99),(2,6,0,None),(0,1),11,(4,4),100,3)==0


def main():
    if not __debug__:
        raise RuntimeError("verification requires assertions")
    source(HERE/"实验约定.md",CONTRACT)
    old=json.loads(source(ROOT/"问路"/"ask.json",ASK))
    memory=json.loads(source(ROOT/"记路"/"memory.json",MEMORY))
    eye=ROOT/"看路"/"look.py"
    source(eye,LOOK)
    calibration=train(old)
    data=experiment(memory,old,runpy.run_path(str(eye)),calibration)
    audit(data,old)
    raw=encode(data)
    digest=sha256(raw).hexdigest()
    if digest != EXPECTED:
        raise ValueError("result mismatch: "+digest)
    page=(HERE/"index.html").read_bytes()
    marker=b'<script type="application/json" id="data">'
    if page.count(marker)!=1 or page.split(marker)[1].split(b"</script>")[0]!=raw:
        raise ValueError("page payload mismatch")
    print("CHOICE gap < %d reserve >= %d" % (data["t"],data["r"]))
    print("CENSUS 858 10step=812 12step=46 unseen=%d" % data["pool"])
    print("COLUMNS memory trust retake chosen no_guard no_retake no_reserve")
    for tag,(n,rows) in [("dev",(128,data["dev"]))]+[(k,data[k]) for k in ("total","short","long")]:
        print(tag,n,"wins",*[row[0] for row in rows],"retakes",rows[3][1],
              "gains",rows[3][2],"losses",rows[3][3])
    print("PASS XIDIAN",digest)


if __name__=="__main__":
    main()
