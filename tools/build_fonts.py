"""从 src 里收集用到的字，裁出两款书法字体的子集。改了界面文字后重跑：python tools/build_fonts.py（需 fonttools、brotli）"""
import glob, os
from fontTools import subset
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
text = ''.join(open(f, encoding='utf8').read() for f in glob.glob(R + '/src/*.js') + [R + '/index.html'])
chars = sorted({c for c in text if ord(c) > 126} | {chr(i) for i in range(32, 127)})
for n in ('ma-shan-zheng', 'zhi-mang-xing'):
    o = subset.Options(flavor='woff2', layout_features=['*']); f = subset.load_font(f'{R}/node_modules/@fontsource/{n}/files/{n}-chinese-simplified-400-normal.woff2', o)
    s = subset.Subsetter(o); s.populate(text=''.join(chars)); s.subset(f); p = f'{R}/src/fonts/{n}.woff2'; subset.save_font(f, p, o); print(n, len(chars), '字', os.path.getsize(p) // 1024, 'KB')
