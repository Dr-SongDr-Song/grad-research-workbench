# 科研工作台 · Grad Research Workbench

在一套本地工作台里记录实验、管理文献、跟进投稿和返修、比较论文版本，并为已有的 Origin 图统一排版。仓库包含 Electron 桌面端及配套 Android 手机端源码。

| 平台 | 下载 | 使用方式 |
| --- | --- | --- |
| Windows x64 | [科研工作台 v3.10.1 便携包](https://github.com/Dr-SongDr-Song/grad-research-workbench/releases/download/v3.10.1/Research-Workbench-Windows-x64-v3.10.1.zip) | 完整解压后运行 |
| Android 8.0 及以上 | [总资产与日程 · 新版 v4.1.21 APK](https://github.com/Dr-SongDr-Song/grad-research-workbench/releases/download/v3.10.1/Research-Workbench-Mobile-4.1.21.apk) | 在安卓手机上下载并安装 |

[查看发布说明与两个安装包的 SHA-256 校验文件](https://github.com/Dr-SongDr-Song/grad-research-workbench/releases/tag/v3.10.1)

## 首次使用

1. 完整解压到一个可写的新文件夹。
2. 双击 `启动科研工作台.cmd` 或 `Workbench\ResearchWorkbench.exe`。首次运行会创建空白工作区。
3. 需要完全退出时，请从系统托盘菜单退出。避免同时打开同一工作台的多个版本。

**侧栏分组**　默认显示“日常安排”“科研与写作”“素材与工具”“个人与系统”。展开侧栏和双列图标模式都能看到标题。可在 **设置 → 侧栏 → 显示分组标题** 切换。组内排序与原来的自由排序分别保存。隐藏某一组的全部入口后，该组标题也会隐藏。

**手机端**　APK 对应安卓配套应用“总资产与日程 · 新版”，支持资产、日程和桌面小组件。需要同步时，在 Windows 端的 **设置 → 手机同步** 中配置服务，再用手机配对。请勿公开配对码或同步密码。

## 从实验到返修

| 入口 | 可完成的操作 |
| --- | --- |
| 科研条目、实验记录本 | 关联课题、记录实验过程和结论、保存实验图片与项目资料 |
| 文献中心 | 分类整理文献，从 Zotero 导入资料，关联科研条目 |
| 投稿追踪、返修工作台 | 按论文和轮次管理审稿意见、逐条回复、跟进修改进度，导出回复材料 |
| 论文版本对比 | 在本机比较 DOCX、TXT 和 Markdown 文稿，核对修改内容 |
| Origin 组图 | 统一已有图的样式、自由排列子图，或使用表格数据绘制单图 |
| 回收站、自动备份 | 恢复已移入回收站的记录、意见、整轮或整篇返修以及保存的绘图样式 |

## 一键修改 Origin 图

在 Windows 上用 Origin 2024 打开普通二维图，点选目标图层。切到工作台的 **Origin 组图 → 修改子图**，选择字体、字号、轴线、刻度、曲线、误差棒和画布尺寸，点击 **一键应用到 Origin**。支持当前层、指定层及图页内所有二维层。需要核对图名和层数时可点击“检测图窗”。

![Origin 子图样式面板，使用演示数据](docs/origin-style.png)

- 默认新建图窗副本。取消“先复制图窗”并确认后，会直接修改原图。请自行检查和保存工程。
- 修改画布尺寸会影响整页。只调整单层时，请关闭整页画布调整。联动层和等比例层会跳过图层框的尺寸设置。
- 同一个 Origin 程序可打开多张图。同时运行多个 Origin 实例时会暂停自动应用，可改用“复制 LabTalk”。
- Origin 需单独安装，工作台也可以独立运行。预览使用示例数据。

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

## 许可证

项目沿用 [MIT 许可证](LICENSE)。[CNS 图库](cns-gallery/LICENSE)及其他随附组件保留各自的许可与署名。论文原图的使用请核对原始出处及授权范围。
