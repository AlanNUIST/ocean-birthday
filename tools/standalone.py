"""Turn the source into one portable HTML file. Run from any directory."""
import re,base64,sys
from pathlib import Path
root=Path(__file__).resolve().parents[1]
s=(root/'index.html').read_text()
s=s.replace('<link rel="stylesheet" href="style.css">','<style>\n'+(root/'style.css').read_text()+'\n</style>')
s=s.replace('assets/mark.svg','data:image/svg+xml;base64,'+base64.b64encode((root/'assets/mark.svg').read_bytes()).decode())
scripts=re.findall('<script defer src="(.*?)"></script>',s)
s=re.sub('<script defer src=".*?"></script>','',s)
embedded='\n'.join('<script>\n'+(root/src).read_text()+'\n</script>' for src in scripts)
s=s.replace('</body>',embedded+'\n</body>')
out=Path(sys.argv[1] if len(sys.argv)>1 else 'dist/Ocean-Birthday.html')
out.parent.mkdir(parents=True,exist_ok=True)
out.write_text(s)
