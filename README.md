<h1 align="center">科研工作台 · Grad Research Workbench</h1>

<p align="center"><strong>给做实验、画 Origin 图、写论文和回审稿意见的你。</strong></p>
<p align="center">A local-first Windows workbench for lab notes, Origin figures and manuscript revisions.</p>

<p align="center">
  <a href="https://github.com/Dr-SongDr-Song/grad-research-workbench/releases/download/v3.12.0/Research-Workbench-Portable-Windows-x64-v3.12.0.zip"><img alt="下载 Windows x64 便携版 v3.12.0" src="https://img.shields.io/badge/Windows_x64-Download_v3.12.0-087E78?style=for-the-badge"></a>
  <a href="https://github.com/Dr-SongDr-Song/grad-research-workbench/releases/download/v3.12.0/Research-Workbench-Mobile-4.1.21.apk"><img alt="Android 配套应用 4.1.21" src="https://img.shields.io/badge/Android-APK_4.1.21-315DA2?style=for-the-badge"></a>
</p>
<p align="center">
  <a href="#start">快速开始</a> · <a href="#origin">试一张图</a> · <a href="#revision">看看返修</a> · <a href="https://github.com/Dr-SongDr-Song/grad-research-workbench/releases/tag/v3.12.0">更新记录与校验值</a> · <a href="docs/English.md">English</a>
</p>

同一个样品，在图 2 是蓝色，到图 5 又变成了红色？在配色库里打开「同名样品同色」，工作台会读取 Origin 当前图层的系列名，推荐三套配色。选中一套，先在图窗副本上看效果。

![科研配色库为参考组和三种薄膜推荐配色，右侧展示折线预览和应用按钮](docs/origin-palette.png)

<sub>截图均使用虚构数据。上图的样品由演示接口提供，右侧曲线是配色预览。</sub>

<a id="start"></a>
## 下载后，先做一件事

**[Windows x64 便携版](https://github.com/Dr-SongDr-Song/grad-research-workbench/releases/download/v3.12.0/Research-Workbench-Portable-Windows-x64-v3.12.0.zip)**　把 ZIP 完整解压到可写的新文件夹，双击 `启动科研工作台.cmd`。首次启动会创建空白工作区。更新前请从托盘退出旧版并备份，详见[数据迁移](#backup)。

| 我想…… | 从这里开始 |
| --- | --- |
| 看实验条件改过几次 | 在 **条目与实验** 建一个课题，在实验记录本关联每次实验、图片和结论 |
| 给同一篇论文的几张图统一配色 | 在 **顶刊图库 → 配色库** 试用精选色板，有 Origin 时直接应用到副本 |
| 收好好看的图、网站和写作素材 | 打开 **顶刊图库 → 宝藏库**，按类别整理和检索 |
| 核对这轮返修还有哪些遗漏 | 打开 **投稿与返修 → 返修工作台**，逐条核对，再用「版本对比」检查文稿 |
| 看今年还差几篇一作 | 在 **个人成果** 设定论文目标，按期刊层级和署名查看进度 |

**[Android 配套应用 4.1.21](https://github.com/Dr-SongDr-Song/grad-research-workbench/releases/download/v3.12.0/Research-Workbench-Mobile-4.1.21.apk)**　Android 8.0+，支持日程、资产和桌面小组件。需要同步时在 Windows 的「设置 → 手机同步」中配对。科研绘图与论文工作流在 Windows 端使用。

<a id="origin"></a>
## 用一张图试试 Origin 联动

| Origin 原图 | 应用论文单图模板后 |
| :---: | :---: |
| <img alt="原图右上角的图例遮住了曲线" src="docs/figure-before.png" width="420"> | <img alt="换色后的 53 × 52 mm 图窗副本" src="docs/figure-after.png" width="306"> |

上面是同一组虚构薄膜数据在 Origin 2027 中的实际导出对比。想试试按浓度自动配色，可使用下面这组示例。

1. 下载 [CSV 示例](https://raw.githubusercontent.com/Dr-SongDr-Song/grad-research-workbench/main/docs/sample-series.csv) 或直接复制下面的表。示例故意打乱了浓度顺序，数值只用于演示。
2. 在 Origin 将首列设为 X，后三列设为 Y，把 `5%`、`0%`、`1%` 填入各 Y 列的**长名称**。选中数据绘制点线图，保持图窗激活。
3. 打开工作台的 **顶刊图库 → 配色库**，点「重新识别 Origin」。选一组渐变色，看看颜色如何按浓度高低对应，同时保留原来的曲线顺序。
4. 点 **应用到图窗副本**，或从 **配色与排版** 选择「论文单图 · 53 × 52 mm」。在 Origin 核对图例和坐标轴后自行保存。

<details>
<summary>展开复制示例数据</summary>

```text
Time_min	5%	0%	1%
0	0	0	0
15	46	28	39
30	68	48	59
45	79	61	72
60	86	69	79
75	90	74	84
```
</details>

**兼容范围**　Windows 上需单独安装 Origin，运行一个实例，可打开多张图。推荐功能支持当前普通二维图层的 1–12 个系列，优先识别手写图例和列长名称，必要时使用备注。其他功能可独立使用。

**v3.12 的变化**　Origin 2027 实测覆盖折线、散点、点线、柱状和条形图。换色保留分组并启用组内独立编辑，原来的样式递增规则会改变。工作台在刷新后核对色值。小图可在「字体字号」里选择图例位置。图例很长、使用对数轴或有多层叠图时，请单独检查导出效果。

<a id="revision"></a>
## 把审稿意见和论文改动放在一起

按稿件和轮次整理审稿意见。每条意见旁边就有修改位置、修改内容和英文回复。核对完再生成回复信，或用版本对比检查 DOCX、TXT、Markdown 的文字差异。

![返修工作台示例，左侧按审稿人筛选，右侧核对修改位置和作者回复](docs/revisions.png)

<details>
<summary><strong>展开荣誉墙，看看论文、奖项和奖学金的下一步目标</strong></summary>

每个类别都有独立的台阶。把已经取得的成果和下一项目标放在一起，按自己的标准调整层级。

![使用虚构奖项和目标展示的荣誉墙](docs/award-wall.png)
</details>

## 数据如何使用

实验记录、样品匹配和配色推荐都可在本机处理。使用外部 AI、在线内容或同步服务时，相关内容可能发送给配置的服务。公开版不附带个人工作区、账号配置、工程文件、期刊封面或论文原图。图库和配色库保留公开文献索引和色值。

<a id="backup"></a>
## 工作区与备份

便携版默认把用户数据保存在 `Workbench\Profile\data`，自动备份在 `Workbench\Profile\auto-backups`，默认保留最近 10 份。工作区外部链接的文件和独立 Origin 工程需要另行备份。工作台的回收站只处理应用内受支持的记录。

**升级时请先从托盘退出并完整备份旧版。** 将新版解压到新目录。若沿用旧便携版资料，在首次启动前复制旧版 `Workbench\Profile` 到新版 `Workbench`，另行核对自定义数据路径和外部文件。打开资料确认无误后再处理旧版。不要将运行过的便携目录或备份上传到仓库，里面可能有个人信息和同步凭据。

## 从源码运行

建议使用 Windows x64、Node.js 20 或 22 和 Python 3.12。Windows 便携包已经包含应用所需的 Electron、Python 运行时和桌面依赖。开发环境可在仓库根目录运行以下 PowerShell 命令。

```powershell
py -3.12 -m venv .venv
$env:WORKBENCH_PYTHON = (Resolve-Path .\.venv\Scripts\python.exe).Path
& $env:WORKBENCH_PYTHON -m pip install cryptography
npm install
npm test
npm start
```

可用 `npm run dev` 开启开发模式。`main/` 为主进程和本地服务，`renderer/` 为界面，`preload.js` 为桌面端接口。`tests/` 中的单元测试无需连接 Origin。

### 按需配置的外部组件

| 功能 | 配置方法 |
| --- | --- |
| 资源监控 | 便携包已包含采集器，默认关闭。从源码开发可在安装了 .NET Framework 4.7 引用程序集的 Windows x64 运行 `.\main\BuildResourceMeter.ps1` |
| 外网手机同步 | 自行安装 ngrok，用 `WORKBENCH_NGROK` 指向可执行文件，随后在设置中配置地址和令牌 |
| 基金采集 | 如已安装兼容工具，用 `WORKBENCH_FUND_CLI` 指向对应的命令文件 |
| 独立论文阅读助手 | 设置 `WORKBENCH_READER_DIR` 和 `WORKBENCH_READER_PYTHON` |
| RealSpace | 用 `REALSPACE_HOME` 指向已准备好 Python 虚拟环境的 RealSpace 目录 |

这些外部组件和个人账号配置均未打入 Windows 压缩包。修改环境变量后请重启工作台。

## 构建 Android 应用

发布页的 APK 是 **4.1.21**（`local.ioswidget.lite.plus`）。仓库中的 `mobile/` 源码是 **4.2.0 轻简版**（`local.ioswidget.lite`），二者包名不同，分别安装。需要发布页中的版本时，请直接下载上方 APK。

如需自行构建轻简版，配置 `ANDROID_SDK_ROOT`（或 `ANDROID_HOME`）和 `JAVA_HOME`，在 `mobile/` 中执行以下命令。

```powershell
.\build.ps1 -OutputFile .\Research-Workbench-Mobile.apk
```

首次构建会在本机生成测试签名密钥，请妥善保存并避免提交。

## 参与项目

如果工作台帮你省下了调图或返修的时间，欢迎点个 **Star**，也欢迎[告诉我们下一张想支持的图](https://github.com/Dr-SongDr-Song/grad-research-workbench/issues/new/choose)。反馈问题时请附版本、图形类型和最短复现步骤，用虚构样品替换未发表数据，勿上传工作区、原始工程或密钥。

## 许可证

项目沿用 [MIT 许可证](LICENSE)。[CNS 图库](cns-gallery/LICENSE)及其他随附组件保留各自的许可与署名。论文原图的使用请核对原始出处及授权范围。
