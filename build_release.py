import os
import shutil
import subprocess

def main():
    src_dir = r"d:\AA赚钱项目\妮妮绘图"
    dest_dir = r"d:\AA赚钱项目\妮妮绘图_加密发布版"

    print(f"[*] 准备清理并重新创建发布目录: {dest_dir}")
    if os.path.exists(dest_dir):
        shutil.rmtree(dest_dir)
    os.makedirs(dest_dir)

    files_to_copy = [
        "index.html", "app.css", "app.js", "server.py", "start.bat", 
        "favicon.ico", "nai_metadata.py"
    ]
    dirs_to_copy = ["assets", "data", "images"]

    print("[*] 正在复制核心文件...")
    for item in files_to_copy:
        src_path = os.path.join(src_dir, item)
        dest_path = os.path.join(dest_dir, item)
        if os.path.exists(src_path):
            shutil.copy2(src_path, dest_path)

    print("[*] 正在复制资源文件夹...")
    for item in dirs_to_copy:
        src_path = os.path.join(src_dir, item)
        dest_path = os.path.join(dest_dir, item)
        if os.path.exists(src_path):
            shutil.copytree(src_path, dest_path)

    print("[*] 正在使用顶级安全策略混淆加密 app.js (可能需要几秒钟)...")
    js_path = os.path.join(dest_dir, "app.js")
    
    # 移除 --rename-globals true 避免破坏 Vue 的全局作用域
    obfuscator_cmd = [
        "javascript-obfuscator", js_path, 
        "--output", js_path,
        "--compact", "true",
        "--control-flow-flattening", "true",
        "--control-flow-flattening-threshold", "1",
        "--dead-code-injection", "true",
        "--dead-code-injection-threshold", "0.4",
        "--identifier-names-generator", "hexadecimal",
        "--string-array", "true",
        "--string-array-encoding", "base64",
        "--string-array-threshold", "0.75",
        "--unicode-escape-sequence", "true"
    ]
    
    try:
        if os.name == 'nt':
            obfuscator_cmd[0] = "javascript-obfuscator.cmd"
            
        result = subprocess.run(obfuscator_cmd, capture_output=True, text=True)
        if result.returncode == 0:
            print("[+] app.js 核心逻辑混淆加密成功！")
        else:
            print("[-] app.js 加密失败，错误信息:")
            print(result.stderr)
    except Exception as e:
        print(f"[-] 执行加密命令时出现异常: {e}")
        print("请确保已经运行了 'npm install -g javascript-obfuscator'")

    print("\n[✔] 自动化打包完成！请使用 '妮妮绘图_加密发布版' 文件夹进行部署。")

if __name__ == "__main__":
    main()
