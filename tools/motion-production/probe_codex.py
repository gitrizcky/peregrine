#!/usr/bin/env python3
"""Read-only app-server model and skill discovery probe; emits no credentials."""
import argparse
import json
import queue
import subprocess
import threading
from pathlib import Path

def probe(cwd):
    proc = subprocess.Popen(['codex', 'app-server', '--stdio'], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
    messages = queue.Queue()
    def reader():
        for line in proc.stdout:
            try:
                messages.put(json.loads(line))
            except ValueError:
                pass
    threading.Thread(target=reader, daemon=True).start()
    def request(id, method, params):
        proc.stdin.write(json.dumps({'jsonrpc':'2.0','id':id,'method':method,'params':params})+'\n'); proc.stdin.flush()
        while True:
            msg = messages.get(timeout=30)
            if msg.get('id') == id:
                if 'error' in msg:
                    raise RuntimeError(msg['error'])
                return msg['result']
    try:
        request(1,'initialize',{'clientInfo':{'name':'motion-production-probe','version':'1.0.0'}})
        proc.stdin.write('{"jsonrpc":"2.0","method":"initialized","params":{}}\n'); proc.stdin.flush()
        models=request(2,'model/list',{'includeHidden':False})
        skills=request(3,'skills/list',{'cwds':[str(Path(cwd).resolve())],'forceReload':True})
        selected=[]
        for entry in skills.get('data',[]):
            for skill in entry.get('skills',[]):
                if skill.get('name')=='produce-motion-video':
                    selected.append(skill)
        return {'models':[{k:m.get(k) for k in ('id','model','supportedReasoningEfforts')} for m in models.get('data',[])], 'skill_matches':selected,
                'skill_errors':[e for d in skills.get('data',[]) for e in d.get('errors',[])],
                'custom_agent_execution_verified':False}
    finally:
        proc.terminate()
        try: proc.wait(timeout=5)
        except subprocess.TimeoutExpired: proc.kill(); proc.wait()

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--cwd',default='.');a=p.parse_args()
    print(json.dumps(probe(a.cwd),indent=2))
