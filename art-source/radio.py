"""Generate a locally voiced English rescue radio bank for the static game."""
from pathlib import Path
import numpy as np, json, subprocess, soundfile as sf, tempfile
from kokoro_onnx import Kokoro
import os
model_dir=Path(os.environ.get('KOKORO_HOME',Path.home()/'kokoro-tts'))
root=Path(__file__).resolve().parents[1]/'dist'
k=Kokoro(str(model_dir/'kokoro-v1.0.onnx'),str(model_dir/'voices-v1.0.bin'))
dispatch='af_kore'
pilot='am_michael'
tower='bm_daniel'
lines={
'call0':(dispatch,'Rescue Seven, a hiker is trapped below the falls. Look for orange smoke.'),
'call1':(dispatch,'Seven, the bridge is flooded. The village needs that medicine now.'),
'call2':(dispatch,'Rescue Seven, a landslide blocked the mountain road. A family of four is stranded.'),
'call3':(dispatch,'Seven, three surveyors are missing. Search the north ridge with thermal vision.'),
'call4':(dispatch,'Seven, the clinic has lost power. Bring four emergency packs.'),
'board0':(pilot,'Copy. Heading for the falls.'),
'board1':(pilot,'Medicine secured. Ready for takeoff.'),
'board2':(pilot,'Copy. Room for four.'),
'board3':(pilot,'Copy. Thermal camera ready.'),
'board4':(pilot,'Four supply packs on board.'),
'free':(pilot,'Tower, Seven is ready for patrol.'),
'site0':('am_puck','I am here! Down by the water!'),
'site1':('bf_emma','We can see you! The landing site is clear.'),
'site2':('af_heart',"There are four of us, beside the road!"),
'site3':('bm_george','All three of us are here, on the ridge!'),
'site4':('af_sarah',"You're just in time!"),
'help':(pilot,"I see you. Hold on, we're coming in."),
'inbound':(pilot,'Copy. Keep the area clear.'),
'hoist':(pilot,'Harness secure. Bringing you up.'),
'drop':(pilot,'Lowering supplies now.'),
'thanks0':('am_puck','Thank you. You saved me.'),
'thanks1':('bf_emma','Medicine received. Thank you!'),
'thanks2':('af_heart',"We're safe! Thank you."),
'thanks3':('bm_george','You found us. Thank you!'),
'thanks4':('af_sarah','Supplies received. Thanks, Seven.'),
'base':(tower,'Welcome home, Seven. Ground crew, take over.'),
'pad':(tower,'Skids down. Checking fuel now.'),
'waypoint':(pilot,'Touchdown. What a view.'),
'search':(dispatch,'No visual. Try thermal from above.')}
a=[];times={};start=0
for key,(voice,phrase) in lines.items():
 y,sr=k.create(phrase,voice=voice,speed=1.04 if key.startswith("call") else 1.01,lang='en-gb' if voice[0]=='b' else 'en-us')
 ii=np.flatnonzero(np.abs(y)>.004)
 y=y[max(0,ii[0]-1400):ii[-1]+2200]
 lim=5.68 if key.startswith('call') else (3.14 if key.startswith('board') or key=='free' else 2.15 if key.startswith('thanks') else 3.6)
 if len(y)>lim*sr:y=np.interp(np.linspace(0,len(y)-1,int(lim*sr)),np.arange(len(y)),y)
 y=np.tanh(y*.97/max(.04,np.max(np.abs(y))))
 a.append(y);times[key]=[round(start/sr,4),round(len(y)/sr,4),phrase]
 a.append(np.zeros(int(.2*sr)));start+=len(y)+len(a[-1])
 print(key,times[key][1],flush=True)
with tempfile.TemporaryDirectory() as d:
 f=Path(d)/"radio.wav";sf.write(f,np.concatenate(a),sr)
 subprocess.run(['ffmpeg','-v','error','-y','-i',str(f),'-af','highpass=f=105,acompressor=threshold=0.12:ratio=2.3:attack=15:release=100:makeup=1.6','-b:a','80k',str(root/'assets'/'voices.mp3')],check=True)
(root/'src'/'voices.js').write_text('export const voices = '+json.dumps(times,indent=2)+'\n','utf-8')
