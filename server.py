#!/usr/bin/env python3
"""
妮妮绘图 (Nini Drawing) 本地代理服务器
提供静态文件服务、SPA路由回退、后端接口代理、本地图片历史记录、图片元数据解析
"""

import http.server
import json
import os
import re
import ssl
import sys
import tempfile
import urllib.request
import urllib.error
import uuid
from datetime import datetime
from urllib.parse import urlparse, unquote, parse_qs

# ── 配置 ──────────────────────────────────────────────
PORT = 9876
DIRECTORY = os.path.dirname(os.path.abspath(__file__))
REAL_BACKEND = "http://127.0.0.1:9527"
DEFAULT_API_KEY = "BBQ-vheqRvatI5NDka7I"   # 2026-08-30 替换：原 BBQ-k5isNnrDTqxECjBX 在 9527 已失效，未登录兜底会 403
SSL_CONTEXT = ssl.create_default_context()

# 存储用户登录时输入的 API Key（token → key）
user_keys = {}


# ── 辅助函数 ──────────────────────────────────────────

def json_response(handler, data: dict, status=200):
    """发送 JSON 响应"""
    body = json.dumps(data, ensure_ascii=False).encode("utf-8")
    try:
        handler.send_response(status)
        handler.send_header("Content-Type", "application/json; charset=utf-8")
        handler.send_header("Content-Length", len(body))
        handler.send_header("Access-Control-Allow-Origin", "*")
        handler.end_headers()
        handler.wfile.write(body)
    except (ConnectionAbortedError, ConnectionResetError, BrokenPipeError):
        pass


def get_api_key_for_request(handler):
    """提取真实 API Key"""
    auth = handler.headers.get("Authorization", "")
    if auth.startswith("Bearer "):
        token = auth[7:]
        if token in user_keys:
            return user_keys[token]
    return DEFAULT_API_KEY


def verify_key_with_backend(key_str):
    """调用真实后端验证密钥"""
    req = urllib.request.Request(
        REAL_BACKEND + "/v1/user/balance",
        headers={"Authorization": f"Bearer {key_str}", "User-Agent": "Mozilla/5.0"}
    )
    try:
        with urllib.request.urlopen(req, context=SSL_CONTEXT, timeout=10) as resp:
            balance_data = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        err_body = e.read().decode()
        try:
            err_detail = json.loads(err_body).get("detail", "密钥无效")
        except Exception:
            err_detail = "密钥无效"
        return None, err_detail
    except Exception as e:
        return None, str(e)

    fake_token = "user_" + uuid.uuid4().hex[:24]
    user_keys[fake_token] = key_str

    bal_info = balance_data.get("data", {})
    if balance_data.get("type") == "official":
        balance_str = f'{bal_info.get("points", 0)} Anlas'
        remain = bal_info.get("points", 0)
    else:
        balance_str = f'{bal_info.get("remain", 0)} 次'
        remain = bal_info.get("remain", 0)

    result = {
        "token": fake_token,
        "user": {
            "username": "探索者",
            "email": key_str[:8] + "***",
            "points": remain if isinstance(remain, int) else 99999,
            "credits": 99999,
            "avatar": ""
        },
        "balance": balance_str
    }
    return result, None



def handle_metadata_extraction(handler, method="POST", raw_body=None):
    """解析 PNG 元数据"""
    image_path = None
    uploaded_file = None

    try:
        if method == "GET":
            parsed = urlparse(handler.path)
            params = parse_qs(parsed.query)
            paths = params.get("path", [])
            if paths:
                image_path = unquote(paths[0])
        elif method == "POST":
            content_type = handler.headers.get("Content-Type", "")
            if "multipart/form-data" in content_type and raw_body:
                # 文件上传
                boundary = content_type.split("boundary=")[-1].strip()
                boundary_bytes = boundary.encode("utf-8")
                parts = raw_body.split(b"--" + boundary_bytes)
                for part in parts:
                    if b"Content-Disposition" not in part or b"filename=" not in part:
                        continue
                    header_end = part.find(b"\r\n\r\n")
                    if header_end == -1:
                        continue
                    body_start = header_end + 4
                    body_end = part.rfind(b"\r\n")
                    body = part[body_start:body_end] if body_end > body_start else part[body_start:]
                    body = body.rstrip(b"\r\n")
                    if not body:
                        continue
                    
                    tmp = tempfile.NamedTemporaryFile(delete=False, suffix=".png")
                    tmp.write(body)
                    tmp.close()
                    uploaded_file = tmp.name
                    image_path = uploaded_file
                    break
            else:
                # JSON 体
                if raw_body:
                    body_data = json.loads(raw_body)
                    image_path = body_data.get("path", "")

        if not image_path:
            return json_response(handler, {"code": -1, "message": "未提供有效图片"}, 400)

        # 引入本地解析器
        sys.path.insert(0, DIRECTORY)
        from nai_metadata import create_api_handler
        result = create_api_handler(image_path)
        json_response(handler, result, 200 if result["code"] == 0 else 400)

    except Exception as e:
        json_response(handler, {"code": -1, "message": f"解析异常: {str(e)}"}, 500)
    finally:
        if uploaded_file:
            try:
                os.unlink(uploaded_file)
            except OSError:
                pass


def proxy_generation_request(handler, body):
    """代理请求到真实 NovelAI 生成接口"""
    target_url = REAL_BACKEND + "/lizixiaowu/generate"

    # 复制并清洁请求头
    headers = {
        "Content-Type": "application/json; charset=utf-8",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"
    }
    
    user_key = get_api_key_for_request(handler)
    headers["Authorization"] = f"Bearer {user_key}"

    print(f"  [PROXY] 代理生图转发 -> {target_url}")

    # 发送请求
    req = urllib.request.Request(target_url, data=body, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, context=SSL_CONTEXT, timeout=120) as resp:
            resp_body = resp.read()

            handler.send_response(resp.status)
            handler.send_header("Content-Type", "application/json; charset=utf-8")
            handler.send_header("Content-Length", len(resp_body))
            handler.send_header("Access-Control-Allow-Origin", "*")
            handler.end_headers()
            handler.wfile.write(resp_body)
    except urllib.error.HTTPError as e:
        handler.send_response(e.code)
        handler.send_header("Content-Type", "application/json; charset=utf-8")
        body_data = e.read()
        handler.send_header("Content-Length", len(body_data))
        handler.send_header("Access-Control-Allow-Origin", "*")
        handler.end_headers()
        handler.wfile.write(body_data)
    except Exception as e:
        print(f"  [ERR] 代理失败: {e}")
        json_response(handler, {"error": f"代理服务器异常: {str(e)}"}, 502)


def proxy_banana_request(handler, body):
    """代理请求到真实的 9527 后端，由其完成鉴权与扣费"""
    target_url = REAL_BACKEND + "/banana/generate"
    
    headers = {
        "Content-Type": "application/json; charset=utf-8",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"
    }
    
    user_key = get_api_key_for_request(handler)
    headers["Authorization"] = f"Bearer {user_key}"

    print(f"  [PROXY] 代理Banana生图转发 -> {target_url}")

    req = urllib.request.Request(target_url, data=body, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, context=SSL_CONTEXT, timeout=120) as resp:
            resp_body = resp.read()

            handler.send_response(resp.status)
            handler.send_header("Content-Type", "application/json; charset=utf-8")
            handler.send_header("Content-Length", len(resp_body))
            handler.send_header("Access-Control-Allow-Origin", "*")
            handler.end_headers()
            handler.wfile.write(resp_body)
    except urllib.error.HTTPError as e:
        resp_body = e.read()
        handler.send_response(e.code)
        handler.send_header("Content-Type", "application/json; charset=utf-8")
        handler.send_header("Content-Length", len(resp_body))
        handler.send_header("Access-Control-Allow-Origin", "*")
        handler.end_headers()
        handler.wfile.write(resp_body)
    except Exception as e:
        print(f"  [ERR] 代理失败: {e}")
        json_response(handler, {"error": f"代理服务器异常: {str(e)}"}, 502)


def proxy_vibe_extract(handler, body):
    """代理 vibe 特征提取到 9527 /v1/user/encode-vibe（返回二进制 tensor）"""
    target_url = REAL_BACKEND + "/v1/user/encode-vibe"

    headers = {
        "Content-Type": "application/json; charset=utf-8",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"
    }
    user_key = get_api_key_for_request(handler)
    headers["Authorization"] = f"Bearer {user_key}"

    print(f"  [PROXY] 代理Vibe特征提取 -> {target_url}")

    req = urllib.request.Request(target_url, data=body, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, context=SSL_CONTEXT, timeout=120) as resp:
            resp_body = resp.read()
            handler.send_response(resp.status)
            handler.send_header("Content-Type", "application/octet-stream")
            handler.send_header("Content-Length", len(resp_body))
            handler.send_header("Access-Control-Allow-Origin", "*")
            handler.end_headers()
            handler.wfile.write(resp_body)
    except urllib.error.HTTPError as e:
        resp_body = e.read()
        handler.send_response(e.code)
        handler.send_header("Content-Type", "application/json; charset=utf-8")
        handler.send_header("Content-Length", len(resp_body))
        handler.send_header("Access-Control-Allow-Origin", "*")
        handler.end_headers()
        handler.wfile.write(resp_body)
    except Exception as e:
        print(f"  [ERR] 代理失败: {e}")
        json_response(handler, {"error": f"代理服务器异常: {str(e)}"}, 502)
    except urllib.error.HTTPError as e:
        handler.send_response(e.code)
        handler.send_header("Content-Type", "application/json; charset=utf-8")
        body_data = e.read()
        handler.send_header("Content-Length", len(body_data))
        handler.send_header("Access-Control-Allow-Origin", "*")
        handler.end_headers()
        handler.wfile.write(body_data)
    except Exception as e:
        print(f"  [ERR] Banana代理失败: {e}")
        json_response(handler, {"error": f"代理服务器异常: {str(e)}"}, 502)

def proxy_check_vibe_cache(handler, body):
    target_url = REAL_BACKEND + "/lizixiaowu/check_vibe_cache"
    headers = {
        "Content-Type": "application/json; charset=utf-8",
        "User-Agent": "Mozilla/5.0"
    }
    req = urllib.request.Request(target_url, data=body, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, context=SSL_CONTEXT, timeout=10) as resp:
            resp_body = resp.read()
            handler.send_response(resp.status)
            handler.send_header("Content-Type", "application/json; charset=utf-8")
            handler.send_header("Content-Length", len(resp_body))
            handler.send_header("Access-Control-Allow-Origin", "*")
            handler.end_headers()
            handler.wfile.write(resp_body)
    except Exception as e:
        json_response(handler, {"hit": False})


def proxy_pricing(handler):
    """【2026-08-30 计费透传】从 9527 后端拉取实时计费价格表，供前端动态展示。

    价格数据（V5 基础小图价等）在 9527 后台可调，前端一律从本接口拿，
    不再写死数字，改价后页面自动跟随。
    """
    target_url = REAL_BACKEND + "/v1/pricing"
    req = urllib.request.Request(target_url, headers={"User-Agent": "Mozilla/5.0"})
    try:
        with urllib.request.urlopen(req, context=SSL_CONTEXT, timeout=10) as resp:
            resp_body = resp.read()
            handler.send_response(resp.status)
            handler.send_header("Content-Type", "application/json; charset=utf-8")
            handler.send_header("Content-Length", len(resp_body))
            handler.send_header("Access-Control-Allow-Origin", "*")
            handler.end_headers()
            handler.wfile.write(resp_body)
    except Exception as e:
        print(f"  [ERR] 定价表拉取失败: {e}")
        json_response(handler, {"status": "error", "error": "pricing unavailable"}, 502)


# ── HTTP 请求处理器 ────────────────────────────────────

class ThreadingServer(http.server.ThreadingHTTPServer):
    """并发连接队列放大版。

    默认 request_queue_size = 5，而浏览器对同一域名会并发 6 条连接拉资源
    （html / css / vue.global.js / jszip / app.js / 字体），超出部分会被
    拒连或 reset，表现为「偶发白屏 / 样式丢失」。放大到 128 后不再撞队列上限。
    """
    request_queue_size = 128
    daemon_threads = True


class PremiumSPAHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIRECTORY, **kwargs)

    def end_headers(self):
        # 统一禁止缓存：前端 HTML/JS 频繁发版，避免浏览器/CF 缓存旧版 JS 配新版页面导致
        # 版本不一致（如 tips 不存在 → tips.img2img 报错白屏）。接口同样不应被缓存。
        self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()

    def do_OPTIONS(self):
        """处理跨域 OPTIONS"""
        self.send_response(200)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, Authorization')
        self.send_header('Access-Control-Max-Age', '86400')
        self.end_headers()

    # ─── GET ──────────────────────────────────────────
    def do_GET(self):
        path = urlparse(self.path).path

        # 1. SSE 占位
        if path.startswith("/api/ws/"):
            try:
                self.send_response(200)
                self.send_header("Content-Type", "text/event-stream; charset=utf-8")
                self.send_header("Cache-Control", "no-cache")
                self.send_header("Connection", "close")
                self.send_header("Access-Control-Allow-Origin", "*")
                self.end_headers()
                self.wfile.write(b"data: {}\n\n")
                self.wfile.flush()
            except Exception:
                pass
            return

        # 2. 版本及模拟接口
        if path == "/api/frontend-version":
            return json_response(self, {"version": "1.0.0", "force_update": False})

        if path == "/api/user/profile":
            user_key = get_api_key_for_request(self)
            # 动态向后端查询实时点数
            result, err = verify_key_with_backend(user_key)
            if result:
                return json_response(self, result["user"])
            else:
                return json_response(self, {"username": "探索者", "email": "explorer@local", "points": 99999, "credits": 99999})

        if path == "/api/user/checkin/status":
            return json_response(self, {"checked_in": True, "streak": 7, "reward": 50, "can_checkin": False})

        if path == "/api/user/settings":
            return json_response(self, {"novelai_api_key": "", "default_model": "nai-diffusion-5-full", "theme": "light", "language": "zh-CN"})

        if path == "/api/config-presets":
            return json_response(self, [])

        # 3. 【2026-08-30 计费透传】实时价格表
        if path in ("/api/pricing", "/v1/pricing"):
            return proxy_pricing(self)

        # 4. 验证 Key
        if path == "/api/verify":
            auth = self.headers.get("Authorization", "")
            key_str = auth.replace("Bearer ", "") if auth.startswith("Bearer ") else ""
            if not key_str:
                return json_response(self, {"error": "请提供 API Key"}, 401)
            result, err = verify_key_with_backend(key_str)
            if result:
                print(f"  [OK] 密钥登录验证成功: {key_str[:12]}...")
                return json_response(self, result)
            else:
                print(f"  [FAIL] 密钥验证失败: {key_str[:12]}... -> {err}")
                return json_response(self, {"error": err}, 401)

        # 5. 静态文件返回（包括 history 目录下的生成图）
        if '.' in self.path.split('/')[-1]:
            # 清洗路径并读取
            clean = unquote(self.path.split('?')[0]).lstrip('/')
            if os.path.isfile(os.path.join(DIRECTORY, clean)):
                return super().do_GET()

        # 6. SPA 路由回退：全部未知路由请求重定向到 index.html
        self.path = '/index.html'
        return super().do_GET()

    # ─── POST ─────────────────────────────────────────
    def do_POST(self):
        path = urlparse(self.path).path
        content_length = int(self.headers.get('Content-Length', 0))
        body = self.rfile.read(content_length) if content_length > 0 else None

        # 1. 登录验证
        if path == "/api/verify":
            try:
                body_data = json.loads(body) if body else {}
            except Exception:
                body_data = {}
            key = body_data.get("key", "").strip()
            if not key:
                return json_response(self, {"error": "请输入 API Key"}, 400)
            result, err = verify_key_with_backend(key)
            if result:
                return json_response(self, result)
            else:
                return json_response(self, {"error": err}, 400)

        # 2. 签到模拟
        if path == "/api/user/checkin":
            return json_response(self, {"success": True, "message": "签到成功！获得 50 额度", "reward": 50})

        # 3. 解析图片元数据
        if path == "/api/nai-metadata":
            return handle_metadata_extraction(self, "POST", body)

        # 4. 代理生图请求
        if path in ("/api/novelai/generate", "/lizixiaowu/generate", "/api/lizixiaowu/generate"):
            return proxy_generation_request(self, body)

        # 5. Banana 极简出图代理
        if path == "/api/banana/generate":
            return proxy_banana_request(self, body)
            
        # 6. 检查 Vibe 缓存
        if path == "/api/check_vibe_cache":
            return proxy_check_vibe_cache(self, body)

        # 7. vibe 特征提取（真提取，转发 9527 /v1/user/encode-vibe）
        if path in ("/api/vibe/extract", "/v1/user/encode-vibe", "/ai/encode-vibe"):
            return proxy_vibe_extract(self, body)

        # 未知 POST
        json_response(self, {"error": "Not Found"}, 404)


# ── 启动 ──────────────────────────────────────────────

if __name__ == '__main__':
    print("╔══════════════════════════════════════════════╗")
    print("║          妮妮绘图 新版本地代理服务器          ║")
    print("╠══════════════════════════════════════════════╣")
    print(f"║  本地客户端: http://127.0.0.1:{PORT}             ║")
    print(f"║  API 中转端: {REAL_BACKEND}               ║")
    print("╚══════════════════════════════════════════════╝")
    print()
    with ThreadingServer(('', PORT), PremiumSPAHandler) as httpd:
        httpd.timeout = 0.5
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\n[服务已停止]")
