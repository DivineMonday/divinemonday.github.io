# Builds resample/index.html: the Music Studio engine (so every upgrade of the Studio is a better crate), the Dig brain, its ear, the hand of Divine Riff, and the word wheels for the names.
import os
D=os.path.dirname(os.path.abspath(__file__)); R=os.path.join(D,'..','..')
rd=lambda *p: open(os.path.join(*p),encoding='utf8').read()
s=rd(R,'studio','index.html'); i=s.index('/* Divine Music Machine engine'); i=s.rfind('<script>',0,i)+8; j=s.index('</script>',i); dmm=s[i:j]
a=s.index('const NW = ')+11; nw=s[a:s.index('\n',a)].rstrip().rstrip(';')
out=rd(D,'app.html')
for k,v in (('/*DMM*/',dmm),('/*DIG*/',rd(D,'dig.js')),('/*LISTEN*/',rd(D,'listen.js')),('/*TRACK*/',rd(R,'riff','src','riff.js')+'\n;\n'+rd(D,'walk.js')+'\n;\n'+rd(D,'band.js')+'\n;\n'+rd(D,'floor.js')+'\n;\n'+rd(D,'track.js')),('/*NW*/null',nw)):
    assert out.count(k)==1,k; out=out.replace(k,v)
open(os.path.join(D,'..','index.html'),'w',encoding='utf8').write(out); print('built',len(out))
