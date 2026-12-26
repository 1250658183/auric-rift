"""Prepare short low-latency, widely decodable game samples from Sound WAVs."""
import glob, wave
import numpy as np
from pathlib import Path

root=Path(__file__).resolve().parent
for name, threshold, duration in [('rifle',.018,.38),('shell',.015,1.15),('rail',.015,1.63),('reload',.004,1.2),('roar',.003,2.6),('wind',0,20)]:
    with wave.open(glob.glob(str(root/name/'*.wav'))[0]) as f:
        sr=f.getframerate()
        a=np.frombuffer(f.readframes(f.getnframes()),dtype='<i2').reshape(-1,2).mean(axis=1)
    a/=np.max(abs(a))
    start=max(0,np.argmax(abs(a)>threshold)-int(sr*.003))
    if name=='wind':
        # Equal power join, without a silent seam.
        n=sr*2
        t=np.linspace(0,np.pi/2,n)
        a[:n]=a[:n]*np.sin(t)+a[-n:]*np.cos(t)
        a=a[:-n]
    else:
        a=a[start:start+int(sr*duration)]
        a[-1200:]*=np.linspace(1,0,1200)
        a[:33]*=np.linspace(0,1,33)
    factor=3 if name=='wind' else 2
    k=np.arange(-32,33)
    h=np.sinc(.92*k/factor)*np.hanning(65)
    a=np.convolve(a,h/sum(h),mode='same')[::factor]
    dest=root/'wind-loop.wav' if name=='wind' else root.parent/'media'/(name+'.wav')
    with wave.open(str(dest),'wb') as f:
        f.setparams((1,2,sr//factor,0,'NONE','NONE'))
        f.writeframes((a*29100/max(abs(a))).astype('<i2').tobytes())
