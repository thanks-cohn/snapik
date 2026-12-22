"""Build local WOFF2 containers and a deterministic license/coverage catalog."""
from collections import defaultdict
from hashlib import sha256
from io import BytesIO
from itertools import groupby
from pathlib import Path
import json
import shutil
import sys
from tempfile import TemporaryDirectory
from zipfile import ZipFile
from xml.etree.ElementTree import Element, SubElement, tostring

from fontTools.ttLib import TTFont
from fontTools.ttLib.woff2 import WOFF2FlavorData

ARCHIVES = {
    "google-fonts.zip": (63904400, "6c05cb61b746c495319fcc27c522b6a352014ec85b21efc3a4b022993df75c07"),
    "google-fonts-supplement.zip": (7289989, "059c347e30782be33e871d77a3ee8ae6c957800073193a70e791bb2e7febee3a"),
    "google-fonts-expansion.zip": (100009737, "4a266b68d5ea6d2804265452b0199949f64824d8e577821c53281d6a51759d29"),
    "google-fonts-final.zip": (12121373, "e29644f4caf18ccb59f662af27fbb4c6bce7c2de25f1c649ef237486119584d2"),
}

def coverage(font):
    return [[group[0][1], group[-1][1]] for _, run in
            groupby(enumerate(sorted(font.getBestCmap())), lambda point: point[1] - point[0])
            if (group := list(run))]

def identity(font):
    return font["name"].getBestFamilyName()

def choice(source, count):
    data = source.read(count)
    if len(data) != count:
        raise ValueError("Truncated font archive member")
    return data

def package_family(z, source, directory, entries, destination):
    licenses = [name for name in (directory + "/OFL.txt", directory + "/LICENSE.txt") if name in z.namelist()]
    if len(licenses) != 1:
        raise ValueError(f"Expected a source license for {directory}")
    notice = z.read(licenses[0]).decode("utf-8-sig")
    if "SIL OPEN FONT LICENSE" in notice.upper():
        license_id = "OFL-1.1"
    elif "Apache License" in notice and "Version 2.0" in notice:
        license_id = "Apache-2.0"
    else:
        raise ValueError(f"Unrecognized license for {directory}")
    slug = directory.lower().replace("_", "-")
    folder = destination / slug
    folder.mkdir()
    (folder / "LICENSE.txt").write_text(notice, encoding="utf-8")
    readme = directory + "/README.txt"
    if readme in z.namelist():
        (folder / "README.txt").write_bytes(z.read(readme))
    grouped = defaultdict(list)
    for entry in entries:
        if "/static/" in entry:
            continue
        filename = Path(entry).name
        style = "italic" if "italic" in filename.lower() else "normal"
        grouped[style].append(entry)
    if not grouped:
        raise ValueError(f"No primary face for {directory}")
    faces = []
    family = None
    for style, names in sorted(grouped.items()):
        for entry in sorted(names):
            info = z.getinfo(entry)
            if info.file_size > 24 * 1024 * 1024:
                raise ValueError(f"Oversized owner font: {entry}")
            with z.open(entry) as raw:
                data = choice(raw, info.file_size)
            font = TTFont(BytesIO(data), recalcTimestamp=False, recalcBBoxes=False)
            current = identity(font)
            if not current or not font.getBestCmap():
                raise ValueError(f"Missing family or cmap: {entry}")
            if family and family != current:
                raise ValueError(f"Conflicting family names in {directory}: {family} vs {current}")
            family = current
            axes = {axis.axisTag: [axis.minValue, axis.defaultValue, axis.maxValue]
                    for axis in font["fvar"].axes} if "fvar" in font else {}
            weight = font["OS/2"].usWeightClass
            face = f"{style}-{weight}-{sha256(data).hexdigest()[:10]}"
            filename = face + ".woff2"
            font.flavor = "woff2"
            metadata = Element("metadata", {"version": "1.0"})
            license_node = SubElement(metadata, "license")
            SubElement(license_node, "text").text = notice
            font.flavorData = WOFF2FlavorData()
            font.flavorData.metaData = tostring(metadata, encoding="utf-8")
            converted = BytesIO()
            font.save(converted, reorderTables=False)
            output = converted.getvalue()
            result = TTFont(BytesIO(output), recalcTimestamp=False)
            if identity(result) != family or result.getBestCmap() != font.getBestCmap():
                raise ValueError(f"WOFF2 conversion changed font identity or character map: {entry}")
            (folder / filename).write_bytes(output)
            faces.append({"style": style, "weight":weight, "axes":axes,
                          "path":f"fonts/{slug}/{filename}", "source":f"{source}:{entry}",
                          "sourceSha256":sha256(data).hexdigest(), "sha256":sha256(output).hexdigest(),
                          "coverage":coverage(font)})
    category = ("Mono" if "mono" in slug or "code" in slug else
                "Serif" if any(word in slug for word in ("serif", "bodoni", "playfair", "lora", "slab")) else
                "Sans" if any(word in slug for word in ("sans", "inter", "roboto", "lato", "nunito", "poppins")) else "Display and script")
    return {"id":slug,"name":family,"category":category,"license":license_id,
            "notice":f"fonts/{slug}/LICENSE.txt","faces":faces}

CONVENTIONAL = {
    "SourceSerif4": ("ofl/sourceserif4", "SourceSerif4%5Bopsz%2Cwght%5D.ttf",
                    "97b2d4da6e3cb494b5a1e66ae176914d852ccabef49e0c02c0df25f3e39aca0b",
                    "5f94c3fd3a23131a417ab5a0c8452de57e70c3cfb9f604d88241f7065ebf9fd9"),
    "AtkinsonHyperlegibleNext": ("ofl/atkinsonhyperlegiblenext", "AtkinsonHyperlegibleNext%5Bwght%5D.ttf",
                    "5a455d1cfa099b601ab70751bb9673e8fe1854dc4500c80e1a220d0d75e31745",
                    "aca6a428580965d2297d1b718042dd427c2a9443ece3b0d02d758e161e0c4030"),
}

def conventional(destination):
    families = []
    for name, (upstream, original, font_hash, license_hash) in CONVENTIONAL.items():
        directory = Path("assets/fonts/conventional") / name
        font = (directory / (name + "-Variable.ttf")).read_bytes()
        license_text = (directory / "OFL.txt").read_bytes()
        if sha256(font).hexdigest() != font_hash or sha256(license_text).hexdigest() != license_hash:
            raise ValueError(f"Conventional font provenance mismatch: {name}")
        filename = f"{name}/{original}"
        prepared = BytesIO()
        with ZipFile(prepared, "w") as z:
            z.writestr(filename, font)
            z.writestr(name + "/OFL.txt", license_text)
        source = "https://github.com/google/fonts/tree/ba5b6e57f9ba58c967fbe54dafb5eaa12fcc77c9/" + upstream
        with ZipFile(prepared) as z:
            family = package_family(z, source, name, [filename], destination)
            family["category"] = "Serif" if "Serif" in name else "Sans"
            families.append(family)
    return families

def write_catalog(output, families):
    if len(families) != 102 or len({item["name"].casefold() for item in families}) != 102:
        raise ValueError("Expected 100 distinct owner selections and two conventional additions")
    families.sort(key=lambda item: item["name"].casefold())
    (output / "catalog.json").write_text(json.dumps({"version":1,"families":families},ensure_ascii=False,
        separators=(",",":"))+"\n",encoding="utf-8")

def main():
    staging = Path("dist")
    staging.mkdir(exist_ok=True)
    with TemporaryDirectory(dir=staging, prefix=".fonts-") as temporary:
        root = Path(temporary)
        output = root / "result"
        output.mkdir()
        families = []
        for name, (size, expected) in ARCHIVES.items():
            source = Path("assets/fonts") / name
            if not source.is_file() or source.stat().st_size != size:
                sys.exit(f"Missing or truncated LFS object {name} ({expected}). Run git lfs pull.")
            with source.open("rb") as raw:
                from hashlib import file_digest
                if file_digest(raw, "sha256").hexdigest() != expected:
                    sys.exit(f"Invalid LFS object {name}: expected {expected}")
            with ZipFile(source) as z:
                if z.testzip():
                    raise ValueError(f"Invalid archive {name}")
                dirs = defaultdict(list)
                for item in z.namelist():
                    if item.lower().endswith(".ttf"):
                        dirs[item.split("/")[0]].append(item)
                for directory, entries in sorted(dirs.items()):
                    families.append(package_family(z, name, directory, entries, output))
        if len(families) != 100 or len({item["name"].casefold() for item in families}) != 100:
            raise ValueError("Font families do not match the 100 distinct owner selections")
        families.extend(conventional(output))
        write_catalog(output, families)
        target = staging / "presets"
        if target.exists():
            shutil.rmtree(target)
        output.rename(target)
        print(f"Prepared {len(families)} distinct families, {sum(len(f['faces']) for f in families)} faces, "
              f"{sum(file.stat().st_size for file in target.rglob('*') if file.is_file()):,} bytes.")

if __name__ == "__main__":
    main()
