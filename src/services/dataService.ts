import {
  auditLogs,
  dictionaryItems,
  fieldControls,
  getDocumentNodes,
  loginLogs,
  menuPermissionRows,
  overviewData,
  patientVisits,
  qcIssues,
  qcTasks,
  rectificationMessages,
  roleRows,
  rules,
  scheduledRuns,
  scheduledTasks,
  systemUsers,
  templates,
} from '../mocks/data'
import { readScenario } from '../mocks/scenarios'
import type {
  AuthSession,
  DocumentNode,
  OverviewData,
  PatientVisit,
  QcIssue,
  QcRunResult,
  QcRule,
  QcTask,
  RectificationMessage,
  ScheduledRun,
  ScheduledTask,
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

const PATIENT_OVERRIDE_KEY = 'qc_mock_patient_overrides_v1'
const AUDIT_EXTRA_KEY = 'qc_mock_audit_extra_v1'
const ISSUE_STATUS_KEY = 'qc_mock_issue_status_v1'
const ISSUE_NOTE_KEY = 'qc_mock_issue_note_v1'
const MESSAGE_OVERRIDE_KEY = 'qc_mock_message_overrides_v2'
const TASK_OVERRIDE_KEY = 'qc_mock_task_overrides_v1'
const SCHEDULED_TASK_OVERRIDE_KEY = 'qc_mock_scheduled_tasks_v1'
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
  const merged = { ...patient, ...(readPatientOverrides()[patient.lsh] ?? {}) }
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

function applyTaskOverrides(tasks: QcTask[]) {
  const overrides = readTaskOverrides()
  return tasks.map((task) => (overrides[task.id] ? { ...task, ...overrides[task.id] } : task))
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

function cancelOpenTasksForPatient(lsh: string) {
  qcTasks
    .filter((task) => task.lsh === lsh && (task.status === 'queued' || task.status === 'running'))
    .forEach((task) =>
      writeTaskOverride(task.id, {
        status: 'cancelled',
        cancelReason: '医生已解锁退回',
      }),
    )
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
      assertPatientScope(session, applyPatientOverride(patient))
      return applyIssueOverrides(qcIssues.filter((issue) => issue.lsh === lsh))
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
        const latestRound = applyMessageOverrides(rectificationMessages)
          .filter((message) => message.lsh === lsh)
          .sort(
            (a, b) =>
              a.roundNo - b.roundNo || a.feedbackTime.localeCompare(b.feedbackTime),
          )
          .at(-1)
        if (
          latestRound &&
          ['待整改', '已整改待复核', '已申诉待复核', '复核通过'].includes(
            latestRound.status,
          )
        ) {
          throw new ApiError(
            'STATE_INVALID',
            '该病历正在整改/复核中或已完成复核，不能发起质控',
          )
        }
        const issues = applyIssueOverrides(
          qcIssues.filter((issue) => issue.lsh === lsh && issue.status === 'open'),
        )
        const high = issues.filter((issue) => issue.severity === 'high').length
        const review = issues.filter((issue) => issue.severity === 'review').length
        const score =
          issues.length === 0 ? 100 : Math.max(60, Math.min(99, 100 - high * 5 - review * 2))
        const latestQcTime = formatDateTime()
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
        return { issues, score, latestQcTime }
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
        })
      }
      appendAudit('取消AI质控', lsh, session.user.name, session.user.roleName)
      return applyPatientOverride(patient)
    })
  },

  async updateIssueStatus(issueId: string, status: QcIssue['status']): Promise<void> {
    requireSession()
    await simulate(() => {
      const statuses = readIssueStatuses()
      statuses[issueId] = status
      localStorage.setItem(ISSUE_STATUS_KEY, JSON.stringify(statuses))
    })
  },

  async reportFalsePositive(issueId: string, reason: string): Promise<void> {
    const session = requireSession()
    await simulate(() => {
      const statuses = readIssueStatuses()
      statuses[issueId] = 'false_positive'
      localStorage.setItem(ISSUE_STATUS_KEY, JSON.stringify(statuses))
      let notes: Record<string, string> = {}
      try {
        notes = JSON.parse(localStorage.getItem(ISSUE_NOTE_KEY) ?? '{}')
      } catch {
        notes = {}
      }
      notes[issueId] = reason
      localStorage.setItem(ISSUE_NOTE_KEY, JSON.stringify(notes))
      appendAudit('反馈误报', issueId, session.user.name, session.user.roleName)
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
      return applyTaskOverrides(qcTasks).filter(
        (task) => task.triggerType === 'doctor' && visibleLsh.has(task.lsh),
      )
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
      const patch: Partial<QcTask> = { status, cancelReason }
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
      const issueIds = qcIssues.filter((issue) => issue.lsh === lsh).map(
        (issue) => issue.id,
      )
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
      return message
    })
  },

  async submitRectification(
    messageId: string,
    status: RectificationMessage['status'],
    doctorNote: string,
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
      }
      writeMessageOverride(message.id, patch)
      writePatientOverride(message.lsh, {
        processStatus:
          status === '已申诉待复核' || status === '已整改待复核'
            ? status
            : '已处理待整改',
      })
      appendAudit('提交整改', message.roundId, session.user.name, session.user.roleName)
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
      appendAudit(
        action === '复核通过' ? '整改复核通过' : '退回整改',
        message.roundId,
        session.user.name,
        session.user.roleName,
      )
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
      scheduledRuns
        .filter((run) => !scheduleId || run.scheduleId === scheduleId)
        .sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt)),
    )
  },

  async listRules(): Promise<QcRule[]> {
    requireSession()
    return simulate(() =>
      rules.map((rule) => (rule.priority === 'P1' ? { ...rule, enabled: false } : rule)),
    )
  },

  async listSystemUsers() {
    requireSession()
    return simulate(() => systemUsers)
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
    return simulate(() => roleRows)
  },

  async listMenuPermissions() {
    requireSession()
    return simulate(() => menuPermissionRows)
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
      })
      appendAudit('电子签名并提交病历', lsh, session.user.name, '医生')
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
      const allowed: PatientVisit['processStatus'][] = ['已提交待质控', '待处理']
      if (!allowed.includes(current.processStatus)) {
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
      return applyPatientOverride(patient)
    })
  },
}
