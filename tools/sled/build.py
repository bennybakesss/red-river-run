# Builds the snowmobile, gloves and rider. Run: Blender -b --factory-startup -P build.py -- [atlas size]
import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from lib import *
HERE=os.path.dirname(os.path.abspath(__file__));ROOT=os.path.dirname(os.path.dirname(HERE))
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
SIZE=int(args[0]) if args else 1024
bpy.ops.wm.read_factory_settings(use_empty=True)
# material ids, same order as SLED_MATERIALS in sled.js
PAINT,PLASTIC,RUBBER,ALU,STEEL,LEATHER,KNIT,JACKET,PANEL,PANTS,HELMET,LENS,SEAT,LAMP,HEAD,TUNNEL,GLASS,ACCENT,GRAPH,SLATE,WHITE,YELLOW,ORANGE,BLUE,DIAL,CHROME,CAST=range(27)
ST=A(0,.986,-.107)            # steering pivot
# grip line, right side, steering coordinates
g0,g1=A(.222,.150,.018),A(.402,.158,.066);GX=unit(g1-g0);GC=g0+(g1-g0)*.56
ELBOW=A(.485,1.225,.185)-ST   # rider view elbow
GZ=unit(A(0,0,1)-GX*GX[2]);GY=np.cross(GZ,GX);HF=np.stack([GX,GY,GZ],1)  # hand frame to steering
EL=(ELBOW-GC)@HF;ED=unit(EL);print('forearm in hand frame',ED,np.linalg.norm(EL))
FL=.294                        # forearm length, elbow to hand centre

# ---------------------------------------------------------------- gloves
fx=[-.0345,-.0118,.0110,.0325]
def finger(i):
    x=fx[i];s=[.98,1.04,1.0,.9][i];o=[.000,.003,.001,-.003][i]
    return [A(x+.010,.0385+o,.006),A(x+.002,.0335+o*.6,-.036*s-.002),A(x-.001,-.004,-.0435*s),A(x-.001,-.0315,-.022*s)],[.0158*s,.0142*s,.0132*s,.0118*s]
W0=A(.042,.028,.071);WD=unit(ED*.19-W0)
def glove(thumb):
    def f(P):
        fing=None;palm=None
        for i in range(4):
            p,r=finger(i);e=chain(P,p,r,.003)
            w=W0+A((i-1.5)*.0135,.001-abs(i-1.5)*.002,0)
            q=cone(P,w,p[0]+A(0,-.002,.004),.0205,.0165)
            palm=q if palm is None else smin(palm,q,.012)
            fing=e if fing is None else smin(fing,e,.0022)
        heel=ell(P,(.006,.010,.046),(.040,.022,.032));palm=smin(palm,heel,.014)
        t=[A(-.018,.010,.058),A(-.047,-.002,.036)]+thumb[0];th=chain(P,t,[.021,.0175]+thumb[1],.006)
        palm=smin(palm,th,.011)
        d=smin(fing,palm,.0075)
        # wrist and gauntlet, slightly flat
        u=WD;q=P-W0;s=q@u;side=unit(np.cross(u,A(0,1,0)));up=np.cross(side,u);a=q@side;b=q@up
        rr=.030+.006*sstep(.01,.075,s)+.0022*sstep(.020,.024,s)*sstep(.052,.048,s)
        cu=np.maximum(np.sqrt(a*a+(b*1.13)**2+1e-9)-rr,np.maximum(s-.066,-s-.01))
        d=smin(d,cu,.016)
        return smax(d,-(np.hypot(P[:,1],P[:,2])-.0168),.002)   # grip passes through
    def det(P):
        h=.0011*fbm(P*70,3)+.0013*np.maximum(0,ridge(P*A(34,48,48)+5))**3-.0004
        best=np.full(len(P),9.);g=np.zeros(len(P))
        for i in range(4):
            p,r=finger(i);e=chain(P,p,r,.003);gi=np.zeros(len(P))
            for k,ts in((0,(.62,.80,.94)),(1,(.10,.26,.80,.93)),(2,(.12,.30))):
                ba=p[k+1]-p[k];L=np.linalg.norm(ba);s=(P-p[k])@(ba/L)+.0012*noise(P*160+i)
                for t in ts:gi-=(.00165 if t in(.80,.94,.10,.93) else .0009)*np.exp(-((s-t*L)/.0014)**2)
            x=P[:,0]-(p[1][0]+p[0][0])/2;sd=np.abs(np.abs(x)-.0095)
            gi-=.0011*np.exp(-(sd/.0009)**2)
            gi+=.0005*np.exp(-((sd-.0021)/.0007)**2)*(np.cos(P[:,2]*2*np.pi/.0036)*.5+.5)
            k=e<best;best=np.where(k,e,best);g=np.where(k,gi,g)
        h=h+g*(1-sstep(0,.004,best))
        # wrist folds, strap edges
        q=P-W0;s=q@WD
        h=h+(1-sstep(0,.02,np.abs(s-.004)))*.0024*np.maximum(0,ridge(P*A(20,60,90)+9))**2
        h=h-.0012*np.exp(-((s-.0215)/.0009)**2)-.0012*np.exp(-((s-.0505)/.0009)**2)
        # padded knuckle bar across the back of the hand
        z=P[:,2]-.016;pad=(1-sstep(.007,.010,np.abs(z)))*sstep(.03,.04,P[:,1]);h=h+.0024*pad*(.65+.35*np.cos((P[:,0]-.0005)*2*np.pi/.0226))
        for zz in(.030,.052):h=h-.0010*np.exp(-((P[:,2]-zz-.12*P[:,0])/.0008)**2)*sstep(.02,.03,P[:,1])
        return h
    return f,det
thumbR=([A(-.071,-.010,.020),A(-.091,-.014,.004)],[.0145,.0118])
thumbL=([A(-.050,-.026,.010),A(-.034,-.036,-.014)],[.0145,.0122])
def tosteer(part,side):
    R=HF;f,d=part.f,part.detail;M=A(side,1,1)
    part.V=(part.V@R.T+GC)*M;part.N=(part.N@R.T)*M
    if side<0:part.T=part.T[:,[0,2,1]];part.N=part.N[:,[0,2,1]]
    part.f=lambda P:f((P*M-GC)@R)
    part.detail=(lambda P:d((P*M-GC)@R)) if d else None
    return part
def gmat(c):
    s=(c-W0)@WD;return np.where(s>.022,np.where(s<.0505,PANEL,KNIT),LEATHER)
cut=[(W0+WD*.022,WD),(W0+WD*.0505,WD)]
fR,dR=glove(thumbR);fL,dL=glove(thumbL);lo,hi=(-.112,-.055,-.068),(.135,.095,.165)
tosteer(sdf_part('gloveR','steering',fR,lo,hi,.0011,7600,LEATHER,1,dR,gmat,2.1,cut),1)
tosteer(sdf_part('gloveL','steering',fL,lo,hi,.0011,7600,LEATHER,1,dL,gmat,2.1,cut),-1)
p=tosteer(sdf_part('gloveFar','steering',fL,lo,hi,.0025,900,LEATHER,2,None,gmat,1,cut),1);p.mir=1

# ---------------------------------------------------------------- sleeves. y runs from elbow to hand
def cloth(P,amp=1.):
    # folds that run round the arm and break up on the diagonal
    a=np.arctan2(P[:,0],P[:,2]);y=P[:,1]
    q=np.stack([np.cos(a)*.75,y*11+.9*np.sin(a*2+1),np.sin(a)*.75],1);q=q+.45*noise(q*1.3+3)[:,None]
    big=np.maximum(0,ridge(q))**1.6;q2=np.stack([np.cos(a)*2.1,y*34-1.4*np.sin(a+2),np.sin(a)*2.1],1)
    return amp*(.0105*big+.0016*np.maximum(0,ridge(q2+8))**1.4-.005)
def sleeve(y0,y1,rad,flat=1.0,amp=1.,cuff=0,cap=.006):
    ys,rs=np.array(rad).T
    def f(P):
        y=P[:,1];rho=np.sqrt(P[:,0]**2+(P[:,2]*flat)**2+1e-10);r=np.interp(y,ys,rs)
        k=1-sstep(y1-.045,y1-.006,y) if cuff else 1
        r=r+cloth(P,amp)*k
        if cuff:r=r+.0025*sstep(y1-.026,y1-.022,y)-.002*np.exp(-((y-(y1-.027))/.003)**2)
        d=smax(smax(rho-r,y0-y,cap),y-y1,.006 if cuff else cap)
        if cuff:d=smax(d,-np.maximum(rho-r+.006,y1-.05-y),.002)
        return d*.8
    def det(P):
        y=P[:,1];h=.00035*fbm(P*60,2)+.0006*np.maximum(0,ridge(P*A(38,55,38)+2))**2-.0002
        if cuff:
            for c in(y1-.0205,y1-.0055):h=h-.0011*np.exp(-((y-c)/.0008)**2)
        # seam down the outside of the arm
        a=np.arctan2(P[:,0],P[:,2]);s=(a+.7)*.055;h=h-.0018*np.exp(-(s/.0011)**2)+.0004*np.exp(-((s-.0035)/.0010)**2)*(.5+.5*np.cos(y*2*np.pi/.0050))
        return h
    return f,det
YE=FL-.098
prof_=[(-.05,.070),(0,.070),(.06,.067),(.14,.059),(YE,.053)]
fS,dS=sleeve(-.05,YE,prof_,1.06,1.0,1)
sdf_part('sleeve','fore',fS,(-.09,-.056,-.09),(.09,YE+.006,.09),.0017,5200,JACKET,1,dS,None,1.5).mir=1
def alignM(a,b):
    d=np.asarray(b)-np.asarray(a);L=np.linalg.norm(d);z=-math.asin(d[0]/L);x=math.atan2(d[2],d[1]);return rot(x,0,0)@rot(0,0,z),np.asarray(a)
_R,_o=alignM(ELBOW+ST,GC+ST);_e=(A(0,1.54,.43)-lerp(ELBOW+ST,GC+ST,.55))@_R;TABA=math.atan2(_e[0],_e[2])+.35  # turned towards the eye
def tabang(P):
    a=np.arctan2(P[:,0],P[:,2]);return a,np.abs(np.angle(np.exp(1j*(a-TABA))))*.056
def fT(P):
    y=P[:,1];a,ang=tabang(P);rho=np.sqrt(P[:,0]**2+(P[:,2]*1.06)**2)
    r=np.interp(y,[.06,.14,YE],[.067,.059,.053])+.0032+.0009*np.cos(a*3)
    return smax(smax(np.abs(rho-r)-.0022,np.abs(y-(YE-.044))-.0135,.0015),ang-.034,.0015)*.9
def dT(P):
    y=P[:,1]-(YE-.044);a,ang=tabang(P)
    e=np.minimum(.0135-np.abs(y),.034-ang);return .0004*fbm(P*200,2)-.0006*np.exp(-((e-.003)/.0006)**2)
sdf_part('cufftab','fore',fT,(-.085,YE-.07,-.085),(.085,YE-.02,.085),.0013,700,PANEL,1,dT,None,1.3).mir=1
fS2,_=sleeve(-.062,YE,prof_,1.06,1.1,1,.07)
sdf_part('sleeveFar','forefar',fS2,(-.095,-.068,-.095),(.095,YE+.006,.095),.003,650,JACKET,2).mir=1
fU,_=sleeve(-.055,FL+.055,[(-.07,.082),(-.02,.086),(.08,.080),(.2,.073),(FL+.03,.070)],1.0,1.2,0,.075)
sdf_part('upperFar','upper',fU,(-.11,-.08,-.11),(.11,FL+.062,.11),.0035,700,JACKET,2).mir=1

# ---------------------------------------------------------------- handlebar
def bx(x): return np.interp(x,[.115,.155,.2,.228,.402],[.110,.140,.1485,.150,.158]),np.interp(x,[.115,.155,.2,.228,.402],[0,.004,.0105,.018,.066])
bar=[(0,.040,-.002),(.070,.040,-.002),(.100,.066,.0),(.128,.122,.002),(.158,.1445,.005),(.200,.1485,.0105)]
path=smooth_path([(-x,y,z) for x,y,z in bar[::-1]][:-1]+bar,41)
geo=[tube(path,.0112,STEEL,12)]
for s in(1,-1):
    m=(lambda g:g) if s>0 else mirror
    geo.append(m(rod(A(.196,.1475,.0095),g1-GX*.002,.0112,STEEL,12)))
    prof=[(0,.0112),(.0002,.020),(.0045,.0205),(.006,.0170)]          # moulded grip
    L=np.linalg.norm(g1-g0)
    for k in range(20):
        d=.010+k*(L-.018)/20;prof+=[(d,.0162),(d+.0022,.0172),(d+.0055,.0172),(d+.0066,.0162)]
    prof+=[(L-.006,.0168),(L-.005,.0182),(L+.002,.0182),(L+.0045,.0165),(L+.005,.001)]
    geo.append(m(revolve(g0,GX,prof,RUBBER,14)))
poly_part('bar','steering',geo,lod=1)
g=[tube(g0+np.outer(np.linspace(0,1,4),g1-g0),.0168,RUBBER,8),rod(g0,g0+GX*.005,.020,RUBBER,8)]
poly_part('barFar','steering',[tube(path[::3],.0112,STEEL,7)]+both(g),lod=2)
# moulded cover over the bar clamp: flat top, corners cut back
PR=rot(.55,0,0);PC=A(0,.066,.004)
def fpad(P):
    q=(P-PC)@PR;x=np.abs(q[:,0]);d=rbox(np.stack([x,q[:,1],q[:,2]],1),(0,0,0),(.070,.026,.034),.008)
    d=smax(d,(x*.75+np.abs(q[:,2])*.66-.062),.005);d=smax(d,(x*.80+q[:,1]*.60-.058),.004)
    return smin(d,rbox(P,(0,.030,-.002),(.046,.022,.024),.006),.006)
def dpad(P):
    q=(P-PC)@PR;x=np.abs(q[:,0]);h=.00022*fbm(P*420,2);h=h-.0010*np.exp(-((q[:,1]-.004)/.0009)**2)
    e=np.maximum(x-.034,np.abs(q[:,2])-.018);return h-.0012*np.exp(-(e/.0009)**2)*(q[:,1]>.0)
sdf_part('pad','steering',fpad,(-.085,-.005,-.055),(.085,.125,.065),.0013,2000,PLASTIC,3,dpad,None,1.4)
geo=[tube(smooth_path([(0,.04,-.002),(0,-.03,-.018),(0,-.16,-.045)],8),.0165,STEEL,12)]
for s in(1,-1):geo+=[rod((s*.026,.02,-.018),(s*.026,.066,-.018),.0045,ALU,8)]
geo.append(revolve((0,-.02,-.016),(0,-1,-.2),[(0,.018),(.004,.030),(.016,.026),(.022,.036),(.036,.030),(.043,.042),(.058,.036),(.066,.050),(.090,.052)],RUBBER,18))
poly_part('post','steering',geo,lod=3)
# controls. Right: throttle block, lever, red stop switch. Left: brake reservoir, lever, switches.
def fthr(P):
    y,z=bx(.203);c=A(.203,y,z);R=rot(0,-.2,.12)
    d=rbox(P,c+A(-.012,.004,.004),(.0300,.024,.026),.007,R)
    d=smin(d,rbox(P,c+A(-.014,.026,.002),(.017,.010,.018),.003,R),.003)          # stop switch housing
    d=smin(d,cyl(P,c+A(-.004,-.010,.020),c+A(-.002,-.026,.036),.011),.004)          # lever hub
    return smax(d,-(np.hypot((P-c)@R[:,1],(P-c)@R[:,2]+.003)-.0111),.001)
def dctl(P):
    h=.0002*fbm(P*400,2);q=np.abs(P[:,1]-np.interp(np.abs(P[:,0]),[.115,.155,.2,.24],[.110,.140,.1485,.151])-.0005);return h-.0011*np.exp(-(q/.0007)**2)
sdf_part('throttle','steering',fthr,(.140,.090,-.040),(.240,.205,.065),.001,1700,PLASTIC,3,dctl,None,1.7)
def fbrk(P):
    P=P*A(-1,1,1);y,z=bx(.190);c=A(.190,y,z);R=rot(0,-.2,.16)
    d=rbox(P,c+A(0,.002,-.002),(.030,.023,.025),.007,R)
    d=smin(d,rbox(P,c+A(-.008,.014,-.028),(.034,.017,.018),.005,R),.006)       # square brake reservoir
    d=smin(d,rbox(P,c+A(-.008,.032,-.028),(.036,.004,.020),.002,R),.001)
    d=smin(d,cyl(P,c+A(.022,-.004,-.030),c+A(.022,.014,-.030),.009),.004)
    return smax(d,-(np.hypot((P-c)@R[:,1],(P-c)@R[:,2])-.0111),.001)
sdf_part('brake','steering',fbrk,(-.240,.090,-.065),(-.130,.200,.040),.001,1900,PLASTIC,3,dctl,None,1.7)
geo=[];y,z=bx(.203)
P=smooth_path([(.196,y-.020,z+.030),(.212,y-.034,z+.044),(.236,y-.050,z+.054),(.262,y-.068,z+.062),(.280,y-.084,z+.066)],16)
wd=np.interp(np.linspace(0,1,16),[0,.25,.8,1],[.009,.0125,.0105,.004]);geo.append(tube(P,wd,STEEL,12,sq=.8,flat=.30,up=[0,.35,1]))
P=smooth_path([(-.205,.150,-.022),(-.232,.150,-.034),(-.275,.147,-.036),(-.325,.146,-.018),(-.352,.146,-.002),(-.364,.149,.004)],20)
wd=np.interp(np.linspace(0,1,20),[0,.15,.85,.95,1],[.010,.0085,.007,.0098,.006]);geo.append(tube(P,wd,STEEL,10,sq=.8,flat=.62,up=[0,1,0]))
R=rot(0,-.2,.12);sc=A(.203,y,z)+A(-.014,.0405,.002)
geo.append(box(sc,(.026,.012,.026),ACCENT,.0025,R))                              # red stop switch and its white mark
geo+=[tube([sc+R@A(.0075*math.cos(a),.0062,.0075*math.sin(a)) for a in np.linspace(0,2*np.pi,15)],.0009,WHITE,4),brick(sc+R@A(0,.0062,0),(.012,.0012,.0016),WHITE,R@rot(0,.8,0)),brick(sc+R@A(0,.0062,0),(.012,.0012,.0016),WHITE,R@rot(0,-.8,0))]
geo.append(box((-.176,.1735,.016),(.020,.007,.012),ACCENT,.002));geo.append(box((-.202,.1755,.017),(.018,.007,.011),YELLOW,.002))
for k in range(2):geo.append(box((-.222,.166,.004+.013*k),(.012,.006,.009),RUBBER,.0015))
def cab(pts,r=.0034,n=26,m=7,mat=RUBBER):geo.append(tube(smooth_path(pts,n),r,mat,m))
cab([(-.168,.150,-.026),(-.140,.125,-.075),(-.100,.060,-.095),(-.060,.0,-.060),(-.030,-.08,-.04)],.0046,mat=ALU)
cab([(-.160,.118,.010),(-.125,.078,.032),(-.085,.040,.030),(-.040,.0,.0),(-.022,-.09,-.03)],.0036)
cab([(.170,.128,.018),(.135,.086,.036),(.090,.042,.030),(.045,.0,.0),(.022,-.09,-.03)],.0042)
cab([(.165,.140,-.010),(.125,.095,-.030),(.090,.030,-.034),(.050,-.01,-.036),(.024,-.09,-.05)],.0034)
poly_part('levers','steering',geo,lod=3,crease=45)

# ---------------------------------------------------------------- bodywork. Outlines (z, y) were measured on photographs, x comes from shape.py
from shape import sideX
from mathutils.geometry import delaunay_2d_cdt
SIDE=json.load(open(HERE+'/side.json'))
def edgedist(q,poly):
    q=np.asarray(q);p=np.asarray(poly);d=np.full(len(q),9.)
    for a,b in zip(p,np.roll(p,-1,0)):
        ab=b-a;t=np.clip(((q-a)@ab)/(ab@ab),0,1);d=np.minimum(d,np.linalg.norm(q-a-t[:,None]*ab,axis=1))
    return d
def inside(q,poly):
    x,y=q.T;c=np.zeros(len(q),bool)
    for (x0,y0),(x1,y1) in zip(poly,np.roll(poly,-1,0)):
        k=(y0>y)!=(y1>y);c^=k&(x<(x1-x0)*(y-y0)/((y1-y0) if y1!=y0 else 1e-9)+x0)
    return c
def sheet(poly,step,ring=0.,hole=()):
    """Triangulate a 2D outline with inner points; returns points, triangles, distance to the edge."""
    p=np.asarray(poly,float);out=[]
    for a,b in zip(p,np.roll(p,-1,0)):
        n=max(1,int(np.linalg.norm(b-a)/step));out+=[a+(b-a)*k/n for k in range(n)]
    out=np.array(out);n=len(out);E=[(i,(i+1)%n) for i in range(n)];lo,hi=p.min(0),p.max(0)
    g=np.stack(np.meshgrid(np.arange(lo[0],hi[0],step),np.arange(lo[1],hi[1],step*.87),indexing='ij'),-1);g[:,::2,0]+=step/2;g=g.reshape(-1,2)
    def off(d):
        e=np.roll(out,-1,0)-np.roll(out,1,0);nn=np.stack([e[:,1],-e[:,0]],1);nn/=np.linalg.norm(nn,axis=1)[:,None]+1e-12;q=out+nn*d
        return q if inside(q,p).mean()>.5 else out-nn*d
    pts=[g[inside(g,p)&(edgedist(g,p)>max(ring*1.5,step*.45))]] if step<.5 else []
    if ring:
        for d in(ring*.12,ring*.45,ring):
            q=off(d);k=inside(q,p)&(edgedist(q,p)>d*.93);pts.append(q[k])
    Q=np.concatenate([out]+pts);L=[Vector(v) for v in Q]
    v,_,f,_,_,_=delaunay_2d_cdt(L,E,[],1,1e-6);v=np.array([tuple(q) for q in v]);T=np.array(f);return v,T,edgedist(v,p),out
def sidept(q,lift=0.):
    z,y=np.asarray(q,float).T;e=2e-3;x=sideX(z,y);gz=(sideX(z+e,y)-sideX(z-e,y))/(2*e);gy=(sideX(z,y+e)-sideX(z,y-e))/(2*e)
    N=unit(np.stack([np.ones_like(x),-gy,-gz],1));return np.stack([x,y,z],1)+N*np.reshape(lift,(-1,1)),N
def facing(V,T,N):
    return T[:,[0,2,1]] if np.einsum('ij,ij->i',facen(V,T),N[T[:,0]]).sum()<0 else T
def skin(poly,mat,lift=0.,step=.03,r=.006,skirt=.02):
    """Body panel with a rolled edge that returns inwards."""
    q,T,d,out=sheet(poly,step,r);k=np.clip(d/r,0,1);V,N=sidept(q,lift-r*(1-np.sqrt(np.clip(1-(1-k)**2,0,1))));T=facing(V,T,N)
    a,n=sidept(out,lift-r);b=a-n*skirt;m=len(out);S=np.array([(i,(i+1)%m,m+i) for i in range(m)]+[((i+1)%m,m+(i+1)%m,m+i) for i in range(m)]);W=np.concatenate([a,b])
    f=facen(W,S);c=W[S].mean(1)-a.mean(0);S=S[:,[0,2,1]] if (f*c).sum()<0 else S
    return np.concatenate([V,W]),np.concatenate([T,S+len(V)]),mat
def film(poly,mat,lift=.0007,step=.03):
    q,T,_,_=sheet(poly,step);V,N=sidept(q,lift);return V,facing(V,T,N),mat
# Lettering drawn as strokes in a unit cell (height 1).
GLYPH=dict(P=(1.,[[(0,0),(0,1),(1,1),(1,.42),(.1,.42)]]),O=(1.05,[[(0,0),(0,1),(1.05,1),(1.05,0),(0,0)]]),L=(.86,[[(0,1),(0,0),(.86,0)]]),A=(1.05,[[(0,0),(.42,1),(.68,1),(1.05,0)],[(.2,.30),(.9,.30)]]),
 R=(1.,[[(0,0),(0,1),(1,1),(1,.44),(.1,.44)],[(.5,.44),(1.02,0)]]),I=(0.,[[(0,0),(0,1)]]),S=(1.,[[(1,1),(0,1),(0,.52),(1,.52),(1,0),(0,0)]]),V=(1.05,[[(0,1),(.42,0),(.60,0),(1.05,1)]]),Y=(1.,[[(0,1),(.5,.50),(1,1)],[(.5,.5),(.5,0)]]),
 G=(1.,[[(1,1),(0,1),(0,0),(1,0),(1,.50),(.5,.50)]]),E=(.92,[[(.92,1),(0,1),(0,0),(.92,0)],[(0,.5),(.85,.5)]]),U=(1.,[[(0,1),(0,0),(1,0),(1,1)]]),X=(1.,[[(0,1),(1,0)],[(0,0),(1,1)]]),T=(1.,[[(0,1),(1,1)],[(.5,1),(.5,0)]]))
def lettering(s,box3,mat,left,w=.20,slant=0.,lift=.0009,star=None,grow=0.,gap=.36):
    """box3: start and end of the base line and top of the first letter, as read on the right side."""
    b0,b1,t0=[A(*q) for q in SIDE[box3]];up=t0-b0
    if left:b0,b1=b1,b0
    adv=[GLYPH[c][0]+w+gap for c in s];tot=sum(adv)-gap;ex=(b1-b0)/tot;ey=up;out=[];x=w/2
    def put(poly,m,l):
        q=np.array([b0+ex*(px+slant*(py*(1-w)+w/2-.0))+ey*(py*(1-w)+w/2) for px,py in poly]);V,N=sidept(q,l);T=np.array([(0,i,i+1) for i in range(1,len(q)-1)]);out.append((V,facing(V,T,N),m))
    asp=np.linalg.norm(ey)*(1-w)/np.linalg.norm(ex)       # keep strokes evenly thick
    hx=w/2*np.linalg.norm(ey)/np.linalg.norm(ex)+grow;hy=(w/2)/(1-w)+grow/asp
    for c,a in zip(s,adv):
        for line in GLYPH[c][1]:
            for (x0,y0),(x1,y1) in zip(line[:-1],line[1:]):
                d=A((x1-x0),(y1-y0)*asp);d/=np.linalg.norm(d);n=A(-d[1],d[0]);h=hx
                e=d*h*(.98 if abs(d[0])<.05 or abs(d[1])<.05 else .35)
                put([(x+x0-e[0]+n[0]*h,y0+(-e[1]+n[1]*h)/asp),(x+x1+e[0]+n[0]*h,y1+(e[1]+n[1]*h)/asp),(x+x1+e[0]-n[0]*h,y1+(e[1]-n[1]*h)/asp),(x+x0-e[0]-n[0]*h,y0+(-e[1]-n[1]*h)/asp)],mat,lift)
        if star and c=='O':
            cx,cy=x+GLYPH[c][0]/2,.5
            for k in range(4):                                         # four points of a star cut through the O
                a0=k*np.pi/2+np.pi/4;r=.95 if star==1 else .8;p=[(cx,cy)]+[(cx+q*math.cos(a0+t),cy+q*math.sin(a0+t)/1.) for q,t in((.20,-.75),(r*.78,0),(.20,.75))];put([p[0],p[1],p[2],p[3]],PAINT,lift+.0006)
        x+=a
    return out
main=SIDE['main'];poly_part('panel','chassis',[skin(main,PAINT,.004,.04),skin(SIDE['recess'],PAINT,-.016,.04),skin(SIDE['bulge'],PAINT,.001,.04)],lod=3,crease=50).mir=1
def ribbon(line,w,mat,lift):
    p=np.asarray(line,float);d=unit(np.gradient(p,axis=0));n=np.stack([-d[:,1],d[:,0]],1)*w/2;return film(np.concatenate([p+n,(p-n)[::-1]]),mat,lift,.05)
L0=.0047
def spread(q,k):  # move an outline towards or away from its centre
    q=np.asarray(q,float);c=q.mean(0);v=q-c;return c+v*(1+k/np.linalg.norm(v,axis=1,keepdims=True))
geo=[film(SIDE['seven'],GRAPH,L0),film(SIDE['stripe'],GRAPH,L0),film(SIDE['dash1'],SLATE,L0),film(SIDE['dash2'],SLATE,L0),film(SIDE['block1'],SLATE,L0),film(SIDE['block2'],SLATE,L0),
 film(spread(SIDE['vent'],.004),PLASTIC,L0+.0003),film(SIDE['louvre'],PLASTIC,L0+.0004)]
def slats(q,n,lean,mat=PLASTIC,h=.0032):   # slanted fins standing in a black opening
    a,b,c,d=[A(*k) for k in q];o=[]
    for k in range(n):
        t0=(k+.20)/n;t1=(k+.80)/n;P0=lerp(a,b,min(1,t0+lean));P1=lerp(d,c,t0);Q0=lerp(a,b,min(1,t1+lean));Q1=lerp(d,c,t1)
        V,N=sidept([P0,P1,Q1,Q0],[L0+h,L0+h,L0+.0006,L0+.0006]);W,_=sidept([P0,P1],[L0+.0006]*2);V=np.concatenate([V,W]);T=np.array([(0,1,2),(0,2,3),(0,4,5),(0,5,1)]);o.append((V,facing(V,T,np.repeat(N[:1],6,0)),mat))
    return o
v_=SIDE['vent'];geo+=slats([v_[0],v_[1],v_[2],v_[3]],5,.0,GRAPH);l_=SIDE['louvre'];geo+=slats([l_[0],l_[1],l_[2],l_[3]],4,.0,GRAPH)
geo.append(tube(sidept(list(v_)+[v_[0]],L0+.001)[0],.0028,PAINT,6,cap=False))
geo+=[ribbon([main[9],main[10]],.004,PLASTIC,L0-.0005),ribbon([main[9],(-.5798,.7321),(-.2951,.7978),(-.2325,.8505)],.0022,GRAPH,L0-.0005)]
sq=np.array(SIDE['strap']);geo+=[ribbon([sq[0],lerp(sq[0],sq[1],.55),sq[1]],.022,RUBBER,.0022),ribbon([lerp(sq[0],sq[1],.45),lerp(sq[0],sq[1],.95)],.010,ALU,.0034)]
for n,r in(('bolt',.013),('screw',.007)):
    V,N=sidept([SIDE[n][0]],L0);geo.append(revolve(V[0]-N[0]*.002,N[0],[(0,r),(.003,r*.96),(.0045,r*.6),(.003,r*.5),(.003,.001)],ALU,14))
rl_=np.array(SIDE['refl']);V,N=sidept(rl_,.016);c=V.mean(0);geo.append((np.concatenate([V,V-N*.012]),np.concatenate([facing(V,np.array([[0,1,2]]),N),[[0,3,1],[1,3,4],[1,4,2],[2,4,5],[2,5,0],[0,5,3]]]),YELLOW))
poly_part('graphics','chassis',geo,lod=3,crease=30).mir=1
for side in(1,-1):   # lettering reads front to back on the left and back to front on the right
    g=lettering('POLARIS','polaris',GRAPH,side<0,.22,0,L0+.0004,1)+lettering('LXT','lxt',GRAPH,side<0,.26,.35 if side>0 else -.0,L0+.0004,gap=.62,grow=.05)
    g+=lettering('VOYAGEUR','voyageur',WHITE,side<0,.20,.25,L0+.0002,grow=.09)+lettering('VOYAGEUR','voyageur',GRAPH,side<0,.20,.25,L0+.0009)
    poly_part('letters'+'LR'[side>0],'chassis',g if side>0 else [mirror(k) for k in g],lod=3,crease=20)

# ---- black hood: raised spine, two stepped vent channels, flat shoulders
hz=A(-1.150,-1.115,-.983,-.830,-.708,-.60,-.45,-.30);hc=A(.612,.634,.700,.777,.825,.800,.790,.790);he=A(.150,.165,.203,.235,.262,.285,.300,.285);hy=A(.592,.612,.668,.735,.778,.812,.852,.872)
def hood(z,t,detail=1):   # t: 0 spine .. 1 outer edge
    c,w,e=np.interp(z,hz,hc),np.interp(z,hz,he),np.interp(z,hz,hy);x=t*w;y=c+(e-c)*t**1.6
    if detail:
        spine=1-sstep(.24,.29,t);ch=sstep(.27,.32,t)*(1-sstep(.60,.65,t))*sstep(-1.135,-1.07,z)*(1-sstep(-.72,-.66,z));y=y+.010*spine*sstep(-1.15,-1.13,z)-.020*ch
        y=y+.012*sstep(.66,.70,t)*(1-sstep(.93,1.,t))*sstep(-1.15,-1.12,z)
        k=(z+1.09)/.082;y=y+.024*ch*(np.clip(k-np.floor(k),0,1))*(z>-1.09)*(z<-.68)
    return np.stack([x,y,z],-1)
for nm,nz,nt,lod in(('hood',96,34,1),('hoodFar',46,20,2)):
    zz=np.linspace(-1.150,-.40,nz);tt=np.sort(np.concatenate([np.linspace(0,1,nt-8),[.24,.29,.275,.32,.60,.65,.66,.70]]));Z,T_=np.meshgrid(zz,tt,indexing='ij');G_=hood(Z,T_)
    g=grid(G_,PLASTIC);g=g if facen(g[0],g[1])[:,1].sum()>0 else grid(G_,PLASTIC,flip=True)
    sk=np.stack([G_[:,-1],G_[:,-1]-A(.012,.05,0)],1);s_=grid(sk,PLASTIC);s_=s_ if facen(s_[0],s_[1])[:,0].sum()>0 else grid(sk,PLASTIC,flip=True)
    poly_part(nm,'chassis',[g,s_],lod=lod,crease=34).mir=1
# nose and lower bow
rows=[[tuple(hood(np.array(a),np.array(b))) for a,b in((-1.150,0.),(-1.150,.45),(-1.150,.75),(-1.150,1.),(-1.030,1.),(-.93,1.))],
 [(0,.606,-1.166),(.070,.600,-1.162),(.110,.594,-1.152),(.143,.585,-1.120),(.186,.580,-1.030),(.236,.592,-.90)],
 [(0,.545,-1.166),(.066,.545,-1.160),(.104,.545,-1.140),(.140,.545,-1.090),(.184,.550,-1.000),(.244,.560,-.86)],
 [(0,.455,-1.130),(.058,.455,-1.122),(.098,.455,-1.090),(.140,.465,-1.030),(.182,.485,-.950),(.226,.500,-.82)],
 [(0,.345,-1.035),(.050,.345,-1.028),(.088,.348,-.995),(.122,.358,-.940),(.152,.372,-.880),(.186,.390,-.80)],
 [(0,.268,-.905),(.046,.268,-.900),(.078,.272,-.880),(.102,.282,-.850),(.122,.300,-.820),(.140,.330,-.77)],
 [(0,.250,-.780),(.05,.250,-.780),(.09,.252,-.775),(.115,.262,-.770),(.130,.285,-.765),(.140,.330,-.76)]]
G_=np.array(rows);g=grid(G_,PLASTIC);g=g if facen(g[0],g[1])[:,2].sum()<0 else grid(G_,PLASTIC,flip=True)
geo=[g];
for x0,x1 in((.014,.064),):geo+=[box(((x0+x1)/2,.580,-1.1655),(x1-x0,.026,.004),RUBBER,.0015),box(((x0+x1)/2,.592,-1.168),(x1-x0+.006,.005,.008),PLASTIC,.0015)]
geo.append(box((0,.474,-1.139),(.022,.016,.006),ALU,.003,rot(-.3,0,0)))
geo.append(loft([(-1.135,0,.55,.125,.040),(-1.00,0,.52,.165,.085),(-.80,0,.50,.180,.120)],PLASTIC,16,.4))
poly_part('nose','chassis',geo,lod=3,crease=26).mir=1
def badge():   # blue shield with a white star, just above the nose
    c=A(0,.6545,-1.103);R=rot(-.46,0,0);o=[]
    def disc(rx,rz,h,m,pts=20):
        P=[c+R@A(rx*math.cos(a)*(1+.10*math.cos(4*a)),h,rz*math.sin(a)) for a in np.linspace(0,2*np.pi,pts,endpoint=False)];V=np.array([c+R@A(0,h+.001,0)]+P);T=np.array([(0,1+(i+1)%pts,1+i) for i in range(pts)]);T=T if facen(V,T)[:,1].sum()>0 else T[:,[0,2,1]];o.append((V,T,m))
    disc(.030,.017,.004,ALU);disc(.0275,.0148,.0050,BLUE)
    S=[c+R@A((.017 if k%2==0 else .0045)*math.cos(k*np.pi/4),.0072,(.0105 if k%2==0 else .0032)*math.sin(k*np.pi/4)) for k in range(8)];V=np.array([c+R@A(0,.0072,0)]+S);T=np.array([(0,1+(i+1)%8,1+i) for i in range(8)]);o.append((V,T if facen(V,T)[:,1].sum()>0 else T[:,[0,2,1]],WHITE));return o
poly_part('badge','chassis',badge(),lod=3,crease=20)

# ---- fuel tank, dash and lamp pod as one moulded shape
KX=A(0,.05,.10,.15,.20,.25,.30,.36);KZ=A(-.80,-.705,-.68,-.60,-.50,-.42,-.32,-.24,-.16,-.06,.02,.075,.115,.17)
KY=A([.79,.79,.79,.77,.75,.70,.60,.40],[.885,.880,.868,.80,.76,.72,.62,.40],[.900,.896,.886,.835,.78,.73,.64,.42],[.950,.948,.940,.915,.855,.79,.70,.46],[1.000,.998,.990,.965,.905,.855,.76,.50],[1.030,1.028,1.015,.985,.940,.885,.80,.54],[1.020,1.018,1.005,.985,.955,.905,.82,.58],
 [1.000,.998,.985,.965,.940,.905,.82,.58],[.985,.985,.972,.950,.920,.885,.79,.56],[.958,.958,.948,.925,.890,.845,.72,.52],[.925,.925,.915,.888,.850,.79,.65,.50],[.890,.890,.880,.850,.80,.72,.58,.46],[.845,.845,.832,.80,.74,.64,.52,.42],[.72,.72,.71,.69,.62,.52,.44,.40])
def ktop(x,z):
    i=np.clip(np.searchsorted(KZ,z)-1,0,len(KZ)-2);t=np.clip((z-KZ[i])/(KZ[i+1]-KZ[i]),0,1);j=np.clip(np.searchsorted(KX,x)-1,0,len(KX)-2);u=np.clip((x-KX[j])/(KX[j+1]-KX[j]),0,1)
    return (KY[i,j]*(1-u)+KY[i,j+1]*u)*(1-t)+(KY[i+1,j]*(1-u)+KY[i+1,j+1]*u)*t
GR=rot(.92,0,0);GPC=A(.022,1.047,-.318)     # gauge: centre and tilt
def fcon(P):
    x=np.abs(P[:,0]);y,z=P[:,1],P[:,2];d=(y-ktop(x,z))*.50
    d=smax(d,x-.305,.02);d=smax(d,.46-y+.0*z,.01);d=smax(d,z-.150,.02);d=smax(d,-.705-z+.35*np.maximum(0,.90-y),.008)
    # instrument hood: arched cover, open towards the rider
    ht=1.112-.60*np.maximum(0,-.335-z)-.030*(x/.10)**2-.085*np.maximum(0,(x-.085)/.07)**1.5;h=smax((y-ht)*.72,x-.178,.02);h=smax(h,(P-A(0,1.02,-.318))@unit(A(0,.20,1)),.006);h=smax(h,.90-y,.01)
    well=smax(smax((y-ht+.013)*.72,x-.160,.02),-((P-A(0,1.02,-.352))@unit(A(0,.35,1))),.004);d=smin(d,smax(h,-well,.003),.010)
    # lamp bay under the brow, wrapping back round both sides
    bay=np.maximum(np.abs(y-np.interp(x,[0,.08,.16,.19],[.838,.862,.900,.905]))-np.interp(x,[0,.08,.15,.185],[.026,.044,.052,.02]),z-np.interp(x,[0,.08,.155,.19],[-.655,-.600,-.475,-.44]));d=smax(d,-bay,.004)
    d=smin(d,rbox(P,GPC,(.098,.016,.048),.008,GR),.005)                                # gauge housing
    d=smax(d,-rbox(P,GPC+GR@A(-.022,.018,-.010),(.050,.006,.0310),.003,GR),.0015)
    # steering slot, fuel filler, key recess
    d=smax(d,-rbox(P,(0,1.0,-.128),(.062,.06,.050),.02),.008)
    d=smin(d,cyl(P,A(.0,.860,.058),A(0,.905,.070),.050,.004),.010)
    d=smax(d,-rbox(P,(.135,.965,-.075),(.030,.034,.030),.008,rot(-.3,0,-.4)),.004)
    # embossed triangles between dash and side panel
    for a,b,c in((A(.205,-.215),A(.275,-.175),A(.215,-.110)),(A(.200,-.335),A(.268,-.290),A(.205,-.240))):
        q=np.stack([x,z],1);e=np.full(len(P),-9.);o=(b-a)[0]*(c-a)[1]-(b-a)[1]*(c-a)[0]
        for m,n in((a,b),(b,c),(c,a)):
            k=n-m;nn=A(k[1],-k[0])/np.linalg.norm(k)*np.sign(o);e=np.maximum(e,(q-m)@nn)
        d=d+.0035*(1-sstep(-.003,.003,e))*(y>.7)
    return d
def dcon(P):
    x=np.abs(P[:,0]);y,z=P[:,1],P[:,2];h=.00025*fbm(P*260,3)
    h=h-.0016*np.exp(-((z+.215-.12*(x-.15))/.0011)**2)*(y>.7)-.0014*np.exp(-((x-.165-.25*(z+.1))/.0010)**2)*(z>-.20)*(y>.75)   # moulding splits
    q=(P-GPC)@GR
    for k in(-1,0,1):                                                           # three buttons under the display
        e=np.maximum(np.abs(q[:,0]+.022-k*.031)-.012,np.abs(q[:,2]-.034)-.0045);h=h+(.0012*(1-sstep(-.001,.0008,e))-.0008*np.exp(-(e/.0008)**2))*(q[:,1]>.008)
    return h
sdf_part('console','chassis',fcon,(-.32,.45,-.73),(.32,1.14,.175),.0036,11000,PLASTIC,1,dcon,None,.62)
sdf_part('consoleFar','chassis',fcon,(-.32,.45,-.73),(.32,1.14,.175),.0055,3600,PLASTIC,2)
CT=BVHTree.FromPolygons(PARTS[-2].V.tolist(),PARTS[-2].T.tolist())
def onto(corners,mat,lift=.0009,n=6,dirn=None):   # lay a four cornered label on the tank
    a,b,c,d=[A(*k) for k in corners];S_=[]
    nn=unit(np.cross(b-a,d-a));nn=nn if dirn is None or nn@A(*dirn)>0 else -nn
    for i in range(n+1):
        r=[]
        for j in range(n+1):
            p=lerp(lerp(a,b,j/n),lerp(d,c,j/n),i/n);h=CT.ray_cast(Vector(p+nn*.06),Vector(-nn),.14);r.append((A(*h[0]) if h[0] is not None else p)+nn*lift)
        S_.append(r)
    S_=np.array(S_);g=grid(S_,mat);return g if (facen(g[0],g[1])@nn).sum()>0 else grid(S_,mat,flip=True)
def label(a,b,c,d,bands,dirn,rows=9,n=4):
    a,b,c,d=[A(*k) for k in(a,b,c,d)];L=lambda u,v:lerp(lerp(a,b,u),lerp(d,c,u),v);o=[onto((a,b,c,d),GRAPH,.0009,6,dirn)]
    for v0,v1 in bands:o.append(onto((L(.03,v0),L(.97,v0),L(.97,v1),L(.03,v1)),ORANGE,.0016,5,dirn))
    rng=np.random.default_rng(3)
    for k in range(rows):
        v=.08+.88*(k+.5)/rows
        if any(v0-.03<v<v1+.03 for v0,v1 in bands):continue
        o.append(onto((L(.07,v-.009),L(.60+.33*rng.random(),v-.009),L(.60+.33*rng.random(),v+.009),L(.07,v+.009)),WHITE,.0016,n,dirn))
    return o
LB=(.255,.835,.028),(.270,.842,-.058),(.305,.640,-.030),(.285,.640,.052)
geo=label(*LB,((.02,.09),(.40,.46)),(1,.2,.1),17)
geo=[g for g in geo];geo+=[mirror(g) for g in geo]
geo+=label((.075,.95,-.030),(.125,.94,-.030),(.125,.92,.020),(.075,.93,.020),((.04,.26),),(0,1,.3),8)
# filler cap with its fuel gauge, key switch, warmer knob, display bezel
cu=unit(A(0,.045,.012));cc=A(0,.905,.070)
geo+=[revolve(cc,cu,[(0,.044),(.002,.047),(.016,.047),(.020,.043),(.0205,.034),(.0195,.001)],PLASTIC,28),revolve(cc+cu*.0195,cu,[(0,.031),(.0035,.0305),(.0045,.028),(.0042,.001)],DIAL,24)]
for k in range(20):a=k*2*np.pi/20;geo.append(brick(cc+cu*.009+A(.0475*math.cos(a),0,.0475*math.sin(a))-cu*(.0475*math.sin(a)*cu[2]),(.006,.014,.006),PLASTIC,rot(.26,0,0)@rot(0,-a,0)))
geo.append(brick(cc+cu*.0248+A(.004,0,-.003),(.026,.0008,.0022),STEEL,rot(.26,0,0)@rot(0,.7,0)))
kq=A(.135,.950,-.075);geo+=[revolve(kq,unit(A(-.2,1,.4)),[(0,.015),(.006,.014),(.0065,.006),(.0065,.001)],PLASTIC,16),brick(kq+A(-.003,.014,.006),(.004,.018,.013),PLASTIC,rot(.35,0,.2)),brick(kq+A(-.0045,.022,.0105),(.0045,.004,.008),WHITE,rot(.35,0,.2))]
kn=GPC+GR@A(.066,.016,.012);gu=GR@A(0,1,0);geo+=[revolve(kn,gu,[(0,.012),(.002,.0125),(.012,.0112),(.014,.009),(.0142,.001)],RUBBER,18),brick(kn+gu*.0148+GR@A(0,0,-.005),(.0016,.001,.007),WHITE,GR)]
for k in(-1,1):geo.append(brick(GPC+GR@A(.066+.012*k,.0166,-.014),(.007,.0006,.0016),WHITE,GR))
geo.append(brick(GPC+GR@A(.066,.0166,-.022),(.0016,.0006,.008),WHITE,GR))
poly_part('knobs','chassis',geo,lod=1,crease=40)
poly_part('capFar','chassis',[revolve(cc,cu,[(0,.046),(.018,.046),(.020,.001)],PLASTIC,12),revolve(cc+cu*.0195,cu,[(0,.030),(.004,.028),(.004,.001)],DIAL,12)]+geo[:1]+[g for g in label(*LB,((.02,.09),(.40,.46)),(1,.2,.1),9,2)]+[mirror(g) for g in label(*LB,((.02,.09),(.40,.46)),(1,.2,.1),9,2)],lod=2,crease=40)
# headlamp: faceted reflectors behind one wide lens
def lampsurf(t,v):  # t 0 centre .. 1 outer, v 0 bottom .. 1 top
    lo=np.stack([np.interp(t,[0,.5,1],[0,.080,.160]),np.interp(t,[0,.25,.5,.8,1],[.815,.816,.820,.838,.880]),np.interp(t,[0,.5,1],[-.690,-.632,-.505])],-1);hi=np.stack([np.interp(t,[0,.5,1],[0,.082,.172]),np.interp(t,[0,.5,1],[.866,.906,.948]),np.interp(t,[0,.5,1],[-.694,-.628,-.478])],-1);return lo+(hi-lo)*v[...,None]
t,v=np.meshgrid(np.linspace(0,1,17),np.linspace(0,1,7),indexing='ij');B=lampsurf(t,v);n0=unit(A(.45,.1,-1));R_=B-n0*(.004+.014*np.sin(np.pi*v)*np.abs(np.sin(np.pi*t*2)))[...,None]
def fr(S_,m):
    g=grid(S_,m);return g if (facen(g[0],g[1])@n0).sum()>0 else grid(S_,m,flip=True)
V,T,_=fr(R_,CHROME);k=V[T].mean(1);tt=np.repeat(np.arange(16),12);M=np.where((tt>=2)&(tt<14)&(k[:,1]<np.interp(k[:,0],[0,.08,.16],[.858,.880,.92])),HEAD,CHROME)
poly_part('lamps','chassis',[(V,T,M)],lod=3,crease=12).mir=1
poly_part('glasslamp','chassis',[fr(B,GLASS)],lod=3,crease=60).mir=1
brow=smooth_path([lampsurf(np.array(q),np.array(1.))+A(0,.004,-.006) for q in np.linspace(0,1,9)],16);sill=smooth_path([lampsurf(np.array(q),np.array(0.))+A(0,-.003,-.003) for q in np.linspace(0,1,9)],16)
poly_part('lamprim','chassis',[tube(brow,.0085,PLASTIC,8),tube(sill,.005,PLASTIC,6),tube([brow[-1],lampsurf(np.array(1.),np.array(.5))+A(.008,0,.004),sill[-1]],.008,PLASTIC,6)],lod=3).mir=1
# windshield: clear, ridged down the middle, low wings and a tall narrow top; black edge
wy=A(.895,1.00,1.10,1.153,1.180,1.203,1.250,1.300,1.330,1.349);wc=A(-.692,-.618,-.556,-.523,-.507,-.494,-.468,-.440,-.422,-.411);wx=A(.225,.272,.325,.354,.276,.199,.172,.150,.090,.004);we=A(-.440,-.402,-.370,-.353,-.376,-.397,-.402,-.405,-.409,-.411)
yy=np.sort(np.concatenate([np.linspace(.895,1.349,34),wy[1:-1]]));tt=np.linspace(-1,1,21);Y,T_=np.meshgrid(yy,tt,indexing='ij');a_=np.abs(T_);uu=np.linspace(wy[0],wy[-1],455)
def soft(q,k=9):   # round the corners of the outline by about a centimetre
    f=np.interp(uu,wy,q);e=np.concatenate([2*f[0]-f[k:0:-1],f,np.linspace(f[-1],f[-1],k)]);g=np.convolve(e,np.hanning(2*k+3)[1:-1]/np.hanning(2*k+3).sum(),'valid');g[0],g[-1]=f[0],f[-1];return np.interp(Y,uu,g)
xe,zc,ze=soft(wx),soft(wc),soft(we)
dip=.030*np.interp(Y,[.895,1.0],[1,0])*a_**2
D=np.stack([T_*xe,Y+dip,zc+(ze-zc)*(a_*.72+.28*a_**2.2)],-1)
poly_part('glass','chassis',[grid(D,GLASS)],lod=3,crease=22)
ed=[(D[i,-1]) for i in range(2,len(yy))];poly_part('shieldrim','chassis',[tube(np.array(ed+[D[-1,10]]),.0042,RUBBER,7)]+[revolve(D[0,k]+A(0,.022,-.004)+A(np.sign(tt[k])*.0,0,0),unit(A(tt[k]*.8,.5,-.8)),[(0,.008),(.003,.007),(.0035,.001)],RUBBER,10) for k in(12,15,18)],lod=3).mir=1
# mirrors
g=[];mc=A(.405,1.005,-.385)
def fmir(P):
    q=P-mc;d=ell(q,(0,0,-.006),(.074,.052,.034),rot(0,-.12,.18));return smax(d,q[:,2]-.012,.004)
sdf_part('mirror','chassis',fmir,(.32,.94,-.44),(.48,1.07,-.36),.003,520,PLASTIC,3).mir=1
Rm=rot(0,0,.18);V=np.array([mc+Rm@A(0,0,.0165)]+[mc+Rm@A(.065*math.cos(a),.044*math.sin(a),.0165) for a in np.linspace(0,2*np.pi,24,endpoint=False)]);T=np.array([(0,1+i,1+(i+1)%24) for i in range(24)])
poly_part('mirrorface','chassis',[(V,T,CHROME),tube(smooth_path([(.250,.868,-.390),(.285,.905,-.398),(.330,.960,-.398),(.365,.985,-.396)],10),A(.026,.024,.022,.02,.018,.0165,.0155,.015,.014,.013),PLASTIC,10,flat=.6)],lod=3).mir=1

# ---------------------------------------------------------------- tunnel, boards, seat, rack
TZ=A(-.02,.05,.40,.75,1.10,1.40,1.56);TY=A(.520,.536,.548,.562,.584,.606,.618);XI=A(.236,.238,.240,.238,.234,.230,.228);YI=A(.255,.270,.330,.392,.460,.515,.540);XO=A(.262,.385,.358,.332,.300,.274,.262);YO=A(.232,.250,.306,.362,.436,.490,.517)
zs=np.concatenate([[-.30,-.02],np.linspace(.05,1.56,20)]);sec=[]
for z in zs:
    a,b,c,d,e=[float(np.interp(z,TZ,k)) for k in(TY,XI,YI,XO,YO)]
    sec.append([(0,a,z),(.10,a,z),(.214,a,z),(.226,a-.004,z),(.228,a-.022,z),(lerp(.228,b,.6),lerp(a,c,.55),z),(b,c+.02,z),(b+.012,c,z),(lerp(b,d,.6),lerp(c,e,.6),z),(d,e,z)])
sec=np.array(sec);g=grid(sec,TUNNEL);g=g if facen(g[0],g[1])[:,0].sum()>0 else grid(sec,TUNNEL,flip=True)
V,T,_=g;inn=V-A(.004,.006,0);geo_=[g,(inn,T[:,[0,2,1]],TUNNEL)]
E9=sec[:,-1];geo_.append(tube(E9,.0085,TUNNEL,8,sq=.6));geo_.append(tube(sec[:,3]+A(.004,.0,0),.0055,TUNNEL,8,sq=.6));geo_.append(tube(sec[:,8]+A(0,.004,0),.003,TUNNEL,5))
for x in(.045,.135):geo_.append(tube([(x,np.interp(z,TZ,TY)+.003,z) for z in np.linspace(.35,1.55,6)],.004,TUNNEL,6,sq=.6))
rv=[]
for i in range(15):
    z=.12+.095*i;a,b,c=[float(np.interp(z,TZ,k)) for k in(TY,XI,YI)]
    for q in((.32,)if i%2 else (.32,.72)):rv.append(revolve((lerp(.228,b,q)+.0005,lerp(a,c,q),z),(1,.05,0),[(0,.0045),(.0018,.004),(.0026,.001)],ALU,7))
geo_+=rv
# foot board: raised traction plate and perforations, front toe hoop
def deck(x,z):return float(lerp(np.interp(z,TZ,YI),np.interp(z,TZ,YO),np.clip((x-np.interp(z,TZ,XI))/(np.interp(z,TZ,XO)-np.interp(z,TZ,XI)),0,1)))
pl=np.array([[(x,deck(x,z)+(.016 if 0<i<3 else .002),z) for x in(.252,.262,.318,.330)] for i,z in enumerate((.455,.462,.632,.640))]);g=grid(pl,TUNNEL);geo_.append(g if facen(g[0],g[1])[:,1].sum()>0 else grid(pl,TUNNEL,flip=True))
for i in range(5):
    for x in(.272,.290,.308):z=.482+.032*i;geo_.append(revolve((x,deck(x,z)+.0165,z),(0,1,.18),[(0,.0085),(.003,.0078),(.0035,.0056),(.001,.0050),(.001,.001)],TUNNEL,8))
for i in range(9):
    for x in(.268,.294,.320,.346):z=.03+.046*i;geo_.append(revolve((x,deck(x,z)+.0005,z),(0,1,.15),[(0,.0075),(.004,.0062),(.0042,.0044),(.0006,.0040),(.0006,.001)],ALU if i%2 else TUNNEL,7))
geo_.append(tube(smooth_path([(.250,.420,-.030),(.315,.400,-.060),(.378,.330,-.045),(.392,.262,.030),(.386,.258,.12)],14),.0085,TUNNEL,8))
geo_.append(box((.2335,.560,1.418),(.006,.022,.080),ACCENT,.002,rot(-.08,0,0)));geo_.append(box((.2325,.574,1.440),(.006,.012,.042),PLASTIC,.002,rot(-.08,0,0)))
for x,y,z,w,h in((.2335,.482,.262,.052,.028),(.2345,.452,.238,.026,.018),(.2345,.452,.268,.028,.022),(.2345,.452,.298,.026,.018)):geo_.append(brick((x+.001,y-.005,z),(.0012,h,w*(1 if w>.03 else .9)),WHITE if w in(.052,.028) else GRAPH,rot(-.03,0,.02)))
poly_part('tunnel','chassis',geo_,lod=2,crease=30).mir=1
def tr(a,b,r=.0095):return rod(a,b,r,PLASTIC,8)
x=.170;g=[tube(smooth_path([(x,.690,.832),(x,.758,.975),(x,.803,1.080),(x,.806,1.20),(x,.811,1.42),(x-.012,.814,1.462),(x-.05,.816,1.480)],22),.0105,PLASTIC,8,cap=False),tr((x,.795,1.420),(x,.614,1.348)),tr((x,.782,1.273),(x,.614,.995),.008),tr((x,.644,1.350),(x,.592,.832),.0085),tr((x,.641,1.262),(x,.706,1.140),.0065),tr((x,.655,1.045),(x,.735,.930),.0065),tr((x,.614,.995),(x,.592,.99)),
 tube(smooth_path([(.155,1.03,1.146),(.155,.986,1.141),(.155,.860,1.142),(.155,.812,1.085),(.158,.690,.850),(.166,.655,.800),(.172,.570,.808)],24),.0105,PLASTIC,8),tr((.155,.875,1.170),(.158,.600,1.118),.009),
 tube(smooth_path([(.205,.850,.770),(.212,.825,.752),(.210,.740,.755),(.204,.640,.790),(.196,.572,.808)],14),.012,PLASTIC,8)]
for z in(1.348,1.073,.819):y=float(np.interp(z,TZ,TY));g+=[box((x,y+.007,z),(.040,.010,.050),PLASTIC,.003),rod((x,y+.012,z+.034),(x,y+.026,z+.034),.007,PLASTIC,8)]
g.append(tube(smooth_path([(.176,.850,.905),(.205,.905,.895),(.212,.925,.830),(.210,.905,.735),(.200,.858,.680),(.180,.825,.670)],16),.0105,RUBBER,8))
geo=both(g)+[tube([(-.125,.816,1.480),(0,.816,1.486),(.125,.816,1.480)],.0105,PLASTIC,8,cap=False),tr((-x,.806,1.20),(x,.806,1.20)),tr((-x,.690,.832),(x,.690,.832))]
# aluminium tail loop, lamp housing
lp=smooth_path([(.226,.606,1.50),(.232,.604,1.62),(.205,.602,1.690),(.120,.600,1.716),(0,.600,1.722)],18);geo+=both([tube(lp,.0105,TUNNEL,8,cap=False)])
geo+=[loft([(1.440,0,.630,.080,.014),(1.462,0,.655,.098,.036),(1.520,0,.660,.110,.042),(1.560,0,.652,.112,.034),(1.572,0,.650,.104,.028)],PLASTIC,14,.35)]
poly_part('rack','chassis',geo,lod=2,crease=40)
poly_part('lampTail','lamp',[box((0,.652,1.574),(.190,.040,.014),LAMP,.005)],lod=2)
# two-up seat: rider dip, step, passenger hump
ST_=A(.13,.16,.25,.37,.50,.573,.66,.745,.89,.96,1.00,1.03),A(.835,.862,.876,.880,.888,.908,.940,.958,.955,.925,.880,.80)
SB_=A(.12,.17,.30,.41,.69,.85,1.02),A(.80,.775,.705,.665,.645,.690,.790)
def fseat(P):
    x=np.abs(P[:,0]);y,z=P[:,1],P[:,2];top=np.interp(z,*ST_);bot=np.interp(z,*SB_);w=np.interp(z,[.12,.20,.37,.55,.75,.90,1.03],[.115,.140,.170,.190,.200,.190,.160])
    top=top-.040*(x/w)**2-.10*np.maximum(0,x/w-.70)**2
    d=smax((y-top)*.80,x-w-.10*np.maximum(0,.82-y),.035);return smax(smax(d,(bot-y)*.85,.018),np.maximum(.115-z,z-1.025),.025)
def dseat(P):
    x=np.abs(P[:,0]);y,z=P[:,1],P[:,2];top=np.interp(z,*ST_);h=.0004*fbm(P*90,2)
    for s in(np.abs(top-.052-y)*(x>.10),np.abs(z-.585-.6*np.maximum(0,.90-y))+.02*(y<.72),np.abs(z-.80)+.02*(x>.15)):h=h-.0022*np.exp(-(s/.0022)**2)
    return h
sdf_part('seat','chassis',fseat,(-.25,.62,.09),(.25,.99,1.06),.0065,2300,SEAT,2)
geo=[]
def stitch(pts,mat=WHITE,r=.0011):   # dashed thread
    P=smooth_path(pts,int(sum(np.linalg.norm(np.diff(np.asarray(pts,float),axis=0),axis=1))/.012));
    for i in range(0,len(P)-1,2):geo.append(tube([P[i],P[i+1]],r,mat,3))
def seatpt(x,z,off=.0015):
    lo,hi=.6,1.0
    for _ in range(26):
        m=(lo+hi)/2;lo,hi=(m,hi) if fseat(np.array([[x,m,z]]))[0]<0 else (lo,m)
    return A(x,lo+off,z)
for s in(1,-1):
    stitch([seatpt(s*np.interp(z,[.18,.40,.60,.9],[.075,.105,.125,.125]),z) for z in np.linspace(.18,.95,12)])
    geo.append(tube([seatpt(s*np.interp(z,[.18,.40,.60,.9],[.080,.111,.131,.131]),z,.0) for z in np.linspace(.17,.96,14)],.0026,SEAT,5))
geo.append(tube([seatpt(q,.585-.0*abs(q),.0) for q in np.linspace(-.15,.15,9)],.003,SEAT,5));stitch([seatpt(q,.595) for q in np.linspace(-.14,.14,9)])
geo+=[loft([(.05,0,.60,.225,.17),(.20,0,.615,.215,.125),(.45,0,.610,.200,.070),(.75,0,.598,.185,.040),(.80,0,.594,.170,.030)],PLASTIC,18,.42)]   # black base between tank, seat and tunnel
# passenger backrest: thick arch pad
def fback(P):
    x=np.abs(P[:,0]);y=P[:,1];z=P[:,2]-1.133-.10*(P[:,1]-1.10)
    out_=smax(x-.205+.10*np.maximum(0,y-1.06),(y-1.197)+.9*np.maximum(0,x-.10)**2/.10,.045);inn_=np.maximum(x-np.interp(y,[1.0,1.06,1.085],[.118,.108,.03]),y-1.068)
    d=smax(out_,-inn_,.026);d=smax(d,1.004-y,.012);return smax(d,np.abs(z+.05*(x/.2)**2)-.043,.032)
sdf_part('backrest','chassis',fback,(-.22,.99,1.06),(.22,1.21,1.20),.005,1500,SEAT,2)
for s in(1,-1):
    P=np.array([(s*.108,y,1.133+.10*(y-1.10)-.0445-.0146) for y in np.linspace(1.082,1.185,6)]);stitch(P);stitch(P+A(0,0,.088));
poly_part('piping','chassis',geo,lod=2,crease=40)
fl=[loft([(-.300,0,.020,.215,.007),(-.26,0,.014,.222,.008),(-.14,0,.004,.215,.009),(-.04,0,0,.205,.010),(.02,0,0,.200,.012)],RUBBER,12,.30,axis='y')]
for s in(1,-1):
    fl.append(tube([(s*.165,-.02,.010),(s*.150,-.16,.014),(s*.170,-.28,.026)],.006,RUBBER,6));fl.append(tube([(s*.060,-.05,.010),(s*.060,-.27,.026)],.005,RUBBER,6))
    for q in(.07,.16):fl.append(revolve((s*q,-.006,.012),(0,0,1),[(0,.009),(.003,.008),(.0035,.001)],ALU,10))
poly_part('flap','flap',fl,lod=2)

# ---------------------------------------------------------------- front end, skis, suspension
bp=smooth_path([(.196,.618,-1.020),(.178,.602,-1.090),(.150,.570,-1.170),(.110,.556,-1.215),(.050,.553,-1.232),(0,.553,-1.234)],22);tube_=[tube(bp,.0125,CHROME,10,cap=False)]
g=tube_+[skin([(-.640,.655),(-.900,.545),(-.800,.330),(-.600,.300),(-.500,.440)],PLASTIC,-.150,.06),                              # dark bay behind the arms
 (lambda q:(q[0]*A(.62,1,1),q[1],TUNNEL))(film([(-.660,.610),(-.800,.500),(-.770,.345),(-.640,.350),(-.600,.470)],TUNNEL,-.02,.06))]
for y,z in((.555,-.690),(.455,-.755),(.400,-.660),(.470,-.650)):g.append(revolve((.172,y,z),(1,0,0),[(0,.011),(.004,.010),(.005,.001)],STEEL,8))
g+=[film(SIDE['under'],PLASTIC,-.004,.05)]
g+=[rod((.150,.262,-.960),(.150,.248,-.520),.013,STEEL,8),rod((.185,.392,-.960),(.185,.362,-.560),.011,STEEL,8),rod((.120,.262,-.930),(.185,.392,-.930),.012,STEEL,8)]
geo=both(g);geo+=[loft([(-.86,0,.330,.130,.070),(-.60,0,.300,.170,.085),(-.30,0,.290,.200,.090),(.0,0,.320,.215,.090)],PLASTIC,12,.5),rod((-.15,.262,-.94),(.15,.262,-.94),.014,STEEL,8)]
poly_part('front','chassis',geo,lod=2)
sec=[(-.612,0,.250,.030,.006),(-.600,0,.215,.055,.010),(-.560,0,.150,.074,.013),(-.480,0,.085,.086,.015),(-.380,0,.044,.092,.015),(-.260,0,.026,.093,.013),(0,0,.022,.092,.012),(.24,0,.024,.090,.012),(.34,0,.036,.084,.012),(.420,0,.064,.072,.010),(.455,0,.090,.050,.007)]
sk=[loft(sec,PLASTIC,14,.40,sub=1)]
prof=lambda z:float(np.interp(z,[q[0] for q in sec],[q[2] for q in sec]));wid=lambda z:float(np.interp(z,[q[0] for q in sec],[q[3] for q in sec]))
for s in(1,-1):
    zz=np.linspace(-.57,.42,22);sk.append(tube([(s*(wid(z)-.008),prof(z)+.030,z) for z in zz],.0075,PLASTIC,6))
    V=[];
    for z in np.arange(-.42,.40,.030):sk.append(brick((s*(wid(z)-.013),prof(z)+.040,z),(.014,.010,.015),PLASTIC))
    sk.append(tube([(s*.034,prof(z)+.018,z) for z in zz],.006,PLASTIC,5))
sk.append(tube(smooth_path([(0,.215,-.596),(0,.300,-.612),(0,.362,-.572),(0,.392,-.510),(0,.372,-.462),(0,.270,-.375),(0,.140,-.275),(0,.080,-.235)],22),.0125,PLASTIC,8))
sk.append(tube([(0,.004,-.38),(0,-.002,-.30),(0,-.002,.26),(0,.008,.32)],.007,ALU,6))
sk+=[box((0,.055,-.005),(.060,.050,.170),RUBBER,.010),rod((-.050,.085,0),(.052,.085,0),.012,ALU,8),revolve((.050,.085,0),(1,0,0),[(0,.018),(.004,.017),(.006,.010),(.0065,.001)],DIAL,12)]
# cast aluminium spindle, open frame, leaning in towards the arms
def sp(y,z,o=0.):return A(-.040*sstep(.08,.32,y)*1.6+.010+o,y,z)
fr_=[[(.105,-.055),(.200,.022),(.262,.014),(.306,.030)],[(.105,.020-.075),(.105,.020)],[(.105,.020),(.200,-.060),(.262,-.052),(.318,-.020),(.318,.012),(.306,.030)],[(.200,.022),(.195,-.058)],[(.262,.014),(.256,-.050)],[(.105,-.018),(.195,-.02)]]
fr_=[[(.092,.050),(.200,.052),(.262,.044),(.312,.026)],[(.092,-.030),(.205,-.050),(.262,-.046),(.316,-.014)],[(.316,-.014),(.312,.026)],[(.200,.052),(.205,-.050)],[(.255,.044),(.262,-.046)],[(.092,.018),(.202,.000)],[(.092,.050),(.092,-.030)]]
for l in fr_:
    P=np.array([sp(y,z) for y,z in l]);P=np.concatenate([[P[0]],P[1:]]);sk.append(tube(P,.0105,CAST,4,sq=1.,flat=2.5,up=[0,1,.2]))
sk+=[box(sp(.316,.004,-.004),(.050,.026,.052),CAST,.006),box(sp(.205,.070,-.004),(.030,.026,.070),CAST,.005)]
poly_part('ski','ski',sk,lod=3,crease=40).mir=1
poly_part('u_rod','rod',[rod((0,0,0),(0,1,0),1,PLASTIC,10)],lod=3)
sh=[rod((0,.50,0),(0,1,0),1.15,CAST,12),rod((0,.05,0),(0,.62,0),.62,CAST,10),rod((0,.03,0),(0,.075,0),2.0,PLASTIC,12),rod((0,.60,0),(0,.655,0),2.0,PLASTIC,12),rod((0,.66,0),(0,.69,0),1.5,PLASTIC,12),rod((0,.955,0),(0,1.0,0),1.5,PLASTIC,10)]
c=np.linspace(0,1,73);V,T,m=tube(np.stack([1.72*np.cos(c*2*np.pi*7),.075+.53*c,1.72*np.sin(c*2*np.pi*7)],1),1,PLASTIC,6)
ce=np.repeat(.075+.53*c,6);V=V.copy();V[:len(ce),1]=ce+(V[:len(ce),1]-ce)*.020;V[len(ce):,1]=[.075,.605]
q=V[:len(ce)];rr=np.hypot(q[:,0],q[:,2]);kq_=(1.72+(rr-1.72)*.26)/rr;V[:len(ce),0]*=kq_;V[:len(ce),2]*=kq_;sh.append((V,T,m))
poly_part('u_shock','shock',sh,lod=3,crease=60)
# rear suspension, right side, mirrored: slotted rail and wheels
g=[];RT=lambda z:float(np.interp(z,[.10,.20,.34,1.05,1.30,1.47],[.205,.150,.122,.126,.150,.165]));RB=lambda z:float(np.interp(z,[.10,.20,.34,1.35,1.47],[.165,.105,.070,.070,.100]))
zr=np.concatenate([np.linspace(.10,.34,5),np.linspace(.42,1.35,10),[1.47]])
g+=[tube([(.150,RT(z),z) for z in zr],.0085,CAST,6,sq=.6),tube([(.150,RB(z)+.006,z) for z in zr],.0095,CAST,6,sq=.6),tube([(.150,.052,z) for z in np.linspace(.32,1.36,6)],.010,PLASTIC,6),rod((.150,RT(1.47),1.47),(.150,RB(1.47),1.47),.009,CAST,6)]
for z in(.30,.38,.52,.60,.80,.90,.98,1.06,1.20,1.30,1.40):g.append(brick((.150,(RT(z)+RB(z))/2,z),(.010,RT(z)-RB(z),.030),CAST,rot(.25,0,0)))
wh=[(.405,.108,.078,.152),(.709,.108,.078,.152),(1.129,.108,.078,.152),(1.405,.158,.128,.080),(-.10,.375,.085,.080),(1.02,.300,.062,.10)]
for z,y,r,x in wh:
    g.append(revolve((x,y,z),(1,0,0),[(0,.012),(0,r-.008),(.004,r),(.034,r),(.036,r-.012),(.028,r-.018),(.026,r*.34),(.036,r*.30),(.040,.001)],RUBBER,18))
    for j in range(12):
        a=j*2*np.pi/12+.3;p0=A(x+.028,y+math.sin(a)*r*.32,z+math.cos(a)*r*.32);p1=A(x+.029,y+math.sin(a)*(r-.018),z+math.cos(a)*(r-.018));g.append(tube([p0,p1],.0032,STEEL,4,cap=False))
    g.append(revolve((x+.038,y,z),(1,0,0),[(0,.013),(.004,.012),(.006,.001)],ALU,8))
g+=[rod((0,.158,1.405),(.16,.158,1.405),.011,ALU,8),rod((0,.13,.62),(.16,.13,.62),.011,ALU,8),box((.158,.118,.95),(.016,.040,.040),PLASTIC,.004)]
poly_part('susp','root',g,lod=2,crease=42).mir=1
# track, 15 x 144 in: flat run, front ramp to the drivers under the tunnel, return run
rz,cy,R0,Z0=1.405,.158,.140,.225
drv,rd=A(.375,-.10),.095
a=np.linspace(-np.pi/2,np.pi*.60,12);loop=[(cy+R0*math.sin(q),rz+R0*math.cos(q)) for q in a]
b=np.linspace(np.pi*.55,np.pi*1.30,7);loop+=[(drv[0]+rd*math.sin(q),drv[1]+rd*math.cos(q)) for q in b]+[(cy-R0+.06,Z0-.09),(cy-R0+.012,Z0-.03),(cy-R0,Z0+.03)]
LP=np.array(loop);LP=np.concatenate([LP,LP[:1]]);t_=unit(np.gradient(LP,axis=0));t_[0]=t_[-1]=A(0,1.);no=np.stack([-t_[:,1],t_[:,0]],1);no*=np.sign((no*(LP-A(.25,.65))).sum())
ring=np.array([[(-.19,*(p+n*.004)),(.19,*(p+n*.004)),(.19,*(p-n*.006)),(-.19,*(p-n*.006))] for p,n in zip(LP,no)]);g=[rings(ring,RUBBER,cap=False)]
def lug(c,Rm,h=.030):
    out=[]
    for x,w,o in((-.128,.100,0),(0,.124,.012),(.128,.100,0)):out.append(brick(np.asarray(c)+Rm@A(x,h/2,o),(w,h,.011),RUBBER,Rm))
    return out
def along(p0,p1,skip=0):
    d=p1-p0;L=np.linalg.norm(d);n=int(L/.064);u=d/L;ang=math.atan2(u[0],u[1])
    return [(p0+u*(k+.5)*.064,ang) for k in range(n)]
sm=np.linspace(0,1,60);arc=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(LP,axis=0),axis=1))])
def onloop(s):
    i=min(len(LP)-2,max(0,np.searchsorted(arc,s,side='right')-1));q=(s-arc[i])/(arc[i+1]-arc[i]);p=lerp(LP[i],LP[i+1],q);n=unit(lerp(no[i],no[i+1],q));return p,n
end=arc[11]
for s in np.arange(.02,end,.064):
    p,n=onloop(s);g+=lug((0,*(p+n*.003)),rot(math.atan2(n[1],n[0]),0,0))
for s in np.arange(arc[17],arc[-2],.064):
    p,n=onloop(s);g+=lug((0,*(p+n*.003)),rot(math.atan2(n[1],n[0]),0,0))
poly_part('belt','root',g,lod=2,crease=40)
g=[]
for j in range(18):
    g+=lug((0,cy-R0-.003,Z0+j*.064+.032),rot(math.pi,0,0),.018)
    for s in(-1,1):g.append(brick((s*.063,cy-R0-.0025,Z0+j*.064+.032),(.026,.005,.030),ALU))
poly_part('treadB','treadB',g,lod=2)
g=[];p0,p1=LP[11],LP[12];u=unit(p0-p1);n=no[11]
for j in range(12):p=p0-u*(.032+j*.064)+n*.003;g+=lug((0,*p),rot(math.atan2(n[1],n[0]),0,0),.022)
poly_part('treadT','treadT',g,lod=2)

# ---------------------------------------------------------------- rider
def wr(P,s=1.):return s*(.012*np.maximum(0,ridge(P*A(6,11,7)+3))**1.5+.006*np.maximum(0,ridge(P*A(14,22,15)+7))**1.5-.006)
def fleg(P):
    d=chain(P,[A(.095,.955,.430),A(.190,.940,.240),A(.292,.850,.045)],[.118,.102,.086],.03)
    d=smin(d,chain(P,[A(.296,.842,.042),A(.312,.620,.100),A(.312,.420,.170)],[.083,.080,.074],.03),.03)
    d=smin(d,ell(P,(0,.962,.405),(.172,.095,.150)),.05)
    return (d-wr(P))*.85
def fboot(P):
    d=chain(P,[A(.312,.440,.170),A(.314,.350,.160)],[.066,.062],.02);d=smin(d,cone(P,A(.314,.338,.150),A(.318,.316,-.005),.056,.048),.03)
    d=smax(d,.300-P[:,1],.006);sole=rbox(P,(.316,.298,.082),(.054,.013,.142),.012,rot(-.10,0,0));d=smin(d,sole,.003)
    return d-.002*np.exp(-((P[:,1]-.38)/.004)**2)
sdf_part('leg','chassis',fleg,(-.004,.33,-.06),(.41,1.09,.60),.006,1500,PANTS,2).mir=1
kp=lambda P:smax(np.abs(fleg(P))-.007,ell(P,(.318,.800,-.020),(.070,.115,.085)),.004)
sdf_part('knee','chassis',kp,(.22,.67,-.12),(.41,.93,.09),.004,260,PANEL,2).mir=1
sdf_part('boot','chassis',fboot,(.23,.27,-.08),(.40,.52,.26),.005,900,RUBBER,2).mir=1
def ftor(P):
    x=np.abs(P[:,0]);Q=np.stack([x,P[:,1],P[:,2]],1)
    d=smin(ell(P,(0,.05,-.005),(.190,.150,.150)),ell(P,(0,.27,-.035),(.205,.23,.150)),.07)
    d=smin(d,cone(Q,A(0,.440,-.075),A(.165,.462,-.082),.105,.078),.05);d=smin(d,cone(P,A(0,.50,-.090),A(0,.585,-.118),.085,.072),.03)
    d=smax(d,-.012-P[:,1],.012)
    d=d-.004*(1-sstep(.022,.028,np.abs(P[:,1]-.018)))
    return (d-wr(P+A(3,0,0),1.15)*sstep(.03,.07,P[:,1])*(1-sstep(.45,.55,P[:,1])))*.85
def tmat(c):
    x=np.abs(c[:,0]);y=c[:,1];return np.where((y<.045)|(y>.545),PANEL,np.where((y<.33)&(x>.135),PANEL,JACKET))
sdf_part('jacket','torso',ftor,(-.27,-.04,-.24),(.27,.68,.17),.006,2100,JACKET,2,mats=tmat,cuts=[((0,.045,0),(0,1,0)),((0,.545,0),(0,1,0)),((0,.33,0),(0,1,0)),((.135,0,0),(1,0,0)),((-.135,0,0),(1,0,0))])
def fpack(P):
    d=rbox(P,(0,.300,.135),(.128,.180,.062),.045,rot(-.12,0,0));d=smin(d,rbox(P,(0,.225,.190),(.095,.085,.034),.024,rot(-.12,0,0)),.008)
    return d-.35*wr(P*1.5)+.004*np.exp(-((P[:,1]-.395-.1*P[:,2])/.005)**2)
sdf_part('pack','torso',fpack,(-.15,.09,.02),(.15,.52,.25),.005,1300,PANTS,2)
g=[tube(smooth_path([(.085,.480,.090),(.098,.560,.010),(.105,.545,-.110),(.112,.440,-.200),(.118,.300,-.212),(.135,.180,-.160),(.150,.140,.02)],22),.020,PANTS,8,sq=.7,flat=.28,up=[1,0,0])]
geo=both(g)+[tube([(-.098,.342,-.214),(0,.340,-.224),(.098,.342,-.214)],.010,PANTS,6,flat=.4)]
geo.append(tube(smooth_path([(-.090,.262,.226),(0,.268,.232),(.090,.262,.226)],6),.0035,ACCENT,5))
poly_part('straps','torso',geo,lod=2)
def fshell(P):
    x=np.abs(P[:,0]);Q=np.stack([x,P[:,1],P[:,2]],1)
    d=ell(P,(0,.020,.010),(.134,.148,.158));d=smin(d,ell(P,(0,-.040,.020),(.122,.110,.135)),.03)
    jaw=chain(Q,[A(.098,-.055,-.02),A(.076,-.076,-.105),A(.030,-.082,-.152),A(0,-.083,-.158)],[.046,.045,.042,.041],.03);d=smin(d,jaw,.035)
    d=smax(d,-.128-P[:,1],.012)
    d=smax(d,-rbox(Q,(0,.010,-.165),(.098,.046,.090),.030),.006)
    d=smax(d,-ell(P,(0,-.02,-.03),(.100,.110,.115)),.004)
    return d
sdf_part('helmet','head',fshell,(-.16,-.15,-.24),(.16,.19,.19),.004,2300,HELMET,2)
g=[]
Pk=np.array([[[x*(1-.12*t),.102+.028*t-.50*x*x-.018*t*t,-.085-.150*t+.35*x*x] for x in np.linspace(-.105,.105,9)] for t in np.linspace(0,1,5)]);V,T,m=grid(Pk,HELMET);V2=V-A(0,.006,0);g.append((np.concatenate([V,V2]),np.concatenate([T,np.asarray(T)[:,[0,2,1]]+len(V)]),HELMET))
v=np.linspace(-1.05,1.05,15);h=np.linspace(-1,1,7);L=np.array([[[.118*math.sin(a),.012+.043*b*(1-.12*a*a),-.045-.118*math.cos(a)+.012*b*b] for a in v] for b in h]);V,T,m=grid(L,LENS)
if facen(V,T).sum(0)[2]>0:T=np.asarray(T)[:,[0,2,1]]
g.append((V,T,LENS))
rim=np.concatenate([L[0],L[1:-1,-1],L[-1][::-1],L[1:-1,0][::-1],L[0][:1]]);g.append(tube(rim+A(0,0,.003),.0085,PLASTIC,6,cap=False))
st=[(.139*math.sin(a),.010,.010-.160*math.cos(a)*(1 if math.cos(a)<0 else .9)) for a in np.linspace(.85,2*np.pi-.85,30)];g.append(tube(st,.019,PANEL,8,sq=.6,flat=.16,up=[.75,0,-.66]))
for k in range(3):g.append(box((-.035+.035*k,-.084,-.1975),(.020,.022,.006),PLASTIC,.002))
poly_part('visor','head',g,lod=2,crease=50)

# ---------------------------------------------------------------- assembly transforms for AO
def alignM(a,b):
    d=np.asarray(b)-np.asarray(a);L=np.linalg.norm(d);z=-math.asin(d[0]/L);x=math.atan2(d[2],d[1]);return rot(x,0,0)@rot(0,0,z),np.asarray(a)
FAREL=A(.46,1.180,.185)
def world(node,V,isn=False):
    R=np.eye(3);o=A(0,0,0)
    if node=='steering':o=ST
    elif node=='torso':o=A(0,.905,.400)
    elif node=='head':o=A(0,1.587,.278)
    elif node=='ski':o=A(.54,0,-.88)
    elif node=='flap':R=rot(-.60,0,0);o=A(0,.592,1.600)
    elif node=='fore':R,o=alignM(ELBOW+ST,GC+ST)
    elif node=='forefar':R,o=alignM(FAREL,GC+ST)
    elif node=='upper':R,o=alignM(A(.205,1.384,.319),FAREL)
    return V@R.T+(0 if isn else o)
ao_all(world)
atl=[p for p in PARTS if p.f is not None and p.detail is not None]
unwrap(atl,SIZE);img=bake(atl,SIZE);save_png(img,HERE+'/atlas.png')
export(ROOT+'/assets/bin/sled/sled.bin')
json.dump(dict(grip=GC.tolist(),elbow=(ELBOW+ST).tolist(),far=FAREL.tolist(),pad=PC.tolist()),open(HERE+'/rig.json','w'));print(open(HERE+'/rig.json').read())
