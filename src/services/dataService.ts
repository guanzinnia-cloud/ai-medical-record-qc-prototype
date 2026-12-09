import {
  auditLogs,
  createFallbackIssue,
  dictionaryItems,
  fieldControls,
  getDocumentNodes,
  getOrgCampuses,
  getOrgDepartments,
  getOrgSourceMode,
  getRolePermissions,
  loginLogs,
  menuPermissionRows,
  ORG_CAMPUS_OVERRIDE_KEY,
  ORG_DEPARTMENT_OVERRIDE_KEY,
  overviewData,
  patientVisits,
  qcIssues,
  qcTasks,
  rectificationMessages,
  ROLE_OVERRIDE_KEY,
  ROLE_PERMISSION_OVERRIDE_KEY,
  ruleFeedbackRecords,
  roleRows,
  rules,
  saveOrgSourceMode,
  scheduledRuns,
  scheduledTasks,
  systemUsers,
  templates,
} from '../mocks/data'
import { readScenario } from '../mocks/scenarios'
import type {
  AuthSession,
  DocumentNode,
  OverviewDashboardData,
  OverviewData,
  OverviewFilters,
  OverviewGranularity,
  OrgCampusRow,
  OrgDepartmentRow,
  OrganizationSourceMode,
  PatientVisit,
  PermissionCode,
  QcIssue,
  QcRunResult,
  QcRule,
  QcTask,
  RectificationMessage,
  RoleCode,
  RoleRow,
  RoleScope,
  RuleFeedbackRecord,
  ScheduledRun,
  ScheduledRunRecord,
  ScheduledTask,
  SystemUserRow,
  TemplateItem,
} from '../types'
import { ApiError, simulate } from './apiClient'
import { authService } from './authService'
import { formatDateTime } from './dateTime'

interface PatientOverride {
  submitStatus?: PatientVisit['submitStatus']
  submitTime?: string
  archiveStatus?: PatientVisit['archiveStatus']
  archiveSource?: PatientVisit['archiveSource']
  processStatus?: PatientVisit['processStatus']
  qcStatus?: PatientVisit['qcStatus']
  submissionVersion?: number
  score?: number
  highCount?: number
  reviewCount?: number
  latestQcTime?: string
  archiveTime?: string
  archiveOperator?: string
  unlockReason?: string
  unlockAt?: string
  unlockBy?: string
}

const PATIENT_OVERRIDE_KEY = 'qc_mock_patient_overrides_v2'
const AUDIT_EXTRA_KEY = 'qc_mock_audit_extra_v1'
const ISSUE_STATUS_KEY = 'qc_mock_issue_status_v1'
const ISSUE_NOTE_KEY = 'qc_mock_issue_note_v1'
const ISSUE_CREATED_KEY = 'qc_mock_issue_created_v1'
const RULE_FEEDBACK_KEY = 'qc_mock_rule_feedback_v1'
const MESSAGE_OVERRIDE_KEY = 'qc_mock_message_overrides_v2'
const TASK_OVERRIDE_KEY = 'qc_mock_task_overrides_v1'
const TASK_CREATED_KEY = 'qc_mock_task_created_v1'
const SCHEDULED_TASK_OVERRIDE_KEY = 'qc_mock_scheduled_tasks_v1'
const SCHEDULED_RUN_CREATED_KEY = 'qc_mock_scheduled_runs_created_v1'
const SCHEDULED_RUN_OVERRIDE_KEY = 'qc_mock_scheduled_run_overrides_v1'
const SCHEDULED_RUN_RECORD_OVERRIDE_KEY = 'qc_mock_scheduled_run_record_overrides_v1'
const SYSTEM_USER_OVERRIDE_KEY = 'qc_mock_system_user_overrides_v1'

type SystemUserOverride = Partial<Pick<SystemUserRow, 'roles' | 'status' | 'deptCode' | 'campusCode'>>

const ROLE_NAME_MIGRATION: Record<string, string> = {
  '科室·住院医师': '住院医师',
  '科室·门诊接诊医师': '门诊接诊医师',
  '质控办·主任': '质控主任',
  '病案室·病历质检员': '病历质检员',
  '信息科·系统管理员': '系统管理员',
}

function normalizeRoleName(name: string) {
  return ROLE_NAME_MIGRATION[name] ?? name
}

function readSystemUserOverrides(): Record<string, SystemUserOverride> {
  try {
    const stored = JSON.parse(
      localStorage.getItem(SYSTEM_USER_OVERRIDE_KEY) ?? '{}',
    ) as Record<string, SystemUserOverride>
    return Object.fromEntries(
      Object.entries(stored).map(([userId, override]) => [
        userId,
        override.roles
          ? { ...override, roles: normalizeRoleName(override.roles) }
          : override,
      ]),
    )
  } catch {
    return {}
  }
}

function writeSystemUserOverrides(overrides: Record<string, SystemUserOverride>) {
  localStorage.setItem(SYSTEM_USER_OVERRIDE_KEY, JSON.stringify(overrides))
}

function resolveSystemUser(user: SystemUserRow): SystemUserRow {
  const department = getOrgDepartments().find((item) => item.deptCode === user.deptCode)
  const campusCode = department?.campusCode ?? user.campusCode
  const campus = getOrgCampuses().find((item) => item.campusCode === campusCode)
  return {
    ...user,
    campusCode,
    dept: department?.name ?? '未匹配组织',
    campus: campus?.name ?? '未匹配组织',
  }
}

function readRoleOverrides(): RoleRow[] {
  try {
    const stored = JSON.parse(
      localStorage.getItem(ROLE_OVERRIDE_KEY) ?? 'null',
    ) as RoleRow[] | null
    return Array.isArray(stored) && stored.length > 0
      ? stored.map((role) => ({ ...role, name: normalizeRoleName(role.name) }))
      : roleRows
  } catch {
    return roleRows
  }
}

function writeRoleOverrides(roles: RoleRow[]) {
  localStorage.setItem(ROLE_OVERRIDE_KEY, JSON.stringify(roles))
}

function readPatientOverrides(): Record<string, PatientOverride> {
  try {
    return JSON.parse(localStorage.getItem(PATIENT_OVERRIDE_KEY) ?? '{}')
  } catch {
    return {}
  }
}

function writePatientOverride(lsh: string, patch: PatientOverride) {
  const current = readPatientOverrides()
  current[lsh] = { ...current[lsh], ...patch }
  localStorage.setItem(PATIENT_OVERRIDE_KEY, JSON.stringify(current))
}

function applyPatientOverride(patient: PatientVisit): PatientVisit {
  const storedOverride = readPatientOverrides()[patient.lsh] ?? {}
  const override =
    storedOverride.score != null && storedOverride.score >= 100
      ? (() => {
          const seed = Array.from(patient.lsh).reduce(
            (sum, char) => sum + char.charCodeAt(0),
            0,
          )
          const highCount = (seed % 3) + 1
          const reviewCount = seed % 2
          return {
            ...storedOverride,
            score: 100 - highCount * 5 - reviewCount * 2,
            highCount,
            reviewCount,
          }
        })()
      : storedOverride
  const merged = { ...patient, ...override }
  if (merged.submissionVersion == null) {
    merged.submissionVersion = 1
  }
  if (merged.score != null && merged.score >= 100) {
    merged.score = 99
  }
  if (merged.submitStatus === 'submitted' && !merged.submitTime) {
    merged.submitTime = merged.visitTime
  }
  if (
    merged.archiveStatus === 'archived' &&
    (merged.submitStatus !== 'submitted' || merged.qcStatus !== 'done')
  ) {
    return {
      ...merged,
      archiveStatus: 'pending',
      processStatus:
        merged.submitStatus === 'unsubmitted' ? '编辑中/未提交' : merged.processStatus,
      archiveTime: undefined,
      archiveOperator: undefined,
    }
  }
  return merged
}

function readIssueStatuses(): Record<string, QcIssue['status']> {
  try {
    return JSON.parse(localStorage.getItem(ISSUE_STATUS_KEY) ?? '{}')
  } catch {
    return {}
  }
}

function applyIssueOverrides(issues: QcIssue[]): QcIssue[] {
  const statuses = readIssueStatuses()
  let notes: Record<string, string> = {}
  try {
    notes = JSON.parse(localStorage.getItem(ISSUE_NOTE_KEY) ?? '{}')
  } catch {
    notes = {}
  }
  return issues.map((issue) =>
    statuses[issue.id]
      ? {
          ...issue,
          status: statuses[issue.id],
          falsePositiveReason: notes[issue.id] ?? issue.falsePositiveReason,
        }
      : issue,
  )
}

function readCreatedIssues(): QcIssue[] {
  try {
    return JSON.parse(localStorage.getItem(ISSUE_CREATED_KEY) ?? '[]') as QcIssue[]
  } catch {
    return []
  }
}

function writeCreatedIssues(lsh: string, issues: QcIssue[]) {
  const current = readCreatedIssues().filter((issue) => issue.lsh !== lsh)
  localStorage.setItem(
    ISSUE_CREATED_KEY,
    JSON.stringify([...current, ...issues].slice(-500)),
  )
}

function hydrateCreatedIssues() {
  readCreatedIssues().forEach((issue) => {
    if (!qcIssues.some((item) => item.id === issue.id)) qcIssues.push(issue)
  })
}

hydrateCreatedIssues()

function readRuleFeedback(): RuleFeedbackRecord[] {
  const stored = localStorage.getItem(RULE_FEEDBACK_KEY)
  if (stored == null) return ruleFeedbackRecords.map((record) => ({ ...record }))
  try {
    return JSON.parse(stored) as RuleFeedbackRecord[]
  } catch {
    return ruleFeedbackRecords.map((record) => ({ ...record }))
  }
}

function writeRuleFeedback(records: RuleFeedbackRecord[]) {
  localStorage.setItem(RULE_FEEDBACK_KEY, JSON.stringify(records.slice(0, 500)))
}

function appendRuleFeedback(
  issue: QcIssue,
  reason: string,
  source: RuleFeedbackRecord['source'],
  session: AuthSession,
  roundNo?: number,
) {
  const trimmedReason = reason.trim()
  if (!trimmedReason) return
  const existing = readRuleFeedback()
  if (
    existing.some(
      (record) =>
        record.issueId === issue.id &&
        record.source === source &&
        (record.roundNo ?? 0) === (roundNo ?? 0) &&
        record.reason === trimmedReason,
    )
  ) {
    return
  }
  const patient = patientVisits.find((item) => item.lsh === issue.lsh)
  const record: RuleFeedbackRecord = {
    id: `rule-feedback-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    time: formatDateTime(),
    source,
    doctorId: session.user.id,
    doctorName: session.user.name,
    dept: patient?.dept ?? '-',
    lsh: issue.lsh,
    issueId: issue.id,
    ruleCode: issue.ruleCode,
    title: issue.title,
    severity: issue.severity,
    original: issue.original,
    aiExplanation: issue.aiExplanation,
    reason: trimmedReason,
    roundNo,
    processed: false,
  }
  writeRuleFeedback([record, ...existing])
}

function readMessageOverrides(): Record<string, Partial<RectificationMessage>> {
  try {
    return JSON.parse(localStorage.getItem(MESSAGE_OVERRIDE_KEY) ?? '{}')
  } catch {
    return {}
  }
}

function applyMessageOverrides(messages: RectificationMessage[]): RectificationMessage[] {
  const overrides = readMessageOverrides()
  const merged = messages.map((message) =>
    normalizeRectificationMessage(
      overrides[message.id] ? { ...message, ...overrides[message.id] } : message,
    ),
  )
  const knownIds = new Set(merged.map((message) => message.id))
  const added = Object.values(overrides)
    .filter((message): message is RectificationMessage =>
      Boolean(message.id && !knownIds.has(message.id) && message.roundId && message.lsh),
    )
    .map(normalizeRectificationMessage)
  return [...merged, ...added]
}

function normalizeRectificationMessage(
  message: RectificationMessage,
): RectificationMessage {
  const legacyStatus = (message as { status: string }).status
  if (legacyStatus === '审核通过') {
    return { ...message, status: '复核通过', reviewResult: '复核通过' }
  }
  if (legacyStatus === '复核退回') {
    return { ...message, status: '已整改待复核', reviewResult: '退回整改' }
  }
  return message
}

function writeMessageOverride(id: string, patch: Partial<RectificationMessage>) {
  const current = readMessageOverrides()
  current[id] = { ...current[id], ...patch }
  localStorage.setItem(MESSAGE_OVERRIDE_KEY, JSON.stringify(current))
  window.dispatchEvent(new CustomEvent('qc:messages-changed'))
}

function notifyMessagesChanged() {
  window.dispatchEvent(new CustomEvent('qc:messages-changed'))
}

function nowText() {
  return formatDateTime()
}

function nextRoundNo(messages: RectificationMessage[], lsh: string) {
  return Math.max(0, ...messages.filter((message) => message.lsh === lsh).map((message) => message.roundNo)) + 1
}

function createRound(
  source: {
    lsh: string
    patientName: string
    doctorId: string
    doctorNo: string
    doctorName: string
    note: string
    issueIds: string[]
    markedIssueIds: string[]
    sourceRoundId?: string
  },
  existing: RectificationMessage[],
): RectificationMessage {
  const roundNo = nextRoundNo(existing, source.lsh)
  return {
    id: `msg-${source.lsh}-${roundNo}-${Date.now()}`,
    roundId: `round-${source.lsh}-${roundNo}`,
    roundNo,
    lsh: source.lsh,
    patientName: source.patientName,
    note: source.note,
    feedbackTime: nowText(),
    doctorId: source.doctorId,
    doctorNo: source.doctorNo,
    doctorName: source.doctorName,
    status: '待整改',
    sourceRoundId: source.sourceRoundId,
    issueIds: source.issueIds,
    markedIssueIds: source.markedIssueIds,
  }
}

function appendAudit(action: string, object: string, operator: string, role: string) {
  try {
    const current = JSON.parse(localStorage.getItem(AUDIT_EXTRA_KEY) ?? '[]') as Array<{
      id: string
      time: string
      operator: string
      role: string
      module: string
      action: string
      object: string
      result: string
      ip: string
    }>
    current.unshift({
      id: `audit-${Date.now()}`,
      time: formatDateTime(),
      operator,
      role,
      module: '病历流程',
      action,
      object,
      result: '成功',
      ip: '10.12.8.31',
    })
    localStorage.setItem(AUDIT_EXTRA_KEY, JSON.stringify(current.slice(0, 20)))
  } catch {
    // Auditing is best-effort in the local prototype.
  }
}

function requireSession(): AuthSession {
  const session = authService.getSession()
  if (!session) {
    throw new ApiError('SESSION_EXPIRED', '会话已过期，请重新登录')
  }
  return session
}

function isDoctorRole(roleCode: AuthSession['user']['roleCode']) {
  return roleCode === 'doctor_inpatient' || roleCode === 'doctor_outpatient'
}

function isSystemAdmin(roleCode: AuthSession['user']['roleCode']) {
  return roleCode === 'system_admin'
}

function assertPatientScope(session: AuthSession, patient: PatientVisit) {
  if (isDoctorRole(session.user.roleCode) && patient.doctorId !== session.user.id) {
    throw new ApiError('FORBIDDEN', '无权查看该患者')
  }
  if (
    isDoctorRole(session.user.roleCode) &&
    session.user.visitScope &&
    patient.visitType !== session.user.visitScope
  ) {
    throw new ApiError('FORBIDDEN', '该患者不在当前账号的接诊范围')
  }
  if (!isDoctorRole(session.user.roleCode) && patient.submitStatus !== 'submitted') {
    throw new ApiError('FORBIDDEN', '管理端仅可查看已提交病历')
  }
}

function readTaskOverrides(): Record<string, Partial<QcTask>> {
  try {
    return JSON.parse(localStorage.getItem(TASK_OVERRIDE_KEY) ?? '{}')
  } catch {
    return {}
  }
}

function writeTaskOverride(id: string, patch: Partial<QcTask>) {
  const current = readTaskOverrides()
  current[id] = { ...current[id], ...patch }
  localStorage.setItem(TASK_OVERRIDE_KEY, JSON.stringify(current))
}

function readCreatedTasks(): QcTask[] {
  try {
    return JSON.parse(localStorage.getItem(TASK_CREATED_KEY) ?? '[]')
  } catch {
    return []
  }
}

function writeCreatedTask(task: QcTask) {
  const current = readCreatedTasks()
  const next = [task, ...current.filter((item) => item.id !== task.id)]
  localStorage.setItem(TASK_CREATED_KEY, JSON.stringify(next.slice(0, 80)))
}

function removeLegacyPerfectScoreTasks() {
  const created = readCreatedTasks()
  const legacy = created.filter(
    (task) =>
      task.status === 'done' && task.score === 100 && task.issueCount === 0,
  )
  if (legacy.length === 0) return

  const legacyIds = new Set(legacy.map((task) => task.id))
  const legacyLshs = new Set(legacy.map((task) => task.lsh))
  localStorage.setItem(
    TASK_CREATED_KEY,
    JSON.stringify(created.filter((task) => !legacyIds.has(task.id))),
  )

  const taskOverrides = readTaskOverrides()
  legacyIds.forEach((id) => delete taskOverrides[id])
  localStorage.setItem(TASK_OVERRIDE_KEY, JSON.stringify(taskOverrides))

  const patientOverrides = readPatientOverrides()
  legacyLshs.forEach((lsh) => {
    if (patientOverrides[lsh]?.score === 100) delete patientOverrides[lsh]
  })
  localStorage.setItem(PATIENT_OVERRIDE_KEY, JSON.stringify(patientOverrides))
}

function applyTaskOverrides(tasks: QcTask[]) {
  removeLegacyPerfectScoreTasks()
  const overrides = readTaskOverrides()
  const knownIds = new Set(tasks.map((task) => task.id))
  const merged = [
    ...tasks,
    ...readCreatedTasks().filter((task) => !knownIds.has(task.id)),
  ]
  return merged.map((task) => {
    const next = overrides[task.id] ? { ...task, ...overrides[task.id] } : task
    return next.score != null && next.score >= 100 ? { ...next, score: 99 } : next
  })
}

function readScheduledTaskOverrides(): Record<string, ScheduledTask> {
  try {
    return JSON.parse(localStorage.getItem(SCHEDULED_TASK_OVERRIDE_KEY) ?? '{}')
  } catch {
    return {}
  }
}

function applyScheduledTaskOverrides(tasks: ScheduledTask[]): ScheduledTask[] {
  const overrides = readScheduledTaskOverrides()
  const merged = tasks.map((task) =>
    overrides[task.id] ? { ...task, ...overrides[task.id] } : task,
  )
  const knownIds = new Set(merged.map((task) => task.id))
  return [
    ...merged,
    ...Object.values(overrides).filter((task) => task.id && !knownIds.has(task.id)),
  ]
}

function writeScheduledTaskOverride(task: ScheduledTask) {
  const current = readScheduledTaskOverrides()
  current[task.id] = task
  localStorage.setItem(SCHEDULED_TASK_OVERRIDE_KEY, JSON.stringify(current))
}

function readCreatedScheduledRuns(): ScheduledRun[] {
  try {
    return JSON.parse(localStorage.getItem(SCHEDULED_RUN_CREATED_KEY) ?? '[]')
  } catch {
    return []
  }
}

function writeCreatedScheduledRun(run: ScheduledRun) {
  const current = readCreatedScheduledRuns()
  localStorage.setItem(
    SCHEDULED_RUN_CREATED_KEY,
    JSON.stringify([run, ...current.filter((item) => item.id !== run.id)].slice(0, 40)),
  )
}

function readScheduledRunOverrides(): Record<string, Partial<ScheduledRun>> {
  try {
    return JSON.parse(
      localStorage.getItem(SCHEDULED_RUN_OVERRIDE_KEY) ?? '{}',
    )
  } catch {
    return {}
  }
}

function writeScheduledRunOverride(runId: string, patch: Partial<ScheduledRun>) {
  const current = readScheduledRunOverrides()
  current[runId] = { ...current[runId], ...patch }
  localStorage.setItem(SCHEDULED_RUN_OVERRIDE_KEY, JSON.stringify(current))
}

function readScheduledRunRecordOverrides(): Record<
  string,
  Record<string, Partial<ScheduledRunRecord>>
> {
  try {
    return JSON.parse(localStorage.getItem(SCHEDULED_RUN_RECORD_OVERRIDE_KEY) ?? '{}')
  } catch {
    return {}
  }
}

function writeScheduledRunRecordOverride(
  runId: string,
  recordId: string,
  patch: Partial<ScheduledRunRecord>,
) {
  const current = readScheduledRunRecordOverrides()
  current[runId] = {
    ...current[runId],
    [recordId]: { ...current[runId]?.[recordId], ...patch },
  }
  localStorage.setItem(SCHEDULED_RUN_RECORD_OVERRIDE_KEY, JSON.stringify(current))
}

function applyScheduledRunRecordOverrides(run: ScheduledRun): ScheduledRun {
  const runOverrides = readScheduledRunRecordOverrides()[run.id]
  if (!runOverrides) return run
  return {
    ...run,
    records: run.records.map((record) =>
      runOverrides[record.id] ? { ...record, ...runOverrides[record.id] } : record,
    ),
  }
}

function listMergedScheduledRuns(): ScheduledRun[] {
  const runOverrides = readScheduledRunOverrides()
  return [...readCreatedScheduledRuns(), ...scheduledRuns]
    .map((run) => ({ ...run, ...(runOverrides[run.id] ?? {}) }))
    .map(applyScheduledRunRecordOverrides)
    .sort((a, b) =>
      (b.startedAt || b.scheduledAt).localeCompare(a.startedAt || a.scheduledAt),
    )
}

function cancelOpenTasksForPatient(lsh: string) {
  const cancelledAt = formatDateTime()
  applyTaskOverrides(qcTasks)
    .filter((task) => task.lsh === lsh && (task.status === 'queued' || task.status === 'running'))
    .forEach((task) =>
      writeTaskOverride(task.id, {
        status: 'cancelled',
        cancelReason: '医生解锁退回',
        cancelReasonCode: 'doctor_unlock',
        cancelledAt,
      }),
    )
  listMergedScheduledRuns().forEach((run) => {
    run.records
      .filter(
        (record) =>
          record.lsh === lsh &&
          (record.status === 'queued' || record.status === 'running'),
      )
      .forEach((record) =>
        writeScheduledRunRecordOverride(run.id, record.id, {
          status: 'cancelled',
          cancelReason: '医生解锁退回',
          cancelReasonCode: 'doctor_unlock',
          cancelledAt,
        }),
      )
  })
}

function notifyQcDataChanged() {
  window.dispatchEvent(new Event('qc:tasks-changed'))
  window.dispatchEvent(new Event('qc:patients-changed'))
}

function computeQcRunResult(lsh: string, patient: PatientVisit): QcRunResult & {
  high: number
  review: number
} {
  let issues = applyIssueOverrides(
    qcIssues.filter((issue) => issue.lsh === lsh && issue.status === 'open'),
  )
  if (issues.length === 0) {
    const seed = Array.from(lsh).reduce((sum, char) => sum + char.charCodeAt(0), 0)
    const severityPattern: QcIssue['severity'][] = [
      'high',
      'review',
      'high',
      'review',
      'high',
      'review',
    ]
    const count = (seed % 3) + 4
    const stamp = Date.now()
    issues = Array.from({ length: count }, (_, index) => {
      const issue = createFallbackIssue(patient, severityPattern[index], index)
      return {
        ...issue,
        id: `${issue.id}-${stamp}-${index + 1}`,
        evidence: issue.evidence.map((evidence) => ({
          ...evidence,
          id: `${evidence.id}-${stamp}-${index + 1}`,
        })),
      }
    })
    writeCreatedIssues(lsh, issues)
    qcIssues.push(...issues)
  }
  const high = issues.filter((issue) => issue.severity === 'high').length
  const review = issues.filter((issue) => issue.severity === 'review').length
  const score =
    Math.max(60, Math.min(99, 100 - high * 5 - review * 2))
  return { issues, score, high, review, latestQcTime: formatDateTime() }
}

function createFallbackIssuesByCount(
  patient: PatientVisit,
  highCount: number,
  reviewCount: number,
): QcIssue[] {
  const stamp = Date.now()
  return [
    ...Array.from({ length: highCount }, (_, index) =>
      createFallbackIssue(patient, 'high', index),
    ),
    ...Array.from({ length: reviewCount }, (_, index) =>
      createFallbackIssue(patient, 'review', index),
    ),
  ].map((issue, index) => ({
    ...issue,
    id: `${issue.id}-restore-${stamp}-${index + 1}`,
    evidence: issue.evidence.map((evidence) => ({
      ...evidence,
      id: `${evidence.id}-restore-${stamp}-${index + 1}`,
    })),
  }))
}

function beginQcTask(
  lsh: string,
  triggerType: 'doctor' | 'realtime_batch',
): {
  task: QcTask
  completion: Promise<QcRunResult>
} {
  const session = requireSession()
  const isManagementTask = triggerType === 'realtime_batch'
  const patient = patientVisits.find((item) => item.lsh === lsh)
  if (!patient) throw new ApiError('NOT_FOUND', '病历不存在或未同步')
  const current = applyPatientOverride(patient)
  assertPatientScope(session, current)
  if (current.archiveStatus === 'archived') {
    throw new ApiError('ARCHIVED', '病历已归档，不可重新质控')
  }
  if (current.qcStatus === 'queued' || current.qcStatus === 'running') {
    throw new ApiError('STATE_INVALID', '质控任务排队中或运行中')
  }
  if (isManagementTask && current.submitStatus !== 'submitted') {
    throw new ApiError('STATE_INVALID', '仅已提交病历可发起管理端质控')
  }
  const latestRound = applyMessageOverrides(rectificationMessages)
    .filter((message) => message.lsh === lsh)
    .sort(
      (a, b) =>
        a.roundNo - b.roundNo || a.feedbackTime.localeCompare(b.feedbackTime),
    )
    .at(-1)
  if (
    latestRound &&
    (isManagementTask
      ? ['待整改', '已整改待复核', '已申诉待复核', '复核通过']
      : ['待整改', '已整改待复核', '已申诉待复核']
    ).includes(latestRound.status)
  ) {
    throw new ApiError('STATE_INVALID', '该病历正在整改/复核中，不能发起质控')
  }

  const triggerTime = formatDateTime()
  const task: QcTask = {
    id: `task-${triggerType}-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    name: `${current.name}-${triggerTime.replace(/\D/g, '')}`,
    lsh,
    patientName: current.name,
    dept: current.dept,
    doctorName: current.doctorName,
    status: 'queued',
    triggerType,
    triggerTime,
    highCount: 0,
    issueCount: 0,
    recordVersion: current.submissionVersion ?? 1,
  }
  writeCreatedTask(task)
  writePatientOverride(lsh, { qcStatus: 'queued' })
  appendAudit(
    isManagementTask ? '创建管理端AI质控任务' : '创建医生AI质控任务',
    task.id,
    session.user.name,
    session.user.roleName,
  )
  notifyQcDataChanged()

  const completion = new Promise<QcRunResult>((resolve, reject) => {
    window.setTimeout(() => {
      const runningTask = applyTaskOverrides(qcTasks).find((item) => item.id === task.id)
      if (!runningTask || runningTask.status === 'cancelled') {
        reject(new ApiError('STATE_INVALID', '质控任务已取消'))
        return
      }
      writeTaskOverride(task.id, { status: 'running' })
      writePatientOverride(lsh, { qcStatus: 'running' })
      notifyQcDataChanged()

      window.setTimeout(() => {
        const finishedTask = applyTaskOverrides(qcTasks).find((item) => item.id === task.id)
        if (!finishedTask || finishedTask.status === 'cancelled') {
          reject(new ApiError('STATE_INVALID', '质控任务已取消'))
          return
        }
        const latestPatient = applyPatientOverride(patient)
        if (
          (isManagementTask && latestPatient.submitStatus !== 'submitted') ||
          (latestPatient.submissionVersion ?? 1) !== task.recordVersion
        ) {
          reject(new ApiError('STATE_INVALID', '病历版本已变化，本次质控结果已丢弃'))
          return
        }
        const result = computeQcRunResult(lsh, current)
        writePatientOverride(lsh, {
          qcStatus: 'done',
          score: result.score,
          latestQcTime: result.latestQcTime,
          highCount: result.high,
          reviewCount: result.review,
          archiveSource: 'direct',
          processStatus:
            current.submitStatus === 'submitted' &&
            !['已处理待整改', '已整改待复核', '已申诉待复核'].includes(
              current.processStatus,
            )
              ? '待处理'
              : current.processStatus,
        })
        writeTaskOverride(task.id, {
          status: 'done',
          score: result.score,
          highCount: result.high,
          issueCount: result.issues.length,
        })
        appendAudit('完成AI质控', lsh, session.user.name, session.user.roleName)
        notifyQcDataChanged()
        resolve(result)
      }, 1200)
    }, 350)
  })

  return { task, completion }
}

function overviewDateKey(value: string | undefined) {
  return value?.slice(0, 10) ?? ''
}

function inOverviewRange(value: string | undefined, from: string, to: string) {
  const key = overviewDateKey(value)
  return Boolean(key && key >= from && key <= to)
}

function overviewDateList(from: string, to: string) {
  const result: string[] = []
  const cursor = new Date(`${from}T00:00:00`)
  const end = new Date(`${to}T00:00:00`)
  if (Number.isNaN(cursor.getTime()) || Number.isNaN(end.getTime())) return result
  while (cursor <= end && result.length < 370) {
    const year = cursor.getFullYear()
    const month = String(cursor.getMonth() + 1).padStart(2, '0')
    const day = String(cursor.getDate()).padStart(2, '0')
    result.push(`${year}-${month}-${day}`)
    cursor.setDate(cursor.getDate() + 1)
  }
  return result
}

function overviewBucketKey(date: string, granularity: OverviewGranularity) {
  if (granularity === 'month') return date.slice(0, 7)
  if (granularity === 'week') {
    const value = new Date(`${date}T00:00:00`)
    const weekday = value.getDay()
    value.setDate(value.getDate() - (weekday === 0 ? 6 : weekday - 1))
    const month = String(value.getMonth() + 1).padStart(2, '0')
    const day = String(value.getDate()).padStart(2, '0')
    return `${value.getFullYear()}-${month}-${day}`
  }
  return date
}

function overviewBucketLabel(key: string, granularity: OverviewGranularity) {
  if (granularity === 'month') return `${key.slice(5, 7)}月`
  if (granularity === 'week') return `${key.slice(5, 7)}-${key.slice(8, 10)}周`
  return key.slice(5)
}

function buildOverviewData(filters: OverviewFilters): OverviewDashboardData {
  const allPatients = patientVisits.map(applyPatientOverride)
  const scopedPatients = allPatients.filter(
    (patient) => filters.visitType === 'all' || patient.visitType === filters.visitType,
  )
  const departments = Array.from(new Set(scopedPatients.map((patient) => patient.dept))).sort(
    (a, b) => a.localeCompare(b, 'zh-CN'),
  )
  const doctors = Array.from(
    new Map(
      scopedPatients.map((patient) => [
        `${patient.doctorId}-${patient.dept}`,
        { name: patient.doctorName, dept: patient.dept },
      ]),
    ).values(),
  ).sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))

  const matchesPatient = (patient: PatientVisit) =>
    (filters.visitType === 'all' || patient.visitType === filters.visitType) &&
    (filters.dept === 'all' || patient.dept === filters.dept) &&
    (filters.doctor === 'all' || patient.doctorName === filters.doctor)

  const donePatients = allPatients.filter(
    (patient) =>
      patient.qcStatus === 'done' &&
      matchesPatient(patient) &&
      inOverviewRange(patient.latestQcTime, filters.from, filters.to),
  )
  const archived = allPatients.filter(
    (patient) =>
      patient.archiveStatus === 'archived' &&
      matchesPatient(patient) &&
      inOverviewRange(patient.archiveTime, filters.from, filters.to),
  ).length

  const patientByLsh = new Map(allPatients.map((patient) => [patient.lsh, patient]))
  const doneLshSet = new Set(donePatients.map((patient) => patient.lsh))
  const issueRows = (() => {
    const seen = new Set<string>()
    return applyIssueOverrides(qcIssues)
      .filter((issue) => doneLshSet.has(issue.lsh))
      .filter((issue) => {
        const key = `${issue.lsh}|${issue.ruleCode}|${issue.docId}|${issue.title}`
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
      .map((issue) => {
        const patient = patientByLsh.get(issue.lsh)
        const rule = rules.find((item) => item.ruleCode === issue.ruleCode)
        return {
          lsh: issue.lsh,
          patientName: patient?.name ?? '',
          dept: patient?.dept ?? '',
          doctorName: patient?.doctorName ?? '',
          qcTime: patient?.latestQcTime ?? '',
          visitType: patient?.visitType ?? 'inpatient',
          ruleId: issue.ruleCode || '未映射',
          issueName: rule?.dimension ?? issue.title,
          module: rule?.module ?? issue.docName ?? '病历文书',
          recordType:
            rule?.recordType ??
            (patient?.visitType === 'outpatient' ? '门诊病历' : '住院病历'),
        }
      })
  })()

  const topRuleMap = new Map<string, OverviewDashboardData['topRules'][number]>()
  issueRows.forEach((issue) => {
    const key = `${issue.ruleId}|${issue.issueName}`
    const current = topRuleMap.get(key)
    if (current) current.count += 1
    else {
      topRuleMap.set(key, {
        ruleId: issue.ruleId,
        issueName: issue.issueName,
        module: issue.module,
        recordType: issue.recordType,
        count: 1,
      })
    }
  })
  const topRules = Array.from(topRuleMap.values())
    .sort((a, b) => b.count - a.count || a.issueName.localeCompare(b.issueName, 'zh-CN'))
    .slice(0, 50)

  const bucketMap = new Map<string, { issues: number; high: number }>()
  overviewDateList(filters.from, filters.to).forEach((date) => {
    bucketMap.set(overviewBucketKey(date, filters.granularity), { issues: 0, high: 0 })
  })
  const issueSeverityByLsh = new Map<string, { total: number; high: number }>()
  applyIssueOverrides(qcIssues).forEach((issue) => {
    if (!doneLshSet.has(issue.lsh)) return
    const current = issueSeverityByLsh.get(issue.lsh) ?? { total: 0, high: 0 }
    current.total += 1
    if (issue.severity === 'high') current.high += 1
    issueSeverityByLsh.set(issue.lsh, current)
  })
  donePatients.forEach((patient) => {
    const key = overviewBucketKey(overviewDateKey(patient.latestQcTime), filters.granularity)
    const current = bucketMap.get(key) ?? { issues: 0, high: 0 }
    const counts = issueSeverityByLsh.get(patient.lsh)
    current.issues += counts?.total ?? 0
    current.high += counts?.high ?? patient.highCount
    bucketMap.set(key, current)
  })
  const trend = Array.from(bucketMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => ({
      label: overviewBucketLabel(key, filters.granularity),
      issues: value.issues,
      high: value.high,
    }))

  const rounds = applyMessageOverrides(rectificationMessages).filter((message) => {
    if (!inOverviewRange(message.feedbackTime, filters.from, filters.to)) return false
    const patient = patientByLsh.get(message.lsh)
    return (
      (filters.dept === 'all' || patient?.dept === filters.dept) &&
      (filters.doctor === 'all' || message.doctorName === filters.doctor)
    )
  })
  const completedRounds = rounds.filter(
    (message) => message.status === '复核通过' || message.reviewResult === '复核通过',
  ).length
  const scores = donePatients
    .map((patient) => patient.score)
    .filter((score): score is number => score != null)

  return {
    metrics: {
      reviewed: donePatients.length,
      high: donePatients.reduce((sum, patient) => sum + patient.highCount, 0),
      avgScore: scores.length
        ? scores.reduce((sum, score) => sum + score, 0) / scores.length
        : null,
      rectifyRate: rounds.length ? Math.round((completedRounds / rounds.length) * 100) : null,
      archived,
    },
    trend,
    topRules,
    issueRows,
    options: { departments, doctors },
  }
}

export const dataService = {
  async listPatients(): Promise<PatientVisit[]> {
    const session = requireSession()
    const scenario = readScenario()
    return simulate(
      () => {
        if (scenario.failureMode === 'empty') return []
        return [...patientVisits]
          .sort((a, b) => b.visitTime.localeCompare(a.visitTime))
          .map(applyPatientOverride)
          .filter((patient) => {
            if (isDoctorRole(session.user.roleCode)) {
              return (
                patient.doctorId === session.user.id &&
                (!session.user.visitScope || patient.visitType === session.user.visitScope)
              )
            }
            return patient.submitStatus === 'submitted'
          })
      },
      { failMode: 'forbidden' },
    )
  },

  async getPatient(lsh: string): Promise<PatientVisit> {
    const session = requireSession()
    return simulate(() => {
      const patient = patientVisits.find((item) => item.lsh === lsh)
      if (!patient) throw new ApiError('NOT_FOUND', '病历不存在或未同步')
      const next = applyPatientOverride(patient)
      assertPatientScope(session, next)
      return next
    })
  },

  async getDocuments(lsh: string): Promise<DocumentNode[]> {
    const session = requireSession()
    return simulate(() => {
      const patient = patientVisits.find((item) => item.lsh === lsh)
      if (!patient) throw new ApiError('NOT_FOUND', '病历不存在或未同步')
      assertPatientScope(session, patient)
      const next = applyPatientOverride(patient)
      assertPatientScope(session, next)
      return getDocumentNodes(lsh, next.historyAvailable, next.visitType)
    })
  },

  async getIssues(lsh: string): Promise<QcIssue[]> {
    const session = requireSession()
    return simulate(() => {
      if (readScenario().failureMode === 'empty') return []
      const patient = patientVisits.find((item) => item.lsh === lsh)
      if (!patient) throw new ApiError('NOT_FOUND', '病历不存在或未同步')
      const current = applyPatientOverride(patient)
      assertPatientScope(session, current)
      const matched = applyIssueOverrides(qcIssues.filter((issue) => issue.lsh === lsh))
      if (
        matched.length > 0 ||
        current.qcStatus !== 'done' ||
        ((current.highCount ?? 0) === 0 && (current.reviewCount ?? 0) === 0)
      ) {
        return matched
      }
      const latestTask = applyTaskOverrides(qcTasks)
        .filter((task) => task.lsh === lsh && task.status === 'done')
        .sort((a, b) => b.triggerTime.localeCompare(a.triggerTime))[0]
      const highCount = Math.max(current.highCount ?? 0, latestTask?.highCount ?? 0)
      const reviewCount = Math.max(
        current.reviewCount ?? 0,
        Math.max(0, (latestTask?.issueCount ?? 0) - highCount),
      )
      if (highCount === 0 && reviewCount === 0) return matched
      const restored = createFallbackIssuesByCount(current, highCount, reviewCount)
      writeCreatedIssues(lsh, restored)
      qcIssues.push(...restored)
      return restored
    })
  },

  async triggerDoctorQcBatch(lshs: string[]): Promise<QcTask[]> {
    return lshs.map((lsh) => {
      const { task, completion } = beginQcTask(lsh, 'doctor')
      completion.catch(() => undefined)
      return task
    })
  },

  async runDoctorQc(lsh: string): Promise<QcRunResult> {
    return beginQcTask(lsh, 'doctor').completion
  },

  async triggerManagementQcBatch(lshs: string[]): Promise<QcTask[]> {
    return lshs.map((lsh) => {
      const { task, completion } = beginQcTask(lsh, 'realtime_batch')
      completion.catch(() => undefined)
      return task
    })
  },

  async runQc(lsh: string): Promise<QcRunResult> {
    const session = requireSession()
    return simulate(
      () => {
        const patient = patientVisits.find((item) => item.lsh === lsh)
        if (!patient) throw new ApiError('NOT_FOUND', '病历不存在或未同步')
        const current = applyPatientOverride(patient)
        if (!isDoctorRole(session.user.roleCode) && current.submitStatus !== 'submitted') {
          throw new ApiError(
            'STATE_INVALID',
            '病历已被医生解锁退回，本次质控结果已丢弃',
          )
        }
        assertPatientScope(session, current)
        if (current.archiveStatus === 'archived') {
          throw new ApiError('ARCHIVED', '病历已归档，不可重新质控')
        }
        if (current.qcStatus === 'queued' || current.qcStatus === 'running') {
          throw new ApiError('STATE_INVALID', '质控任务排队中或运行中')
        }
        const doctorRole = isDoctorRole(session.user.roleCode)
        const latestRound = applyMessageOverrides(rectificationMessages)
          .filter((message) => message.lsh === lsh)
          .sort(
            (a, b) =>
              a.roundNo - b.roundNo || a.feedbackTime.localeCompare(b.feedbackTime),
          )
          .at(-1)
        if (
          latestRound &&
          (doctorRole
            ? ['待整改', '已整改待复核', '已申诉待复核'].includes(latestRound.status)
            : ['待整改', '已整改待复核', '已申诉待复核', '复核通过'].includes(
                latestRound.status,
              ))
        ) {
          throw new ApiError(
            'STATE_INVALID',
            doctorRole
              ? '该病历正在整改/复核中，不能发起质控'
              : '该病历正在整改/复核中或已完成复核，不能发起质控',
          )
        }
        const result = computeQcRunResult(lsh, current)
        const { high, review, score, latestQcTime } = result
        writePatientOverride(lsh, {
          qcStatus: 'done',
          score,
          latestQcTime,
          highCount: high,
          reviewCount: review,
          archiveSource: 'direct',
          processStatus:
            current.submitStatus === 'submitted' &&
            !['已处理待整改', '已整改待复核', '已申诉待复核'].includes(current.processStatus)
              ? '待处理'
              : current.processStatus,
        })
        appendAudit('完成AI质控', lsh, session.user.name, session.user.roleName)
        return { issues: result.issues, score, latestQcTime }
      },
      { latencyMs: 1200, failMode: 'timeout' },
    )
  },

  async cancelQc(lsh: string): Promise<PatientVisit> {
    const session = requireSession()
    return simulate(() => {
      const patient = patientVisits.find((item) => item.lsh === lsh)
      if (!patient) throw new ApiError('NOT_FOUND', '病历不存在或未同步')
      const current = applyPatientOverride(patient)
      if (current.qcStatus !== 'queued' && current.qcStatus !== 'running') {
        throw new ApiError('STATE_INVALID', '仅排队中或质控中的病历可取消质控')
      }
      writePatientOverride(lsh, {
        qcStatus: 'cancelled',
        processStatus: '已提交待质控',
      })
      const task = applyTaskOverrides(qcTasks).find(
        (item) =>
          item.lsh === lsh &&
          (item.status === 'queued' || item.status === 'running'),
      )
      if (task) {
        writeTaskOverride(task.id, {
          status: 'cancelled',
          cancelReason: '质控人员取消质控',
          cancelReasonCode: 'manual_cancel',
          cancelledAt: formatDateTime(),
        })
      }
      appendAudit('取消AI质控', lsh, session.user.name, session.user.roleName)
      notifyQcDataChanged()
      return applyPatientOverride(patient)
    })
  },

  async updateIssueStatus(
    issueId: string,
    status: QcIssue['status'],
    reason?: string,
    roundId?: string,
  ): Promise<void> {
    const session = requireSession()
    await simulate(() => {
      const statuses = readIssueStatuses()
      statuses[issueId] = status
      localStorage.setItem(ISSUE_STATUS_KEY, JSON.stringify(statuses))
      if (status === 'appealed' && reason?.trim()) {
        let notes: Record<string, string> = {}
        try {
          notes = JSON.parse(localStorage.getItem(ISSUE_NOTE_KEY) ?? '{}')
        } catch {
          notes = {}
        }
        notes[issueId] = reason.trim()
        localStorage.setItem(ISSUE_NOTE_KEY, JSON.stringify(notes))
        const issue = qcIssues.find((item) => item.id === issueId)
        if (issue) {
          const round = roundId
            ? applyMessageOverrides(rectificationMessages).find(
                (item) => item.roundId === roundId,
              )
            : undefined
          appendRuleFeedback(
            issue,
            reason,
            round ? '整改申诉' : '自主质控',
            session,
            round?.roundNo,
          )
        }
      }
    })
  },

  async reportFalsePositive(issueId: string, reason: string): Promise<void> {
    const session = requireSession()
    await simulate(() => {
      const statuses = readIssueStatuses()
      statuses[issueId] = 'appealed'
      localStorage.setItem(ISSUE_STATUS_KEY, JSON.stringify(statuses))
      let notes: Record<string, string> = {}
      try {
        notes = JSON.parse(localStorage.getItem(ISSUE_NOTE_KEY) ?? '{}')
      } catch {
        notes = {}
      }
      notes[issueId] = reason
      localStorage.setItem(ISSUE_NOTE_KEY, JSON.stringify(notes))
      const issue = qcIssues.find((item) => item.id === issueId)
      if (issue) {
        appendRuleFeedback(issue, reason, '自主质控', session)
      }
      appendAudit('自主质控申诉', issueId, session.user.name, session.user.roleName)
    })
  },

  async listTasks(): Promise<QcTask[]> {
    const session = requireSession()
    return simulate(() => {
      if (readScenario().failureMode === 'empty') return []
      const visibleLsh = new Set(
        patientVisits
          .map(applyPatientOverride)
          .filter((patient) =>
            isDoctorRole(session.user.roleCode)
              ? patient.doctorId === session.user.id &&
                (!session.user.visitScope || patient.visitType === session.user.visitScope)
              : true,
          )
          .map((patient) => patient.lsh),
      )
      return applyTaskOverrides(qcTasks)
        .filter((task) => task.triggerType === 'doctor' && visibleLsh.has(task.lsh))
        .sort((a, b) => b.triggerTime.localeCompare(a.triggerTime))
    })
  },

  async listManagementTasks(): Promise<QcTask[]> {
    requireSession()
    return simulate(() =>
      applyTaskOverrides(qcTasks)
        .filter((task) => task.triggerType === 'realtime_batch')
        .sort((a, b) => b.triggerTime.localeCompare(a.triggerTime)),
    )
  },

  async updateQcTaskStatus(
    taskId: string,
    status: QcTask['status'],
    cancelReason?: string,
  ): Promise<QcTask> {
    const session = requireSession()
    return simulate(() => {
      const task = applyTaskOverrides(qcTasks).find((item) => item.id === taskId)
      if (!task) throw new ApiError('NOT_FOUND', '质控任务不存在')
      let patch: Partial<QcTask> = { status, cancelReason }
      if (status === 'queued') {
        if (task.status !== 'failed' && task.status !== 'cancelled') {
          throw new ApiError('STATE_INVALID', '当前任务状态不可重试')
        }
        if (
          task.cancelReasonCode === 'doctor_unlock' ||
          task.cancelReason?.includes('解锁')
        ) {
          throw new ApiError('STATE_INVALID', '病历已解锁退回，请重新发起质控')
        }
        const patient = patientVisits.find((item) => item.lsh === task.lsh)
        if (!patient) throw new ApiError('NOT_FOUND', '病历不存在或未同步')
        const current = applyPatientOverride(patient)
        if (current.submitStatus !== 'submitted' || current.archiveStatus === 'archived') {
          throw new ApiError('STATE_INVALID', '病历当前不可质控，请稍后重新发起')
        }
        if ((current.submissionVersion ?? 1) !== (task.recordVersion ?? 1)) {
          throw new ApiError('STATE_INVALID', '病历版本已变化，请重新发起质控')
        }
        patch = {
          status: 'queued',
          cancelReason: undefined,
          cancelReasonCode: undefined,
          cancelledAt: undefined,
        }
        writePatientOverride(task.lsh, { qcStatus: 'queued' })
      }
      if (status === 'cancelled') {
        patch = {
          status: 'cancelled',
          cancelReason: cancelReason || '质控人员手动取消',
          cancelReasonCode: 'manual_cancel',
          cancelledAt: formatDateTime(),
        }
      }
      writeTaskOverride(taskId, patch)
      appendAudit(
        status === 'cancelled' ? '取消质控任务' : '重试质控任务',
        taskId,
        session.user.name,
        session.user.roleName,
      )
      return { ...task, ...patch }
    })
  },

  async listAllIssues(): Promise<QcIssue[]> {
    requireSession()
    return simulate(() => {
      if (readScenario().failureMode === 'empty') return []
      return applyIssueOverrides(qcIssues)
    })
  },

  async listMessages(): Promise<RectificationMessage[]> {
    const session = requireSession()
    return simulate(() => {
      if (readScenario().failureMode === 'empty') return []
      return applyMessageOverrides(rectificationMessages)
        .filter((message) =>
          isDoctorRole(session.user.roleCode)
            ? message.doctorId === session.user.id
            : true,
        )
        .sort((a, b) => b.feedbackTime.localeCompare(a.feedbackTime))
    })
  },

  async getRectificationReviewCounts(): Promise<{
    outpatient: number
    inpatient: number
  }> {
    requireSession()
    return simulate(() => {
      const latestByLsh = new Map<string, RectificationMessage>()
      applyMessageOverrides(rectificationMessages)
        .slice()
        .sort(
          (a, b) =>
            a.roundNo - b.roundNo || a.feedbackTime.localeCompare(b.feedbackTime),
        )
        .forEach((message) => latestByLsh.set(message.lsh, message))
      const counts = { outpatient: 0, inpatient: 0 }
      latestByLsh.forEach((message) => {
        if (
          message.status !== '已整改待复核' &&
          message.status !== '已申诉待复核'
        ) {
          return
        }
        const visitType =
          patientVisits.find((patient) => patient.lsh === message.lsh)?.visitType ??
          (message.lsh.startsWith('MZ') ? 'outpatient' : 'inpatient')
        counts[visitType] += 1
      })
      return counts
    })
  },

  async listPatientRounds(lsh: string): Promise<RectificationMessage[]> {
    const session = requireSession()
    return simulate(() => {
      const patient = patientVisits.find((item) => item.lsh === lsh)
      if (!patient) throw new ApiError('NOT_FOUND', '病历不存在或未同步')
      assertPatientScope(session, applyPatientOverride(patient))
      return applyMessageOverrides(rectificationMessages)
        .filter((message) => message.lsh === lsh)
        .sort((a, b) => b.roundNo - a.roundNo)
    })
  },

  async returnForRectification(
    lsh: string,
    note: string,
    markedIssueIds: string[],
  ): Promise<RectificationMessage> {
    const session = requireSession()
    return simulate(() => {
      const base = patientVisits.find((item) => item.lsh === lsh)
      if (!base) throw new ApiError('NOT_FOUND', '病历不存在或未同步')
      const patient = applyPatientOverride(base)
      if (patient.submitStatus !== 'submitted') {
        throw new ApiError('STATE_INVALID', '未提交病历不可发起整改')
      }
      if (patient.qcStatus !== 'done') {
        throw new ApiError('STATE_INVALID', '未完成质控的病历不可发起整改')
      }
      if (note.trim().length < 4) {
        throw new ApiError('NOTE_REQUIRED', '请填写整改反馈说明')
      }
      const messages = applyMessageOverrides(rectificationMessages)
      const hasActiveRound = messages.some(
        (message) =>
          message.lsh === lsh &&
          ['待整改', '已整改待复核', '已申诉待复核'].includes(message.status),
      )
      if (hasActiveRound) {
        throw new ApiError('STATE_INVALID', '当前已有待整改或待复核轮次')
      }
      const issueIds = applyIssueOverrides(qcIssues)
        .filter((issue) => issue.lsh === lsh && issue.status === 'open')
        .map((issue) => issue.id)
      const message = createRound(
        {
          lsh,
          patientName: patient.name,
          doctorId: patient.doctorId,
          doctorNo: '',
          doctorName: patient.doctorName,
          note: note.trim(),
          issueIds,
          markedIssueIds,
        },
        messages,
      )
      writeMessageOverride(message.id, message)
      writePatientOverride(lsh, { processStatus: '已处理待整改' })
      appendAudit('发起整改', message.roundId, session.user.name, session.user.roleName)
      notifyQcDataChanged()
      return message
    })
  },

  async submitRectification(
    messageId: string,
    status: RectificationMessage['status'],
    doctorNote: string,
    issueActions: Array<{
      issueId: string
      action: 'fixed' | 'appealed'
      reason?: string
    }> = [],
  ): Promise<RectificationMessage> {
    const session = requireSession()
    return simulate(() => {
      const message = applyMessageOverrides(rectificationMessages).find(
        (item) => item.id === messageId,
      )
      if (!message) throw new ApiError('NOT_FOUND', '整改消息不存在')
      if (message.status !== '待整改') {
        throw new ApiError('STATE_INVALID', '当前整改轮次不可重复提交')
      }
      if (doctorNote.trim().length < 4) {
        throw new ApiError('NOTE_REQUIRED', '请填写整改说明')
      }
      const patch = {
        status,
        doctorSubmitTime: nowText(),
        doctorNote: doctorNote.trim(),
        issueStates: Object.fromEntries(
          issueActions.map((action) => [
            action.issueId,
            {
              status: action.action,
              reason: action.reason?.trim(),
              at: nowText(),
            },
          ]),
        ),
      }
      writeMessageOverride(message.id, patch)
      writePatientOverride(message.lsh, {
        processStatus:
          status === '已申诉待复核' || status === '已整改待复核'
            ? status
            : '已处理待整改',
      })
      issueActions
        .filter((action) => action.action === 'appealed' && action.reason?.trim())
        .forEach((action) => {
          const issue = qcIssues.find((item) => item.id === action.issueId)
          if (issue) {
            appendRuleFeedback(
              issue,
              action.reason ?? '',
              '整改申诉',
              session,
              message.roundNo,
            )
          }
        })
      appendAudit('提交整改', message.roundId, session.user.name, session.user.roleName)
      notifyQcDataChanged()
      return { ...message, ...patch }
    })
  },

  async reviewRectification(
    messageId: string,
    action: '复核通过' | '退回整改',
    note: string,
    markedIssueIds: string[] = [],
  ): Promise<RectificationMessage> {
    const session = requireSession()
    return simulate(() => {
      const message = applyMessageOverrides(rectificationMessages).find(
        (item) => item.id === messageId,
      )
      if (!message) throw new ApiError('NOT_FOUND', '整改消息不存在')
      if (!['已整改待复核', '已申诉待复核'].includes(message.status)) {
        throw new ApiError('STATE_INVALID', '当前整改轮次不可复核')
      }
      const patch = {
        status: action === '复核通过' ? ('复核通过' as const) : message.status,
        reviewResult: action,
        reviewTime: nowText(),
        reviewer: session.user.name,
        reviewNote: note.trim() || (action === '复核通过' ? '复核通过' : '退回整改'),
      }
      writeMessageOverride(message.id, patch)
      if (action === '退回整改') {
        const messages = applyMessageOverrides(rectificationMessages).map((item) =>
          item.id === message.id ? { ...item, ...patch } : item,
        )
        const next = createRound(
          {
            lsh: message.lsh,
            patientName: message.patientName,
            doctorId: message.doctorId,
            doctorNo: message.doctorNo,
            doctorName: message.doctorName,
            // 后续轮次的触发说明统一读取上一轮复核意见，不在新轮次重复写入。
            note: '',
            issueIds: message.issueIds ?? [],
            markedIssueIds,
            sourceRoundId: message.roundId,
          },
          messages,
        )
        writeMessageOverride(next.id, next)
        writePatientOverride(message.lsh, { processStatus: '已处理待整改' })
      } else {
        writePatientOverride(message.lsh, {
          processStatus: '待处理',
          archiveSource: 'review_passed',
        })
      }
      if (message.lsh && note.trim()) {
        writeRuleFeedback(
          readRuleFeedback().map((record) =>
            record.lsh === message.lsh &&
            record.source === '整改申诉' &&
            record.roundNo === message.roundNo
              ? { ...record, reviewNote: note.trim() }
              : record,
          ),
        )
      }
      appendAudit(
        action === '复核通过' ? '整改复核通过' : '退回整改',
        message.roundId,
        session.user.name,
        session.user.roleName,
      )
      notifyQcDataChanged()
      return { ...message, ...patch }
    })
  },

  async listTemplates(): Promise<TemplateItem[]> {
    requireSession()
    return simulate(() => templates)
  },

  async getOverview(): Promise<OverviewData> {
    requireSession()
    return simulate(() => overviewData, { failMode: 'timeout' })
  },

  async getOverviewDashboard(
    filters?: Partial<OverviewFilters>,
  ): Promise<OverviewDashboardData> {
    requireSession()
    return simulate(() => {
      const to = filters?.to ?? formatDateTime().slice(0, 10)
      const defaultStart = new Date(`${to}T00:00:00`)
      defaultStart.setDate(defaultStart.getDate() - 6)
      const from =
        filters?.from ??
        [
          defaultStart.getFullYear(),
          String(defaultStart.getMonth() + 1).padStart(2, '0'),
          String(defaultStart.getDate()).padStart(2, '0'),
        ].join('-')
      return buildOverviewData({
        from,
        to,
        visitType: filters?.visitType ?? 'all',
        dept: filters?.dept ?? 'all',
        doctor: filters?.doctor ?? 'all',
        granularity: filters?.granularity ?? 'day',
      })
    })
  },

  async listQcRecords(visitType: 'outpatient' | 'inpatient'): Promise<PatientVisit[]> {
    requireSession()
    return simulate(
      () =>
        patientVisits
          .map(applyPatientOverride)
          .map((patient) =>
            patient.archiveStatus === 'archived' && !patient.archiveOperator
              ? { ...patient, archiveOperator: '王敏' }
              : patient,
          )
          .filter(
            (patient) =>
              patient.submitStatus === 'submitted' && patient.visitType === visitType,
          ),
      { failMode: 'forbidden' },
    )
  },

  async listScheduledTasks(): Promise<ScheduledTask[]> {
    requireSession()
    return simulate(() => applyScheduledTaskOverrides(scheduledTasks))
  },

  async getScheduledScopeOptions(): Promise<{
    departments: string[]
    doctors: Array<{ name: string; dept: string }>
  }> {
    requireSession()
    return simulate(() => {
      const departments = Array.from(new Set(patientVisits.map((patient) => patient.dept))).sort(
        (a, b) => a.localeCompare(b, 'zh-CN'),
      )
      const doctors = Array.from(
        new Map(
          patientVisits.map((patient) => [
            `${patient.doctorId}-${patient.dept}`,
            { name: patient.doctorName, dept: patient.dept },
          ]),
        ).values(),
      ).sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
      return { departments, doctors }
    })
  },

  async saveScheduledTask(task: ScheduledTask): Promise<ScheduledTask> {
    const session = requireSession()
    return simulate(() => {
      writeScheduledTaskOverride({ ...task, updatedAt: nowText() })
      appendAudit(
        task.createdAt ? '编辑定时质控任务' : '创建定时质控任务',
        task.id,
        session.user.name,
        session.user.roleName,
      )
      return applyScheduledTaskOverrides(scheduledTasks).find((item) => item.id === task.id) ?? task
    })
  },

  async setScheduledTaskEnabled(id: string, enabled: boolean): Promise<ScheduledTask> {
    const session = requireSession()
    return simulate(() => {
      const task = applyScheduledTaskOverrides(scheduledTasks).find((item) => item.id === id)
      if (!task) throw new ApiError('NOT_FOUND', '定时质控任务不存在')
      const next = { ...task, enabled, updatedAt: nowText() }
      writeScheduledTaskOverride(next)
      appendAudit(
        enabled ? '启用定时质控任务' : '停用定时质控任务',
        id,
        session.user.name,
        session.user.roleName,
      )
      return next
    })
  },

  async listScheduledRuns(scheduleId?: string): Promise<ScheduledRun[]> {
    requireSession()
    return simulate(() =>
      listMergedScheduledRuns()
        .filter((run) => !scheduleId || run.scheduleId === scheduleId)
    )
  },

  async getScheduledRun(runId: string): Promise<ScheduledRun> {
    requireSession()
    return simulate(() => {
      const run = listMergedScheduledRuns().find((item) => item.id === runId)
      if (!run) throw new ApiError('NOT_FOUND', '定时质控批次不存在')
      return run
    })
  },

  async cancelScheduledRun(runId: string): Promise<ScheduledRun> {
    const session = requireSession()
    return simulate(() => {
      const run = listMergedScheduledRuns().find((item) => item.id === runId)
      if (!run) throw new ApiError('NOT_FOUND', '定时质控批次不存在')
      if (run.status !== 'queued' && run.status !== 'running') {
        throw new ApiError('STATE_INVALID', '当前批次不可取消')
      }
      const now = nowText()
      const next: ScheduledRun = {
        ...run,
        status: 'cancelled',
        finishedAt: now,
      }
      writeScheduledRunOverride(run.id, next)
      window.dispatchEvent(new Event('qc:scheduled-runs-changed'))
      appendAudit(
        '取消定时质控批次',
        run.id,
        session.user.name,
        session.user.roleName,
      )
      return next
    })
  },

  async retryScheduledRun(
    runId: string,
    recordIds?: string[],
  ): Promise<ScheduledRun> {
    const session = requireSession()
    return simulate(() => {
      const runs = listMergedScheduledRuns()
      const source = runs.find((item) => item.id === runId)
      if (!source) throw new ApiError('NOT_FOUND', '定时质控批次不存在')
      if (source.status === 'cancelled') {
        throw new ApiError('STATE_INVALID', '已取消批次不可重试')
      }
      const targetIds = recordIds?.length ? new Set(recordIds) : null
      const failedRecords = source.records.filter(
        (record) =>
          record.status === 'failed' && (!targetIds || targetIds.has(record.id)),
      )
      if (failedRecords.length === 0) {
        throw new ApiError('STATE_INVALID', '当前批次没有可重试的失败病历')
      }
      const rootRunId = source.retryOfRunId ?? source.id
      const retryIndex =
        Math.max(
          0,
          ...runs
            .filter((run) => run.retryOfRunId === rootRunId || run.id === rootRunId)
            .map((run) => run.retryIndex ?? 0),
        ) + 1
      const baseName = source.runName.replace(/ · 重试 \d+$/, '')
      const now = nowText()
      const run: ScheduledRun = {
        id: `scheduled-run-retry-${Date.now()}`,
        scheduleId: source.scheduleId,
        scheduleName: source.scheduleName,
        runName: `${baseName} · 重试 ${retryIndex}`,
        qcType: source.qcType,
        scheduledAt: now,
        startedAt: '',
        status: 'queued',
        totalCount: failedRecords.length,
        successCount: 0,
        failedCount: 0,
        scopeSummary: source.scopeSummary,
        retryOfRunId: rootRunId,
        retryIndex,
        records: failedRecords.map((record) => ({
          ...record,
          id: `${record.id}-retry-${retryIndex}-${Date.now()}`,
          status: 'queued',
          score: undefined,
          highCount: 0,
          issueCount: 0,
        })),
      }
      writeCreatedScheduledRun(run)
      window.dispatchEvent(new Event('qc:scheduled-runs-changed'))
      appendAudit(
        '创建定时质控重试批次',
        run.id,
        session.user.name,
        session.user.roleName,
      )
      return run
    })
  },

  async listRules(): Promise<QcRule[]> {
    requireSession()
    return simulate(() => rules.map((rule) => ({ ...rule })))
  },

  async listRuleFeedback(): Promise<RuleFeedbackRecord[]> {
    requireSession()
    return simulate(() =>
      readRuleFeedback().sort((a, b) => b.time.localeCompare(a.time)),
    )
  },

  async updateRuleFeedbackReview(
    lsh: string,
    roundNo: number,
    reviewNote: string,
  ): Promise<void> {
    requireSession()
    await simulate(() => {
      writeRuleFeedback(
        readRuleFeedback().map((record) =>
          record.lsh === lsh &&
          record.source === '整改申诉' &&
          record.roundNo === roundNo
            ? { ...record, reviewNote: reviewNote.trim() }
            : record,
        ),
      )
    })
  },

  async markRuleFeedbackProcessed(ids: string[]): Promise<RuleFeedbackRecord[]> {
    requireSession()
    return simulate(() => {
      const targetIds = new Set(ids)
      const processedAt = formatDateTime()
      const next = readRuleFeedback()
        .map((record) =>
          targetIds.has(record.id)
            ? { ...record, processed: true, processedAt }
            : record,
        )
        .sort((a, b) => b.time.localeCompare(a.time))
      writeRuleFeedback(next)
      return next
    })
  },

  async listSystemUsers() {
    requireSession()
    return simulate(() => {
      const overrides = readSystemUserOverrides()
      return systemUsers.map((user) =>
        resolveSystemUser({ ...user, ...(overrides[user.id] ?? {}) }),
      )
    })
  },

  async assignSystemUserRole(userId: string, roleName: string) {
    const session = requireSession()
    return simulate(() => {
      const role = readRoleOverrides().find((item) => item.name === roleName)
      if (!role || role.status === '停用') {
        throw new ApiError('ROLE_DISABLED', '该角色已停用，不能分配给用户')
      }
      const overrides = readSystemUserOverrides()
      overrides[userId] = { ...overrides[userId], roles: roleName }
      writeSystemUserOverrides(overrides)
      appendAudit('分配用户角色', roleName, session.user.name, session.user.roleName)
      return { userId, roleName }
    })
  },

  async setSystemUserStatus(userId: string, status: SystemUserRow['status']) {
    const session = requireSession()
    return simulate(() => {
      const overrides = readSystemUserOverrides()
      overrides[userId] = { ...overrides[userId], status }
      writeSystemUserOverrides(overrides)
      appendAudit(
        status === '启用' ? '启用用户' : '停用用户',
        userId,
        session.user.name,
        session.user.roleName,
      )
      return { userId, status }
    })
  },

  async listAuditLogs() {
    requireSession()
    return simulate(() => {
      try {
        const extra = JSON.parse(localStorage.getItem(AUDIT_EXTRA_KEY) ?? '[]')
        return [...extra, ...auditLogs]
      } catch {
        return auditLogs
      }
    })
  },

  async listLoginLogs() {
    requireSession()
    return simulate(() => loginLogs)
  },

  async listRoles() {
    requireSession()
    return simulate(() => readRoleOverrides())
  },

  async createRole(input: {
    name: string
    scope: RoleScope
    description: string
    status: RoleRow['status']
  }) {
    const session = requireSession()
    return simulate(() => {
      const current = readRoleOverrides()
      const name = input.name.trim()
      if (!name) throw new ApiError('ROLE_NAME_REQUIRED', '请填写角色名称')
      if (current.some((role) => role.name === name)) {
        throw new ApiError('ROLE_NAME_DUPLICATED', '角色名称已存在')
      }
      const nextNumber =
        Math.max(
          0,
          ...current.map((role) => Number(role.roleNo.replace(/\D/g, '')) || 0),
        ) + 1
      const role: RoleRow = {
        code: `custom_${input.scope === '医生工作台' ? 'doctor' : 'qc'}_${Date.now()}`,
        roleNo: `R${String(nextNumber).padStart(2, '0')}`,
        name,
        scope: input.scope,
        description: input.description.trim(),
        userCount: 0,
        status: input.status,
      }
      writeRoleOverrides([...current, role])
      appendAudit(
        '新增角色',
        `${role.roleNo} ${role.name}`,
        session.user.name,
        session.user.roleName,
      )
      return role
    })
  },

  async setRoleStatus(roleCode: RoleCode, status: RoleRow['status']) {
    const session = requireSession()
    return simulate(() => {
      const current = readRoleOverrides()
      const role = current.find((item) => item.code === roleCode)
      if (!role) throw new ApiError('ROLE_NOT_FOUND', '角色不存在')
      const next = current.map((item) =>
        item.code === roleCode ? { ...item, status } : item,
      )
      writeRoleOverrides(next)
      window.dispatchEvent(new Event('qc:roles-changed'))
      appendAudit(
        status === '启用' ? '启用角色' : '停用角色',
        `${role.roleNo} ${role.name}`,
        session.user.name,
        session.user.roleName,
      )
      return next
    })
  },

  async getRolePermissions(roleCode: RoleCode) {
    requireSession()
    return simulate(() => getRolePermissions(roleCode))
  },

  async listMenuPermissions() {
    requireSession()
    return simulate(() => menuPermissionRows)
  },

  async listOrgDepartments(): Promise<OrgDepartmentRow[]> {
    requireSession()
    return simulate(() => getOrgDepartments())
  },

  async listOrgCampuses(): Promise<OrgCampusRow[]> {
    requireSession()
    return simulate(() => getOrgCampuses())
  },

  async getOrganizationSourceMode(): Promise<OrganizationSourceMode> {
    requireSession()
    return simulate(() => getOrgSourceMode())
  },

  async saveOrganizationSourceMode(mode: OrganizationSourceMode): Promise<void> {
    const session = requireSession()
    return simulate(() => {
      saveOrgSourceMode(mode)
      appendAudit(
        '切换组织来源模式',
        mode === 'hospital_sync' ? '院方同步' : '本地配置',
        session.user.name,
        session.user.roleName,
      )
    })
  },

  async saveOrgCampus(campus: OrgCampusRow) {
    const session = requireSession()
    return simulate(() => {
      const current = getOrgCampuses()
      const previous = current.find((item) => item.id === campus.id)
      const next = previous
        ? current.map((item) => (item.id === campus.id ? campus : item))
        : [...current, campus]
      localStorage.setItem(ORG_CAMPUS_OVERRIDE_KEY, JSON.stringify(next))

      appendAudit(
        previous ? '编辑院区' : '新增院区',
        campus.name,
        session.user.name,
        session.user.roleName,
      )
      return next
    })
  },

  async deleteOrgCampus(campusId: string) {
    const session = requireSession()
    return simulate(() => {
      const campus = getOrgCampuses().find((item) => item.id === campusId)
      if (!campus) throw new ApiError('ORG_CAMPUS_NOT_FOUND', '院区不存在')
      const departmentCount = getOrgDepartments().filter(
        (department) => department.campusCode === campus.campusCode,
      ).length
      if (departmentCount > 0) {
        throw new ApiError('ORG_CAMPUS_IN_USE', '该院区下仍有科室，不能删除')
      }
      const next = getOrgCampuses().filter((item) => item.id !== campusId)
      localStorage.setItem(ORG_CAMPUS_OVERRIDE_KEY, JSON.stringify(next))
      appendAudit('删除院区', campus.name, session.user.name, session.user.roleName)
      return next
    })
  },

  async deleteOrgDepartment(departmentId: string) {
    const session = requireSession()
    return simulate(() => {
      const department = getOrgDepartments().find((item) => item.id === departmentId)
      if (!department) throw new ApiError('ORG_DEPT_NOT_FOUND', '科室不存在')
      const overrides = readSystemUserOverrides()
      const userCount = systemUsers.filter((user) => {
        const effectiveDeptCode = overrides[user.id]?.deptCode ?? user.deptCode
        return effectiveDeptCode === department.deptCode
      }).length
      if (userCount > 0) {
        throw new ApiError('ORG_DEPT_IN_USE', '该科室下仍有用户，不能删除')
      }
      const next = getOrgDepartments().filter((item) => item.id !== departmentId)
      localStorage.setItem(ORG_DEPARTMENT_OVERRIDE_KEY, JSON.stringify(next))
      appendAudit(
        '删除科室',
        `${department.campusCode} / ${department.name}`,
        session.user.name,
        session.user.roleName,
      )
      return next
    })
  },

  async saveOrgDepartment(department: OrgDepartmentRow) {
    const session = requireSession()
    return simulate(() => {
      const current = getOrgDepartments()
      const previous = current.find((item) => item.id === department.id)
      const next = previous
        ? current.map((item) => (item.id === department.id ? department : item))
        : [...current, department]
      localStorage.setItem(ORG_DEPARTMENT_OVERRIDE_KEY, JSON.stringify(next))

      appendAudit(
        previous ? '编辑科室' : '新增科室',
        `${department.campusCode} / ${department.name}`,
        session.user.name,
        session.user.roleName,
      )
      return next
    })
  },

  async saveRolePermissions(roleCode: RoleCode, permissions: PermissionCode[]) {
    const session = requireSession()
    return simulate(() => {
      let current: Partial<Record<RoleCode, PermissionCode[]>> = {}
      try {
        current = JSON.parse(
          localStorage.getItem(ROLE_PERMISSION_OVERRIDE_KEY) ?? '{}',
        ) as Partial<Record<RoleCode, PermissionCode[]>>
      } catch {
        current = {}
      }
      localStorage.setItem(
        ROLE_PERMISSION_OVERRIDE_KEY,
        JSON.stringify({ ...current, [roleCode]: permissions }),
      )
      appendAudit(
        '保存角色菜单权限',
        roleCode,
        session.user.name,
        session.user.roleName,
      )
      return permissions
    })
  },

  async listDictionaryItems() {
    requireSession()
    return simulate(() => dictionaryItems)
  },

  async listFieldControls() {
    requireSession()
    return simulate(() => fieldControls)
  },

  async saveDocument(lsh: string, _docId: string): Promise<{ savedAt: string }> {
    const session = requireSession()
    return simulate(
      () => {
        const patient = patientVisits.find((item) => item.lsh === lsh)
        if (!patient) throw new ApiError('NOT_FOUND', '病历不存在或未同步')
        const current = applyPatientOverride(patient)
        assertPatientScope(session, current)
        if (current.archiveStatus === 'archived') {
          throw new ApiError('ARCHIVED', '病历已归档，不能保存')
        }
        return { savedAt: formatDateTime() }
      },
      { failMode: 'conflict' },
    )
  },

  async submitPatient(lsh: string): Promise<PatientVisit> {
    const session = requireSession()
    return simulate(() => {
      if (!isDoctorRole(session.user.roleCode)) {
        throw new ApiError('FORBIDDEN', '仅医师角色可提交病历')
      }
      const patient = patientVisits.find((item) => item.lsh === lsh)
      if (!patient) throw new ApiError('NOT_FOUND', '病历不存在或未同步')
      const current = applyPatientOverride(patient)
      if (current.doctorId !== session.user.id) {
        throw new ApiError('FORBIDDEN', '无权提交该患者病历')
      }
      if (current.archiveStatus === 'archived') {
        throw new ApiError('ARCHIVED', '病历已归档，不能再次提交')
      }
      writePatientOverride(lsh, {
        submitStatus: 'submitted',
        submitTime: nowText(),
        processStatus: '已提交待质控',
        qcStatus: 'not_run',
        archiveSource: undefined,
        submissionVersion: (current.submissionVersion ?? 1) + 1,
      })
      appendAudit('电子签名并提交病历', lsh, session.user.name, '医生')
      notifyQcDataChanged()
      return applyPatientOverride(patient)
    })
  },

  async unlockPatient(lsh: string, reason: string): Promise<PatientVisit> {
    const session = requireSession()
    return simulate(() => {
      if (!isDoctorRole(session.user.roleCode)) {
        throw new ApiError('FORBIDDEN', '仅医师角色可解锁病历')
      }
      const patient = patientVisits.find((item) => item.lsh === lsh)
      if (!patient) throw new ApiError('NOT_FOUND', '病历不存在或未同步')
      const current = applyPatientOverride(patient)
      if (isDoctorRole(session.user.roleCode) && current.doctorId !== session.user.id) {
        throw new ApiError('FORBIDDEN', '无权解锁该患者病历')
      }
      if (current.archiveStatus === 'archived') {
        throw new ApiError('ARCHIVED', '已归档病历不可解锁')
      }
      if (current.submitStatus !== 'submitted') {
        throw new ApiError('STATE_INVALID', '当前流程状态不可解锁')
      }
      const hasActiveRound = applyMessageOverrides(rectificationMessages).some(
        (message) =>
          message.lsh === lsh &&
          ['待整改', '已整改待复核', '已申诉待复核'].includes(message.status),
      )
      if (hasActiveRound) {
        throw new ApiError('STATE_INVALID', '整改或复核中的病历不可解锁')
      }
      if (reason.trim().length < 4) {
        throw new ApiError('REASON_REQUIRED', '请填写解锁原因')
      }
      cancelOpenTasksForPatient(lsh)
      writePatientOverride(lsh, {
        submitStatus: 'unsubmitted',
        processStatus: '编辑中/未提交',
        submissionVersion: (current.submissionVersion ?? 1) + 1,
        qcStatus:
          current.qcStatus === 'queued' || current.qcStatus === 'running'
            ? 'cancelled'
            : current.qcStatus,
        unlockReason: reason.trim(),
        unlockAt: formatDateTime(),
        unlockBy: session.user.name,
      })
      appendAudit(
        '解锁病历并取消未完成质控任务',
        lsh,
        session.user.name,
        session.user.roleName,
      )
      notifyQcDataChanged()
      return applyPatientOverride(patient)
    })
  },

  async archivePatient(lsh: string): Promise<PatientVisit> {
    const session = requireSession()
    return simulate(() => {
      if (isSystemAdmin(session.user.roleCode)) {
        throw new ApiError('FORBIDDEN', '系统管理员无病历归档权限')
      }
      const patient = patientVisits.find((item) => item.lsh === lsh)
      if (!patient) throw new ApiError('NOT_FOUND', '病历不存在或未同步')
      const current = applyPatientOverride(patient)
      if (current.qcStatus !== 'done' || current.score == null) {
        throw new ApiError('STATE_INVALID', '病历完成质控后方可归档')
      }
      const activeRound = applyMessageOverrides(rectificationMessages).some(
        (message) =>
          message.lsh === lsh &&
          ['待整改', '已整改待复核', '已申诉待复核'].includes(message.status),
      )
      if (activeRound) {
        throw new ApiError('STATE_INVALID', '整改或复核中的病历不可归档')
      }
      const latestRound = applyMessageOverrides(rectificationMessages)
        .filter((message) => message.lsh === lsh)
        .sort(
          (a, b) =>
            a.roundNo - b.roundNo || a.feedbackTime.localeCompare(b.feedbackTime),
        )
        .at(-1)
      writePatientOverride(lsh, {
        archiveStatus: 'archived',
        processStatus: '已归档',
        archiveSource:
          current.archiveSource ??
          (latestRound?.status === '复核通过' ? 'review_passed' : 'direct'),
        archiveTime: nowText(),
        archiveOperator: session.user.name,
      })
      appendAudit('电子签名并归档', lsh, session.user.name, session.user.roleName)
      notifyQcDataChanged()
      return applyPatientOverride(patient)
    })
  },
}
