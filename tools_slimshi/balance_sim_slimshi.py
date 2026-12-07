#!/usr/bin/env python3
"""Monte Carlo balance simulator for the fishing career loop.

This script has two jobs:
1. Reconstruct the live balance surface from the slimshi content files.
2. Re-run a three-round tuning loop against a 300-player synthetic cohort.

The simulation is intentionally "game-faithful, not UI-faithful":
- fish size follows a * cm^b / 1000 exactly;
- hook fit, line shyness and rod/line break logic mirror the shipped formulas;
- career routing uses archetyped players so progression looks like a real cohort,
  not a perfect spreadsheet optimizer.
"""

from __future__ import annotations

import copy
import json
import math
import random
import re
import statistics
import subprocess
from collections import defaultdict
from dataclasses import dataclass, field
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
CONTENT_PATH = ROOT / "js_slimshi" / "content_slimshi.js"
GEAR_PATH = ROOT / "js_slimshi" / "gear_slimshi.js"
PROFILE_PATH = ROOT / "js_slimshi" / "profile_slimshi.js"

PLAYERS = 300
CAREER_MINUTES = 180
BLOCK_MINUTES = 3

RARITY_VALUE = [8, 14, 30, 70, 160, 400]
TOD_MUL = {"dawn": 1.35, "morning": 1.15, "noon": 0.75, "golden": 1.30, "dusk": 1.25, "night": 0.90}
MODE_BASE_BITE = {"tai": 2.0, "lure": 1.6, "sea": 1.5, "fly": 1.8, "ice": 1.7}
STAGE_WINDOWS = [(0, 15), (15, 45), (45, 120), (120, CAREER_MINUTES)]


def clamp(v, lo=0.0, hi=1.0):
    return max(lo, min(hi, v))


def smooth(a, b, x):
    if a == b:
        return 1.0 if x >= b else 0.0
    t = clamp((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def damp(cur, target, rate, dt):
    if rate <= 0:
        return target
    return cur + (target - cur) * (1 - math.exp(-rate * dt))


def noise1(x):
    return 0.5 + 0.5 * math.sin(x * 1.731 + math.sin(x * 0.37) * 0.9)


def poisson_sample(rng, lam):
    if lam <= 0:
        return 0
    if lam > 35:
        return max(0, int(rng.gauss(lam, math.sqrt(lam)) + 0.5))
    k = 0
    p = 1.0
    limit = math.exp(-lam)
    while p > limit:
        k += 1
        p *= rng.random()
    return k - 1


def weighted_pick(rng, items):
    total = sum(w for _, w in items if w > 0)
    if total <= 0:
        return items[0][0]
    r = rng.random() * total
    acc = 0.0
    for item, weight in items:
        if weight <= 0:
            continue
        acc += weight
        if acc >= r:
            return item
    return items[-1][0]


def quantile(sorted_values, q):
    if not sorted_values:
        return 0.0
    idx = int(clamp(q, 0, 0.999999) * len(sorted_values))
    return sorted_values[min(len(sorted_values) - 1, idx)]


def extract_braced_block(text, marker):
    start = text.index(marker)
    brace_pos = None
    for i in range(start, len(text)):
        if text[i] in "{[":
            brace_pos = i
            break
    if brace_pos is None:
        raise ValueError(f"no brace after {marker!r}")
    opener = text[brace_pos]
    closer = "}" if opener == "{" else "]"
    depth = 0
    quote = None
    escaped = False
    for i in range(brace_pos, len(text)):
        ch = text[i]
        if quote:
            if escaped:
                escaped = False
            elif ch == "\\":
                escaped = True
            elif ch == quote:
                quote = None
            continue
        if ch in ("'", '"', "`"):
            quote = ch
            continue
        if ch == opener:
            depth += 1
        elif ch == closer:
            depth -= 1
            if depth == 0:
                return text[brace_pos : i + 1]
    raise ValueError(f"unterminated block for {marker!r}")


def split_top_level(seq_text):
    items = []
    quote = None
    escaped = False
    depth_brace = depth_bracket = depth_paren = 0
    start = 0
    for i, ch in enumerate(seq_text):
        if quote:
            if escaped:
                escaped = False
            elif ch == "\\":
                escaped = True
            elif ch == quote:
                quote = None
            continue
        if ch in ("'", '"', "`"):
            quote = ch
            continue
        if ch == "{":
            depth_brace += 1
        elif ch == "}":
            depth_brace -= 1
        elif ch == "[":
            depth_bracket += 1
        elif ch == "]":
            depth_bracket -= 1
        elif ch == "(":
            depth_paren += 1
        elif ch == ")":
            depth_paren -= 1
        elif ch == "," and depth_brace == depth_bracket == depth_paren == 0:
            item = seq_text[start:i].strip()
            if item:
                items.append(item)
            start = i + 1
    tail = seq_text[start:].strip()
    if tail:
        items.append(tail)
    return items


def parse_simple_object(obj_text):
    body = obj_text.strip()
    if body.startswith("{") and body.endswith("}"):
        body = body[1:-1]
    out = {}
    for entry in split_top_level(body):
        if ":" not in entry:
            continue
        key, value = entry.split(":", 1)
        key = key.strip().strip("'").strip('"')
        value = value.strip()
        if value in ("true", "false"):
            out[key] = value == "true"
        elif value == "null":
            out[key] = None
        elif value.startswith(("'", '"')) and value.endswith(("'", '"')):
            out[key] = value[1:-1]
        else:
            try:
                out[key] = float(value) if "." in value else int(value)
            except ValueError:
                out[key] = value
    return out


def js_number_map(text, marker):
    block = extract_braced_block(text, marker)
    return {k: float(v) for k, v in re.findall(r"([A-Za-z0-9_]+)\s*:\s*([0-9.]+)", block)}


def load_content_exports():
    node_script = f"""
import fs from 'node:fs';
const source = fs.readFileSync({json.dumps(str(CONTENT_PATH))}, 'utf8');
const mod = await import('data:text/javascript;charset=utf-8,' + encodeURIComponent(source));
const ns = mod;
const out = {{}};
for (const key of ['SPECIES', 'SPOTS', 'LINES', 'ROD_POWERS', 'TACKLE', 'LURES', 'BAITS', 'FLIES', 'RANKS']) out[key] = ns[key];
process.stdout.write(JSON.stringify(out));
"""
    raw = subprocess.check_output(["node", "--input-type=module", "-e", node_script], text=True)
    return json.loads(raw)


@dataclass
class BalanceConfig:
    species: dict
    spots: dict
    lines: dict
    rod_powers: dict
    hooks: dict
    tackle: dict
    baits: dict
    lures: dict
    flies: dict
    ranks: list
    starter_coins: int
    starter_chum: int
    starter_lines: set
    starter_line_by_mode: dict
    starter_rods: set
    economy_mode: str
    economy: dict
    lift_base: dict
    rod_kgf: dict
    swim_ref: dict
    auto_hook_target: float
    auto_hook_floor: float
    rig_light_bonus: float
    rig_heavy_penalty: float
    rig_hook_over: float
    rig_min: float
    rig_max: float


def load_live_config():
    content = load_content_exports()
    gear_text = GEAR_PATH.read_text()
    profile_text = PROFILE_PATH.read_text()

    hooks = {}
    gear_block = extract_braced_block(gear_text, "export const GEAR =")
    for mode in ("tai", "lure", "sea", "fly", "ice"):
        match = re.search(rf"{mode}\s*:\s*\{{", gear_block)
        if not match:
            continue
        start = match.start()
        sub = gear_block[start:]
        block = extract_braced_block(sub, f"{mode}:")
        hooks_array = extract_braced_block(block, "hooks:")
        hook_entries = []
        for item in split_top_level(hooks_array[1:-1]):
            if "id:" not in item:
                continue
            hook_entries.append(
                {
                    "id": re.search(r"id:\s*'([^']+)'", item).group(1),
                    "min": float(re.search(r"min:\s*([0-9.]+)", item).group(1)),
                    "max": float(re.search(r"max:\s*([0-9.]+)", item).group(1)),
                    "sabiki": "sabiki: true" in item,
                }
            )
        hooks[mode] = hook_entries

    rod_kgf = js_number_map(gear_text, "const ROD_KGF =")
    lift_base = js_number_map(gear_text, "const LIFT_BASE =")
    swim_ref = {}
    swim_block = extract_braced_block(gear_text, "const SWIM_REF =")
    for key, body in re.findall(r"([A-Za-z0-9_]+)\s*:\s*\{([^{}]+)\}", swim_block):
        swim_ref[key] = parse_simple_object("{" + body + "}")

    starter_coins = int(re.search(r"const STARTER_COINS = (\d+);", profile_text).group(1))
    starter_chum = int(re.search(r"const STARTER_CHUM = (\d+);", profile_text).group(1))
    starter_lines = set(re.findall(r"(l\d+): true", extract_braced_block(profile_text, "const STARTER_LINES =")))
    starter_line_by_mode = dict(re.findall(r"(tai|lure|sea|fly|ice): '([^']+)'", extract_braced_block(profile_text, "const STARTER_LINE_BY_MODE =")))
    starter_rods = set(re.findall(r"'([^']+)': true", extract_braced_block(profile_text, "const STARTER_RODS =")))

    auto_hook_target = float(re.search(r"const target = median \* ([0-9.]+);", gear_text).group(1))
    auto_hook_floor = float(re.search(r"target \* ([0-9.]+)\)\)", gear_text).group(1))
    rig_light_bonus = float(re.search(r"\* ([0-9.]+) \* sens;\n  \} else", gear_text).group(1))
    rig_heavy_penalty = float(re.search(r"ratio \* ([0-9.]+) \* sens", gear_text).group(1))
    rig_hook_over = float(re.search(r"over \* ([0-9.]+) \* sens", gear_text).group(1))
    rig_min, rig_max = [float(x) for x in re.search(r"return clamp\(k, ([0-9.]+), ([0-9.]+)\);", gear_text).groups()]

    economy_mode = "compressed" if "ECON_PIVOT_KG" in profile_text else "linear"
    economy = {}
    for key in ("ECON_PIVOT_KG", "ECON_HEAVY_EXP", "ECON_QUAL_BASE", "ECON_QUAL_DIV", "ECON_QUAL_FLAT"):
        m = re.search(rf"const {key} = ([0-9.]+);", profile_text)
        if m:
            economy[key] = float(m.group(1))

    species = {}
    for sid, spec in content["SPECIES"].items():
        species[sid] = {
            "id": sid,
            "len": spec["len"],
            "a": spec["a"],
            "b": spec["b"],
            "rarity": spec["rarity"],
            "power": spec["power"],
            "run": spec["run"],
            "jump": spec["jump"],
            "where": spec.get("where", {}),
            "bait": spec.get("bait", {}),
            "lure": spec.get("lure", {}),
            "fly": spec.get("fly", {}),
            "ice": spec.get("ice", {}),
            "night": bool(spec.get("night")),
            "boss": bool(spec.get("boss")),
            "seafood": bool(spec.get("seafood")),
        }

    spots = {s["id"]: s for s in content["SPOTS"]}
    lines = {l["id"]: dict(l) for l in content["LINES"]}
    rod_powers = {mode: [dict(x) for x in arr] for mode, arr in content["ROD_POWERS"].items()}
    tackle = {k: dict(v) for k, v in content["TACKLE"].items()}
    baits = {b["id"]: dict(b) for b in content["BAITS"]}
    lures = {l["id"]: dict(l) for l in content["LURES"]}
    flies = {f["id"]: dict(f) for f in content["FLIES"]}

    return BalanceConfig(
        species=species,
        spots=spots,
        lines=lines,
        rod_powers=rod_powers,
        hooks=hooks,
        tackle=tackle,
        baits=baits,
        lures=lures,
        flies=flies,
        ranks=list(content["RANKS"]),
        starter_coins=starter_coins,
        starter_chum=starter_chum,
        starter_lines=starter_lines,
        starter_line_by_mode=starter_line_by_mode,
        starter_rods=starter_rods,
        economy_mode=economy_mode,
        economy=economy,
        lift_base=lift_base,
        rod_kgf=rod_kgf,
        swim_ref=swim_ref,
        auto_hook_target=auto_hook_target,
        auto_hook_floor=auto_hook_floor,
        rig_light_bonus=rig_light_bonus,
        rig_heavy_penalty=rig_heavy_penalty,
        rig_hook_over=rig_hook_over,
        rig_min=rig_min,
        rig_max=rig_max,
    )


def rod_power_near(cfg, mode, stiffness):
    arr = cfg.rod_powers[mode]
    if stiffness is None:
        return arr[len(arr) // 2]["id"]
    return min(arr, key=lambda x: abs(x["k"] - stiffness))["id"]


def legacy_rods_in_use(cfg):
    rods = set()
    for key, tk in cfg.tackle.items():
        mode = key.split(":")[1]
        rods.add(f"{mode}:{rod_power_near(cfg, mode, tk.get('rod', {}).get('stiffness'))}")
    rods.add("sea:M")
    return rods


def make_baseline_from_live(live_cfg):
    cfg = copy.deepcopy(live_cfg)

    cfg.starter_coins = 2000
    cfg.starter_lines = {"l06", "l10", "l20"}
    cfg.starter_line_by_mode = {"tai": "l10", "lure": "l10", "sea": "l20", "fly": "l10", "ice": "l10"}
    cfg.starter_rods = legacy_rods_in_use(cfg)
    cfg.economy_mode = "linear"
    cfg.economy = {}

    cfg.lines["l06"].update({"breakKg": 2.2, "stealth": 1.25, "price": 0})
    cfg.lines["l10"].update({"breakKg": 4.5, "stealth": 1.08, "price": 800})
    cfg.lines["l20"].update({"breakKg": 9.0, "stealth": 0.90, "price": 3000})
    cfg.lines["l40"].update({"breakKg": 20.0, "stealth": 0.70, "price": 12000})
    cfg.lines["l80"].update({"breakKg": 45.0, "stealth": 0.48, "price": 40000})
    cfg.lines["l200"].update({"breakKg": 260.0, "stealth": 0.32, "price": 200000})

    cfg.baits["corn"]["price"] = 200
    cfg.baits["red"]["price"] = 600
    cfg.flies["nymph"]["price"] = 900
    cfg.flies["streamer"]["price"] = 1600
    cfg.lures["popper"]["price"] = 1200
    cfg.lures["spinner"]["price"] = 1800
    cfg.lures["vib"]["price"] = 2500
    cfg.spots["surge"]["lock"]["price"] = 50000000

    cfg.rod_powers["tai"] = [
        {"id": "p19", "k": 0.62, "price": 600},
        {"id": "p28", "k": 0.80, "price": 800},
        {"id": "p37", "k": 1.00, "price": 1200},
    ]
    cfg.rod_powers["lure"] = [
        {"id": "UL", "k": 0.80, "price": 500},
        {"id": "L", "k": 1.00, "price": 600},
        {"id": "ML", "k": 1.30, "price": 800},
        {"id": "M", "k": 1.60, "price": 1000},
        {"id": "MH", "k": 2.00, "price": 1500},
        {"id": "H", "k": 2.50, "price": 2200},
    ]
    cfg.rod_powers["sea"] = [
        {"id": "M", "k": 2.00, "price": 3000},
        {"id": "H", "k": 2.60, "price": 4500},
        {"id": "XH", "k": 3.40, "price": 8000},
    ]
    cfg.rod_powers["fly"] = [
        {"id": "w3", "k": 0.70, "price": 1500},
        {"id": "w5", "k": 1.00, "price": 1800},
        {"id": "w8", "k": 1.50, "price": 2600},
    ]
    cfg.rod_powers["ice"] = [
        {"id": "UL", "k": 0.55, "price": 300},
        {"id": "L", "k": 0.75, "price": 400},
        {"id": "M", "k": 1.00, "price": 500},
    ]

    cfg.hooks["tai"] = [
        {"id": "h1", "min": 0.0, "max": 0.55, "sabiki": False},
        {"id": "h3", "min": 0.02, "max": 1.6, "sabiki": False},
        {"id": "h5", "min": 0.06, "max": 4.5, "sabiki": False},
        {"id": "h8", "min": 0.65, "max": 14.0, "sabiki": False},
        {"id": "h12", "min": 2.0, "max": 95.0, "sabiki": False},
    ]
    cfg.hooks["lure"] = [
        {"id": "h8", "min": 0.0, "max": 1.2, "sabiki": False},
        {"id": "h4", "min": 0.08, "max": 4.5, "sabiki": False},
        {"id": "h1", "min": 0.45, "max": 14.0, "sabiki": False},
        {"id": "h30", "min": 1.8, "max": 140.0, "sabiki": False},
    ]
    cfg.hooks["sea"] = [
        {"id": "h20", "min": 0.15, "max": 9.5, "sabiki": False},
        {"id": "h50", "min": 0.75, "max": 38.0, "sabiki": False},
        {"id": "h80", "min": 8.0, "max": 460.0, "sabiki": False},
    ]
    cfg.hooks["fly"] = [
        {"id": "h18", "min": 0.0, "max": 1.0, "sabiki": False},
        {"id": "h14", "min": 0.05, "max": 2.8, "sabiki": False},
        {"id": "h10", "min": 0.25, "max": 6.5, "sabiki": False},
        {"id": "h6", "min": 0.85, "max": 22.0, "sabiki": False},
    ]
    cfg.hooks["ice"] = [
        {"id": "h12", "min": 0.0, "max": 1.2, "sabiki": False},
        {"id": "h8", "min": 0.05, "max": 4.5, "sabiki": False},
        {"id": "h4", "min": 0.35, "max": 18.0, "sabiki": False},
    ]

    cfg.lift_base = {"tai": 1.0, "lure": 1.2, "sea": 4.0, "fly": 0.5, "ice": 1.5}
    cfg.rod_kgf = {"tai": 68.0, "lure": 62.0, "sea": 30.0, "fly": 15.0, "ice": 12.0}
    cfg.swim_ref = {
        "stream": {"dRef": 0.185, "sens": 1.15, "hookCap": 0.45},
        "ice": {"dRef": 0.185, "sens": 1.10, "hookCap": 0.40},
        "ditch": {"dRef": 0.195, "sens": 0.95, "hookCap": 0.30},
        "villa": {"dRef": 0.205, "sens": 1.00, "hookCap": 0.65},
        "reservoir": {"dRef": 0.220, "sens": 0.85, "hookCap": 0.65},
        "coast": {"dRef": 0.340, "sens": 0.35, "hookCap": 2.50, "seaComp": 1.22},
        "surge": {"dRef": 0.360, "sens": 0.30, "hookCap": 3.00, "seaComp": 1.28},
        "harbor": {"dRef": 0.520, "sens": 0.18, "hookCap": 10.0, "seaComp": 1.72},
    }
    cfg.auto_hook_target = 0.42
    cfg.auto_hook_floor = 0.22
    cfg.rig_light_bonus = 0.38
    cfg.rig_heavy_penalty = 0.24
    cfg.rig_hook_over = 0.28
    cfg.rig_min = 0.48
    cfg.rig_max = 1.80
    return cfg


def line_diameter(line_id):
    return {"l06": 0.128, "l10": 0.165, "l20": 0.235, "l40": 0.33, "l80": 0.47, "l200": 0.74}.get(line_id, 0.2)


def rank_of(cfg, xp):
    rank = 0
    for i, item in enumerate(cfg.ranks):
        if xp >= item["xp"]:
            rank = i
    return rank


def max_species_kg(spec):
    return spec["a"] * (spec["len"][1] ** spec["b"]) / 1000.0


def fish_at_quality(spec, q, rng):
    t = clamp((q / 100.0) ** 0.9 + (rng.random() - 0.5) * 0.08, 0.0, 1.0)
    length = spec["len"][0] + (spec["len"][1] - spec["len"][0]) * t
    weight = spec["a"] * (length ** spec["b"]) / 1000.0
    return {
        "id": spec["id"],
        "kind": "fish",
        "q": round(q),
        "lengthCm": round(length * 10) / 10.0,
        "weightKg": round(weight * 100) / 100.0,
        "rarity": spec["rarity"],
        "power": spec["power"],
        "run": spec["run"],
        "jump": spec["jump"],
        "boss": spec["boss"],
    }


def make_fish_len(spec, length_cm):
    length = clamp(length_cm, spec["len"][0], spec["len"][1])
    q = round(100 * (((length - spec["len"][0]) / max(1e-6, spec["len"][1] - spec["len"][0])) ** (1 / 0.9)))
    weight = spec["a"] * (length ** spec["b"]) / 1000.0
    return {
        "id": spec["id"],
        "kind": "fish",
        "q": q,
        "lengthCm": round(length * 10) / 10.0,
        "weightKg": round(weight * 100) / 100.0,
        "rarity": spec["rarity"],
        "power": spec["power"],
        "run": spec["run"],
        "jump": spec["jump"],
        "boss": spec["boss"],
    }


def roll_quality(spot, rng):
    lo, hi = spot["quality"]
    r = (rng.random() + rng.random() + rng.random() * 1.2) / 3.2
    t = clamp(r + (0.3 if rng.random() < 0.06 else 0.0), 0.0, 1.0)
    return round(lo + (hi - lo) * t)


def raw_fish_value(cfg, fish):
    rarity = fish["rarity"]
    rar = RARITY_VALUE[rarity] if rarity < len(RARITY_VALUE) else 10
    kg = max(0.15, float(fish["weightKg"]))
    q = float(fish["q"])
    if cfg.economy_mode == "compressed":
        pivot = cfg.economy["ECON_PIVOT_KG"]
        exp = cfg.economy["ECON_HEAVY_EXP"]
        mass = kg if kg <= pivot else pivot + (kg - pivot) ** exp
        return round(mass * rar * (cfg.economy["ECON_QUAL_BASE"] + q / cfg.economy["ECON_QUAL_DIV"]) * 10 + q * cfg.economy["ECON_QUAL_FLAT"])
    return round(kg * rar * (0.4 + q / 100.0) * 10 + q * 2)


def sell_value(cfg, fish):
    return raw_fish_value(cfg, fish)


def catch_xp(fish):
    return 10 + fish["weightKg"] * 6 * (1 + fish["rarity"] * 0.6) + fish["q"] * 0.4


def rod_power_rel(cfg, mode, rod_id):
    arr = cfg.rod_powers[mode]
    mid = arr[len(arr) // 2]["k"]
    rod = next(x for x in arr if x["id"] == rod_id)
    return rod["k"] / mid


def rod_rating_kg(cfg, mode, rod_id):
    arr = cfg.rod_powers[mode]
    mid = arr[len(arr) // 2]["k"]
    rod = next(x for x in arr if x["id"] == rod_id)
    return cfg.rod_kgf[mode] * rod["k"] / mid


def hook_fit(hook, kg):
    if not hook:
        return {"take": 1.0, "hold": 1.0}
    take = 1.0 if kg >= hook["min"] else (clamp(kg / max(1e-3, hook["min"])) ** 1.65) * 0.22
    hold = 1.0 if kg <= hook["max"] else clamp(1 - (kg - hook["max"]) / (hook["max"] * 1.45), 0.08, 1.0)
    return {"take": take, "hold": hold}


def hook_for_spot(cfg, mode, spot_id):
    hooks = [h for h in cfg.hooks[mode] if not h.get("sabiki")]
    weights = []
    for spec in cfg.species.values():
        if spot_id not in spec["where"]:
            continue
        weights.append(max_species_kg(spec))
    weights.sort()
    if not weights:
        return hooks[0]
    game_fish = [w for w in weights if w >= 0.2]
    ref = game_fish if game_fish else weights
    median = ref[min(len(ref) - 1, int(len(ref) * 0.45))]
    target = median * cfg.auto_hook_target
    floor = max(0.06, target * cfg.auto_hook_floor)
    for hook in hooks:
        if hook["max"] >= target and hook["min"] <= floor:
            return hook
    for hook in hooks:
        if hook["max"] >= target:
            return hook
    return hooks[-1]


def rig_fit(cfg, spot_id, mode, line_id, hook):
    d = line_diameter(line_id)
    spot_cfg = cfg.swim_ref.get(spot_id, cfg.swim_ref["reservoir"])
    sens = spot_cfg["sens"] * (0.65 if mode == "lure" and spot_id != "stream" else 1.0)
    k = 1.0
    if d < spot_cfg["dRef"]:
        k *= 1 + clamp((spot_cfg["dRef"] - d) / spot_cfg["dRef"], 0, 0.45) * cfg.rig_light_bonus * sens
    else:
        ratio = (d - spot_cfg["dRef"]) / spot_cfg["dRef"]
        k *= clamp(1 - ratio * cfg.rig_heavy_penalty * sens, 0.56 if cfg.rig_min >= 0.5 else 0.54, 1.0)
    if spot_cfg.get("seaComp") and d >= 0.33:
        heavy = clamp((d - 0.235) / (0.74 - 0.235), 0, 1)
        k *= 1 + (spot_cfg["seaComp"] - 1) * heavy
    if hook and hook["min"] > spot_cfg["hookCap"]:
        over = (hook["min"] - spot_cfg["hookCap"]) / max(0.25, spot_cfg["hookCap"])
        k *= clamp(1 / (1 + over * cfg.rig_hook_over * sens), 0.58, 1.0)
    elif hook and hook["min"] <= 0.05 and spot_cfg["hookCap"] <= 0.65:
        k *= 1.06
    return clamp(k, cfg.rig_min, cfg.rig_max)


def rod_for_species_weight(cfg, mode, weight, prefer_light=False):
    arr = cfg.rod_powers[mode]
    target = math.sqrt(max(0.05, weight))
    want = arr[-1]["id"]
    best = None
    best_gap = 999.0
    for rod in arr:
        rel = rod["k"] / arr[len(arr) // 2]["k"]
        gap = abs(rel - target)
        if prefer_light:
            gap += max(0.0, rel - target) * 0.25
        if gap < best_gap:
            best_gap = gap
            best = rod["id"]
    return best or want


def available_rod_ids(cfg, mode, owned_rods):
    return [rod["id"] for rod in cfg.rod_powers[mode] if f"{mode}:{rod['id']}" in owned_rods]


def choose_lure_or_bait(cfg, player, spot_id, mode):
    if mode == "tai":
        ids = sorted(player.owned_baits)
        best_id, best_score = "dough", -1.0
        for bait_id in ids:
            score = 0.0
            for spec in cfg.species.values():
                score += spec["where"].get(spot_id, 0) * spec["bait"].get(bait_id, 0.05)
            if score > best_score:
                best_id, best_score = bait_id, score
        return best_id
    if mode == "fly":
        ids = sorted(player.owned_flies)
        best_id, best_score = "dry", -1.0
        for fly_id in ids:
            score = 0.0
            for spec in cfg.species.values():
                score += spec["where"].get(spot_id, 0) * spec["fly"].get(fly_id, 0.02)
            if score > best_score:
                best_id, best_score = fly_id, score
        return best_id
    if mode in ("lure", "sea"):
        ids = sorted(player.owned_lures)
        best_id, best_score = "minnow", -1.0
        for lure_id in ids:
            score = 0.0
            for spec in cfg.species.values():
                score += spec["where"].get(spot_id, 0) * spec["lure"].get(lure_id, 0.03)
            if score > best_score:
                best_id, best_score = lure_id, score
        return best_id
    return "jig"


def species_weights_for_option(cfg, spot_id, mode, bait_or_lure, hook):
    out = []
    for spec in cfg.species.values():
        base = spec["where"].get(spot_id, 0)
        if base <= 0:
            continue
        max_kg = max_species_kg(spec)
        if max_kg < hook["min"]:
            continue
        if mode == "tai":
            weight = base * spec["bait"].get(bait_or_lure, 0.05)
        elif mode == "fly":
            weight = base * spec["fly"].get(bait_or_lure, 0.02)
        elif mode == "ice":
            weight = base * spec["ice"].get("jig", 0.03)
        else:
            weight = base * spec["lure"].get(bait_or_lure, 0.03)
        out.append((spec["id"], weight))
    return out


def representative_target_weight(cfg, spot_id, mode, bait_or_lure, hook, trophy_bias):
    vals = []
    for sid, w in species_weights_for_option(cfg, spot_id, mode, bait_or_lure, hook):
        spec = cfg.species[sid]
        for _ in range(max(1, int(w))):
            vals.append(max_species_kg(spec))
    if not vals:
        return 1.0
    vals.sort()
    return quantile(vals, trophy_bias)


def choose_line(cfg, player, spot_id, mode, hook, bait_or_lure):
    target_q = {"float_finesse": 0.58, "predator_lure": 0.70, "bluewater": 0.82, "all_round": 0.68}[player.archetype]
    target_weight = representative_target_weight(cfg, spot_id, mode, bait_or_lure, hook, target_q)
    power = max(0.3, math.sqrt(target_weight) * (1.0 if mode == "sea" else 0.82))
    need = ((0.6 + target_weight) ** 0.74) * power * 1.4 + 0.08
    prefer_finesse = player.archetype == "float_finesse" and mode in ("tai", "fly")
    candidate_ids = sorted(player.owned_lines, key=lambda lid: cfg.lines[lid]["breakKg"])
    if prefer_finesse:
        for lid in candidate_ids:
            if cfg.lines[lid]["breakKg"] >= need * 1.05:
                return lid
    for lid in candidate_ids:
        if cfg.lines[lid]["breakKg"] >= need * (1.25 if mode != "sea" else 1.15):
            return lid
    return candidate_ids[-1]


def choose_rod(cfg, player, spot_id, mode, line_id, bait_or_lure):
    avail = available_rod_ids(cfg, mode, player.owned_rods)
    if not avail:
        return cfg.rod_powers[mode][0]["id"]
    hook = hook_for_spot(cfg, mode, spot_id)
    target_q = 0.58 if player.archetype == "float_finesse" else 0.74 if player.archetype == "bluewater" else 0.68
    weight = representative_target_weight(cfg, spot_id, mode, bait_or_lure, hook, target_q)
    want = rod_for_species_weight(cfg, mode, weight, prefer_light=player.archetype == "float_finesse" and mode in ("tai", "fly"))
    return min(avail, key=lambda rid: abs(rod_power_rel(cfg, mode, rid) - rod_power_rel(cfg, mode, want)))


def lure_reel_kind(player, cfg, spot_id, lure_id):
    if spot_id in ("stream", "ditch"):
        return "spin"
    lure_g = cfg.lures.get(lure_id, {}).get("g", 7)
    if player.archetype in ("predator_lure", "bluewater") and lure_g >= 9:
        return "bait"
    return "spin"


def spot_open(cfg, player, spot_id):
    spot = cfg.spots[spot_id]
    lock = spot.get("lock")
    if not lock:
        return True
    if lock["type"] == "pass":
        return player.pass_token
    if lock["type"] == "rank":
        return player.rank >= lock["rank"] or player.open_spots.get(spot_id)
    if lock["type"] == "buy":
        return player.open_spots.get(spot_id, False)
    return True


def bite_rate(cfg, player, spot_id, mode, line_id, hook):
    spot = cfg.spots[spot_id]
    line = cfg.lines[line_id]
    lo, hi = spot["quality"]
    spot_flow = 0.70 + (lo + hi) / 240.0
    skill_bite = 0.92 + player.skill * 0.16
    return MODE_BASE_BITE[mode] * line["stealth"] * rig_fit(cfg, spot_id, mode, line_id, hook) * TOD_MUL.get(spot["time"], 1.0) * spot_flow * skill_bite


def take_bite(cfg, rng, player, spot_id, mode, bait_or_lure, hook):
    spot = cfg.spots[spot_id]
    if rng.random() < spot["junk"]:
        return {"kind": "junk", "q": 0, "weightKg": round((0.1 + rng.random() * 0.5) * 100) / 100.0, "rarity": 0}
    pool = species_weights_for_option(cfg, spot_id, mode, bait_or_lure, hook)
    if not pool:
        return {"kind": "junk", "q": 0, "weightKg": 0.2, "rarity": 0}
    sid = weighted_pick(rng, pool)
    spec = cfg.species[sid]
    q = roll_quality(spot, rng)
    fish = fish_at_quality(spec, q, rng)
    if fish["weightKg"] < hook["min"]:
        lmin = (hook["min"] * 1000 / spec["a"]) ** (1 / spec["b"])
        fish = make_fish_len(spec, min(spec["len"][1], lmin * (1 + rng.random() * 0.25)))
    return fish


def rod_overload(cfg, mode, rod_id, tension, close, dt, state):
    steep = clamp(close, 0.0, 1.0)
    limit = rod_rating_kg(cfg, mode, rod_id) * (1.8 - 0.65 * steep)
    over = tension / max(0.1, limit)
    state["rodT"] = state.get("rodT", 0.0) + dt
    if state["rodT"] < 0.5:
        state["rodStress"] = 0.0
        return False
    if over > 1:
        state["rodStress"] = state.get("rodStress", 0.0) + dt * (over - 1) * 3
    else:
        state["rodStress"] = max(0.0, state.get("rodStress", 0.0) - dt)
    return state["rodStress"] > 1 or over > 2.2


def simulate_fight(cfg, rng, player, fish, mode, rod_id, line_id, hook, reel_kind):
    line_kg = cfg.lines[line_id]["breakKg"]
    rod_rel = rod_power_rel(cfg, mode, rod_id)
    weight = fish["weightKg"]
    power = fish["power"]
    peak = ((0.6 + weight) ** 0.74) * power * 1.4 + 0.08
    hook_take = hook_fit(hook, weight)
    hookset_q = clamp(0.58 + player.skill * 0.22 + (0.06 if player.archetype in ("predator_lure", "bluewater") and mode in ("lure", "sea") else 0.0), 0.35, 0.98)
    hookset_tier = "solid" if hookset_q >= 0.90 else "shallow" if hookset_q <= 0.58 else "standard"
    hook_hold_guard = 1.35 if hookset_tier == "solid" else 0.78 if hookset_tier == "shallow" else 1.0
    slack_guard = 1.22 if hookset_tier == "solid" else 0.90 if hookset_tier == "shallow" else 1.0
    if rng.random() > hook_take["take"] * clamp(0.92 + player.skill * 0.12, 0.85, 1.05):
        return {"result": "miss", "time_s": 2.0}

    reel_power = {"spin": 1.0, "bait": 1.08, "conv": 1.16, "fly": 0.96, "inline": 0.92}.get(reel_kind, 1.0)
    drag_share = 0.40 if mode == "sea" else 0.45 if mode != "tai" else None
    drag_kg = None if mode == "tai" else line_kg * drag_share * reel_power
    max_dist = 10.0 if mode == "ice" else 65.0 if mode == "sea" else 44.0 if mode in ("lure", "fly") else 10.0
    land_dist = 3.0 if mode == "sea" else 2.2
    hold_dist = 8.0 if mode == "ice" else None

    tension = 0.2
    stamina = 1.0
    dist = 6.0
    lateral = 0.0
    heading = rng.uniform(-1.3, 1.3)
    behaviour = "run"
    btime = 1.2
    jump_t = -1.0
    jump_count = 0
    shake_hz = 5.8
    shake_t = 0.0
    over_t = 0.0
    slack = 0.0
    hook_stress = 0.0
    lip_tear = 0.0
    close = 0.0
    pump_phase = 0.0
    state = {}
    t = 0.0
    outcome = None

    while t < 900.0:
        dt = 0.15
        t += dt
        btime -= dt
        if btime <= 0:
            tired = stamina < 0.3
            r = rng.random()
            wants_jump = fish["jump"] and not tired and jump_count < 3 and (r < fish["jump"] * 0.35 or (behaviour == "rise" and r < 0.75))
            if wants_jump and mode != "ice":
                behaviour = "jump"
                btime = 1.1
                jump_t = 0.0
                jump_count += 1
            elif not tired and weight >= 1.1 and r > 0.85:
                behaviour = "headshake"
                btime = rng.uniform(0.85, 1.4)
                shake_hz = rng.uniform(5.0, 6.8)
                shake_t = 0.0
            elif r < (0.15 if tired else 0.45 + fish["run"] * 0.2):
                behaviour = "run"
                btime = rng.uniform(0.8, 2.2) * (0.6 + fish["run"] * 0.5)
                heading = rng.uniform(-1.3, 1.3)
            elif r < 0.7:
                behaviour = "dig"
                btime = rng.uniform(0.8, 1.6)
            else:
                behaviour = "rest"
                btime = rng.uniform(0.6, 1.6) * (1.6 if tired else 1.0)

        bmul = {"run": 1.0, "dig": 0.8, "rest": 0.28, "jump": 0.55, "rise": 0.7, "headshake": 0.82}.get(behaviour, 0.75)
        pull = peak * (0.05 + 0.95 * (stamina ** 0.8)) * bmul * (0.85 + 0.3 * noise1(t * 1.7))
        away = math.cos(heading)
        speed = {"run": 1.6, "headshake": 0.45, "dig": 0.5, "rise": 0.6, "jump": 0.55, "rest": 0.15}[behaviour]
        speed *= (0.05 + 0.95 * smooth(0.02, 0.4, stamina)) * (0.6 + fish["run"] * 0.6)
        lateral = clamp(lateral + math.sin(heading) * speed * dt * 0.12, -1.2, 1.2)
        if stamina < 0.35:
            lateral *= 1 - dt * 0.6

        if mode == "tai":
            lift = tension / max(0.3, line_kg) < 0.84 or dist > land_dist + 1.0 or stamina < 0.24
            reel = False
            pump_lift = False
            gear = 1.0 + player.skill * 0.10
        else:
            tension_ratio = tension / max(0.3, line_kg)
            if tension_ratio > 0.88:
                reel = False
                pump_lift = False
            else:
                pump_phase = (pump_phase + dt) % 1.85
                pump_lift = pump_phase < 1.05
                reel = not pump_lift
                if tension_ratio > 0.80 and reel:
                    reel = False
            lift = False
            gear = reel_power * (0.95 + player.skill * 0.18)

        if mode == "tai":
            effort = 1.0 if lift else 0.2
            target = pull * clamp(0.35 + 0.65 * away, 0.15, 1.0) * (0.8 + (0.12 * gear if lift else 0.0)) + (0.12 + peak * 0.1) * gear if lift else pull * 0.34 + 0.02
            if dist > max_dist:
                target += (dist - max_dist) * (0.6 + pull * 1.1)
        else:
            if pump_lift:
                effort = 0.86
            elif reel:
                effort = 0.55 + 0.38 * gear
            else:
                effort = 0.30
            target = pull * clamp(0.35 + 0.65 * away, 0.15, 1.0) * (0.55 + effort * 0.65) + effort * 0.25

        if behaviour == "headshake":
            shake_t += dt
            shake_pulse = max(0.0, math.sin(shake_t * math.pi * 2 * shake_hz)) ** 1.6
            target += peak * (0.15 + 0.30 * shake_pulse) * clamp(0.35 + stamina, 0.35, 1.0)
        if behaviour == "jump" and jump_t >= 0:
            jump_t += dt
            if reel or lift or pump_lift:
                target += peak * 0.9

        rod_mul = 0.82 + 0.18 * min(1.6, rod_rel)
        base_pull_t = target * rod_mul
        tension = damp(tension, base_pull_t, (5 if mode == "tai" else 7) * (0.75 + 0.25 * min(1.6, rod_rel)), dt)

        tension_frac = tension / max(0.3, line_kg)
        if hookset_tier == "shallow":
            red_frac = clamp((tension_frac - 0.80) / 0.20, 0, 1.35)
            hard_pull = (lift if mode == "tai" else reel or pump_lift) and tension_frac > 0.80
            tear_gain = 0.04 + red_frac * 0.15 if hard_pull else 0.01
            tear_loss = 0.05 if tension_frac < 0.72 and not hard_pull else 0.015
            lip_tear = clamp(lip_tear + dt * tear_gain - dt * tear_loss, 0, 1.12)

        if drag_kg is not None:
            if tension > drag_kg:
                over = clamp((tension - drag_kg) / max(0.3, drag_kg), 0, 1.5)
                out = over * 2.6 * dt + speed * 0.6 * dt
                dist += out
                drag_cap = drag_kg * 1.02 + (tension - drag_kg) * 0.15
                tension = min(tension, drag_cap)
            elif reel:
                eff = max(1 - tension / (drag_kg * 1.05), 0.14 if stamina >= 0.25 else 0.45)
                gain_mul = 2.0 if not pump_lift else 1.0
                gain = (1.7 if mode == "sea" else 0.9) * gear * eff * dt * gain_mul * (0.8 + 0.2 * min(1.6, rod_rel))
                dist = max(0.6, dist - gain)
            elif not pump_lift:
                dist += speed * 0.35 * dt * (1.0 if behaviour == "run" else 0.2)
            if hold_dist is not None and dist > hold_dist:
                dist = hold_dist
                if behaviour == "run":
                    heading = -heading
        else:
            steer = 1 - 0.45 * (1.0 if lateral != 0 else 0.0)
            dist += (speed * steer * (0.55 if behaviour == "run" else 0.08) - ((0.3 + (1 - stamina) * 0.9) * gear if lift else 0.04)) * dt
            dist = clamp(dist, 1.0, max_dist + 1.2)

        pressure = clamp(tension / (peak + 0.05), 0, 1.4)
        beat = (0.028 * clamp((land_dist * 2.5 - dist) / (land_dist * 2), 0, 1)) if (reel or lift or pump_lift) else 0.0
        effort_k = 0.03 * (pull / (peak + 0.05)) * (1.4 if behaviour == "run" else 0.3 if behaviour == "rest" else 1.0)
        drain = 0.012 + pressure * 0.05 + beat + effort_k + (0.05 if (drag_kg is not None and tension > drag_kg) else 0.0) + (0.014 if pump_lift else 0.0)
        toughness = min(5.5, 0.4 + math.sqrt(weight) * power)
        stamina = clamp(stamina - drain * dt / toughness, 0.0, 1.0)

        if tension > line_kg:
            over_t += dt
        else:
            over_t = max(0.0, over_t - dt * 2)
        if over_t > 0.12 / max(0.7, rod_rel) or tension > line_kg * 1.22:
            outcome = "snap"
            break
        if mode != "sea" and rod_overload(cfg, mode, rod_id, tension, close, dt, state):
            outcome = "rodbreak"
            break
        if drag_kg is not None and dist > max_dist:
            outcome = "spooled"
            break

        if tension < max(0.04, peak * 0.05) and stamina > 0.25:
            slack += dt
        else:
            slack = max(0.0, slack - dt * 2)
        if slack > 2.6 * slack_guard:
            outcome = "unhook"
            break

        if hook and weight > hook["max"] * 1.25 and tension > peak * 0.8 and stamina > 0.3:
            hold = hook_fit(hook, weight)["hold"]
            hook_stress += dt * (1 - hold) / hook_hold_guard
            if hook_stress > 2.5 * (1.22 if hookset_tier == "solid" else 1.0) and rng.random() < dt * (1 - hold) * 0.35 / hook_hold_guard:
                outcome = "straighten"
                break

        if hookset_tier == "shallow" and lip_tear >= 1.0:
            outcome = "lipsplit"
            break
        if behaviour == "jump" and 0.2 < jump_t < 0.5 and tension > peak * (1.48 if hookset_tier == "solid" else 1.0 if hookset_tier == "shallow" else 1.1):
            if rng.random() < dt * 1.4 / hook_hold_guard:
                outcome = "unhook"
                break

        can_land = stamina < 0.28 and dist < land_dist + (1.2 if mode == "sea" else 0.0)
        near = clamp((7.5 - dist) / 5.5, 0, 1)
        spent = clamp((0.55 - stamina) / 0.45, 0, 1)
        close = damp(close, near * (0.45 + 0.55 * spent), 2.5, dt)
        if can_land and t > 3.0:
            outcome = "landed"
            break

    if outcome is None:
        outcome = "timeout"
    return {"result": outcome, "time_s": t}


@dataclass
class Player:
    archetype: str
    skill: float
    rng_seed: int
    coins: float = 0.0
    xp: float = 0.0
    rank: int = 0
    pass_token: bool = False
    open_spots: dict = field(default_factory=dict)
    owned_lines: set = field(default_factory=set)
    owned_rods: set = field(default_factory=set)
    owned_baits: set = field(default_factory=lambda: {"dough", "worm"})
    owned_lures: set = field(default_factory=lambda: {"minnow", "softbait", "jig"})
    owned_flies: set = field(default_factory=lambda: {"dry"})
    purchases: list = field(default_factory=list)
    first_purchase_min: float | None = None
    first_major_purchase_min: float | None = None
    milestone_times: dict = field(default_factory=dict)


def make_player(cfg, rng, idx):
    archetype = weighted_pick(rng, [("float_finesse", 0.35), ("predator_lure", 0.30), ("bluewater", 0.20), ("all_round", 0.15)])
    player = Player(archetype=archetype, skill=rng.uniform(0.8, 1.2), rng_seed=idx)
    player.coins = cfg.starter_coins
    player.owned_lines = set(cfg.starter_lines)
    player.owned_rods = set(cfg.starter_rods)
    player.rank = 0
    player.open_spots = {"ditch": True, "reservoir": True}
    return player


PURCHASE_ORDERS = {
    "float_finesse": ["bait:corn", "bait:red", "rod:tai:p37", "line:l20", "fly:nymph", "rod:fly:w8", "line:l40", "rod:tai:p19", "fly:streamer", "line:l80", "spot:surge"],
    "predator_lure": ["lure:popper", "lure:spinner", "rod:lure:ML", "rod:lure:M", "line:l20", "lure:vib", "rod:lure:MH", "line:l40", "rod:lure:H", "line:l80", "spot:surge", "line:l200"],
    "bluewater": ["line:l20", "rod:sea:H", "lure:popper", "line:l40", "lure:vib", "rod:sea:XH", "line:l80", "line:l200", "spot:surge"],
    "all_round": ["bait:corn", "lure:popper", "rod:lure:ML", "line:l20", "fly:nymph", "rod:tai:p37", "lure:spinner", "rod:sea:H", "line:l40", "lure:vib", "rod:lure:MH", "rod:fly:w8", "line:l80", "spot:surge"],
}


def apply_rank_unlocks(cfg, player):
    if player.rank >= 1:
        player.open_spots["harbor"] = True
        player.owned_lines.add("l20")
    if player.rank >= 5:
        player.pass_token = True
        player.open_spots["villa"] = True


def grant_catch(cfg, player, fish):
    if fish["kind"] == "junk":
        player.xp += 2
        return 0
    player.xp += catch_xp(fish)
    value = sell_value(cfg, fish)
    player.coins += value
    return value


def player_rank_up(cfg, player, cur_min):
    new_rank = rank_of(cfg, player.xp)
    if new_rank > player.rank:
        player.rank = new_rank
        apply_rank_unlocks(cfg, player)
        player.milestone_times.setdefault(f"rank_{new_rank}", cur_min)


def token_price(cfg, token):
    kind, ref = token.split(":", 1)
    if kind == "line":
        return cfg.lines[ref]["price"]
    if kind == "rod":
        mode, rod_id = ref.split(":")
        return next(x["price"] for x in cfg.rod_powers[mode] if x["id"] == rod_id)
    if kind == "bait":
        return cfg.baits[ref]["price"]
    if kind == "lure":
        return cfg.lures[ref]["price"]
    if kind == "fly":
        return cfg.flies[ref]["price"]
    if kind == "spot":
        return cfg.spots[ref]["lock"]["price"]
    return 10**9


def token_owned(player, token):
    kind, ref = token.split(":", 1)
    if kind == "line":
        return ref in player.owned_lines
    if kind == "rod":
        return ref in player.owned_rods
    if kind == "bait":
        return ref in player.owned_baits
    if kind == "lure":
        return ref in player.owned_lures
    if kind == "fly":
        return ref in player.owned_flies
    if kind == "spot":
        return player.open_spots.get(ref, False)
    return False


def token_can_buy(cfg, player, token):
    kind, ref = token.split(":", 1)
    if kind == "rod":
        mode, _ = ref.split(":")
        if mode == "sea" and player.rank < 1:
            return False
        if mode == "fly" and player.rank < 1:
            return False
        if mode == "ice" and player.rank < 2:
            return False
    if kind == "fly" and player.rank < 1:
        return False
    if kind == "spot" and ref == "surge" and player.rank < 4:
        return False
    return player.coins >= token_price(cfg, token)


def buy_token(cfg, player, token, cur_min):
    price = token_price(cfg, token)
    player.coins -= price
    kind, ref = token.split(":", 1)
    if kind == "line":
        player.owned_lines.add(ref)
    elif kind == "rod":
        player.owned_rods.add(ref)
    elif kind == "bait":
        player.owned_baits.add(ref)
    elif kind == "lure":
        player.owned_lures.add(ref)
    elif kind == "fly":
        player.owned_flies.add(ref)
    elif kind == "spot":
        player.open_spots[ref] = True
    player.purchases.append((round(cur_min, 1), token, price))
    if player.first_purchase_min is None:
        player.first_purchase_min = cur_min
    kind, ref = token.split(":", 1)
    major = kind in {"rod", "line", "lure", "fly", "spot"} or (kind == "bait" and price >= 350)
    if major and player.first_major_purchase_min is None:
        player.first_major_purchase_min = cur_min


def maybe_purchase(cfg, player, cur_min):
    for token in PURCHASE_ORDERS[player.archetype]:
        if token_owned(player, token):
            continue
        if token_can_buy(cfg, player, token):
            buy_token(cfg, player, token, cur_min)
            return token
    return None


def choose_activity(cfg, player, cur_min):
    options = []
    if cur_min < 15:
        if player.archetype == "predator_lure":
            options = [("reservoir", "lure", 0.65), ("ditch", "lure", 0.20), ("reservoir", "tai", 0.15)]
        elif player.archetype == "bluewater":
            options = [("reservoir", "lure", 0.45), ("reservoir", "tai", 0.55)]
        elif player.archetype == "all_round":
            options = [("reservoir", "tai", 0.55), ("reservoir", "lure", 0.45)]
        else:
            options = [("reservoir", "tai", 0.80), ("ditch", "tai", 0.20)]
    elif cur_min < 45:
        options = {
            "float_finesse": [("stream", "fly", 0.45), ("reservoir", "tai", 0.35), ("stream", "lure", 0.20)],
            "predator_lure": [("coast", "lure", 0.45), ("stream", "lure", 0.30), ("reservoir", "lure", 0.25)],
            "bluewater": [("harbor", "sea", 0.60), ("coast", "lure", 0.20), ("reservoir", "lure", 0.20)],
            "all_round": [("harbor", "sea", 0.25), ("stream", "fly", 0.25), ("coast", "lure", 0.25), ("reservoir", "tai", 0.25)],
        }[player.archetype]
    elif cur_min < 120:
        options = {
            "float_finesse": [("stream", "fly", 0.35), ("reservoir", "tai", 0.25), ("ice", "ice", 0.20), ("villa", "tai", 0.20)],
            "predator_lure": [("coast", "lure", 0.38), ("harbor", "sea", 0.24), ("stream", "lure", 0.18), ("ice", "ice", 0.20)],
            "bluewater": [("harbor", "sea", 0.68), ("coast", "lure", 0.18), ("ice", "ice", 0.06), ("reservoir", "lure", 0.08)],
            "all_round": [("harbor", "sea", 0.30), ("coast", "lure", 0.25), ("stream", "fly", 0.20), ("ice", "ice", 0.15), ("reservoir", "tai", 0.10)],
        }[player.archetype]
    else:
        options = {
            "float_finesse": [("surge", "tai", 0.40), ("villa", "tai", 0.25), ("stream", "fly", 0.20), ("harbor", "sea", 0.15)],
            "predator_lure": [("surge", "lure", 0.28), ("coast", "lure", 0.32), ("harbor", "sea", 0.28), ("ice", "ice", 0.12)],
            "bluewater": [("harbor", "sea", 0.72), ("surge", "lure", 0.18), ("coast", "lure", 0.10)],
            "all_round": [("harbor", "sea", 0.35), ("surge", "tai", 0.15), ("coast", "lure", 0.20), ("stream", "fly", 0.15), ("ice", "ice", 0.15)],
        }[player.archetype]
    filtered = [(s, m, w) for s, m, w in options if spot_open(cfg, player, s)]
    if not filtered:
        filtered = [("reservoir", "tai", 1.0)]
    return weighted_pick(random.Random(player.rng_seed + int(cur_min * 17)), [((s, m), w) for s, m, w in filtered])


def stage_index(minute):
    for i, (a, b) in enumerate(STAGE_WINDOWS):
        if a <= minute < b:
            return i
    return len(STAGE_WINDOWS) - 1


def simulate_block(cfg, player, cur_min, rng, stage_stats):
    spot_id, mode = choose_activity(cfg, player, cur_min)
    bait_or_lure = choose_lure_or_bait(cfg, player, spot_id, mode)
    hook = hook_for_spot(cfg, mode, spot_id)
    line_id = choose_line(cfg, player, spot_id, mode, hook, bait_or_lure)
    rod_id = choose_rod(cfg, player, spot_id, mode, line_id, bait_or_lure)
    reel_kind = lure_reel_kind(player, cfg, spot_id, bait_or_lure) if mode == "lure" else ("conv" if mode == "sea" else "fly" if mode == "fly" else "inline" if mode == "ice" else "pole")
    rate = bite_rate(cfg, player, spot_id, mode, line_id, hook)

    minute = cur_min
    end_min = min(CAREER_MINUTES, cur_min + BLOCK_MINUTES)
    while minute < end_min:
        wait_min = rng.expovariate(max(0.1, rate))
        if minute + wait_min >= end_min:
            stage_stats[stage_index(minute)]["minutes"] += end_min - minute
            minute = end_min
            break
        stage_stats[stage_index(minute)]["minutes"] += wait_min
        minute += wait_min
        catch_obj = take_bite(cfg, rng, player, spot_id, mode, bait_or_lure, hook)
        stage = stage_stats[stage_index(minute)]
        stage["bites"] += 1
        if catch_obj["kind"] == "junk":
            stage["junk"] += 1
            player.xp += 2
            player_rank_up(cfg, player, minute)
            minute += 0.12
            continue
        fight = simulate_fight(cfg, rng, player, catch_obj, mode, rod_id, line_id, hook, reel_kind)
        stage["fight_s"] += fight["time_s"]
        stage["results"][fight["result"]] += 1
        minute += fight["time_s"] / 60.0 + 0.08
        if fight["result"] == "landed":
            stage["landed"] += 1
            stage["coins"] += grant_catch(cfg, player, catch_obj)
            stage["xp"] += catch_xp(catch_obj)
        player_rank_up(cfg, player, minute)
    return minute


def mean_time(values):
    vals = [v for v in values if v is not None]
    return None if not vals else sum(vals) / len(vals)


def build_rounds():
    live = load_live_config()
    baseline = make_baseline_from_live(live)
    round1 = copy.deepcopy(baseline)
    round1.starter_coins = live.starter_coins
    round1.starter_lines = set(live.starter_lines)
    round1.starter_line_by_mode = dict(live.starter_line_by_mode)
    round1.starter_rods = set(live.starter_rods)
    round1.economy_mode = live.economy_mode
    round1.economy = dict(live.economy)

    round2 = copy.deepcopy(round1)
    round2.lines = copy.deepcopy(live.lines)
    round2.rod_powers = copy.deepcopy(live.rod_powers)
    round2.baits = copy.deepcopy(live.baits)
    round2.lures = copy.deepcopy(live.lures)
    round2.flies = copy.deepcopy(live.flies)
    round2.spots["surge"]["lock"]["price"] = live.spots["surge"]["lock"]["price"]

    round3 = copy.deepcopy(round2)
    round3.hooks = copy.deepcopy(live.hooks)
    round3.lift_base = dict(live.lift_base)
    round3.rod_kgf = dict(live.rod_kgf)
    round3.swim_ref = copy.deepcopy(live.swim_ref)
    round3.auto_hook_target = live.auto_hook_target
    round3.auto_hook_floor = live.auto_hook_floor
    round3.rig_light_bonus = live.rig_light_bonus
    round3.rig_heavy_penalty = live.rig_heavy_penalty
    round3.rig_hook_over = live.rig_hook_over
    round3.rig_min = live.rig_min
    round3.rig_max = live.rig_max
    return {"baseline": baseline, "round1": round1, "round2": round2, "round3": round3}, live


def run_cohort(cfg, seed):
    rng = random.Random(seed)
    players = [make_player(cfg, rng, i) for i in range(PLAYERS)]
    stage_agg = [
        {"minutes": 0.0, "bites": 0, "junk": 0, "landed": 0, "coins": 0.0, "xp": 0.0, "fight_s": 0.0, "results": defaultdict(int)}
        for _ in STAGE_WINDOWS
    ]
    master_times = []
    gold_times = []
    diamond_times = []
    first_purchase = []
    first_major_purchase = []
    surge_buy = []

    for idx, player in enumerate(players):
        prng = random.Random(seed * 1009 + idx * 17)
        minute = 0.0
        while minute < CAREER_MINUTES:
            maybe_purchase(cfg, player, minute)
            minute = simulate_block(cfg, player, minute, prng, stage_agg)
        first_purchase.append(player.first_purchase_min)
        first_major_purchase.append(player.first_major_purchase_min)
        gold_times.append(player.milestone_times.get("rank_2"))
        diamond_times.append(player.milestone_times.get("rank_4"))
        master_times.append(player.milestone_times.get("rank_5"))
        surge_buy.append(next((t for t, token, _ in player.purchases if token == "spot:surge"), None))

    return {
        "stage": stage_agg,
        "first_purchase": mean_time(first_purchase),
        "first_major_purchase": mean_time(first_major_purchase),
        "gold_time": mean_time(gold_times),
        "diamond_time": mean_time(diamond_times),
        "master_time": mean_time(master_times),
        "surge_time": mean_time(surge_buy),
    }

def benchmark_upgrade(cfg, seed, mode, species_id, spot_id, before, after, line_id=None, hook_id=None, rod_id=None, quality=None):
    rng = random.Random(seed)
    spec = cfg.species[species_id]
    hook = next(h for h in cfg.hooks[mode] if h["id"] == hook_id) if hook_id else hook_for_spot(cfg, mode, spot_id)
    line = line_id or "l20"
    qv = quality if quality is not None else (68 if spec["rarity"] < 3 else 74)

    def run_setup(rod_or_line_or_hook):
        landed = 0
        fights = []
        coins = []
        for _ in range(220):
            fish = fish_at_quality(spec, qv, rng)
            local_rod = rod_id or (before if before in [x["id"] for x in cfg.rod_powers.get(mode, [])] else choose_rod(cfg, make_player(cfg, rng, 0), spot_id, mode, line, "minnow"))
            local_line = line
            local_hook = hook
            if any(rod_or_line_or_hook == x["id"] for x in cfg.rod_powers.get(mode, [])):
                local_rod = rod_or_line_or_hook
            elif rod_or_line_or_hook in cfg.lines:
                local_line = rod_or_line_or_hook
            else:
                local_hook = next(h for h in cfg.hooks[mode] if h["id"] == rod_or_line_or_hook)
            result = simulate_fight(cfg, rng, make_player(cfg, rng, 0), fish, mode, local_rod, local_line, local_hook, "conv" if mode == "sea" else "spin")
            if result["result"] == "landed":
                landed += 1
                fights.append(result["time_s"])
                coins.append(sell_value(cfg, fish))
        return {
            "land_rate": landed / 220.0,
            "fight_s": statistics.mean(fights) if fights else 0.0,
            "coins": statistics.mean(coins) if coins else 0.0,
        }

    b = run_setup(before)
    a = run_setup(after)
    return {
        "before": b,
        "after": a,
        "delta_land_pp": (a["land_rate"] - b["land_rate"]) * 100,
        "delta_fight_pct": ((b["fight_s"] - a["fight_s"]) / b["fight_s"] * 100) if b["fight_s"] else 0.0,
    }


def benchmark_package(cfg, seed, mode, species_id, spot_id, before_setup, after_setup, quality=None):
    rng = random.Random(seed)
    spec = cfg.species[species_id]
    qv = quality if quality is not None else (68 if spec["rarity"] < 3 else 74)

    def run_setup(setup):
        rod = setup["rod"]
        line = setup["line"]
        hook = next(h for h in cfg.hooks[mode] if h["id"] == setup.get("hook", hook_for_spot(cfg, mode, spot_id)["id"]))
        reel_kind = setup.get("reel", "conv" if mode == "sea" else "spin")
        landed = 0
        fights = []
        coins = []
        for _ in range(220):
            fish = fish_at_quality(spec, qv, rng)
            result = simulate_fight(cfg, rng, make_player(cfg, rng, 0), fish, mode, rod, line, hook, reel_kind)
            if result["result"] == "landed":
                landed += 1
                fights.append(result["time_s"])
                coins.append(sell_value(cfg, fish))
        return {
            "land_rate": landed / 220.0,
            "fight_s": statistics.mean(fights) if fights else 0.0,
            "coins": statistics.mean(coins) if coins else 0.0,
        }

    b = run_setup(before_setup)
    a = run_setup(after_setup)
    return {
        "before": b,
        "after": a,
        "delta_land_pp": (a["land_rate"] - b["land_rate"]) * 100,
        "delta_fight_pct": ((b["fight_s"] - a["fight_s"]) / b["fight_s"] * 100) if b["fight_s"] else 0.0,
    }


def dead_slot_count(cfg):
    rows = []
    rows.append(benchmark_package(cfg, 101, "tai", "carp", "reservoir", {"rod": "p28", "line": "l10", "hook": "h3"}, {"rod": "p37", "line": "l20", "hook": "h5"}, quality=64))
    rows.append(benchmark_package(cfg, 102, "lure", "snakehead", "reservoir", {"rod": "L", "line": "l10", "hook": "h4"}, {"rod": "M", "line": "l20", "hook": "h1"}, quality=68))
    rows.append(benchmark_package(cfg, 103, "lure", "seabass", "coast", {"rod": "M", "line": "l20", "hook": "h1"}, {"rod": "MH", "line": "l40", "hook": "h1"}, quality=70))
    rows.append(benchmark_package(cfg, 104, "sea", "grouper", "harbor", {"rod": "M", "line": "l40", "hook": "h50", "reel": "conv"}, {"rod": "H", "line": "l80", "hook": "h80", "reel": "conv"}, quality=70))
    rows.append(benchmark_package(cfg, 105, "sea", "bluefin", "harbor", {"rod": "H", "line": "l80", "hook": "h50", "reel": "conv"}, {"rod": "XH", "line": "l200", "hook": "h80", "reel": "conv"}, quality=66))
    rows.append(benchmark_package(cfg, 106, "fly", "browntrout", "stream", {"rod": "w5", "line": "l10", "hook": "h14", "reel": "fly"}, {"rod": "w8", "line": "l20", "hook": "h10", "reel": "fly"}, quality=68))
    return sum(1 for row in rows if row["delta_land_pp"] < 5.0 and row["delta_fight_pct"] < 4.0)


def fmt_time(v):
    return "--" if v is None else f"{v:5.1f}m"


def fmt_pct(v):
    return f"{v * 100:5.1f}%"


def print_round_summary(name, result, cfg):
    print(f"\n[{name}]")
    print(f" first purchase {fmt_time(result['first_purchase'])} | first power spike {fmt_time(result['first_major_purchase'])} | gold {fmt_time(result['gold_time'])} | diamond {fmt_time(result['diamond_time'])} | master {fmt_time(result['master_time'])} | surge {fmt_time(result['surge_time'])}")
    for idx, (start, end) in enumerate(STAGE_WINDOWS):
        stage = result["stage"][idx]
        landed = stage["landed"]
        bites = stage["bites"] or 1
        cpm = stage["coins"] / max(1.0, stage["minutes"])
        xpm = stage["xp"] / max(1.0, stage["minutes"])
        fight = stage["fight_s"] / max(1, landed)
        print(
            f" {start:>3}-{end:<3}m | land {landed:4d}/{bites:4d} ({landed / bites:5.1%}) | {cpm:7.1f} coin/min | {xpm:6.1f} xp/min | avg fight {fight:5.1f}s"
        )
    print(f" dead-slot warnings: {dead_slot_count(cfg)}")


def print_upgrade_table(cfg):
    print("\n[core upgrade deltas]")
    rows = [
        ("tai starter->carp", benchmark_package(cfg, 201, "tai", "carp", "reservoir", {"rod": "p28", "line": "l10", "hook": "h3"}, {"rod": "p37", "line": "l20", "hook": "h5"}, quality=64)),
        ("lure starter->mid", benchmark_package(cfg, 202, "lure", "snakehead", "reservoir", {"rod": "L", "line": "l10", "hook": "h4"}, {"rod": "M", "line": "l20", "hook": "h1"}, quality=68)),
        ("coast M->MH/l40", benchmark_package(cfg, 203, "lure", "seabass", "coast", {"rod": "M", "line": "l20", "hook": "h1"}, {"rod": "MH", "line": "l40", "hook": "h1"}, quality=70)),
        ("sea M/l40->H/l80", benchmark_package(cfg, 204, "sea", "grouper", "harbor", {"rod": "M", "line": "l40", "hook": "h50", "reel": "conv"}, {"rod": "H", "line": "l80", "hook": "h80", "reel": "conv"}, quality=70)),
        ("sea H/l80->XH/200", benchmark_package(cfg, 205, "sea", "bluefin", "harbor", {"rod": "H", "line": "l80", "hook": "h50", "reel": "conv"}, {"rod": "XH", "line": "l200", "hook": "h80", "reel": "conv"}, quality=66)),
        ("line l10->l20", benchmark_upgrade(cfg, 206, "tai", "carp", "reservoir", "l10", "l20", line_id="l10", rod_id="p37", quality=64)),
        ("line l40->l80", benchmark_upgrade(cfg, 207, "sea", "yellowtail", "harbor", "l40", "l80", line_id="l40", rod_id="H", quality=70)),
        ("hook h3->h5", benchmark_upgrade(cfg, 208, "tai", "carp", "reservoir", "h3", "h5", line_id="l20", hook_id="h3", rod_id="p37", quality=64)),
    ]
    for name, row in rows:
        print(
            f" {name:<14} land {row['before']['land_rate'] * 100:5.1f}% -> {row['after']['land_rate'] * 100:5.1f}%"
            f" | fight {row['before']['fight_s']:5.1f}s -> {row['after']['fight_s']:5.1f}s"
            f" | dLand {row['delta_land_pp']:>+5.1f}pp | dFight {row['delta_fight_pct']:>+5.1f}%"
        )


def live_matches_round3(live, round3):
    checks = [
        abs(live.lines["l20"]["price"] - round3.lines["l20"]["price"]) < 1e-9,
        abs(live.lines["l80"]["stealth"] - round3.lines["l80"]["stealth"]) < 1e-9,
        live.starter_coins == round3.starter_coins,
        abs(live.auto_hook_target - round3.auto_hook_target) < 1e-9,
        abs(live.rod_kgf["lure"] - round3.rod_kgf["lure"]) < 1e-9,
    ]
    return all(checks)


def main():
    rounds, live = build_rounds()
    print("balance-sim: 300 players, 180-minute career, 3-minute decisions")
    print(f"live-round3 parity: {'ok' if live_matches_round3(live, rounds['round3']) else 'drift'}")

    results = {}
    for i, (name, cfg) in enumerate(rounds.items()):
        results[name] = run_cohort(cfg, 8800 + i * 137)
        print_round_summary(name, results[name], cfg)

    print_upgrade_table(rounds["round3"])

    print("\n[diagnosis]")
    b = results["baseline"]
    f = results["round3"]
    print(
        f" power-spike timing {fmt_time(b['first_major_purchase'])} -> {fmt_time(f['first_major_purchase'])};"
        f" master pacing {fmt_time(b['master_time'])} -> {fmt_time(f['master_time'])};"
        f" surge affordability {fmt_time(b['surge_time'])} -> {fmt_time(f['surge_time'])}"
    )
    print(
        f" dead slots {dead_slot_count(rounds['baseline'])} -> {dead_slot_count(rounds['round3'])};"
        f" line sink now tops at {rounds['round3'].lines['l200']['price']:.0f} and surge buy-in at {rounds['round3'].spots['surge']['lock']['price']:.0f}"
    )


if __name__ == "__main__":
    main()
