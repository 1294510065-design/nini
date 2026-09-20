# 妮妮绘图（9876）

NovelAI 绘图 Web 前端 + 轻量代理壳，客户通过 `http://23.149.28.59:9876` 访问。

> 本仓库原内容为 `LittleWhiteBox.zip`，2026-09-20 已将其移除，改为存放 9876 妮妮绘图源码。

## 组成

| 文件 | 说明 |
|---|---|
| `index.html` | 单页应用（Vue 3，模板内联在 `#app` 内） |
| `app.js` | 前端主逻辑（**开发版源码，未混淆**） |
| `app.css` | 样式 |
| `server.py` | 纯代理壳，`python3 server.py` 监听 9876；静态服务 + `/api/*` 转发 |
| `nai_metadata.py` | NovelAI 图片元数据解析（PNG tEXt/iTXt + LSB 隐写），**依赖 Pillow** |
| `assets/` | 本地引入的第三方资源（Vue / JSZip / FontAwesome），**不走 CDN** |
| `images/` | 界面用图 |

## 部署

### 依赖

线上跑的是**系统 `/usr/bin/python3`**（不是 venv），必须装 Pillow，否则 `/api/nai-metadata` 恒 500：

```bash
DEBIAN_FRONTEND=noninteractive apt-get install -y python3-pil
```

### 启动

```bash
systemctl restart nini-drawing      # 服务器7（systemd 管理）
```

`server.py` 为纯代理壳；**纯静态改动可不重启**，但改版本号时建议一并重启。

### 发布（前端改动走混淆）

前端改动不能直接把 `app.js` 传上线 —— 线上跑的是**混淆产物**：

1. 改本目录的 `app.js` / `app.css` / `index.html`
2. 用 `_build_release.js`（JS API 方式调用 `javascript-obfuscator`）生成混淆版
3. **必须同时更新 `index.html` 里的 `app.js?v=YYYYMMDD-HHMM`**，否则客户浏览器缓存旧 JS → 新旧混搭白屏
4. 上传 `index.html`、`app.css`、`app.js`（混淆产物）、`nai_metadata.py`（改了后端必须一起传）
5. 重启服务并做外网复验

### _deploy_s7.py 说明

`_deploy_s7.py` 原先在源码里**硬编码了服务器 root 密码**，本仓库版本已改为从环境变量读取：

```bash
export S7_PWD='<服务器7 root 密码>'
python _deploy_s7.py pre    # 预检：打印线上现文件 md5 与本地基线对比
python _deploy_s7.py go     # 备份 + 上传 + 校验 + 重启 + 探活
```

## 未纳入本仓库

| 项 | 原因 |
|---|---|
| `data/` | 画师图片库等大体积内容数据（4400+ 文件） |
| `history/` | 出图历史（大图，数十 MB） |
| `*_shot_*.png` / `_test_*.png` | 无头浏览器测试截图 |
| `_backup_*/`、`*.bak*` | 历史备份 |
| `__pycache__/` | 运行时产物 |

## 注意

- `server.py` 里有一个 `DEFAULT_API_KEY`（9527 网关的兜底试用 key），供未登录用户落底；如需换成占位符请一并调整逻辑。
- 客户侧历史/解析记录一律存**浏览器本地**（IndexedDB），服务器不留存。
