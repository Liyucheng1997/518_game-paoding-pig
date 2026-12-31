# 庖丁解猪

网页 3D 游戏：亲手把一头整猪沿骨缝拆成二十四步，再到图谱里用透视、爆炸图、剖切看清每一个结构。

**在线玩：https://liyucheng1997.github.io/518_game-paoding-pig/** （建议用电脑上的 Chrome 或 Edge；首次打开约下载 7 MB）

本地玩：双击 `启动游戏.bat` （需要 Node.js）；开发时用 `npm run dev`，地址 http://localhost:5518 。

## 入坊执刀

| 手法 | 操作 |
|---|---|
| 割 | 按住发光圆点，沿虚线拖动；偏得太远会碰到骨头，刀刃变钝 |
| 提 | 按住脏器往外拖 |
| 劈 | 指针落进红区时点击或按空格 |
| 神遇 | 按住空格（或右下角“神”字），看见皮肉下的骨缝，耗“神” |
| 看 | 在空白处拖动转视角，滚轮推拉，右键平移 |

“代刀”自动完成当前一步。刀路准、少碰骨、不换刀，可得“庖丁”。

## 展图观猪

- 透视：皮 → 肌 → 脏 → 骨
- 爆炸：先分肉块，再分骨与脏
- 剖切：纵剖、横剖任意位置，切面按皮、膘、瘦肉、骨髓、脏器实时着色
- 左侧目录或直接点模型，可单独细看某个结构及其说明（共 56 个结构条目）

## 工程

- `tools/build_pig.py` 生成全部模型：`sdf.py` 造型库，`body.py` 外形，`anatomy.py` 骨骼与脏器。改动后运行 `.venv/Scripts/python tools/build_pig.py`（约 1 分钟；依赖 numpy、scipy、scikit-image、fast-simplification）。改了外形要先删 `.venv/pigcache`。
- `tools/build_fonts.py` 裁剪书法字体；改了界面文字后要重跑，否则新字会显示成别的字体。
- `src/materials.js`、`src/glsl.js` 材质；`game.js` 玩法与步骤；`atlas.js` 图谱；`workshop.js` 场景；`audio.js` 全部合成音效。
- `tools/test/play.mjs` 用真实鼠标事件通关测试：`node tools/test/shot.mjs tools/test/play.mjs`（先启动 dev）。

模型为程序化造型，比例与结构参照家猪解剖学常识，做了适度简化，不可作兽医学依据。
