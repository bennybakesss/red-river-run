# Builds the snowmobile, gloves and rider. Run: Blender -b --factory-startup -P build.py -- [atlas size]
import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from lib import *
HERE=os.path.dirname(os.path.abspath(__file__));ROOT=os.path.dirname(os.path.dirname(HERE))
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
SIZE=int(args[0]) if args else 1024
bpy.ops.wm.read_factory_settings(use_empty=True)
# material ids, same order as SLED_MATERIALS in sled.js
PAINT,PLASTIC,RUBBER,ALU,STEEL,LEATHER,KNIT,JACKET,PANEL,PANTS,HELMET,LENS,SEAT,LAMP,HEAD,TUNNEL,GLASS,ACCENT=range(18)
ST=A(0,.986,-.217)            # steering pivot
# grip line, right side, steering coordinates
g0,g1=A(.228,.150,.018),A(.422,.158,.070);GX=unit(g1-g0);GC=g0+(g1-g0)*.56
ELBOW=A(.495,1.205,.075)-ST   # rider view elbow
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
_R,_o=alignM(ELBOW+ST,GC+ST);_e=(A(0,1.49,.31)-lerp(ELBOW+ST,GC+ST,.55))@_R;TABA=math.atan2(_e[0],_e[2])+.35  # turned towards the eye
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
bar=[(0,.112,0),(.075,.112,0),(.115,.116,.0),(.155,.133,.004),(.200,.1485,.0105)]
path=smooth_path([(-x,y,z) for x,y,z in bar[::-1]][:-1]+bar,41)
geo=[tube(path,.0112,STEEL,12)]
for s in(1,-1):
    m=(lambda g:g) if s>0 else mirror
    geo.append(m(rod(A(.196,.1475,.0095),g1-GX*.002,.0112,STEEL,12)))
    # moulded grip: flange, ribs and end cap
    prof=[(0,.0112),(.0002,.021),(.0045,.0215),(.006,.0172)]
    L=np.linalg.norm(g1-g0)
    for k in range(20):
        d=.010+k*(L-.018)/20;prof+=[(d,.0160),(d+.0022,.0172),(d+.0055,.0172),(d+.0066,.0160)]
    prof+=[(L-.006,.0165),(L-.005,.0200),(L+.002,.0200),(L+.0045,.0170),(L+.005,.001)]
    geo.append(m(revolve(g0,GX,prof,RUBBER,14)))
poly_part('bar','steering',geo,lod=1)
g=[tube(g0+np.outer(np.linspace(0,1,4),g1-g0),.0168,RUBBER,8),rod(g0,g0+GX*.005,.021,RUBBER,8)]
poly_part('barFar','steering',[tube(path[::3],.0112,STEEL,7)]+both(g),lod=2)
# mountain hoop: strap wound round a tube, ribbed
hp=[(-.142,.120,.004),(-.150,.150,-.006),(-.150,.196,-.022),(-.147,.212,-.028),(-.138,.225,-.032),(-.086,.281,-.052),(-.074,.290,-.056),(-.056,.292,-.058)]
hp=hp+[(0,.293,-.058)]+[(-x,y,z) for x,y,z in hp[::-1]]
n=150;P=smooth_path(hp,n);r=.0128+.0011*(np.arange(n)%3!=0)
r[:3]=.0145;r[-3:]=.0145
poly_part('hoop','steering',[tube(P,r,RUBBER,12,sq=.72)],lod=1,crease=50)
poly_part('hoopFar','steering',[tube(smooth_path(hp,26),.0138,RUBBER,8,sq=.72)],lod=2,crease=60)
# bar pad with clamp blocks and instrument recess
PR=rot(.72,0,0);PC=A(0,.133,.006)
def fpad(P):
    q=(P-PC)@PR   # local: y is the face normal, z runs down the face towards the rider
    x=np.abs(q[:,0]);t=np.stack([x,q[:,1],q[:,2]],1)
    d=rbox(t,(0,0,0),(.080,.030,.043),.012)
    d=smax(d,(x*.80+np.abs(q[:,2])*.60-.0755),.006)                  # clipped corners
    d=smax(d,-rbox(t,(0,.034,-.004),(.0475,.010,.0215),.004),.002)     # display window
    for z in(-.030,.030):
        d=smin(d,rbox(t,(.055,-.004,z),(.013,.030,.011),.005),.003)
    return smin(d,rbox(P,(0,.100,-.002),(.060,.018,.024),.006),.006)
def dpad(P):
    q=(P-PC)@PR;x=np.abs(q[:,0]);h=.00022*fbm(P*420,2)
    e=np.maximum(x-.0535,np.abs(q[:,2]+.004)-.0275);h=h-.0012*np.exp(-(e/.0008)**2)*(q[:,1]>.0)
    h=h-.0010*np.exp(-((q[:,1]-.004)/.0009)**2)
    for z in(-.030,.030):
        r=np.hypot(x-.055,q[:,2]-z);h=h-.002*(1-sstep(.0036,.0042,r))*(q[:,1]>0)
    return h
sdf_part('pad','steering',fpad,(-.092,.060,-.055),(.092,.195,.065),.0012,2600,PLASTIC,3,dpad,None,1.6)
# steering post and boot
geo=[tube(smooth_path([(0,.10,-.002),(0,-.02,-.026),(0,-.16,-.054),(0,-.30,-.082)],10),.0165,STEEL,12),rod((-.040,.098,0),(.040,.098,0),.019,STEEL,12)]
for s in(1,-1):geo+=[rod((s*.030,.085,-.018),(s*.030,.140,-.018),.0045,ALU,8),box((s*.030,.090,0),(.018,.040,.046),STEEL,.004)]
geo.append(revolve((0,-.10,-.043),(0,-1,-.2),[(0,.018),(.004,.030),(.016,.026),(.022,.036),(.036,.030),(.043,.042),(.058,.036),(.066,.050),(.090,.052)],RUBBER,18))
poly_part('post','steering',geo,lod=3)
# controls. Right: throttle block, blade lever, kill switch. Left: brake master cylinder, lever, heat switch.
def bx(x): return np.interp(x,[.115,.155,.2,.228,.422],[.116,.133,.1485,.150,.158]),np.interp(x,[.115,.155,.2,.228,.422],[0,.004,.0105,.018,.070])
def fthr(P):
    y,z=bx(.203);c=A(.203,y,z);R=rot(0,-.2,.12)
    d=rbox(P,c+A(0,.002,.004),(.0175,.023,.024),.007,R)
    d=smin(d,rbox(P,c+A(-.030,.001,.0),(.013,.018,.019),.005,R),.004)
    d=smin(d,cyl(P,c+A(-.030,.012,.004),c+A(-.030,.037,.010),.0088),.003)           # kill switch base
    d=smin(d,cyl(P,c+A(-.004,-.010,.020),c+A(-.002,-.022,.034),.010),.004)          # lever hub
    return smax(d,-(np.hypot((P-c)@R[:,1],(P-c)@R[:,2]+.003)-.0111),.001)
def dctl(P):
    h=.0002*fbm(P*400,2);q=np.abs(P[:,1]-np.interp(np.abs(P[:,0]),[.115,.155,.2,.24],[.116,.133,.1485,.151])-.0005);return h-.0011*np.exp(-(q/.0007)**2)
sdf_part('throttle','steering',fthr,(.150,.095,-.035),(.235,.205,.060),.001,1700,PLASTIC,3,dctl,None,1.7)
def fbrk(P):
    P=P*A(-1,1,1);y,z=bx(.190);c=A(.190,y,z);R=rot(0,-.2,.16)
    d=rbox(P,c+A(0,.001,-.004),(.026,.018,.022),.006,R)
    d=smin(d,rbox(P,c+A(-.008,.010,-.026),(.030,.014,.015),.006,R),.006)       # master cylinder
    d=smin(d,cyl(P,c+A(-.016,.012,-.026),c+A(-.018,.045,-.028),.0215,.004),.003)  # reservoir
    d=smin(d,cyl(P,c+A(-.018,.045,-.028),c+A(-.018,.0505,-.028),.0232,.002),.0012)
    d=smin(d,rbox(P,c+A(.029,.002,.004),(.012,.019,.021),.006,R),.003)          # switch pod
    d=smin(d,cyl(P,c+A(.022,-.004,-.030),c+A(.022,.014,-.030),.009),.004)
    return smax(d,-(np.hypot((P-c)@R[:,1],(P-c)@R[:,2])-.0111),.001)
sdf_part('brake','steering',fbrk,(-.240,.095,-.065),(-.130,.215,.040),.001,2100,PLASTIC,3,dctl,None,1.7)
geo=[]
y,z=bx(.203)
# throttle blade: broad paddle that swings out under the grip
P=smooth_path([(.196,y-.018,z+.028),(.212,y-.030,z+.040),(.236,y-.046,z+.050),(.262,y-.066,z+.060),(.280,y-.086,z+.066)],16)
wd=np.interp(np.linspace(0,1,16),[0,.25,.8,1],[.009,.0125,.0105,.004]);geo.append(tube(P,wd,STEEL,12,sq=.8,flat=.30,up=[0,.35,1]))
# brake lever ahead of the left grip
P=smooth_path([(-.205,.150,-.022),(-.232,.150,-.034),(-.275,.147,-.036),(-.335,.146,-.018),(-.372,.146,.000),(-.384,.149,.006)],20)
wd=np.interp(np.linspace(0,1,20),[0,.15,.85,.95,1],[.010,.0085,.007,.0098,.006]);geo.append(tube(P,wd,STEEL,10,sq=.8,flat=.62,up=[0,1,0]))
# small parking lever with a ball end
P=smooth_path([(-.205,.168,.000),(-.222,.190,-.006),(-.243,.200,-.014)],8);geo.append(tube(P,.0042,STEEL,8));geo.append(revolve((-.238,.199,-.0125),(-1,.25,-.35),[(0,.001),(.002,.0052),(.006,.0072),(.010,.0060),(.013,.001)],PLASTIC,10))
geo.append(revolve((.171,.186,.013),(0,1,.22),[(0,.001),(0,.0098),(.006,.0104),(.009,.0085),(.0098,.001)],ACCENT,16))
for k in range(3):geo.append(box((-.219,.166,.002+.011*k),(.014,.005,.0075),RUBBER,.0015))
# cables
def cab(pts,r=.0034,n=26,m=7,mat=RUBBER):geo.append(tube(smooth_path(pts,n),r,mat,m))
cab([(-.168,.150,-.026),(-.140,.110,-.045),(-.110,.070,-.030),(-.070,.052,-.010),(-.030,.020,-.030),(-.018,-.12,-.060)],.0046)
cab([(-.160,.118,.010),(-.135,.088,.032),(-.095,.080,.040),(-.060,.070,.028),(-.026,.02,-.012),(-.022,-.10,-.04)],.0036)
cab([(.176,.128,.018),(.150,.096,.036),(.108,.082,.040),(.066,.072,.026),(.030,.02,-.010),(.022,-.12,-.05)],.0042)
cab([(.170,.140,-.010),(.140,.112,-.030),(.100,.082,-.034),(.050,.050,-.036),(.024,-.10,-.06)],.0034)
poly_part('levers','steering',geo,lod=3,crease=45)
# tether: coiled cord from the kill switch to a clip on the console rail
def coil(pts,R,r,turns,mat,k=9):
    C=smooth_path(pts,turns*k+1);t=unit(np.gradient(C,axis=0));u=unit(np.cross(t,A(0,0,1)));v=np.cross(t,u);a=np.arange(len(C))*2*np.pi/k
    e=np.minimum(1,np.minimum(np.arange(len(C)),np.arange(len(C))[::-1])/k);return tube(C+(R*e*np.cos(a))[:,None]*u+(R*e*np.sin(a))[:,None]*v,r,mat,5)
poly_part('tether','steering',[coil([(.172,.166,.022),(.182,.120,.050),(.176,.066,.046),(.186,.010,.006),(.176,-.060,-.046),(.150,-.130,-.075)],.0068,.0023,15,RUBBER)],lod=1,crease=60)

# ---------------------------------------------------------------- cowl, chassis coordinates (right half, mirrored)
ztop=lambda z:np.interp(z,[-1.12,-.98,-.80,-.64,-.50,-.40,-.26,-.14,-.05,.02],[.560,.655,.770,.850,.868,.850,.800,.742,.690,.600])
net=[ # rows front to back, columns from the ridge down the side
 [(.000,.560,-1.150),(.085,.553,-1.128),(.150,.525,-1.090),(.190,.480,-1.050),(.185,.430,-1.020)],
 [(.000,.655,-1.000),(.105,.655,-.985),(.205,.625,-.955),(.270,.550,-.920),(.262,.455,-.900)],
 [(.000,.770,-.810),(.125,.770,-.800),(.250,.730,-.780),(.352,.635,-.750),(.345,.470,-.740)],
 [(.000,.862,-.610),(.140,.862,-.600),(.275,.812,-.580),(.415,.700,-.555),(.405,.470,-.560)],
 [(.000,.868,-.430),(.150,.866,-.420),(.285,.815,-.400),(.440,.700,-.370),(.425,.460,-.370)],
 [(.000,.790,-.250),(.160,.800,-.245),(.280,.765,-.235),(.420,.655,-.210),(.408,.440,-.215)],
 [(.000,.720,-.110),(.165,.725,-.100),(.262,.690,-.085),(.365,.590,-.070),(.360,.430,-.080)]]
S=lambda u,v:bspline(net,u,v)
def SS(u,v):  # styling lines pressed into the side
    P=S(u,v);k=np.exp(-((v-.60-.10*(u-.5))/.045)**2);k2=np.exp(-((v-.80+.12*u)/.05)**2);out=np.zeros_like(P);out[...,0]=.014*k-.012*k2;out[...,1]=.008*k;return P+out
geo=[panel(SS,PAINT,26,14,((.03,.03),(.03,.50),(.47,.475),(.50,.05)),lift=.004),        # bonnet
 panel(SS,PAINT,30,18,((.05,.525),(.06,.97),(.52,.97),(.50,.500)),lift=.004),          # front side
 panel(SS,PAINT,26,20,((.515,.375),(.54,.97),(.93,.93),(.90,.385)),lift=.006),         # rear side, flares outwards
 panel(SS,PLASTIC,16,10,((.50,.20),(.505,.355),(.90,.365),(.90,.27)),r=.004,lift=.002)]
poly_part('hood','chassis',geo,lod=1,crease=32).mir=1
geo=[panel(SS,PAINT,16,11,((.03,.03),(.03,.50),(.47,.475),(.50,.05)),lift=.004),panel(SS,PAINT,16,13,((.05,.525),(.06,.97),(.52,.97),(.50,.500)),lift=.004),
 panel(SS,PAINT,15,14,((.515,.375),(.54,.97),(.93,.93),(.90,.385)),lift=.006),panel(SS,PLASTIC,11,9,((.50,.20),(.505,.355),(.90,.365),(.90,.27)),r=.004,lift=.002)]
poly_part('hoodFar','chassis',geo,lod=2,crease=32).mir=1
# dark shell under the gaps, side vents, lamps
geo=[]
u,v=np.meshgrid(np.linspace(0,.97,22),np.linspace(0,1,12),indexing='ij');Q=S(u,v)
du=S(np.clip(u+.01,0,1),v)-S(np.clip(u-.01,0,1),v);dv=S(u,np.clip(v+.01,0,1))-S(u,np.clip(v-.01,0,1));N=unit(np.cross(dv,du));N=N*np.sign((N*A(1,1,0)).sum(2).mean())
B=Q-N*.013;B[:,0,0]=0
def outward(Sx,ax,sg):
    g=grid(Sx,PLASTIC);return g if np.sign(facen(g[0],g[1]).sum(0)[ax])==sg else grid(Sx,PLASTIC,flip=True)
geo.append(outward(B,1,1))
low=np.stack([B[:,-1],B[:,-1]*A(.72,1,1)-A(0,.12,0),B[:,-1]*A(0,1,1)-A(0,.15,0)],1);geo.append(outward(low,1,-1))
for k in range(6):  # louvres in the rear side panel
    a=.60+.045*k;P0=SS(np.array([a,a+.02]),np.array([.66,.86]));n=A(.8,.45,.0);geo.append(tube([P0[0]+n*.007,(P0[0]+P0[1])/2+n*.009,P0[1]+n*.006],[.0045,.006,.004],PLASTIC,6,flat=.5))
for k in range(5):  # bonnet scoop slats
    a=.24+.035*k;P0=SS(np.array([a,a+.02,a+.05]),np.array([.16,.26,.36]));geo.append(tube(P0+A(0,.007,0),[.004,.006,.004],PLASTIC,6,flat=.5))
poly_part('shell','chassis',geo,lod=3,crease=40).mir=1
hl=[panel(SS,HEAD,9,14,((.088,.25),(.104,.52),(.134,.51),(.128,.27)),r=.004,skirt=.02,lift=.012),
 panel(SS,PLASTIC,9,14,((.076,.23),(.092,.54),(.148,.53),(.142,.25)),r=.005,skirt=.02,lift=.0085)]
poly_part('lamps','chassis',hl,lod=3).mir=1
# low tinted deflector for the outside views
u,v=np.meshgrid(np.linspace(0,1,10),np.linspace(-1,1,17),indexing='ij');w=.17-.05*u-.02*u*u
D=np.stack([w*np.sin(v*1.25)*1.12,.850+.150*u-.045*u*v*v-.055*v*v*(1-u),-.60+.17*u+.20*v*v*(1-.1*u)],-1)
poly_part('glass','chassis',[grid(D,GLASS)],lod=2,crease=80)
poly_part('glassrim','chassis',[tube(D[-1],.0045,RUBBER,6)],lod=2)

# ---------------------------------------------------------------- centre console
def wcon(z):return np.interp(z,[-.80,-.62,-.45,-.25,-.10,0],[.090,.135,.158,.170,.172,.165])
def fcon(P):
    x=np.abs(P[:,0]);y=P[:,1];z=P[:,2];w=wcon(z);T=np.stack([x,y,z],1);off=lambda a,b,q:1-sstep(a,b,q)
    top=ztop(z)+.010-.35*np.maximum(0,x-w*.72)
    top=top+.016*sstep(w-.052,w-.040,x)*off(w-.014,w-.002,x)*sstep(-.60,-.52,z)           # side rails
    # deep trench for the steering post
    tw=np.interp(z,[-.52,-.40,-.24,-.05],[.030,.070,.082,.060]);tr=off(tw-.012,tw+.012,x)*sstep(-.50,-.44,z)
    # A-shaped braces cross the trench
    br=np.abs(x-np.interp(z,[-.36,-.10],[.018,.074]))-.0115;brace=off(-.003,.007,br)*sstep(-.37,-.34,z)
    cross=off(.008,.013,np.abs(z+.185))*off(tw-.01,tw+.01,x)
    dep=np.interp(z,[-.50,-.40,-.30,-.10],[.02,.10,.15,.12])
    top=top-tr*dep*(1-.72*np.maximum(brace,cross*.9))
    # recessed trays in the rails
    top=top-.010*off(-.002,.004,np.abs(x-(w-.066))-.012)*off(.044,.05,np.abs(z+.23))
    d=(y-top)*.62
    d=smax(d,(x-w-.004)*.95,.008);d=smax(d,.40-y,.004);d=smax(d,-z-.80,.006);d=smax(d,z-.12*(y-.70),.012)
    # gauge hump just behind the bonnet, vent slots
    d=smin(d,rbox(T,(0,.866,-.515),(.080,.024,.045),.016,rot(.18,0,0)),.012)
    d=smax(d,-rbox(T,(0,.892,-.500),(.050,.012,.007),.003,rot(.18,0,0)),.002)
    d=smax(d,-rbox(T,(0,.888,-.530),(.050,.012,.005),.003,rot(.18,0,0)),.002)
    # ignition key barrel and tether socket on the right, starter knob and switch bank on the left
    d=smin(d,cyl(P,A(.108,.800,-.300),A(.108,.842,-.288),.0165,.003),.003);d=smin(d,cyl(P,A(.112,.760,-.180),A(.114,.800,-.166),.020,.004),.003)
    d=smin(d,cyl(P,A(-.108,.800,-.300),A(-.108,.832,-.290),.015,.003),.003)
    return smin(d,rbox(P,A(-.110,.762,-.170),(.022,.020,.030),.005,rot(.42,0,0)),.004)
def dcon(P):
    x=np.abs(P[:,0]);z=P[:,2];w=wcon(z);h=.00025*fbm(P*260,3);off=lambda a,b,q:1-sstep(a,b,q)
    h=h-.0016*np.exp(-((x-(w-.020))/.0010)**2)*(z>-.60)                      # moulding split
    for zz in(-.42,-.335,-.135):h=h-.0014*np.exp(-((z-zz)/.0010)**2)*sstep(w-.075,w-.070,x)
    for cx,cz in((w-.030,-.45),(w-.030,-.30),(w-.030,-.155),(w-.030,-.06)):
        r=np.hypot(x-cx,z-cz);h=h-.0030*off(.0055,.0062,r)+.0026*off(.0040,.0044,r)*(1-.8*off(.0014,.0018,r))
    # ribbed rubber trays
    k=off(.011,.012,np.abs(x-(w-.066)))*off(.041,.043,np.abs(z+.23));return h+k*.0011*np.cos(z*2*np.pi/.0085)
sdf_part('console','chassis',fcon,(-.185,.39,-.815),(.185,.925,.05),.0026,9500,PLASTIC,1,dcon,None,1.0)
sdf_part('consoleFar','chassis',fcon,(-.185,.39,-.815),(.185,.925,.05),.004,1500,PLASTIC,2)
geo=[rod((.108,.838,-.289),(.108,.852,-.285),.0045,ALU,8),box((.108,.862,-.282),(.022,.020,.006),PLASTIC,.002,rot(.3,.6,0)),
 revolve((.114,.798,-.1665),(.02,1,.33),[(0,.001),(0,.0155),(.010,.0165),(.014,.013),(.0145,.001)],ACCENT,16),
 revolve((-.108,.830,-.2905),(0,1,.3),[(0,.001),(0,.008),(.006,.008),(.007,.0135),(.016,.0125),(.018,.001)],RUBBER,14)]
for k in range(3):geo.append(box((-.110,.7855-.0085*k,-.183+.0185*k),(.026,.010,.013),RUBBER,.002,rot(.42,0,0)))
poly_part('knobs','chassis',geo,lod=1,crease=45)

# ---------------------------------------------------------------- tunnel, boards, seat, bumper
geo=[loft([(-.40,0,.352,.236,.125),(-.05,0,.374,.226,.122),(.38,0,.402,.220,.106),(.94,0,.464,.220,.066),(1.38,0,.512,.220,.030),(1.425,0,.521,.214,.018)],TUNNEL,16,.24)]
g=[tube([(.224,.488,-.02),(.226,.524,.55),(.224,.536,1.36)],.0075,ALU,8),tube([(.224,.262,-.08),(.224,.306,.32),(.224,.414,.91),(.224,.486,1.36)],.008,ALU,8)]
for i in range(12):
    z=.06+.105*i;g.append(revolve((.2205,.470+.045*z,z),(1,0,0),[(0,.0055),(.002,.005),(.003,.001)],ALU,8))
# running board: perforated rail with traction teeth
g.append(tube([(.236,.300,-.20),(.236,.292,.0),(.236,.340,.62)],.008,ALU,6));g.append(tube(smooth_path([(.300,.262,-.22),(.352,.262,-.12),(.358,.270,.02),(.357,.345,.60),(.300,.392,.80),(.232,.420,.92)],20),.0125,STEEL,10))
g.append(tube([(.300,.268,-.12),(.300,.276,.02),(.300,.346,.62)],.0055,STEEL,6))
for i in range(13):
    z=-.10+i*.057;y=.272+.128*max(0,z);g.append(brick((.297,y,z),(.120,.010,.016),STEEL,rot(-.12,0,0)))
    for q in(.262,.282,.302,.322,.342):g.append(brick((q,y+.007,z),(.006,.009,.014),ALU))
g.append(tube(smooth_path([(.180,.560,.92),(.182,.600,1.02),(.182,.606,1.30),(.150,.606,1.42)],10),.0095,STEEL,8))
g.append(tube(smooth_path([(.226,.530,1.05),(.236,.538,1.40),(.222,.540,1.485),(.160,.540,1.515),(0,.540,1.518)],14),.0135,STEEL,10,cap=False))
g.append(box((.105,.541,1.06),(.110,.010,.50),TUNNEL,.003,rot(-.035,0,0)))
for k in range(4):g.append(box((.05+.035*k,.549,1.06),(.010,.008,.46),RUBBER,.002,rot(-.035,0,0)))
geo+=both(g);geo.append(tube([(-.150,.606,1.42),(0,.606,1.428),(.150,.606,1.42)],.0095,STEEL,8))
geo+=[box((0,.578,1.372),(.250,.052,.085),PLASTIC,.012,rot(.28,0,0))]   # tail lamp housing
poly_part('tunnel','chassis',geo,lod=2,crease=40)
poly_part('lampTail','lamp',[box((0,.581,1.412),(.205,.030,.016),LAMP,.005,rot(.28,0,0))],lod=2)
# narrow seat: smooth body, piped seams, grippy side panels
def fseat(P):
    x=np.abs(P[:,0]);y=P[:,1];z=P[:,2]
    top=np.interp(z,[-.10,.0,.20,.45,.70,.84,.90],[.690,.712,.705,.715,.745,.742,.700]);w=np.interp(z,[-.10,.1,.45,.80,.90],[.095,.120,.150,.140,.110])
    top=top-.9*np.maximum(0,x-w*.45)**2/w*2.2
    d=smax((y-top)*.9,(x-w-.10*np.maximum(0,.70-y))*.9,.035);d=smax(d,np.maximum(.44-y,-.10-z),.02);return smax(d,(z-.90+.25*(.74-y)),.03)
def smat(c):return np.where((np.abs(c[:,0])>.112),RUBBER,SEAT)
sdf_part('seat','chassis',fseat,(-.21,.42,-.13),(.21,.78,.94),.006,1500,SEAT,2,cuts=[((.112,0,0),(1,0,0)),((-.112,0,0),(1,0,0))],mats=smat)
geo=[]
for s in(1,-1):geo.append(tube([(s*.113,np.interp(z,[-.10,.0,.20,.45,.70,.84],[.665,.690,.685,.700,.728,.722]),z) for z in np.linspace(-.06,.82,14)],.0032,STEEL,5))
geo.append(tube([(-.10,.733,.60),(0,.742,.60),(.10,.733,.60)],.003,STEEL,5))
poly_part('piping','chassis',geo,lod=2)
# snow flap
fl=[loft([(-.392,0,.030,.150,.007),(-.372,0,.026,.196,.008),(-.281,0,.010,.206,.010),(-.12,0,0,.212,.010),(.008,0,0,.218,.016)],RUBBER,12,.30,axis='y')]
for s in(1,-1):
    fl.append(tube([(s*.180,-.03,.012),(s*.160,-.26,.021),(s*.128,-.36,.036)],.006,RUBBER,6));fl.append(tube([(s*.060,-.05,.012),(s*.060,-.34,.030)],.005,RUBBER,6))
    fl.append(revolve((s*.150,-.006,.014),(0,0,1),[(0,.009),(.003,.008),(.0035,.001)],ALU,10))
fl.append(box((0,-.19,.017),(.076,.20,.006),PLASTIC,.002,rot(-.055,0,0)))
poly_part('flap','flap',fl,lod=2)

# ---------------------------------------------------------------- front end, skis, suspension
g=[tube(smooth_path([(.262,.520,-.90),(.232,.470,-1.10),(.150,.452,-1.195),(0,.448,-1.215)],14),.0145,STEEL,10,cap=False),tube(smooth_path([(.205,.545,-1.06),(.140,.560,-1.150),(0,.565,-1.172)],8),.009,STEEL,8,cap=False),
 rod((.150,.455,-1.190),(.140,.560,-1.148),.008,STEEL,8),rod((.163,.230,-1.034),(.126,.420,-.968),.018,STEEL,8),rod((.163,.230,-1.034),(.163,.350,-.62),.016,STEEL,8),rod((.163,.340,-1.034),(.163,.350,-.62),.014,STEEL,8)]
geo=both(g);geo+=[rod((-.163,.231,-1.032),(.163,.231,-1.032),.019,STEEL,8),loft([(-1.10,0,.330,.110,.075),(-.95,0,.320,.170,.100),(-.60,0,.315,.200,.110),(-.36,0,.335,.225,.120)],PLASTIC,12,.5)]
poly_part('front','chassis',geo,lod=2)
sec=[(-.700,0,.205,.020,.006),(-.690,0,.190,.050,.008),(-.640,0,.135,.074,.009),(-.560,0,.078,.086,.010),(-.450,0,.036,.090,.010),(-.320,0,.023,.090,.010),(.0,0,.021,.090,.010),(.30,0,.021,.088,.010),(.380,0,.036,.080,.009),(.420,0,.062,.066,.007)]
sk=[loft(sec,PLASTIC,14,.40,sub=1)]
for s in(1,-1):
    sk.append(tube([(s*.080,.044+y,z) for z,y in((-.62,.075),(-.54,.030),(-.44,.002),(-.30,-.010),(.30,-.010),(.38,.006))],.0085,PLASTIC,6))
    sk.append(tube([(s*.030,.040+y,z) for z,y in((-.60,.075),(-.52,.033),(-.42,.004),(-.28,-.006),(.28,-.006),(.36,.006))],.007,PLASTIC,6))
sk.append(tube(smooth_path([(-.052,.150,-.640),(-.050,.200,-.655),(-.030,.235,-.640),(0,.242,-.632),(.030,.235,-.640),(.050,.200,-.655),(.052,.150,-.640)],16),.0095,PAINT,8))
sk.append(tube([(0,.008,-.38),(0,.004,-.30),(0,.004,.26),(0,.010,.32)],.007,ALU,6))
sk+=[box((0,.055,-.005),(.070,.050,.150),RUBBER,.010),rod((-.050,.088,0),(.050,.088,0),.013,ALU,8),box((.034,.085,0),(.008,.060,.090),STEEL,.004),box((-.034,.085,0),(.008,.060,.090),STEEL,.004),
 tube([(0,.095,0),(0,.150,-.004),(0,.225,-.010),(0,.305,-.018)],[.022,.018,.017,.015],STEEL,10),box((0,.190,.045),(.018,.020,.080),STEEL,.004)]
for h in(.197,.285):sk.append(rod((-.030,h,-.006),(.030,h,-.006),.013,ALU,8))
poly_part('ski','ski',sk,lod=3,crease=40).mir=1
poly_part('u_rod','rod',[rod((0,0,0),(0,1,0),1,STEEL,10)],lod=3)
sh=[rod((0,.52,0),(0,1,0),.9,ALU,10),rod((0,.05,0),(0,.62,0),1.15,STEEL,12),rod((0,.04,0),(0,.10,0),2.5,STEEL,12),rod((0,.80,0),(0,.86,0),2.5,STEEL,12)]
c=np.linspace(0,1,73);V,T,m=tube(np.stack([2.1*np.cos(c*2*np.pi*8),.09+.72*c,2.1*np.sin(c*2*np.pi*8)],1),1,PAINT,6)
ce=np.repeat(.09+.72*c,6);V=V.copy();V[:len(ce),1]=ce+(V[:len(ce),1]-ce)*.035;V[len(ce):,1]=[.09,.81];sh.append((V,T,m))
poly_part('u_shock','shock',sh,lod=3,crease=60)
# rear suspension, right side, mirrored
g=[tube(smooth_path([(.16,.207,-.14),(.16,.158,-.025),(.16,.102,.15),(.16,.085,.31),(.16,.085,1.01),(.16,.122,1.19)],16),.017,ALU,8,sq=.6),tube([(.16,.056,.25),(.16,.056,1.10)],.011,PLASTIC,6)]
for z,y,r in((-.11,.162,.100),(.179,.122,.070),(.433,.121,.072),(.817,.128,.075),(1.166,.162,.112),(.769,.311,.064)):
    g.append(revolve((.128,y,z),(1,0,0),[(0,.012),(0,r-.008),(.004,r),(.042,r),(.044,r-.014),(.034,r-.022),(.032,r*.34),(.044,r*.30),(.048,.001)],RUBBER,16))
    for j in range(5):
        a=j*2*np.pi/5+.3;g.append(tube([(.162,y+math.sin(a)*r*.30,z+math.cos(a)*r*.30),(.162,y+math.sin(a)*(r-.018),z+math.cos(a)*(r-.018))],.0065,ALU,5,cap=False))
g.append(rod((0,.162,1.166),(.18,.162,1.166),.011,ALU,8));g.append(rod((0,.122,.62),(.16,.122,.62),.011,ALU,8))
poly_part('susp','root',g,lod=2,crease=42).mir=1
# track. The lugs repeat every .064 m so the moving runs can slide by one pitch.
rz,fy,R0,cy=1.166,-.11,.126,.162
def lug(c,Rm,h=.022):
    out=[]
    for x,w,o in((-.128,.096,0),(0,.120,.010),(.128,.096,0)):out.append(brick(np.asarray(c)+Rm@A(x,h/2,o),(w,h,.011),RUBBER,Rm))
    return out
g=[];n=11
for e in(0,1):
    zc=rz if e else fy
    a=np.linspace(0,np.pi,n+1)+(0 if e else np.pi)
    ring=np.array([[[x,cy-r*math.cos(q),zc+r*math.sin(q)] for x,r in((-.19,R0+.004),(.19,R0+.004),(.19,R0-.006),(-.19,R0-.006))] for q in a]);g.append(rings(ring,RUBBER))
    for j in range(6):
        q=np.pi*(j+.5)/6+(0 if e else np.pi);g+=lug((0,cy-(R0+.003)*math.cos(q),zc+(R0+.003)*math.sin(q)),rot(math.pi-q,0,0))
g+=[box((0,cy+R0-.001,(rz+fy)/2),(.38,.010,rz-fy),RUBBER,.002),box((0,cy-R0+.001,(rz+fy)/2),(.38,.010,rz-fy),RUBBER,.002)]
poly_part('belt','root',g,lod=2,crease=40)
g=[]
for j in range(20):
    g+=lug((0,cy-R0-.004,fy+j*.064+.032),rot(math.pi,0,0),.018)
    for s in(-1,1):g.append(brick((s*.063,cy-R0-.0035,fy+j*.064+.032),(.026,.005,.030),ALU))
poly_part('treadB','treadB',g,lod=2)
g=[]
for j in range(20):g+=lug((0,cy+R0+.003,fy+j*.064+.032),rot(0,0,0),.018)
poly_part('treadT','treadT',g,lod=2)

# ---------------------------------------------------------------- rider
def wr(P,s=1.):return s*(.012*np.maximum(0,ridge(P*A(6,11,7)+3))**1.5+.006*np.maximum(0,ridge(P*A(14,22,15)+7))**1.5-.006)
def fleg(P):
    d=chain(P,[A(.075,.745,.300),A(.155,.755,.120),A(.232,.680,-.085)],[.120,.104,.088],.03)
    d=smin(d,chain(P,[A(.236,.672,-.088),A(.262,.520,-.02),A(.270,.395,.055)],[.084,.081,.078],.03),.03)
    d=smin(d,ell(P,(0,.790,.262),(.172,.105,.150)),.05)
    return (d-wr(P))*.85
def fboot(P):
    d=chain(P,[A(.272,.420,.070),A(.275,.330,.060)],[.066,.062],.02);d=smin(d,cone(P,A(.277,.318,.050),A(.280,.300,-.105),.056,.048),.03)
    d=smax(d,.283-P[:,1],.006);sole=rbox(P,(.278,.284,-.018),(.054,.013,.142),.012);d=smin(d,sole,.003)
    return d-.002*np.exp(-((P[:,1]-.36)/.004)**2)
sdf_part('leg','chassis',fleg,(-.004,.31,-.20),(.38,.93,.45),.006,1500,PANTS,2).mir=1
kp=lambda P:smax(np.abs(fleg(P))-.007,ell(P,(.262,.640,-.150),(.070,.115,.085)),.004)
sdf_part('knee','chassis',kp,(.17,.51,-.25),(.34,.77,-.05),.004,260,PANEL,2).mir=1
sdf_part('boot','chassis',fboot,(.19,.26,-.18),(.36,.50,.15),.005,900,RUBBER,2).mir=1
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
FAREL=A(.47,1.150,.075)
def world(node,V,isn=False):
    R=np.eye(3);o=A(0,0,0)
    if node=='steering':o=ST
    elif node=='torso':o=A(0,.744,.256)
    elif node=='head':o=A(0,1.426,.134)
    elif node=='ski':o=A(.54,0,-.88)
    elif node=='flap':R=rot(-.464,0,0);o=A(0,.545,1.407)
    elif node=='fore':R,o=alignM(ELBOW+ST,GC+ST)
    elif node=='forefar':R,o=alignM(FAREL,GC+ST)
    elif node=='upper':R,o=alignM(A(.205,1.223,.175),FAREL)
    return V@R.T+(0 if isn else o)
ao_all(world)
atl=[p for p in PARTS if p.f is not None and p.detail is not None]
unwrap(atl,SIZE);img=bake(atl,SIZE);save_png(img,HERE+'/atlas.png')
export(ROOT+'/assets/bin/sled/sled.bin')
json.dump(dict(grip=GC.tolist(),elbow=(ELBOW+ST).tolist(),far=FAREL.tolist(),pad=PC.tolist()),open(HERE+'/rig.json','w'));print(open(HERE+'/rig.json').read())
