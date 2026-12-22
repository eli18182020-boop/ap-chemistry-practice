# usage: livediff.py <dist dir>  -- compares dist with the newest list_files answer in the transcript
import json,sys,re,hashlib,os
T='/root/.claude/projects/-home-user/64fa67ff-7681-5036-939a-90d41d648e7a.jsonl'; best=None
def texts(o):
    if isinstance(o,str): yield o
    elif isinstance(o,dict):
        for v in o.values(): yield from texts(v)
    elif isinstance(o,list):
        for v in o: yield from texts(v)
for l in open(T):
    if '"sha256' not in l and 'sha256\\"' not in l: continue
    for t in texts(json.loads(l)):
        if t.startswith('{"version_note"') and '"files":[' in t:
            try: best=json.loads(t)
            except Exception: pass
live={f['path']:f['sha256'] for f in best['files']}; D=sys.argv[1]; loc={}
for r,_,fs in os.walk(D):
    for f in fs:
        p=os.path.relpath(os.path.join(r,f),D)
        if p!='.files.json': loc[p]=hashlib.sha256(open(os.path.join(r,f),'rb').read()).hexdigest()
print('live',best['version'],len(live),'local',len(loc))
same=lambda p: p in live and live[p].ljust(64,'?')[:60]==loc[p][:60] or (p in live and live[p]==loc[p])
ch=[p for p in sorted(loc) if not same(p)]
print('changed/new',len(ch)); print('gone',[p for p in live if p not in loc])
print(json.dumps([{'as':p,'path':os.path.abspath(os.path.join(D,p))} for p in ch]))
