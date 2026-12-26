# Builds arcade/index.html: the Music Studio engine and the song maker of Divine Resample, the band, the stage and the games.
import os
D=os.path.dirname(os.path.abspath(__file__)); R=os.path.join(D,'..','..')
rd=lambda *p: open(os.path.join(*p),encoding='utf8').read()
s=rd(R,'studio','index.html'); i=s.index('/* Divine Music Machine engine'); i=s.rfind('<script>',0,i)+8; j=s.index('</script>',i); dmm=s[i:j]
a=s.index('const NW = ')+11; nw=s[a:s.index('\n',a)].rstrip().rstrip(';')
out=rd(D,'app.html')
games='\n'.join(rd(D,f+'.js') for f in ('monsters','berlin','surfer','invaders','needle','things','tales','rooms','lostbar','moon','triplets','trio','double') if os.path.exists(os.path.join(D,f+'.js')))
for k,v in (('/*GAMES*/',games),('/*DMM*/',dmm),('/*DIG*/',rd(R,'resample','src','dig.js')),('/*MUSIC*/',rd(D,'music.js')),('/*CORE*/',rd(D,'core.js')),('/*DROP*/',rd(D,'drop.js')),('/*CLICK*/',rd(D,'click.js')),('/*NW*/null',nw)):
    assert out.count(k)==1,k; out=out.replace(k,v)
open(os.path.join(D,'..','index.html'),'w',encoding='utf8').write(out); print('built',len(out))
