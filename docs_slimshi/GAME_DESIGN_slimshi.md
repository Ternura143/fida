# Fida 钓场 — game design

Source: a group chat joking that data QC is fishing. Every joke below became a rule the
player can feel. If a mechanic does not trace back to a line here, it does not belong.

| line in the chat | mechanic |
| --- | --- |
| 抛竿 · 钓鱼 · 黑漂 · 提竿 | 台钓 loop: cast, watch the float, strike on 顿口 / 黑漂 / 送漂, never on 点 |
| 钓上来一条 data | every catch is a data item with a task id, a domain and one QC question |
| 重量和质量成正比，史称 Fida index | weight is drawn from quality; the card shows the Fida index (0–100) |
| 钓上的 data 将成为窝料 | a catch can be turned into chum bags (窝料) |
| 需要高频 review 才能有效打窝 | review heat decays over time; chum strength is multiplied by heat |
| 摸鱼的摸不到鱼 | with cold heat the bite rate drops; the HUD says so in those words |
| 富姐可以氪金，5 千万买下 Surge 的鱼塘 | the Surge pond costs 50,000,000 coins; a demo top-up exists and says it is free |
| 质检 skill 就是鱼线：太垃圾会断线，太强鱼会有感觉不咬 | line tiers trade break strength against stealth (bite rate) |
| Surge 的数据就是百斤巨物 | the Surge pond holds 青鱼 over 50 kg and a giant boss |
| 连接所有海外数据 / harbor index | sea fishing from a boat beyond the harbour |
| 养成系统水族馆 | kept fish swim in a home aquarium; feeding them raises weight and Fida |
| 以为是蓝鳍金枪，实际上旺柴 | a rare sea hook-up reads as bluefin tuna during the fight and lands as a shiba |
| 在水底下潜伏 | a huge shadow that circles and always snaps the line |
| 钓位快成大师位 | ranks 青铜 → 大师; reaching 大师 grants the D0 pass |
| 钓位选择 · 黄金钓位 · 秘密代号 D0 · 聚源山庄 | spot map; 聚源山庄 needs the D0 pass |
| 路边臭水沟，所有人可访 | the ditch: open to all, mostly rags, socks and bags |
| 质检一条数据获得打窝饵料一袋 | each correct review gives one chum bag |
| 质检 100 条将获得雷管，可以炸鱼 | every 100 reviews gives one stick of dynamite |
| D0 可进别人家的鱼塘，炸鱼偷鱼 | D0 can raid neighbour ponds: steal one live fish or blast them |
| 死掉的数据鱼无访问权限 | blasted fish are dead: locked cards marked 无访问权限, worth nothing |
| 我代表 Opus 上线，别问，我就是标准 | the weigh-in scale is the "Opus 标准秤" and stamps every card |

## Modes

- **台钓**: hand pole, no reel, long float with coloured segments. Cast by swinging; the float
  lies flat, stands up, settles to the set number of segments. Signals: 点 (nibble, wait),
  顿口 (sharp drop, strike), 黑漂 (pulled under, strike), 送漂 (lift, strike), 走漂 (drift,
  strike). Fight by moving the pole against the fish and lifting its head; net it once it
  tires and gulps air.
- **路亚**: spinning rod and reel. Aim on the water, hold to charge, release to cast. Hold to
  reel, release to pause, right click to twitch. Each lure has the action that its fish like.
  Fight with reel, drag and side pressure. Lure cam shows the lure underwater.
- **海钓**: from a boat. Free-spool the jig, watch the sonar, close the bail at the fish
  depth, jig on the beat. Big fish: pump (lift) and wind down.

## Loop

catch → weigh on the Opus scale → choose: review it (chum + XP), keep it (aquarium), sell
it (coins), make chum, or release → chum the swim → bites get faster while heat is high.

## Feel

- One render loop. Physics for line (verlet), rod (damped cantilever), float (buoyancy),
  fish (steering), boat (wave sampling). No canned animation where physics is cheap.
- Every input has visible and audible feedback in the same frame.
- The world keeps living while you wait: rises, jumps, birds, insects, wind in reeds.

## Added after the first play-tests

- **Player and developer modes.** Separate saves. Developer mode (`?dev=1`, or the switch on
  the title) opens everything and adds an F2 panel: jump to any swim and method, time and
  weather, choose the next bite (species, quality, junk, shiba, lurker), hook now, tire or net
  the fish, add resources, set rank, change quality, toggle the inset and the HUD, live stats.
- **Casting and framing.** The 台钓 cast lands where you aim at the distance the line allows
  for that depth; the view eases so the float rests a little left of and below centre; the
  float camera searches for an angle with a clear line of sight.
- **Excitement layer.** Shake, field-of-view punches, warm pulses, chromatic fringe, speed blur
  on runs, slow motion on jumps, phone vibration; all tied to bites, hooksets, runs, jumps,
  reeling and breaks.
- **Reel speed.** Five gears (wheel or 1–5); drag on Q/E or Shift+wheel. Faster gears land fish
  sooner and run closer to the line's limit. On a pole the gear is how hard you lift.
- **Sound with motion.** Reel clicks and gear whine, the line hissing through the water with
  spray at the entry point, a singing line with visible tremble, a ratcheting drag scream, a
  heartbeat near breaking, a swoosh when the fish bolts, thrash splashes, the zip of line off
  the spool, the gulp of a full sink.
- **Life under the surface.** The fish that takes the bait swims in and hovers before the
  signals; weed beds on the bed; drifting motes in the lure camera.
