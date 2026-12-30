"""Independent reference. No files from the page, no ML packages."""
import hashlib, json, math
from pathlib import Path
import sys

def target(a,b):
    return int((a>=.5) != (b>=.5))

def solve(seed,extra):
    weights=[]
    for j in range(13):
        seed=(seed*1664525+1013904223)%4294967296
        weights.append(seed/(2**31)-1)
    hidden=[weights[i:i+3] for i in (0,3,6)]
    out=weights[9:]
    samples=[(a,b) for a in (0,1) for b in (0,1)]
    if extra:
        for a in (.4,.6):
            for b in (.1,.9):samples += [(a,b),(b,a)]
    def evaluate(a,b):
        features=[a*2-1,b*2-1,1]
        h=[math.tanh(w[0]*features[0]+w[1]*features[1]+w[2]) for w in hidden]
        prediction=(1+math.tanh((sum(h[k]*out[k] for k in range(3))+out[-1])/2))/2
        return features,h,prediction
    for _ in range(240):
        change=[0.]*4
        adjust=[[0.]*3 for _ in range(3)]
        for a,b in samples:
            features,h,guess=evaluate(a,b)
            error=(target(a,b)-guess)*.6/len(samples)
            for i in range(3):
                change[i]+=error*h[i]
                q=error*out[i]*(1-h[i]**2)
                for f in range(3):adjust[i][f]+=features[f]*q
            change[3]+=error
        for i in range(4):out[i]+=change[i]
        for i in range(3):
            for f in range(3):hidden[i][f]+=adjust[i][f]
    def right(a,b):
        guess=evaluate(a,b)[2]
        return (guess>.500000001)==target(a,b)
    return [sum(right(*p) for p in samples[:4]),sum(right(a/20,b/20) for a in range(1,20,2) for b in range(1,20,2))]

def measure():
    runs=[[solve(seed,False),solve(seed,True)] for seed in range(1,257)]
    compare=[b[1]-a[1] for a,b in runs]
    return dict(seeds=[1,256],rate=.6,epochs=240,grid=100,added=8,
        improved=sum(x>0 for x in compare),unchanged=compare.count(0),
        worse=sum(x<0 for x in compare),sums=[sum(pair[j][1] for pair in runs) for j in (0,1)],runs=runs)

if __name__=='__main__':
    d=measure()
    encoded=(json.dumps(d,separators=(',',':'))+'\n').encode()
    file=Path(sys.argv[1]) if len(sys.argv)>1 else Path('out/glow.json')
    with file.open('xb') as fp:fp.write(encoded)
    del d['runs']
    print(json.dumps(dict(**d,sha256=hashlib.sha256(encoded).hexdigest()),separators=(',',':')))
