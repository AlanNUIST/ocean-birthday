"""Assemble the static site with content-specific URLs, independent of browser cache age."""
from pathlib import Path
from hashlib import sha256
import re
root=Path(__file__).resolve().parents[1]
dest=root/'dist'/'pages'
dest.mkdir(parents=True,exist_ok=True)
html=(root/'index.html').read_text()
for src in sorted(set(re.findall(r'(?:src|href)="([^"]+\.(?:js|css|svg))"',html))):
    data=(root/src).read_bytes()
    stamp=sha256(data).hexdigest()[:12]
    path=Path(src)
    output=path.with_name(f'{path.stem}.{stamp}{path.suffix}')
    (dest/output).parent.mkdir(parents=True,exist_ok=True)
    (dest/output).write_bytes(data)
    html=html.replace(f'"{src}"',f'"{output.as_posix()}"')
(dest/'index.html').write_text(html)
