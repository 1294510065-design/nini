import os

def fix_file():
    with open('app.js', 'r', encoding='utf-8') as f:
        text = f.read()

    # The character might be the literal unicode replacement character \ufffd
    text = text.replace("alert('ʧ: ' + err.message);", "alert('生成失败: ' + err.message);")
    text = text.replace("alert('\ufffd\ufffd\ufffd\ufffd\ufffd: ' + err.message);", "alert('生成失败: ' + err.message);")
    text = text.replace("// \ufffd\ufffd\ufffd\ufffd\ufffd\ufffd", "// 过滤角色")
    text = text.replace("// \ufffd\ufffd\ufffd\ufffd\ufffd", "// 游戏分类过滤")
    text = text.replace("if (selectedGame.value !== '\ufffd\ufffd\ufffd') {", "if (selectedGame.value !== '全部') {")
    text = text.replace("// \ufffd\ufffd\ufffd\n", "// 搜索过滤\n")
    
    # Just to be extremely safe, let's also fix the ones we saw in the powershell output
    text = text.replace("alert('ʧ: ' + err.message);", "alert('生成失败: ' + err.message);")
    text = text.replace("// ˽ɫ", "// 过滤角色")
    text = text.replace("// Ϸ", "// 游戏分类过滤")
    text = text.replace("if (selectedGame.value !== 'ȫ') {", "if (selectedGame.value !== '全部') {")

    with open('app.js', 'w', encoding='utf-8-sig') as f:
        f.write(text)

    with open('index.html', 'r', encoding='utf-8') as f:
        html = f.read()
    with open('index.html', 'w', encoding='utf-8-sig') as f:
        f.write(html)
    
    print("Fixed!")

if __name__ == '__main__':
    fix_file()
