# Builds Monday Retakes: one shared machine (retakes.js), the orchestra and the riff player for who needs them, and a page per version.
import os,hashlib,re,json
D=os.path.dirname(os.path.abspath(__file__)); O=os.path.join(D,'..'); R=os.path.join(D,'..','..')
rd=lambda *p: open(os.path.join(*p),encoding='utf8').read()
def wr(p,s): os.makedirs(os.path.dirname(p),exist_ok=True); open(p,'w',encoding='utf8').write(s)
s=rd(R,'studio','index.html'); i=s.index('/* Divine Music Machine engine'); i=s.rfind('<script>',0,i)+8; j=s.index('</script>',i); dmm=s[i:j]
a=s.index('const NW = ')+11; nw=s[a:s.index('\n',a)].rstrip().rstrip(';')
y=rd(R,'symphony','index.html'); i=y.index('/* Divine Symphony Machine · engine'); i=y.rfind('<script>',0,i)+8; sym=y[i:y.index('</script>',i)]
q=rd(R,'resample','src','app.html'); tables='  '+q[q.index('const NN = '):q.index('const A = { ctx')].rstrip()
ui=rd(D,'ui.js'); assert ui.count('/*TABLES*/')==1; ui=ui.replace('/*TABLES*/',tables)
main=';\n'.join([dmm,rd(R,'resample','src','dig.js'),rd(R,'choir','src','choir-engine.js'),rd(R,'riff','src','riff.js'),rd(R,'resample','src','walk.js'),rd(R,'resample','src','band.js'),rd(R,'resample','src','floor.js'),rd(R,'resample','src','track.js'),rd(R,'choir','src','choir-follow.js'),rd(D,'retake.js'),'window.RETAKE_NW = '+nw])
orch=sym+'\n;\n'+rd(R,'opus','src','opus.js'); riff=rd(R,'riff','src','riff.js'); worker=rd(D,'worker.js')
page=rd(D,'page.html'); V=hashlib.sha1((main+orch+riff+worker+ui+page).encode()).hexdigest()[:10]
wr(os.path.join(O,'retakes.js'),main); wr(os.path.join(O,'orchestra.js'),orch); wr(os.path.join(O,'riffer.js'),riff); wr(os.path.join(O,'worker.js'),worker); wr(os.path.join(O,'ui.js'),ui)
for k,c in json.loads(rd(D,'versions.json')).items():
    t=page
    for f,v in dict(KIND=k,V=V,TITLE=c['title'],DESC=c['desc'],ACC=c['acc'],LOGO=c['logo'],ORIG=c['orig'],LEAD=c['lead']).items(): t=t.replace('{{'+f+'}}',v)
    assert '{{' not in t,k; wr(os.path.join(O,k,'index.html'),t)
print('built retakes',V,len(main),len(orch))
