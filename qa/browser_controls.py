"""Check Studio's real styles against isolated, synthetic controls. No server or accounts."""
import argparse
import base64
import json
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1] / "web"
STYLES = ["engineering", "studio", "responsive", "directory-controls", "floor", "runs", "architecture",
          "site", "full-office", "control-center", "browser-controls"]
SIZES = [(320, 700), (360, 740), (390, 844), (568, 320), (768, 1024), (844, 390),
         (1024, 768), (1440, 900)]
LONG = "Synthetic-Workspace-Model-" + "LongUnbrokenIdentifier" * 12
ICON = '<svg viewBox="0 0 20 20" aria-hidden="true"><path stroke="currentColor" fill="none" d="M14 3 7 10l7 7"/></svg>'


def picker(label, name=""):
    return (f'<select aria-label="{label}" name="{name}"><option value="long">{LONG}</option>'
            '<option value="short">Short option</option></select>')


def directory(label):
    return f"""
    <section class="records" aria-label="{label}" tabindex="-1">
      <div class="tools directory-controls-toolbar"><label class="directory-search-control">
        <span class="directory-control-caption">Search</span><span class="find">{ICON}<input type="search" aria-label="Search {label}"
          placeholder="Search {label}"></span></label><label class="directory-control"><span class="directory-control-caption">Status</span>
          <span class="directory-select-shell">{picker(label + ' filter')}{ICON}</span></label>
        <button type="button" class="csv">{ICON}CSV</button></div>
      <div class="results"><span role="status">1–10 of 1,280</span><button type="button" class="reset-list">{ICON}Reset</button></div>
      <div class="task"><div>{LONG}</div><button type="button">Enable</button></div>
      <nav class="pager directory-pagination"><label class="directory-page-size"><span>Show</span>
        <span class="directory-select-shell"><select aria-label="{label} rows per page">
        <option>100</option><option>25</option></select>{ICON}</span></label>
        <span class="directory-page-summary">Page 121 of 128</span>
        <div class="directory-pagination-main"><button type="button" aria-label="Previous">{ICON}</button>
        <div class="directory-page-numbers"><button>1</button><button aria-current="page">121</button>
        <button>128</button></div><button type="button" aria-label="Next">{ICON}</button></div></nav>
    </section>"""


def fixture():
    return f"""<!doctype html><html lang="en"><head>
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <title>Local synthetic controls</title></head><body>
    <header class="top"><div class="wrap bar">
      <a class="brand"><span class="brand-name">{LONG}</span></a>
      <div class="bar-tools"><button type="button" data-motion-control aria-label="Background motion"></button>
      <button class="small">Sign out</button><button class="menu" aria-label="Toggle menu">{ICON}</button></div>
      <nav></nav></div></header>
    <main class="wrap private">
      <section class="team-floor">
        <div class="floor-bar"><div class="floor-heading"><h1>Project floor</h1></div>
          <div class="floor-picker"><div class="active-picker">{picker('Active project')}</div>
          <button class="new-project">New project</button><button aria-label="Expand office">{ICON}</button></div></div>
        <div class="floor-bar"><div class="floor-heading">Sample floor</div>
          <div class="floor-picker"><label><span>Sample project</span>{picker('Sample project')}</label>
          <button aria-label="Expand sample">{ICON}</button></div></div>
      </section>
      <section class="full-office"><div class="fo-directory">
        <div class="fo-filters"><div class="fo-query">{ICON}<input type="search" aria-label="Search roster"></div>
        <button class="fo-clear">Reset</button><div class="fo-dropdowns">
        <div class="fo-select">{picker('Filter by department')}{ICON}</div>
        <div class="fo-select">{picker('Filter by status')}{ICON}</div></div></div>
        <div class="fo-pager"><span>Per page</span><div class="fo-select">
        <select aria-label="Employees per page"><option>All</option><option>20</option></select>{ICON}</div>
        <button aria-label="Previous roster page">{ICON}</button><span>Page 1 of 6</span>
        <button aria-label="Next roster page">{ICON}</button></div>
      </div></section>
      <form class="panel narrow"><label>Provider{picker('Provider','provider')}</label>
        <label>Model{picker('Model','model')}</label>
        <label>Display name<input name="name" value="{LONG}"></label>
        <label class="check"><input type="checkbox" name="intake">Accept new projects</label>
        <details><summary>Change password{ICON}</summary></details>
        <div class="actions"><button type="button" class="primary">Save profile{ICON}</button></div>
      </form>
      <div class="workspace"><aside>{directory('Projects')}</aside><form class="panel">
        <label>Project name<input type="text" value="{LONG}"></label>
        <label>Brief<textarea>{LONG}</textarea></label>
        <div class="source-field"><label>Source file<input type="file"></label></div>
        <section class="engineering eng-editor"><div class="eng-workbench">
          <section class="eng-service-builder"><div class="eng-service-card">
          <div class="eng-fields"><div class="eng-field"><label>Stack</label>{picker('Stack')}</div>
          <div class="eng-field"><label>Interface</label>{picker('Protocol')}</div></div>
          <div class="eng-dependency-options"><label><input type="checkbox">Dependent service</label></div>
          </div></section>
          <fieldset class="eng-event-builder"><legend>Connections</legend><div class="eng-event-fields">
          <div class="eng-field">{picker('From service')}</div><div class="eng-field">{picker('To service')}</div>
          <div class="eng-field"><input placeholder="Topic"></div><button type="button">Add event</button></div></fieldset>
          <div class="eng-json-editor"><textarea class="eng-json">{LONG}</textarea></div>
        </div></section></form></div>
      <form class="cc"><fieldset class="cc-body"><div class="cc-grid">
        <label class="cc-field">Office view{picker('Default office view')}</label>
        <label class="cc-switch"><span>Default office visibility</span><input type="checkbox" role="switch"></label>
        <label class="cc-field">Search<input type="search" placeholder="Search connectors"></label>
      </div><div class="cc-audit-filters">
        <label class="cc-search">{ICON}<input type="search" aria-label="Search audit history"></label>
        <label class="cc-filter">Actor{picker('Audit actor')}</label>
        <label class="cc-filter">Action{picker('Audit action')}</label>
        <label class="cc-filter">Show<select aria-label="Audit entries per page"><option>All</option></select></label>
      </div><nav class="cc-pages"><button type="button" aria-label="Previous entries">{ICON}</button>
      <span>Page 1 of 20</span><button type="button" aria-label="Next entries">{ICON}</button></nav>
      </fieldset></form>
      <div class="panel">{directory('Members')}<div class="table-scroll" tabindex="0">
        <table style="min-width:720px"><thead><tr><th>Member</th><th>Model</th></tr></thead>
        <tbody><tr><td>Example</td><td>{LONG}</td></tr></tbody></table></div></div>
      <div class="panel"><div class="provider-file"><label>Provider JSON<textarea>{LONG}</textarea></label>
        <input type="file" hidden><div class="file-actions"><button>{ICON}Import JSON</button>
        <button>{ICON}Export JSON</button></div></div></div>
    </main>
    <main class="wrap"><section class="video guided-tour"><div><label>Jump to a chapter{picker('Walkthrough chapter')}</label>
      <div class="tour-links"><button>CC · On</button><a href="#tour">{ICON}Video</a><a href="#tour">{ICON}Captions</a></div></div>
      <div><div class="tour-index"><button>← Previous</button><span>12 / 25</span><button>Next →</button></div></div>
      </section><section class="architecture-map"><div class="arch-expand"><label>Work type{picker('Work type')}</label></div></section>
      {directory('Agents')}
    </main><main class="wrap login"><div>Welcome back</div><form class="panel">
      <label>Email<input type="email"></label><label>Password<input type="password"></label>
      <div class="actions"><button type="button" class="primary">Sign in</button></div></form></main>
    </body></html>"""


METRICS = """() => {
  const problems = [];
  const errors = (el, reason) => problems.push([el.getAttribute('aria-label') || el.name ||
    el.className || el.parentElement.className + ' ' + el.tagName, reason]);
  const all = sel => Array.from(document.querySelectorAll(sel));
  const controls = all('select, input:not([hidden]), textarea, button, summary, .tour-links a, .check, .cc-switch, .eng-dependency-options label');
  for (const el of controls) {
    const r = el.getBoundingClientRect(), css = getComputedStyle(el);
    if (!r.width || !r.height) continue;
    if (r.left < -1 || r.right > innerWidth + 1) errors(el, 'outside viewport');
    if (!el.matches('input[type=checkbox]') && (r.height < 43.95 || r.width < 43.95))
      errors(el, 'target ' + r.width.toFixed(1) + ' x ' + r.height.toFixed(1));
    if (el.matches('input:not([type=checkbox]),textarea,select') &&
        matchMedia('(max-width:900px),(any-pointer:coarse)').matches && parseFloat(css.fontSize) < 16)
      errors(el, 'zoom risk ' + css.fontSize);
    if (el.matches('select')) {
      const icon = el.parentElement.querySelector(':scope > select + svg');
      if (icon) {
        const arrow = icon.getBoundingClientRect();
        if (css.backgroundImage !== 'none' || !arrow.width || getComputedStyle(icon).pointerEvents !== 'none' ||
            arrow.left < r.right - parseFloat(css.paddingRight) + 1 || arrow.right > r.right) errors(el, 'inline arrow/gutter');
      } else if (parseFloat(css.paddingRight) < 34 || css.backgroundImage === 'none') errors(el, 'arrow/gutter');
      if (css.textOverflow !== 'ellipsis') errors(el, 'long value treatment');
      if (r.width - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight) < 22)
        errors(el, 'too little space for the selected value');
      if (el.closest('.pager') && r.width - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight) < 26)
        errors(el, 'three-digit page size clipped');
    }
  }
  if (document.documentElement.scrollWidth > innerWidth + 1)
    problems.push(['document', document.documentElement.scrollWidth + ' > ' + innerWidth]);
  for (const el of all('.pager,.tools,.records,.floor-picker,.eng-field,.eng-service-card,.cc-field,.cc-filter,.cc-pages,.guided-tour label,.panel.narrow label,.fo-dropdowns,.fo-pager')) {
    if (el.scrollWidth > el.clientWidth + 2) errors(el, 'local overflow ' + el.scrollWidth + ' > ' + el.clientWidth);
  }
  for (const el of all('.cc-switch input,.check input,.eng-dependency-options input')) {
    if (el.getBoundingClientRect().height > 28) errors(el, 'checkbox artwork enlarged');
  }
  const table = document.querySelector('.table-scroll');
  if (getComputedStyle(table).overflowX !== 'auto' || table.clientWidth > table.parentElement.clientWidth)
    errors(table, 'table is not locally scrollable');
  if (all('input[hidden]').some(el => el.getBoundingClientRect().height)) problems.push(['input','hidden file picker shown']);
  return {width: innerWidth, controls: controls.length, selects: all('select').length, problems};
}"""


def fixture_document():
    styles = [(ROOT / "public/ambient.css").read_text()]
    styles.extend((ROOT / "src" / (name + ".css")).read_text() for name in STYLES)
    css = "\n".join(styles)
    for font in ("host-grotesk-latin", "hubot-sans-latin", "martian-mono-latin"):
        path = ROOT / "public" / (font + ".woff2")
        uri = "data:font/woff2;base64," + base64.b64encode(path.read_bytes()).decode("ascii")
        css = css.replace("/" + path.name, uri)
    return fixture().replace("</head>", "<style>" + css + "</style></head>")


def run(pw, engine, out):
    browser = (pw.chromium.launch(channel="chrome") if engine == "chrome" else pw.webkit.launch())
    summary = {"engine": engine, "version": browser.version, "layouts": []}
    try:
        for mobile in [True, False]:
            context = browser.new_context(is_mobile=mobile, has_touch=mobile, reduced_motion="reduce",
                                          viewport={"width": 390, "height": 844} if mobile else {"width": 1440, "height": 900})
            page = context.new_page()

            page.route("**/*", lambda route: route.abort())
            page.set_content(fixture_document(), wait_until="domcontentloaded")
            page.evaluate("document.fonts.ready")
            for width, height in SIZES:
                if (width <= 1024) != mobile:
                    continue
                page.set_viewport_size({"width": width, "height": height})
                page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
                record = page.evaluate(METRICS)
                record["size"] = [width, height]
                if record["width"] != width:
                    record["problems"].append(["viewport", "unexpected CSS pixel width"])
                if out and width in (320, 844, 1440):
                    page.screenshot(path=out / f"{engine}-{width}.png")
                summary["layouts"].append(record)
            for label in ("Active project", "Model", "Walkthrough chapter", "Stack", "Members filter"):
                field = page.get_by_label(label, exact=True)
                field.select_option("short")
                field.select_option("long")
                if field.input_value() != "long" or field.locator("option:checked").inner_text() != LONG:
                    raise AssertionError("Native selection failed for " + label)
                field.focus()
                if not field.evaluate("""el => [el, el.parentElement].some(n => {
                  const c = getComputedStyle(n); return c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) >= 2
                })"""):
                    raise AssertionError("Missing focus indicator for " + label)
            context.close()
    finally:
        browser.close()
    return summary


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browser", choices=("chrome", "webkit", "both"), default="both")
    parser.add_argument("--out", type=Path, help="Optional private directory for fixture screenshots and JSON")
    args = parser.parse_args()
    if args.out:
        args.out.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        reports = [run(pw, engine, args.out) for engine in
                   (("chrome", "webkit") if args.browser == "both" else [args.browser])]
    data = json.dumps(reports, indent=2)
    if args.out:
        (args.out / "browser-controls.json").write_text(data + "\n")
    for report in reports:
        print(report["engine"], report["version"], len(report["layouts"]), "layouts")
        for row in report["layouts"]:
            print(row["size"], row["controls"], "controls,", row["selects"], "selects", row["problems"] or "PASS")
    return int(any(row["problems"] for report in reports for row in report["layouts"]))


if __name__ == "__main__":
    raise SystemExit(main())
