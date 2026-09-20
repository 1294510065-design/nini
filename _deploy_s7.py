# -*- coding: utf-8 -*-
"""把妮妮绘图 9876 的前端四件套部署到服务器7。

用法：
    python _deploy_s7.py pre     # 只做预检：打印线上现文件 md5，和本地基线比对
    python _deploy_s7.py go      # 备份 + 上传 + 校验 + 重启 + 探活
"""
import hashlib
import io
import os
import posixpath
import sys
import time

import paramiko

HOST = "23.149.28.59"
PORT = 22
USER = "root"
PWD = os.environ.get("S7_PWD", "")

REMOTE_DIR = "/www/wwwroot/妮妮绘图_加密发布版"
LOCAL_DIR = r"D:\AA赚钱项目\妮妮绘图_加密发布版"
# 改动前的本地基线（用于确认线上没被人改过）
BASE_DIR = r"D:\AA赚钱项目\妮妮绘图"

FILES = ["index.html", "app.css", "app.js", "nai_metadata.py"]


def md5(p):
    h = hashlib.md5()
    with open(p, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "pre"

    cli = paramiko.SSHClient()
    cli.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    cli.connect(HOST, port=PORT, username=USER, password=PWD, timeout=20)
    sftp = cli.open_sftp()

    def run(cmd):
        _in, out, err = cli.exec_command(cmd)
        o = out.read().decode("utf-8", "replace").strip()
        e = err.read().decode("utf-8", "replace").strip()
        return o, e

    print("=" * 74)
    print(" 预检：线上现状 vs 本地基线")
    print("=" * 74)
    for f in FILES:
        rpath = posixpath.join(REMOTE_DIR, f)
        o, _ = run("md5sum '%s' 2>/dev/null | cut -d' ' -f1" % rpath)
        remote_md5 = o.strip() or "(不存在)"
        local_new = md5(os.path.join(LOCAL_DIR, f)) if os.path.exists(os.path.join(LOCAL_DIR, f)) else "-"
        # 基线：优先用开发版目录里的 .bak_before_imgintent_*，没有就用开发版同名文件
        base = None
        for cand in sorted([x for x in os.listdir(BASE_DIR) if x.startswith(f + ".bak_before_imgintent_")]):
            base = os.path.join(BASE_DIR, cand)
        if not base:
            base = os.path.join(BASE_DIR, f)
        base_md5 = md5(base) if os.path.exists(base) else "-"
        flag = "OK  与基线一致" if remote_md5 == base_md5 else "!! 线上与基线不一致（需人工确认）"
        print("\n  %s" % f)
        print("    线上   : %s" % remote_md5)
        print("    基线   : %s  <%s>" % (base_md5, os.path.basename(base)))
        print("    待上传 : %s" % local_new)
        print("    -> %s" % flag)

    o, _ = run("systemctl is-active nini-drawing")
    print("\n  nini-drawing 当前状态: %s" % o)

    if mode != "go":
        print("\n[预检结束，未做任何修改]")
        sftp.close(); cli.close()
        return

    ts = time.strftime("%Y%m%d_%H%M%S")
    print("\n" + "=" * 74)
    print(" 开始部署  备份后缀 .bak_%s" % ts)
    print("=" * 74)

    # 1. 备份线上
    for f in FILES:
        rpath = posixpath.join(REMOTE_DIR, f)
        o, e = run("cd '%s' && cp -a '%s' '%s.bak_%s' && ls -la '%s.bak_%s' | awk '{print $5}'"
                   % (REMOTE_DIR, f, f, ts, f, ts))
        print("  备份 %-18s -> %s.bak_%s  (%s bytes)" % (f, f, ts, o))

    # 2. 上传（先传临时名，再原子替换，避免半截文件）
    for f in FILES:
        lp = os.path.join(LOCAL_DIR, f)
        tmp = "/tmp/nini_deploy_%s_%s" % (ts, f)
        sftp.put(lp, tmp)
        run("mv -f '%s' '%s/%s' && chmod 644 '%s/%s'" % (tmp, REMOTE_DIR, f, REMOTE_DIR, f))
        print("  上传 %-18s %s bytes" % (f, os.path.getsize(lp)))

    # 3. 校验 md5
    print("\n  校验 md5:")
    bad = []
    for f in FILES:
        o, _ = run("md5sum '%s/%s' | cut -d' ' -f1" % (REMOTE_DIR, f))
        local_md5 = md5(os.path.join(LOCAL_DIR, f))
        ok = o.strip() == local_md5
        print("    %-18s %s  %s" % (f, o.strip(), "OK" if ok else "MISMATCH(本地 %s)" % local_md5))
        if not ok:
            bad.append(f)
    if bad:
        print("\n[!!] 以下文件 md5 不一致，已中止重启: %s" % bad)
        sftp.close(); cli.close()
        sys.exit(1)

    # 4. 语法自检（Python）
    o, e = run("cd '%s' && python3 -m py_compile nai_metadata.py && echo PY_OK" % REMOTE_DIR)
    print("\n  远端 py_compile: %s %s" % (o, e))

    # 5. 重启
    run("systemctl restart nini-drawing")
    time.sleep(4)
    o, _ = run("systemctl is-active nini-drawing")
    print("  重启后状态: %s" % o)
    o, _ = run("systemctl status nini-drawing --no-pager -n 5 | tail -6")
    print(o)

    # 6. 探活
    print("\n  本地探活:")
    ver = open(os.path.join(LOCAL_DIR, "index.html"), encoding="utf-8").read()
    import re
    m = re.search(r"app\.js\?v=([0-9-]+)", ver)
    v = m.group(1) if m else "?"
    for path in ["/", "/index.html", "/app.js?v=" + v, "/app.css", "/assets/js/jszip.min.js"]:
        o, _ = run("curl -s -o /dev/null -w '%%{http_code} %%{size_download}' 'http://127.0.0.1:9876%s'" % path)
        print("    %-34s %s" % (path, o))

    sftp.close(); cli.close()
    print("\n[✔] 部署完成，版本号 v=%s" % v)


if __name__ == "__main__":
    main()
