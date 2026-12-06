"""Steam achievement list from a packed PUBLIC build, so the names already carry the public-edition text.

python3 make_achievements_slimshi.py PACKED_GAME_FOLDER [OUT.csv]
  PACKED_GAME_FOLDER  e.g. .../public_web_slimshi/qingxi_slimshi
Writes achievements_slimshi.csv next to this script by default: api_name, name_en, name_zh.
In Steamworks (Stats & Achievements) the API name must equal the game's id; the desktop hook passes ids unchanged.
Steam also needs a 256x256 icon (achieved and unachieved) per achievement; those are not made here.
"""
import csv
import os
import re
import sys

src = os.path.join(sys.argv[1], 'js_slimshi', 'content_slimshi.js')
out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.abspath(__file__)), 'achievements_slimshi.csv')
s = open(src, encoding='utf-8').read()
i = s.find('ACHIEVEMENTS = [')
if i < 0:
    sys.exit('ACHIEVEMENTS list not found in ' + src)
block = s[i:s.find('];', i)]
rows = re.findall(r"id:\s*'([^']+)'.*?zh:\s*'([^']*)'.*?en:\s*'([^']*)'", block)
with open(out, 'w', newline='', encoding='utf-8') as f:
    w = csv.writer(f)
    w.writerow(['api_name', 'name_en', 'name_zh'])
    for aid, zh, en in rows:
        w.writerow([aid, en, zh])
print(f'{len(rows)} achievements -> {out}')
