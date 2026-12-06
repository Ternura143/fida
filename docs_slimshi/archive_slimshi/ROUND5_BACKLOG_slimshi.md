# Round 5 backlog (2026-12-05, "continue for another 24 hours")

User asks still open at the start of the round, plus everything sent during it. [x] done and
verified, [~] partly, [ ] not started. Owner in brackets when a subagent has it.

## From the end of round 4
- [x] 雷管炸鱼 follow-through: thrown stick + fuse, column/mist/ring/slick, murk for 4 min,
      dead floaters can be netted, owner comes on the private pond. Wording: no more "无访问权限".
- [x] Hands and clothing finer: fingerless gloves, ribbed cuffs, elbow creases, hood/collar (more folds still wanted)
- [x] 提杆 logic + button (tai): wrist-snap lift, graded by where it lands in the bite window,
      dial + big button; the button also sets the hook (刺鱼) on lure/sea/ice/fly bites.
- [x] Cooking scene wired (做成菜 on the slip → kitchen picker → cook → 上桌). [~] chef's hands, fillet, steam [cook agent v2]
- [x] Map redesign + animated title/intro/departure, wired
- [x] Spinning reel and baitcaster both selectable on every lure swim; baitcaster bird's-nest on a
      hard cast with a light lure; unpicked at the review desk (right call = one strand).
- [x] Float: one colour per segment, red/yellow, thin black band between segments.
- [x] Night glow float.
- [x] Fight arms: lead option, rod sweeps aside close in, arms kept out of the lower centre
- [x] Line-through-water sound rebuilt: vortex whistle (Strouhal, from line speed and diameter), two-band hiss, droplet crackle, panned to where the line enters
- [x] Reel crank direction measured and fixed per mount; fly spool fixed.
- [ ] GTA-6 bar for scenes and motion [landscape agent: terrain, skyline, trees; me: light,
      mist banks (done), blast (done), AO]

## Sent during round 5
Sea fishing
- [x] (1) Jig drop much faster; the reel must not spin backwards — the clutch lever is thrown and
      the spool free-spools as the jig sinks under its own weight.
- [x] (2) A live fish caught can be used as bait (live-bait) for bigger fish.
- [x] (3) Sounder must show fish size clearly (arch size/brightness by fish size).
- [x] (4) Chum at sea lands in the wrong place; repeated chum balls hang in the air.
- [x] (5) Topwater lures at sea, like lure fishing.
All methods
- [x] (6) Change rod (length / power), line (strength / diameter), hook size (big hook = only big
      fish) in every method.
- [x] Float: short black band between the red and yellow segments.
Developer mode
- [x] Pick the size and species of the next fish; one click to unlock the whole fish log.
Near shore / landing (every method)
- [~] Heavy optimisation of the close-in part: clipping, unreal, the fish at the angler's feet is
      not visible, no feeling of "almost there". Show the fish close in, its last runs, the net.
Fight
- [x] Big fish stamina bar as part of the fight HUD.
- [x] Only a fish at the surface can jump; a fish in mid-water cannot.
- [x] Hands must not block the view during the fight (lead option; verify in endgame audit).
- [x] Line-cutting-water sound more enticing and real.
Seasons, structure, start screen, day cycle (sent later in round 5)
- [x] Season + weather decide the recommended water layer, method, bait and the species that bite
      (a 钓况 card per swim; the bite roll follows it).
- [x] Lure swims have structure (weed edges, fallen timber, rock piles, docks) that tests casting
      accuracy: close to structure = more and bigger bites, into it = snag.
- [x] Start screen + map: fancy, refined, cool, smooth animation, gripping [map agent].
- [x] Day passes live at the swim: sun rises in the east and sets in the west, light and shadow
      follow it physically; time speed adjustable, default 15 min = one day.

## Round 6 feedback (2026-12-05, user's itemised list)
- [x] Float: top eye red (counted from the tip), black ring between eyes.
- [x] Float skins: 红黄 / 红绿 / 红白 / 红橙 / 红黑, chosen in the 台钓 tackle box; night glow keeps hue.
- [x] Hands (agent): blank along the fingers, 虎口 forward, index laid along the blank; pistol baitcaster
      (partial: reads as palming the rear plate); crank hand rolls 1:1 with the knob (knob 29 mm);
      tai lift two-handed, 0 frames in the lower-centre box; fly line in the index crook (3–5 mm);
      fly reel no longer turns while the hand is on the line (strip retrieve; spool turns only on drag).
      Still open: fingertip contact for middle/ring/little; sea hand under armsCustom; sea crank is right-handed.
- [ ] (old line kept for history) Hands: grips per method — 虎口 forward, baitcaster pinched like a pistol (two fingers above,
      two below the reel), left hand on the crank, pole lifted with both hands one above the other,
      nothing blocks the view, fly line hand does not "crank" (the reel turns only when line is
      stripped/paid), spool winds line visibly, nothing moves unless a hand moves it.
- [x] Fish (agent): travelling wave, 4 swim styles, tail beat 0.6/1/2/4 Hz by speed, fins per role, darts,
      hover, breathing; hinged jaw, lips, teeth per species, gill plate + filaments, nostrils, eye.
      Seafood looks shrimp/crab/squid/scallop built (seafood_slimshi.js) — not yet in SPECIES / cook.
      Cost: 19–25k tris per fish; regression tris now up to 8.4 M (stream lure). Perf pass needed.
- [ ] (old line) Fish: swim motion livelier (tail beat, fins, gill, body roll, darts, hovering); head and mouth detail.
- [x] 飞鱼 vs 抄网: lift limit = min(rod power × method base, line rating / 3); a tired fish under it
      is swung out onto the first dry surface level with the angler's floor (deck/bank/rock, found by
      raycast + terrain; never under the deck), camera follows it; over it the net is used. The fight
      tag, touch button and the tackle box show which (飞鱼上限 ≈ N kg). Verified: crucian 0.11 kg and
      bass 0.45 kg swung onto the reservoir deck; carp 5.5 kg netted.
- [x] Net hoop clears decks, rocks and terrain (same solid-surface raycast); endgame audit 6/6, 0 errors.
- [ ] Coast endgame/net frames are very dark (17:16 dusk + rock shadow) — exposure or the probe's clock.
- [ ] Sea swing: fish briefly passes near the rail and lands partly under the sounder panel (HUD re-layout item).
- [ ] HUD per method: sounder, strike, stamina, line-out positions re-laid out so nothing hides the view.
- [ ] Line-cutting-water sound: still jarring; make it build into the excitement.
- [ ] Cook: different dishes per species; add shrimp, crab, squid and other seafood, with their own dishes.
- [ ] Bait fish: a dedicated bait-fish rig and bait; caught bait fish go in a bait bucket; bait can be
      bought; different bait fish target different species; all of it shown in the fish log.
- [ ] Clipping (穿模) still severe in many places: fix one by one.
- [ ] UI adapts to any window size (出发 cut off at some sizes); instructions on screen longer, with emphasis and tutorial.
- [ ] Fishing line: position, tension, length relationships, contact with objects, smoothness of motion — strengthen in every method.
- [ ] Direct hook while letting out/waiting/retrieving (small chance); very big fish can drag/break the rod (repurchase).
- [ ] Wave clipping at sea.
- [ ] Accounts by name + leaderboards (count, biggest, dex, lost) + other users' ponds as aquariums,
      protection, sell blasted fish, kinship from eating at others' ponds → better big/rare odds.
      Needs a server referee (see fida_share_slimshi/SHARE_AND_PUBLISH_slimshi.md §3).
- [x] Research: share without the intranet IP + publish/monetise → ../fida_share_slimshi/SHARE_AND_PUBLISH_slimshi.md;
      tools_slimshi/pack_slimshi.py builds a host-anywhere folder + zip with launchers (tested on Linux).

## AAA critic pass (2026-12-05) — triage of /tmp/critic_slimshi/REPORT_slimshi.md
Fixed now
- [x] Sea hook crash: rodPowerFor not imported in sea_slimshi.js (my regression). check_imports now
      also flags calls to another module's export that were never imported.
Probe artefacts / already in flight (not game bugs)
- forceHook "no fight": only works with the rig in the water (endgame_slimshi.py does this); the
  critic's clip driver called it from the ready state.
- Some crashes during the run came from agents' half-written edits (seafood stub, body reach guard).
- Dev HUD (99,999,999 coins, DEV F2, 大师位) is ?dev=1; player mode starts clean. Still: never show
  dev values in review shots — use player mode for beauty passes.
Real, queued by owner
- [ ] Arms: per-arm elbow pole targets + capsule collision vs rod/reel/other arm (hands agent).
- [ ] Fingers fitted to the handle surface; no stem through the fingers (hands agent).
- [ ] Perf: ~700 draw calls / 4.3 M tris everywhere; geometry/texture leak on swim change (+95 geos, +6 tex per load). Dispose on unload; instancing/merging; LOD.
- [ ] Fish skin/fins/eye detail and reveal pose (fish agent).
- [ ] Rod: tapered blank, thread wraps, ring guides on feet, cork/EVA grips; reel references (bail roller, seat).
- [ ] Net: mesh sags with the fish; the fish lies in the bag, not through it.
- [ ] Feet: boot contact shadow, trouser hem over boot, no cuff pieces through shins.
- [ ] Catch card: remove "数据 task_xxxx · 领域 code" raw text, label the index bar, single sell/release, real scale.
- [ ] Right-rail 13 identical icons → grouped; tiny counters off the icons.
- [ ] 1024 px zh layout: cond pill vs title, 热度 spacing, hint overflow, review header wrap.
- [ ] Title re-entry: wordmark/tagline/buttons missing or cut; map_probe --title null replaceWith.
- [ ] Cook scene: void background, single hard light; utensils through food (75–78).
- [ ] Rain: ripples on water, wet surfaces, no purple cast; lens splashes off.
- [ ] Seasons: ice lake frozen at summer noon (ice swim should be winter-only or thaw).
- [ ] Pier legs' neon-green blocks; umbrella pole through the angler; villa seat through the leg; stream tackle box floating; coast stickers/rocks; ditch ropes through bank.
- [ ] English: hint bar and method chips still Chinese; shop "Opus 标准".
- [ ] Settings layout (清空存档 cut off), aquarium blank, ui.meta not a function.
- [ ] Loading progress bar; float ripple ring.

## Round 7 merges (2026-12-05/06)
- [x] Body/rod/net pass (contact shapes, reel seats, bail roller, spool fill, finger fit, net sag, boots) — merged.
- [x] Audio: line-in-water rebuilt (bubble/spray/wash textures, drag pawls from paid line, creak, excitement bed, ducking); before/after WAVs in fida_share_slimshi/audio_listen_slimshi. game: deckSlap on swing landing, slice accent only.
- [x] Economy: 7 species (topmouth, sardine, horsemackerel, prawn, crab, squid, scallop), bait bucket, live bait → predators, market, rods owned/lost/broken/re-bought, self-hook; game rodless gate + fish looks merged; mode/ui diffs handed to the line/ui agents.
- [x] Cook: 19 dishes per species/family incl. seafood, real kitchen set + probe lighting + AO, clip meter; game chooseCook(key, dish) merged; ui/css snippets handed to the ui agent.
- [ ] Cook follow-up (from the 清蒸 sheet): a steamed fish should lie on its side on the plate (it sits upright, fins hanging through the plate); the plate going into the steamer overlaps the steamer rim; the kitchen fish reads as smooth/inflated next to the scanned props (use the new head/scale detail); 爆炒鱿鱼花 and 蒜蓉扇贝 plating; tool travel clamp (knife/brush through board/griddle).
- [ ] Sea endgame flaky (2/3 runs: tired fish stays 2.3–2.5 m deep, off-frame) — sent to line agent.
- [ ] Hands deep pass (agent running): barrel-knob fist, full finger wrap, pistol/stem grips, arm capsules, bail flip, fly strip, motion.
- [x] Line & water (catenary line in every method, boat rides the drawn sea, hull cut-out, coast shoalJS), world & perf (draws −40–60 %, leak fixed, pier/seat/umbrella/trees/rain/dusk) and social (accounts, boards, ponds, kinship; server_slimshi + serve --social) merged. game: world's persistent-children cleanup applied; swing landing uses only the top surface.
- [ ] Fight length: a fish far over the line (16.3 kg yellowtail on 9 kg line at the coast) neither snaps, spools nor tires within 100 s of play (regress cap). Decide: tire it faster when it runs against the drag, or let it spool — no endless fights.
- [ ] Restart :8812 with --social once index.html loads social_slimshi.js (ui agent).
- [x] Fight length: added a self-effort fatigue term (effortK, pull/peak × run/rest). Measured: 1.1 kg bass 13 s, 2.5 kg sea bass 21 s, 13.9 kg yellowtail on 9 kg line 138 s (stamina 0, then led in) — no endless fight. The yellowtail still never breaks a 9 kg line; watch in play.
- [x] Pack-time WebP (release agent): images 41.8 → 20.9 MB, web pack 91.2 → 70.3 MB, cold title 58.6 → 50.4 MB. 39 GLBs (32 MB) + 3 HDRIs not converted. Need lazy cook assets (cook2, in progress) to get under the portal 50 MB.
- [x] Live :8812 restarted with --social (accounts API on). index.html loads social_slimshi.css/bait_slimshi.css and social_slimshi.js. API suite 83/83 when run against its own server (the one failure I saw against the live server was the 5-minute ticket TTL vs the test's 5.5 s wait, not a bug). server_slimshi/*.py no longer serves as plain files.
- [x] Hands pass 3: bail flipped by a fingertip (8 mm to the wire), baitcaster thumb presses the clutch (free spool at 0.91), fly strip 0.42 m per pull brings line in (L 11.01→10.75 m), baitcaster palming grip (thumb 14.6 mm from spool), sea crank drift 58.6→44.1 mm, spin/idle pop 62.3→4.7 mm, hand no longer slides across the world on a swim change. Fly line routed through the rod hand's index (lineVia2, 6 mm).
- [ ] Hands pass 4 (agent): close-up look (knuckles/nails/glove/cuff) and full capsule collision (arms↔torso↔rod, torso into stool, villa camera in torso).
