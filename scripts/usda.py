#!/usr/bin/env python3
"""Look up USDA foods and add them to src/data/foods.json. Runs on your PC only.

  python scripts/usda.py search chicken thigh raw
  python scripts/usda.py export     (rebuilds public/usda.json, the copy the app searches)
  python scripts/usda.py add 05096 chicken-thigh-raw "Chicken thigh, skinless, raw" meat --portion "1 thigh=149"

Data: USDA National Nutrient Database for Standard Reference, Release 28 (public domain).
"""
import argparse
import json
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
FOODS_JSON = HERE.parent / "src" / "data" / "foods.json"
CATEGORIES = ["meat", "seafood", "dairy", "grains", "beans", "vegetables",
              "fruit", "nuts", "pantry", "other"]
# Our field name -> column number in ABBREV.txt (every value is per 100 g)
COLUMNS = {"calories": 3, "protein": 4, "carbs": 7, "fat": 5,
           "fiber": 8, "sugar": 9, "sodium": 15}
# USDA food group -> our category. Groups not listed become "other".
GROUPS = {"0100": "dairy", "0200": "pantry", "0400": "pantry", "0500": "meat", "0600": "pantry",
          "0700": "meat", "0800": "grains", "0900": "fruit", "1000": "meat", "1100": "vegetables",
          "1200": "nuts", "1300": "meat", "1500": "seafood", "1600": "beans", "1700": "meat",
          "1800": "grains", "1900": "pantry", "2000": "grains"}
REQUIRED = ("calories", "protein", "carbs", "fat")


def read_rows(filename):
    with open(HERE / "usda" / filename, encoding="latin-1") as f:
        for line in f:
            yield [value.strip("~") for value in line.rstrip("\r\n").split("^")]


def load_usda():
    names = {row[0]: row[2] for row in read_rows("FOOD_DES.txt")}
    return {row[0]: (names.get(row[0], row[1]), row) for row in read_rows("ABBREV.txt")}


def macros(row):
    """USDA leaves unknown values blank. Those are skipped, never turned into 0."""
    out = {key: float(row[col]) for key, col in COLUMNS.items() if row[col] != ""}
    missing = [key for key in REQUIRED if key not in out]
    if missing:
        raise SystemExit(f"USDA record has no value for: {', '.join(missing)}")
    return out


def usda_portions(row):
    """The household measures USDA lists, as (label, grams)."""
    return [(row[i + 1], float(row[i])) for i in (48, 50) if row[i] and row[i + 1]]


def load_foods():
    return json.loads(FOODS_JSON.read_text(encoding="utf-8")) if FOODS_JSON.exists() else []


def save_foods(foods):
    foods = sorted(foods, key=lambda f: (CATEGORIES.index(f["category"]), f["name"]))
    lines = ",\n".join("  " + json.dumps(f, ensure_ascii=False) for f in foods)
    FOODS_JSON.write_text(f"[\n{lines}\n]\n", encoding="utf-8")


def export_for_app():
    """Writes one short row per food. src/db/usda.ts reads the columns in this order."""
    groups = {row[0]: row[1] for row in read_rows("FOOD_DES.txt")}
    rows = []
    for usda_id, (name, row) in load_usda().items():
        values = [float(row[c]) if row[c] != "" else None for c in COLUMNS.values()]
        if None in values[:len(REQUIRED)]:
            continue  # no use without calories, protein, carbs and fat
        category = GROUPS.get(groups.get(usda_id), "other")
        rows.append([usda_id, name, category, values, usda_portions(row)])
    text = ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in rows)
    out = HERE.parent / "public" / "usda.json"
    out.write_text(f"[\n{text}\n]\n", encoding="utf-8")
    print(f"Wrote {len(rows)} foods to {out.name}")


def make_food(usda, usda_id, food_id, name, category, portions):
    if usda_id not in usda:
        raise SystemExit(f"No USDA record {usda_id}")
    if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", food_id):
        raise SystemExit("The id must be lowercase words joined by dashes")
    return {"id": food_id, "name": name, "category": category,
            "per100g": macros(usda[usda_id][1]),
            "portions": [{"label": label, "grams": grams} for label, grams in portions],
            "usdaId": usda_id}


def parse_portion(text):
    label, _, grams = text.rpartition("=")
    try:
        weight = float(grams)
    except ValueError:
        weight = 0
    if not label or weight <= 0:
        raise argparse.ArgumentTypeError('write portions like "1 cup=240"')
    return label, weight


def main():
    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest="command", required=True)
    search = commands.add_parser("search")
    search.add_argument("words", nargs="+")
    commands.add_parser("export")
    add = commands.add_parser("add")
    add.add_argument("usda_id")
    add.add_argument("food_id")
    add.add_argument("name")
    add.add_argument("category", choices=CATEGORIES)
    add.add_argument("--portion", action="append", type=parse_portion, default=[])
    args = parser.parse_args()
    if args.command == "export":
        export_for_app()
        return
    usda = load_usda()

    if args.command == "search":
        words = [w.lower() for w in args.words]
        hits = [(k, d, r) for k, (d, r) in usda.items() if all(w in d.lower() for w in words)]
        for key, description, row in hits[:40]:
            print(f"{key}  {row[3]:>4} kcal  {description}")
            for label, grams in usda_portions(row):
                print(f"                   {label} = {grams:g} g")
        print(f"{len(hits)} found" + (", showing 40" if len(hits) > 40 else ""))
        return

    foods = load_foods()
    if any(f["id"] == args.food_id for f in foods):
        raise SystemExit(f'"{args.food_id}" is already in foods.json')
    foods.append(make_food(usda, args.usda_id, args.food_id, args.name, args.category, args.portion))
    save_foods(foods)
    print(f"Added {args.name}")


if __name__ == "__main__":
    main()
