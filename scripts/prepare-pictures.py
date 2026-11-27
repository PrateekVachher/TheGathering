import hashlib
import html
import io
import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path
from PIL import Image, ImageOps, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / "assets" / "game-images"
DEST.mkdir(parents=True, exist_ok=True)
HEADERS = {"User-Agent": "ThanksgivingPlayroom/1.0 (small party app; Wikimedia Commons attribution preserved)"}
CACHE = ROOT / "node_modules" / ".cache" / "picture-sourcing"
CACHE.mkdir(parents=True, exist_ok=True)
SUBJECTS = [
    ("pineapple", "pineapple fruit"), ("whisk", "whisk kitchen"),
    ("lemon", "lemon fruit"), ("strawberry", "strawberry fruit"),
    ("broccoli", "broccoli vegetable"), ("kiwi", "kiwifruit cut"),
    ("corn", "corn cob"), ("mushroom", "mushroom food"),
    ("orange", "orange fruit"), ("banana", "banana fruit"),
    ("grater", "grater kitchen"), ("colander", "colander kitchen"),
    ("scissors", "scissors"), ("clothespin", "clothespin"),
    ("pine cone", "pine cone"), ("toothbrush", "toothbrush"),
    ("corkscrew", "corkscrew wine -intitle:Playland -intitle:roller"), ("avocado", "avocado fruit"),
    ("pomegranate", "pomegranate fruit"), ("artichoke", 'artichoke vegetable -intitle:"public house" -intitle:pub'),
    ("pretzel", "pretzel"), ("walnut", "walnut nut"),
    ("cinnamon", "cinnamon sticks"), ("garlic", "garlic bulb"),
    ("onion", "onion bulb"), ("teapot", "teapot"),
    ("acorn", "acorn"), ("chestnut", "chestnut nut"),
    ("raspberry", "raspberry fruit"), ("cauliflower", "cauliflower"),
]

def fetch(url):
    cache = CACHE / hashlib.sha256(url.encode()).hexdigest()
    if cache.exists():
        return cache.read_bytes()
    for attempt in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=HEADERS), timeout=45) as response:
                content = response.read()
                cache.write_bytes(content)
                return content
        except Exception as error:
            print(f"Request failed ({attempt + 1}/5): {url[:100]}: {error}", flush=True)
            if attempt == 4:
                raise
            retry = error.headers.get("Retry-After") if isinstance(error, urllib.error.HTTPError) else None
            time.sleep(int(retry) if retry and retry.isdigit() else 65 if getattr(error, "code", 0) == 429 else 5 * (attempt + 1))

def clean(value):
    return html.unescape(re.sub("<[^>]+>", "", value)).strip()

progress = ROOT / "assets" / "picture-progress.json"
final_manifest = ROOT / "assets" / "picture-manifest.json"
manifest = json.loads(progress.read_text(encoding="utf-8")) if progress.exists() else json.loads(final_manifest.read_text(encoding="utf-8")) if final_manifest.exists() else []
manifest = [item for item in manifest if not any(term in item["title"].lower() for term in ["playland", "public house", "fried artichoke"])]
for answer, search in SUBJECTS:
    if len(manifest) >= 20:
        break
    if any(item["answer"] == answer for item in manifest):
        continue
    print(f"Searching licensed object photo: {answer}", flush=True)
    query = urllib.parse.urlencode({
        "action": "query", "generator": "search",
        "gsrsearch": f'{search} filetype:bitmap -painting -drawing -logo -illustration',
        "gsrnamespace": 6, "gsrlimit": 12, "prop": "imageinfo",
        "iiprop": "url|extmetadata|size", "iiurlwidth": 1200, "format": "json",
    })
    payload = json.loads(fetch("https://commons.wikimedia.org/w/api.php?" + query))
    if "error" in payload:
        raise RuntimeError(payload["error"])
    pages = sorted(payload.get("query", {}).get("pages", {}).values(), key=lambda page: page.get("index", 100))
    selected = None
    for page in pages:
        if not page.get("imageinfo"):
            continue
        info = page["imageinfo"][0]
        if any(term in page["title"].lower() for term in ["playland", "public house", "roller coaster", "fried artichoke"]):
            continue
        metadata = info.get("extmetadata", {})
        license_name = clean(metadata.get("LicenseShortName", {}).get("value", ""))
        eligible = license_name.startswith("CC0") or license_name.startswith("CC BY ") or license_name == "Public domain"
        if not eligible or min(info.get("width", 0), info.get("height", 0)) < 500:
            continue
        if not info.get("thumburl", info["url"]).lower().split("?")[0].endswith((".jpg", ".jpeg", ".png", ".webp")):
            continue
        if answer.split()[0].lower() not in page["title"].lower() and answer not in ["corn", "pine cone", "clothespin"]:
            continue
        selected = (page, info, metadata, license_name)
        break
    if selected is None:
        print(f"No eligible photo found for {answer}; trying a different subject.", flush=True)
        continue
    page, info, metadata, license_name = selected
    asset_id = hashlib.sha256(str(page["pageid"]).encode()).hexdigest()[:14]
    original = ImageOps.exif_transpose(Image.open(io.BytesIO(fetch(info.get("thumburl", info["url"]))))).convert("RGB")
    original.thumbnail((1400, 1000))
    original.save(DEST / f"{asset_id}-full.jpg", quality=88, optimize=True)
    width, height = original.size
    side = int(min(width, height) * 0.34)
    left, top = (width-side)//2, (height-side)//2
    crop = original.crop((left, top, left+side, top+side))
    crop.resize((720, 720)).save(DEST / f"{asset_id}-crop.jpg", quality=90, optimize=True)
    author = clean(metadata.get("Artist", {}).get("value", "Unknown author"))
    manifest.append({
        "id": asset_id, "answer": answer, "aliases": [answer, *({"corn": ["maize", "corn cob"], "clothespin": ["clothes peg", "peg"], "pine cone": ["pinecone"], "kiwi": ["kiwifruit"], "grater": ["cheese grater"]}.get(answer, []))],
        "credit": f'{author} / Wikimedia Commons / {license_name}. Resized and cropped.',
        "source": info["descriptionurl"],
        "license": license_name, "licenseUrl": metadata.get("LicenseUrl", {}).get("value", ""),
        "originalUrl": info["url"], "title": page["title"], "width": width, "height": height,
        "crop": [left, top, side, side],
    })
    progress.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f'  Selected {page["title"]} ({license_name})', flush=True)
    time.sleep(8)

if len(manifest) < 20:
    raise RuntimeError(f"Only {len(manifest)} eligible pictures found; need 20. No incomplete manifest was published.")
for item in manifest:
    aliases = {"whisk": ["balloon whisk", "whisks"], "broccoli": ["romanesco", "romanesco broccoli"], "orange": ["oranges"], "banana": ["bananas"], "colander": ["strainer"], "walnut": ["black walnut", "walnuts"], "strawberry": ["strawberries"], "toothbrush": ["toothbrushes"]}
    item["aliases"] = list(dict.fromkeys(item["aliases"] + aliases.get(item["answer"], [])))
    if item["answer"] in ["lemon", "broccoli", "toothbrush"]:
        full = Image.open(DEST / f'{item["id"]}-full.jpg')
        w, h = full.size
        x, y = {"lemon": (0.68, 0.53), "broccoli": (0.49, 0.34), "toothbrush": (0.77, 0.32)}[item["answer"]]
        side = int(min(w, h) * 0.34)
        left, top = max(0, min(w-side, int(w*x)-side//2)), max(0, min(h-side, int(h*y)-side//2))
        full.crop((left, top, left+side, top+side)).resize((720, 720)).save(DEST / f'{item["id"]}-crop.jpg', quality=90, optimize=True)
        item["crop"] = [left, top, side, side]
(ROOT / "assets" / "picture-manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")
progress.unlink()
sheet = Image.new("RGB", (1200, 20*125), "#f4ede0")
draw = ImageDraw.Draw(sheet)
for i, item in enumerate(manifest):
    full = Image.open(DEST / f'{item["id"]}-full.jpg')
    full.thumbnail((190, 110))
    crop = Image.open(DEST / f'{item["id"]}-crop.jpg').resize((110, 110))
    sheet.paste(full, (250, i*125+5))
    sheet.paste(crop, (460, i*125+5))
    draw.text((10, i*125+15), f'{i+1}. {item["answer"]}', fill="#2c2530")
    draw.text((590, i*125+15), item["title"][:85], fill="#2c2530")
sheet.save(DEST / "contact-sheet.jpg", quality=85)
print("Prepared 20 licensed photos and the crop/full contact sheet.", flush=True)
