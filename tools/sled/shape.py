# Side surface of the bodywork: half width x as a smooth function of (z, y), through points
# measured on photographs of the real machine. Shared by build.py and the outline converter.
import numpy as np
P=np.array([ # x, y, z
(.292,.850,-.240),(.330,.812,-.302),(.312,.745,-.580),(.262,.690,-.780),(.236,.625,-.959),(.196,.620,-1.050),(.190,.558,-1.040),(.250,.567,-.867),
(.262,.790,-.560),(.225,.735,-.790),(.330,.700,-.100),(.342,.510,.031),(.352,.640,-.020),(.372,.640,-.330),(.385,.500,-.330),(.378,.380,-.300),(.325,.190,-.363),(.305,.200,-.520),
(.385,.400,-.480),(.350,.560,-.620),(.300,.560,-.740),(.360,.300,-.330),(.345,.280,-.560),(.350,.420,-.090)])
def _phi(a,b):
    r2=((a[:,None]-b[None])**2).sum(2);return r2*np.log(r2+1e-9)*.5
_Q=P[:,[2,1]];_n=len(P);_M=np.zeros((_n+3,_n+3));_M[:_n,:_n]=_phi(_Q,_Q)+2e-3*np.eye(_n);_M[:_n,_n:]=np.c_[np.ones(_n),_Q];_M[_n:,:_n]=_M[:_n,_n:].T
_w=np.linalg.solve(_M,np.r_[P[:,0],0,0,0])
def sideX(z,y):
    q=np.stack([np.ravel(z),np.ravel(y)],1).astype(float);return (_phi(q,_Q)@_w[:_n]+_w[_n]+q@_w[_n+1:]).reshape(np.shape(z))
