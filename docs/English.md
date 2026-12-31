# Grad Research Workbench

[中文](../README.md) · [Tutorial in Chinese](User-Guide.md) · [Illustrated guide](Features.md) · [Windows x64 portable](https://github.com/Dr-SongDr-Song/grad-research-workbench/releases/download/v3.13.0/Research-Workbench-Portable-Windows-x64-v3.13.0.zip) · [Release notes](Release-3.13.0.md) · [Download page](https://github.com/Dr-SongDr-Song/grad-research-workbench/releases/tag/v3.13.0)

A local-first desktop app for graduate researchers. Keep lab notes next to project files, track submissions, and match each reviewer comment to a change in the manuscript. **The desktop interface is primarily in Chinese.**

**New in Windows v3.13.0** · Choose which research summaries to show on your desktop, keep a countdown to a talk or submission in view, and check your schedule from the taskbar. These features are disabled by default in a new workspace.

![Palette recommendations for four synthetic sample labels](origin-palette.png)

## Try it on Windows

Extract the entire ZIP into a writable folder. Launch `Workbench\ResearchWorkbench.exe`. The portable app starts with an empty workspace. Origin is optional and requires a separate installation.

- **Figures** · In Origin, import [this small example](sample-series.csv), use the first column as X and the three percentages as Y long names. Plot the series, then open **顶刊图库 → 配色库**. Select a recommended palette and apply it to a copy. The gradient follows concentration even if the columns are out of order.
- **Lab notebook** · Open **条目与实验** to associate experiments, notes and results with a project.
- **Peer review** · Open **投稿与返修 → 返修工作台** to track comments by reviewer and round. Compare two manuscript versions before submitting.

![Reviewer comments and responses using fictional data](revisions.png)

## Set up the desktop

Open **设置 → 桌面** (Settings → Desktop) or choose **桌面与任务栏设置** from the tray menu. The desktop organizer and taskbar strip work independently.

| Goal | How to set it up |
| --- | --- |
| Organize files | Enable **桌面叠放** to group existing desktop files. Turning it on leaves the files in place. File operations affect the real files. |
| See the day at a glance | Enable **显示科研总览、事务、任务日历和倒计时**. Right-click the overview to choose daily plans, focus time, review responses or system metrics. Drag a card by its title and resize it from the lower-right corner. |
| Keep a date visible | Click **＋ 添加** on the countdown, enter a title and choose a date. Click an entry to edit or remove it. The agenda shows up to six upcoming items within 30 days by default. |
| Reduce visual clutter | Choose a subtle, standard or prominent glass edge. Right-click a lower card to choose a clear, adaptive or high-contrast background. |
| Watch the taskbar | Select **选择指标与排列** to preview the two-row layout. Enable **任务栏常驻条** when ready. The strip follows the primary system tray, paginates when space is tight and hides when no column fits. Scroll to turn pages or click a metric to open its tool. |

The optional health view reads a compatible summary you supply at `Workbench\Profile\DeskStacks\evening.json`. No personal records ship with the app. The public build does not sign in to a health service or sync a wearable. See the [desktop tutorial](User-Guide.md#desktop) and [health data notes](User-Guide.md#health) in Chinese.

## What you can do

The links below open the illustrated guide in Chinese. Turn on hidden pages such as **个人成果** (achievements) in **设置 → 侧栏**.

| Workflow | Features |
| --- | --- |
| [Projects and daily work](Features.md#today) | Link existing folders, keep milestone copies, export a handover folder, plan your week and draft a progress report. Use Ctrl+K to search records or Ctrl+P to find files. |
| [Experiments](Features.md#notebook) | Reuse conditions and steps without copying old results. Compare two to six runs side by side, show only differences and export to Word. |
| [Reading and writing](Features.md#papers) | Import PDF text, sync Zotero metadata in read-only mode, annotate papers, capture ideas and inspect invisible Unicode characters. Optional model services can summarize text and help plan tasks. |
| [Inspiration and color](Features.md#gallery) | Browse an index of graphical abstracts and research figures, organize references by project, extract colors from your own images and export palettes for Origin, Python or R. Access to original figures depends on the source. |
| [Plotting](Features.md#figures) | Paste a table or load CSV or TXT data. Plot lines, scatter plots or columns, arrange panels and export SVG or PNG without Origin. For existing Origin layers, generate LabTalk layout commands. |
| [Submission and review](Features.md#submit) | Rank target journals, retain the submission timeline, check eligible Elsevier manuscripts, compare DOCX revisions and link changed passages to a reviewer’s comment. Export the response letter to Word. |
| [Milestones](Features.md#honors) | Set authorship and journal targets, track awards, plan thesis chapters and follow up on job applications. |
| [Optional tools](Features.md#extras) | Follow GitHub releases, connect RealSpace, track expenses, estimate living costs and inspect local system resource usage. |
| [Recovery](Features.md#restore) | Restore supported records from the recycle bin, including a whole revision round. The portable edition retains the ten most recent automatic backups. |

![Six charts arranged with the built-in editor using synthetic data](layout-six.png)

## Origin compatibility

We tested line, scatter, line + symbol, column and bar plots with OriginPro 2027 on Windows. The app reads one active 2D layer, recommends colors for up to 12 series and checks colors after refreshing. It keeps plots grouped and switches the group to independent editing. Check the legend, marker styles and exported figure before saving. Use one running Origin instance.

## Data and updates

Showing desktop cards writes a local summary with task titles, dates and selected readings. Switch off card display to clear that summary. Keep `Workbench\Profile` private. Exit via the tray, back up the entire old folder, extract each release separately, then copy the old profile into the new `Workbench` folder before first launch. Back up linked files and Origin projects separately. Online services and sync can transfer the content you choose to share. Use synthetic samples in bug reports.

[Android companion 4.1.21](https://github.com/Dr-SongDr-Song/grad-research-workbench/releases/download/v3.12.0/Research-Workbench-Mobile-4.1.21.apk) supports schedules, assets and widgets. The Android source under `mobile/` is a separate lightweight edition with a different package ID.

[Build instructions](../README.md#从源码运行) · [Report an issue](https://github.com/Dr-SongDr-Song/grad-research-workbench/issues/new/choose) · [MIT license](../LICENSE)
