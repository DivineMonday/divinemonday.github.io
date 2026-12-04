# Builds riff/index.html: the Choir engine (for the names) and the Riff player.
import os
D=os.path.dirname(os.path.abspath(__file__)); R=os.path.join(D,'..','..')
ch=open(os.path.join(R,'choir','src','choir-engine.js'),encoding='utf8').read()
rf=open(os.path.join(D,'riff.js'),encoding='utf8').read()
out=open(os.path.join(D,'app.html'),encoding='utf8').read().replace('/*CHOIR*/',ch).replace('/*RIFF*/',rf)
open(os.path.join(D,'..','index.html'),'w',encoding='utf8').write(out); print('built',len(out))
