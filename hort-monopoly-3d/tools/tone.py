import sys,glob,os
import numpy as np
from PIL import Image, ImageFilter
src,dst=sys.argv[1],sys.argv[2]; os.makedirs(dst,exist_ok=True)
rng=np.random.default_rng(7)
keep=('avatar_','card_back_','ev_','item_','ui_','tile_')
for f in sorted(glob.glob(src+'/*.webp')):
    n=os.path.basename(f)
    if not n.startswith(keep): continue
    im=Image.open(f).convert('RGBA'); a=np.asarray(im).astype(np.float32)/255; rgb,al=a[...,:3],a[...,3:]
    g=(rgb*[.299,.587,.114]).sum(-1,keepdims=True)
    rgb=g+(rgb-g)*.55                      # 降彩度
    rgb=.5+(rgb-.5)*.9+.03                  # 對比放柔、稍微提亮
    rgb=rgb*np.array([1.0,.965,.90])*.97+.02 # 暖色紙感
    h,w=g.shape[:2]
    fine=rng.normal(0,1,(h,w)).astype(np.float32)
    coarse=np.asarray(Image.fromarray((rng.random((h//6+2,w//6+2))*255).astype(np.uint8)).resize((w,h),Image.BICUBIC).filter(ImageFilter.GaussianBlur(2))).astype(np.float32)/255-.5
    rgb=rgb*(1+fine[...,None]*.035+coarse[...,None]*.10)   # 紙張顆粒與纖維
    out=np.concatenate([np.clip(rgb,0,1),al],-1)
    Image.fromarray((out*255+.5).astype(np.uint8),'RGBA').save(os.path.join(dst,n),quality=86,method=4)
print(len(os.listdir(dst)), sum(os.path.getsize(os.path.join(dst,x)) for x in os.listdir(dst))//1024,'KB')
