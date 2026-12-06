# Round 4 backlog (2026-12-04, 24 h polish)

User: modelling still crude, physics wrong, the reeling hand is reversed, lots of clipping;
fonts, art style, modelling and play all need a big step up. Self-critique and iterate.

Method: `tools_slimshi/audit_slimshi.py OUTDIR` shoots every method at every stage from the eye,
a side camera, a front camera and a fish camera; critics review the frames; fixes go by work
package; re-audit; repeat. Status: [ ] open, [x] done (verified in a re-audit), [~] partial.

## WP1 Body, arms, hands (user: reversed reeling hand, clipping)
- [ ] Right-handed angler. Spinning and fly: the right hand holds the rod (reel stem between
      the fingers), the LEFT hand cranks, and the handle is on the LEFT. Baitcaster and
      conventional: the right hand cranks, the handle is on the RIGHT, and the left hand palms
      the reel.
- [ ] Upper arm, elbow and shoulder from a torso (two-bone IK), jacket sleeves, no tubes.
- [ ] Cuffs and wrists never pass through the blank or reel; forearms never cross.
- [ ] Fly: the left hand holds the line, not the reel face.
- [ ] Crank hand pinches the knob, and the knob turns on the correct axis and direction.

## WP2 Rod, reel, line hardware
- [ ] Guides: small, with frames and feet. Under the blank for spinning and fly; on top for
      baitcaster and conventional. In line with the reel.
- [ ] Reel seat with hoods and nuts on every reel rod; gimbal butt on the jigging rod.
- [ ] Fly reel at the butt, behind the cork grip.
- [ ] Line drawn reel → each guide → tip.
- [ ] Rod visibly bends under fight load (rods are straight at 2–7 kg now).
- [ ] Conventional reel: crank arm outside the side plate, star or lever drag, bars, level
      wind. Line on the spool with depth colour bands.
- [ ] Small tasteful blank decal, not a billboard.

## WP3 Fight camera and framing
- [ ] In fights, frame the bent tip, the line from the tip and the water where the fish is.
      The line must never start off-screen, detached.
- [ ] Underwater and fish cameras show the hooked fish, the lure or jig, the line, particles
      and light shafts.
- [ ] Jumps are visible, with spray. Landing uses a net (lake, stream) or a gaff/lip grip (sea).

## WP4 Sea, sky, boat
- [ ] Ocean: deep blue-green, Fresnel sky reflection, green light through wave backs,
      whitecaps only on breaking crests, layered wind waves. No white satin dunes.
- [ ] Crisp horizon, cloud deck, sun glitter path; islands with cliffs and surf at the base.
- [ ] Boat: proper hull, gunwale, deck (non-slip), console or cabin with windows, rails with
      base plates, rod holders, cooler, rope; hull foam.
- [ ] Offshore depths of 40–120 m, a long drop with a line counter, PE colour bands every 10 m.
- [ ] Sonar: one labelled depth axis, bottom echo, fish arches, bait balls, the jig trace,
      bilingual title, colour by strength, a bezel.
- [ ] Realistic break strength and drag (PE 15–30 kg, drag at 25–30 %).

## WP5 Fly
- [ ] Forward and back casts unroll as a horizontal candy-cane loop at head height.
      No line straight up into the sky.
- [ ] Back cast is visible (rod stops at 1 o'clock, bends); forward stop at 10–11.
- [ ] During the drift the line lies on the water downstream, with mends and drag visible.
      The fly is visible in the main view.
- [ ] Tapered leader and tippet, nearly invisible. Fly line 1–1.5 mm on screen. Dun
      profile for the fly.
- [ ] Fly fight: tippet about 2 kg, never-zero drag, backing (no spool-out at 25 m).

## WP6 Stream art
- [ ] Current visible: riffles, seams, foam lines, rock pillows and V wakes, wet bands.
- [ ] Natural tree placement (clusters, no rows), tapered birch trunks with marks,
      better pine whorls.
- [ ] Open valley: sky, mid-ground, far ridges. Banks: cut bank, gravel bar, overhanging grass.
- [ ] Boulders grounded on the slopes. Waterfall in view upstream.

## WP7 Fish
- [ ] Species colours: mackerel (blue-green back, black wavy bars), skipjack (navy back,
      belly stripes), rainbow (olive back, spots on the tail and dorsal), check all 35.
- [ ] Reveal: the fish hangs by the lower jaw from a lip grip; the body sags; fins fold;
      it sways and drips. The hook stays outside the head.
- [ ] Eyes with a wet cornea highlight; fins that are visibly rayed at the reveal distance.

## WP8 UI and fonts
- [ ] One type system: a display face (brush CJK), one text face, and tabular numerals.
      Check the webfonts actually load (DejaVu fallback seen).
- [ ] The debug strip shows only when F3 is toggled on (off by default, even in dev).
- [ ] Hint text on a soft scrim. Toasts: short-lived, never over the insets or the line.
- [ ] Gauge: one tension value, labelled bars.
- [ ] Catch card: stamp clear of the buttons, one primary action, no internal ids in the
      main line, nothing under the rail.
- [ ] Right rail lighter (smaller, translucent).
- [ ] Bilingual titles consistent (no "远海 Harbor").

## WP9 Lure
- [ ] LINE SOLVER: one continuous line spool → guides → tip → a catenary that enters the water
      near the lure or fish (not 2–4 m out), with sag shrinking as tension rises. Underwater it
      reaches the lure's nose from the rod side. No duplicate strand at idle. A forward arc
      while the lure is in flight.
- [ ] Lure swims nose-first, tied at the nose or lip, with wobble and roll; sinks nose-down
      when let out; puffs silt on the bed; lit underwater (no white ghost).
- [ ] A visible follow and strike: the fish trails, lunges, the line twitches.
- [ ] Line leaves the fish's MOUTH (now at the tail, belly or vent). The fish heads away on
      runs. The lure sits in the jaw.
- [ ] One fish model in the fight and the reveal (the fight bass is a puffer blob).
- [ ] The inset camera keeps a minimum distance from the fish.
- [ ] Cast animation: back-swing loading the rod, forward snap, stop at 10 o'clock.
- [ ] Bail visibly opens on the cast and the let-out, and closes on the crank. The index
      finger feathers the spool. Baitcaster: thumb on the spool, clutch.
- [ ] The 4000 reel is about 20% larger. Line colour on the spool (braid on the coast).
- [ ] BALANCE: a fish at zero stamina cannot take line (the coast fight never ended:
      S 0.00, 127 m out).
- [ ] Surface signs of the fight at the fish: boils, splashes, a tail slap.
- [ ] Underwater: no box rocks; the surface from below shows Snell's window; the coast bed
      is rock and weed, with depth fog.
- [ ] Coast stance on a wet rock ledge, not a meadow. Tide pools sit in rock.
- [ ] Surge: a real fence (mesh with alpha, top rail), a weathered sign, leafy trees, a
      blended shore.
- [ ] Reservoir: the shoreline dashes (edge-on grass cards) and lollipop hills; notched lily
      pads; 3D dragonflies.
- [ ] Hide the view model during the reveal.
## WP10 Tai and ice
- [ ] 台钓 line runs at a slant from the lowered tip out to the float, about a pole's length,
      with a slight sag, never under the water. It does not hang vertically under the tip.
- [ ] The float shows exactly the set segments, identical in the eye, side and zoom views.
      It reads in first person (brighter tip, a little thicker).
- [ ] Rig visible underwater: split shot, hook links, two hooks, bait.
- [ ] Cast: the rig swings forward like a pendulum and lands one line length out.
- [ ] Fight: smooth taut line, float dragged or pulled under, the pole bends into a deep arc,
      no line-out readout on a pole; the fish swims at depth.
- [ ] Rod rest (炮台) on the platform; the player sits on the box; the pole rests low.
- [ ] Landing net (抄网) for the pole and lure lake fish.
- [ ] Pole: flush joints, a ~25 mm butt with a textured grip, lacquered carbon finish.
- [ ] Ice: the tip is over the hole, one taut line goes into it, the fish rises through it.
- [ ] Ice: a visible spring bobber that nods on bites; the reel hangs under a slim handle.
- [x] Ice hole: the sheet is cut away at the bore (a discard in the ice shader), the bore wall
      darkens with depth, the slush is a ring not a disc, the shavings ring is lumpy chips and
      ragged not a six-point star.
- [ ] Auger: top handle plus an offset crank brace, continuous helix; both hands on it.
- [ ] Ice NPCs and props (tent, sled) not block figures; old holes are refrozen discs.
- [ ] Under-ice view: dim, with a light cone from the hole and the ice ceiling.

## Cross-cutting
- [ ] FISH EYES ON THE SIDES at the reveal (reported "on top of the head"). Check the reveal
      orientation and the eye placement.
- [ ] Rods bend under fight load in every mode (reported straight in tai, sea and fly).
- [x] View model: the hold follows the head's pitch and is clamped inside the frame; a numeric
      harness (tools_slimshi/assert_slimshi.py) asserts hand-on-blank, hand-on-knob, reel-on-seat,
      line vertex count and on-screen position for every method and stage.
- [ ] Performance: 1.9–9 M triangles and 38–59 ms for simple views; LODs, culling.
- [ ] Gauge scaled to the line rating, off-centre, live.

## Round 4 close (2026-12-04)

Done since round 3: net as hardware + bag simulation + hand on the handle; the view model
follows the head and is clamped in frame (numeric harness tooling added); fly line hand; sea
landing clears the gunwale; lake shoreline foam replaced with a dark wet edge; fine detail
normal on terrain; per-instance colour on scattered beds; six reed variants with folded tips;
notched lily pads; a shore ring of trees round the private pond; directional riffles on the
stream; sounder rebuilt; sea deepens instead of washing out; boat deck albedo, rubrail, deck
channels; break grace window; spent fish gives ground; ice run bounded by the bore.
Skill template rebuilt and re-tagged v5.1 with the new net/line-hand principles.
Remaining: triplanar terrain, better tree canopies at close range, coast cliffs still one mesh.

## Critic round 3 (after the net rebuild) — 2026-12-04
Water/环境
- [x] Planar reflection blurred and smeared with distance; sun glitter broken into sparks;
      shoreline foam lace; Fresnel capped so the far band is not white.
- [x] Reeds: six clump variants, per-blade tint, folded tips, varied height and lean.
- [~] Terrain: a fine second normal pass keeps texture at close range and fades by distance.
      Still one planar UV per material; the cliff stretches. Triplanar is the next step.
- [ ] Underwater inset: absorption, caustics, particles, shafts, Snell's window.
- [ ] Tide pools in carved rims; coral desaturated; rocks with contact shadow.
- [ ] Boat: non-slip, seams, grime, rubrail, highlight rolloff (it blows to pure white).
- [ ] Sky: sun disc + glow, one cloud layer, directional sun with shadows for close props.
- [ ] Trees: 2–3 silhouettes, per-instance hue/scale, birch branches.
- [ ] Dock: per-board UVs, braces, wet band, contact shadow.
Game-breaking
- [x] Sea landing is a white-out — the net was going through the deck; it now clears the
      gunwale, and the gelcoat no longer clips to pure white.
- [x] Coast landing camera — this was the audit's own side camera, not the game's.
- [ ] Net at land4: the fish must be clear of the water, lying in the bag, head not through
      the mesh.
UI
- [x] Gauge: linear in tension/line rating, ticks every tenth, amber drag pip.
- [x] Catch card: the stamp is measured to its ring, the task row is darker, the actions are
      an even grid with the irreversible 卖掉 as the marked one. (重量和质量成正比 is the
      game's own premise — quality, not mass — and stays.)
- [ ] Sonar: depth ruler, bottom contour, fish arcs, bezel in the HUD's own style.
- [ ] Hints: broken sentences, missing on some stages, the black V hand glyph.
- [ ] Rail badges overlap their buttons; top-bar icons unlabelled.
Fish
- [x] Eye rebuilt facing outward (a sphere's UVs were stretching the pupil into a slit): dark
      ball, iris disc, clear cornea. Lips, an operculum plate and nares added; fin rays now
      stay opaque while the membrane thins, so fins read as rayed.
- [ ] Reveal: fish hangs bolt straight with no size reference.
