import base64, sys, pathlib
from playwright.sync_api import sync_playwright

here = pathlib.Path(__file__).parent
out = here / "ut"; out.mkdir(exist_ok=True)   # tools/identitet/ut/ (inte i git)
jobs = [(a.split(":") + ["full"])[:5] for a in sys.argv[1:]]  # namn:storlek:ikon:frö[:lager]

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox", "--disable-gpu"])
    for name, size, icon, seed, layer in jobs:
        pg = b.new_page(viewport={"width": 400, "height": 400})
        pg.goto(f"file://{here}/emblem.html?size={size}&icon={icon}&seed={seed}&layer={layer}")
        pg.wait_for_function("window.DONE===true", timeout=300000)
        data = pg.evaluate("document.getElementById('c').toDataURL('image/png')")
        (out / f"{name}.png").write_bytes(base64.b64decode(data.split(",")[1]))
        print("ok", name)
        pg.close()
    b.close()
