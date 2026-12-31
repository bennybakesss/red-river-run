# Procedural modelling helpers for the sled. Original work for Red River Run.
# Signed distance functions in numpy, OpenVDB meshing, decimation, UVs, ray traced AO and
# detail baked from the distance field into a tangent space atlas.
import bpy, bmesh, numpy as np, openvdb, math, struct, json, time
from mathutils.bvhtree import BVHTree
from mathutils import Vector
F=np.float32
A=lambda *v: np.array(v,dtype=np.float64)
def unit(v): v=np.asarray(v,float); return v/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-12)
def lerp(a,b,t): return a+(b-a)*t
def sstep(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def smin(a,b,k):
    h=np.clip(.5+.5*(b-a)/k,0,1); return lerp(b,a,h)-k*h*(1-h)
def smax(a,b,k): return -smin(-a,-b,k)
def cone(P,a,b,ra,rb):
    a=np.asarray(a,float);b=np.asarray(b,float);ba=b-a
    pa=P-a; t=np.clip(pa@ba/max(ba@ba,1e-12),0,1)
    return np.linalg.norm(pa-t[:,None]*ba,axis=1)-lerp(ra,rb,t)
def chain(P,pts,rs,k=.004):
    d=None
    for i in range(len(pts)-1):
        e=cone(P,pts[i],pts[i+1],rs[i],rs[i+1]); d=e if d is None else smin(d,e,k)
    return d
def rot(ax,ay,az):
    cx,sx,cy,sy,cz,sz=math.cos(ax),math.sin(ax),math.cos(ay),math.sin(ay),math.cos(az),math.sin(az)
    return A([1,0,0],[0,cx,-sx],[0,sx,cx])@A([cy,0,sy],[0,1,0],[-sy,0,cy])@A([cz,-sz,0],[sz,cz,0],[0,0,1])
def rbox(P,c,h,r=.004,R=None):
    q=P-np.asarray(c,float)
    if R is not None: q=q@R
    q=np.abs(q)-(np.asarray(h,float)-r)
    return np.linalg.norm(np.maximum(q,0),axis=1)+np.minimum(q.max(1),0)-r
def cyl(P,a,b,r,e=.002):
    a=np.asarray(a,float);b=np.asarray(b,float);L=np.linalg.norm(b-a);u=(b-a)/L
    q=P-a;t=q@u;rad=np.linalg.norm(q-t[:,None]*u,axis=1)
    x=rad-r+e;y=np.abs(t-L/2)-L/2+e
    return np.minimum(np.maximum(x,y),0)+np.hypot(np.maximum(x,0),np.maximum(y,0))-e
def ell(P,c,r,R=None):
    q=P-np.asarray(c,float)
    if R is not None:q=q@R
    r=np.asarray(r,float);k0=np.linalg.norm(q/r,axis=1);k1=np.linalg.norm(q/(r*r),axis=1)
    return k0*(k0-1)/np.maximum(k1,1e-9)
_rng=np.random.default_rng(77);_lat=_rng.random((64,64,64)).astype(F)
def noise(P):
    i=np.floor(P).astype(np.int64);f=P-i;f=f*f*(3-2*f);i&=63;j=(i+1)&63
    g=lambda a,b,c:_lat[a,b,c]
    x0,y0,z0=i.T;x1,y1,z1=j.T;u,v,w=f.T
    return lerp(lerp(lerp(g(x0,y0,z0),g(x1,y0,z0),u),lerp(g(x0,y1,z0),g(x1,y1,z0),u),v),lerp(lerp(g(x0,y0,z1),g(x1,y0,z1),u),lerp(g(x0,y1,z1),g(x1,y1,z1),u),v),w)*2-1
def fbm(P,n=3):
    s=0;a=.5
    for k in range(n): s=s+a*noise(P*2**k+k*17.3);a*=.5
    return s
def ridge(P): return 1-2*np.abs(noise(P))   # sharp crests, soft valleys

def evalf(f,P,chunk=600000):
    return np.concatenate([np.asarray(f(P[i:i+chunk].astype(np.float64)),dtype=F) for i in range(0,len(P),chunk)])
def grad(f,P,e=4e-4):
    g=np.stack([evalf(f,P+e*np.eye(3)[k])-evalf(f,P-e*np.eye(3)[k]) for k in range(3)],1)
    return g/(2*e)
def project(f,P,n=4,e=4e-4,limit=.006):
    P0=P;P=P.copy()
    for _ in range(n):
        d=evalf(f,P);g=grad(f,P,e);P=P-(d/np.maximum((g*g).sum(1),.04))[:,None]*g
    o=P-P0;l=np.linalg.norm(o,axis=1,keepdims=True);return P0+o*np.minimum(1,limit/np.maximum(l,1e-9))
def mesh_sdf(f,lo,hi,h):
    lo=np.asarray(lo,float);n=np.ceil((np.asarray(hi)-lo)/h).astype(int)+1
    ax=[lo[k]+h*np.arange(n[k]) for k in range(3)]
    D=np.empty(n,F)
    yz=np.stack(np.meshgrid(ax[1],ax[2],indexing='ij'),-1).reshape(-1,2)
    s=max(1,500000//len(yz))
    for i in range(0,n[0],s):
        x=ax[0][i:i+s];P=np.empty((len(x)*len(yz),3));P[:,0]=np.repeat(x,len(yz));P[:,1:]=np.tile(yz,(len(x),1))
        D[i:i+s]=f(P).reshape(len(x),n[1],n[2])
    D=np.clip(D,-3*h,3*h);g=openvdb.FloatGrid(3*h);g.copyFromArray(D)
    V,T,Q=g.convertToPolygons(0.0,0.0)
    V=V*h+lo
    T=np.concatenate([T.reshape(-1,3),Q[:,[0,1,2]],Q[:,[0,2,3]]]) if len(T) else np.concatenate([Q[:,[0,1,2]],Q[:,[0,2,3]]])
    return V.astype(float),T.astype(np.int64)
def bobj(V,T,name='m'):
    m=bpy.data.meshes.new(name);m.from_pydata(V.tolist(),[],T.tolist());m.update()
    o=bpy.data.objects.new(name,m);bpy.context.scene.collection.objects.link(o);return o
def arrays(o):
    m=o.data;m.calc_loop_triangles();V=np.empty(len(m.vertices)*3);m.vertices.foreach_get('co',V)
    T=np.empty(len(m.loop_triangles)*3,np.int64);m.loop_triangles.foreach_get('vertices',T);return V.reshape(-1,3),T.reshape(-1,3)
def activate(o):
    bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
def decimate(V,T,target):
    o=bobj(V,T);activate(o);md=o.modifiers.new('d','DECIMATE');md.ratio=min(1,target/len(T));bpy.ops.object.modifier_apply(modifier='d')
    r=arrays(o);bpy.data.objects.remove(o);return r
def facen(V,T):return np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]])
PARTS=[]
class Part: pass
def tidy(V,T):
    k=np.linalg.norm(facen(V,T),axis=1)>1e-10;return V,T[k]
def sdf_part(name,node,f,lo,hi,h,tris,mat,lod=3,detail=None,mats=None,density=1.,cuts=()):
    """f: smooth shape. detail(P): extra displacement baked in the atlas. mats(centres)->material ids. lod bit1 rider view, bit2 chase."""
    t0=time.time();V,T=mesh_sdf(f,lo,hi,h)
    big=len(T);V,T=decimate(V,T,tris)
    if len(cuts):
        o=bobj(V,T);bm=bmesh.new();bm.from_mesh(o.data)
        for co,no in cuts: bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=Vector(co),plane_no=Vector(no))
        bm.to_mesh(o.data);bm.free();V,T=arrays(o);bpy.data.objects.remove(o)
    V=project(f,V,3);N=unit(grad(f,V,h*.5))
    if (np.einsum('ij,ij->i',facen(V,T),N[T].sum(1))).sum()<0:T=T[:,[0,2,1]]
    V,T=tidy(V,T)
    p=Part();p.name=name;p.node=node;p.V=V;p.T=T;p.N=N[T] ;p.f=f;p.detail=detail;p.density=density;p.lod=lod
    c=V[T].mean(1);p.M=(mats(c).astype(int) if mats else np.full(len(T),mat));PARTS.append(p)
    print(f'{name}: {big}->{len(T)} tris {time.time()-t0:.1f}s',flush=True);return p
def poly_part(name,node,geo,mat=None,lod=3,crease=38):
    """geo: list of (V,F,mat). Smooth within the crease angle."""
    vs=[];ts=[];ms=[];o=0
    for V,T,m in geo:
        V=np.asarray(V,float);T=np.asarray(T,np.int64);vs.append(V);ts.append(T+o);ms.append(np.full(len(T),m) if np.isscalar(m) else np.asarray(m));o+=len(V)
    V=np.concatenate(vs);T=np.concatenate(ts);M=np.concatenate(ms)
    q=np.round(V*2e4).astype(np.int64);_,first,inv=np.unique(q,axis=0,return_index=True,return_inverse=True);V=V[first];T=inv.reshape(-1)[T]
    ok=np.linalg.norm(facen(V,T),axis=1)>1e-11;T=T[ok];M=M[ok]
    fn=facen(V,T);u=unit(fn);cos=math.cos(math.radians(crease))
    e1=unit(V[T[:,[1,2,0]]]-V[T]);e2=unit(V[T[:,[2,0,1]]]-V[T]);ang=np.arccos(np.clip((e1*e2).sum(2),-1,1))
    inc=[[] for _ in range(len(V))]
    for i,t in enumerate(T):
        for k in range(3):inc[t[k]].append((i,ang[i,k]*np.linalg.norm(fn[i])**.5))
    N=np.empty((len(T),3,3))
    for v,l in enumerate(inc):
        if not l:continue
        idx=np.array([i for i,_ in l]);w=np.array([a for _,a in l]);U=u[idx];C=U@U.T>cos
        R=unit((C*w[None,:])@U)
        for r,i in enumerate(idx):
            for k in range(3):
                if T[i,k]==v:N[i,k]=R[r]
    p=Part();p.name=name;p.node=node;p.V=V;p.T=T;p.N=N;p.f=None;p.detail=None;p.lod=lod;p.M=M;PARTS.append(p)
    print(f'{name}: {len(T)} tris',flush=True);return p
# ---- parametric primitives: return (V,T,mat) with outward winding fixed by volume sign
def orient(V,T):
    V=np.asarray(V,float);T=np.asarray(T)
    c=V.mean(0);v=np.einsum('ij,ij->i',V[T[:,0]]-c,facen(V,T)).sum();return (V,T if v>=0 else T[:,[0,2,1]])
def rings(R,mat,cap=True,close=True):
    R=np.asarray(R,float);m,q=R.shape[:2];V=R.reshape(-1,3);T=[]
    for j in range(m-1):
        for i in range(q if close else q-1):
            k=(i+1)%q;a,b,c,d=j*q+i,j*q+k,(j+1)*q+k,(j+1)*q+i;T+=[(a,b,c),(a,c,d)]
    V=list(V)
    if cap:
        for j in (0,m-1):
            V.append(R[j].mean(0));c=len(V)-1
            for i in range(q):
                k=(i+1)%q;T.append((c,j*q+k,j*q+i) if j==0 else (c,j*q+i,j*q+k))
    V,T=orient(np.array(V),np.array(T));return V,T,mat
def box(c,s,mat,b=.003,R=None):
    """Chamfered box, full sizes s."""
    h=np.asarray(s,float)/2;b=min(b,h.min()*.9);V=[];idx={}
    for x in(-1,1):
        for y in(-1,1):
            for z in(-1,1):
                for k in range(3):
                    p=A(x,y,z)*(h-b);p[k]=A(x,y,z)[k]*h[k];idx[(x,y,z,k)]=len(V);V.append(p)
    T=[]
    def quad(a,b_,c_,d):T.extend([(a,b_,c_),(a,c_,d)])
    for k in range(3):
        i,j=[q for q in range(3) if q!=k]
        for s1 in(-1,1):
            r=[]
            for a,b2 in((-1,-1),(1,-1),(1,1),(-1,1)):
                t=[0,0,0];t[k]=s1;t[i]=a;t[j]=b2;r.append(idx[(*t,k)])
            quad(*r)
        for a in(-1,1):
            for b2 in(-1,1):
                t=[0,0,0];t[i]=a;t[j]=b2;t[k]=-1;u=list(t);u[k]=1
                quad(idx[(*t,i)],idx[(*u,i)],idx[(*u,j)],idx[(*t,j)])
    for x in(-1,1):
        for y in(-1,1):
            for z in(-1,1):T.append(tuple(idx[(x,y,z,k)] for k in range(3)))
    V=np.array(V);T=np.array(T);fn=facen(V,T);bad=(fn*V[T].mean(1)).sum(1)<0;T[bad]=T[bad][:,[0,2,1]]
    if R is not None:V=V@np.asarray(R).T
    return V+np.asarray(c,float),T,mat
def brick(c,s,mat,R=None):
    h=np.asarray(s,float)/2;V=np.array([[x,y,z] for x in(-1,1) for y in(-1,1) for z in(-1,1)])*h
    T=np.array([(0,1,3),(0,3,2),(4,6,7),(4,7,5),(0,4,5),(0,5,1),(2,3,7),(2,7,6),(0,2,6),(0,6,4),(1,5,7),(1,7,3)])
    if R is not None:V=V@np.asarray(R).T
    return V+np.asarray(c,float),T,mat
def smooth_path(pts,n):
    P=np.asarray(pts,float);m=len(P);out=[]
    seg=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1)**.5)])
    for t in np.linspace(0,seg[-1],n):
        i=min(m-2,max(0,np.searchsorted(seg,t,side='right')-1));u=(t-seg[i])/(seg[i+1]-seg[i])
        p0=P[max(0,i-1)];p1=P[i];p2=P[i+1];p3=P[min(m-1,i+2)]
        out.append(.5*((2*p1)+(-p0+p2)*u+(2*p0-5*p1+4*p2-p3)*u*u+(-p0+3*p1-3*p2+p3)*u**3))
    return np.array(out)
def tube(pts,r,mat,n=8,cap=True,sq=1.,flat=1.,up=None):
    """Swept tube. r scalar or per point. sq<1 squares the section, flat scales the second axis."""
    P=np.asarray(pts,float);m=len(P);r=np.broadcast_to(r,(m,));t=unit(np.gradient(P,axis=0))
    u=unit(np.cross(t[0],up if up is not None else ([0,0,1] if abs(t[0][1])>.9 else [0,1,0])));R=[]
    a=np.arange(n)*2*np.pi/n;ca,sa=np.cos(a),np.sin(a)
    ca=np.sign(ca)*np.abs(ca)**sq;sa=np.sign(sa)*np.abs(sa)**sq
    for i in range(m):
        v=unit(np.cross(t[i],u));u=np.cross(v,t[i]);R.append(P[i]+r[i]*(ca[:,None]*u+flat*sa[:,None]*v))
    return rings(np.array(R),mat,cap)
def rod(a,b,r,mat,n=10,r2=None):
    a=np.asarray(a,float);b=np.asarray(b,float);r2=r if r2 is None else r2;c=min(.12*np.linalg.norm(b-a),.25*r);u=unit(b-a)
    return tube([a,a+u*1e-5,a+u*c,b-u*c,b-u*1e-5,b],[1e-4,r-c*.8,r,r2,r2-c*.8,1e-4],mat,n,cap=False)
def revolve(a,ax,prof,mat,n=16):
    """prof: (distance along axis, radius)."""
    a=np.asarray(a,float);ax=unit(ax);u=unit(np.cross(ax,[0,0,1] if abs(ax[2])<.9 else [0,1,0]));v=np.cross(ax,u);t=np.arange(n)*2*np.pi/n
    return rings([[a+ax*d+r*(math.cos(q)*u+math.sin(q)*v) for q in t] for d,r in prof],mat,cap=False)
def loft(sec,mat,n=16,p=.7,axis='z',sub=0):
    """sections (d, x, y, half width, half height). sub: extra interpolated sections."""
    S=np.asarray(sec,float)
    if sub:S=smooth_path(S,len(S)*(sub+1)-sub)
    t=np.arange(n)*2*np.pi/n+math.pi/n;c,s=np.cos(t),np.sin(t);c=np.sign(c)*np.abs(c)**p;s=np.sign(s)*np.abs(s)**p
    R=[]
    for d,x,y,u,v in S:
        a,b=x+u*c,y+v*s;q=np.full(n,d)
        R.append(np.stack([a,b,q] if axis=='z' else [a,q,b],1))
    return rings(R,mat)
def grid(S,mat,flip=False):
    m,n=S.shape[:2];T=[]
    for j in range(m-1):
        for i in range(n-1):
            a=j*n+i;T+=[(a,a+1,a+n+1),(a,a+n+1,a+n)]
    T=np.array(T);return S.reshape(-1,3),T[:,[0,2,1]] if flip else T,mat
def mirror(g): V,T,m=g;V=V*A(-1,1,1);return V,np.asarray(T)[:,[0,2,1]],m
def both(l): return l+[mirror(g) for g in l]
def bspline(C,u,v):
    """Uniform cubic B-spline surface, end points interpolated. C[rows,cols,3], u,v arrays in 0..1 (same shape)."""
    C=np.asarray(C,float)
    def ext(C): return np.concatenate([2*C[:1]-C[1:2],C,2*C[-1:]-C[-2:-1]])
    C=ext(C);C=ext(C.swapaxes(0,1)).swapaxes(0,1)
    def bas(t,n):
        x=np.clip(t,0,1)*(n-3);i=np.minimum(np.floor(x).astype(int),n-4);f=x-i
        return i,[(1-f)**3/6,(3*f**3-6*f*f+4)/6,(-3*f**3+3*f*f+3*f+1)/6,f**3/6]
    i,bu=bas(u,C.shape[0]);j,bv=bas(v,C.shape[1]);r=0
    for a in range(4):
        for b in range(4): r=r+(bu[a]*bv[b])[...,None]*C[i+a,j+b]
    return r
def panel(S,mat,nu,nv,corners=((0,0),(0,1),(1,1),(1,0)),r=.007,skirt=.022,lift=0,flip=False,shape=None):
    """Body panel cut out of surface S(u,v): four uv corners (bilinear), rolled edges, skirt turned inwards."""
    c=A(*corners);
    w=lambda a,b:((1-a)*(1-b))[...,None]*c[0]+((1-a)*b)[...,None]*c[1]+(a*b)[...,None]*c[2]+(a*(1-b))[...,None]*c[3]
    q0,q1=np.meshgrid(np.linspace(0,1,9),np.linspace(0,1,9),indexing='ij');Q=w(q0,q1);Q=S(Q[...,0],Q[...,1])
    def sp(n,L):   # samples that follow the rolled lip
        e=min(.2,r/L);return np.concatenate([[0,.13*e,.45*e],np.linspace(e,1-e,n-6),[1-.45*e,1-.13*e,1]])
    a,b=np.meshgrid(sp(nu,np.linalg.norm(np.diff(Q,axis=0),axis=2).sum(0).mean()),sp(nv,np.linalg.norm(np.diff(Q,axis=1),axis=2).sum(1).mean()),indexing='ij');UV=w(a,b)
    if shape is not None:UV=shape(UV,a,b)
    P=S(UV[...,0],UV[...,1]);e=1e-3
    du=S(UV[...,0]+e,UV[...,1])-S(UV[...,0]-e,UV[...,1]);dv=S(UV[...,0],UV[...,1]+e)-S(UV[...,0],UV[...,1]-e)
    # keep offsets valid at the clamp
    N=unit(np.cross(du,dv))*(-1 if flip else 1)
    La=np.linalg.norm(np.diff(P,axis=0),axis=2).sum(0).mean();Lb=np.linalg.norm(np.diff(P,axis=1),axis=2).sum(1).mean()
    d=np.minimum(np.minimum(a,1-a)*La,np.minimum(b,1-b)*Lb);q=np.clip(d/r,0,1);P=P+N*(lift-r*(1-np.sqrt(np.clip(1-(1-q)**2,0,1))))[...,None]
    V,T,_=grid(P,mat)
    if np.einsum('ij,ij->i',facen(V,T),N.reshape(-1,3)[T[:,0]]).sum()<0:T=T[:,[0,2,1]]
    m,n=P.shape[:2];loop=[(0,j) for j in range(n)]+[(i,n-1) for i in range(1,m)]+[(m-1,j) for j in range(n-2,-1,-1)]+[(i,0) for i in range(m-2,0,-1)]
    o=[i*n+j for i,j in loop];Nn=N.reshape(-1,3);V=list(V);base=len(V);cen=np.array(V).mean(0)
    for i in o:V.append(V[i]-Nn[i]*skirt)
    k=len(o);S2=[]
    for i in range(k):
        j=(i+1)%k;a0,b0,c0,d0=o[i],o[j],base+j,base+i;S2+=[(a0,b0,c0),(a0,c0,d0)]
    V=np.array(V);S2=np.array(S2);fn=facen(V,S2);
    if (fn*(V[S2].mean(1)-cen)).sum()<0:S2=S2[:,[0,2,1]]
    return V,np.concatenate([T,S2]),mat

# ---- finish: AO, atlas, export
def ao_all(world,rays=48,dist=.32,skip=()):
    g=np.random.default_rng(5);u=g.random((rays,2));r=np.sqrt(u[:,0]);D=np.stack([r*np.cos(6.28318*u[:,1]),r*np.sin(6.28318*u[:,1]),np.sqrt(1-u[:,0])],1)
    trees={}
    for bit in(1,2):
        vs=[];ts=[];o=0
        for p in PARTS:
            if p.lod&bit and not p.name.startswith('u_') and not p.name.startswith('glass'):
                W=world(p.node,p.V);vs.append(W);ts.append(p.T+o);o+=len(W)
                if getattr(p,'mir',0):vs.append(W*A(-1,1,1));ts.append(p.T+o);o+=len(W)
        trees[bit]=BVHTree.FromPolygons(np.concatenate(vs).tolist(),np.concatenate(ts).tolist())
    for p in PARTS:
        if p.name.startswith('u_'):p.AO=np.full((len(p.T),3),.62);continue
        t0=time.time();tree=trees[1 if p.lod&1 else 2]
        key=np.concatenate([p.V[p.T].reshape(-1,3).round(5),p.N.reshape(-1,3).round(2)],1);U,inv=np.unique(key,axis=0,return_inverse=True)
        W=world(p.node,U[:,:3]);N=world(p.node,U[:,3:],True);N=unit(N)
        t=unit(np.cross(N,np.where(np.abs(N[:,:1])<.7,A([1,0,0]),A([0,1,0]))));b=np.cross(N,t);out=np.empty(len(U))
        rc=tree.ray_cast
        for i in range(len(U)):
            o=Vector(W[i]+N[i]*.0022);dd=D@np.stack([t[i],b[i],N[i]]);h=0
            for q in dd:
                x=rc(o,q,dist)[3]
                if x is not None:h+=1-(x/dist)**1.5
            out[i]=1-h/rays
        p.AO=out[inv.reshape(-1)].reshape(-1,3)
    print('AO done',flush=True)
def unwrap(parts,size,margin=3):
    obs=[]
    for p in parts:
        o=bobj(p.V,p.T,p.name);activate(o);bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(62),island_margin=0,area_weight=.6,correct_aspect=False,scale_to_bounds=False)
        bpy.ops.object.mode_set(mode='OBJECT');obs.append(o)
        # metres to uv, times the density asked for
        m=o.data;uv=np.empty(len(m.loops)*2);m.uv_layers.active.data.foreach_get('uv',uv);uv=uv.reshape(-1,3,2)
        a3=np.linalg.norm(facen(p.V,p.T),axis=1).sum();e1=uv[:,1]-uv[:,0];e2=uv[:,2]-uv[:,0];a2=np.abs(e1[:,0]*e2[:,1]-e1[:,1]*e2[:,0]).sum()
        uv=uv*math.sqrt(a3/a2)*p.density;m.uv_layers.active.data.foreach_set('uv',uv.reshape(-1).copy())
    for o in obs:o.select_set(True)
    bpy.context.view_layer.objects.active=obs[0];bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True,scale=True,margin_method='FRACTION',margin=margin/size,shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    for p,o in zip(parts,obs):
        m=o.data;uv=np.empty(len(m.loops)*2);m.uv_layers.active.data.foreach_get('uv',uv);p.UV=np.clip(uv.reshape(-1,3,2),0,1);bpy.data.objects.remove(o)
def frame(N,e1,e2,d1,d2):
    # Same tangent frame that the fragment shader derives from screen derivatives.
    p2=np.cross(e2,N);p1=np.cross(N,e1);T=p2*d1[:,:1]+p1*d2[:,:1];B=p2*d1[:,1:]+p1*d2[:,1:]
    m=1/np.sqrt(np.maximum((T*T).sum(1),(B*B).sum(1)))[:,None];return T*m,B*m
def bake(parts,size):
    out=np.zeros((size,size,3),F);out[...,0:2]=.5;out[...,2]=1;done=np.zeros((size,size),bool)
    for p in parts:
        t0=time.time();px=[];tid=[];bc=[]
        for i,uv in enumerate(p.UV*size):
            lo=np.maximum(np.floor(uv.min(0)-1.5),0).astype(int);hi=np.minimum(np.ceil(uv.max(0)+1.5),size-1).astype(int)
            x,y=np.meshgrid(np.arange(lo[0],hi[0]+1),np.arange(lo[1],hi[1]+1));x=x.ravel();y=y.ravel();q=np.stack([x+.5,y+.5],1)-uv[0]
            a,b=uv[1]-uv[0],uv[2]-uv[0];D=a[0]*b[1]-a[1]*b[0]
            if abs(D)<1e-9:continue
            s=(q[:,0]*b[1]-q[:,1]*b[0])/D;t=(a[0]*q[:,1]-a[1]*q[:,0])/D;w=np.stack([1-s-t,s,t],1)
            # inside, or close enough to serve as padding
            hgt=np.abs(D)/np.array([np.linalg.norm(b-a),np.linalg.norm(b),np.linalg.norm(a)]);k=(w*hgt).min(1)>-1.6
            px.append(np.stack([y[k],x[k]],1));tid.append(np.full(k.sum(),i));bc.append(w[k])
        px=np.concatenate(px);tid=np.concatenate(tid);bc=np.concatenate(bc)
        order=np.argsort(np.minimum(bc.min(1),0),kind='stable');px,tid,bc=px[order],tid[order],bc[order]   # interiors overwrite padding
        key=px[:,0]*size+px[:,1];_,last=np.unique(key[::-1],return_index=True);k=len(key)-1-last;px,tid,bc=px[k],tid[k],bc[k]
        bc2=np.clip(bc,0,1);bc2/=bc2.sum(1,keepdims=True)
        P=(p.V[p.T[tid]]*bc2[...,None]).sum(1);N=unit((p.N[tid]*bc2[...,None]).sum(1))
        f=(lambda Q:p.f(Q)-p.detail(Q)) if p.detail else p.f
        h=.00045;P2=project(p.f,P,2);G=unit(grad(f,P2+0*N,h))
        # cavity from the detailed field
        occ=0
        for d,wt in((.0015,1.),(.004,.7),(.009,.45)):occ=occ+wt*np.clip((d-evalf(f,P2+N*d))/d,0,1.2)
        ao=np.clip(1-.62*occ,0,1)
        tri=p.V[p.T[tid]];uv=p.UV[tid];T,B=frame(N,tri[:,1]-tri[:,0],tri[:,2]-tri[:,0],uv[:,1]-uv[:,0],uv[:,2]-uv[:,0])
        M=np.stack([T,B,N],2);bad=np.abs(np.linalg.det(M))<1e-3;M[bad]=np.eye(3);s=np.linalg.solve(M,G[...,None])[...,0];s[bad]=[0,0,1]
        s=unit(np.where(s[:,2:]<.08,s*[1,1,0]+[0,0,.08],s))
        out[px[:,0],px[:,1],0]=s[:,0]*.5+.5;out[px[:,0],px[:,1],1]=s[:,1]*.5+.5;out[px[:,0],px[:,1],2]=ao;done[px[:,0],px[:,1]]=True
        print(f'bake {p.name} {len(px)} texels {time.time()-t0:.1f}s',flush=True)
    print('atlas used',done.mean());return out
def save_png(img,path):
    h,w=img.shape[:2];i=bpy.data.images.new('b',w,h,alpha=False,float_buffer=False);i.colorspace_settings.name='Non-Color'
    a=np.ones((h,w,4),F);a[...,:3]=img;i.pixels.foreach_set(a.ravel());i.filepath_raw=path;i.file_format='PNG';i.save()
def oct8(n):
    n=n/np.abs(n).sum(1,keepdims=True);xy=n[:,:2].copy();k=n[:,2]<0
    s=np.where(xy>=0,1.,-1.);xy[k]=((1-np.abs(xy[:,::-1]))*s)[k];return np.round(np.clip(xy,-1,1)*127).astype(np.int8)
def export(path):
    head=[];blob=bytearray()
    for p in PARTS:
        n=len(p.T);P=p.V[p.T].reshape(-1,3);N=p.N.reshape(-1,3);uv=(p.UV if getattr(p,'UV',None) is not None else np.zeros((n,3,2))).reshape(-1,2)
        lo=P.min(0);sz=np.maximum(P.max(0)-lo,1e-6)
        q=np.round((P-lo)/sz*65535).astype(np.uint16);o=oct8(N);t=np.round(uv*65535).astype(np.uint16);ao=np.round(np.clip(p.AO.reshape(-1),0,1)*255).astype(np.uint8);m=np.repeat(p.M,3).astype(np.uint8)
        rec=np.zeros(n*3,dtype=[('p','<u2',3),('t','<u2',2),('n','i1',2),('m','u1'),('a','u1')]);rec['p']=q;rec['t']=t;rec['n']=o;rec['m']=m;rec['a']=ao
        key=np.concatenate([q,t,o,m[:,None]],1).astype(np.int64);U,first,inv=np.unique(key,axis=0,return_index=True,return_inverse=True);inv=inv.reshape(-1)
        # number vertices in order of use, for cache locality
        T=inv.reshape(-1,3);T=T[np.lexsort((P[::3,0].round(2),P[::3,2].round(2)))];seen=np.full(len(U),-1);seq=T.reshape(-1);_,fi=np.unique(seq,return_index=True);ordr=seq[np.sort(fi)];seen[ordr]=np.arange(len(ordr))
        assert len(ordr)<65536
        vb=rec[first[ordr]].tobytes();ib=seen[seq].astype(np.uint16).tobytes()
        while len(blob)%4:blob+=b'\0'
        e=dict(n=p.name,g=p.node,l=p.lod,m=int(getattr(p,'mir',0)),v=len(ordr),i=len(seq),o=len(blob),b=[round(float(x),6) for x in (*lo,*sz)]);blob+=vb;blob+=ib;head.append(e)
    h=json.dumps(head,separators=(',',':')).encode();h+=b' '*((-len(h))%4)
    open(path,'wb').write(struct.pack('<I',len(h))+h+blob)
    for b,l in((1,'rider'),(2,'chase')):print(l,'tris',sum(len(p.T)*(1+getattr(p,'mir',0)) for p in PARTS if p.lod&b))
    print('bin',(4+len(h)+len(blob))/1e6,'MB')
