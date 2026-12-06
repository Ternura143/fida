"""The referee's copy of the game's own numbers.

The client rolls every catch, so the server has to know what a catch of each species
may look like. Rather than keeping a second copy of the species table that would drift
the moment content_slimshi.js changes, the table is read out of that file at startup
(and again whenever it changes on disk). Nothing here runs game code.

All times are epoch seconds. Times of day that a player can see ("today", "this week")
are cut in Asia/Shanghai, where the team plays.
"""
import json
import os
import re
import time
import unicodedata
from pathlib import Path

GAME = Path(__file__).resolve().parent.parent
CST = 8 * 3600                       # UTC+8, no daylight saving
DAY = 86400


def now():
    return time.time()


def day_start(t=None):
    t = now() if t is None else t
    return (int(t + CST) // DAY) * DAY - CST


def week_start(t=None):
    t = now() if t is None else t
    d = day_start(t)
    # Monday 00:00 CST
    wd = (int((d + CST) // DAY) + 3) % 7      # 1970-01-01 was a Thursday
    return d - wd * DAY


# ---------------------------------------------------------------- content parsing

def _read(name):
    try:
        return (GAME / 'js_slimshi' / name).read_text(encoding='utf-8')
    except OSError:
        return ''


def _block(src, start, end):
    i = src.find(start)
    if i < 0:
        return ''
    j = src.find(end, i)
    return src[i:j if j > 0 else len(src)]


def _num(d, k, dflt=0.0):
    try:
        return float(d.get(k, dflt))
    except (TypeError, ValueError):
        return dflt


def _parse_species(src):
    """Every `id: { look: '...', len: [lo, hi], a: .., b: .., rarity: n, where: {...} }`
    in the SPECIES literal, plus any `SPECIES.id = {...}` a later module assigns."""
    out = {}
    whole = src
    pattern = re.compile(
        r"(?:^|\n)\s*(\w+)\s*:\s*\{\s*look:\s*'(\w+)'.*?"
        r"len:\s*\[\s*([\d.]+)\s*,\s*([\d.]+)\s*\]\s*,\s*a:\s*([\d.]+)\s*,\s*b:\s*([\d.]+)\s*,"
        r"\s*rarity:\s*(\d+)", re.S)
    for m in pattern.finditer(whole):
        sid, look, lo, hi, a, b, rar = m.groups()
        tail = whole[m.end():m.end() + 600]
        where = {}
        wm = re.search(r'where:\s*\{([^}]*)\}', tail)
        if wm:
            for k, v in re.findall(r"(\w+)\s*:\s*([\d.]+)", wm.group(1)):
                where[k] = float(v)
        out[sid] = {
            'id': sid, 'look': look, 'len': [float(lo), float(hi)], 'a': float(a), 'b': float(b),
            'rarity': int(rar), 'where': where,
            'boss': bool(re.search(r'boss:\s*true', tail)),
        }
    return out


def _parse_spots(src):
    out = {}
    blk = _block(src, 'export const SPOTS', 'export const OWNERS')
    for m in re.finditer(r"\{\s*id:\s*'(\w+)',.*?modes:\s*\[([^\]]*)\].*?quality:\s*\[\s*(\d+)\s*,\s*(\d+)\s*\]", blk, re.S):
        sid, modes, qlo, qhi = m.groups()
        out[sid] = {'id': sid, 'modes': re.findall(r"'(\w+)'", modes), 'quality': [int(qlo), int(qhi)]}
    return out


def _parse_cooks(src):
    out = {}
    for k, st in re.findall(r"key:\s*'(\w+)'[^}]*?stars:\s*(\d)", _block(src, 'export const COOKS', '\n];')):
        out[k] = int(st)
    return out


class Content:
    """The game's tables as the referee sees them, reloaded when the files change."""

    def __init__(self):
        self.stamp = None
        self.species = {}
        self.spots = {}
        self.cooks = {}
        self.reload(force=True)

    def reload(self, force=False):
        files = ['content_slimshi.js', 'cook_slimshi.js']
        stamp = tuple((GAME / 'js_slimshi' / f).stat().st_mtime if (GAME / 'js_slimshi' / f).exists() else 0 for f in files)
        if not force and stamp == self.stamp:
            return self
        src = _read('content_slimshi.js')
        species = _parse_species(src)
        spots = _parse_spots(src)
        cooks = _parse_cooks(_read('cook_slimshi.js'))
        if species and spots:                 # never replace a good table with a broken read
            self.species, self.spots, self.cooks = species, spots, cooks or ['siji']
            self.stamp = stamp
        return self


CONTENT = Content()


# ---------------------------------------------------------------- the numbers

BALANCE = {
    # catches
    'hook_min_s': 2.0,            # a fish takes at least 2 s + 0.12 s per kg to land after the hook
    'ticket_ttl_s': 300,          # a hook ticket dies after five minutes
    'land_rate_min': 30,          # per minute ...
    'land_rate_hour': 400,        # ... and per hour, over every species
    'rare_rate_hour': 12,         # rarity >= 3 species, per hour
    'lost_rate_min': 40,          # lost-fish reports a minute
    'tickets_open': 6,            # untaken hook tickets at once
    'hook_rate_min': 12,          # hooks a minute (a burst of 12, then one every 5 s)
    # ponds
    'pond_max_alive': 40,         # fish one pond holds
    'protect_base': 2,            # protection slots any owner starts with
    'protect_per_species': 6,     # one more slot per this many species in the fish log
    'protect_max': 6,
    'protect_cooldown_s': 600,    # protection taken off a fish cannot go back on for ten minutes
    'blast_max_fish': 3,          # fish killed by one charge
    'blast_owner_cooldown_s': 8 * 3600,     # one charge every 8 h per raider
    'blast_victim_cooldown_s': 24 * 3600,   # one charge a day per pond, from anyone
    'owner_losses_day': 5,        # fish one owner can lose to raids in a day (stolen + blasted)
    'steal_pair_gap_s': 6 * 3600, # between two steals from the same pond
    'steal_pair_day': 2,          # steals from one pond a day
    'steal_raid_day': 6,          # steals a day over every pond
    'raider_min_catches': 3,      # fish an account must land before it may raid
    'blast_share': 0.45,          # a blasted fish sells for this share of its value
    # eating at someone's home
    'meal_base': {4: 6.0, 5: 8.0},   # hearts for a 4-star / 5-star kitchen's dish
    'meal_repeat': 0.5,           # each further meal at the same home that day gives half
    'meals_pair_day': 3,          # meals one person may eat at one home in a day
    'hearts_day': 20.0,           # hearts one eater may gather in a day, over every home
    'kin_cap': 100.0,             # kinship tops out here
    'kin_bonus_max': 0.15,        # at most +15 % on big and rare fish
    'dish_life_s': 3 * DAY,       # a dish goes off after three days
    'table_max': 8,               # dishes waiting on one table
}

# a test server can shorten the ticket life so expiry can be checked without a five-minute wait
if os.environ.get('FIDA_TICKET_TTL_SLIMSHI'):
    BALANCE['ticket_ttl_s'] = max(3, int(os.environ['FIDA_TICKET_TTL_SLIMSHI']))

SELL_RATE = [8, 14, 30, 70, 160, 400]


def sell_value(kind, rarity, kg, q):
    """Same formula as sellValue() in profile_slimshi.js, so the shop and the server agree."""
    if kind != 'fish':
        return 0
    rate = SELL_RATE[rarity] if 0 <= rarity < len(SELL_RATE) else 10
    return int(round(kg * rate * (0.4 + q / 100) * 10 + q * 2))


def weight_kg(sp, length_cm):
    return sp['a'] * (length_cm ** sp['b']) / 1000


def check_catch(species_id, length_cm, kg, q):
    """Is this fish a thing that species can actually be? Returns (ok, why)."""
    sp = CONTENT.species.get(species_id)
    if not sp:
        return False, 'unknown species'
    lo, hi = sp['len']
    if not (lo - 0.5 <= length_cm <= hi + 0.5):
        return False, 'length outside the species range'
    want = weight_kg(sp, min(max(length_cm, lo), hi))
    if want <= 0 or abs(kg - want) > max(0.03, want * 0.25):
        return False, 'weight does not match the length'
    if not isinstance(q, int) or q < 0 or q > 100:
        return False, 'bad Fida index'
    # q and length move together (t = (q/100)^0.9 gives the place in the length range)
    if hi > lo:
        place = (min(max(length_cm, lo), hi) - lo) / (hi - lo)
        if abs(place - (q / 100) ** 0.9) > 0.12:
            return False, 'Fida index does not match the length'
    return True, ''


def clean_name(raw):
    """A display name: 2-16 characters, letters/digits/space/_/-/·/' only, no lookalikes.
    Two names that a person could confuse must not both exist: that is settled by name_key."""
    if not isinstance(raw, str):
        return None, 'name must be text'
    name = ' '.join(unicodedata.normalize('NFKC', raw).split())
    if not (2 <= len(name) <= 16):
        return None, 'name must be 2-16 characters'
    for ch in name:
        o = ord(ch)
        ok = (ch in " _-·'" or 0x30 <= o <= 0x39
              or 0x41 <= o <= 0x5A or 0x61 <= o <= 0x7A
              or 0x4E00 <= o <= 0x9FFF or 0x3400 <= o <= 0x4DBF or 0x3040 <= o <= 0x30FF)
        if not ok:
            return None, 'name has a character that is not allowed (letters, numbers, Chinese, space, - _ ·)'
    if not any(ord(c) < 128 and c.isalnum() for c in name) and not any(0x4E00 <= ord(c) <= 0x9FFF for c in name):
        return None, 'name needs a letter, a number or a Chinese character'
    return name, ''


# lookalikes a person reads as the same character
_CONF = str.maketrans({
    '0': 'o', '1': 'l', 'i': 'l', 'ı': 'l', '|': 'l', 'ǀ': 'l', 'ⅼ': 'l', 'ӏ': 'l',
    '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '9': 'g',
    'ɑ': 'a', 'α': 'a', 'а': 'a', 'ɡ': 'g', 'ο': 'o', 'о': 'o', 'р': 'p', 'ѕ': 's', 'с': 'c', 'х': 'x', 'у': 'y',
    '＄': 's', '＠': 'a', '•': '', '·': '', '-': '', '_': '', "'": '', '’': '',
})
RESERVED = {'fida钓场', 'fida', 'admin', 'administrator', 'system', 'fida', 'official', 'moderator', 'gm', '客服', '管理员', '官方'}


def name_key(name):
    """The identity two names share when they would be read the same: case, width, spacing,
    separators and the usual digit/letter swaps all fold away."""
    s = unicodedata.normalize('NFKC', name or '').casefold()
    s = s.translate(_CONF)
    s = re.sub(r'\s+', '', s)
    return s


def check_pin(raw, name=''):
    if not isinstance(raw, str):
        return None, 'PIN must be text'
    pin = raw.strip()
    if not (6 <= len(pin) <= 32):
        return None, 'PIN must be 6-32 characters'
    if not re.fullmatch(r'[\w!@#$%^&*.+-]+', pin):
        return None, 'PIN has a character that is not allowed'
    if name and pin.lower() == name.lower():
        return None, 'PIN cannot be the name'
    if len(set(pin)) == 1:
        return None, 'PIN repeats one character'
    low = pin.lower()
    for run in ('0123456789', 'abcdefghijklmnopqrstuvwxyz', '9876543210', 'zyxwvutsrqponmlkjihgfedcba'):
        for i in range(len(run) - 5):
            if run[i:i + 6] in low:
                return None, 'PIN runs in a straight sequence'
    return pin, ''


def kin_bonus(points):
    """What kinship gives at the bite: a bounded multiplier on big and rare fish.
    Diminishing: the first 30 hearts give half of the +15 %, the last 30 give a tenth."""
    p = max(0.0, min(BALANCE['kin_cap'], points))
    frac = 1 - (1 - p / BALANCE['kin_cap']) ** 2
    return round(BALANCE['kin_bonus_max'] * frac, 4)


def meal_hearts(stars, meals_here_today):
    base = BALANCE['meal_base'].get(stars, BALANCE['meal_base'][4])
    return round(base * BALANCE['meal_repeat'] ** meals_here_today, 2)


def limiter():
    """Small token buckets keyed by (bucket, key). One lock, one dict; the server is one process."""
    import threading
    lock = threading.Lock()
    store = {}

    def take(bucket, key, rate, burst):
        t = now()
        with lock:
            if len(store) > 20000:
                for k, v in list(store.items()):
                    if t - v[1] > 3600:
                        store.pop(k, None)
            b = store.get((bucket, key))
            if b is None:
                b = [burst, t]
            else:
                b[0] = min(burst, b[0] + (t - b[1]) * rate)
                b[1] = t
            if b[0] < 1:
                store[(bucket, key)] = b
                return False
            b[0] -= 1
            store[(bucket, key)] = b
            return True
    return take


def dumps(o):
    return json.dumps(o, ensure_ascii=False, separators=(',', ':'))
