export type RoleCode = string
export type Workbench = 'doctor' | 'management'
export type RoleScope = '医生工作台' | '质控管理工作台'
export type AuthChannel = 'sso' | 'embed'
export type VisitScope = 'outpatient' | 'inpatient'

export type PermissionCode =
  | 'doctor.patients.view'
  | 'doctor.record.view'
  | 'doctor.record.edit'
  | 'doctor.qc.run'
  | 'doctor.messages.view'
  | 'doctor.messages.operate'
  | 'doctor.tasks.view'
  | 'doctor.tasks.operate'
  | 'doctor.templates.view'
  | 'qc.overview.view'
  | 'qc.overview.operate'
  | 'qc.outpatient.view'
  | 'qc.outpatient.operate'
  | 'qc.inpatient.view'
  | 'qc.inpatient.operate'
  | 'qc.scheduled.view'
  | 'qc.scheduled.operate'
  | 'qc.tasks.view'
  | 'qc.tasks.operate'
  | 'qc.rules.view'
  | 'qc.rules.operate'
  | 'system.view'
  | 'system.edit'

export interface User {
  id: string
  name: string
  account: string
  roleCode: RoleCode | null
  roleName: string
  deptCode: string
  deptName: string
  status: 'active' | 'disabled'
  workbench: Workbench | null
  visitScope: VisitScope | null
}

export interface MenuItem {
  key: string
  label: string
  path: string
  permission: PermissionCode
  icon: string
  badge?: number
}

export interface AuthSession {
  sessionId: string
  token: string
  user: User
  permissions: PermissionCode[]
  menus: MenuItem[]
  workbench: Workbench
  channel: AuthChannel
  issuedAt: string
  expiresAt: string
  lastActiveAt: string
}

export interface EmbedParams {
  id?: string
  name?: string
  etoken?: string
  lsh?: string
  qcType?: string
  recordDocCode?: string
  main?: string
  ots?: string
}

export type VisitType = 'outpatient' | 'inpatient'
export type SubmitStatus = 'unsubmitted' | 'submitted'
export type ArchiveStatus = 'pending' | 'archived'
export type QcStatus =
  | 'not_run'
  | 'queued'
  | 'running'
  | 'done'
  | 'failed'
  | 'cancelled'

export type QcFailureReasonCode =
  | 'timeout'
  | 'model_error'
  | 'data_unsynced'
  | 'version_changed'
  | 'cancelled'
  | 'permission_denied'
  | 'other'

export type QcResultSource = 'doctor' | 'management'

export type ProcessStatus =
  | '编辑中/未提交'
  | '已提交待质控'
  | '待处理'
  | '已通过'
  | '已归档'

export interface PatientVisit {
  lsh: string
  hospitalCode: string
  mrId: string
  name: string
  sex: '男' | '女'
  age: number
  idCard: string
  birthPlace?: string
  occupation?: string
  marital?: string
  ethnicity?: string
  bloodType?: string
  drugAllergy?: string
  visitType: VisitType
  visitTime: string
  admissionNo?: string
  admissionCount?: number
  isDischarged?: boolean
  dept: string
  bedNo?: string
  doctorId: string
  doctorName: string
  submitStatus: SubmitStatus
  submitTime?: string
  archiveStatus: ArchiveStatus
  archiveSource?: 'direct' | 'review_passed'
  qcStatus: QcStatus
  processStatus: ProcessStatus
  submissionVersion?: number
  score?: number
  highCount: number
  reviewCount: number
  latestQcTime?: string
  qcResultSource?: QcResultSource
  qcResultTaskId?: string
  qcResultVersion?: number
  qcResultAt?: string
  archiveTime?: string
  archiveOperator?: string
  historyAvailable: boolean
}

export interface QcRunResult {
  issues: QcIssue[]
  score?: number
  latestQcTime: string
}

export interface DocumentField {
  key: string
  label: string
  value: string
  multiline?: boolean
  required?: boolean
  source?:
    | 'HIS'
    | 'AI'
    | '语音'
    | '本次记录'
    | '历史资料'
    | '检验'
    | '检查'
    | '病理'
    | '医嘱'
    | '病案首页'
}

export type DocumentTreeGroup = '本次记录' | '历史资料'
export type DocumentCategory = '病案首页' | '病历文书' | '检验' | '检查' | '病理'
export type DocumentContextKind = 'current' | 'history'
export type StandardDocumentTypeCode =
  | 'outpatient-emergency-record'
  | 'outpatient-first-record'
  | 'outpatient-followup-record'
  | 'outpatient-surgery-record'
  | 'outpatient-anesthesia-record'
  | 'outpatient-lab-report'
  | 'outpatient-exam-report'
  | 'outpatient-pathology-report'
  | 'inpatient-medical-record-home'
  | 'inpatient-admission-record'
  | 'inpatient-first-course'
  | 'inpatient-daily-course'
  | 'inpatient-senior-round'
  | 'inpatient-consultation'
  | 'inpatient-preop-discussion'
  | 'inpatient-preop-summary'
  | 'inpatient-surgery-record'
  | 'inpatient-transfer-out'
  | 'inpatient-transfer-in'
  | 'inpatient-discharge-record'
  | 'inpatient-lab-report'
  | 'inpatient-exam-report'
  | 'inpatient-pathology-report'

export interface DocumentNode {
  id: string
  lsh: string
  group: DocumentTreeGroup
  category: DocumentCategory
  contextKind: DocumentContextKind
  visitKey: string
  visitTime?: string
  dept?: string
  module: string
  docTypeCode?: StandardDocumentTypeCode
  recordTime?: string
  instanceLabel?: string
  name: string
  nodeType: 'clinical_document' | 'report' | 'history_document' | 'medical_record_home'
  editable: boolean
  addable: boolean
  requiresWriteback: boolean
  displayMode: 'editable' | 'readonly' | 'summary'
  sourceSystem: 'EMR' | 'LIS' | 'PACS' | '病理系统' | 'HIS'
  editMode: 'readonly' | 'deep_link' | 'embedded_edit'
  writeSupported: boolean
  fields: DocumentField[]
}

export type IssueSeverity = 'high' | 'review'
export type EvidenceStatus = 'available' | 'missing' | 'insufficient'
export type EvidenceDirectory = '本次记录' | '历史资料'
export type EvidenceCategory = '病历文书' | '检验' | '检查' | '病理' | '病案首页'
export type EvidenceRelation =
  | '当前文书'
  | '同次其他文书'
  | '首次记录'
  | '当前记录'
  | '历史文书'
  | '检查报告'
  | '检验报告'
  | '病理报告'
  | '医嘱'
  | '病案首页'
  | '规则'

export interface QcEvidence {
  id: string
  directory: EvidenceDirectory
  category?: EvidenceCategory
  relation: EvidenceRelation
  type: string
  sourceName: string
  sourcePath?: string
  sourceDocumentId?: string
  sourceDocumentName?: string
  sourceFieldKey?: string
  sourceFieldLabel?: string
  readonly?: boolean
  text: string
  status: EvidenceStatus
}

export type IssueTargetScope =
  | 'field'
  | 'document'
  | 'cross_document'
  | 'visit'

export interface QcIssueTarget {
  docId?: string
  docName?: string
  fieldKey?: string
  fieldLabel?: string
  sectionName?: string
  editable?: boolean
}

export interface QcIssue {
  id: string
  lsh: string
  roundId?: string
  docId: string
  docName: string
  severity: IssueSeverity
  issueType:
    | '关键错误'
    | '复制异常'
    | '逻辑一致性'
    | '中医辨证与用药核查'
    | '已做检查未记录'
    | '诊断与检查关联'
    | '前后不一致'
  title: string
  location: string
  original: string
  suggestion: string
  aiExplanation: string
  ruleBasis: string
  targetFieldKey?: string
  targetFieldLabel?: string
  targetScope?: IssueTargetScope
  targets?: QcIssueTarget[]
  fixMode?: 'none' | 'replace_field'
  proposedValue?: string
  sourceFieldValue?: string
  sourceFieldVersion?: string
  evidenceStatus: EvidenceStatus
  evidence: QcEvidence[]
  modifiable: boolean
  marked?: boolean
  ruleCode: string
  scoreMode?: RuleScoreMode
  scoreValue?: number
  scoreUnit?: RuleScoreUnit
  scoreQuantity?: number
  deduction?: number
  status: 'open' | 'fixed' | 'false_positive'
  falsePositiveReason?: string
  ruleFeedbackSubmitted?: boolean
}

export interface QcTask {
  id: string
  name: string
  lsh: string
  patientName: string
  dept?: string
  doctorName?: string
  status: 'queued' | 'running' | 'done' | 'failed' | 'cancelled'
  triggerType: 'doctor' | 'realtime_batch' | 'scheduled'
  triggerTime: string
  score?: number
  highCount: number
  issueCount: number
  roundId?: string
  recordVersion?: number
  cancelReason?: string
  // status=cancelled 时保留取消来源，仅用于重试判定与审计，不作为主状态展示。
  cancelReasonCode?: 'manual_cancel' | 'service_timeout'
  failureReasonCode?: QcFailureReasonCode
  cancelledAt?: string
}

export interface RectificationMessage {
  id: string
  roundId: string
  roundNo: number
  caseId?: string
  lsh: string
  patientName: string
  note: string
  feedbackTime: string
  doctorId: string
  doctorNo: string
  doctorName: string
  status:
    | '待整改'
    | '已整改待确认'
    | '确认通过'
    | '已退回'
  reviewResult?: '确认通过' | '退回整改'
  sourceRoundId?: string
  sourceTaskId?: string
  issueIds?: string[]
  reviewTime?: string
  reviewer?: string
  reviewerId?: string
  reviewNote?: string
  doctorSubmitTime?: string
  doctorNote?: string
  markedIssueIds?: string[]
  qcStatus?: 'queued' | 'running' | 'done' | 'failed'
  qcScore?: number
  qcHighCount?: number
  qcTaskId?: string
  qcIssueIds?: string[]
  closedAt?: string
  issueStates?: Record<
    string,
    {
      status: 'fixed'
      at: string
    }
  >
}

export interface RuleFeedbackRecord {
  id: string
  appealId: string
  time: string
  source: '自主质控'
  doctorId: string
  doctorName: string
  dept: string
  lsh: string
  issueId: string
  ruleCode: string
  title: string
  severity: IssueSeverity
  original: string
  aiExplanation: string
  reason: string
  roundId?: string
  roundNo?: number
  reviewNote?: string
  reviewResult?: '确认通过' | '退回整改'
  reviewerId?: string
  reviewer?: string
  reviewedAt?: string
  processed?: boolean
  processedAt?: string
}

export interface TemplateItem {
  id: string
  name: string
  module: string
  scope: string
  createdAt: string
  fields?: DocumentField[]
}

export interface QcRule {
  id: string
  source: string
  sourceCategory?: RuleSourceCategory
  sourceFile?: string
  importedAt?: string
  updatedAt?: string
  ruleCode: string
  dimension: string
  severity?: IssueSeverity
  module: string
  recordType: string
  businessEvent?: string
  modifyMode?: RuleModifyMode
  score: string
  scoreMode?: RuleScoreMode
  scoreValue?: number
  scoreUnit?: RuleScoreUnit
  executor: string
  enabled: boolean
  deletedAt?: string
  deletedBy?: string
}

export type RuleMatchStatus = 'duplicate' | 'conflict' | 'new'

export interface RuleMatchResult {
  status: RuleMatchStatus
  rules: QcRule[]
  reason?: string
}

export interface RuleMatchChange {
  enabled: boolean
  deleted?: boolean
}

export type RuleImportResolution =
  | 'create'
  | 'merge'
  | 'replace'
  | 'keep_existing'

export interface RuleImportDecision {
  resolution: RuleImportResolution
  targetRuleIds: string[]
}

export interface RuleImportCommitResult {
  created: QcRule[]
  merged: QcRule[]
  replaced: QcRule[]
  skipped: number
}

export type RuleScoreMode = 'fixed' | 'per_unit' | 'none' | 'unset'
export type RuleScoreUnit = '次'
export type RuleSourceCategory = string
export type RuleModifyMode = 'one_click' | 'suggest'

export interface CreateRuleInput {
  ruleContent: string
  severity?: IssueSeverity
  module: string
  recordType: string
  sourceCategory: string
  scoreMode: RuleScoreMode
  scoreValue?: number
  scoreUnit?: RuleScoreUnit
  enabled: boolean
}

export type UpdateRuleInput = CreateRuleInput

export interface ScheduledTask {
  id: string
  name: string
  type: '门诊质控' | '住院质控'
  repeat: 'daily' | 'weekly' | 'monthly'
  weekDays?: number[]
  monthDay?: number
  monthDays?: number[]
  time: string
  validityMode: 'long_term' | 'date_range'
  startDate?: string
  endDate?: string
  scope: {
    deptNames: string[]
    doctorNames: string[]
    qcRange: 'unqc' | 'all'
  }
  enabled: boolean
  createdAt?: string
  updatedAt?: string
}

export interface ScheduledRunRecord {
  id: string
  lsh: string
  patientName: string
  dept: string
  doctorName: string
  status: QcTask['status']
  score?: number
  highCount: number
  issueCount: number
  recordVersion?: number
  cancelReason?: string
  cancelReasonCode?: 'manual_cancel' | 'service_timeout'
  failureReasonCode?: QcFailureReasonCode
  cancelledAt?: string
}

export interface ScheduledRunAttempt {
  id: string
  recordId: string
  attemptNo: number
  scope: 'single' | 'failed_batch'
  submittedAt: string
  startedAt?: string
  finishedAt?: string
  status: QcTask['status']
  score?: number
  highCount?: number
  issueCount?: number
  failureReason?: string
  failureReasonCode?: QcFailureReasonCode
}

export interface ScheduledRun {
  id: string
  scheduleId: string
  scheduleName: string
  runName: string
  qcType: '门诊质控' | '住院质控'
  scheduledAt: string
  startedAt: string
  finishedAt?: string
  status:
    | 'queued'
    | 'running'
    | 'success'
    | 'partial_failed'
    | 'failed'
    | 'cancelled'
  totalCount: number
  successCount: number
  failedCount: number
  scopeSummary: string
  records: ScheduledRunRecord[]
  attempts?: ScheduledRunAttempt[]
}

export type OverviewGranularity = 'day' | 'week' | 'month'

export interface OverviewFilters {
  from: string
  to: string
  visitType: 'all' | VisitType
  dept: string
  doctor: string
  granularity: OverviewGranularity
}

export interface OverviewIssueRow {
  lsh: string
  patientName: string
  dept: string
  doctorName: string
  qcTime: string
  visitType: VisitType
  ruleId: string
  issueName: string
  severity: IssueSeverity
  module: string
  recordType: string
}

export interface OverviewDashboardData {
  metrics: {
    reviewed: number
    high: number
    avgScore: number | null
    rectifying: number
    confirmedPassed: number
    rectifyRate: number | null
    interceptRate: number | null
    passedAvgScore: number | null
  }
  trend: Array<{ label: string; issues: number; high: number }>
  topRules: Array<{
    ruleId: string
    issueName: string
    severity: IssueSeverity
    module: string
    recordType: string
    count: number
    feedbackCount: number
  }>
  issueRows: OverviewIssueRow[]
  options: {
    departments: string[]
    doctors: Array<{ name: string; dept: string }>
  }
}

export interface OverviewData {
  outpatient: {
    reviewed: number
    high: number
    avgScore: number
    rectifying: number
    archived: number
  }
  inpatient: {
    reviewed: number
    high: number
    avgScore: number
    rectifying: number
    archived: number
  }
  trend: Array<{ date: string; issues: number; high: number }>
  topRules: Array<{ name: string; count: number }>
  issueTypes: Array<{ name: string; count: number }>
  departments: Array<{
    dept: string
    reviewed: number
    issues: number
    high: number
    score: number
  }>
}

export interface SystemUserRow {
  id: string
  userNo: string
  name: string
  deptCode: string
  dept: string
  roles: string
  status: '启用' | '停用'
}

export interface AuditLogRow {
  id: string
  time: string
  operator: string
  role: string
  module: string
  action: string
  object: string
  result: string
  ip: string
}

export interface LoginLogRow {
  id: string
  time: string
  account: string
  name: string
  channel: string
  result: string
  ip: string
  logoutTime?: string
}

export interface RoleRow {
  code: RoleCode
  roleNo: string
  name: string
  scope: RoleScope
  description: string
  userCount: number
  status: '启用' | '停用'
}

export interface MenuPermissionRow {
  id: string
  workbench: Workbench
  module: string
  menu: string
  path: string
  viewKey: string
  operateKey?: string
  operateKeys?: PermissionCode[]
  roles: Partial<Record<RoleCode, 'view' | 'operate' | 'none'>>
}

export interface DictionaryItem {
  id: string
  category: string
  code: string
  label: string
  sort: number
  enabled: boolean
}

export interface FieldControlRow {
  id: string
  module: string
  field: string
  source: string
  visible: boolean
  editable: boolean
  required: boolean
}
