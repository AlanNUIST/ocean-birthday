"""Build the two map lettering sets from the OFL TrueType originals in google/fonts.
python3 tools/lettering.py ZCOOLXiaoWei-Regular.ttf MaShanZheng-Regular.ttf
"""
from pathlib import Path
import json, sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen

def build(get_glyph, letters):
    output={}
    for character in dict.fromkeys(letters):
        pen=SVGPathPen(None,ntos=lambda v: str(round(v)))
        bounds=BoundsPen(None)
        for dest in (pen,bounds):
            get_glyph(character,dest)
        x,y,X,Y=bounds.bounds
        output[character]=[round((x+X)/2),round((y+Y)/2),pen.getCommands()]
    return output

def load(path,letters):
    font=TTFont(path)
    assert font['head'].unitsPerEm==1000
    glyphs=font.getGlyphSet()
    return build(lambda c,pen:glyphs[font.getBestCmap()[ord(c)]].draw(pen),letters)

def write(land,ocean):
    assets=Path(__file__).resolve().parents[1]/'assets'
    license_text=(assets/'lettering-license.txt').read_text().strip()
    code=json.dumps(dict(land=land,ocean=ocean),ensure_ascii=False,separators=(',',':'))
    (assets/'lettering.js').write_text('/*\n'+license_text+'\n*/\nconst Lettering='+code+';\n')

LAND='北美洲南欧洲亚洲非大洋极格陵兰岛马达加斯新几内亚'
OCEAN='太平洋印度大西南北冰海珊瑚塔斯曼阿拉伯孟加湾勒比地中挪威白令菲律宾德尔罗斯'
if __name__=='__main__':
    write(load(sys.argv[1],LAND),load(sys.argv[2],OCEAN))
