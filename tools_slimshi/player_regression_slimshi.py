"""Exercise player-facing races in a fresh Playwright context against a local Fida web server."""
import argparse
from playwright.sync_api import sync_playwright


def check_motion(page):
    """Check fly line interpolation and landing poses at three refresh rates."""
    casts = page.evaluate("""() => {
      const {game, profile, ui, hold, tick} = __fida;
      profile.tutorial.fly = true;
      ui.go('stream', 'fly');
      game.setHandsVisible(false);

      function cast(hz) {
        game.setMode('fly');
        game.state = 'play';
        game.walkIn = null;
        game.time = 0;
        const mode = game.mode;
        mode.holdBlend = 0.45;
        const advance = count => {
          for (let i = 0; i < count; i++) tick(1 / hz);
        };
        advance(hz / 3);
        const blend = mode.holdBlend;
        hold(true);
        advance(hz / 2);
        hold(false);
        advance(hz * 3);
        const result = {blend, grade: mode.lastGrade, state: mode.state,
          finite: mode.ropePts.every(p => p.toArray().every(Number.isFinite))};
        if (hz === 120 && mode.state === 'drift') {
          // The thin line's vertices are the center of the rendered fly line.
          const tube = mode.pipInfo().hide[1];
          const line = tube.children[0].geometry.attributes.position;
          const middle = Math.floor(line.count / 2);
          const rendered = () => [line.getX(middle), line.getY(middle), line.getZ(middle)];
          let betweenSteps = 0;
          for (let i = 0; i < 12; i++) {
            const oldPosition = mode.ropePts[middle].clone();
            const oldRender = rendered();
            tick(1 / hz);
            if (mode.ropePts[middle].equals(oldPosition) &&
                rendered().some((v, axis) => v !== oldRender[axis])) betweenSteps++;
          }
          result.betweenSteps = betweenSteps;
        }
        return result;
      }

      return [30, 60, 120].map(cast);
    }""")
    first_cast = casts[0]
    assert all(abs(cast["blend"] - first_cast["blend"]) < 1e-6 for cast in casts), casts
    assert all(cast["finite"] and cast["state"] == "drift" for cast in casts), casts
    assert all(cast["grade"] == first_cast["grade"] for cast in casts), casts
    assert casts[-1]["betweenSteps"] > 0, casts

    poses = page.evaluate("""async () => {
      const {Vector3} = await import('three');
      const rail = new Vector3(0, 1.2, -0.6);
      const target = new Vector3(0.2, -0.1, -2.8);
      const options = {onBoat: false, weightKg: 65, eyePos: new Vector3(0, 1.8, 0)};

      function land(hz) {
        let hits = 0;
        const positions = [];
        const frames = Math.round(4.3 * hz);
        for (let i = 0; i <= frames; i++) {
          const pose = __fida.game.harpoon.poseSecure(rail, 0, target, i / frames, 1.63, options);
          if (pose.dartHit) hits++;
          if (i % hz === 0 || i === frames) {
            positions.push(...pose.fishPos.toArray(), ...pose.handWorldPos.toArray());
          }
        }
        return {hits, positions};
      }

      return [30, 60, 120].map(land);
    }""")
    expected = poses[0]["positions"]
    for pose in poses:
        assert pose["hits"] == 1, pose
        positions = pose["positions"]
        assert len(positions) == len(expected)
        assert all(abs(a - b) < 1e-6 for a, b in zip(expected, positions)), pose


def check_weigh_slip(page):
    """Two catches should show their own weight at the top of a fresh slip."""
    slip = page.locator("#card")
    original_size = page.viewport_size
    for weight, size in ((65, original_size), (66, {"width": 390, "height": 844})):
        page.set_viewport_size(size)
        # In manual mode the next update is ours. Let the browser apply the resize first.
        page.evaluate("() => new Promise(requestAnimationFrame)")
        page.evaluate("""weight => {
          const {bus, game, ui} = __fida;
          const fish = {kind: 'fish', id: 'giant', lengthCm: 163.2,
                        weightKg: weight, q: 92, rarity: 4};
          bus.emit('landed', fish);
          for (let i = 0; i < 72; i++) game.reveal.update(1 / 30, null);
          ui.toast('称重完成');
          ui.update(1 / 30);
        }""", weight)
        slip.wait_for(state="visible")
        assert slip.locator(".kg-roll").inner_text() == f"{weight:.2f}"
        assert slip.evaluate("(card) => card.scrollTop") == 0
        slip.evaluate("card => Promise.all(card.getAnimations().map(a => a.finished))")
        notice = page.locator("#toasts").bounding_box()
        card = slip.bounding_box()
        assert notice and card and notice["width"] > 0, (notice, card)
        assert notice["x"] == 16, (notice, card)
        if size["width"] > size["height"]:
            assert notice["x"] + notice["width"] <= card["x"], (notice, card)
        else:
            assert notice["y"] + notice["height"] <= card["y"], (notice, card)
        slip.evaluate("(card) => { card.scrollTop = card.scrollHeight; }")
        slip.get_by_role("button", name="卖掉", exact=False).click()
        slip.wait_for(state="hidden")
        assert page.evaluate("__fida.game.state") == "play"
        page.evaluate("""() => {
          for (let i = 0; i < 40; i++) __fida.game.reveal.update(1 / 30, null);
        }""")
    page.set_viewport_size(original_size)


def check_reservoir_hint(page):
    """Keep the strike control visible after the reservoir teaching text retires."""
    steps = page.evaluate("""() => {
      const {bus, game, profile} = __fida;
      game.load('reservoir', 'tai');
      profile.hintSeen = {};
      const readHint = () => {
        bus.emit('hint', '');
        bus.emit('hint', 'taiWait');
        return [...document.querySelectorAll('#hint .step')].map(el => el.textContent);
      };
      const first = readHint();
      readHint();
      readHint();
      const practiced = readHint();
      game.load('ditch', 'tai');
      return {first, practiced, other: readHint()};
    }""")
    assert len(steps["first"]) == 2, steps
    assert steps["practiced"] == steps["first"][1:], steps
    assert steps["other"] == steps["first"], steps


def check_boot_recovery(browser, url):
    # Control the module response and worker registrations independently of the host cache.
    context = browser.new_context(service_workers="block")
    page = context.new_page()
    page.add_init_script("""{
      const root=new URL('./',location.href).href;
      const own=!location.search.includes('foreign');
      window.workerCalls={registered:0,lookups:[],updates:0,resets:0};
      sessionStorage.setItem('fida_sw_healed_v3','healing');
      Object.defineProperty(navigator,'serviceWorker',{value:{
        register:async()=>{workerCalls.registered++; return {};},
        getRegistrations:async()=>{workerCalls.resets++; return [];},
        getRegistration:async scope=>{
          workerCalls.lookups.push(scope);
          return {scope:root,active:{scriptURL:root+(own?'sw_slimshi.js':'other.js')},
                  update:async()=>{workerCalls.updates++}};
        }
      }});
    }""")
    page.route("**/main_slimshi.js", lambda route: route.fulfill(status=503, body=""))
    for query, updates in [("own", 1), ("foreign", 0)]:
        page.goto(url.rstrip("/") + "/?" + query)
        page.wait_for_function("workerCalls.registered===1 && workerCalls.lookups.length===1 && document.querySelector('[data-boot-skip-slimshi]')")
        calls = page.evaluate("workerCalls")
        assert calls == {"registered": 1, "lookups": [url.rstrip("/") + "/"], "updates": updates, "resets": 0}, calls
    context.close()


def run(url, channel):
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=channel)
        check_boot_recovery(browser, url)
        page = browser.new_page(service_workers="block", viewport={"width": 960, "height": 540})
        page.set_default_timeout(60000)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.route("**/api/**", lambda route: route.fulfill(status=404, json={"error": "none"}))
        guide_requests = []
        def serve_guide(route):
            guide_requests.append(route.request.url)
            if len(guide_requests) == 1:
                route.fulfill(status=503, body="")
            elif len(guide_requests) == 2:
                route.fulfill(content_type="text/javascript", body=(
                    "export function createDexGuide() { throw new Error('init failed'); }"))
            else:
                route.continue_()

        page.route("**/dexguide_slimshi.js*", serve_guide)
        page.goto(url.rstrip("/") + "/?manual&q=low", wait_until="domcontentloaded")
        page.wait_for_function(
            "() => Boolean(window.__fida?.social && __fida.meta?.__live)",
            polling=100,
        )
        assert not guide_requests
        page.evaluate("__fida.step(3)")
        for _ in range(2):
            page.evaluate("__fida.ui.dex()")
            page.locator(".dex-grid").wait_for(state="visible")
            page.evaluate("__fida.ui.closeModals()")
        page.evaluate("__fida.ui.dex()")
        page.wait_for_function("document.querySelector('.dg-workspace, .dg-gallery, .dg-detail, #dexguide')")
        assert len(guide_requests) == 3, guide_requests
        page.evaluate("__fida.ui.closeModals()")

        counts = page.evaluate("""() => {
          let closed = 0;
          const open = () => __fida.ui.modal(() => {}, {onClose: () => closed++});
          for (let i=0; i<20; i++) { const close=open(); close(); close(); }
          const esc = () => window.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape'}));
          esc(); const initial = closed;
          open(); open(); esc(); const nested = [closed, __fida.game.paused];
          esc(); return [initial, nested, closed, __fida.game.paused];
        }""")
        assert counts == [20, [21, True], 22, False], counts

        survived = page.evaluate("""async () => {
          const f=__fida;
          f.game.paused=true;
          const close=f.ui.modal(p=>p.append(document.createTextNode('Tournament journal')));
          f.meta.update(0.5);
          await new Promise(resolve=>setTimeout(resolve,60));
          const visible=!!document.querySelector('#ui .modal');
          close(); const paused=f.game.paused; f.game.paused=false;
          return [visible,paused];
        }""")
        assert survived == [True, True], survived

        result = page.evaluate("""async () => {
          const f=__fida, s=f.social, originalFetch=window.fetch;
          const pending=[], releases=[], keeps=[];
          const response=body=>new Response(JSON.stringify(body), {status:200});
          window.fetch=(url,...args)=>{
            const path=new URL(url,location.href).pathname;
            if(path.endsWith('/api/pond')) return new Promise(resolve=>pending.push(resolve));
            if(path.endsWith('/api/keep')) return new Promise(resolve=>keeps.push(resolve));
            if(path.endsWith('/api/release')) {
              const id=JSON.parse(args[0].body).fish;
              return new Promise(resolve=>releases.push({id,resolve}));
            }
            return originalFetch(url,...args);
          };
          const wait=async (check)=>{
            const until=performance.now()+8000;
            while(!check()) {
              if(performance.now()>until) throw Error('Timed out waiting for local test request');
              await new Promise(resolve=>setTimeout(resolve,10));
            }
          };
          const queue=()=>JSON.parse(localStorage.getItem('fida_pending_sync_slimshi')||'[]');
          try {
            s.online=true; s.user={id:71,name:'test-one'};
            f.profile.aquarium=[];
            const older=s.refreshOwnerPond(); await wait(()=>pending.length===1);
            const fish={kind:'fish',id:'carp',weightKg:1.1,pondId:42,serverCatch:142};
            f.profile.aquarium.push(fish);
            const newer=s.refreshOwnerPond(); await wait(()=>pending.length===2);
            pending[1](response({fish:[{id:42,catchId:142,species:'carp',kg:1.1}]})); await newer;
            pending[0](response({fish:[]})); await older;
            const stale=f.profile.aquarium.length;
            const beforeSwitch=s.refreshOwnerPond(); await wait(()=>pending.length===3);
            s.user={id:72,name:'test-two'};
            pending[2](new Response('{"error":"expired"}', {status:401})); await beforeSwitch;
            if (s.user?.id !== 72) throw Error('Expired response signed out the new player');
            const switched=f.profile.aquarium.length;

            s.user={id:71,name:'test-one'};
            // The release control removes the fish and queues the request in the same turn.
            f.profile.aquarium.splice(f.profile.aquarium.indexOf(fish), 1);
            s.releasePondFish(fish);
            await wait(()=>releases.length===1);
            __fida.bus.emit('profile-sync-requested');
            s.releasePondFish({pondId:43});
            const journal=queue().filter(i=>i.kind==='release').map(i=>[i.body.fish,i.ownerUid]);
            releases[0].resolve(response({ok:true}));
            await wait(()=>releases.length===2);
            releases[1].resolve(response({ok:true}));
            await wait(()=>!queue().some(i=>i.kind==='release'));
            const unsynced={kind:'fish',id:'carp',weightKg:1,serverCatch:144};
            f.profile.aquarium.push(unsynced);
            const {bus}=await import('./js_slimshi/core_slimshi.js');
            bus.emit('profile-sync-requested');
            await wait(()=>keeps.length===1);
            f.profile.aquarium.splice(f.profile.aquarium.indexOf(unsynced),1);
            const set=Storage.prototype.setItem;
            let blockWrites=true, recovered=false, acknowledged=false;
            Storage.prototype.setItem=function(k,v){
              if(k==='fida_pending_sync_slimshi') {
                if(blockWrites) throw new DOMException('Busy','QuotaExceededError');
                if(JSON.parse(v).some(i=>i.kind==='release' && i.body.fish===44)) recovered=true;
                else if(recovered) acknowledged=true;
              }
              return set.call(this,k,v);
            };
            try {
              keeps[0](response({fish:44}));
              await wait(() => releases.some(request => request.id === 44));
              blockWrites = false;
              releases.find(request => request.id === 44).resolve(response({ok: true}));
              await wait(()=>acknowledged && !queue().some(i=>i.kind==='release'));
            } finally { Storage.prototype.setItem=set; }
            f.profile.cloudUid=71; f.profile.cloudAccount='test-one';
            s.online=false; s.user=null;
            s.releasePondFish({pondId:45});
            const offline=queue().find(i=>i.kind==='release' && i.body.fish===45);
            return [stale,switched,journal,releases.map(r=>r.id),offline?.ownerUid];
          } finally {window.fetch=originalFetch;}
        }""")
        assert result == [1, 1, [[42, 71], [43, 71]], [42, 43, 44], 71], result

        image_requests = []
        def serve_texture(route):
            image_requests.append(route.request.url)
            if len(image_requests) == 1:
                route.fulfill(status=503, body="")
            else:
                route.fulfill(content_type="image/svg+xml",
                              body='<svg xmlns="http://www.w3.org/2000/svg" width="8" height="4"/>')
        page.route("**/regression_retry_slimshi.jpg", serve_texture)
        dimensions = page.evaluate("""async () => {
          const m=await import('./js_slimshi/customtex_slimshi.js');
          const tex=m.customNormalTex('regression_retry_slimshi.jpg',{repeat:[2,1]});
          const rec=m.customTexRecord('regression_retry_slimshi.jpg',{srgb:false});
          const until=performance.now()+8000;
          while(!rec.loaded&&!rec.failed&&performance.now()<until)
            await new Promise(resolve=>setTimeout(resolve,10));
          return [rec.loaded,tex.image?.width,tex.image?.height,tex.source===rec.tex.source];
        }""")
        assert len(image_requests) == 2 and dimensions == [True, 8, 4, True], dimensions
        check_motion(page)
        check_weigh_slip(page)
        kitchen_files = []
        page.on("request", lambda request: kitchen_files.append(request.url)
                if "/assets_slimshi/cook_slimshi/" in request.url else None)
        page.evaluate("for(let i=0;i<150;i++) __fida.game.cook.update(0.05)")
        assert not kitchen_files
        assert not page.evaluate("performance.getEntriesByType('resource').some(e=>e.name.includes('/assets_slimshi/cook_slimshi/'))")
        page.evaluate("""() => {
          const g=__fida.game, fish={id:'crucian',kind:'fish',lengthCm:32,weightKg:1.1,q:70};
          g.startCook(fish); g.closeCook(); g.startCook({...fish});
        }""")
        page.wait_for_function("__fida.game.cook.state==='choose' && __fida.game.cook.pass.enabled")
        page.evaluate("__fida.game.chooseCook('siji'); __fida.step(4)")
        assert page.evaluate("__fida.game.cook.state==='cook' && !!__fida.game.cook.station && !!__fida.game.cook.dish")
        assert kitchen_files
        page.evaluate("__fida.game.closeCook()")
        assert page.evaluate("__fida.game.state==='play' && !__fida.game.cook.pass.enabled")
        check_reservoir_hint(page)
        assert not errors, errors
        browser.close()
        print("PASS scoped boot recovery, optional-feature recovery, modal stack, pond ordering, release replay, texture recovery, 30/60/120 Hz fly cast and landing, on-demand kitchen and return to play")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://127.0.0.1:8812")
    parser.add_argument("--channel", help="Installed Chromium channel, for example chrome")
    args = parser.parse_args()
    run(args.url, args.channel)
