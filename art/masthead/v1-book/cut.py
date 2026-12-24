import sys,numpy as np; from PIL import Image
src,out,theme,q=sys.argv[1],sys.argv[2],sys.argv[3],int(sys.argv[4])
im=np.asarray(Image.open(src).convert('RGB')).astype(float)/255
if theme=='dark': a=im.max(-1); a=np.clip((a-.012)/(1-.012),0,1); c=np.where(a[...,None]>0,im/np.maximum(im.max(-1,keepdims=True),1e-6),0)
else:
    bg=np.array([0xf2,0xee,0xe6])/255; im=np.where(np.abs(im-bg).max(-1,keepdims=True)<=2.5/255,bg,im); d=np.where(im<bg,(bg-im)/bg,(im-bg)/(1-bg+1e-6)).max(-1); a=np.clip((d-.012)/(1-.012),0,1)
    c=np.clip(bg+(im-bg)/np.maximum(a[...,None],1e-6),0,1); c=np.where(a[...,None]>0,c,0)
h,w=a.shape; X=np.linspace(0,1,w); Y=np.linspace(0,1,h); ss=lambda t: (lambda t:t*t*(3-2*t))(np.clip(t,0,1))
a=a*(.25+.75*ss(X/.42))*ss(X/.06)*ss((1-X)/.05)*ss((1-Y)[:,None]/.13)   # quiet behind the words; gone before each cut edge
o=Image.fromarray((np.dstack([c,a])*255+.5).astype('uint8'))
o.save(out.replace('.webp','-2x.webp'),quality=q,alpha_quality=90,method=6)
o.resize((w//2,h//2),Image.LANCZOS).save(out,quality=q+4,alpha_quality=90,method=6)
