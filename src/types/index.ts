export type RoleCode = 'doctor' | 'qc_specialist' | 'management' | 'admin'
export type Workbench = 'doctor' | 'management'
export type AuthChannel = 'sso' | 'embed'
export type VisitScope = 'outpatient' | 'inpatient'

export type PermissionCode =
  | 'doctor.patients.view'
  | 'doctor.record.view'
  | 'doctor.record.edit'
  | 'doctor.qc.run'
  | 'doctor.messages.view'
  | 'doctor.tasks.view'
  | 'doctor.templates.view'
  | 'qc.overview.view'
  | 'qc.overview.operate'
  | 'qc.records.view'
  | 'qc.records.operate'
  | 'qc.scheduled.view'
  | 'qc.scheduled.operate'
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
export type QcStatus = 'not_run' | 'running' | 'done' | 'failed' | 'cancelled'

export type ProcessStatus =
  | '编辑中/未提交'
  | '已提交待质控'
  | '待处理'
  | '已处理待整改'
  | '已申诉待复核'
  | '已整改待复核'
  | '待归档'
  | '已归档'

export interface PatientVisit {
  lsh: string
  hospitalCode: string
  mrId: string
  name: string
  sex: '男' | '女'
  age: number
  idCard: string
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
  archiveStatus: ArchiveStatus
  qcStatus: QcStatus
  processStatus: ProcessStatus
  score?: number
  highCount: number
  reviewCount: number
  latestQcTime?: string
  archiveTime?: string
  historyAvailable: boolean
}

export interface QcRunResult {
  issues: QcIssue[]
  score: number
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
    | '本次病历'
    | '检查结果'
    | '检验结果'
    | '历史资料'
    | '医嘱'
    | '病案首页'
    | '规则依据'
  sources?: FieldSourceReference[]
}

export interface DocumentNode {
  id: string
  lsh: string
  group: '本次病历' | '检查检验' | '历史病历' | '病案首页'
  module: string
  name: string
  nodeType: 'clinical_document' | 'report' | 'history_document' | 'medical_record_home'
  editable: boolean
  addable: boolean
  requiresWriteback: boolean
  displayMode: 'editable' | 'readonly' | 'summary'
  fields: DocumentField[]
}

export type IssueSeverity = 'high' | 'review'
export type EvidenceStatus = 'available' | 'missing' | 'insufficient'
export type EvidenceDirectory = '本次病历' | '检查检验' | '历史病历' | '病案首页' | '医嘱' | '规则依据'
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

export interface FieldSourceReference {
  id: string
  directory: EvidenceDirectory
  relation: EvidenceRelation
  sourceId?: string
  sourceName: string
  sourcePath: string
  quoteText: string
  status: EvidenceStatus
}

export interface QcEvidence {
  id: string
  directory: EvidenceDirectory
  relation: EvidenceRelation
  type: string
  sourceName: string
  sourcePath?: string
  text: string
  status: EvidenceStatus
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
  proposedValue?: string
  evidenceStatus: EvidenceStatus
  evidence: QcEvidence[]
  modifiable: boolean
  marked?: boolean
  ruleCode: string
  status: 'open' | 'fixed' | 'appealed' | 'false_positive'
  falsePositiveReason?: string
}

export interface QcTask {
  id: string
  name: string
  lsh: string
  patientName: string
  status: 'queued' | 'running' | 'done' | 'failed' | 'cancelled'
  triggerType: 'doctor' | 'realtime_batch' | 'scheduled'
  triggerTime: string
  score?: number
  highCount: number
  issueCount: number
}

export type AiGenerationStatus =
  | 'queued'
  | 'running'
  | 'done'
  | 'failed'
  | 'cancelled'
  | 'applied'
  | 'expired'

export interface AiGenerationTask {
  id: string
  lsh: string
  docId: string
  docCode: string
  trigger: 'discharge_summary' | 'new_document' | 'chief_complaint'
  status: AiGenerationStatus
  queuedAt: string
  startedAt?: string
  finishedAt?: string
  elapsedMs?: number
  errorMessage?: string
  resultVersion: string
  fields: Array<{
    fieldPath: string
    value: string
    sources: FieldSourceReference[]
    missingReason?: string
  }>
  contextScope: {
    currentVisit: boolean
    historyVisits: boolean
    historyWarning?: string
  }
  constraintRuleIds: string[]
  rulePackageVersion: string
}

export interface RectificationMessage {
  id: string
  roundId: string
  lsh: string
  patientName: string
  note: string
  feedbackTime: string
  doctorNo: string
  doctorName: string
  status: '待整改' | '已申诉待复核' | '已整改待复核' | '审核通过'
  reviewTime?: string
  reviewer?: string
  reviewNote?: string
  doctorNote?: string
  markedIssueIds?: string[]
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
  ruleCode: string
  dimension: string
  module: string
  score: string
  recordType: string
  executor: 'R' | 'M' | 'H'
  severity: '高危' | '需复核'
  modifyMode: '可一键修改' | '仅建议' | '不可修改'
  mappingStatus: '已映射' | '未映射'
  enabled: boolean
}

export interface ScheduledTask {
  id: string
  name: string
  type: '门诊质控' | '住院质控'
  plan: string
  enabled: boolean
  successCount: number
  failedCount: number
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
  dept: string
  roles: string
  status: '启用' | '停用'
  lastLogin: string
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
  name: string
  scope: string
  description: string
  userCount: number
  status: '启用' | '停用'
}

export interface MenuPermissionRow {
  id: string
  module: string
  menu: string
  path: string
  viewKey: string
  operateKey?: string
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
