"""One printable label per installed station: its QR opens the report form with
the station filled in. Needs `pip install segno playwright` and Edge.

    python tools/reports/qr_labels.py <output folder outside this repository>

Print only after the form is live. An installed label is an address that can
never change: see ALIASES in web/stations.js."""
import base64
import json
import pathlib
import subprocess
import sys

import segno
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[2]
SITE = "https://www.caribbeanguard.org/reportar?p="


def stations():
    code = "import('./web/stations.js').then(()=>import('./web/report-vocab.js')).then(()=>console.log(JSON.stringify(CGStations.rows.filter(CGStations.isPublic).map(r=>[r.n,CGVocab.label('beach',r.beach)]))))"
    return json.loads(subprocess.run(["node", "-e", code], cwd=ROOT, capture_output=True, text=True, encoding="utf-8", check=True).stdout)


def main(out):
    out = pathlib.Path(out).resolve()
    if out.is_relative_to(ROOT):
        sys.exit("Give a folder outside this repository.")
    out.mkdir(parents=True, exist_ok=True)
    font = lambda f: base64.b64encode((ROOT / "web/fonts" / f).read_bytes()).decode()
    logo = base64.b64encode((ROOT / "web/icons/caribbean-guard-logo.png").read_bytes()).decode()
    labels = []
    for n, beach in stations():
        qr = segno.make(SITE + n, error="q", micro=False)  # still reads with a quarter of it scratched
        qr.save(str(out / f"estacion-{n}.svg"), scale=10, border=4, dark="#192935", light="#fff")
        labels.append(f'<section><h1>¿Qué pasó?<br>Repórtalo</h1>{qr.svg_inline(scale=10, border=4, dark="#192935", light="#fff", omitsize=True)}<h2>Estación {n}</h2><p>{beach}</p><footer><img src="data:image/png;base64,{logo}" alt=""><b>Emergencia: llama al 911</b></footer></section>')
    html = f"""<!doctype html><meta charset="utf-8"><style>
@font-face{{font-family:B;font-weight:800;src:url(data:font/woff2;base64,{font("BarlowCondensed-800.woff2")})}}
@font-face{{font-family:T;font-weight:500;src:url(data:font/woff2;base64,{font("Barlow-500.woff2")})}}
@page{{size:6in 9in;margin:0}}*{{box-sizing:border-box;margin:0}}
section{{width:6in;height:9in;padding:.45in;break-after:page;display:flex;flex-direction:column;color:#192935;font-family:T}}
section:last-child{{break-after:auto}}
h1{{font:800 .86in/.92 B;text-transform:uppercase}}svg{{width:4.6in;height:4.6in;margin:.1in auto 0}}
h2{{font:800 .56in/1 B;text-transform:uppercase}}p{{font-size:.27in;margin-top:.04in}}
footer{{margin-top:auto;display:flex;align-items:center;gap:.15in}}img{{height:.62in}}b{{font:800 .34in/1 B;color:#A9372C}}</style>{"".join(labels)}"""
    with sync_playwright() as p:
        b = p.chromium.launch(channel="msedge")
        page = b.new_page()
        page.set_content(html)
        page.evaluate("document.fonts.ready")
        page.pdf(path=str(out / "etiquetas.pdf"), prefer_css_page_size=True, print_background=True)
        page.set_viewport_size({"width": 576, "height": 864})
        for i, (n, _) in enumerate(stations()):
            page.locator("section").nth(i).screenshot(path=str(out / f"estacion-{n}.png"))
        b.close()
    print(f"{len(labels)} labels in {out}")


if __name__ == "__main__":
    main(sys.argv[1]) if len(sys.argv) == 2 else sys.exit(__doc__)
