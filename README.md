# Grad Research Workbench（科研工作台）

面向工科研究生的个人智能科研工作台，基于 Electron 构建，支持本地数据管理、文献与投稿追踪、科研绘图与 CNS 图库浏览、AI 助手集成以及配套 Android 移动端同步。

## 目录结构

- `main/`：Electron 主进程服务（本地存储、AI 服务、Zotero/PDF/GitHub 追踪、项目工作区、日程提醒、资产与移动端同步服务等）
- `renderer/`：桌面端前端界面（HTML / CSS / JS 与静态资源）
- `preload.js`：Electron 预加载桥接脚本
- `cns-gallery/`：内置 CNS 论文配图图库（MIT License）
- `mobile/`：配套 Android 移动端源码与构建脚本（`build.ps1`）

## 本地运行（桌面端）

前置条件：Node.js 18+

```bash
npm install
npm start
```

开发模式：

```bash
npm run dev
```

## 构建移动端 APK

进入 `mobile/` 目录，配置 `ANDROID_SDK_ROOT`（或 `ANDROID_HOME`）与 `JAVA_HOME` 后运行：

```powershell
.\build.ps1 -OutputFile .\Research-Workbench-Mobile.apk
```

> 说明：仓库不包含个人数据（`Profile/`）、签名密钥（`mobile/signing/`）及本地运行时二进制文件。首次运行 `mobile/build.ps1` 会自动在本地生成测试签名密钥。

## License

MIT License
