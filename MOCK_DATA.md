# AI病历质控系统 Mock 数据说明

## 1. 数据边界与读取方式

- 页面只通过 `src/services` 读取数据，不直接引用 `src/mocks`。
- `src/mocks/data.ts` 保存初始数据与角色/菜单配置。
- `src/mocks/scenarios.ts` 保存联调场景参数。
- `src/services/dataService.ts` 是页面数据适配层；后续替换真实接口时保持方法签名不变。
- 原型使用 `localStorage` 保存少量流程状态，便于同一浏览器切换角色演示：
  - `qc_mock_patient_overrides_v1`：病历提交、归档、解锁后的状态覆盖。
  - `qc_mock_audit_extra_v1`：解锁、提交、归档新增的审计记录。
  - `qc_mock_issue_status_v1`：一键修改、逐问题整改和申诉后的问题状态。
  - `qc_mock_issue_note_v1`：反馈误报时填写的必填原因，按问题 ID 保存。
  - `qc_mock_message_overrides_v1`：整改提交与质控复核后的轮次状态。
  - `qc_mock_scenario_v1`：当前身份与异常场景。
  - `qc_auth_session_v1`：当前登录会话。

## 2. 认证与权限数据

### 2.1 用户 `users`

| 字段 | 说明 | 示例 |
| --- | --- | --- |
| `id` | 用户主键 | `doctor_li` |
| `name` | 姓名 | `李舒然` |
| `account` | 医院工号 | `D100238` |
| `roleCode` | 业务角色 | `doctor` |
| `roleName` | 角色名称 | `住院医师` |
| `deptCode` / `deptName` | 科室 | `D-CARD` / `心病科` |
| `status` | 账号状态 | `active` / `disabled` |
| `workbench` | 工作台 | `doctor` / `management` / `null` |
| `visitScope` | 医生接诊范围 | `outpatient` / `inpatient` / `null` |

演示身份：

- 独立登录页使用医院工号作为 `id`，演示访问令牌统一填写 `valid`；访问 `/login?demo=1` 可显示快捷填入卡片。
- 快捷填入只展示 5 个有效业务身份：
- `doctor_li`：李舒然，住院医师，只看本人住院患者。
- `doctor_sun`：孙嘉，门诊医师，只看本人门诊患者。
- `qc_wang`：王敏，质控办 主任，管理工作台。
- `mgmt_zhou`：周远，病案室 病历质检员，管理工作台。
- `admin_chen`：陈立，信息科 系统管理员，管理工作台。

认证异常数据保留在 mock 中用于接口异常验证，不出现在快捷填入卡片：

- `no_role`：无业务角色，登录后返回无权限。
- `disabled_user`：角色停用，登录后返回无权限。

### 2.2 角色权限 `rolePermissions`

| 角色 | 工作台 | P0 权限 |
| --- | --- | --- |
| 医生 | 医生工作台 | 患者列表、病历查看/编辑、主动AI质控、整改消息、质控任务、模板 |
| 质控办主任 | 质控管理工作台 | 质控总览、门诊/住院质控、批量质控、规则管理、系统管理、统计报表 |
| 病案室病历质检员 | 质控管理工作台 | 门诊/住院质控、批量质控、问题复核、整改复核、定时任务 |
| 系统管理员 | 质控管理工作台 | 业务页面只读、系统管理可编辑 |

权限由服务端会话返回的 `permissions` 与 `menus` 决定，不从 URL 参数或前端选择推断。

### 2.3 菜单 `doctorMenus` / `managementMenus`

| 菜单 | 路由 | 权限 |
| --- | --- | --- |
| 患者列表 | `/doctor/patients` | `doctor.patients.view` |
| 病历质控详情 | `/doctor/records/:lsh` | `doctor.record.view` |
| 质控反馈消息 | `/doctor/messages` | `doctor.messages.view` |
| 质控任务 | `/doctor/tasks` | `doctor.tasks.view` |
| 模板管理 | `/doctor/templates` | `doctor.templates.view` |
| 质控总览 | `/qc/overview` | `qc.overview.view` |
| 门诊病历质控 | `/qc/outpatient` | `qc.records.view` |
| 住院病历质控 | `/qc/inpatient` | `qc.records.view` |
| 定时批量质控 | `/qc/scheduled-tasks` | `qc.scheduled.view` |
| 质控规则管理 | `/qc/rules` | `qc.rules.view` |
| 系统管理 | `/qc/system/:section` | `system.view` |

## 3. 患者与病历流程数据

### 3.1 患者就诊 `patientVisits`

| 字段 | 说明 | 关联/状态 |
| --- | --- | --- |
| `lsh` | 就诊流水号，主键 | 与文书、问题、整改、任务关联 |
| `hospitalCode` / `mrId` | 院区、病案号 | 只读 |
| `name` / `sex` / `age` / `idCard` | 患者基本信息 | 脱敏演示 |
| `visitType` | 门诊/住院 | `outpatient` / `inpatient` |
| `visitTime` | 就诊/入院时间 | 列表筛选 |
| `dept` / `bedNo` / `doctorId` / `doctorName` | 科室、床位、经管医师 | 医生只可访问本人患者 |
| `submitStatus` | 提交状态 | `unsubmitted` / `submitted` |
| `archiveStatus` | 归档状态 | `pending` / `archived` |
| `qcStatus` | 质控状态 | `not_run` / `running` / `done` / `failed` / `cancelled` |
| `processStatus` | 流程状态 | 编辑中/未提交、已提交待质控、待处理、已处理待整改、已申诉待复核、已整改待复核、待归档、已归档 |
| `score` / `highCount` / `reviewCount` | 质控结果摘要 | 无问题时不生成问题记录 |
| `historyAvailable` | 是否存在院方历次就诊索引 | 无索引只显示当前病历既往史 |

核心演示病历：

- `ZY20261206001`：周明远，住院，已提交，待处理，5 个问题覆盖关键错误、中医辨证与用药核查及三类新增 P0 问题。
- `ZY20261205003`：顾建国，住院，已处理待整改，含复制异常问题。
- `ZY20261203007`：赵海生，住院，已整改待复核，含逻辑一致性问题。
- `MZ20261205004`：林晓，门诊，已提交待质控。
- `ZY20261204005`：陈志强，住院，待归档，可演示管理端签名归档。
- `ZY20261203007`：赵海生，住院，已整改待复核，可演示质控复核。
- `MZ20261204006`：吴佳宁，门诊，已归档，只读。

### 3.2 文书树 `getDocumentNodes`

| 字段 | 说明 |
| --- | --- |
| `id` | 文书节点主键 |
| `lsh` | 所属就诊 |
| `group` | `本次病历` / `检查检验` / `历史病历` / `病案首页` |
| `module` / `name` | 模块与文书名称 |
| `nodeType` | `clinical_document` / `report` / `history_document` / `medical_record_home` |
| `editable` / `addable` | 服务端能力：是否可编辑、可新增 |
| `requiresWriteback` | 保存后是否写回 EMR |
| `displayMode` | `editable` / `readonly` / `summary` |
| `fields[]` | 字段主键、名称、值、多行、必填、来源 |

边界：

- 检查检验、历史文书只读。
- 医嘱只进入 AI 书写上下文、质控上下文和规则证据，不进入左侧文书树。
- 新增文书仅在 `addable=true` 且进入编辑后可用。

### 3.3 语音录入 `voiceRecord`

语音记录在病历详情右侧语音页签中按患者维护，结构用于替换真实语音任务接口：

| 字段 | 说明 |
| --- | --- |
| `id` | 语音记录主键 |
| `patientId` / `lsh` | 患者与就诊 |
| `docId` / `docName` | 目标文书 |
| `createdAt` | 创建时间，记录标题使用`患者姓名 YYYY-MM-DD HH:MM` |
| `duration` | 录音时长，单位秒 |
| `transcript` | 原始转录，只读 |
| `segments[]` | 按时间追加的转录片段 |
| `status` | 未开始/录音中/已暂停/待提取/识别中/待核对/已入病历/已放弃 |
| `audioGroupId` | 分段续录时沿用同一分组 |
| `fields[]` | `key`、`label`、`value`、`selected`、`edited` |

原型行为：录音按固定时间片追加转录；`AI提取并填回病历`模拟识别延迟后进入待核对；回填后字段显示`语音`来源标签。住院文书不显示语音页签，门诊仅初诊、复诊、急诊文书显示入口。

接口映射：创建语音任务对应 `POST /api/ai/speech/tasks`，查询结果对应 `GET /api/ai/speech/tasks/{taskId}`，回填仍走文书保存接口并携带目标字段与 `base_doc_version`。

## 4. AI质控问题与规则资产

### 4.1 问题实体 `qcIssues`

| 字段 | 说明 |
| --- | --- |
| `id` / `lsh` / `docId` / `docName` | 问题主键与文书定位 |
| `severity` | 仅 `high`（高危）或 `review`（需复核） |
| `issueType` | 关键错误、复制异常、逻辑一致性、中医辨证与用药核查、已做检查未记录、诊断与检查关联、前后不一致 |
| `title` / `location` / `original` / `suggestion` | 问题标题、字段定位、原文、AI建议 |
| `targetFieldKey` / `targetFieldLabel` / `proposedValue` | 可一键修改时指向的字段主键、字段名称与建议填入值 |
| `aiExplanation` / `ruleBasis` | AI判断说明、规则依据 |
| `evidenceStatus` | `available` / `missing` / `insufficient` |
| `evidence[]` | `directory`（本次病历/检查检验/历史病历/病案首页/医嘱/规则依据）与`relation`（当前文书/同次其他文书/首次记录/当前记录/历史文书/检查报告/检验报告/病理报告/医嘱/病案首页/规则） |
| `modifiable` | 是否可一键修改 |
| `ruleCode` | 规则资产编号 |
| `status` | `open` / `fixed` / `appealed` / `false_positive` |
| `falsePositiveReason` | 医生反馈误报时填写的必填说明；提交后问题从医生问题列表移除，管理端保留记录用于规则分析 |

### 4.2 七类核心问题与规则映射

| 问题 ID | 问题类型 | 等级 | 规则编号 | 修改方式 | 证据来源 | 定位 |
| --- | --- | --- | --- | --- | --- | --- |
| `issue-001` | 关键错误 | 高危 | `XLS-0148` | 可一键修改 | 入院记录现病史 | 入院记录—现病史 |
| `issue-002` | 中医辨证与用药核查 | 高危 | `XLS-0383` | 仅建议 | 中医四诊 + 中药医嘱 | 入院记录—治则治法 |
| `issue-003` | 已做检查未记录 | 需复核 | `XLS-0361` | 仅建议 | 胸部 CT 报告 + 当前病程记录 | 日常病程记录—检查结果 |
| `issue-004` | 诊断与检查关联 | 需复核 | `XLS-0362` | 仅建议 | 出院记录诊断 + 检查完成情况 | 出院记录—入院诊断 |
| `issue-005` | 前后不一致 | 高危 | `HOSP-001` | 仅建议 | 首次病程记录血压 + 当前记录血压（关系标签） | 日常病程记录—病情变化 |
| `issue-006` | 复制异常 | 高危 | `HOSP-002` | 仅建议 | 当前病程记录 + 护理生命体征记录 | 日常病程记录—病情变化 |
| `issue-007` | 逻辑一致性 | 需复核 | `HOSP-003` | 仅建议 | 出院记录诊疗经过 + 糖化血红蛋白报告 | 出院记录—诊疗经过 |

`issue-001` 的 `proposedValue` 会写入 `present_illness` 字段；其余问题仅提供建议，不自动改写文书。

问题卡片按`高危优先、同级按文书目录顺序`排列。卡片展示`AI判断说明`，`查看依据`打开右侧抽屉；证据一级目录固定为`本次病历 / 检查检验 / 历史病历 / 病案首页 / 医嘱 / 规则依据`，`首次记录 / 当前记录 / 同次其他文书`仅作为本次病历内部关系标签。

`定位原文`在目标字段上显示高亮：高危为浅红、需复核为浅黄，点击页面任意位置或 8 秒后自动消失。

### 4.3 反馈误报与整改

- `反馈误报`必须填写不少于 4 个字符的原因。
- 提交后问题状态变为 `false_positive`，从医生当前问题列表移除。
- 管理端问题明细保留该问题与原因，用于规则分析；不向医生回传驳回结论。
- 整改消息按 `roundId` 组织，右侧整改页签只展示当前轮次问题。
- 整改问题支持修改、申诉和反馈误报；提交后进入`已整改待复核`或`已申诉待复核`。

### 4.4 规则管理 `rules`

| 字段 | 说明 |
| --- | --- |
| `source` / `ruleCode` | 规则来源与编号 |
| `dimension` | 质控维度 |
| `module` / `recordType` | 文书模块、记录类型 |
| `score` | 分值 |
| `executor` | `R` 规则引擎、`M` 模型判断、`H` 协同 |
| `severity` | 高危 / 需复核 |
| `modifyMode` | 可一键修改 / 仅建议 / 不可修改 |
| `mappingStatus` | 已映射 / 未映射 |
| `enabled` | 是否参与质控 |

约束：

- 未映射或修改方式未确认的规则不得启用。
- 522 条规则包在本期 mock 中仅保留导入入口和校验结果结构，不编造规则编号、测试结果或医院真实接口。
- 质控办主任可查看并编辑规则与系统配置；病案室病历质检员不可访问规则管理；信息科系统管理员业务页面只读。

## 5. 整改、质控任务与归档

### 5.1 整改消息 `rectificationMessages`

| 字段 | 说明 |
| --- | --- |
| `roundId` | 整改轮次主键 |
| `lsh` / `patientName` | 关联病历 |
| `note` / `feedbackTime` | 质控反馈说明与时间 |
| `doctorNo` / `doctorName` | 经管医师 |
| `status` | 待整改 / 已申诉待复核 / 已整改待复核 / 审核通过 |
| `reviewTime` / `reviewer` / `reviewNote` | 复核信息 |

管理端复核动作写入本地状态：审核通过或退回整改，并记录复核人、时间和意见。

### 5.2 质控任务 `qcTasks`

状态：`queued` / `running` / `done` / `failed` / `cancelled`。医生端和管理端共享同一任务语义；未触发质控不生成问题。

### 5.3 病历解锁边界

可解锁：

- 医生端：`已提交待质控`、`待处理`、`待归档`。
- 管理端：`已提交待质控`、`待处理`、`待归档`。

不可解锁：

- `待整改`、`已申诉待复核`、`已整改待复核` 等整改中状态。
- `已归档` 永久禁止。

解锁结果：

- 填写原因并二次确认。
- 退回 `编辑中/未提交`，`submitStatus=unsubmitted`。
- 从管理端已提交列表移除。
- 取消运行中的质控任务，`qcStatus=cancelled`；历史结果保留但标记失效。
- 写入审计记录并通知质控端。

## 6. 管理端统计与系统管理数据

### 6.1 质控总览 `overviewData`

| 字段 | 说明 |
| --- | --- |
| `outpatient` / `inpatient` | 门诊/住院质控量、高危数、平均得分、整改中、已归档 |
| `trend[]` | 日期、问题总数、高危问题数 |
| `topRules[]` | 高频规则 TOP10 |
| `departments[]` | 科室质控量、问题数、高危数、平均得分 |

P0 统计范围：总览指标、门诊/住院 TOP10、趋势、问题类型概览、固定版式导出；高级下钻与报表口径扩展留待后续。

### 6.2 定时任务 `scheduledTasks`

| 字段 | 说明 |
| --- | --- |
| `name` / `type` | 任务名称、门诊/住院质控 |
| `plan` | 执行计划 |
| `enabled` | 启停 |
| `successCount` / `failedCount` | 累计结果 |

### 6.3 系统管理

- `systemUsers`：工号、姓名、科室、角色、状态、最近登录。
- `roleRows`：角色、工作台、说明、用户数、状态。
- `menuPermissionRows`：模块、菜单、路由、各角色查看/操作权限。
- `dictionaryItems`：分类、编码、名称、排序、启停。
- `fieldControls`：文书模块、字段、来源、可见、可编辑、必填。
- `auditLogs`：操作时间、操作人、角色、模块、动作、对象、结果、IP。
- `loginLogs`：登录时间、账号、姓名、入口、结果、IP。

## 7. 服务方法与页面映射

| 服务方法 | Mock 来源 | 主要页面 |
| --- | --- | --- |
| `authService.loginWithSso` / `completeSso` | `users` / `buildSession` | 登录、SSO 回调 |
| `authService.embedLogin` | `users` | HIS/EMR 嵌入入口 |
| `dataService.listPatients` / `getPatient` | `patientVisits` | 医生患者列表、病历详情 |
| `dataService.getDocuments` | `getDocumentNodes` | 病历三栏详情 |
| `dataService.getIssues` / `runQc` / `listAllIssues` | `qcIssues` | AI质控、问题明细 |
| `dataService.updateIssueStatus` | `qcIssues` + 本地状态覆盖 | 一键修改、整改申诉 |
| `dataService.listTasks` | `qcTasks` | 医生质控任务 |
| `dataService.listMessages` | `rectificationMessages` | 整改消息、整改复核 |
| `dataService.submitRectification` / `reviewRectification` | 整改轮次状态覆盖 + 审计 | 整改提交、质控复核 |
| `dataService.listTemplates` | `templates` | 模板管理、新增文书 |
| `dataService.getOverview` | `overviewData` | 质控总览 |
| `dataService.listQcRecords` | `patientVisits` + 状态覆盖 | 门诊/住院质控 |
| `dataService.listScheduledTasks` | `scheduledTasks` | 定时批量质控 |
| `dataService.listRules` | `rules` | 规则管理 |
| `dataService.listSystemUsers` / `listRoles` / `listMenuPermissions` | 系统管理数据 | 用户、角色、菜单权限 |
| `dataService.listDictionaryItems` / `listFieldControls` | 字典与字段控制 | 字典、字段控制 |
| `dataService.listAuditLogs` / `listLoginLogs` | 日志数据 | 操作日志、登录日志 |
| `dataService.submitPatient` | 患者状态覆盖 | 电子签名提交 |
| `dataService.unlockPatient` | 患者状态覆盖 + 审计 | 医生自解锁、管理端解锁 |
| `dataService.archivePatient` | 患者状态覆盖 + 审计 | 签名归档 |

## 8. 异常场景与替换方式

`/__scenario` 可切换：正常、认证失败、请求超时、空数据、权限不足、版本冲突。

替换真实接口时：

1. 保留 `src/services` 方法签名与返回类型。
2. 将 `src/mocks` 的数组替换为 HTTP 请求。
3. 删除本地状态覆盖，改为服务端返回最新 `PatientVisit` 与 `QcIssue`。
4. 页面不感知数据来源，只处理 loading、empty、error、forbidden、conflict 和成功状态。
5. `MOCK_DATA.md` 中的字段名可作为接口 DTO 对照，不直接作为医院真实接口编号。
