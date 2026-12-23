"""Loopback negative tests. Spawn only throwaway sockets owned by this test."""
import subprocess, sys, json, socket, pathlib, time

guard = str(pathlib.Path(__file__).resolve().parents[1]/'backend/engine_guard.py')
def guard_call(kind,port,*args):
    result=subprocess.run([sys.executable,'-I','-B','-X','utf8',guard,kind,str(port),*args],
                        check=True,stdout=subprocess.PIPE,timeout=30)
    return json.loads(result.stdout)

with socket.socket() as s:
    s.bind(('127.0.0.1',0))
    s.listen()
    port=s.getsockname()[1]
    assert guard_call('check',port).get('trusted')
    assert guard_call('inspect',port).get('error')
    assert guard_call('release',port,'invalid').get('error')
    with socket.create_connection(('127.0.0.1',port),timeout=2):
        c,_=s.accept()
        c.close()
    print('PASS unrelated local Python listener untouched')
print('PASS empty port refused') if guard_call('inspect',port).get('error') else sys.exit(1)

