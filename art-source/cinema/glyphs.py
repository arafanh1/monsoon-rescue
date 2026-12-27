from fontTools.ttLib import TTFont
from fontTools.pens.basePen import BasePen
from pathlib import Path
import json
class Draw(BasePen):
 def __init__(self,g): super().__init__(g);self.p=[]
 def _moveTo(self,a):self.p.append(['moveTo',*a])
 def _lineTo(self,a):self.p.append(['lineTo',*a])
 def _qCurveToOne(self,a,b):self.p.append(['quadraticCurveTo',*a,*b])
 def _curveToOne(self,a,b,c):self.p.append(['bezierCurveTo',*a,*b,*c])
 def _closePath(self):pass
f=TTFont('dist/assets/barlow-condensed-latin-900-normal.woff2')
g=f.getGlyphSet()
chars={}
for c in set("MONSOONRESCUE"):
 glyph=g[f.getBestCmap()[ord(c)]]
 pen=Draw(g);glyph.draw(pen)
 chars[c]=[glyph.width,pen.p]
Path(__file__).with_name('glyphs.json').write_text(json.dumps(chars))
