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
  ScheduledTask,
  TemplateItem,
} from '../types'
import { ApiError, simulate } from './apiClient'
import { authService } from './authService'

interface PatientOverride {
  submitStatus?: PatientVisit['submitStatus']
  archiveStatus?: PatientVisit['archiveStatus']
  processStatus?: PatientVisit['processStatus']
  qcStatus?: PatientVisit['qcStatus']
  score?: number
  highCount?: number
  reviewCount?: number
  latestQcTime?: string
  archiveTime?: string
  unlockReason?: string
  unlockAt?: string
  unlockBy?: string
}

const PATIENT_OVERRIDE_KEY = 'qc_mock_patient_overrides_v1'
const AUDIT_EXTRA_KEY = 'qc_mock_audit_extra_v1'
const ISSUE_STATUS_KEY = 'qc_mock_issue_status_v1'
const ISSUE_NOTE_KEY = 'qc_mock_issue_note_v1'
const MESSAGE_OVERRIDE_KEY = 'qc_mock_message_overrides_v1'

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
  return { ...patient, ...(readPatientOverrides()[patient.lsh] ?? {}) }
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
  return messages.map((message) =>
    overrides[message.id] ? { ...message, ...overrides[message.id] } : message,
  )
}

function writeMessageOverride(id: string, patch: Partial<RectificationMessage>) {
  const current = readMessageOverrides()
  current[id] = { ...current[id], ...patch }
  localStorage.setItem(MESSAGE_OVERRIDE_KEY, JSON.stringify(current))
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
      time: new Date().toLocaleString('zh-CN', { hour12: false }),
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

function assertPatientScope(session: AuthSession, patient: PatientVisit) {
  if (session.user.roleCode === 'doctor' && patient.doctorId !== session.user.id) {
    throw new ApiError('FORBIDDEN', '无权查看该患者')
  }
  if (
    session.user.roleCode === 'doctor' &&
    session.user.visitScope &&
    patient.visitType !== session.user.visitScope
  ) {
    throw new ApiError('FORBIDDEN', '该患者不在当前账号的接诊范围')
  }
  if (session.user.roleCode !== 'doctor' && patient.submitStatus !== 'submitted') {
    throw new ApiError('FORBIDDEN', '管理端仅可查看已提交病历')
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
            if (session.user.roleCode === 'doctor') {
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
    requireSession()
    return simulate(() => {
      if (readScenario().failureMode === 'empty') return []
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
        assertPatientScope(session, current)
        const issues = applyIssueOverrides(
          qcIssues.filter((issue) => issue.lsh === lsh && issue.status === 'open'),
        )
        const high = issues.filter((issue) => issue.severity === 'high').length
        const review = issues.filter((issue) => issue.severity === 'review').length
        const score =
          issues.length === 0 ? 100 : Math.max(60, Math.min(99, 100 - high * 5 - review * 2))
        const latestQcTime = new Date().toLocaleString('zh-CN', { hour12: false })
        writePatientOverride(lsh, {
          qcStatus: 'done',
          score,
          latestQcTime,
          highCount: high,
          reviewCount: review,
        })
        appendAudit('完成AI质控', lsh, session.user.name, session.user.roleName)
        return { issues, score, latestQcTime }
      },
      { latencyMs: 1200, failMode: 'timeout' },
    )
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
    requireSession()
    return simulate(() => {
      if (readScenario().failureMode === 'empty') return []
      return qcTasks.filter((task) => task.triggerType === 'doctor')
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
    requireSession()
    return simulate(() => {
      if (readScenario().failureMode === 'empty') return []
      return applyMessageOverrides(rectificationMessages)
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
        reviewer: '王敏',
        doctorNote: doctorNote.trim(),
      }
      writeMessageOverride(message.id, patch)
      appendAudit('提交整改', message.roundId, session.user.name, session.user.roleName)
      return { ...message, ...patch }
    })
  },

  async reviewRectification(
    messageId: string,
    status: '审核通过' | '待整改',
    note: string,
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
        status,
        reviewTime: new Date().toLocaleString('zh-CN', { hour12: false }),
        reviewer: session.user.name,
        reviewNote: note || (status === '审核通过' ? '复核通过' : '退回整改'),
      }
      writeMessageOverride(message.id, patch)
      appendAudit(
        status === '审核通过' ? '整改复核通过' : '退回整改',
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
          .filter(
            (patient) =>
              patient.submitStatus === 'submitted' && patient.visitType === visitType,
          ),
      { failMode: 'forbidden' },
    )
  },

  async listScheduledTasks(): Promise<ScheduledTask[]> {
    requireSession()
    return simulate(() => scheduledTasks)
  },

  async listRules(): Promise<QcRule[]> {
    requireSession()
    return simulate(() => rules)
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

  async saveDocument(_lsh: string, _docId: string): Promise<{ savedAt: string }> {
    requireSession()
    return simulate(
      () => ({ savedAt: new Date().toLocaleString('zh-CN', { hour12: false }) }),
      { failMode: 'conflict' },
    )
  },

  async submitPatient(lsh: string): Promise<PatientVisit> {
    const session = requireSession()
    return simulate(() => {
      if (session.user.roleCode !== 'doctor') {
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
        processStatus: '已提交待质控',
        qcStatus: 'not_run',
      })
      appendAudit('电子签名并提交病历', lsh, session.user.name, '医生')
      return applyPatientOverride(patient)
    })
  },

  async unlockPatient(lsh: string, reason: string): Promise<PatientVisit> {
    const session = requireSession()
    return simulate(() => {
      const patient = patientVisits.find((item) => item.lsh === lsh)
      if (!patient) throw new ApiError('NOT_FOUND', '病历不存在或未同步')
      const current = applyPatientOverride(patient)
      if (session.user.roleCode === 'doctor' && current.doctorId !== session.user.id) {
        throw new ApiError('FORBIDDEN', '无权解锁该患者病历')
      }
      if (current.archiveStatus === 'archived') {
        throw new ApiError('ARCHIVED', '已归档病历不可解锁')
      }
      const allowed: PatientVisit['processStatus'][] = ['已提交待质控', '待处理', '待归档']
      if (!allowed.includes(current.processStatus)) {
        throw new ApiError('STATE_INVALID', '当前流程状态不可解锁')
      }
      if (reason.trim().length < 4) {
        throw new ApiError('REASON_REQUIRED', '请填写解锁原因')
      }
      writePatientOverride(lsh, {
        submitStatus: 'unsubmitted',
        processStatus: '编辑中/未提交',
        unlockReason: reason.trim(),
        unlockAt: new Date().toLocaleString('zh-CN', { hour12: false }),
        unlockBy: session.user.name,
      })
      appendAudit('解锁病历', lsh, session.user.name, session.user.roleName)
      return applyPatientOverride(patient)
    })
  },

  async archivePatient(lsh: string): Promise<PatientVisit> {
    const session = requireSession()
    return simulate(() => {
      if (session.user.roleCode === 'admin') {
        throw new ApiError('FORBIDDEN', '系统管理员无病历归档权限')
      }
      const patient = patientVisits.find((item) => item.lsh === lsh)
      if (!patient) throw new ApiError('NOT_FOUND', '病历不存在或未同步')
      const current = applyPatientOverride(patient)
      if (current.processStatus !== '待归档') {
        throw new ApiError('STATE_INVALID', '仅待归档病历可签名归档')
      }
      writePatientOverride(lsh, {
        archiveStatus: 'archived',
        processStatus: '已归档',
        archiveTime: new Date().toLocaleString('zh-CN', { hour12: false }),
      })
      appendAudit('电子签名并归档', lsh, session.user.name, session.user.roleName)
      return applyPatientOverride(patient)
    })
  },
}
