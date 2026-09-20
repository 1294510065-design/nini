/* 模型默认值 + 单价透传 + 估算口径对齐后端 端到端自测
 * 跑法：NODE_PATH=<node_modules> node.exe _test_model_cost.js
 */
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { chromium } = require('playwright-core');

const DIR = __dirname;
const CHROME = 'C:/Users/hztzw/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';
const PY = 'D:/AA赚钱项目/nai2openai_enterprise/.venv/Scripts/python.exe';
const BASE = 'http://127.0.0.1:9876';

const results = [];
function check(name, ok, extra) {
  results.push({ name, ok: !!ok, extra: extra === undefined ? '' : String(extra) });
  console.log((ok ? '  [PASS] ' : '  [FAIL] ') + name + (extra !== undefined ? '  ' + extra : ''));
}

(async () => {
  const srv = spawn(PY, ['server.py'], { cwd: DIR, stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 2600));

  const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-proxy-server'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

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

  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.__vm, { timeout: 20000 });
  await page.evaluate(() => { const v = window.__vm; v.isLoggedIn = true; v.currentTab = 'draw'; });
  await page.waitForTimeout(1200);   // 等 /api/pricing 回来

  console.log('\n── A. 默认模型 = Nai 4.5 完整版 ──');
  const def = await page.evaluate(() => {
    const v = window.__vm;
    return {
      model: v.drawParams.model,
      isV5: v.isV5,
      selectedText: (document.querySelector('.form-group select') || {}).selectedOptions ? document.querySelector('.form-group select').selectedOptions[0].textContent : '',
      firstOption: document.querySelector('.form-group select option').textContent
    };
  });
  check('默认模型 = nai-diffusion-4-5-full', def.model === 'nai-diffusion-4-5-full', def.model);
  check('默认不是 V5（相应放开 Vibe/角色参考）', def.isV5 === false, String(def.isV5));
  check('下拉默认显示含单价', /Nai 4\.5 完整版 · \d+ 点\/张/.test(def.selectedText), def.selectedText);
  check('下拉首项仍是 Nai 5 完整版（只改默认选中）', /Nai 5 完整版/.test(def.firstOption), def.firstOption);

  console.log('\n── B. 单价全部来自 /api/pricing 透传 ──');
  const price = await page.evaluate(() => {
    const v = window.__vm;
    return {
      pricingV5Base: v.pricing.v5.base,
      pricingNvBase: v.pricing.non_v5.base_free,
      opts: Array.from(document.querySelectorAll('#modelSelect option')).map(o => ({ v: o.value, t: o.textContent })),
      badge: (document.querySelector('.model-cost-badge') || {}).innerText || '',
      badgeIsV5: document.querySelector('.model-cost-badge').classList.contains('is-v5')
    };
  });
  check('定价表已从后端拉到（v5.base 不是兜底 6）', price.pricingV5Base > 0 && price.pricingNvBase > 0,
    'v5.base=' + price.pricingV5Base + ' non_v5.base_free=' + price.pricingNvBase);
  check('下拉共 8 个模型且每个都带「X 点/张」',
    price.opts.length === 8 && price.opts.every(o => /· \d+ 点\/张$/.test(o.t)), 'n=' + price.opts.length);
  const v5opts = price.opts.filter(o => o.v.indexOf('nai-diffusion-5') === 0);
  const nvopts = price.opts.filter(o => o.v.indexOf('nai-diffusion-5') !== 0);
  check('V5 选项单价 = pricing.v5.base',
    v5opts.every(o => o.t.indexOf(price.pricingV5Base + ' 点/张') >= 0), v5opts[0] ? v5opts[0].t : '');
  check('非 V5 选项单价 = pricing.non_v5.base_free',
    nvopts.every(o => o.t.indexOf(price.pricingNvBase + ' 点/张') >= 0), nvopts.map(o => o.t).join(' | '));
  check('标签右侧徽章显示当前模型单价', price.badge.indexOf(price.pricingNvBase + ' 点 / 张') >= 0 && price.badgeIsV5 === false, price.badge);

  const badgeSwitch = await page.evaluate(async () => {
    const v = window.__vm;
    v.drawParams.model = 'nai-diffusion-5-full';
    await new Promise(r => setTimeout(r, 200));
    const b = document.querySelector('.model-cost-badge');
    const v5 = { text: b.innerText, red: b.classList.contains('is-v5') };
    v.drawParams.model = 'nai-diffusion-4-5-full';
    await new Promise(r => setTimeout(r, 200));
    const b2 = document.querySelector('.model-cost-badge');
    return { v5, nv: { text: b2.innerText, red: b2.classList.contains('is-v5') } };
  });
  check('切到 V5 徽章变价并转红',
    badgeSwitch.v5.text.indexOf(price.pricingV5Base + ' 点 / 张') >= 0 && badgeSwitch.v5.red === true, JSON.stringify(badgeSwitch.v5));
  check('切回 4.5 徽章恢复低价绿色', badgeSwitch.nv.red === false, JSON.stringify(badgeSwitch.nv));

  console.log('\n── C. 估算口径对齐后端 calculate_cost_from_payload() ──');
  const calc = await page.evaluate((P) => {
    const v = window.__vm;
    const d = v.drawParams;
    const a = v.pricing.addons;
    const reset = () => {
      v.drawParams.model = 'nai-diffusion-4-5-full';
      d.width = 832; d.height = 1216; d.steps = 23;
      d.vibeRefs = []; d.preciseImage = null; d.img2imgImage = null; d.characterRefs = [];
    };
    const V = {
      mk: (o) => Object.assign({ image: 'data:image/png;base64,x', enabled: true, tensor: null, cacheHit: false, strength: 0.6, extraction: 1.0 }, o)
    };
    const cases = {};

    reset(); cases.base_45 = v.estimatedCost;

    reset(); d.model = 'nai-diffusion-5-full'; cases.base_v5 = v.estimatedCost;

    // V5 + 图生图：后端 V5 分支早返回，不加那 1 点
    reset(); d.model = 'nai-diffusion-5-full'; d.img2imgImage = 'data:image/png;base64,x';
    cases.v5_img2img = v.estimatedCost;

    // 4.5 + 图生图 = 1 + 1
    reset(); d.img2imgImage = 'data:image/png;base64,x'; cases.nv_img2img = v.estimatedCost;

    // 4.5 + 3 张 vibe 全部命中 → 命中「包干」+1（不是每张 +1）
    reset(); d.vibeRefs = [V.mk({ cacheHit: true }), V.mk({ cacheHit: true }), V.mk({ cacheHit: true })];
    cases.vibe_3hit = v.estimatedCost;

    // 4.5 + 1 命中 + 2 未命中 → 1 + 1 + 2×5
    reset(); d.vibeRefs = [V.mk({ cacheHit: true }), V.mk({}), V.mk({})];
    cases.vibe_1hit2miss = v.estimatedCost;

    // 4.5 + 2 未命中 → 1 + 10
    reset(); d.vibeRefs = [V.mk({}), V.mk({})]; cases.vibe_2miss = v.estimatedCost;

    // 4.5 + 角色参考 + 多角色（有内容）
    reset(); d.preciseImage = 'data:image/png;base64,x';
    d.characterRefs = [{ prompt: '1girl', negativePrompt: '', x: 0.5, y: 0.5 }];
    cases.precise_char = v.estimatedCost;

    // 多角色但正负向都空 → 后端不会下发 char_captions，不应计费
    reset(); d.characterRefs = [{ prompt: '  ', negativePrompt: '', x: 0.5, y: 0.5 }];
    cases.char_empty = v.estimatedCost;

    // 大图档：V5 / 非 V5
    reset(); d.width = 1536; d.height = 1024; cases.large_nv = v.estimatedCost;
    reset(); d.model = 'nai-diffusion-5-full'; d.width = 1536; d.height = 1024; cases.large_v5 = v.estimatedCost;

    // 超大图档
    reset(); d.width = 1536; d.height = 1536; cases.xlarge_nv = v.estimatedCost;

    // 步数超免费线（小尺寸但 40 步）→ 非 V5 走大图档 85
    reset(); d.steps = 40; cases.steps40_nv = v.estimatedCost;

    reset();
    return { cases, price: v.pricing };
  }, {});

  const C = calc.cases, pr = calc.price;
  check('4.5 常规图 = 非V5 保底价', C.base_45 === pr.non_v5.base_free, C.base_45 + ' vs ' + pr.non_v5.base_free);
  check('V5 常规图 = v5.base（后端可配）', C.base_v5 === pr.v5.base, C.base_v5 + ' vs ' + pr.v5.base);
  check('★ V5 + 图生图 不加附加费（后端 V5 分支早返回）', C.v5_img2img === pr.v5.base, C.v5_img2img + ' vs ' + pr.v5.base);
  check('4.5 + 图生图 = 保底 + img2img', C.nv_img2img === pr.non_v5.base_free + pr.addons.img2img, String(C.nv_img2img));
  check('★ 3 张 vibe 全命中只加「包干」+1 点', C.vibe_3hit === pr.non_v5.base_free + pr.addons.vibe_hit, C.vibe_3hit + ' vs ' + (pr.non_v5.base_free + pr.addons.vibe_hit));
  check('1 命中 + 2 未命中 = 保底 + 1 + 2×5', C.vibe_1hit2miss === pr.non_v5.base_free + pr.addons.vibe_hit + 2 * pr.addons.vibe_miss, String(C.vibe_1hit2miss));
  check('2 张未命中 = 保底 + 2×5', C.vibe_2miss === pr.non_v5.base_free + 2 * pr.addons.vibe_miss, String(C.vibe_2miss));
  check('角色参考 + 多角色 = 保底 + precise + multi',
    C.precise_char === pr.non_v5.base_free + pr.addons.precise_reference + pr.addons.multi_character, String(C.precise_char));
  check('★ 空角色不计多角色费', C.char_empty === pr.non_v5.base_free, String(C.char_empty));
  check('大图档（非 V5）= base_large', C.large_nv === pr.non_v5.base_large, String(C.large_nv));
  check('大图档（V5）= v5.large', C.large_v5 === pr.v5.large, String(C.large_v5));
  check('超大图档（非 V5）= base_xlarge', C.xlarge_nv === pr.non_v5.base_xlarge, String(C.xlarge_nv));
  check('小尺寸但 40 步 → 非 V5 落大图档', C.steps40_nv === pr.non_v5.base_large, String(C.steps40_nv));

  console.log('\n── D. 按钮上的「消耗」实时跟着走 ──');
  const btn = await page.evaluate(async () => {
    const v = window.__vm;
    const d = v.drawParams;
    d.model = 'nai-diffusion-4-5-full'; d.width = 832; d.height = 1216; d.steps = 23;
    d.vibeRefs = []; d.preciseImage = null; d.img2imgImage = null; d.characterRefs = [];
    d.vibeRefs = [{ image: 'data:image/png;base64,x', enabled: true, cacheHit: true, tensor: null, strength: 0.6, extraction: 1.0 }];
    await new Promise(r => setTimeout(r, 300));

    const diag = {
      btnGen: document.querySelectorAll('.btn-generate').length,
      genRight: document.querySelectorAll('.gen-right').length,
      tab: v.currentTab
    };
    const btnText = diag.btnGen ? document.querySelector('.btn-generate').innerText : '';
    const expect = v.pricing.non_v5.base_free + v.pricing.addons.vibe_hit;

    d.vibeRefs = [];
    v.batchMode = true; v.batchCount = 4;
    await new Promise(r => setTimeout(r, 300));
    const bat = diag.btnGen ? document.querySelector('.btn-generate').innerText : '';
    v.batchMode = false;
    return { btnText, expect, bat, base: v.pricing.non_v5.base_free, count: 4, diag };
  });
  check('按钮消耗 = 徽章口径（含 vibe 包干）',
    btn.btnText.replace(/\s/g, '').indexOf(String(btn.expect)) >= 0,
    btn.btnText.replace(/\s/g, '') + ' 期望含 ' + btn.expect + ' ' + JSON.stringify(btn.diag));
  check('狂暴模式 ×张数', btn.bat.replace(/\s/g, '').indexOf(String(btn.base * btn.count)) >= 0, btn.bat.replace(/\s/g, ''));

  console.log('\n── E. 页面报错 ──');
  const real = errors.filter(e => !/404|Failed to load resource|net::ERR/i.test(e));
  check('无 JS 运行时报错', real.length === 0, real.slice(0, 5).join(' | '));

  await page.evaluate(() => {
    const v = window.__vm;
    v.drawParams.model = 'nai-diffusion-4-5-full';
    v.currentTab = 'draw'; v.activePromptTab = 'prompt';
  });
  await page.waitForTimeout(400);
  await page.locator('.panel-section').first().screenshot({ path: path.join(DIR, '_shot_model.png') });
  console.log('截图: _shot_model.png');

  const pass = results.filter(r => r.ok).length;
  console.log('\n════════════════════════════════════════');
  console.log('  合计 ' + results.length + ' 项，通过 ' + pass + ' 项，失败 ' + (results.length - pass) + ' 项');
  console.log('════════════════════════════════════════');
  results.filter(r => !r.ok).forEach(r => console.log('  ✗ ' + r.name + '  ' + r.extra));

  await browser.close();
  try { srv.kill(); } catch (e) {}
  process.exit(results.length === pass ? 0 : 1);
})().catch(e => { console.error('测试脚本异常:', e); process.exit(2); });
