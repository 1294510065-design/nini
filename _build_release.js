/* 构建加密发布版 app.js（必须用 JS API，CLI 会 MODULE_NOT_FOUND）
 * 跑法：
 *   NODE_PATH=C:/Users/hztzw/.workbuddy/binaries/node/workspace/node_modules \
 *   C:/Users/hztzw/.workbuddy/binaries/node/versions/22.22.2-3/node.exe "D:/AA赚钱项目/妮妮绘图/_build_release.js"
 */
const fs = require('fs');
const path = require('path');
const JavaScriptObfuscator = require('javascript-obfuscator');

const SRC = 'D:/AA赚钱项目/妮妮绘图';
const DST = 'D:/AA赚钱项目/妮妮绘图_加密发布版';
const ts = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14); // yyyymmddHHMMSS

// 1. 取版本号（index.html 里的 app.js?v=...）
const devHtml = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
const m = devHtml.match(/app\.js\?v=([0-9-]+)/);
const version = m ? m[1] : 'unknown';
console.log('版本号:', version);

// 2. 备份发布版现有文件
for (const f of ['index.html', 'app.css', 'app.js', 'nai_metadata.py']) {
  const p = path.join(DST, f);
  if (fs.existsSync(p)) {
    fs.copyFileSync(p, p + '.bak_' + ts);
    console.log('  备份发布版:', f, '->', f + '.bak_' + ts);
  }
}

// 3. 混淆 app.js
const srcCode = fs.readFileSync(path.join(SRC, 'app.js'), 'utf8');
const obf = JavaScriptObfuscator.obfuscate(srcCode, {
  compact: true,
  controlFlowFlattening: true,
  controlFlowFlatteningThreshold: 1,
  deadCodeInjection: true,
  deadCodeInjectionThreshold: 0.4,
  identifierNamesGenerator: 'hexadecimal',
  stringArray: true,
  stringArrayEncoding: ['base64'],
  stringArrayThreshold: 0.75,
  unicodeEscapeSequence: true
}).getObfuscatedCode();
fs.writeFileSync(path.join(DST, 'app.js'), obf, 'utf8');
console.log('  混淆 app.js:', srcCode.length, '->', obf.length, 'bytes');

// 4. 复制其余会改动/依赖的文件
for (const f of ['index.html', 'app.css', 'nai_metadata.py']) {
  fs.copyFileSync(path.join(SRC, f), path.join(DST, f));
  console.log('  复制:', f);
}

console.log('[OK] 发布版构建完成 ->', DST);
