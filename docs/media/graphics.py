"""Render titles from the same fonts and vector artwork as the Studio site."""
import base64
from html import escape

from studio_capture import ROOT, PUBLIC, RUNS


def uri(file, mime):
    return 'data:'+mime+';base64,'+base64.b64encode(file.read_bytes()).decode()


def artwork(browser, studio, folder, key, index, title, total):
    run = RUNS.get(key)
    height=1000 if run else 900
    page=browser.new_page(viewport={'width':1440,'height':90})
    logo=uri(ROOT/'brand/logo-mark.svg','image/svg+xml')
    hubot=uri(PUBLIC/'hubot-sans-latin.woff2','font/woff2')
    mono=uri(PUBLIC/'martian-mono-latin.woff2','font/woff2')
    css=f"""
        @font-face{{font-family:Hubot;src:url({hubot})}}
        @font-face{{font-family:Martian;src:url({mono})}}
        *{{box-sizing:border-box}}
        body{{margin:0;overflow:hidden;background:#050816;color:white;font-family:Hubot,sans-serif}}
        .mono{{font:540 17px Martian,monospace;letter-spacing:.05em;text-transform:uppercase;color:#94eafb}}
        .brand{{display:flex;align-items:center;font-weight:650;letter-spacing:-.043em}}
        .brand img{{object-fit:contain}}
    """
    count = key.upper()+' / REPLAY' if run else f'{index:02d} / {total}'
    page.set_content(f"""<!doctype html><meta charset=utf-8><style>{css}
      .rail{{display:flex;align-items:center;gap:30px;height:90px;padding:4px 39px 0;background:linear-gradient(108deg,#111532,#050816 45%,#11142c)}}
      .rail:before{{content:'';position:absolute;inset:0 0 auto;height:3px;background:linear-gradient(90deg,#7c3aed,#ec4899 49%,#06b6d4)}}
      b{{font-size:26px;letter-spacing:-.035em;font-weight:560;border-left:1px solid #ffffff35;padding:1px 0 1px 29px}}
      .brand{{margin-left:auto;font-size:25px;gap:8px}}
      .brand img{{width:61px;height:61px}}
      .mono{{font-size:16px}}
      </style><div class=rail><span class=mono>{count}</span><b>{escape(title)}</b>
      <div class=brand><img src="{logo}">Nexora Studio</div></div>""")
    page.evaluate('document.fonts.ready')
    page.screenshot(path=folder/(key+'-rail.png'))
    if key=='office' or run:
        # No UI text in the cover photograph. Capture the live Three.js scene itself.
        stage = studio.page.locator('.office-stage canvas' if run else '.fo-stage canvas').first
        picture = stage.screenshot(type='jpeg',quality=96,
             style='body *{visibility:hidden!important} .fo-stage canvas,.office-stage canvas{visibility:visible!important}')
        source='data:image/jpeg;base64,'+base64.b64encode(picture).decode()
        caption=(key.upper()+'  /  PROJECT REPLAY') if run else f'GUIDED TOUR  /  {total} CHAPTERS'
        main = escape(run['name']) if run else 'Inside the<br>Nexora building'
        subtitle=escape(run['title']) if run else 'Seven floors, and the work behind every door'
        page.set_viewport_size({'width':1440,'height':height})
        page.set_content(f"""<!doctype html><meta charset=utf-8><style>{css}
          html,body{{height:100%}}
          .scene{{position:absolute;right:0;top:0;width:100%;height:100%;object-fit:cover;object-position:{'45%' if run else '22%'} 50%}}
          .haze{{position:absolute;inset:0;background:
           radial-gradient(ellipse at 5% 7%,#4c238969,transparent 42%),
           linear-gradient(90deg,#050816 0%,#070a1cf5 24%,#0c0e27cf 38%,#08091f4a 59%,transparent 89%),
           linear-gradient(0deg,#050816e8,transparent 31%,transparent 79%,#05081688)}}
          main{{position:relative;display:flex;flex-direction:column;justify-content:center;height:100%;padding:0 75px}}
          .brand{{position:absolute;top:55px;left:57px;gap:7px;font-size:39px}}
          .brand img{{width:96px;height:96px}}
          .mono{{font-size:17px;letter-spacing:.11em;display:flex;align-items:center;gap:17px}}
          .mono:before{{content:'';display:inline-block;width:42px;height:3px;background:#67e8f9}}
          h1{{font-size:{'98px' if run else '107px'};font-weight:635;letter-spacing:-.065em;line-height:.99;margin:30px 0 24px}}
          p{{font-size:30px;font-weight:440;letter-spacing:-.03em;color:#e6e9ff;margin:0;text-shadow:0 2px 12px #000}}
          footer{{display:flex;align-items:center;gap:18px;position:absolute;bottom:63px;font:500 17px Martian;letter-spacing:.012em;color:#e4dbff}}
          footer i{{width:6px;height:6px;border-radius:100%;background:#ec4899}}
          body:after{{content:'';position:fixed;bottom:0;left:0;right:0;height:6px;background:linear-gradient(95deg,#7c3aed,#ec4899,#06b6d4)}}
          </style><img class=scene src="{source}"><div class=haze></div><main>
          <div class=brand><img src="{logo}">Nexora Studio</div>
          <div class=mono>{caption}</div><h1>{main}</h1><p>{subtitle}</p>
          <footer>studio.cuteadmoa.site<i></i>English captions</footer></main>""")
        page.evaluate('document.fonts.ready')
        page.screenshot(path=folder/(key+'-cover.jpg'),quality=96)
    page.close()
    studio.page.bring_to_front()
