# release_slimshi · 打包与发布

Run every command from the game folder (`fida_fishing_game_slimshi/`). The packer only reads the game folder; every edit happens on the copy in OUTDIR. Nothing here uploads anything.
所有命令都在游戏目录里运行。打包只读游戏目录，所有改动都在输出目录的副本上。这里没有任何命令会上传。

## Commands → artifacts

| Command | Artifact |
|---|---|
| `python3 tools_slimshi/pack_slimshi.py OUT` | Private share build as before: `OUT/fida_slimshi/`, launchers, licences, `fida_share_<time>_slimshi.zip`. Internal names left as they are: **friends and colleagues only**. |
| `python3 tools_slimshi/pack_slimshi.py OUT --public` | Public edition (`OUT/qingxi_slimshi/` + zip + launchers): names from `public_names_slimshi.json`, comments stripped, token-checked edit, 0 leftover names, or the pack stops. |
| `python3 tools_slimshi/pack_slimshi.py OUT --public --web` | + font subset, PWA manifest, offline service worker, `_headers` (Cloudflare Pages / Netlify), `netlify.toml`, `vercel.json`, icons, and `qingxi_web_<time>_slimshi.zip` with `index.html` at the root (itch.io / portals). |
| `... --webp` (with `--public`) | + every JPEG/PNG under `assets_slimshi` re-encoded as WebP (quality 75, alpha kept; foliage cards lossless), references rewritten in strings only and proven token by token, originals dropped from the copy. About 41.8 MB of images becomes 20.9 MB and the title screen goes from 58.6 MB to 50.4 MB. GLB models (39 files, 32 MB) keep their textures inside the binary and HDRIs (3 files, 4.5 MB) are not JPEG/PNG, so both stay as they are and are listed in the pack report. |
| `... --public --web --portal crazygames` (or `poki`) | + the portal's SDK script and `portal_slimshi.js` (loading / gameplay start-stop events; ads stay off, `ADS = false`, until someone wires them to natural breaks). No CSP header in this build. Without `--portal` no build contains any SDK. |
| `python3 tools_slimshi/pack_slimshi.py OUT --public --desktop` | Copy for the Electron wrapper (adds the Steam achievement hook; no service worker). |
| `python3 tools_slimshi/pack_slimshi.py OUT --public --with-server` | + `server_slimshi/` code (no data) and a server launcher, for a self-hosted VPS. |
| `sh release_slimshi/desktop_slimshi/build_desktop_slimshi.sh` | Linux x64 and Windows x64 Electron builds in `/root/.cache/fida_release_cache_slimshi/desktop_build_slimshi/dist/` (plus zips). node_modules and Electron downloads stay in that cache, outside the game folder. |
| `/root/.cache/fishplay_venv_slimshi/bin/python release_slimshi/check_build_slimshi.py URL OUT __game` | Cold-load boot check of a served build: page errors, CSP violations, MB at the title screen, one swim drawn. |
| `python3 release_slimshi/serve_build_slimshi.py PORT DIR` | Serves a packed folder with the same headers as `_headers`, for local checks. |
| `release_slimshi/desktop_slimshi/check_desktop_slimshi.py` | Starts the Linux build with no display (Ozone headless, ANGLE on SwiftShader: `--use-gl=angle` is required or nothing is drawn), drives it through the DevTools port, checks that remote URLs are blocked, and reads a frame back from the WebGL buffer to prove the scene really drew. |
| `python3 release_slimshi/steam_slimshi/make_capsules_slimshi.py` and `store_shots_slimshi.py` | Steam capsule drafts and 1920×1080 screenshots in `steam_slimshi/store_assets_slimshi/`. |
| `python3 release_slimshi/steam_slimshi/make_achievements_slimshi.py PACKED_DIR` | `achievements_slimshi.csv` (20 ids, EN/中 names) to create in Steamworks. |
| `steamcmd +login … +run_app_build …/steampipe_slimshi/app_build_slimshi.vdf +quit` | Upload to Steam. **You** run this, after you fill in the AppID and DepotIDs. |

## Ready · 已经备好

- Public edition transform, verified on the live tree (boot with 0 page errors, 0 responses of 400+, 0 leftover names). Regression on 2026-12-06 with WebP: 12 entries, 11 landed a fish, 1 lost a 6.9 kg grass carp to a snap on the #9 line early in the fight, 0 script errors.
- Web build and zip for Cloudflare Pages / Netlify / Vercel / itch.io; the portal shim stays off by default.
- WebP images (`release_slimshi/webp_slimshi.py`; the desktop build script passes `--webp` too). GLB-embedded textures and HDRIs are not converted and are counted in the pack report (`webp.not_converted`).
- Cold title load measured with WebP: 50.4 MB without lazy loading; 28.1 MB when the cook module's lazy loading branch is packed in (2026-12-06; that branch was not merged into the live tree yet). The rest is the 22.8 MB of scan textures preloaded in `main_slimshi.js`, which the fishing-model owner will handle.
- Desktop check hardened: it now reads a frame back from the WebGL buffer (a DOM screenshot passes even when the GPU draws nothing), and needs `--use-gl=angle` under Ozone headless. Last run on the WebP rebuild: 0 page errors, 0 shader warnings, 580 distinct colours in the frame, remote requests blocked.
- Electron wrapper: Linux build started headless and tested; Windows build cross-packed from Linux (**never run on Windows**).
- SteamPipe templates, a Steam guide (`steam_slimshi/STEAM_GUIDE_slimshi.md`), store text (EN/中), capsules and 8 screenshots (drafts).
- Plan for sharing, publishing and earning: `../../fida_share_slimshi/SHARE_AND_PUBLISH_slimshi.md`.

## Only you can do this · 只有你本人能做

1. **Get written company clearance** for publishing and earning money. The game was made on company machines and time, from an internal chat. Nothing public happens before this.
2. **Approve the public names.** Edit `public_names_slimshi.json` (title, four restaurants, ranks, joke lines), then re-pack. Run a trademark search on the title.
3. Create the accounts and pay: Steamworks (identity, tax, bank, US$100 per app), itch.io, Cloudflare, CrazyGames / Poki. Sign their agreements yourself.
4. Upload: Cloudflare Pages / itch.io (web zip), `steamcmd` (desktop builds).
5. Test the Windows build on a Windows PC, and the game on a Steam Deck, if you want Deck support.
6. If the online features go live: write a privacy policy, pick the data region, and handle China's ICP filing and real-name/anti-addiction rules if you serve players in China. Paid games sold in China also need a 版号 (publishing licence).
7. Replace the draft capsule art (it uses in-game screenshots with a title over them) if you want a stronger store page.
