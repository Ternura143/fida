  bus.on('cook-ready', (c) => {
    const zh = profile.settings.lang === 'zh';
    const sp = SPECIES[c.id];
    const fishZh = sp ? sp.zh : '', fishEn = sp ? sp.en : '';
    hud.classList.add('cooking');
    cookUi.className = 'pick';
    cookUi.innerHTML = '';
    // a dish is chosen, not a kitchen: each kitchen lists only what it makes of this catch
    const start = (k, d) => {
      sfx.thud(); cookUi.className = 'cooking'; cookUi.innerHTML = '';
      put(cookUi, h('div', { class: 'now' }, dishName(d, c, zh ? 'zh' : 'en', fishZh, fishEn), h('span', { class: 'by' }, zh ? k.zh : k.en), h('span', { class: 'st' }, '★'.repeat(k.stars))), h('div', { class: 'step' }, ''));
      game.chooseCook(k.key, d.id);
    };
    put(cookUi,
      h('div', { class: 'ttl' }, zh ? '送去哪家，做成什么？' : 'Which kitchen, which dish?'),
      h('div', { class: 'cards' }, COOKS.map((k, i) => {
        const list = game.cook.dishesFor(c, k.key);
        return h('div', { class: `ck ${k.stars >= 5 ? 'five' : ''} ${list.length ? '' : 'none'}`, style: { animationDelay: `${i * 70}ms` } },
          h('b', {}, zh ? k.zh : k.en),
          h('span', { class: 'st' }, '★'.repeat(k.stars) + (k.stars >= 5 ? (zh ? ' 好评' : ' review') : '')),
          h('p', {}, zh ? k.noteZh : k.noteEn),
          list.length
            ? h('div', { class: 'dishes' }, list.map((d) => h('button', { class: 'dish', title: (zh ? d.stepsZh : d.stepsEn).join(' → '), onclick: () => start(k, d) },
                h('span', { class: 'dn' }, dishName(d, c, zh ? 'zh' : 'en', fishZh, fishEn)),
                h('small', {}, (zh ? d.stepsZh : d.stepsEn).slice(0, 3).join(' · ')))))
            : h('p', { class: 'nodish' }, zh ? '这家不做这个' : 'Not on their menu'));
      })),
      h('button', { class: 'btn ghost back', onclick: () => { cookUi.className = 'hidden'; hud.classList.remove('cooking'); game.closeCook(); } }, zh ? '算了，放回鱼护' : 'Never mind'));
  });
  // the step the cook is on, under the dish's name
  bus.on('cook-step', (s) => {
    const el = cookUi.querySelector('.step');
    if (!el) return;
    const zh = profile.settings.lang === 'zh';
    el.textContent = `${s.i + 1}/${s.n}  ${zh ? s.zh : s.en}`;
    el.classList.remove('in'); void el.offsetWidth; el.classList.add('in');
  });
