/* 妮妮绘图 9876 —— 图片拖入/粘贴选择窗 无头浏览器自测（端到端，真跑 server.py）
 * 跑法：
 *   NODE_PATH=C:/Users/hztzw/.workbuddy/binaries/node/workspace/node_modules \
 *   C:/Users/hztzw/.workbuddy/binaries/node/versions/22.22.2-3/node.exe "D:/AA赚钱项目/妮妮绘图/_test_headless.js"
 * 前置：先用带 Pillow 的 venv 跑 _make_sample.py 生成 _test_nai_sample.png
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const { chromium } = require('playwright-core');

const DIR = __dirname;
const CHROME = 'C:/Users/hztzw/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';
const PY = 'D:/AA赚钱项目/nai2openai_enterprise/.venv/Scripts/python.exe';
const SAMPLE = path.join(DIR, '_test_nai_sample.png');
const PORT = 9876;
const BASE = 'http://127.0.0.1:' + PORT;

const results = [];
function check(name, ok, extra) {
  results.push({ name, ok: !!ok, extra: extra === undefined ? '' : String(extra) });
  console.log((ok ? '  [PASS] ' : '  [FAIL] ') + name + (extra !== undefined ? '  ' + extra : ''));
}

function waitServer(deadline) {
  return new Promise((resolve, reject) => {
    const tick = () => {
      http.get(BASE + '/index.html', res => { res.resume(); resolve(); })
        .on('error', () => {
          if (Date.now() > deadline) reject(new Error('server.py 未在期限内就绪'));
          else setTimeout(tick, 300);
        });
    };
    tick();
  });
}

(async () => {
  const sampleB64 = fs.readFileSync(SAMPLE).toString('base64');

  console.log('启动真实 server.py (venv: Pillow) ...');
  const srv = spawn(PY, ['server.py'], { cwd: DIR, stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stdout.on('data', d => process.env.VERBOSE && process.stdout.write('[srv] ' + d));
  srv.stderr.on('data', d => process.stderr.write('[srv-err] ' + d));
  await waitServer(Date.now() + 15000);
  console.log('server.py 就绪: ' + BASE);

  const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-proxy-server'] });
  const page = await browser.newPage();

  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  // 生产构建拿不到 Vue 根实例 → 拦 Vue setter 包住 createApp().mount()
  await page.addInitScript(() => {
    window.__vm = null; let v;
    Object.defineProperty(window, 'Vue', {
      configurable: true,
      get() { return v; },
      set(val) {
        v = val;
        if (!val || !val.createApp || val.__vmPatched) return;
        val.__vmPatched = true;
        const c = val.createApp;
        val.createApp = function (...a) {
          const app = c.apply(this, a);
          const m = app.mount;
          app.mount = function (...b) { const r = m.apply(this, b); window.__vm = r; return r; };
          return app;
        };
      }
    });
  });

  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.__vm, { timeout: 15000 });

  await page.evaluate(() => {
    const vm = window.__vm;
    vm.isLoggedIn = true;
    vm.currentTab = 'draw';
    vm.activePromptTab = 'prompt';
    vm.drawParams.model = 'nai-diffusion-5-full';
  });
  await page.waitForTimeout(300);

  // 页面内构造 File 的工具（避免跨 evaluate 传递 File 对象）
  const MKB64 = `(function(b64,name){const bin=atob(b64);const a=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);return new File([a],name,{type:'image/png'});})`;

  console.log('\n── 1. 拖入提示词框触发弹窗 ──');
  const dragHl = await page.evaluate((b64) => {
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    const dt = new DataTransfer();
    dt.items.add(new File([arr], 'sample.png', { type: 'image/png' }));
    window.__dt = dt;
    const el = document.querySelectorAll('.textarea-container')[1];
    if (!el) return 'prompt-container-not-found';
    el.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
    return 'dispatched';
  }, sampleB64);
  await page.waitForTimeout(200);   // Vue 的 DOM 更新是异步的，必须等一个 tick
  check('dragover 出现拖入高亮', await page.evaluate(() =>
    document.querySelectorAll('.textarea-container')[1].classList.contains('prompt-drop-active')), dragHl);
  await page.evaluate(() => {
    const el = document.querySelectorAll('.textarea-container')[1];
    el.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: window.__dt }));
  });

  await page.waitForTimeout(1500);
  let st = await page.evaluate(() => {
    const v = window.__vm;
    return {
      visible: v.imageIntent.visible,
      parsing: v.imageIntent.parsing,
      metaCode: v.imageIntent.meta ? v.imageIntent.meta.code : null,
      chars: (v.imageIntent.meta && v.imageIntent.meta.data.characters || []).length,
      hasMeta: v.imageIntent.meta ? v.imageIntent.meta.data.has_metadata : null,
      preview: !!v.imageIntent.dataUrl,
      btnCount: document.querySelectorAll('.imgintent-btn').length,
      titleText: (document.querySelector('.imgintent-title') || {}).textContent || ''
    };
  });
  check('弹窗已打开', st.visible === true);
  check('预览图已生成', st.preview === true);
  check('元数据解析成功(code=0, has_metadata=true)', st.metaCode === 0 && st.hasMeta === true, JSON.stringify(st));
  check('解析出 2 个角色', st.chars === 2, 'chars=' + st.chars);
  check('三个分流按钮已渲染', st.btnCount === 3, 'btn=' + st.btnCount);
  check('标题文案正确', /你想对这张图片做什么/.test(st.titleText), st.titleText);

  console.log('\n── 2. V5 下封锁 氛围转移 / 角色参考 ──');
  const v5 = await page.evaluate(() => {
    const v = window.__vm;
    const btns = Array.from(document.querySelectorAll('.imgintent-btn'));
    return {
      isV5: v.isV5,
      disabledCount: btns.filter(b => b.disabled).length,
      firstDisabled: btns[0].disabled,
      btnCount: btns.length,
      rawAttrLeak: btns.some(b => b.getAttribute(':disabled') !== null || b.getAttribute('@click') !== null)
    };
  });
  check('isV5 为真', v5.isV5 === true);
  check('弹窗在 #app 内、指令已编译（无裸 :/@ 属性残留）', v5.btnCount === 3 && v5.rawAttrLeak === false, JSON.stringify(v5));
  check('后两个按钮禁用（disabled 数 = 2）', v5.disabledCount === 2, JSON.stringify(v5));
  check('Image2Image 未被禁用', v5.firstDisabled === false);

  const v5guard = await page.evaluate(() => {
    window.__vm.pickImageIntent('vibe');
    return { refs: window.__vm.drawParams.vibeRefs.length, stillOpen: window.__vm.imageIntent.visible };
  });
  check('V5 点氛围转移被拦截（未加参考图、弹窗未关）', v5guard.refs === 0 && v5guard.stillOpen === true, JSON.stringify(v5guard));

  // 真点 DOM 按钮（证明 @click 绑定生效）
  const domClick = await page.evaluate(() => {
    const v = window.__vm;
    v.drawParams.img2imgImage = null;
    const btns = Array.from(document.querySelectorAll('.imgintent-btn'));
    btns[1].click();   // Vibe（V5 下 disabled，点击应无效果）
    const afterDisabledClick = v.drawParams.vibeRefs.length;
    btns[0].click();   // Image2Image
    return { afterDisabledClick, i2i: !!v.drawParams.img2imgImage, closed: !v.imageIntent.visible };
  });
  check('真点 disabled 的 Vibe 按钮无效', domClick.afterDisabledClick === 0);
  check('真点 Image2Image 按钮生效（@click 已编译）', domClick.i2i === true && domClick.closed === true, JSON.stringify(domClick));

  console.log('\n── 3. Clean Imports 剔除增益词 ──');
  const cleanOn = await page.evaluate(() => {
    const v = window.__vm;
    v.imageIntent.cleanImports = true;
    v.applyImageIntentMetadata();
    return v.drawParams.prompt;
  });
  check('勾选后增益词被剔除（best quality / masterpiece / very aesthetic）',
    !/best quality|masterpiece|very aesthetic/i.test(cleanOn) && /silver hair/.test(cleanOn), JSON.stringify(cleanOn));

  console.log('\n── 4. 分字段导入元数据 ──');
  const applyRes = await page.evaluate(async (b64) => {
    const v = window.__vm;
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    v.openImageIntent(new File([arr], 'sample.png', { type: 'image/png' }));
    await new Promise(r => setTimeout(r, 1300));
    v.imageIntent.cleanImports = false;
    v.imageIntent.checked = { prompt: true, uc: true, characters: true, append: false, settings: true, seed: true };
    v.applyImageIntentMetadata();
    return {
      prompt: v.drawParams.prompt, uc: v.drawParams.negativePrompt,
      chars: JSON.parse(JSON.stringify(v.drawParams.characterRefs)),
      model: v.drawParams.model, w: v.drawParams.width, h: v.drawParams.height,
      steps: v.drawParams.steps, scale: v.drawParams.scale, sampler: v.drawParams.sampler,
      noise: v.drawParams.noiseSchedule, cfgRescale: v.drawParams.cfg_rescale,
      smea: v.drawParams.smea, variety: v.drawParams.varietyPlus, seed: v.drawParams.seed,
      tab: v.currentTab, intentVisible: v.imageIntent.visible, sizePreset: v.sizePreset
    };
  }, sampleB64);
  check('正向提示词原样导入', applyRes.prompt.indexOf('best quality') >= 0 && applyRes.prompt.indexOf('silver hair') >= 0);
  check('负面提示词导入', applyRes.uc.indexOf('lowres') >= 0, applyRes.uc);
  check('角色 2 个（带坐标 + 负向）',
    applyRes.chars.length === 2 && Math.abs(applyRes.chars[0].x - 0.35) < 1e-6 && applyRes.chars[0].negativePrompt === 'bad hands',
    JSON.stringify(applyRes.chars[0]));
  check('Settings：模型 -> nai-diffusion-4-5-full', applyRes.model === 'nai-diffusion-4-5-full', applyRes.model);
  check('Settings：尺寸 832x1216 且预设同步', applyRes.w === 832 && applyRes.h === 1216 && applyRes.sizePreset === '832x1216', applyRes.sizePreset);
  check('Settings：steps/scale/cfg_rescale/sampler/noise',
    applyRes.steps === 28 && applyRes.scale === 5.5 && applyRes.cfgRescale === 0.3 && applyRes.sampler === 'k_euler_ancestral' && applyRes.noise === 'karras',
    JSON.stringify({ s: applyRes.steps, sc: applyRes.scale, cr: applyRes.cfgRescale, sp: applyRes.sampler, n: applyRes.noise }));
  check('Settings：SMEA / Variety+ 还原', applyRes.smea === true && applyRes.variety === true);
  check('Seed 导入', applyRes.seed === 1234567890, String(applyRes.seed));
  check('导入后回到生图页并关闭弹窗', applyRes.tab === 'draw' && applyRes.intentVisible === false);

  console.log('\n── 4b. 真点 DOM：勾选框 v-model + 「导入元数据」按钮 ──');
  const domImport = await page.evaluate(async (b64) => {
    const v = window.__vm;
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    v.drawParams.prompt = 'BEFORE';
    v.drawParams.seed = null;
    v.openImageIntent(new File([arr], 'sample.png', { type: 'image/png' }));
    await new Promise(r => setTimeout(r, 1300));

    const boxes = Array.from(document.querySelectorAll('.imgintent-check input[type="checkbox"]'));
    // 顺序：prompt, uc, characters, append, settings, seed, clean
    boxes[5].click();                      // 取消勾选 Seed（验证 v-model 双向）
    const seedChecked = v.imageIntent.checked.seed;
    const cleanBox = boxes[6];
    cleanBox.click();                      // 勾上 Clean Imports
    const cleanChecked = v.imageIntent.cleanImports;

    document.querySelector('.imgintent-import').click();   // 真点导入按钮
    await new Promise(r => setTimeout(r, 200));
    return {
      seedChecked, cleanChecked,
      prompt: v.drawParams.prompt,
      seed: v.drawParams.seed,
      closed: !v.imageIntent.visible
    };
  }, sampleB64);
  check('DOM 勾选框 v-model 双向（取消 Seed 生效）', domImport.seedChecked === false, JSON.stringify(domImport.seedChecked));
  check('DOM 勾选 Clean Imports 生效', domImport.cleanChecked === true);
  check('真点「导入元数据」按钮生效，且 Seed 未导入',
    /silver hair/.test(domImport.prompt) && domImport.seed === null && domImport.closed === true,
    JSON.stringify({ p: domImport.prompt.slice(0, 40), seed: domImport.seed }));
  check('Clean Imports 在真点导入链路里剔除了增益词',
    !/best quality|masterpiece|very aesthetic/i.test(domImport.prompt), JSON.stringify(domImport.prompt));

  console.log('\n── 5. Append 附加角色 ──');
  const appendRes = await page.evaluate(async (b64) => {
    const v = window.__vm;
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    const before = v.drawParams.characterRefs.length;
    v.openImageIntent(new File([arr], 'sample.png', { type: 'image/png' }));
    await new Promise(r => setTimeout(r, 1300));
    v.imageIntent.checked.append = true;
    v.applyImageIntentMetadata();
    return { before, after: v.drawParams.characterRefs.length };
  }, sampleB64);
  check('勾选 Append 后角色追加而非覆盖', appendRes.before === 2 && appendRes.after === 4, JSON.stringify(appendRes));

  console.log('\n── 6. 三个分流按钮（切 Nai 4.5）──');
  const flow = await page.evaluate(async (b64) => {
    const v = window.__vm;
    v.drawParams.model = 'nai-diffusion-4-5-full';
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    const mk = () => new File([arr], 'sample.png', { type: 'image/png' });

    v.drawParams.img2imgImage = null;
    v.openImageIntent(mk());
    await new Promise(r => setTimeout(r, 900));
    v.pickImageIntent('img2img');
    const i2i = { set: !!v.drawParams.img2imgImage, expanded: v.uiState.img2imgExpanded, closed: !v.imageIntent.visible };

    v.drawParams.vibeRefs = [];
    v.openImageIntent(mk());
    await new Promise(r => setTimeout(r, 900));
    v.pickImageIntent('vibe');
    await new Promise(r => setTimeout(r, 600));
    const vb = { n: v.drawParams.vibeRefs.length, hasImg: !!(v.drawParams.vibeRefs[0] && v.drawParams.vibeRefs[0].image), expanded: v.uiState.vibeExpanded };

    v.drawParams.preciseImage = null;
    v.openImageIntent(mk());
    await new Promise(r => setTimeout(r, 900));
    v.pickImageIntent('precise');
    const pr = { set: !!v.drawParams.preciseImage, expanded: v.uiState.preciseExpanded };

    return { i2i, vb, pr };
  }, sampleB64);
  check('Image2Image：填底图 + 展开面板 + 关弹窗', flow.i2i.set && flow.i2i.expanded && flow.i2i.closed, JSON.stringify(flow.i2i));
  check('Vibe Transfer：新增 1 张参考图', flow.vb.n === 1 && flow.vb.hasImg && flow.vb.expanded, JSON.stringify(flow.vb));
  check('Precise Reference：填角色参考图', flow.pr.set && flow.pr.expanded, JSON.stringify(flow.pr));

  console.log('\n── 7. Ctrl+V 粘贴图片 ──');
  const pasteRes = await page.evaluate(async (b64) => {
    const v = window.__vm;
    v.closeImageIntent();
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    const dt = new DataTransfer();
    dt.items.add(new File([arr], 'pasted.png', { type: 'image/png' }));
    const ev = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(ev, 'clipboardData', { value: dt });
    window.dispatchEvent(ev);
    await new Promise(r => setTimeout(r, 900));
    return { visible: v.imageIntent.visible, name: v.imageIntent.fileName };
  }, sampleB64);
  check('Ctrl+V 粘贴图片唤起弹窗', pasteRes.visible === true && pasteRes.name === 'pasted.png', JSON.stringify(pasteRes));

  console.log('\n── 7b. 全页拖拽兜底（拖偏了也不会打开图片跳走）──');
  const globalDrop = await page.evaluate(async (b64) => {
    const v = window.__vm;
    v.closeImageIntent();
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    const dt = new DataTransfer();
    dt.items.add(new File([arr], 'global.png', { type: 'image/png' }));
    const over = new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt });
    document.body.dispatchEvent(over);           // 拖到页面空白处（不是提示词框）
    const prevented = over.defaultPrevented;
    document.body.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    await new Promise(r => setTimeout(r, 1300));
    return { prevented, visible: v.imageIntent.visible, name: v.imageIntent.fileName };
  }, sampleB64);
  check('拖到页面空白处被 preventDefault（浏览器不会打开图片）', globalDrop.prevented === true, JSON.stringify(globalDrop));
  check('拖到页面空白处同样唤起选择窗', globalDrop.visible === true && globalDrop.name === 'global.png', JSON.stringify(globalDrop));

  console.log('\n── 7c. 提示词框拖入仍然优先（不被兜底抢走）──');
  const priority = await page.evaluate(async (b64) => {
    const v = window.__vm;
    v.closeImageIntent();
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    const dt = new DataTransfer();
    dt.items.add(new File([arr], 'textarea-first.png', { type: 'image/png' }));
    const el = document.querySelectorAll('.textarea-container')[1];
    el.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    await new Promise(r => setTimeout(r, 1300));
    return { name: v.imageIntent.fileName, visible: v.imageIntent.visible };
  }, sampleB64);
  check('提示词框拖入走自己的处理链（弹一次、不重复）',
    priority.visible === true && priority.name === 'textarea-first.png', JSON.stringify(priority));

  console.log('\n── 8. 无元数据图片（JPEG）──');
  const jpegRes = await page.evaluate(async () => {
    const v = window.__vm;
    v.closeImageIntent();
    v.drawParams.img2imgImage = null;
    const b64 = '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    v.openImageIntent(new File([arr], 'plain.jpg', { type: 'image/jpeg' }));
    await new Promise(r => setTimeout(r, 1300));
    const noMeta = { visible: v.imageIntent.visible, meta: v.imageIntent.meta, err: v.imageIntent.parseError, parsing: v.imageIntent.parsing };
    v.pickImageIntent('img2img');
    return { noMeta, i2i: !!v.drawParams.img2imgImage };
  });
  check('无元数据时弹窗照常开 + 给提示',
    jpegRes.noMeta.visible === true && jpegRes.noMeta.meta === null && jpegRes.noMeta.parsing === false && !!jpegRes.noMeta.err,
    JSON.stringify(jpegRes.noMeta).slice(0, 170));
  check('无元数据也能直接走图生图', jpegRes.i2i === true);

  console.log('\n── 9. 页面运行时报错 ──');
  const real = errors.filter(e => !/404|Failed to load resource|net::ERR/i.test(e));
  check('无 JS 运行时报错', real.length === 0, real.slice(0, 6).join(' | '));

  // 截图留档：打开弹窗 + 生图页
  await page.evaluate(async () => {
    const v = window.__vm;
    v.drawParams.model = 'nai-diffusion-5-full';
    v.currentTab = 'draw';
    v.activePromptTab = 'prompt';
    window.__shotReady = true;
  });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(DIR, '_test_shot_draw.png') });

  await page.evaluate((b64) => {
    const v = window.__vm;
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    v.openImageIntent(new File([arr], 'shot.png', { type: 'image/png' }));
  }, sampleB64);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(DIR, '_test_shot_modal.png') });
  console.log('截图: _test_shot_draw.png / _test_shot_modal.png');

  const pass = results.filter(r => r.ok).length;
  console.log('\n════════════════════════════════════════');
  console.log('  合计 ' + results.length + ' 项，通过 ' + pass + ' 项，失败 ' + (results.length - pass) + ' 项');
  console.log('════════════════════════════════════════');
  results.filter(r => !r.ok).forEach(r => console.log('  ✗ ' + r.name + '  ' + r.extra));

  await browser.close();
  try { srv.kill(); } catch (e) {}
  process.exit(results.length === pass ? 0 : 1);
})().catch(e => { console.error('测试脚本异常:', e); process.exit(2); });
