# 水地暖计算与布管工具

简体中文 · [English](README.en.md)

Water Floor Model 是一个离线运行的水地暖计算和布管工具。可单独或联立估算房间稳定室温、散热量、供热缺口、各回路压降及工程量，并查看或编辑平面管线。

## 本地运行

需要 Node.js 18 或更高版本。构建和计算不需要下载 npm 依赖，所需第三方模块已随源码提供。

```powershell
npm run build
```

用 Edge 或 Chrome 打开生成的 `index.html`。首次使用可加载五房间示例，也可以新建项目，导入自己的户型图片，标定尺寸并编辑房间参数。保存项目请使用 JSON 导出。

总览可调整供水条件和邻区温度。进入房间页可编辑墙窗、回路和目标温度，应用后查看对其他房间的影响。预算页默认显示演示单价，可按项目覆盖。

打开“布线编辑与检查”可查看五回路参考、编辑管线、检查冲突并导出 SVG、DXF 或 JSON。试用自动布管时，可先载入“双回路平衡示例”，生成候选并检查后再采用。

## 示例和计算边界

- 五房间示例来自实际户型的数字模型，保留相对平面几何、房间面积、管路和热工输入。围护结构系数、邻区温度、流量及换气量包含估算。发布整理移除了原始图纸、整层截图与原报价，保留的几何仍反映原户型。
- 默认示例和布线编辑器共用 `routing-home.json` 的五回路图。客餐厅 150 mm、两卧室 120 mm、卫生间湿区 100 mm。C4 先经大卧室上区，再进湿区，随后经干区回水段。干区 U 形回水段等效间距 300 mm。
- 每路运行长度按图中完整中心线加 1.2 m 上墙预留。供热面积用 20 mm 网格估算，覆盖宽度取各段等效间距，裁去房间外及障碍物后把重叠网格分配给最近管段。厨房过路管按图面计入，等效间距取 100 mm。套管的散热影响尚待现场核对。
- 在五回路示例中，松开主盘管间距滑块后会自动重画该房间，保留分水器接口、过路管、湿区穿墙点及干区回水。草稿同步更新图面有效供热面积、管长和预算，应用后更新稳定室温和压降。若新盘管未通过检查，保留上一个可用方案。自定义户型可在布线工作台设置分区间距后生成候选。
- 完整布管按区域位置分配未指定的接口，并在受阻时换接管顺序重试。同组共边矩形可以移动分界，按含引管长度比较。完整重排为有搜索上限的试验功能。五房间参考图包含已校核的狭窄通道和穿墙连接，可保留连接并重画房间盘管。
- 回路流量是输入。压降和热量随输入变化，可用压差需要现场测量。模拟结果用于方案比较，现场施工需另行核对节点、材料、水力及构造条件。

## 计算与验证

```powershell
npm run build
npm run calculate
npm run verify
npm run verify-routing
npm run verify-auto
npm run verify-redraw
node verify-drawing.mjs
```

`npm run calculate -- path/to/project.json` 可读取自定义项目。测试会在 `reference/` 写入检查结果，生成项由 `.gitignore` 排除。

## Windows 安装包

先生成离线网页，再在 Windows PowerShell 中运行 `./native/build.ps1`。脚本调用 Windows 的 .NET Framework C# 编译器，输出位于 `dist/`。安装器依赖 Edge 或 Chrome。

## 源码目录

| 位置 | 用途 |
| --- | --- |
| `project.mjs`、`solver.mjs`、`target.mjs` | 项目模型、热平衡和目标温度反算 |
| `pressure.mjs`、`lengths.mjs`、`cost-model.mjs` | 压降、长度和预算 |
| `routing-*.mjs`、`auto-*.mjs` | 手绘布管、几何检查和自动候选 |
| `routing-home.json`、`home-drawing-model.json` | 五回路中心线、分区和盘管段标记 |
| `generate-example.mjs`、`sample.json`、`pipe-layout.json` | 构建时生成默认热工工况及各房间管路视图 |
| `ui/`、`native/`、`vendor/` | 浏览器界面、Windows 启动器和第三方模块 |

## 许可证

项目自身源码采用 **GNU General Public License v3.0**（`GPL-3.0-only`）。完整条款见 [LICENSE](LICENSE)，项目按许可证条款提供，无担保。

随附的第三方模块继续适用各自的许可。RBush 使用 MIT，quickselect 使用 ISC，robust-predicates 使用 Unlicense。原始声明见 [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt) 和 `vendor/` 内的许可证文件。

如果在 GitHub Releases 分发构建后的 HTML 或 Windows 安装包，请在同一发布页提供对应版本的源码及构建脚本，并随下载包附上 `LICENSE` 和第三方许可声明。
