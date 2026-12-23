"""Compare every audible 20 ms frame of full playback with the real TTS wav."""
from pathlib import Path
import numpy as np
import av
import soundfile as sf
root=Path(__file__).resolve().parents[1]/'outputs/UX'
wave,rate=sf.read(root/'generated.wav',dtype='float32')
c=av.open(str(root/'VoiceStudio.mp4'))
a=c.streams.audio[0]
assert rate==a.rate==48000
samples=np.concatenate([f.to_ndarray()[0] for f in c.decode(a)])
def envelope(x):
    return np.sqrt((x[:len(x)//960*960].reshape(-1,960)**2).mean(1))
ref=envelope(wave)
rec=envelope(samples)
lag=np.argmax(np.correlate(rec,ref,'valid'))
target=rec[lag:lag+len(ref)]
print('start',lag*.02,'seconds',len(wave)/rate,'similarity_20ms',np.corrcoef(ref,target)[0,1],'audible_blocks',sum(ref>.01),'muted_blocks',sum((ref>.01)&(target<.0002)))
