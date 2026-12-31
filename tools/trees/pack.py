# npz cells -> raw atlases. Colour is dilated under alpha. blender python (numpy + OIIO). args: outdir
import sys,json,numpy as np,OpenImageIO as oiio,re
sys.path.insert(0,'tools')
src=open('tools/gen.py').read()
lay={}
D=[f'd{i}{v}' for i in range(6) for v in 'ab']
for i in range(6):
    for v in (0,1):lay[f'd{i}{"ab"[v]}']=(i*512,v*768,512,768)
for i,n in enumerate(['d6','d7','s0','s1','s2','s3']):lay[n]=(i*512,1536,512,768)
for i,n in enumerate(['dogwood','willow','cattail','grass','brush','reed','limb','bough']):lay[n]=(i%4*768,2304+i//4*384,768,384)
N=3072;A=np.zeros((N,N,4),np.float32);B=np.zeros((N,N,4),np.float32)
def dilate(c,a):
    # pyramid push-pull so that every hidden texel takes a nearby visible colour
    P=[(c*a,a)]
    while min(P[-1][1].shape[:2])>2:
        x,w=P[-1];h,k=x.shape[0]//2*2,x.shape[1]//2*2;x=x[:h,:k];w=w[:h,:k]
        P.append((x.reshape(h//2,2,k//2,2,-1).mean((1,3)),w.reshape(h//2,2,k//2,2,1).mean((1,3))))
    o=P[-1][0]/np.maximum(P[-1][1],1e-6)
    for x,w in P[-2::-1]:
        u=o.repeat(2,0).repeat(2,1);u=np.pad(u,((0,x.shape[0]-u.shape[0]),(0,x.shape[1]-u.shape[1]),(0,0)),'edge')
        k=np.clip(w*4,0,1);o=x/np.maximum(w,1e-6)*k+u*(1-k)
    return o
bounds={}
for n,(x,y,w,h) in lay.items():
    z=np.load(f'raw/{n}.npz');a=z['a'].astype(np.float32).clip(0,1);d=np.maximum(a,1e-4)
    a[:2]=0;a[:,:2]=0;a[:,-2:]=0                       # clear gutter, the foot stays solid
    c=dilate((z['c']/d).clip(0,1),a);nn=z['n']/d;nn/=np.maximum(1e-3,np.linalg.norm(nn,axis=2,keepdims=True));nn=dilate(nn,a);o=dilate((z['o']/d).clip(0,1),a)
    s=np.where(c<=.0031308,c*12.92,1.055*np.maximum(c,1e-6)**(1/2.4)-.055)
    al=np.clip(a*1.03,0,1);al[al<.02]=0
    A[y:y+h,x:x+w]=np.concatenate([s,al],2)
    B[y:y+h,x:x+w]=np.concatenate([nn[...,0:1]*.5+.5,nn[...,2:3]*.5+.5,o,np.ones_like(o)],2)
    m=a[...,0]>.04;cx=np.nonzero(m.mean(0)>.002)[0];cy=np.nonzero(m.mean(1)>.002)[0]
    bounds[n]=[round(max(0,cx[0]-3)/w,4),round(min(w,cx[-1]+4)/w,4),round(1-max(0,cy[0]-3)/h,4)]
for n,X in (('albedo',A),('data',B)):
    b=oiio.ImageBuf(oiio.ImageSpec(N,N,4,'uint8'));b.set_pixels(oiio.ROI(),X.clip(0,1).copy());b.write(f'raw/{n}.png')
json.dump(bounds,open('raw/bounds.json','w'));print(json.dumps(bounds))
