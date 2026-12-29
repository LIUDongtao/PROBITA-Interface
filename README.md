# PROBITA — Module Commerce & Stratégie Commerciale

**V0.4 — 企业销售分析、商业机会识别与混合数据库同步系统**

2026-12-30 · Groupe 2 · Windows 本地开发版

## 1. 项目介绍

PROBITA 帮助销售管理人员从发票明细、客户资料、产品成本和合同价格中识别值得核查的商业问题。使用者可以从一条异常信号追溯到相关发票，查看计算依据，记录处理状态和评价，为后续商业战略提供依据。

本项目负责 Groupe 2 的销售方业务。采购方模块由其他团队负责，Commerce 通过产品资料使用已有成本字段。当前在浏览器中运行，最终交付目标是独立桌面 App。

> 只使用获准的合成测试数据。演示登录不提供真实身份认证。服务仅绑定本机，请勿对外开放。

## 2. 当前版本

| 状态 | V0.4 的范围 |
|---|---|
| 已实现 | Excel 上传、Python 实时分析、质量检查、商业信号、机会详情、发票追溯、状态与评价、PostgreSQL 持久化、版本和历史、CSV 与基础 PDF 导出 |
| 演示 | 登录、企业资料、静态分析样例、战略建议与行动排序 |
| 模拟测试 | 本地优先保存、事务性 Outbox、第二个本机 PostgreSQL 实例、自动重试、回执校验、存储和同步状态 |
| 待接入 | 正式认证及权限、真实 Neon 同步、战略模型、完整战略报告、桌面封装 |

**Analyse réelle** 表示上传文件后实际运行引擎。开发验收使用合成文件。**Mode démonstration** 读取预生成 JSON，不发起业务写入，也不显示虚假的报告保存状态。

## 3. 软件工作流程

```mermaid
flowchart TD
    A["Connexion · 演示登录"] --> B["Profil · 企业资料"]
    B --> C["导入 Excel"]
    C --> D{"数据质量检查"}
    D -->|拒绝| E["显示原因，停止分析"]
    D -->|通过| F["Python Commerce 分析"]
    F --> G["SR 商业信号"]
    G --> H["Fiche opportunité · 机会详情"]
    H --> I["处理状态与 Avis"]
    G --> J[("本地 PostgreSQL")]
    I --> J
    J --> K["Outbox · 合成样本"]
    K --> L["模拟云端同步"]
    J --> M["Historique · 重开报告和导出"]
    L -->|更新同步状态| M
    G -.-> N["ISC 指标 · 待接入"]
    N -.-> O["ST 触发 · 待接入"]
    O -.-> P["S-STRAT 建议 · 待接入"]
    P -.-> Q["优先行动计划 · 待接入"]
    Q -.-> R["完整战略报告 · 待接入"]
```

企业资料用于了解演示企业，无需先编辑资料才能导入。报告在服务返回成功之前完成本地提交。用户可以随时重开本地报告，导出无需等待同步。

## 4. 软件功能

### Connexion — 用户登录

使用登录页所示演示账号进入应用。浏览器会话保存登录标记和最近一次真实分析的编号。顶部显示演示用户角色。退出清除当前会话选择，本地历史仍可重新打开。后端的测试身份由服务器配置，不能依赖浏览器登录做权限判断。

### Accueil — 首页

首页展示企业名称、规模、行业、营业额和员工数量，顶部显示当前角色。快捷入口通往导入、结果、机会、战略建议、行动计划和报告。企业信息来自演示资料，不会随上传的销售额变化。

### Profil de l’entreprise — 企业资料

菜单中的 **Profil entreprise** 提供只读资料视图，方便核对当前演示企业。自动规模分类和按企业资源调整战略尚未实现。

### Importation des données — 数据导入

1. 通过 **Télécharger le modèle Excel** 下载模板。在第一个工作表按顺序放置四段数据，标题位于 B 列。实际验收使用原始合成工作簿。
2. 选择或拖入一个非空的 `.xlsx` 文件，最大 15 MiB。点击 **Importer et analyser**，等待上传、分析和本地事务结束。界面显示不定进度条、成功提示、拒绝原因或系统错误。
3. 检查有效行和排除行。对已有业务键的更正，先核实文件，再选择 **Confirmer la nouvelle version**。系统保留历史版本。

| 工作表区域 | 用途 |
|---|---|
| Référentiel produits | SKU、产品说明、成本及参考价格 |
| Référentiel clients | 客户编号及分群 |
| Grille tarifaire | 客户与产品的合同价格、折扣及生效日 |
| Lignes de factures de vente | 发票号、行号、日期、客户、SKU、数量、净价及金额 |

缺少 `customer_id` 或 `unit_price_net` 会触发 R-ENT-1 整体拒绝。其他必需表头、ERP 行键及重复键也会检查。日期不可读、数量为零、金额不一致等问题会进入质量检查。查看 **Motifs d’exclusion** 确认对应行和原因。服务离线时不会自动切换为演示结果。

### Aperçu des résultats — 商业分析结果

显示分析期间、总行数、有效与排除行数、排除原因、全局置信度、信号数量和不可分析项目。DQ 按有效行数除以总行数计算，保留一位小数。缺少计算依据时查看 **Données non analysables**。可按客户、产品或规则搜索，按规则和置信度筛选，按潜在金额、置信度或规则排序。

下表按 V0.4 的 `probita_commerce/rules.py` 概括实际检查方向。规则的时间窗口使用引擎内置参照日期，不应解读为相对今天的滚动预测。

| 规则 | 检查内容 | 规则 | 检查内容 |
|---|---|---|---|
| SR001 | 同一 SKU 的净价离散程度 | SR009 | 同一范围反复出现 SR006 超限 |
| SR002 | 同一 SKU 在不同客户群的平均净价差异 | SR010 | 净售价低于产品加权平均成本 |
| SR003 | 客户折扣中位数相对同一 SKU 客户中位水平偏高 | SR011 | 成本上涨未充分反映在售价中 |
| SR004 | SKU 前后期间净价中位数下降 | SR012 | 前后期间毛利率中位数下降 |
| SR005 | 客户与 SKU 组合的销量下降 | SR013 | 客户与 SKU 组合持续出现负毛利 |
| SR006 | 实际折扣超过合同折扣容差 | SR014 | 销售额集中于单一客户 |
| SR007 | 无对应客户与 SKU 合同价表却给予折扣 | SR015 | 整体销售额跨期间下降 |
| SR008 | 按日期排序后，后半段折扣中位数上升 | SR016 | 发票净价偏离折后目标价 |

置信度与金额分别展示。销量和集中度等风险信号可能没有金额，不能以零收益代替。

### Opportunités commerciales — 商业机会详情

点击列表中的业务范围打开 **Fiche opportunité**。核对信号编号、规则、客户或产品范围、问题描述、潜在金额上限、置信度、涉及行数和引擎提供的计算依据。在 **Factures concernées** 中查看去重后的发票编号。部分汇总信号没有逐张发票引用。

真实报告可选择 **À traiter、En cours、Traitée、Écartée**，并填写 **Avis**（Pertinent 或 Peu pertinent）。点击 **Enregistrer** 后追加到本地历史。同一租户和 `business_key` 的反馈在不同版本间共享，回看旧报告也能看到后续跟进。演示评价只在当前浏览会话保留。Impact / Effort 尚未计算，显示 **Non renseigné**。

### Indicateurs ISC — 商业战略指标

现有页面保留导航和待接入提示。未来用于聚合商业战略指标，为触发条件提供依据。当前没有真实 ISC 计算。

### Recommandations stratégiques — 商业战略建议

计划以 SR 信号和 ISC 指标为输入，使用 ST 触发条件选取 S-STRAT 战略建议，供用户核查。当前显示演示方向、优先级及说明，未根据上传报告生成建议。

### Plan d’action priorisé — 优先行动计划

现有表格演示行动、排序、优先级、预期影响及难度。未来结合 Impact、Effort、企业资源和潜在价值安排优先级。当前排序为示例，矩阵仍待实现。

### Rapports — 报告及导出

**Rapports** 页面预留给完整战略报告。已可用的导出入口分布在业务页面：

- 在结果或机会列表导出信号 CSV、质量报告 CSV。两者使用 UTF-8 BOM、分号分隔，适合在 Excel 中打开。
- 在机会详情选择 **Exporter en PDF**，通过浏览器打印对话框保存单份机会。
- 在导入页下载 Excel 模板。完整战略报告和 AI 辅助报告尚未实现。

### Historique — 历史记录

最多列出最近 500 个非演示导入批次，显示时间、文件名、DQ、存储和同步状态。点击 **Ouvrir** 重新获取已完成报告。缺少期间的整体拒绝只留审计记录，不创建可重开的报告。

### Paramètres — 数据库及同步管理

**Base de données et synchronisation** 显示两个实例的连接状态、上次成功时间、待处理、失败和冲突任务数。**Synchroniser maintenant** 立即执行一轮，**Actualiser l’état** 刷新状态，**Réessayer les synchronisations échouées** 重试失败任务，**Consulter les détails** 最多显示 100 次尝试。最近一次历史错误可在恢复成功后继续保留。

### 全局数据库状态栏

顶部状态栏可进入设置。每份报告单独显示最近确认时间和保存情况。

| 状态 | 如何理解 |
|---|---|
| Disponible / Indisponible | 当前实例可用或不可用，不证明某份报告已经写入 |
| Enregistré / Non enregistré / Non confirmé | 该份报告已有提交确认、尚未保存或写入结果待核实 |
| À jour / En attente / En cours | 已确认、正在排队或正在处理。报告已保存时，后续评价仍可能等待同步 |
| Échec / Conflit | 上次尝试失败或版本存在差异。冲突需人工核查，不自动覆盖 |
| Non vérifié / Désactivée / Local uniquement | 状态未知、目标关闭或报告不在允许同步的范围内 |

## 5. 数据库架构

两个 PostgreSQL 实例各自使用以下 14 张业务表。表结构相同，数据和编号独立。

| 表 | 用途 |
|---|---|
| tenants | 企业租户、启用状态及企业资料 |
| users | 租户用户、角色、导入权限及启用状态 |
| sales_assignments | 按客户和月份分配销售人员 |
| import_batches | 导入文件摘要、原始数据、质量、期间和发布序号 |
| products | 按批次保存 SKU、成本及价格版本 |
| customers | 按批次保存客户和客户群 |
| price_grids | 按客户、产品及生效日保存合同价格 |
| invoice_lines | 保存销售发票行、来源系统和业务行键 |
| analysis_runs | 保存分析快照、输入清单、引擎版本、参数及质量摘要 |
| signals | 保存 SR 信号、业务键、金额、置信度与来源行，预留 ST |
| indicators | 为战略指标值、范围和缺失字段预留 |
| strategies | 为战略建议、信号引用及人工复核信息预留 |
| status_history | 追加状态变化、评价、操作人和时间 |
| audit_logs | 记录本实例的业务操作及结果 |

发布批次按租户分配 `publish_seq`，相同内容复用已有行，更正生成新版本。分析记录使用 `snapshot_seq` 和输入清单追溯当时的数据。租户与批次、分析或用户组成复合外键。Repository 在事务内设置受限角色和租户上下文，强制行级安全（RLS）。历史保护触发器限制修改已完成版本。数据库重启后保留报告和队列。

| V0.4 同步表 | 所在位置 | 用途 |
|---|---|---|
| sync_outbox | 仅源库 | 事件 UUID、报告和反馈引用、状态、次数及下次尝试时间 |
| sync_attempts | 仅源库 | 各次尝试的时间、状态与安全错误摘要 |
| sync_receipts | 仅模拟目标库 | 已提交事件、目标记录映射与内容指纹 |

## 6. 混合数据库同步机制

```mermaid
flowchart LR
    UI["React / TypeScript"] --> API["FastAPI"]
    API --> ENG["Python Commerce Engine"]
    ENG --> REP["Repository"]
    REP --> DB[("本地 PostgreSQL · 55432")]
    DB -->|同一事务| OB["Transactional Outbox"]
    OB --> S["Sync Service"]
    S --> T[("模拟云端 PostgreSQL · 55433")]
    T --> ACK["提交回执"]
    ACK --> ST["更新本地同步状态"]
    ST --> API
    S -.-> N["Neon · 未来经授权接入"]
```

- **Local-first**：FastAPI 在同一事务内保存业务数据和符合条件的待同步事件。模拟云端停机时，本地仍可分析和保存反馈。本地事务失败则不确认保存。
- **自动恢复**：FastAPI 运行时每 5 秒处理一轮，每轮最多 25 项。失败后按 5、10、20、40、80、160、300 秒退避。关闭服务后队列仍在，重启继续。
- **幂等交付**：目标按已知合成文件摘要重放导入，用目标库的外键重建快照，比较行摘要、信号、金额和引用。业务结果和 UUID 回执一起提交。若本地确认前进程退出，恢复时先核对回执，避免重复插入。
- **冲突处理**：比较前序事件和目标独立写入，发现版本分歧时保留双方记录并暂停队列。用户和权限不跨库复制，各库独立审计。

当前只有指定合成工作簿的实际分析及关联反馈可以入队。两个实例位于同一台电脑，模拟同步不能替代独立备份。Neon 只完成 TLS 技术连接与目录结构只读检查，未启用真实写入、云端恢复或多设备双向同步。

## 7. 技术栈

以下版本来自交付时本机的安装结果，前端锁文件和后端依赖范围分别见 [package-lock.json](Interface/package-lock.json) 和 [requirements.txt](Backend/requirements.txt)。

| 层次 | 技术与职责 |
|---|---|
| 前端 | React 19.3.1、TypeScript 6.0.3、Vite 8.4.6，负责法语页面、文件上传及状态刷新 |
| 后端 | Python 3.12.16、FastAPI 0.170.3、Uvicorn 0.58.0、openpyxl 3.1.5，提供 REST API 和 Swagger UI |
| 存储 | PostgreSQL 16.16、psycopg 3.3.11、Repository、RLS 和 Transactional Outbox |
| 验证 | Python 验收脚本、FastAPI TestClient、Playwright 与 Chrome、TypeScript 构建和 ESLint 10.17.0 |
| 未来桌面端 | Electron，当前尚未打包 |

## 8. 项目目录

```text
Projet-PING/
├── README.md
├── Interface/
│   ├── public/commerce/         # 五份演示 JSON 和 Excel 模板
│   ├── src/
│   │   ├── components/         # 品牌组件
│   │   ├── layouts/            # 顶栏与侧边导航
│   │   ├── mocks/              # 演示账号及企业资料
│   │   ├── pages/              # 登录、导入、报告、机会、历史、同步
│   │   ├── routes/             # 导航定义
│   │   ├── services/           # 请求、会话与 CSV 导出
│   │   ├── types/              # 数据契约
│   │   └── App.tsx
│   ├── package.json
│   ├── README.md
│   └── 更新日志.txt
└── Backend/
    ├── database/               # 业务结构、索引、RLS、种子与同步 SQL
    ├── jeux_test/              # 五份原始合成工作簿
    ├── probita_commerce/       # 导入、质量、规则、引擎和 Repository
    ├── api.py                  # FastAPI 入口
    ├── main.py                 # Commerce 命令行入口
    ├── local_db.py             # 本机源库
    ├── sandbox_db.py           # 本地迁移与模拟目标
    ├── sync_service.py         # 队列消费、回执和校验
    ├── inspect_neon.py         # 经授权的独立只读诊断
    ├── test_recette.py
    ├── test_repository.py
    ├── check_api.py
    ├── check_sync.py
    ├── check_ui.py
    ├── requirements.txt
    ├── README.md
    ├── README_DB.md
    ├── API.md
    └── SYNC.md
```

## 9. Windows PowerShell 安装与启动

以下以仓库位于 `D:\Projet-PING` 为例。其他路径请替换根目录。无需激活虚拟环境或更改 PowerShell 执行策略。

### 全新安装

准备 Windows x64、Python 3.12、Node.js 和 npm。安装过程需要联网下载依赖。先阅读 [API 安装说明](Backend/API.md) 和 [同步迁移说明](Backend/SYNC.md)。

**只有全新、无现有数据的目录才执行以下初始化步骤。** 已有环境直接跳至下一节。初始化程序自行创建本机配置，不要预先复制 `.env.example` 或任何共享库配置。

```powershell
Set-Location D:\Projet-PING\Interface
npm.cmd ci

Set-Location D:\Projet-PING\Backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
npm.cmd install --prefix .local --ignore-scripts --no-audit --no-fund @embedded-postgres/windows-x64@16.16.0-beta.19
.\.venv\Scripts\python.exe local_db.py init
.\.venv\Scripts\python.exe sandbox_db.py migrate
.\.venv\Scripts\python.exe sandbox_db.py init
```

两个初始化脚本会启动对应实例。保持源库配置 `DB_MODE=local`，在后端生成的本地配置中添加一行 `SYNC_MODE=mock` 以启用模拟同步。配置为 `off` 或省略时停止发送。目标配置由脚本独立生成。已有 V0.3 升级时按 [SYNC.md](Backend/SYNC.md) 迁移，不重复初始化源库。

### 已有环境

终端一先进入后端并检查端口。端口占用只能说明有进程监听，可进一步用下方健康检查核对服务。

```powershell
Set-Location D:\Projet-PING\Backend
Get-NetTCPConnection -State Listen -LocalPort 55432,55433,8000,5173 -ErrorAction SilentlyContinue
```

**仅在对应数据库尚未运行时执行对应的一行**。源库地址为 `127.0.0.1:55432`，模拟目标为 `127.0.0.1:55433`。

```powershell
.\.venv\Scripts\python.exe local_db.py start
.\.venv\Scripts\python.exe sandbox_db.py start
```

在终端一启动 FastAPI。模拟目标离线时可继续使用本地功能。

```powershell
.\.venv\Scripts\python.exe test_repository.py --api
.\.venv\Scripts\python.exe -m uvicorn api:app --host 127.0.0.1 --port 8000
```

终端二启动前端：

```powershell
Set-Location D:\Projet-PING\Interface
npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

打开 [PROBITA](http://127.0.0.1:5173/)。默认上传地址为 `http://127.0.0.1:8000/commerce/analyses`，可用 `VITE_COMMERCE_ANALYSIS_URL` 指定完整集合地址。数据库凭据只能由后端管理。

退出时分别用 Ctrl+C 结束前后端。若需要停止本机实例，在 Backend 目录运行相应的 `local_db.py stop` 或 `sandbox_db.py stop`，使用相同的虚拟环境解释器。

| 现象 | 建议 |
|---|---|
| 重复启动 PostgreSQL 失败 | 先核对端口及现有进程，再确认是否需要启动 |
| WinError 10048 | 通常为端口已占用。检查是否已有 FastAPI 或 Vite 实例，避免重复启动 |
| 找不到 .venv | 用 `Get-Location` 核对当前是否为 Backend，再检查虚拟环境是否已安装 |
| 云端不可用 | 核对 mock 模式和 55433 端口。在设置页查看失败原因，恢复后等待自动重试 |

不要通过删除数据库文件、清空历史、重复初始化或更改安全策略处理启动失败。

## 10. REST API

基址为 `http://127.0.0.1:8000`。启动后可在 [Swagger UI](http://127.0.0.1:8000/docs) 核对接口。机密信息不应放入请求参数。

| 方法 | 路径 | 用途 |
|---|---|---|
| GET | `/health` | 服务进程是否可用 |
| GET | `/health/db`、`/health/local` | 本地连接、测试身份和 RLS 检查 |
| GET | `/health/cloud` | 模拟实例可用性，关闭时 ok 为 null |
| POST | `/commerce/analyses` | multipart/form-data 上传，字段名 file。仅在用户确认更正后加 approve_changes=true |
| GET | `/commerce/analyses` | 最近最多 500 个批次及可用报告 ID |
| GET | `/commerce/analyses/{aid}` | 读取一份报告及关联跟进信息 |
| GET | `/commerce/analyses/{aid}/opportunites/{sid}` | 按分析 ID、信号 ID 查询机会 |
| POST | `/commerce/analyses/{aid}/opportunites/{sid}` | JSON 提交 statut 和可选 avis，返回更新后的报告 |
| GET | `/sync/status` | 任务计数、最近成功时间、最近错误和各报告状态 |
| GET | `/sync/history` | 最近 100 次同步尝试 |
| POST | `/sync/run` | 立即尝试处理队列。加 `?retry=true` 重试失败任务 |

HTTP 200 且 `rejet=true` 表示业务拒绝，应展示 `motifs`，此时 DQ 为 null。409 可表示导入更正需要确认或模拟同步未启用。413、415、422 分别提示大小、格式或输入问题。403、404 表示权限不足或记录不存在。500、503 表示系统错误或服务不可用，保存结果需核实。同步返回 `processed=0` 不等于全部成功，应查 `/sync/status`。

## 11. 测试与用户验收

### 本次发布前复核

在 Backend 运行 `test_recette.py`，五组结果均通过。已核对 FastAPI 路由、执行 `test_repository.py --api` 只读检查并读取本地与模拟目标状态。前端执行 `npm.cmd run build` 和 `npm.cmd run lint` 均通过。

| 数据集 | DQ | 信号数 | 结果 |
|---|---:|---:|---|
| Jeu 1 | 100% | 28 | 通过 |
| Jeu 2 | 99.1% | 28 | 通过 |
| Jeu 3 | 81.7% | 14 | 通过 |
| Jeu 4 | 57.4% | 15 | 通过 |
| Jeu 5 | 不适用 | 0 | 缺少 customer_id、unit_price_net，按 R-ENT-1 拒绝 |

### V0.4 开发阶段自动化记录

以下测试在开发阶段通过。发布整理期间为保护已有历史，未重跑涉及写入、停库或进程中断的脚本。

| 脚本 | 已验证内容 |
|---|---|
| test_repository.py | 回滚事务、角色、跨租户隔离、版本更正、快照和报告回读 |
| check_api.py | 真实 multipart 上传、原引擎结果比对、拒绝、反馈和错误处理 |
| check_sync.py | 离线保存、退避、自动恢复、幂等重放、两端回滚、冲突和重启持久性 |
| check_ui.py | Chrome 登录、上传、历史、状态与评价、设置、演示隔离、模板、CSV 和 PDF |

开发结束时曾有 13 份合成报告、27 个已确认同步事件和 27 条回执。这是当时的测试快照，实时数据以本机界面为准。重跑集成测试前请阅读 [测试说明](Backend/API.md)，仅在隔离测试环境执行。

### 用户手动验收

用户已确认前端正常运行、顶部状态正确显示、历史报告可打开。停止模拟实例后出现 **Indisponible**，本地仍可保存商业机会状态和评价，同步显示 **En attente**。重新启动模拟实例后同步恢复正常。该实验验证了本机模拟目标的离线流程。

## 12. 商业原则

> Un signal n'est pas une garantie de gain — Potentiels = bornes maximales, non cumulables. La décision reste humaine.

商业信号用于提示核查方向，不保证收益。不同规则可能引用同一笔交易，因此各项潜在金额上限不可直接相加。用户需要结合合同、客户关系和执行条件作出最终决策。

## 13. 当前限制

- 登录仍为演示，真实身份认证及正式用户权限管理尚未完成。
- Neon 正式同步未启用。云端恢复、多设备双向同步尚未实现。
- ISC、ST、S-STRAT 未接入，企业规模适配、Impact / Effort 和战略优先级尚未计算。
- 完整战略报告和 AI 辅助报告尚未实现。CSV 导入支持不完整，界面仅开放 Excel。
- 窄窗口下历史表格的日期、文件名、表头和按钮可能过度换行。数据库启动仍需手动检查服务与工作目录。
- Electron 桌面封装与安装包尚未完成。与 Groupe 1 的集成仍待进行。

## 14. 后续开发路线

以下为暂定计划，可按组员模型交付进度及授权情况调整。

| 版本 | 计划 |
|---|---|
| V0.5 | 真实身份认证、用户权限、界面优化及一键启动 |
| V0.6 | 经授权的 Neon 正式同步及云端恢复 |
| V0.7 | ISC、ST、S-STRAT 战略模型集成 |
| V0.8 | 完整商业战略报告 |
| V0.9 | Electron 桌面应用及安装包 |
| V1.0 | 系统集成、测试及正式交付 |

## 15. 相关文档

- [中文更新日志](Interface/更新日志.txt)
- [前端说明](Interface/README.md)
- [Commerce 引擎说明](Backend/README.md)
- [FastAPI、安装与测试](Backend/API.md)
- [同步架构、迁移与安全边界](Backend/SYNC.md)
- [数据库说明](Backend/README_DB.md)
- [Excel 标准模板](Interface/public/commerce/modele-commerce.xlsx)
