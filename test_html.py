import re

with open(r'd:\AA赚钱项目\妮妮绘图_加密发布版\index.html', 'r', encoding='utf-8-sig') as f:
    text = f.read()

print('Glued @:', len(re.findall(r'"@', text)))
print('Glued v-bind:', len(re.findall(r'":', text)))
print('Glued class:', len(re.findall(r'"class', text)))
print('Glued style:', len(re.findall(r'"style', text)))
print('Glued id:', len(re.findall(r'"id', text)))
print('Glued type:', len(re.findall(r'"type', text)))
print('Glued v-model:', len(re.findall(r'"v-model', text)))
