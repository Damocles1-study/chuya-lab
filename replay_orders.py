"""Recompute all 720 schedules for one six-transition demonstration.

No fitting on the additional holdout. Original 32 boards were used to find the
failure and are diagnostics. Extra holdout membership is fixed before scoring.
"""
from collections import deque
from functools import lru_cache
from hashlib import sha256
from itertools import combinations,permutations
import json
from pathlib import Path

DEMO=(6,11,16,17,18,19,24)
OBSTACLES=(8,12)
GAMMA=.9
@lru_cache(maxsize=200000)
def context(point,wall):
    l,c=divmod(point,5)
    actions={}
    for a,(x,y) in enumerate(((l,c+1),(l+1,c),(l,c-1),(l-1,c))):
        p=5*x+y
        if 0<=x<5 and 0<=y<5 and p not in wall:actions[a]=p
    return 16*point+sum(2**a for a in actions),actions

def success(policy,wall,start=0):
    visited=set()
    while start!=24 and start not in visited:
        visited.add(start)
        i,edges=context(start,wall)
        if not edges:return False
        row=policy.get(i,(0,0,0,0))
        a=max(edges,key=row.__getitem__)
        start=edges[a]
    return start==24

def adjusted(policy,schedule,alpha):
    q=dict(policy)
    for s in schedule:
        x,y=DEMO[s:s+2]
        at,edges=context(x,OBSTACLES)
        action=next(a for a in edges if edges[a]==y)
        dest,choices=context(y,OBSTACLES)
        target=12 if y==24 else -1+GAMMA*max(q.get(dest,(0,0,0,0))[i] for i in choices)
        values=list(q.get(at,(0,0,0,0)))
        values[action]=values[action]+alpha*(target-values[action])
        q[at]=values
    return q

def holdout(used):
    # Stable bytes and SHA-256 sort remove reliance on the platform's PRNG.
    walls=sorted((x for x in combinations(range(1,24),6) if x not in used),
                 key=lambda x:sha256(b'qishan/replay/v1/'+bytes(x)).digest())
    chosen=[]
    for w in walls:
        seen={0}; todo=deque([0])
        while todo and 24 not in seen:
            for y in context(todo.popleft(),w)[1].values():
                if y not in seen:seen.add(y);todo.append(y)
        if 24 in seen:chosen.append(w)
        if len(chosen)==512:return chosen
    raise AssertionError

def main():
    data=Path(__file__).with_name('growth.json').read_bytes()
    assert sha256(data).hexdigest()=='723d00bba256638cad3b4d4d5e03625ff959d503b1f95f3804316c54ba4f9c58'
    old=json.loads(data)
    q={int(k):v for k,v in old['history'][-1]['q'].items()}
    used=[tuple(w) for w in old['maps']]
    fresh=holdout(set(used)); assert not set(used).intersection(fresh)
    def compare(boards,table):
        old={i for i,w in enumerate(boards) if success(q,w)}
        new={i for i,w in enumerate(boards) if success(table,w)}
        return {'before':len(old),'after':len(new),'gains':sorted(new-old),'losses':sorted(old-new)}
    schedules=list(permutations(range(6)))
    counts=[]
    for step in range(101):
        counts.append(sum(success(adjusted(q,order,step/100),OBSTACLES,6) for order in schedules))
    chosen={}
    for key,order in [('forward',schedules[0]),('reverse',schedules[-1])]:
        r=adjusted(q,order,1)
        chosen[key]=dict(turn=round(r[context(6,OBSTACLES)[0]][1],9),won=success(r,OBSTACLES,6),
                         old32=compare(used[64:],r),holdout=compare(fresh,r))
    info={'total':len(schedules),'counts':counts,'holdout_size':len(fresh),'holdout_sha256':sha256(b''.join(map(bytes,fresh))).hexdigest(),'chosen':chosen}
    raw=json.dumps(info,separators=(',',':'),sort_keys=True).encode()
    print(json.dumps(dict(sha256=sha256(raw).hexdigest(),won=counts[100],chosen=chosen),separators=(',',':')))
    if Path('out').is_dir():
        with Path('out/orders.json').open('xb') as f:f.write(raw)
    return raw
if __name__=='__main__':main()
