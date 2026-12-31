<h1 align="center">科研工作台 · Grad Research Workbench</h1>

<p align="center"><strong>从实验记录、论文绘图到逐条返修，课题资料和今天的计划都在手边。</strong></p>
<p align="center">A local-first Windows app for lab notes, research figures, peer review and desktop planning.</p>

<p align="center">
  <a href="https://github.com/Dr-SongDr-Song/grad-research-workbench/releases/download/v3.13.0/Research-Workbench-Portable-Windows-x64-v3.13.0.zip"><img alt="下载 Windows x64 便携版 v3.13.0" src="https://img.shields.io/badge/Windows_x64-Download_v3.13.0-087E78?style=for-the-badge"></a>
  <a href="https://github.com/Dr-SongDr-Song/grad-research-workbench/releases/download/v3.12.0/Research-Workbench-Mobile-4.1.21.apk"><img alt="Android 配套应用 4.1.21" src="https://img.shields.io/badge/Android-APK_4.1.21-315DA2?style=for-the-badge"></a>
</p>
<p align="center">
  <a href="docs/User-Guide.md"><strong>使用教程</strong></a> · <a href="docs/Features.md">图文手册</a> · <a href="#features">功能一览</a> · <a href="#start">快速开始</a> · <a href="#origin">试一张图</a> · <a href="#revision">看看返修</a> · <a href="https://github.com/Dr-SongDr-Song/grad-research-workbench/releases/tag/v3.13.0">发布页</a> · <a href="docs/Release-3.13.0.md">更新说明</a> · <a href="docs/English.md">English</a>
</p>

从第一次实验到最后一轮返修，用一个科研条目把文件、实验、待办和稿件串起来。你可以只用本地记录和绘图，也可以按需接入 Origin、Zotero 和模型服务。

**Windows v3.13.0** 新增桌面叠放和任务栏常驻条。写论文时看当天计划和番茄专注时长，做返修时核对已回复的意见，临近组会时把日期设成独立的桌面倒计时。[看看新版怎么用](docs/User-Guide.md#desktop) · [查看更新说明](docs/Release-3.13.0.md)

![桌面科研总览、倒计时、事务与任务日历](docs/desktop-overview.png)

<sub>桌面卡片由 Windows 组件实际渲染，使用示例数据与自绘壁纸。每张卡片都可以单独移动、缩放。</sub>

同一个样品，在图 2 是蓝色，到图 5 又变成了红色？在配色库里打开「同名样品同色」，工作台会读取 Origin 当前图层的系列名，推荐三套配色。选中一套，先在图窗副本上看效果。

![科研配色库为参考组和三种薄膜推荐配色，右侧展示折线预览和应用按钮](docs/origin-palette.png)

<sub>截图均使用虚构数据。上图的样品由演示接口提供，右侧曲线是配色预览。</sub>

<a id="start"></a>
## 下载与启动

**[Windows x64 便携版](https://github.com/Dr-SongDr-Song/grad-research-workbench/releases/download/v3.13.0/Research-Workbench-Portable-Windows-x64-v3.13.0.zip)**　把 ZIP 完整解压到可写的新文件夹，双击 `启动科研工作台.cmd`。首次启动会创建空白工作区。更新前请从托盘退出旧版并备份，详见[数据迁移](#backup)。

**[Android 配套应用 4.1.21](https://github.com/Dr-SongDr-Song/grad-research-workbench/releases/download/v3.12.0/Research-Workbench-Mobile-4.1.21.apk)**　Android 8.0+，支持日程、资产和桌面小组件。需要同步时在 Windows 的「设置 → 手机同步」中配对。科研绘图与论文工作流在 Windows 端使用。

### 把当天要看的内容放到桌面

从 **设置 → 桌面** 或托盘菜单「桌面与任务栏设置」进入。新工作区默认关闭这些功能，按需要单独开启。

| 想看到什么 | 操作 |
| --- | --- |
| 桌面文件、今天的安排和月历 | 启用[桌面叠放](docs/User-Guide.md#desktop)，再勾选「显示科研总览、事务、任务日历和倒计时」。右键选择总览内容，拖标题移动，拖右下角调整大小 |
| 组会或答辩还剩多少天 | 在倒计时点「＋ 添加」，填名称和目标日期。单击已有条目可修改或删除，右键任一卡片可隐藏或恢复倒计时 |
| 计划进度、CPU 和网速 | 在[任务栏常驻条](docs/User-Guide.md#strip)点「选择指标与排列」。可以先预览「科研日程」或「精简」布局，保存后再开启 |

总览可从 12 个栏目中勾选内容，包括近 7 天专注趋势、今日用时分类、睡眠、磁盘和网络。事务默认只预告未来 30 天内的前 6 项，右键可改 7 天、90 天或不限期。完整日程保留在任务日历中。

液态玻璃有轻柔、标准、鲜明三档边缘效果。喜欢看清壁纸时选「清透」，壁纸明暗变化大时试「自动明暗」，投屏时可换「浅色高对比」。背景透明度和文字显示分开调节。

<a id="features"></a>

## 从一个课题到一篇论文

点击功能名，直接看操作步骤。**没看到个人成果、进度看板或周报？** 在「设置 → 侧栏」勾选即可。合并显示时，同组工具在页面上方切换。

| 要做的事 | 入口与用法 |
| --- | --- |
| 排一天的工作 | [今日科研与日程](docs/Features.md#today) 把三件要事放到今天，按周安排实验，设置到期提醒。[进度看板与周报](docs/Features.md#focus) 用于拖动任务、记录专注时间和回顾本周进展。 |
| 管课题和实验 | [科研条目](docs/Features.md#project) 关联文件夹和待办，[项目与版本](docs/Features.md#versions) 留存阶段副本、导出交付材料。[实验记录本](docs/Features.md#notebook) 复用步骤和条件，比较 2–6 组数据，导出 Word。 |
| 整理文献与想法 | [文献中心](docs/Features.md#papers) 读入 PDF、同步 Zotero 题录，整理摘要和文献关系。[阅读助手](docs/Features.md#reader) 可另行接入。[创作灵感与水印检测](docs/Features.md#ideas) 可以把想法转待办、查出复制文字里的隐藏字符。 |
| 找图与存素材 | [顶刊图库与宝藏库](docs/Features.md#gallery) 分开看摘要附图、主图和实验结果图。收藏图片、网页、方法与写作片段，按课题、分类和标签找回。 |
| 统一论文配色 | [科研配色库](docs/Features.md#colors) 按六种实验用途选色，从图片提色，识别当前 Origin 图里的样品，导出色板或 Python、R 代码。 |
| 画单图、拼多图 | [修改子图](docs/Features.md#style) 统一字体、刻度、线宽、误差棒和画布。[自由组图](docs/Features.md#layout) 调整多层布局。[数据作图](docs/Features.md#plot) 从 Excel、CSV、TXT 生成 SVG 或 PNG。 |
| 排投稿顺序 | [投稿追踪](docs/Features.md#submit) 排首投和备选，记录稿号、外审、截止日和转投历史。支持部分 Elsevier 稿件的在线进度查询。 |
| 回复审稿意见 | [返修工作台](docs/Features.md#revise) 按审稿人和轮次拆意见。[版本对比](docs/Features.md#diff) 把改动段落关联到具体意见，查漏后导出 Word 回复信。 |
| 看论文目标与毕业进度 | [荣誉墙](docs/Features.md#honors) 按署名、期刊层级点亮目标。[毕业与求职](docs/Features.md#graduate) 试算开题与答辩时间、核对成果、跟进大论文章节和面试。 |
| 找资料和辅助工具 | [AI 问答](docs/Features.md#ai) 可查日程、拆任务、回顾进度。[GitHub 热点与实景重建](docs/Features.md#extras) 用于跟踪仓库动态、接入 RealSpace。[桌宠和我的主页](docs/Features.md#settings) 提供桌面提醒与个人网站资料管理。 |
| 安排生活、查看电脑负载 | [财务与生活](docs/Features.md#finance) 查看资产、记录收支、比较城市成本。[系统监控](docs/Features.md#system) 回看电脑资源占用，可接入功耗和软件用时记录。 |
| 找回记录、换机 | [全局查找](docs/Features.md#navigate) 用 `Ctrl + K` 搜记录，用 `Ctrl + P` 找文件。[回收站](docs/Features.md#restore) 可恢复误删内容。[备份与手机同步](docs/Features.md#backup) 说明数据存放位置和 Android 配对。 |

### 三组实验之间有哪些差异？

在「条目与实验 → 实验记录本」记下第一组实验。第二次点「复用设置」，只改变化的条件，再录入本次测量值。勾选三组实验，点「对比实验 → 只看差异」。要带到组会上讨论，可以直接导出 Word。

![三组虚构薄膜实验按条件和测量对齐，便于逐项看差异](docs/lab-compare.png)

<details>
<summary><strong>没装 Origin？展开看如何用表格数据画出六联图</strong></summary>

打开「Origin 组图 → 数据作图」，把 Excel 表格粘进来，第一列作为 X，其余列作为 Y。保存单图，在「自由组图」选择 3 × 2，把各图放进对应的框。双击任一图层可以继续编辑，完成后导出 SVG 或 PNG。

![工作台内置数据作图与三列两行的六图布局](docs/layout-six.png)

如果已经在 Origin 合并了多层图，可先在工作台安排位置，再将 LabTalk 排版命令复制到 Origin 中执行。[查看三种作图方式](docs/Features.md#figures)
</details>

<a id="origin"></a>

## 用一张图试试 Origin 联动

| Origin 原图 | 应用论文单图模板后 |
| :---: | :---: |
| <img alt="原图右上角的图例遮住了曲线" src="docs/figure-before.png" width="420"> | <img alt="换色后的 53 × 52 mm 图窗副本" src="docs/figure-after.png" width="306"> |

上面是同一组虚构薄膜数据在 Origin 2027 中的实际导出对比。想试试按浓度自动配色，可使用下面这组示例。

1. 下载 [CSV 示例](https://raw.githubusercontent.com/Dr-SongDr-Song/grad-research-workbench/main/docs/sample-series.csv) 或直接复制下面的表。示例故意打乱了浓度顺序，数值只用于演示。
2. 在 Origin 将首列设为 X，后三列设为 Y，把 `5%`、`0%`、`1%` 填入各 Y 列的**长名称**。选中数据绘制点线图，保持图窗激活。
3. 打开工作台的 **顶刊图库 → 配色库**，点「识别 Origin 样品」或「重新识别 Origin」。选一组渐变色，看看颜色如何按浓度高低对应，同时保留原来的曲线顺序。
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

## 一篇稿件从首投到返修

在「投稿追踪」给稿件关联科研条目，把首投和备选期刊排好顺序。转投时沿用这条记录，仍能查看之前的状态时间线和审稿意见。适用的 Elsevier 稿件可绑定追踪链接，查看期刊返回的审稿进度。

![示例稿件的投稿顺序、时间线和返修进度](docs/submission.png)

**收到一封有几十条意见的邮件后，可以这样处理。**

1. 从投稿导入意见，或直接粘贴邮件，按编辑、审稿人和返修轮次整理。
2. 逐条填写修改位置、修改内容和作者回复。无需改稿的意见可标为「仅作说明」。
3. 对比原稿与修订稿，把变更片段关联回对应意见。支持 DOCX、TXT、Markdown 和直接粘贴的文字。
4. 用「检查缺漏」找出还没回复或核对的意见，预览并导出 Word 回复信。误删单条、整轮或整篇返修都能从回收站恢复。

![返修工作台示例，左侧按审稿人筛选，右侧核对修改位置和作者回复](docs/revisions.png)

<details>
<summary><strong>展开荣誉墙，看看论文、奖项和奖学金的下一步目标</strong></summary>

在「设置 → 侧栏」中开启「个人成果」。论文、奖项、奖学金、项目、知识产权、证书和其他成果都有自己的阶梯。论文可按一作、共同一作、通讯作者、其他作者区分颜色。年度篇数、目标期刊和层级突破各自记录进度。点「稿件进展」可回到投稿和返修，录用后再登记成果。[查看目标设置与成果档案](docs/Features.md#honors)

![使用虚构奖项和目标展示的荣誉墙](docs/award-wall.png)
</details>

**[跟着示例从建档到返修](docs/User-Guide.md)** · **[打开完整功能手册](docs/Features.md)**　查看每个入口、操作步骤、支持格式、外部依赖和恢复方法。

## 数据如何使用

实验记录、样品匹配和配色推荐都可在本机处理。使用外部 AI、在线内容或同步服务时，相关内容可能发送给配置的服务。公开版不附带个人工作区、账号配置、工程文件、期刊封面或论文原图。图库和配色库保留公开文献索引和色值。

打开桌面数据卡片后，任务标题、日期和指标会写入本机的桌面摘要。公开版没有个人健康数据，也不会登录手环账户。只有手动提供兼容的 `Workbench\Profile\DeskStacks\evening.json` 时，[健康页](docs/User-Guide.md#health)才有相应记录。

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

需要从源码使用 Windows 桌面叠放和任务栏常驻条时，在仓库根目录执行 `.\scripts\build-desktop.ps1` 编译辅助程序。构建便携 ZIP 请参阅 [Windows 打包说明](scripts/BUILD-WINDOWS.md)。

### 按需配置的外部组件

| 功能 | 配置方法 |
| --- | --- |
| 资源监控 | 便携包已包含采集器，默认关闭。从源码开发可在安装了 .NET Framework 4.7 引用程序集的 Windows x64 运行 `.\main\BuildResourceMeter.ps1` |
| 外网手机同步 | 自行安装 ngrok，用 `WORKBENCH_NGROK` 指向可执行文件，随后在设置中配置地址和令牌 |
| 基金采集 | 如已安装兼容工具，用 `WORKBENCH_FUND_CLI` 指向对应的命令文件 |
| 独立论文阅读助手 | 设置 `WORKBENCH_READER_DIR` 和 `WORKBENCH_READER_PYTHON` |
| RealSpace | 用 `REALSPACE_HOME` 指向已准备好 Python 虚拟环境的 RealSpace 目录 |

Windows 便携包已包含资源监控组件。ngrok、基金采集工具、独立阅读助手、RealSpace 和个人账号配置需要自行准备。修改环境变量后请重启工作台。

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
