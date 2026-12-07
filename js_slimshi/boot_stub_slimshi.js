const ui = document.getElementById('ui');

if (typeof window !== 'undefined') window.__fidaBootPhase = 'stub-ready';

if (ui && !ui.querySelector('[data-boot-stub-slimshi]')) {
  const style = document.createElement('style');
  style.textContent = `
    [data-boot-stub-slimshi]{
      position:fixed;
      inset:0;
      display:flex;
      align-items:center;
      justify-content:center;
      padding:24px;
      background:radial-gradient(circle at 50% 35%,rgba(16,39,45,.92),rgba(7,15,17,.98));
      color:#e7e4d7;
      font:600 14px/1.6 system-ui,-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;
      letter-spacing:.02em;
      text-align:center;
      pointer-events:none;
      z-index:5;
    }
    [data-boot-stub-slimshi] small{
      display:block;
      margin-top:10px;
      font-size:12px;
      font-weight:500;
      color:rgba(231,228,215,.72);
    }
  `;
  document.head.append(style);
  const boot = document.createElement('div');
  boot.setAttribute('data-boot-stub-slimshi', '');
  boot.innerHTML = '正在预热钓场与渔具细节...<small>Preparing the swim, tackle, and shaders...</small>';
  ui.append(boot);
}

const kick = () => {
  if (typeof window !== 'undefined') window.__fidaBootPhase = 'stub-import-main';
  import('./main_slimshi.js').catch((err) => {
    console.error(err);
    if (ui) {
      ui.innerHTML = '<div data-boot-stub-slimshi>启动失败，请刷新重试。<small>Boot failed. Please refresh and try again.</small></div>';
    }
  });
};

setTimeout(kick, 0);
