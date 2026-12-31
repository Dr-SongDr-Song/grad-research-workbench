# Windows x64 便携版打包

在仓库根目录打开 PowerShell。准备 Python 3.9 或更高版本、Git、已审核的公开运行包和同一版本编译的三个辅助程序。打包只用 Python 标准库，在本地完成。

## 1. 准备运行环境

将公开发布的 `Research-Workbench-Portable-Windows-x64-v3.12.0.zip` 原文件放到仓库外的 `release-input` 目录。保留 ZIP 原样，不需要解压或启动。

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath ..\release-input\Research-Workbench-Portable-Windows-x64-v3.12.0.zip
```

预期 SHA-256 为 `6302b5c82cb035c1980eb79c8b7a8112fcabba673971ac76b1a6ef7ad1b7c3da`。脚本会核对该值和 Electron 版本。更换运行包时，应重新检查归档结构、依赖和许可证，审核后再更新脚本中的固定校验值及白名单。

## 2. 准备辅助程序

安装 .NET SDK 8 或更高版本、.NET Framework 4.7 开发包与 Windows SDK。桌面组件使用 WPF，通过 SDK 自带的 Roslyn 编译。以下命令一次构建三个程序并运行桌面回归检查。

~~~powershell
& .\scripts\build-desktop.ps1 -BinDir ..\release-input\bin -Test
node --test tests/workbench.test.js tests/desktop.test.js
~~~

将当前公开版源码编译的 `DeskStacks.exe`、`ResourceMeter.exe` 和 `TrayBand.exe` 一并放进 `..\release-input\bin`。脚本只按这三个文件名取程序，并将其放进 `Workbench\resources\app\main`。可用下列命令单独构建资源监控组件。

```powershell
New-Item -ItemType Directory -Force -Path ..\release-input\bin
& .\main\BuildResourceMeter.ps1 -Output ..\release-input\bin\ResourceMeter.exe
```

请使用与准备发布的代码一致的编译结果。打包器会检查程序是否存在及其文件头，无法根据文件头确认编译来源。

## 3. 核对 Git 暂存区

使用干净的发布检出，或者先逐项审核并暂存要发布的更改。检查 `package.json` 的版本以及新增的桌面、任务栏和界面文件。

```powershell
git status --short
git diff --cached --stat
git show :package.json
```

打包器通过 Git 索引和对象库获取文件内容，仅读取暂存版本。未暂存修改、本机新建文件和已忽略的目录不会进入主程序。若某个文件只暂存了一部分，发布的也是暂存部分。编译辅助程序时应使用相同的代码快照。

## 4. 打包和验证

输出目录中不能已有同名的 ZIP 或校验文件。可按需修改以下路径。

```powershell
python .\scripts\build-portable.py -RuntimeZip ..\release-input\Research-Workbench-Portable-Windows-x64-v3.12.0.zip -BinDir ..\release-input\bin -OutDir ..\release-output
if ($LASTEXITCODE -ne 0) { throw '打包失败' }
$zip = '..\release-output\Research-Workbench-Portable-Windows-x64-v3.13.0.zip'
$expected = ((Get-Content -LiteralPath "$zip.sha256" -Raw) -split '\s+')[0]
if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $expected) { throw '校验失败' }
```

文件名中的版本号取自暂存的 `package.json`。后续版本请相应修改校验示例中的文件名。脚本会在写完后检查 ZIP 各项的 CRC，并生成相邻的 `.zip.sha256` 文件。

从目标 ZIP 解压一个测试副本，运行「启动科研工作台.cmd」。检查首次启动、主界面、桌面叠放、任务栏、资源监控和退出流程。发布时使用原始 ZIP 和校验文件，保留测试副本在本地。

## 包中包含的文件

- 旧版运行包仅提供启动脚本、Electron 文件及语言包、便携标记、PDF 解析所需的 Node 模块、资产模块的 Python 运行环境，以及这些组件附带的许可证。
- 应用内容由暂存的入口、主进程、渲染界面、公开图库和许可证组成。新增运行时目录或文件类型需先检查 `approved_app()` 的白名单。
- 使用说明按版本重新生成。旧版业务代码、个人配置、账户状态、备份、开发工具、移动端构建产物和可选外部软件不随运行包复制。
