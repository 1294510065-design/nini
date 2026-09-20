import os

bat_content = """@echo off
title 妮妮绘图本地代理服务器
cd /d "%~dp0"
echo 正在启动 妮妮绘图 本地代理服务器...
echo 请不要关闭此窗口。
echo.
echo 正在打开 http://127.0.0.1:9876 ...
start http://127.0.0.1:9876
python server.py
if %errorlevel% neq 0 (
    echo.
    echo [错误] 启动失败！请检查 Python 是否已安装并添加到环境变量中。
    echo 错误代码: %errorlevel%
    pause
)
"""

with open(r'd:\AA赚钱项目\妮妮绘图\start.bat', 'w', encoding='gbk') as f:
    f.write(bat_content)

with open(r'd:\AA赚钱项目\妮妮绘图_加密发布版\start.bat', 'w', encoding='gbk') as f:
    f.write(bat_content)

print("GBK fixed")
