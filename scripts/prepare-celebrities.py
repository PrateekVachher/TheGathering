"""Prepare the offline, attributed Heads Up portrait bank from Wikimedia Commons.

Run from the repository root: python scripts\\prepare-celebrities.py
Only PD, CC0, CC BY and CC BY-SA photographs are accepted. API responses and
downloads are cached locally; inspect all contact sheets before publishing.
"""

import hashlib
import html
import io
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / "assets" / "celebrities"
CACHE = DEST / ".cache"
HEADERS = {
    "User-Agent": "PlayroomCelebrityPrep/1.0 (licensed party-game portraits; Commons credits preserved)"
}
CATEGORIES = [
    ("hollywood", "Hollywood icons", [
        ("Tom Cruise", "Q37079"), ("Leonardo DiCaprio", "Q38111"),
        ("Dwayne Johnson", "Q10738"), ("Robert Downey Jr.", "Q165219"),
        ("Angelina Jolie", "Q13909"), ("Emma Watson", "Q39476"),
        ("Jennifer Aniston", "Q32522"), ("Will Smith", "Q40096"),
    ]),
    ("music", "Music superstars", [
        ("Taylor Swift", "Q26876"), ("Beyoncé", "Q36153"),
        ("Rihanna", "Q36844"), ("Adele", "Q23215"),
        ("Michael Jackson", "Q2831"), ("Ed Sheeran", "Q47447"),
        ("Shakira", "Q34424"), ("Justin Bieber", "Q34086"),
    ]),
    ("sports", "Sports legends", [
        ("Lionel Messi", "Q615"), ("Cristiano Ronaldo", "Q11571"),
        ("Serena Williams", "Q11459"), ("LeBron James", "Q36159"),
        ("Michael Jordan", "Q41421"), ("Roger Federer", "Q1426"),
        ("Tiger Woods", "Q10993"), ("Usain Bolt", "Q1189"),
    ]),
    ("general", "General · pop culture & public figures", [
        ("Barack Obama", "Q76"), ("Donald Trump", "Q22686"),
        ("Joe Biden", "Q6279"), ("Kamala Harris", "Q10853588"),
        ("Elizabeth II", "Q9682"), ("Oprah Winfrey", "Q55800"),
        ("Gordon Ramsay", "Q15280"), ("David Attenborough", "Q183337"),
        ("Kim Kardashian", "Q186304"), ("MrBeast", "Q57618112"),
    ]),
]

# Manually reviewed replacements/crops may be recorded here, never unlicensed URLs.
FILE_OVERRIDES = {
    "Q36844": "Rihanna in Paris, 2011.jpg",
    "Q34086": "Justin Bieber in Rosemont, Illinois (2015) (cropped).jpg",
    "Q1426": "Roger Federer 2015 (cropped).jpg",
    "Q1189": "Usain Bolt Memorial Van Damme 2012 (cropped).jpg",
    "Q9682": "Elizabeth II greets NASA GSFC employees, May 8, 2007 edit.jpg",
    "Q183337": "David Attenborough 2019.jpg",
    "Q186304": "Kim Kardashian 2011.jpg",
}
CROPS = {}
SOURCE_EDITS = {
    "Q22686": "Commons crop by Ђидо (earlier crop by Queen of Hearts), from File:Official Presidential Portrait of President Donald J. Trump (2025).jpg.",
    "Q9682": "Commons edit by Fir0002, from File:Elizabeth II greets NASA GSFC employees, May 8, 2007.jpg.",
    "Q55800": "Commons crops by Minerva97 and FMSky, from File:Pre Inaugural Reception (52639556983).jpg.",
    "Q57618112": "Commons crop by TheSilksongPikmin, from File:MrBeast in 2026.png; original permission ticket 2026040110012474.",
}


def fetch(url):
    cached = CACHE / hashlib.sha256(url.encode()).hexdigest()
    if cached.exists():
        return cached.read_bytes()
    for attempt in range(5):
        try:
            with urllib.request.urlopen(
                urllib.request.Request(url, headers=HEADERS), timeout=60
            ) as response:
                body = response.read()
            cached.write_bytes(body)
            time.sleep(1.0)
            return body
        except (urllib.error.URLError, TimeoutError) as error:
            if attempt == 4:
                raise
            retry = (
                error.headers.get("Retry-After")
                if isinstance(error, urllib.error.HTTPError) else None
            )
            delay = int(retry) if retry and retry.isdigit() else (
                65 if getattr(error, "code", 0) == 429 else 5 * (attempt + 1)
            )
            print(f"Retry {attempt + 1}: {error}; waiting {delay}s", flush=True)
            time.sleep(delay)
    raise RuntimeError("Download failed")


def api(host, params):
    body = json.loads(fetch(f"https://{host}/w/api.php?" + urllib.parse.urlencode({
        **params, "format": "json",
    })))
    if "error" in body:
        raise RuntimeError(body["error"])
    return body


def clean(value):
    return html.unescape(re.sub("<[^>]+>", "", value)).strip()


def permitted(license_name):
    return (
        license_name == "Public domain"
        or license_name.startswith("CC0")
        or re.fullmatch(r"CC BY(?:-SA)? [1-4]\.0(?: [a-z]{2})?", license_name) is not None
    )


def prepare():
    CACHE.mkdir(parents=True, exist_ok=True)
    published = DEST / "manifest.json"
    previous = json.loads(published.read_text(encoding="utf-8")) if published.exists() else []
    pinned = {
        item["wikidata"].rsplit("/", 1)[-1]: item["title"].removeprefix("File:")
        for item in previous
    }
    previous_by_qid = {item["wikidata"].rsplit("/", 1)[-1]: item for item in previous}
    people = [(category, name, qid) for category, _, names in CATEGORIES for name, qid in names]
    if len({qid for _, _, qid in people}) != len(people):
        raise RuntimeError("Each person must appear only once; General aggregates the entire bank at runtime")
    entities = api("www.wikidata.org", {
        "action": "wbgetentities", "ids": "|".join(qid for _, _, qid in people),
        "props": "claims|labels", "languages": "en",
    })["entities"]
    manifest = []
    for category, name, qid in people:
        entity = entities[qid]
        title = FILE_OVERRIDES.get(qid) or pinned.get(qid) or entity["claims"]["P18"][0]["mainsnak"]["datavalue"]["value"]
        label = entity.get("labels", {}).get("en", {}).get("value", name)
        if label.casefold() != name.casefold():
            raise RuntimeError(f"Identity mismatch: expected {name}, Wikidata returned {label}")
        print(f"{name}: {title}", flush=True)
        existing = previous_by_qid.get(qid)
        if (
            existing and existing["name"] == name
            and existing["title"] == f"File:{title}"
            and permitted(existing["license"]) and existing["author"]
            and (not existing["license"].startswith("CC ") or existing["licenseUrl"])
            and qid not in CROPS and not existing["changes"].startswith("Cropped")
            and (DEST / existing["file"]).exists()
        ):
            with Image.open(DEST / existing["file"]) as image:
                image.load()
                if image.format != "JPEG" or image.size != (existing["width"], existing["height"]):
                    raise RuntimeError(f"{name}: bundled image does not match the manifest")
            retained = {**existing, "categoryId": category}
            source_edit = SOURCE_EDITS.get(qid)
            if source_edit and source_edit not in retained["credit"]:
                retained["credit"] += f" {source_edit}"
            manifest.append(retained)
            continue
        payload = api("commons.wikimedia.org", {
            "action": "query", "titles": f"File:{title}", "prop": "imageinfo",
            "iiprop": "url|extmetadata|size", "iiurlwidth": 900,
        })
        page = next(iter(payload["query"]["pages"].values()))
        info = page["imageinfo"][0]
        metadata = info["extmetadata"]
        license_name = clean(metadata.get("LicenseShortName", {}).get("value", ""))
        if not permitted(license_name):
            raise RuntimeError(f"{name}: unsupported license {license_name}; choose a different Commons file")
        if min(info["width"], info["height"]) < 300:
            raise RuntimeError(f"{name}: source too small")
        author = clean(metadata.get("Artist", {}).get("value", ""))
        license_url = clean(metadata.get("LicenseUrl", {}).get("value", ""))
        if not author or (license_name.startswith("CC ") and not license_url):
            raise RuntimeError(f"{name}: incomplete attribution")
        attribution = [author]
        for field in ("Credit", "Attribution"):
            detail = clean(metadata.get(field, {}).get("value", ""))
            if detail and detail not in attribution:
                attribution.append(detail)
        image = ImageOps.exif_transpose(
            Image.open(io.BytesIO(fetch(info.get("thumburl", info["url"]))))
        ).convert("RGB")
        crop = CROPS.get(qid)
        if crop:
            width, height = image.size
            image = image.crop(tuple(round(value * (width if index % 2 == 0 else height))
                                     for index, value in enumerate(crop)))
        image.thumbnail((900, 1100), Image.Resampling.LANCZOS)
        asset_id = hashlib.sha256(f"headsup:{page['pageid']}".encode()).hexdigest()[:16]
        filename = f"{asset_id}.jpg"
        image.save(DEST / filename, quality=87, optimize=True)
        changes = "Cropped and resized; converted to JPEG." if crop else "Resized; converted to JPEG."
        credit = f'{"; ".join(attribution)} / Wikimedia Commons / {license_name}. {changes}'
        if qid in SOURCE_EDITS:
            credit += f" {SOURCE_EDITS[qid]}"
        manifest.append({
            "id": asset_id, "name": name, "categoryId": category, "file": filename,
            "credit": credit,
            "author": author, "license": license_name, "licenseUrl": license_url,
            "source": info["descriptionurl"], "originalUrl": info["url"],
            "title": page["title"], "wikidata": f"https://www.wikidata.org/wiki/{qid}",
            "width": image.width, "height": image.height,
            "changes": changes,
        })
        (DEST / "progress.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    if len(manifest) != len(people) or any(
        sum(item["categoryId"] == category for item in manifest) < 8
        for category, _, _ in CATEGORIES
    ):
        raise RuntimeError("The complete portrait bank was not prepared; the published manifest was not changed")
    published.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    (DEST / "progress.json").unlink(missing_ok=True)
    for category, label, _ in CATEGORIES:
        entries = [item for item in manifest if item["categoryId"] == category]
        rows = (len(entries) + 3) // 4
        sheet = Image.new("RGB", (1400, 50 + rows * 475), "#faf7ef")
        draw = ImageDraw.Draw(sheet)
        draw.text((20, 12), label, fill="#192d31")
        for index, item in enumerate(entries):
            x, y = (index % 4) * 350, 45 + (index // 4) * 475
            image = Image.open(DEST / item["file"])
            image.thumbnail((330, 410))
            sheet.paste(image, (x + (350 - image.width) // 2, y))
            draw.text((x + 12, y + 416), item["name"], fill="#192d31")
            draw.text((x + 12, y + 436), item["id"], fill="#192d31")
        sheet.save(DEST / f"contact-sheet-{category}.jpg", quality=90)
    credits = ["# Heads Up portrait credits", "", "Actual photographs sourced from Wikimedia Commons. No endorsement implied.",
               "Images were resized/converted (and cropped where noted). Share-alike terms apply to adapted CC BY-SA images.",
               "Each image remains under the license linked below. No runtime network requests are needed.", ""]
    for item in manifest:
        credits += [f'## {item["name"]} — `{item["file"]}`', "", item["credit"], "",
                    f'Source: {item["source"]}', f'Original download: {item["originalUrl"]}',
                    f'License: {item["licenseUrl"] or "Public domain (see source)"}', ""]
    (DEST / "CREDITS.md").write_text("\n".join(credits), encoding="utf-8")
    expected_files = {item["file"] for item in manifest}
    expected_sheets = {f"contact-sheet-{category}.jpg" for category, _, _ in CATEGORIES}
    for path in DEST.glob("*.jpg"):
        if re.fullmatch(r"[a-f0-9]{16}\.jpg", path.name) and path.name not in expected_files:
            path.unlink()
        elif path.name.startswith("contact-sheet-") and path.name not in expected_sheets:
            path.unlink()
    print(f"Prepared {len(manifest)} licensed portraits. VISUALLY REVIEW every contact sheet.", flush=True)


if __name__ == "__main__":
    prepare()
