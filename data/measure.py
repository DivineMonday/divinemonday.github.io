import librosa,numpy as np,sys,json,os,glob
A='/mnt/user-data/attachments/92be0568-5a49-5351-87b0-77e06c0ae1d3/'
MAP={'techno':(['Jeff_Mills_-_The_Bells','Laurent_Garnier_-_Crispy_Bacon'],(120,140)),'acid':(['Regal_-_Still_Raving'],(125,145)),
 'dnb':(['DJ_Aphrodite_-_King_Of_The_Beats','Roni_Size_Reprazent_-_Brown_Paper_Bag'],(160,180)),'house':(['Kristine_W','Moby_-_Go'],(115,135)),
 'hiphop':(['Wu-Tang_Clan_-_Gravel_Pit','Bahamadia','Uknowhowwedu'],(80,105)),'triphop':(['Roads_-_Portishead','Massive_Attack_-_Unfinished_Sympathy.','DJ_Krush'],(65,105)),
 'punk':(['Ramones','Sex_Pistols'],(130,200)),'rock':(['Rolling_Stones','Nirvana','Garland_Jeffreys'],(100,170)),'blues':(['B.B._King','Muddy_Waters'],(60,130)),
 'newwave':(['Visage','Yazoo','Blondie'],(100,165)),'pop':(['ABBA','Michael_Jackson','Edge_of_Seventeen'],(95,140))}
import subprocess
def find(k):
    src=sorted(f for f in glob.glob(A+'*.m4a') if k in f)[0]; dst='audio/ref/'+os.path.basename(src)[:-4]+'.wav'
    if not os.path.exists(dst): subprocess.run(['ffmpeg','-loglevel','error','-y','-i',src,'-ac','1','-ar','22050',dst],check=True)
    return dst
def analyse(path,rng):
    y,sr=librosa.load(path,sr=22050,mono=True,offset=20,duration=150)
    yh,yp=librosa.effects.hpss(y)
    S=np.abs(librosa.stft(yp,n_fft=1024,hop_length=128)); f=librosa.fft_frequencies(sr=sr,n_fft=1024); hop=128/sr
    def band(lo,hi):
        e=S[(f>=lo)&(f<hi)].sum(0); d=np.maximum(0,np.diff(e,prepend=e[0])); return d/(np.percentile(d,99.5)+1e-9)
    B={'K':band(30,130),'S':band(180,1500),'H':band(6000,11000)}
    oenv=B['K']+B['S']+B['H']
    tempo=librosa.feature.tempo(onset_envelope=oenv,sr=sr,hop_length=128,start_bpm=np.mean(rng),max_tempo=rng[1]*1.05)[0]
    while tempo<rng[0]: tempo*=2
    while tempo>rng[1]: tempo/=2
    step=60/tempo/4; tt=np.arange(len(oenv))*hop
    # windows of 16 bars, keep the 4 with most drum energy
    wl=16*16*step; wins=[]
    for st in np.arange(5,tt[-1]-wl-5,wl/2):
        i0,i1=int(st/hop),int((st+wl)/hop); wins.append((oenv[i0:i1].sum(),st))
    wins=sorted(wins)[-4:]
    grids={k:[] for k in B}; offs=[]
    for _,st in wins:
        best=None
        for ph in np.linspace(0,step,32,endpoint=False):
            idx=((st+ph+np.arange(256)*step)/hop).astype(int); sc=oenv[idx].sum()
            if best is None or sc>best[0]: best=(sc,ph)
        g=st+best[1]+np.arange(256)*step
        def val(b,t):
            i=int(t/hop); w=max(1,int(0.025/hop)); seg=b[max(0,i-w):i+w+1]; return seg.max(),(np.argmax(seg)-min(w,i))*hop
        for k,b in B.items():
            grids[k].append(np.array([val(b,t)[0] for t in g]).reshape(16,16))
        offs.append([val(B['H'],t)[1]*1000 for t in g])
    M={k:np.concatenate(v) for k,v in grids.items()}; O=np.array(offs).reshape(-1,16)
    # downbeat rotation: kick on 0, snare on 4 and 12 (backbeat) 
    def score(r):
        K=np.roll(M['K'],-r,1);Sn=np.roll(M['S'],-r,1); return K[:,0].mean()*1.5+Sn[:,[4,12]].mean()-Sn[:,[0,8]].mean()*0.5
    r=max(range(16),key=score)
    for k in M: M[k]=np.roll(M[k],-r,1)
    O=np.roll(O,-r,1)
    prof={k:[round(float(x),2) for x in M[k].mean(0)/max(1e-9,M[k].mean(0).max())] for k in M}
    # how often each step really hits (onset clearly above the bar's median)
    hit={k:[round(float(x),2) for x in (M[k]>np.maximum(0.25,np.median(M[k],1,keepdims=True)*2)).mean(0)] for k in M}
    # swing: mean hat timing of odd sixteenths minus even, in ms and as fraction of a sixteenth
    ev=O[:,0::2][M['H'][:,0::2]>0.3]; od=O[:,1::2][M['H'][:,1::2]>0.3]
    sw=float(np.mean(od)-np.mean(ev)) if len(od)>5 and len(ev)>5 else 0.0
    # loop: similarity of a bar to the bar two before
    def bars(k): return (M[k]>0.3).astype(int)
    rep=float(np.mean([(bars('K')[i]==bars('K')[i-2]).all() and (bars('S')[i]==bars('S')[i-2]).all() for i in range(2,len(M['K']))]))
    return {'tempo':round(float(tempo),1),'shape':prof,'hits':hit,'swing_ms':round(sw,1),'swing_frac':round(sw/(step*1000),2),'loop2':round(rep,2)}
out={}
for g,(keys,rg) in MAP.items():
    out[g]={'tracks':{}}
    for k in keys:
        p=find(k); name=os.path.basename(p)[9:-4]
        try: out[g]['tracks'][name]=analyse(p,rg); print(g,name,out[g]['tracks'][name]['tempo'],'swing',out[g]['tracks'][name]['swing_frac'],'loop',out[g]['tracks'][name]['loop2'],flush=True)
        except Exception as e: print('fail',name,e,flush=True)
json.dump(out,open(sys.argv[1],'w'),indent=1)
