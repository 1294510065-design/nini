/* 空状态新手引导 + 元数据解析页（含本机记录）端到端自测
 * 跑法：NODE_PATH=<node_modules> node.exe _test_meta_page.js
 * 前置：先跑 _make_sample.py 生成 _test_nai_sample.png
 */
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { chromium } = require('playwright-core');

const DIR = __dirname;
const CHROME = 'C:/Users/hztzw/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';
const PY = 'D:/AA赚钱项目/nai2openai_enterprise/.venv/Scripts/python.exe';
const SAMPLE = path.join(DIR, '_test_nai_sample.png');
const BASE = 'http://127.0.0.1:9876';

const results = [];
function check(name, ok, extra) {
  results.push({ name, ok: !!ok, extra: extra === undefined ? '' : String(extra) });
  console.log((ok ? '  [PASS] ' : '  [FAIL] ') + name + (extra !== undefined ? '  ' + extra : ''));
}

(async () => {
  const b64 = fs.readFileSync(SAMPLE).toString('base64');
  const srv = spawn(PY, ['server.py'], { cwd: DIR, stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 2600));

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

  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.__vm, { timeout: 20000 });
  await page.evaluate(() => { const v = window.__vm; v.isLoggedIn = true; v.currentTab = 'draw'; });
  await page.waitForTimeout(400);

  console.log('\n── A. 空状态 → 新手引导 ──');
  const ob = await page.evaluate(() => {
    const q = s => document.querySelector(s);
    return {
      visible: !!q('.viewer-placeholder'),
      steps: document.querySelectorAll('.ob-step').length,
      nums: Array.from(document.querySelectorAll('.ob-num')).map(e => e.textContent.trim()),
      hasTip: !!q('.ob-tip'),
      kbd: document.querySelectorAll('.ob-tip-body kbd').length,
      btnText: q('.ob-btn') ? q('.ob-btn').textContent.trim() : '',
      title: q('.viewer-placeholder h2') ? q('.viewer-placeholder h2').textContent.trim() : '',
      oldText: document.body.innerText.indexOf('暂无生成的 NovelAI 二次元艺术画作') >= 0
    };
  });
  check('空状态仍在（未出图时显示）', ob.visible === true);
  check('三步引导都已渲染', ob.steps === 3 && ob.nums.join('') === '123', JSON.stringify(ob.nums));
  check('旧文案已替换', ob.oldText === false && /三步/.test(ob.title), ob.title);
  check('拖图提示块 + Ctrl+V 按键样式存在', ob.hasTip === true && ob.kbd === 2, JSON.stringify({ tip: ob.hasTip, kbd: ob.kbd }));

  // 引导里的按钮 → 跳到元数据解析页
  await page.click('.ob-btn');
  await page.waitForTimeout(400);
  check('引导按钮可跳到元数据解析页', await page.evaluate(() => window.__vm.currentTab === 'metadata'));

  console.log('\n── B. 元数据页：CSS 变量 bug 是否真的修好 ──');
  const cssFix = await page.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    const dz = document.querySelector('.metadata-dropzone');
    const before = getComputedStyle(dz, '::before');
    const codeBox = document.querySelector('.meta-row-long .code-box');
    return {
      primaryRgb: root.getPropertyValue('--color-primary-rgb').trim(),
      secondaryRgb: root.getPropertyValue('--color-secondary-rgb').trim(),
      fontMono: root.getPropertyValue('--font-mono').trim().slice(0, 30),
      dzBg: getComputedStyle(dz).backgroundImage.slice(0, 60),
      beforeBg: before.backgroundImage.slice(0, 60),
      codeFont: codeBox ? getComputedStyle(codeBox).fontFamily.slice(0, 40) : null,
      layoutCols: getComputedStyle(document.querySelector('.meta-layout')).gridTemplateColumns
    };
  });
  check('--color-primary-rgb 已定义', cssFix.primaryRgb.length > 0, cssFix.primaryRgb);
  check('--color-secondary-rgb 已定义', cssFix.secondaryRgb.length > 0, cssFix.secondaryRgb);
  check('--font-mono 已定义', cssFix.fontMono.indexOf('monospace') >= 0, cssFix.fontMono);
  check('落区渐变底恢复（不再是 none）', cssFix.dzBg.indexOf('gradient') >= 0, cssFix.dzBg);
  check('hover 光晕层恢复（不再是 none）', cssFix.beforeBg.indexOf('gradient') >= 0, cssFix.beforeBg);
  check('页面为两栏布局', cssFix.layoutCols.split(' ').length === 2, cssFix.layoutCols);

  console.log('\n── C. 本地解析记录：初始为空 ──');
  const initSide = await page.evaluate(() => ({
    empty: !!document.querySelector('.meta-side-empty'),
    items: document.querySelectorAll('.meta-rec-item').length,
    count: window.__vm.metadataRecords.length,
    note: (document.querySelector('.meta-side-note') || {}).innerText || ''
  }));
  check('右栏空状态提示存在', initSide.empty === true && initSide.items === 0, JSON.stringify(initSide));
  check('明确写着「只存本机浏览器」', /服务器不留存/.test(initSide.note), initSide.note.replace(/\s+/g, ' ').slice(0, 60));

  console.log('\n── D. 解析一张真 NAI PNG ──');
  await page.evaluate((b64) => {
    const v = window.__vm;
    const bin = atob(b64); const a = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    window.__f = new File([a], 'sample.png', { type: 'image/png' });
    const dt = new DataTransfer(); dt.items.add(window.__f);
    document.querySelector('.metadata-dropzone')
      .dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, b64);
  await page.waitForTimeout(2600);

  const parsed = await page.evaluate(() => {
    const v = window.__vm;
    const txt = document.body.innerText;
    return {
      card: !!document.querySelector('.parsed-details-card'),
      promptInPage: txt.indexOf('silver hair') >= 0,
      charItems: document.querySelectorAll('.meta-char-item').length,
      charA: (document.querySelector('.meta-char-item .mc-txt') || {}).textContent || '',
      charPos: (document.querySelector('.meta-char-item .mc-pos') || {}).textContent || '',
      metaCols: document.querySelectorAll('.meta-grid .meta-col').length,
      gridText: (document.querySelector('.meta-grid') || {}).innerText || '',
      badge: (document.querySelector('.meta-method-badge') || {}).textContent.trim() || '',
      hasPreview: !!document.querySelector('.metadata-img-preview img'),
      errorBox: !!document.querySelector('.meta-error-box'),
      legacyAlert: !!document.querySelector('.alert.alert-danger')
    };
  });
  check('结果卡渲染', parsed.card === true);
  check('正向提示词显示在页面上', parsed.promptInPage === true);
  check('角色列表渲染 2 条（含坐标）',
    parsed.charItems === 2 && /girl, silver hair/.test(parsed.charA) && /0\.35/.test(parsed.charPos),
    JSON.stringify({ n: parsed.charItems, a: parsed.charA, p: parsed.charPos }));
  check('Settings 网格 10 项', parsed.metaCols === 10, 'cols=' + parsed.metaCols);
  check('新增的 Settings 字段可见（引导重缩放 / SMEA / Variety+）',
    /引导重缩放/.test(parsed.gridText) && /SMEA/i.test(parsed.gridText) && /variety\+/i.test(parsed.gridText) && /0\.3/.test(parsed.gridText),
    parsed.gridText.replace(/\n/g, ' | ').slice(0, 110));
  check('提取方式徽章正确', /tEXt/.test(parsed.badge), parsed.badge);
  check('缩略图预览存在', parsed.hasPreview === true);
  check('失败提示不再用无样式的 .alert 类', parsed.legacyAlert === false && parsed.errorBox === false);

  console.log('\n── E. 记录已写进客户浏览器 ──');
  const rec = await page.evaluate(async () => {
    const v = window.__vm;
    const el = document.querySelector('.meta-rec-item');
    const img = el ? el.querySelector('.meta-rec-thumb img') : null;
    // 确认真的落在 IndexedDB（不是 localStorage、更不是服务器）
    const dbs = await indexedDB.databases();
    const open = indexedDB.open('NiniDrawHistoryDB');
    const stores = await new Promise(res => {
      open.onsuccess = () => { const d = open.result; res(Array.from(d.objectStoreNames)); d.close(); };
      open.onerror = () => res([]);
    });
    return {
      items: document.querySelectorAll('.meta-rec-item').length,
      countBadge: (document.querySelector('.meta-side-count') || {}).textContent || '',
      thumbSrc: img ? img.src.slice(0, 24) : null,
      thumbLen: img ? img.src.length : 0,
      recPrompt: v.metadataRecords[0] ? v.metadataRecords[0].data.prompt.slice(0, 30) : '',
      timeText: (document.querySelector('.meta-rec-time') || {}).textContent || '',
      tags: Array.from(document.querySelectorAll('.meta-rec-tags span')).map(e => e.textContent.trim()),
      active: !!document.querySelector('.meta-rec-item.active'),
      dbs: dbs.map(d => d.name),
      stores: stores,
      lsKeys: Object.keys(localStorage).filter(k => /metadata|parse/i.test(k)).length
    };
  });
  check('右栏新增 1 条记录', rec.items === 1 && rec.countBadge.trim() === '1', JSON.stringify({ n: rec.items, b: rec.countBadge }));
  check('缩略图是压缩后的小图（<40KB dataURL）', rec.thumbSrc && rec.thumbSrc.indexOf('data:image/jpeg') === 0 && rec.thumbLen < 40000, 'len=' + rec.thumbLen);
  check('记录存进 IndexedDB 的 metadataRecords 仓',
    rec.dbs.indexOf('NiniDrawHistoryDB') >= 0 && rec.stores.indexOf('metadataRecords') >= 0, JSON.stringify(rec.stores));
  check('没有往 localStorage 写记录', rec.lsKeys === 0);
  check('记录里带着提示词摘要/时间/标签',
    /silver hair/.test(rec.recPrompt) && rec.timeText.length > 0 && rec.tags.length >= 2,
    JSON.stringify({ t: rec.timeText, tags: rec.tags }));
  check('新记录的卡片被标为当前选中', rec.active === true);

  console.log('\n── F. 点记录回看 + 导入创作台 ──');
  const replay = await page.evaluate(async () => {
    const v = window.__vm;
    v.parsedMetadata = null; v.metadataPreviewUrl = null;   // 先清空
    await new Promise(r => setTimeout(r, 120));
    const clearOk = !document.querySelector('.parsed-details-card');
    document.querySelector('.meta-rec-item').click();
    await new Promise(r => setTimeout(r, 250));
    return {
      clearOk,
      cardBack: !!document.querySelector('.parsed-details-card'),
      prompt: v.parsedMetadata ? v.parsedMetadata.data.prompt.slice(0, 20) : ''
    };
  });
  check('点记录能把结果卡原样调回来', replay.clearOk && replay.cardBack && /1girl/.test(replay.prompt), JSON.stringify(replay));

  const exp = await page.evaluate(async () => {
    document.querySelector('.parsed-card-header .btn-primary').click();
    await new Promise(r => setTimeout(r, 300));
    const v = window.__vm;
    return { tab: v.currentTab, seed: v.drawParams.seed, model: v.drawParams.model, chars: v.drawParams.characterRefs.length };
  });
  check('导入到创作台生效（跳回绘图页 + 参数落地）',
    exp.tab === 'draw' && exp.seed === 1234567890 && exp.model === 'nai-diffusion-4-5-full' && exp.chars === 2,
    JSON.stringify(exp));

  console.log('\n── G. 解析失败：提示框 + 不留记录 ──');
  const fail = await page.evaluate(async () => {
    const v = window.__vm;
    v.currentTab = 'metadata';
    const b64 = '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';
    const bin = atob(b64); const a = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    window.__f2 = new File([a], 'plain.jpg', { type: 'image/jpeg' });
    const dt = new DataTransfer(); dt.items.add(window.__f2);
    document.querySelector('.metadata-dropzone')
      .dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    await new Promise(r => setTimeout(r, 2000));
    const eb = document.querySelector('.meta-error-box');
    return {
      box: !!eb,
      text: eb ? eb.innerText.replace(/\s+/g, ' ').slice(0, 60) : '',
      items: document.querySelectorAll('.meta-rec-item').length
    };
  });
  check('失败时显示样式化提示框', fail.box === true, fail.text);
  check('失败不写入记录（仍只有 1 条）', fail.items === 1, 'items=' + fail.items);

  console.log('\n── H. 删除 / 清空 ──');
  const del = await page.evaluate(async () => {
    document.querySelector('.meta-rec-del').click();
    await new Promise(r => setTimeout(r, 500));
    return { items: document.querySelectorAll('.meta-rec-item').length, empty: !!document.querySelector('.meta-side-empty') };
  });
  check('删除单条记录后回到空状态', del.items === 0 && del.empty === true, JSON.stringify(del));

  const bulk = await page.evaluate(async (b64) => {
    const v = window.__vm;
    // 连续解析 3 次，凑出 3 条
    for (let k = 0; k < 3; k++) {
      const bin = atob(b64); const a = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
      const dt = new DataTransfer();
      dt.items.add(new File([a], 'x' + k + '.png', { type: 'image/png' }));
      document.querySelector('.metadata-dropzone')
        .dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
      await new Promise(r => setTimeout(r, 1600));
    }
    const before = document.querySelectorAll('.meta-rec-item').length;
    document.querySelector('.meta-clear-btn').click();
    await new Promise(r => setTimeout(r, 600));
    return { before, after: document.querySelectorAll('.meta-rec-item').length, count: v.metadataRecords.length };
  }, b64);
  check('累计 3 条后可一键清空', bulk.before === 3 && bulk.after === 0 && bulk.count === 0, JSON.stringify(bulk));

  console.log('\n── I. 页面报错 ──');
  const real = errors.filter(e => !/404|Failed to load resource|net::ERR/i.test(e));
  check('无 JS 运行时报错', real.length === 0, real.slice(0, 6).join(' | '));

  // 截图留档
  await page.evaluate(async (b64) => {
    const v = window.__vm;
    v.currentTab = 'metadata';
    const bin = atob(b64); const a = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    const dt = new DataTransfer();
    dt.items.add(new File([a], 'shot.png', { type: 'image/png' }));
    document.querySelector('.metadata-dropzone')
      .dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, b64);
  await page.waitForTimeout(2200);
  await page.screenshot({ path: path.join(DIR, '_shot_meta_page.png') });

  await page.evaluate(() => { window.__vm.currentTab = 'draw'; window.__vm.currentImage = null; });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(DIR, '_shot_onboarding.png') });
  console.log('截图: _shot_onboarding.png / _shot_meta_page.png');

  const pass = results.filter(r => r.ok).length;
  console.log('\n════════════════════════════════════════');
  console.log('  合计 ' + results.length + ' 项，通过 ' + pass + ' 项，失败 ' + (results.length - pass) + ' 项');
  console.log('════════════════════════════════════════');
  results.filter(r => !r.ok).forEach(r => console.log('  ✗ ' + r.name + '  ' + r.extra));

  await browser.close();
  try { srv.kill(); } catch (e) {}
  process.exit(results.length === pass ? 0 : 1);
})().catch(e => { console.error('测试脚本异常:', e); process.exit(2); });
