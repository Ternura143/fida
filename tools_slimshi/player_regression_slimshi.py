"""Exercise player-facing races in a fresh Playwright context against a local Fida web server."""
import argparse
from playwright.sync_api import sync_playwright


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
        page.evaluate("__fida.ui.go('stream', 'fly')")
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
        assert not errors, errors
        browser.close()
        print("PASS scoped boot recovery, optional-feature recovery, modal stack, pond ordering, release replay, texture recovery, on-demand kitchen and return to play")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://127.0.0.1:8812")
    parser.add_argument("--channel", help="Installed Chromium channel, for example chrome")
    args = parser.parse_args()
    run(args.url, args.channel)
