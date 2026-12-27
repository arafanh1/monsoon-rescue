"""Record the Two Skips narration and store its clip clock with the captions."""
from pathlib import Path
import json, numpy as np, subprocess, soundfile as sf, tempfile
from kokoro_onnx import Kokoro
import os
model_dir=Path(os.environ.get('KOKORO_HOME',Path.home()/'kokoro-tts'))
root=Path(__file__).resolve().parents[1]/'dist'
tts=Kokoro(str(model_dir/'kokoro-v1.0.onnx'),str(model_dir/'voices-v1.0.bin'))
from scipy.signal import butter, sosfilt, resample_poly
rng=np.random.default_rng(42)
def filtered(y,sr,band):
 return sosfilt(butter(3,band,btype='bandpass',fs=sr,output='sos'),y)
def stress(y,sr,t):
 # Use a Praat pitch tier so the original speaker's resonances and pronunciation
 # survive a rise in register. Points are seconds from the line onset.
 from parselmouth import Sound
 from parselmouth.praat import call
 curves={
  5.35:[(0,1.10),(.13,1.28),(.37,1.17),(.54,1.03),(.63,1.32),(.88,1.24),(1.24,1.09)],
  9.89:[(0,1.11),(.09,1.25),(.26,1.38),(.45,1.27),(.62,1.12)],
  11.69:[(0,1.17),(.27,1.26),(.68,1.09),(.89,1.19),(1.35,1.06)],
  14.1:[(0,.98),(.12,1.12),(.49,1.03),(.58,.95),(.7,1.01),(1.23,1.08),(1.49,1.03),(1.77,1.13),(2.16,.96),(2.4,1.02),(2.7,.89)],
  18.4:[(0,1.26),(.6,1.08),(.85,1.22),(1.1,1.08),(1.52,1.14),(2.08,1.23),(2.52,1.11),(2.89,1.27),(3.36,1.15),(3.64,1.06)],
  24.28:[(0,1.23),(.38,1.11),(.65,1.16),(.92,1.12),(1.06,1.34),(1.22,1.26),(1.44,1.36),(1.71,1.17)]
 }
 if t not in curves:return y
 snd=Sound(y,sr)
 m=call(snd,"To Manipulation",.008,92 if t in (5.35,14.1) else 65,540)
 tier=call(m,'Extract pitch tier')
 n=call(tier,'Get number of points')
 x,p=zip(*curves[t])
 for i in range(1,n+1):
  sec=call(tier,'Get time from index',i)
  freq=call(tier,'Get value at index',i)
  mult=np.interp(sec,x,p)
  if t!=14.1:mult=1+(mult-1)*1.65+.09*np.sin(sec*15.1)
  else:mult+=.049*np.sin(sec*29.2)
  if t in (14.1,24.28,9.89):mult*=1+.022*np.sin(sec*39)
  call(tier,'Remove point',i)
  call(tier,'Add point',sec,freq*mult)
 call([tier,m],'Replace pitch tier')
 out=call(m,'Get resynthesis (overlap-add)').values[0]
 if t==14.1:
  out*=np.interp(np.arange(len(out))/sr,[0,.45,.85,1.33,1.92,2.04,2.46,2.8],[.77,.69,.67,.82,.58,.64,.48,.25])
 else:
  core=filtered(out,sr,[950,4450])
  out=np.tanh(1.82*out+1.21*core)
 return out

def take(line,voice,pace,pitch=1):
 y,sr=tts.create(line.replace('’',"'").replace('Mira','Meera'),voice=voice,speed=pace,lang='en-us')
 ix=np.flatnonzero(np.abs(y)>.004)
 y=y[max(0,ix[0]-900):ix[-1]+1250]
 if pitch!=1:y=resample_poly(y,100,round(100*pitch))
 return y/max(.001,np.max(abs(y))),sr
def inhale(s,sr):
 n=int(sr*s)
 noise=rng.normal(size=n)
 air=filtered(noise,sr,[490,1200])+.24*filtered(noise,sr,[1600,2500])
 return np.sin(np.linspace(0,np.pi,n))**1.32*air*.019
lines=[
('base',.83,'Dispatch','Seven, you’re off duty. Go get some rest. We’ve got the next call.'),
('base',5.8,'Pilot','Copy, tower. I’m taking the long way home.'),
('road',4,'Pilot','Every year, I take this road back to the river.'),
('river',2.53,'Mira','Loser buys the tea. Deal?'),
('river',7.33,'Pilot','One. That’s one more than yesterday.'),
('river',10.53,'Mira','Here. Keep your wrist low. Like this.'),
('river',16.48,'Mira','Two! You owe me a cup of tea.'),
('tal',3,'Pilot','Our place was above the tea shop. First balcony past the bend.'),
('village',.73,'Pilot','That August, the river reached our front steps.'),
('village',5.35,'Mira','Watch out! Get back!'),
('village',9.89,'Pilot','Mira!'),
('village',11.69,'Pilot','Talk to me. Where does it hurt?'),
('village',14.1,'Mira','My side… It hurts to breathe.'),
('village',18.4,'Pilot','Rescue, come in! The railing hit her chest. She’s barely breathing.'),
('village',22.68,'Dispatch','Where are you?'),
('village',24.28,'Pilot','Tal! South bank! Please, don’t let her die!'),
('village',27.06,'Dispatch','We’re grounded. We need a break in the clouds.'),
('village',31.09,'Pilot','Mira died in my arms.'),
('village',34.11,'Pilot','Then I heard the helicopter.'),
('village',39.17,'Pilot','I learned to fly so someone else could hear those blades in time.'),
('return',2.07,'Pilot','Two, Mira. I still owe you that tea.')]
clips=[]
schedule=[]
frames=0
for scene,t,name,line in lines:
 voice={'Pilot':'am_michael','Mira':'af_heart','Dispatch':'af_kore'}[name]
 pace=1.0 if name!='Pilot' else .965
 if scene=='village':
  pace=1.08 if t in [5.35,24.28,27.06] else .91 if t>=31 or name=='Mira' else .97
 if scene=='return':pace=.89
 y,sr=take(line,voice,pace)
 if scene=='village':
  if t==5.35:
   a,sr=take('Watch out!',voice,1.1,1.09)
   b,sr=take('Get back!',voice,1.15,1.075)
   y=np.r_[a,inhale(.025,sr),1.15*b]
  elif t==9.89:
   y,sr=take('Meera!',voice,.97,1.04)
  elif t==11.69:
   y,sr=take(line,voice,1.1,1.04)
  elif t==14.1:
   a,sr=take('My side...',voice,.86)
   b,sr=take('It hurts to breathe.',voice,.82,.97)
   y=np.r_[a*.83,inhale(.33,sr),b*np.linspace(.82,.58,len(b)),inhale(.25,sr)]
  elif t==24.28:
   # Keep the pilot's timbre, breaking the location and plea into separate breaths.
   urgent=.74*tts.get_voice_style(voice)+.26*tts.get_voice_style('am_eric')
   a,sr=take('Tal! South bank!',urgent,1.19,1.04)
   b,sr=take('Please, don’t let her die!',urgent,1.18,1.04)
   y=np.r_[a,inhale(.075,sr),b]
  elif t==18.4:
   y,sr=take(line,voice,1.07,1.055)
 if scene=='village':y=stress(y,sr,t)
 if name=='Dispatch':
  y=filtered(y,sr,[335,3800])
  y=.94*np.tanh(y*1.7)
 y=np.tanh(.91*y)
 schedule.append(dict(scene=scene,t=t,speaker=name,text=line,offset=round(frames/sr,5),duration=round(len(y)/sr,5)))
 clips.extend([y,np.zeros(int(sr*.32))])
 frames+=len(y)+len(clips[-1])
 print(scene,t,name,len(y)/sr,flush=True)
limits={'base':11,'road':25,'river':20,'tal':30,'village':45,'return':7.5}
for i,item in enumerate(schedule):
 end=limits[item['scene']]
 if i<len(schedule)-1 and schedule[i+1]['scene']==item['scene']:end=schedule[i+1]['t']
 if item['t']+item['duration']+.18>end:raise RuntimeError(f"Line too long: {item}")
with tempfile.TemporaryDirectory() as d:
 f=Path(d)/'narration.wav';sf.write(f,np.concatenate(clips),sr)
 subprocess.run(['ffmpeg','-v','error','-y','-i',str(f),'-af','highpass=f=92,acompressor=threshold=0.11:ratio=2.3:attack=15:release=100:makeup=1.45','-b:a','112k',str(root/'assets'/'story.mp3')],check=True)
(root/'src'/'lines.js').write_text('export const lines = '+json.dumps(schedule,indent=2)+'\n','utf8')
