# Original procedural winter trees, rendered to flat maps. blender -b --factory-startup -P gen.py -- out cell,cell
import bpy,sys,os,math,time
import numpy as np
import OpenImageIO as oiio
argv=sys.argv[sys.argv.index('--')+1:]
OUT=argv[0];ONLY=argv[1].split(',') if len(argv)>1 else None
SS=1
from mathutils import kdtree,Vector
def nz(v):return v/np.maximum(1e-9,np.linalg.norm(v,axis=-1,keepdims=True))
class Mesh:
    def __init__(s):s.v=[];s.f=[];s.c=[];s.n=0
    def add(s,v,f,c):
        v=np.asarray(v,float).reshape(-1,3);f=np.asarray(f,int).reshape(-1,3)
        c=np.broadcast_to(np.asarray(c,float),(len(v),3))
        s.v.append(v);s.f.append(f+s.n);s.c.append(c);s.n+=len(v)
    def tubes(s,a,b,ra,rb,col,sides=4):
        a=np.asarray(a,float);b=np.asarray(b,float);n=len(a)
        if not n:return
        ra=np.broadcast_to(ra,(n,));rb=np.broadcast_to(rb,(n,));d=nz(b-a)
        ref=np.where(np.abs(d[:,2:3])>.9,np.array([[1.,0,0]]),np.array([[0,0,1.]]))
        u=nz(np.cross(d,ref));w=np.cross(d,u)
        t=np.arange(sides)*2*math.pi/sides
        ring=np.cos(t)[None,:,None]*u[:,None]+np.sin(t)[None,:,None]*w[:,None]
        A=a[:,None]+ring*ra[:,None,None];B=b[:,None]+ring*rb[:,None,None]
        v=np.concatenate([A,B],1).reshape(-1,3)
        k=np.arange(sides);q=(k+1)%sides
        f=np.concatenate([np.stack([k,q,q+sides],1),np.stack([k,q+sides,k+sides],1)])
        F=(f[None]+(np.arange(n)*2*sides)[:,None,None]).reshape(-1,3)
        col=np.asarray(col,float)
        c=np.repeat(np.broadcast_to(col,(n,3)),2*sides,0)
        s.add(v,F,c)
    def build(s,name):
        v=np.concatenate(s.v);f=np.concatenate(s.f);c=np.concatenate(s.c)
        m=bpy.data.meshes.new(name);m.vertices.add(len(v));m.vertices.foreach_set('co',v.ravel().astype(np.float32))
        m.loops.add(f.size);m.loops.foreach_set('vertex_index',f.ravel().astype(np.int32))
        m.polygons.add(len(f));m.polygons.foreach_set('loop_start',np.arange(0,f.size,3,dtype=np.int32))
        m.polygons.foreach_set('use_smooth',np.ones(len(f),bool))
        at=m.color_attributes.new('Col','FLOAT_COLOR','POINT');at.data.foreach_set('color',np.concatenate([c,np.ones((len(c),1))],1).ravel().astype(np.float32))
        m.update();m.validate();o=bpy.data.objects.new(name,m);bpy.context.scene.collection.objects.link(o);m.materials.append(MAT)
        return o
SNOW=np.array([.88,.90,.93])
ICO=None
def ico():
    global ICO
    if ICO is None:
        import bmesh
        bm=bmesh.new();bmesh.ops.create_icosphere(bm,subdivisions=3,radius=1);bm.verts.ensure_lookup_table()
        ICO=(np.array([v.co[:] for v in bm.verts]),np.array([[v.index for v in f.verts] for f in bm.faces]));bm.free()
    return ICO
def blobs(M,P,D,L,W,H,rng,col=SNOW):
    """Soft irregular snow pillows. P centre, D long axis, sizes half extents."""
    V,F=ico();n=len(P)
    if not n:return
    D=nz(D);side=nz(np.cross(D,np.array([[0,0,1.]])));up=np.cross(side,D)
    k=rng.normal(size=(n,3,3))*2.3;ph=rng.uniform(0,6.28,(n,3))
    s=1+.21*np.sin(np.einsum('nij,vj->nvi',k,V)+ph[:,None]).sum(2)
    X=V[None,:,0]*s*L[:,None];Y=V[None,:,1]*s*W[:,None];Z=V[None,:,2]*s;Z=np.where(Z<0,Z*.42,Z)*H[:,None]
    # sag over the edge of the bough
    Z=Z-.32*H[:,None]*(V[None,:,1]**2+.6*V[None,:,0]**2)
    v=P[:,None]+X[...,None]*D[:,None]+Y[...,None]*side[:,None]+Z[...,None]*up[:,None]
    M.add(v,(F[None]+(np.arange(n)*len(V))[:,None,None]).reshape(-1,3),col)
def branch_snow(M,a,b,ra,rb,rng,amount=1.):
    d=nz(b-a);flat=1-np.abs(d[:,2]);keep=(flat>.12)&(rng.random(len(a))<np.clip(amount*(.25+1.2*flat)*np.clip(ra/.022,.22,1),0,1))
    a,b,ra,rb,flat=a[keep],b[keep],ra[keep],rb[keep],flat[keep]
    if not len(a):return
    t=np.clip(.5+flat,0,1.2);h=(.30*ra+.0045)*t*rng.uniform(.5,1.3,len(a))
    up=np.array([[0,0,1.]])
    M.tubes(a+up*(ra*.60+h*.5)[:,None],b+up*(rb*.60+h*.5)[:,None],ra*.60+h*.55,rb*.60+h*.45,SNOW,6)

def grow(rng,H,env,start,tips,step=.16,infl=2.2,kill=.36,up=.12,stems=1,wander=.16):
    """Space colonisation inside the crown envelope env(n,rng)->points."""
    pts=env(tips,rng);nodes=[];par=[]
    for s in range(stems):
        a=2*math.pi*s/stems+rng.uniform(0,6);tilt=0 if stems==1 else rng.uniform(.12,.26)
        p=np.array([math.cos(a)*.10*(stems>1),math.sin(a)*.10*(stems>1),-.12]);d=nz(np.array([math.cos(a)*tilt,math.sin(a)*tilt,1.]))
        prev=-1;top=start*H*rng.uniform(.85,1.15)
        while p[2]<top:
            nodes.append(p.copy());par.append(prev);prev=len(nodes)-1
            d=nz(d*[.93,.93,1]+rng.normal(size=3)*np.array([.028,.028,0]));p=p+d*step
    alive=np.ones(len(pts),bool)
    for it in range(170):
        N=np.array(nodes);kd=kdtree.KDTree(len(N))
        for i,q in enumerate(N):kd.insert(q,i)
        kd.balance();acc={}
        idx=np.nonzero(alive)[0]
        if len(idx)<8:break
        for i in idx:
            _,j,dist=kd.find(pts[i])
            if dist<kill:alive[i]=False;continue
            if dist<infl or it<18:acc.setdefault(j,[]).append((pts[i]-N[j])/dist)
        if not acc:break
        grew=0
        for j,l in acc.items():
            d=np.sum(l,0)/len(l);inert=nz(N[j]-N[par[j]]) if par[j]>=0 else np.array([0,0,1.])
            d=nz(nz(d)+.55*inert+np.array([0,0,up])+rng.normal(size=3)*wander)
            q=N[j]+d*step
            if kd.find(q)[2]<step*.45:continue
            nodes.append(q);par.append(j);grew+=1
        if not grew:break
    return np.array(nodes),np.array(par)
def radii(nodes,par,r0,power=2.35,rtip=.006):
    n=len(nodes);acc=np.zeros(n);kids=np.zeros(n,int)
    for i in range(n-1,-1,-1):
        if kids[i]==0:acc[i]=rtip**power
        if par[i]>=0:acc[par[i]]+=acc[i];kids[par[i]]+=1
    r=acc**(1/power);s=r0/max(r.max(),1e-6)
    k=np.clip((r-rtip)/(r.max()-rtip),0,1);return r*(1+(s-1)*k**.6),kids
SK={}
def skeleton(N,P,R):
    # main wood as short polylines [x,y,z,r]; matches the painted cards exactly
    kids={}
    for i,p in enumerate(P):kids.setdefault(int(p),[]).append(i)
    todo=[(None,i) for i in kids.get(-1,[])];out=[]
    while todo:
        pa,i=todo.pop(0);ch=([pa] if pa is not None else [])+[i]
        while i in kids:
            k=sorted(kids[i],key=lambda q:-R[q])
            for q in k[1:]:
                if R[q]>.030:todo.append((i,q))
            i=k[0]
            if R[i]<.017:break
            ch.append(i)
        c=np.array([[*N[q],R[q]] for q in ch])
        if pa is not None:c[0,3]=min(c[0,3],c[1,3]*1.25)
        def rdp(a):
            if len(a)<3:return [a[0],a[-1]]
            d=nz(a[-1,:3]-a[0,:3]);v=a[:,:3]-a[0,:3];e=np.linalg.norm(v-(v@d)[:,None]*d,axis=1);j=int(e.argmax())
            return [a[0],a[-1]] if e[j]<.085 else rdp(a[:j+1])[:-1]+rdp(a[j:])
        if np.linalg.norm(c[-1,:3]-c[0,:3])>.9:out.append([[round(float(x),3) for x in p] for p in rdp(c)])
    out.sort(key=lambda c:-c[0][3]);return out[:12]
def deciduous(seed,H,env,start,tips,bark,twig,r0,up=.12,stems=1,snow=1.,twigs=3,twiglen=.42,frost=.035,step=.16,wander=.16,droop=0):
    rng=np.random.default_rng(seed);M=Mesh();N,P=grow(rng,H,env,start,tips,step=step,up=up,stems=stems,wander=wander)
    # keep the root on the axis and fit the height
    N[:,2]*=H/(N[:,2].max()+.35)
    R,kids=radii(N,P,r0);i=np.nonzero(P>=0)[0];a,b=N[P[i]],N[i];ra,rb=np.maximum(R[P[i]]*.96,R[i]),R[i]
    ra=np.minimum(ra,R[i]*1.35)
    # root flare
    fl=lambda z:1+.55*np.exp(-np.maximum(0,z)/.22)
    ra=ra*fl(a[:,2]);rb=rb*fl(b[:,2])
    k=np.clip(rb/.05,0,1)[:,None];col=np.array(bark)*k+np.array(twig)*(1-k);col=col*np.where(k>.35,1.,rng.uniform(.8,1.2,(len(a),1)))
    big=rb>.028
    M.tubes(a[big],b[big],ra[big],rb[big],col[big],10);M.tubes(a[~big],b[~big],ra[~big],rb[~big],col[~big],5)
    branch_snow(M,a,b,ra,rb,rng,snow)
    SK[seed]=skeleton(N,P,R)
    # fine twigs from thin wood, two orders
    thin=np.nonzero(R[i]<.020)[0];base=[];dirs=[];ln=[]
    for t in range(twigs*2):
        sel=thin[rng.random(len(thin))<.85]
        d=nz(b[sel]-a[sel]);r=rng.normal(size=d.shape);r=nz(r-d*(r*d).sum(1,keepdims=True))
        dirs.append(nz(d*.75+r*rng.uniform(.4,1.,(len(sel),1))+np.array([0,0,.32-droop])));base.append(a[sel]+(b[sel]-a[sel])*rng.random((len(sel),1)));ln.append(twiglen*rng.uniform(.45,1.2,len(sel)))
    p=np.concatenate(base);d=np.concatenate(dirs);l=np.concatenate(ln);rad=np.full(len(p),.0078)
    for order in range(2):
        q=p
        for seg in range(3):
            e=nz(d+rng.normal(size=d.shape)*.16+np.array([0,0,.05-droop*.3]))
            w=q+e*(l/3)[:,None];r1=rad*(1-.22*seg);c=np.array(twig)*rng.uniform(.75,1.25,(len(q),1))
            fz=(rng.random(len(q))<frost)[:,None];c=np.where(fz,c*.4+SNOW*.5,c)
            M.tubes(q,w,r1,r1*.78,c,3)
            if order==0 and snow>.3:branch_snow(M,q,w,r1*.8,r1*.7,rng,snow*.30)
            if seg==1:m=w.copy();md=e.copy()
            q=w;d=e
        if order==0:
            s=np.concatenate([np.nonzero(rng.random(len(m))<.9)[0],np.nonzero(rng.random(len(m))<.6)[0]]);r=nz(rng.normal(size=md.shape));p=m[s];d=nz(md[s]+r[s]*.75);l=l[s]*.62;rad=rad[s]*.8
    # pillows in the crotches and on the thick limbs
    lim=np.nonzero((R[i]>.03)&(np.abs(nz(b-a)[:,2])<.72))[0];lim=lim[rng.random(len(lim))<.34*snow]
    if len(lim):blobs(M,(a[lim]+b[lim])/2+np.array([0,0,1])*(R[i][lim]*.85)[:,None],b[lim]-a[lim],rng.uniform(.08,.2,len(lim)),R[i][lim]*.8+.012,R[i][lim]*.5+.022,rng)
    return M
def shell(fn,zlo,zhi,wx,skew=0.,fill=.62):
    """Crown envelope: radius profile fn(t), biased towards the outside."""
    def env(n,rng):
        o=[]
        while len(o)<n:
            t=rng.random();r=fn(t)*wx*rng.random()**fill;a=rng.uniform(0,6.283)
            lump=.74+.26*math.sin(3*a+t*5+skew*7)*math.cos(2*a-t*7+skew)
            if rng.random()>fn(t)**1.2+.05:continue
            o.append([math.cos(a)*r*lump+skew*(t-.2),math.sin(a)*r*lump,zlo+(zhi-zlo)*t])
        return np.array(o)
    return env
def spruce(seed,H,Rmax,density=1.,snow=1.,low=.05,gap=0.):
    rng=np.random.default_rng(seed);M=Mesh();S=Mesh()
    z=np.linspace(-.1,H,40);r=.012*H*(1-z.clip(0)/H)+.012
    wob=np.stack([.02*np.sin(z*.9),.02*np.cos(z*.7),z],1);M.tubes(wob[:-1],wob[1:],r[:-1],r[1:],[.10,.075,.055],10)
    n=int(380*density);h=low+(1-low)*(np.arange(n)+.5)/n
    A=[];B=[];tw=[];tl=[];lev=[];sp=[];sd=[];sL=[];sW=[];sH=[]
    for k in range(n):
        t=min(.985,h[k]+rng.normal()*.006);prof=(1-t)**.80*(1-.34*math.exp(-(t-low)/.055))
        L=(Rmax*prof*rng.uniform(.62,1.14)+.05);load=(rng.random()<.72)*rng.uniform(.5,1.5)
        if rng.random()<gap:L*=.45
        a=k*2.39996+rng.normal()*.3;out=np.array([math.cos(a),math.sin(a),0]);side=np.array([-out[1],out[0],0])
        m=max(4,int(L/.075));u=(np.arange(m)+1)/m
        rise=.50*t*t*L;droop=(.46*(1-t)+.10)*L*(1.+.35*snow)
        lift=lambda q:rise*q-droop*q**1.35+.17*L*q**4
        bend=rng.normal()*.12*L
        c=out*(u*L)[:,None]+side*(bend*u*u)[:,None];c[:,2]=t*H+lift(u)
        pr=np.concatenate([[[0,0,t*H]],c[:-1]]);A.append(pr);B.append(c)
        M.tubes(pr,c,.016*L*(1-u*.8)+.004,.016*L*(1-u*.85)+.003,[.09,.065,.045],4)
        tang=nz(c-pr)
        for q in (-1,1):
            keep=rng.random(m)<.95;w=(.40*L*(1-u)**.7*np.clip(u*3.2,.25,1)+.05+.10*min(1,L))*rng.uniform(.65,1.15,m)
            d=nz(tang*.72+q*side*.82+np.array([0,0,-.30-.35*(1-t)])+rng.normal(size=(m,3))*.12)
            tw.append(c[keep]);tl.append((d*w[:,None])[keep]);lev.append(np.full(keep.sum(),t))
        tw.append(c);tl.append(tang*.12);lev.append(np.full(m,t))
        # snow pads: lie along the bough, widest in the middle, broken by gaps
        if snow>0:
            q=rng.uniform(.10,.3)
            while q<1.02:
                size=(.050+.075*L**.7*rng.uniform(.4,1.45))*(1-.35*abs(q-.62))*snow**.35
                for _ in range(rng.integers(1,5) if rng.random()<.72*snow*load else 0):
                    p=out*(q*L+rng.normal()*size*.7)+side*bend*q*q;p[2]=t*H+lift(q)+.022
                    dd=out*1.+np.array([0,0,(lift(q+.02)-lift(q-.02))/(.04*L)]);sp.append(p+side*rng.normal()*(.05*L+size*.5));sd.append(dd+side*rng.normal()*.5)
                    sL.append(size*rng.uniform(.6,1.5));sW.append(size*rng.uniform(.5,1.0));sH.append(size*rng.uniform(.34,.62))
                q+=size*rng.uniform(1.6,3.6)/L
    p=np.concatenate(tw);d=np.concatenate(tl);lev=np.concatenate(lev);L=np.linalg.norm(d,axis=1);D=nz(d)
    M.tubes(p,p+d,.004,.002,[.07,.055,.035],3)
    # needles as thin blades around every twig
    cnt=np.maximum(2,(L/.021).astype(int));I=np.repeat(np.arange(len(p)),cnt*5);tt=rng.random(len(I));pos=p[I]+d[I]*tt[:,None]
    pos[:,2]-=.10*L[I]*tt**2
    r=rng.normal(size=pos.shape);r=nz(r-D[I]*(r*D[I]).sum(1,keepdims=True));nd=nz(r+D[I]*.85);ln=rng.uniform(.028,.055,len(I));wd=nz(np.cross(nd,rng.normal(size=nd.shape)))*.0046
    v=np.stack([pos-wd,pos+wd,pos+nd*ln[:,None]],1)
    tone=rng.uniform(.65,1.35,(len(p),1))[I]*(1+.35*(tt[:,None]>.75));g=np.array([.040,.058,.030])*tone
    fz=(nd[:,2]>.35)&(rng.random(len(I))<.30*snow);g=np.where(fz[:,None],g*.35+SNOW*.55,g)
    M.add(v,np.arange(len(I)*3),np.repeat(g,3,0))
    if sp:
        P,Dv=np.array(sp),np.array(sd);l,w,hh=map(np.array,(sL,sW,sH));blobs(M,P,Dv,l,w,hh,rng)
        # smaller lumps scattered over the side twigs
        j=np.nonzero(rng.random(len(p))<.20*snow)[0];s=rng.uniform(.028,.07,len(j))
        blobs(M,p[j]+d[j]*.55+np.array([0,0,.012]),d[j],s*1.5,s,s*.6,rng)
    return M
def stems(seed,n,H,spread,col,r=.008,branch=2,snow=.8,curve=.12,up=.5,base=.22,frost=.05,lo=.5):
    rng=np.random.default_rng(seed);M=Mesh();a=rng.uniform(0,6.283,n);t=np.sqrt(rng.random(n))
    p=np.stack([np.cos(a)*t*base*spread,np.sin(a)*t*base*spread*.6,np.full(n,-.06)],1);d=nz(np.stack([np.cos(a)*t*spread/H,np.sin(a)*t*spread/H,np.ones(n)],1)+rng.normal(size=(n,3))*curve*.6);l=H*rng.uniform(lo,1.02,n);rad=np.full(n,r)
    for o in range(branch+1):
        K=6 if o==0 else 4;q=p;np_=[];nd_=[];nl=[];nr=[]
        for s in range(K):
            d=nz(d+rng.normal(size=d.shape)*curve+np.array([0,0,up*.12]));w=q+d*(l/K)[:,None];r0=rad*(1-.13*s);r1=rad*(1-.13*(s+1))
            c=np.array(col)*rng.uniform(.7,1.3,(len(q),1));fz=(rng.random(len(q))<frost)[:,None];c=np.where(fz,c*.4+SNOW*.5,c)
            M.tubes(q,w,r0,r1,c,4);branch_snow(M,q,w,r0*.8,r1*.8,rng,snow*.45)
            if s>=1:
                k=rng.random(len(q))<(.55 if o==0 else .42);e=nz(d[k]+nz(rng.normal(size=(k.sum(),3)))*.62+np.array([0,0,.2]));np_.append(w[k]);nd_.append(e);nl.append(l[k]*.42*rng.uniform(.6,1.2,k.sum()));nr.append(r1[k]*.72)
            q=w
        p,d,l,rad=map(np.concatenate,(np_,nd_,nl,nr))
        if len(p)>5200:s=rng.permutation(len(p))[:5200];p,d,l,rad=p[s],d[s],l[s],rad[s]
    return M
def blades(M,rng,n,H,spread,col,w,bend,base=.8,snow=.1,lo=.45):
    a=rng.uniform(0,6.283,n);t=np.sqrt(rng.random(n));p=np.stack([rng.uniform(-1,1,n)*spread*base,rng.uniform(-.3,.3,n)*spread*base,np.full(n,-.05)],1)
    d=nz(np.stack([np.cos(a)*.22,np.sin(a)*.22,np.ones(n)],1));L=H*rng.uniform(lo,1.05,n);b=np.stack([np.cos(a),np.sin(a),np.zeros(n)],1)*(bend*rng.random(n)**2)[:,None]
    side=nz(np.cross(d,rng.normal(size=d.shape)));K=7;rows=[]
    for k in range(K+1):
        u=k/K;c=p+d*(L*u)[:,None]+b*(L*u*u)[:,None];c[:,2]-=bend*.55*L*u**3*(np.linalg.norm(b,axis=1)/bend);ww=w*(1-u**2*.85)
        rows+=[c-side*ww,c+side*ww]
    v=np.stack(rows,1);f=[]
    for k in range(K):f+=[[2*k,2*k+1,2*k+3],[2*k,2*k+3,2*k+2]]
    c=np.array(col)*rng.uniform(.6,1.3,(n,1));c=np.where((rng.random(n)<snow)[:,None],c*.45+SNOW*.5,c)
    M.add(v,(np.array(f)[None]+(np.arange(n)*2*(K+1))[:,None,None]).reshape(-1,3),np.repeat(c,2*(K+1),0));return rows
def cattail(seed):
    rng=np.random.default_rng(seed);M=Mesh();blades(M,rng,430,1.42,1.5,[.33,.275,.195],.0085,.62,snow=.12)
    n=30;p=np.stack([rng.uniform(-1.25,1.25,n),rng.uniform(-.4,.4,n),np.full(n,-.05)],1);q=p+np.stack([rng.normal(size=n)*.13,rng.normal(size=n)*.1,rng.uniform(1.05,1.72,n)],1);M.tubes(p,q,.0065,.0045,[.31,.255,.18],4)
    d=nz(q-p);u=q-d*rng.uniform(.03,.12,(n,1));M.tubes(u-d*.17,u,.019,.018,[.12,.065,.035],8);blobs(M,u+np.array([0,0,.008]),np.tile([[1.,0,0]],(n,1)),rng.uniform(.012,.027,n),np.full(n,.02),rng.uniform(.01,.026,n),rng)
    return M
def grass(seed,phrag=False):
    rng=np.random.default_rng(seed);M=Mesh()
    if not phrag:
        blades(M,rng,900,.95,1.35,[.36,.305,.215],.0055,.85,snow=.18,lo=.3);blades(M,rng,130,1.25,1.2,[.27,.22,.155],.004,.3,snow=.1)
        n=46;blobs(M,np.stack([rng.uniform(-1.2,1.2,n),rng.uniform(-.3,.3,n),rng.uniform(.05,.42,n)],1),rng.normal(size=(n,3))*[1,1,.1],rng.uniform(.04,.12,n),rng.uniform(.03,.07,n),rng.uniform(.02,.045,n),rng);return M
    blades(M,rng,260,1.35,1.4,[.35,.295,.21],.009,.55,snow=.1);n=85
    p=np.stack([rng.uniform(-1.3,1.3,n),rng.uniform(-.4,.4,n),np.full(n,-.05)],1);q=p+np.stack([rng.normal(size=n)*.16+.12,rng.normal(size=n)*.1,rng.uniform(1.1,1.7,n)],1);M.tubes(p,q,.006,.004,[.31,.255,.18],4)
    for k in range(16):
        c=q-np.array([0,0,1])*rng.uniform(0,.27,(n,1));e=c+np.stack([rng.uniform(-.02,.12,n),rng.normal(size=n)*.04,rng.uniform(-.06,.09,n)],1);M.tubes(c,e,.005,.002,np.where(rng.random((n,1))<.3,SNOW*.8,np.array([[.33,.24,.17]])*1.),3)
    return M
def limb(seed):
    """One horizontal hardwood limb for close cards; grows from the left edge."""
    def env(n,rng):
        o=[]
        while len(o)<n:
            t=rng.random();w=math.sin(min(1,t*1.15)*math.pi)**.6
            o.append([3.75*t+.25,rng.normal()*.35*w,.25+t*.55+rng.normal()*.52*w])
        return np.array(o)
    rng=np.random.default_rng(seed);M=Mesh();pts=env(300,rng);nodes=[np.array([k*.1,0,.02*k]) for k in range(7)];par=[-1]+list(range(6));alive=np.ones(len(pts),bool)
    for it in range(90):
        N=np.array(nodes);acc={}
        D=np.linalg.norm(pts[:,None]-N[None],axis=2);j=D.argmin(1);m=D.min(1);alive&=m>.17
        for i in np.nonzero(alive&(m<1.3))[0]:acc.setdefault(j[i],[]).append((pts[i]-N[j[i]])/m[i])
        if not acc:break
        for k,l in acc.items():
            pv=nz(N[k]-N[par[k]]) if par[k]>=0 else np.array([1.,0,0]);q=N[k]+.085*nz(nz(np.mean(l,0))+.6*pv+rng.normal(size=3)*.18)
            if np.linalg.norm(N-q,axis=1).min()>.04:nodes.append(q);par.append(k)
    N=np.array(nodes);P=np.array(par);R,_=radii(N,P,.05,rtip=.005);i=np.nonzero(P>=0)[0];a,b=N[P[i]],N[i];M.tubes(a,b,R[P[i]].clip(0,R[i]*1.3),R[i],np.array([.13,.105,.085])*rng.uniform(.8,1.2,(len(i),1)),6);branch_snow(M,a,b,R[P[i]].clip(0,R[i]*1.3),R[i],rng,1.2)
    s=np.nonzero(R[i]<.012)[0];s=np.repeat(s,2);d=nz(b[s]-a[s]);d=nz(d+rng.normal(size=d.shape)*.55+[0,0,.25]);l=rng.uniform(.1,.3,len(s));q=b[s]
    for k in range(3):w=q+d*(l/3)[:,None];M.tubes(q,w,.0045-.001*k,.0036-.001*k,np.where(rng.random((len(s),1))<.3,SNOW*.6,np.array([[.19,.135,.10]])),3);d=nz(d+rng.normal(size=d.shape)*.2);q=w
    return M
def bough(seed):
    """One laden spruce bough seen from the side and slightly above."""
    rng=np.random.default_rng(seed);full=spruce(seed,1,.01,density=.01,snow=0);M=Mesh();L=2.6;m=36;u=(np.arange(m)+1)/m
    c=np.stack([u*L,.05*np.sin(u*4),.75-.30*u**1.3*L*.5+.20*u**4],1);pr=np.concatenate([[[0,0,.75]],c[:-1]]);M.tubes(pr,c,.022*(1-u*.7),.021*(1-u*.75),[.09,.065,.045],5);t=nz(c-pr);P=[];D=[]
    for q in (-1,1,0):
        for rep in range(2):
            w=(.95*(1-u)**.7*np.clip(u*3,.3,1)+.12)*rng.uniform(.6,1.1,m)
            d=nz(t*.75+np.array([0,q*.75,0])+np.array([0,0,-.42 if q else -.75])+rng.normal(size=(m,3))*.16);P.append(c);D.append(d*w[:,None]*(1 if q else .6))
    p=np.concatenate(P);d=np.concatenate(D);n0=len(p)
    for f in (.35,.6,.8):
        for q in (-1,1):e=nz(d[:n0]+nz(rng.normal(size=(n0,3)))*.6*np.linalg.norm(d[:n0],axis=1,keepdims=True));p=np.concatenate([p,p[:n0]+d[:n0]*f]);d=np.concatenate([d,e*np.linalg.norm(d[:n0],axis=1,keepdims=True)*.38])
    W=np.linalg.norm(d,axis=1);DD=nz(d);M.tubes(p,p+d,.004,.002,[.07,.055,.035],3);I=np.repeat(np.arange(len(p)),np.maximum(3,(W/.004).astype(int)));tt=rng.random(len(I));pos=p[I]+d[I]*tt[:,None];pos[:,2]-=.1*W[I]*tt**2
    r=rng.normal(size=pos.shape);r=nz(r-DD[I]*(r*DD[I]).sum(1,keepdims=True));nd=nz(r+DD[I]*.8);wd=nz(np.cross(nd,rng.normal(size=nd.shape)))*.0016;v=np.stack([pos-wd,pos+wd,pos+nd*rng.uniform(.014,.024,(len(I),1))],1);g=np.array([.040,.058,.030])*rng.uniform(.6,1.4,(len(I),1));fz=(nd[:,2]>.4)&(rng.random(len(I))<.28);g=np.where(fz[:,None],g*.35+SNOW*.55,g);M.add(v,np.arange(len(I)*3),np.repeat(g,3,0))
    j=np.nonzero(rng.random(len(p))<.10)[0];s=rng.uniform(.02,.06,len(j));blobs(M,p[j]+d[j]*rng.uniform(.2,.8,(len(j),1))+[0,0,.015],d[j],s*1.6,s,s*.6,rng);q=np.nonzero(rng.random(m-2)<.45)[0]+1;blobs(M,c[q]+[0,0,.05],t[q],rng.uniform(.06,.17,len(q)),rng.uniform(.05,.12,len(q)),rng.uniform(.035,.08,len(q)),rng)
    return M
cotton=([.105,.088,.073],[.108,.086,.068]);elm=([.075,.060,.050],[.082,.065,.054]);ash=([.095,.082,.070],[.095,.079,.066]);maple=([.085,.068,.055],[.104,.076,.060])
oval=lambda t:math.sin(math.pi*min(1,.12+.88*t**.8))**.62
vase=lambda t:(.18+.95*t**.75)*(1 if t<.78 else math.sqrt(max(0,1-((t-.78)/.23)**2)))
broad=lambda t:max(0,1-(1.75*(t-.40))**2)**.5 if t>.03 else .1
CELLS={}
def cell(name,x,y,w,h,height,fn,view=0,centre=.5):CELLS[name]=(x,y,w,h,height,fn,view,centre)
D=[lambda:deciduous(11,12,shell(broad,2.9,11.7,4.15,.25),.21,760,*cotton,.19,up=.10,twiglen=.46),
   lambda:deciduous(22,12,shell(vase,3.1,11.7,3.9,-.12),.24,800,*elm,.155,up=.16,twiglen=.5,twigs=4,droop=.16),
   lambda:deciduous(33,12,shell(oval,3.4,11.8,2.85,.1),.27,620,*ash,.145,up=.24,twiglen=.36,twigs=3),
   lambda:deciduous(44,12,shell(broad,1.9,11.6,4.05,-.2),.09,820,*maple,.15,up=.12,stems=3,twiglen=.42),
   lambda:deciduous(55,12,shell(oval,5.3,11.8,2.5,.3),.44,430,*cotton,.13,up=.2,twiglen=.44),
   lambda:deciduous(66,12,shell(oval,2.6,11.6,3.3,-.5,fill=.45),.3,260,*elm,.17,up=.08,twiglen=.5,twigs=4,wander=.26)]
for i,f in enumerate(D):
    for v in (0,1):cell(f'd{i}{"ab"[v]}',i*512,v*768,512,768,12.3,f,v*math.pi/2)
cell('d6',0,1536,512,768,12.3,lambda:deciduous(77,12,shell(oval,2.3,11.8,1.75,.1),.2,330,*ash,.10,up=.42,twiglen=.4),0)
cell('d7',512,1536,512,768,12.3,lambda:deciduous(88,12,shell(broad,4.2,11.7,3.2,.5),.33,480,*cotton,.15,up=.14,twiglen=.44),0)
cell('s0',1024,1536,512,768,12.3,lambda:spruce(101,12,2.55),0);cell('s1',1536,1536,512,768,12.3,lambda:spruce(102,12,2.0,.95),0)
cell('s2',2048,1536,512,768,12.3,lambda:spruce(103,12,3.05,1.12,1.1,low=.03),0);cell('s3',2560,1536,512,768,12.3,lambda:spruce(104,12,2.25,.8,.8,low=.13,gap=.22),0)
cell('dogwood',0,2304,768,384,1.72,lambda:stems(201,95,1.45,1.3,[.125,.055,.048],.0075,2,.75),0)
cell('willow',768,2304,768,384,1.90,lambda:stems(202,120,1.7,1.15,[.185,.145,.095],.0075,2,.45,curve=.07,up=.9),0)
cell('cattail',1536,2304,768,384,1.78,lambda:cattail(203),0);cell('grass',2304,2304,768,384,1.36,lambda:grass(204),0)
cell('brush',0,2688,768,384,1.80,lambda:stems(205,70,1.5,1.45,[.15,.115,.09],.0085,2,1.,curve=.17),0)
cell('reed',768,2688,768,384,1.80,lambda:grass(206,True),0);cell('limb',1536,2688,768,384,2.05,lambda:limb(207),0,.012);cell('bough',2304,2688,768,384,1.36,lambda:bough(208),0,.012)
# scene
bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene;sc.render.engine='CYCLES'
try:
    pr=bpy.context.preferences.addons['cycles'].preferences;pr.compute_device_type='METAL';pr.get_devices()
    for d in pr.devices:d.use=d.type=='METAL'
    sc.cycles.device='GPU'
except Exception as e:print('cpu',e)
sc.cycles.samples=96;sc.cycles.use_denoising=False;sc.cycles.use_adaptive_sampling=False;sc.cycles.max_bounces=1;sc.cycles.pixel_filter_type='BLACKMAN_HARRIS';sc.cycles.filter_width=1.25
sc.render.film_transparent=True;w=bpy.data.worlds.new('w');sc.world=w;w.light_settings.distance=1.6
vl=sc.view_layers[0];vl.use_pass_normal=True;vl.use_pass_diffuse_color=True;vl.use_pass_ambient_occlusion=True
MAT=bpy.data.materials.new('m');MAT.use_nodes=True;nt=MAT.node_tree;nt.nodes.clear();o=nt.nodes.new('ShaderNodeOutputMaterial');b=nt.nodes.new('ShaderNodeBsdfDiffuse');a=nt.nodes.new('ShaderNodeVertexColor');a.layer_name='Col';
tc=nt.nodes.new('ShaderNodeNewGeometry');mp=nt.nodes.new('ShaderNodeMapping');mp.inputs[3].default_value=(26,26,3.2);nt.links.new(tc.outputs[0],mp.inputs[0]);nz_=nt.nodes.new('ShaderNodeTexNoise');nz_.inputs['Scale'].default_value=1;nz_.inputs['Detail'].default_value=4;nt.links.new(mp.outputs[0],nz_.inputs['Vector'])
mr=nt.nodes.new('ShaderNodeMapRange');mr.inputs[1].default_value=.36;mr.inputs[2].default_value=.64;mr.inputs[3].default_value=.38;mr.inputs[4].default_value=1.4;nt.links.new(nz_.outputs[0],mr.inputs[0])
bw=nt.nodes.new('ShaderNodeRGBToBW');nt.links.new(a.outputs[0],bw.inputs[0]);gt=nt.nodes.new('ShaderNodeMath');gt.operation='GREATER_THAN';gt.inputs[1].default_value=.5;nt.links.new(bw.outputs[0],gt.inputs[0]);mx=nt.nodes.new('ShaderNodeMath');mx.operation='MAXIMUM';nt.links.new(gt.outputs[0],mx.inputs[0]);nt.links.new(mr.outputs[0],mx.inputs[1])
mm=nt.nodes.new('ShaderNodeMath');mm.operation='MINIMUM';mm.inputs[1].default_value=1.4;nt.links.new(mx.outputs[0],mm.inputs[0]);vm=nt.nodes.new('ShaderNodeVectorMath');vm.operation='SCALE';nt.links.new(a.outputs[0],vm.inputs[0]);nt.links.new(mm.outputs[0],vm.inputs['Scale']);nt.links.new(vm.outputs[0],b.inputs[0])
nt.links.new(b.outputs[0],o.inputs[0])
cam=bpy.data.cameras.new('c');cam.type='ORTHO';co=bpy.data.objects.new('c',cam);sc.collection.objects.link(co);sc.camera=co;cam.clip_end=200
im=sc.render.image_settings
try:im.media_type='MULTI_LAYER_IMAGE'
except Exception:pass
im.file_format='OPEN_EXR_MULTILAYER';im.color_depth='16'
cache=None
for name,(x,y,wd,ht,hh,fn,view,cx) in CELLS.items():
    if ONLY and name not in ONLY and name.rstrip('ab') not in ONLY:continue
    t0=time.time();key=name.rstrip('ab') if name[0]=='d' else name
    if not cache or cache[0]!=key:
        if cache:bpy.data.objects.remove(cache[1],do_unlink=True)
        ob=fn().build(name);cache=(key,ob)
    ob=cache[1];ob.rotation_euler=(0,0,view)
    sc.render.resolution_x=wd*SS;sc.render.resolution_y=ht*SS;W=hh*wd/ht;cam.ortho_scale=max(W,hh)
    co.location=(W*(.5-cx),-60,hh/2);co.rotation_euler=(math.pi/2,0,0)
    if name=='bough':a_=.38;co.rotation_euler=(math.pi/2-a_,0,0);co.location=(W*(.5-cx),-60*math.cos(a_),.62+60*math.sin(a_))
    if name=='limb':co.location[2]=.72
    path=os.path.join(OUT,name+'.exr');sc.render.filepath=path;bpy.ops.render.render(write_still=True)
    parts={}
    for i in range(oiio.ImageBuf(path).nsubimages):
        q=oiio.ImageBuf(path,i,0);parts[q.spec().channelnames[0].split('.')[1]]=q.get_pixels(oiio.FLOAT)
    al=parts['Combined'][...,3:4];col=parts['Diffuse Color'][...,:3];nor=parts['Normal'][...,:3];ao=parts['Ambient Occlusion'][...,:1]
    np.savez_compressed(os.path.join(OUT,name+'.npz'),a=al.astype(np.float16),c=col.astype(np.float16),n=nor.astype(np.float16),o=ao.astype(np.float16));os.remove(path)
    print('CELL',name,round(time.time()-t0,1),'s verts',len(ob.data.vertices),'cover',round(float(al.mean()),3),flush=True)

import json
if SK:json.dump(SK,open(os.path.join(OUT,'skel.json'),'w'))
