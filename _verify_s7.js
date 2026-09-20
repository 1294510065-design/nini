/* 外网验证：走客户同款路径 http://23.149.28.59:9876
 * 覆盖：① 图片意图选择窗 ② 新手引导 ③ 元数据解析页（CSS 变量修复 + 本机记录）
 * 只用本地 /api/nai-metadata（不碰出图接口，零扣费）
 * 跑法：NODE_PATH=<node_modules> node.exe _verify_s7.js
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright-core');

const CHROME = 'C:/Users/hztzw/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';
const SAMPLE = 'D:/AA赚钱项目/妮妮绘图/_test_nai_sample.png';
const BASE = 'http://23.149.28.59:9876';
const EXPECT_VER = '20260916-0352';

const out = [];
function check(name, ok, extra) {
  out.push({ name, ok: !!ok });
  console.log((ok ? '  [PASS] ' : '  [FAIL] ') + name + (extra !== undefined ? '  ' + extra : ''));
}

(async () => {
  const b64 = fs.readFileSync(SAMPLE).toString('base64');
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-proxy-server'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('dialog', d => d.accept());

  await page.addInitScript(() => {
    window.__vm = null; let v;
    Object.defineProperty(window, 'Vue', {
      configurable: true, get() { return v; },
      set(val) {
        v = val;
        if (!val || !val.createApp || val.__vmPatched) return;
        val.__vmPatched = true;
        const c = val.createApp;
        val.createApp = function (...a) {
          const app = c.apply(this, a); const m = app.mount;
          app.mount = function (...b) { const r = m.apply(this, b); window.__vm = r; return r; };
          return app;
        };
      }
    });
  });

  console.log('打开 ' + BASE + ' ...');
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => !!window.__vm, { timeout: 30000 });

  // ── 版本 ──
  const scripts = await page.evaluate(() => Array.from(document.querySelectorAll('script[src]')).map(s => s.getAttribute('src')));
  check('index.html 里 app.js 版本号 = ' + EXPECT_VER, scripts.some(s => s.indexOf('app.js?v=' + EXPECT_VER) >= 0), JSON.stringify(scripts.filter(s => /app\.js/.test(s))));
  const jsHead = await page.evaluate(async () => {
    const r = await fetch(document.querySelector('script[src*="app.js"]').getAttribute('src'));
    const t = await r.text();
    return { status: r.status, len: t.length, obfuscated: t.indexOf('_0x') >= 0 };
  });
  check('新版 app.js 可达且为混淆产物', jsHead.status === 200 && jsHead.len > 200000 && jsHead.obfuscated, JSON.stringify(jsHead));

  await page.evaluate(() => { const v = window.__vm; v.isLoggedIn = true; v.currentTab = 'draw'; v.activePromptTab = 'prompt'; });
  await page.waitForTimeout(1200);   // 等 /api/pricing

  // ── 0. 模型默认值 + 单价透传 ──
  console.log('\n⓪ 默认模型与单价（计费库透传）');
  const m = await page.evaluate(() => {
    const v = window.__vm;
    const sel = document.getElementById('modelSelect');
    return {
      model: v.drawParams.model,
      isV5: v.isV5,
      selText: sel ? sel.selectedOptions[0].textContent : '',
      opts: sel ? Array.from(sel.options).map(o => o.textContent) : [],
      badge: (document.querySelector('.model-cost-badge') || {}).innerText || '',
      v5Base: v.pricing.v5.base,
      nvBase: v.pricing.non_v5.base_free
    };
  });
  check('线上默认模型 = Nai 4.5 完整版', m.model === 'nai-diffusion-4-5-full' && m.isV5 === false, m.model);
  check('下拉 8 个模型且每个都带「X 点/张」',
    m.opts.length === 8 && m.opts.every(t => /· \d+ 点\/张$/.test(t)), 'n=' + m.opts.length);
  check('V5 档单价 = 后端 v5.base，非 V5 档 = 后端 base_free',
    m.opts.filter(t => /Nai 5/.test(t)).every(t => t.indexOf(m.v5Base + ' 点/张') >= 0) &&
    m.opts.filter(t => /Nai 5/.test(t) === false).every(t => t.indexOf(m.nvBase + ' 点/张') >= 0),
    'v5=' + m.v5Base + ' nv=' + m.nvBase);
  check('标签右侧计费徽章显示当前单价', m.badge.indexOf(m.nvBase + ' 点 / 张') >= 0, m.badge.replace(/\s+/g, ' '));

  const costAlign = await page.evaluate(async () => {
    const v = window.__vm; const d = v.drawParams;
    const base = v.pricing.non_v5.base_free, img = v.pricing.addons.img2img;
    const v5b = v.pricing.v5.base;
    d.vibeRefs = []; d.preciseImage = null; d.img2imgImage = null; d.characterRefs = [];
    d.model = 'nai-diffusion-4-5-full'; d.width = 832; d.height = 1216; d.steps = 23;
    await new Promise(r => setTimeout(r, 120));
    const nvPlain = v.estimatedCost;
    d.img2imgImage = 'data:image/png;base64,x';
    await new Promise(r => setTimeout(r, 120));
    const nvI2i = v.estimatedCost;
    d.img2imgImage = null; d.model = 'nai-diffusion-5-full';
    await new Promise(r => setTimeout(r, 120));
    const v5Plain = v.estimatedCost;
    d.img2imgImage = 'data:image/png;base64,x';
    await new Promise(r => setTimeout(r, 120));
    const v5I2i = v.estimatedCost;
    d.img2imgImage = null; d.model = 'nai-diffusion-4-5-full';
    d.vibeRefs = [{ image: 'x', enabled: true, cacheHit: true, tensor: null, strength: 0.6, extraction: 1.0 }];
    await new Promise(r => setTimeout(r, 120));
    const vibeHit = v.estimatedCost;
    d.vibeRefs = [];
    return { nvPlain, nvI2i, v5Plain, v5I2i, vibeHit, base, img, v5b, vibeHitAddon: v.pricing.addons.vibe_hit };
  });
  check('4.5 常规图按非 V5 档计费', costAlign.nvPlain === costAlign.base, String(costAlign.nvPlain));
  check('4.5 + 图生图 追加 img2img 费', costAlign.nvI2i === costAlign.base + costAlign.img, String(costAlign.nvI2i));
  check('★ V5 按 v5.base 且不叠加附加费（与后端早返回一致）',
    costAlign.v5Plain === costAlign.v5b && costAlign.v5I2i === costAlign.v5b,
    'v5=' + costAlign.v5Plain + ' v5+i2i=' + costAlign.v5I2i + ' 期望 ' + costAlign.v5b);
  check('★ 氛围参考命中只加「包干」+1 点',
    costAlign.vibeHit === costAlign.base + costAlign.vibeHitAddon, String(costAlign.vibeHit));

  // ── ① 图片意图选择窗 ──
  console.log('\n① 图片意图选择窗（先切到 V5 验证封锁）');
  await page.evaluate(() => { window.__vm.drawParams.model = 'nai-diffusion-5-full'; });
  await page.waitForTimeout(200);
  await page.evaluate((b64) => {
    const bin = atob(b64); const a = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    const dt = new DataTransfer();
    dt.items.add(new File([a], 'prod.png', { type: 'image/png' }));
    window.__dt = dt;
    document.querySelectorAll('.textarea-container')[1]
      .dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, b64);
  await page.waitForTimeout(250);
  check('拖入提示词框有高亮反馈', await page.evaluate(() =>
    document.querySelectorAll('.textarea-container')[1].classList.contains('prompt-drop-active')));
  await page.evaluate(() => {
    document.querySelectorAll('.textarea-container')[1]
      .dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: window.__dt }));
  });
  await page.waitForTimeout(2200);
  const st = await page.evaluate(() => {
    const v = window.__vm;
    const btns = Array.from(document.querySelectorAll('.imgintent-btn'));
    return {
      visible: v.imageIntent.visible,
      metaCode: v.imageIntent.meta ? v.imageIntent.meta.code : null,
      chars: (v.imageIntent.meta && v.imageIntent.meta.data.characters || []).length,
      disabled: btns.filter(b => b.disabled).length,
      btnCount: btns.length,
      rawAttrLeak: btns.some(b => b.getAttribute(':disabled') !== null || b.getAttribute('@click') !== null)
    };
  });
  check('弹窗打开 + 元数据解析成功 + 解析出 2 个角色',
    st.visible === true && st.metaCode === 0 && st.chars === 2, JSON.stringify(st));
  check('V5 下氛围转移/角色参考按钮禁用', st.btnCount === 3 && st.disabled === 2 && st.rawAttrLeak === false, JSON.stringify(st));
  const i2i = await page.evaluate(async () => {
    window.__vm.drawParams.model = 'nai-diffusion-4-5-full';
    await new Promise(r => setTimeout(r, 150));
    window.__vm.drawParams.img2imgImage = null;
    document.querySelectorAll('.imgintent-btn')[0].click();
    await new Promise(r => setTimeout(r, 250));
    return { set: !!window.__vm.drawParams.img2imgImage, closed: !window.__vm.imageIntent.visible };
  });
  check('真点 Image2Image 生效', i2i.set === true && i2i.closed === true, JSON.stringify(i2i));

  // ── ② 新手引导 ──
  console.log('\n② 空状态新手引导');
  await page.evaluate(() => { const v = window.__vm; v.currentTab = 'draw'; v.currentImage = null; });
  await page.waitForTimeout(400);
  const ob = await page.evaluate(() => ({
    steps: document.querySelectorAll('.ob-step').length,
    tip: !!document.querySelector('.ob-tip'),
    kbd: document.querySelectorAll('.ob-tip-body kbd').length,
    btn: !!document.querySelector('.ob-btn'),
    old: document.body.innerText.indexOf('暂无生成的 NovelAI 二次元艺术画作') >= 0
  }));
  check('三步引导 + 拖图提示块都在', ob.steps === 3 && ob.tip === true && ob.kbd === 2, JSON.stringify(ob));
  check('旧占位文案已下线', ob.old === false);
  await page.click('.ob-btn');
  await page.waitForTimeout(400);
  check('引导按钮可跳元数据解析页', await page.evaluate(() => window.__vm.currentTab === 'metadata'));

  // ── ③ 元数据解析页 ──
  console.log('\n③ 元数据解析页（CSS 变量修复 + 本机记录）');
  const cssFix = await page.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    const dz = document.querySelector('.metadata-dropzone');
    return {
      primaryRgb: root.getPropertyValue('--color-primary-rgb').trim(),
      secondaryRgb: root.getPropertyValue('--color-secondary-rgb').trim(),
      fontMono: root.getPropertyValue('--font-mono').trim(),
      dzBg: getComputedStyle(dz).backgroundImage.slice(0, 40),
      beforeBg: getComputedStyle(dz, '::before').backgroundImage.slice(0, 40),
      cols: getComputedStyle(document.querySelector('.meta-layout')).gridTemplateColumns
    };
  });
  check('--color-primary-rgb / --color-secondary-rgb 已定义',
    cssFix.primaryRgb.length > 0 && cssFix.secondaryRgb.length > 0, cssFix.primaryRgb + ' | ' + cssFix.secondaryRgb);
  check('--font-mono 已定义', cssFix.fontMono.indexOf('monospace') >= 0);
  check('落区渐变底 / hover 光晕恢复', cssFix.dzBg.indexOf('gradient') >= 0 && cssFix.beforeBg.indexOf('gradient') >= 0, cssFix.dzBg);
  check('页面为双栏布局', cssFix.cols.split(' ').length === 2, cssFix.cols);
  check('右栏初始为空状态', await page.evaluate(() => !!document.querySelector('.meta-side-empty')));

  await page.evaluate((b64) => {
    const bin = atob(b64); const a = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    const dt = new DataTransfer();
    dt.items.add(new File([a], 'prod.png', { type: 'image/png' }));
    document.querySelector('.metadata-dropzone')
      .dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, b64);
  await page.waitForTimeout(2600);

  const mp = await page.evaluate(async () => {
    const open = indexedDB.open('NiniDrawHistoryDB');
    const stores = await new Promise(res => {
      open.onsuccess = () => { const d = open.result; res(Array.from(d.objectStoreNames)); d.close(); };
      open.onerror = () => res([]);
    });
    const el = document.querySelector('.meta-rec-item');
    const img = el ? el.querySelector('.meta-rec-thumb img') : null;
    return {
      card: !!document.querySelector('.parsed-details-card'),
      charItems: document.querySelectorAll('.meta-char-item').length,
      metaCols: document.querySelectorAll('.meta-grid .meta-col').length,
      items: document.querySelectorAll('.meta-rec-item').length,
      thumb: img ? img.src.slice(0, 22) : null,
      thumbLen: img ? img.src.length : 0,
      stores: stores,
      lsKeys: Object.keys(localStorage).filter(k => /metadata|parse/i.test(k)).length,
      previewH: Math.round(document.querySelector('.metadata-img-preview').getBoundingClientRect().height)
    };
  });
  check('结果卡渲染 + 角色 2 条 + Settings 10 项',
    mp.card && mp.charItems === 2 && mp.metaCols === 10, JSON.stringify({ c: mp.card, ch: mp.charItems, cols: mp.metaCols }));
  check('预览列不再被拉伸（h < 400）', mp.previewH > 0 && mp.previewH < 400, 'h=' + mp.previewH);
  check('右栏自动新增 1 条本机记录', mp.items === 1, 'items=' + mp.items);
  check('记录写进 IndexedDB 的 metadataRecords，不写 localStorage',
    mp.stores.indexOf('metadataRecords') >= 0 && mp.lsKeys === 0, JSON.stringify(mp.stores));
  check('缩略图是压缩小图', !!mp.thumb && mp.thumb.indexOf('data:image/jpeg') === 0 && mp.thumbLen < 40000, 'len=' + mp.thumbLen);

  const replay = await page.evaluate(async () => {
    const v = window.__vm;
    v.parsedMetadata = null; v.metadataPreviewUrl = null;
    await new Promise(r => setTimeout(r, 150));
    const cleared = !document.querySelector('.parsed-details-card');
    document.querySelector('.meta-rec-item').click();
    await new Promise(r => setTimeout(r, 250));
    return { cleared, back: !!document.querySelector('.parsed-details-card') };
  });
  check('点记录能回看解析结果', replay.cleared && replay.back, JSON.stringify(replay));

  const exp = await page.evaluate(async () => {
    document.querySelector('.parsed-card-header .btn-primary').click();
    await new Promise(r => setTimeout(r, 300));
    const v = window.__vm;
    return { tab: v.currentTab, seed: v.drawParams.seed, model: v.drawParams.model, chars: v.drawParams.characterRefs.length, size: v.sizePreset };
  });
  check('「导入到创作台」落地（角色 + 种子 + 模型 + 尺寸）',
    exp.tab === 'draw' && exp.seed === 1234567890 && exp.model === 'nai-diffusion-4-5-full' && exp.chars === 2 && exp.size === '832x1216',
    JSON.stringify(exp));

  const del = await page.evaluate(async () => {
    const v = window.__vm; v.currentTab = 'metadata';
    document.querySelector('.meta-rec-del').click();
    await new Promise(r => setTimeout(r, 500));
    return { items: document.querySelectorAll('.meta-rec-item').length, empty: !!document.querySelector('.meta-side-empty') };
  });
  check('删除记录可用', del.items === 0 && del.empty === true, JSON.stringify(del));

  console.log('\n④ 安全性');
  const noGen = errors.filter(e => /novelai\/generate|banana/i.test(e));
  check('未触发任何出图请求', noGen.length === 0, noGen.join(' | '));
  const real = errors.filter(e => !/404|Failed to load resource|net::ERR/i.test(e));
  check('外网无 JS 运行时报错', real.length === 0, real.slice(0, 5).join(' | '));

  await page.evaluate((b64) => {
    const v = window.__vm; v.currentTab = 'metadata';
    const bin = atob(b64); const a = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    const dt = new DataTransfer();
    dt.items.add(new File([a], 'shot.png', { type: 'image/png' }));
    document.querySelector('.metadata-dropzone')
      .dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, b64);
  await page.waitForTimeout(2300);
  await page.screenshot({ path: path.join(__dirname, '_verify_s7.png') });
  console.log('截图: _verify_s7.png');

  const pass = out.filter(r => r.ok).length;
  console.log('\n════════════════════════════════════════');
  console.log('  外网验证 ' + out.length + ' 项，通过 ' + pass + ' 项，失败 ' + (out.length - pass) + ' 项');
  console.log('════════════════════════════════════════');
  out.filter(r => !r.ok).forEach(r => console.log('  ✗ ' + r.name));

  await browser.close();
  process.exit(out.length === pass ? 0 : 1);
})().catch(e => { console.error('验证脚本异常:', e); process.exit(2); });
