# Grad Research Workbench

[中文](../README.md) · [Full guide in Chinese](Features.md) · [Windows x64 portable](https://github.com/Dr-SongDr-Song/grad-research-workbench/releases/download/v3.12.0/Research-Workbench-Portable-Windows-x64-v3.12.0.zip) · [Release notes and checksums](https://github.com/Dr-SongDr-Song/grad-research-workbench/releases/tag/v3.12.0)

A local-first desktop app for graduate researchers. Keep lab notes next to project files, track submissions, and match each reviewer comment to a change in the manuscript. **The desktop interface is primarily in Chinese.**

![Palette recommendations for four synthetic sample labels](origin-palette.png)

## Try it on Windows

Extract the entire ZIP into a writable folder. Launch `Workbench\ResearchWorkbench.exe`. The portable app starts with an empty workspace. Origin is optional and requires a separate installation.

- **Figures** · In Origin, import [this small example](sample-series.csv), use the first column as X and the three percentages as Y long names. Plot the series, then open **顶刊图库 → 配色库**. Select a recommended palette and apply it to a copy. The gradient follows concentration even if the columns are out of order.
- **Lab notebook** · Open **条目与实验** to associate experiments, notes and results with a project.
- **Peer review** · Open **投稿与返修 → 返修工作台** to track comments by reviewer and round. Compare two manuscript versions before submitting.

![Reviewer comments and responses using fictional data](revisions.png)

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

Keep `Workbench\Profile` private. Exit via the tray, back up the entire old folder, extract each release separately, then copy the old profile into the new `Workbench` folder before first launch. Back up linked files and Origin projects separately. Online services and sync can transfer the content you choose to share. Use synthetic samples in bug reports.

[Android companion 4.1.21](https://github.com/Dr-SongDr-Song/grad-research-workbench/releases/download/v3.12.0/Research-Workbench-Mobile-4.1.21.apk) supports schedules, assets and widgets. The Android source under `mobile/` is a separate lightweight edition with a different package ID.

[Build instructions](../README.md#从源码运行) · [Report an issue](https://github.com/Dr-SongDr-Song/grad-research-workbench/issues/new/choose) · [MIT license](../LICENSE)
