import {
  auditLogs,
  createFallbackIssue,
  dictionaryItems,
  ensureOneClickFixtureIssues,
  fieldControls,
  getDocumentNodes,
  getConfiguredRoleRows,
  getRolePermissions,
  loginLogs,
  menuPermissionRows,
  overviewData,
  patientVisits,
  qcIssues,
  qcTasks,
  rectificationMessages,
  ROLE_OVERRIDE_KEY,
  ROLE_PERMISSION_OVERRIDE_KEY,
  readSystemUserOverrides,
  ruleFeedbackRecords,
  rules,
  scheduledRuns,
  scheduledTasks,
  systemUsers,
  SYSTEM_USER_OVERRIDE_KEY,
  templates,
  type SystemUserOverride,
} from '../mocks/data'
import { readScenario } from '../mocks/scenarios'
import type {
  AuthSession,
  CreateRuleInput,
  DocumentNode,
  OverviewDashboardData,
  OverviewData,
  OverviewFilters,
  OverviewGranularity,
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
  RuleImportCommitResult,
  RuleImportDecision,
  RuleMatchResult,
  RuleScoreMode,
  ScheduledRun,
  ScheduledRunAttempt,
  ScheduledRunRecord,
  ScheduledTask,
  SystemUserRow,
  TemplateItem,
  UpdateRuleInput,
} from '../types'
import { ApiError, simulate } from './apiClient'
import { authService } from './authService'
import { formatDateTime } from './dateTime'
import { ensureIssueTargetMetadata } from './issueTargets'
import { issueSourceFieldChanged } from './issueFix'
import { inferRuleModifyMode } from './ruleModifyMode'
import { inferRuleSeverity } from './ruleSeverity'
import { matchRule } from './ruleMatching'
import {
  calculateQcScore,
  decorateIssueDeductions,
  isRuleScoreConfigured,
  resolveRuleScore,
} from './ruleScoring'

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
  qcResultSource?: PatientVisit['qcResultSource']
  qcResultTaskId?: string
  qcResultVersion?: number
  qcResultAt?: string
  clearQcResult?: boolean
  archiveTime?: string
  archiveOperator?: string
}

const PATIENT_OVERRIDE_KEY = 'qc_mock_patient_overrides_v2'
const AUDIT_EXTRA_KEY = 'qc_mock_audit_extra_v1'
const DOCTOR_ISSUE_STATUS_KEY = 'qc_mock_doctor_issue_status_v1'
const DOCTOR_ISSUE_NOTE_KEY = 'qc_mock_doctor_issue_note_v1'
const DOCTOR_ISSUE_RULE_FEEDBACK_KEY = 'qc_mock_doctor_issue_rule_feedback_v1'
const ISSUE_CREATED_KEY = 'qc_mock_issue_created_v1'
const RULE_FEEDBACK_KEY = 'qc_mock_rule_feedback_v2'
const MESSAGE_OVERRIDE_KEY = 'qc_mock_message_overrides_v2'
const TASK_OVERRIDE_KEY = 'qc_mock_task_overrides_v1'
const TASK_CREATED_KEY = 'qc_mock_task_created_v1'
const SCHEDULED_TASK_OVERRIDE_KEY = 'qc_mock_scheduled_tasks_v1'
const SCHEDULED_RUN_CREATED_KEY = 'qc_mock_scheduled_runs_created_v1'
const SCHEDULED_RUN_OVERRIDE_KEY = 'qc_mock_scheduled_run_overrides_v1'
const SCHEDULED_RUN_RECORD_OVERRIDE_KEY = 'qc_mock_scheduled_run_record_overrides_v1'
const DOCTOR_QC_RESULT_KEY = 'qc_mock_doctor_qc_results_v2'
const ARCHIVED_QC_SNAPSHOT_KEY = 'qc_mock_archived_qc_snapshots_v2'
const HIS_DOCUMENT_VERSIONS_KEY = 'qc_mock_his_document_versions_v1'
export const RULE_CATALOG_STORAGE_KEY = 'qc_rule_catalog_v2'

function readHisDocumentVersions(): Record<string, number> {
  try {
    return JSON.parse(
      localStorage.getItem(HIS_DOCUMENT_VERSIONS_KEY) ?? '{}',
    ) as Record<string, number>
  } catch {
    return {}
  }
}

function hisDocumentVersionKey(lsh: string, docId: string) {
  return `${lsh}::${docId}`
}

function getHisDocumentVersion(lsh: string, docId: string) {
  return readHisDocumentVersions()[hisDocumentVersionKey(lsh, docId)] ?? 1
}

function writeHisDocumentVersion(lsh: string, docId: string, version: number) {
  const current = readHisDocumentVersions()
  current[hisDocumentVersionKey(lsh, docId)] = version
  localStorage.setItem(HIS_DOCUMENT_VERSIONS_KEY, JSON.stringify(current))
}

const HIS_DOCUMENT_CONTENT_KEY = 'qc_mock_his_document_content_v1'
const DOCTOR_QC_FINGERPRINT_KEY = 'qc_mock_doctor_qc_fingerprints_v1'
const PATIENT_LEASE_KEY = 'qc_mock_patient_leases_v1'
const DOCTOR_SAVED_SNAPSHOT_KEY = 'qc_mock_document_saved_v1'
const DOCTOR_DRAFT_SNAPSHOT_KEY = 'qc_mock_server_document_draft_v1'
const DOCTOR_LOCAL_BACKUP_KEY = 'qc_mock_document_local_backup_v1'
const DOCTOR_SAVE_META_KEY = 'qc_mock_document_save_meta_v1'

type StoredDocumentValues = Record<string, Record<string, string>>

interface StoredDocumentSaveMeta {
  mode: 'draft' | 'saved'
  savedAt: string
  hisSyncedAt?: string
  hisSyncFailed?: boolean
  hisVersion?: number
  hisVersions?: Record<string, number>
}

interface DoctorDraftSyncResult {
  synced: boolean
  changed: boolean
  conflict?: boolean
  syncedAt?: string
  hisVersions: Record<string, number>
}

interface PatientLeaseSnapshot {
  ownerId: string
  userId: string
  userName: string
  roleName: string
  acquiredAt: number
  expiresAt: number
}

function readStoredJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw == null ? fallback : (JSON.parse(raw) as T)
  } catch {
    return fallback
  }
}

function readHisDocumentContent(): Record<string, StoredDocumentValues> {
  return readStoredJson(HIS_DOCUMENT_CONTENT_KEY, {})
}

function writeHisDocumentContent(lsh: string, snapshot: StoredDocumentValues) {
  const current = readHisDocumentContent()
  current[lsh] = snapshot
  localStorage.setItem(HIS_DOCUMENT_CONTENT_KEY, JSON.stringify(current))
}

function readDoctorPendingSnapshot(lsh: string): StoredDocumentValues | undefined {
  const backup = readStoredJson<Record<string, StoredDocumentValues>>(
    DOCTOR_LOCAL_BACKUP_KEY,
    {},
  )[lsh]
  if (backup) return backup
  const draft = readStoredJson<Record<string, StoredDocumentValues>>(
    DOCTOR_DRAFT_SNAPSHOT_KEY,
    {},
  )[lsh]
  if (draft) return draft
  const meta = readStoredJson<Record<string, StoredDocumentSaveMeta>>(
    DOCTOR_SAVE_META_KEY,
    {},
  )[lsh]
  if (!meta?.hisSyncFailed && meta?.hisSyncedAt) return undefined
  return readStoredJson<Record<string, StoredDocumentValues>>(
    DOCTOR_SAVED_SNAPSHOT_KEY,
    {},
  )[lsh]
}

function snapshotDocuments(documents: DocumentNode[]): StoredDocumentValues {
  return Object.fromEntries(
    documents.map((document) => [
      document.id,
      Object.fromEntries(
        document.fields.map((field) => [field.key, field.value]),
      ),
    ]),
  )
}

function applyStoredDocumentSnapshot(
  documents: DocumentNode[],
  snapshot?: StoredDocumentValues,
): DocumentNode[] {
  if (!snapshot) return documents
  return documents.map((document) => {
    const values = snapshot[document.id]
    if (!values) return document
    return {
      ...document,
      fields: document.fields.map((field) =>
        field.key in values ? { ...field, value: values[field.key] } : field,
      ),
    }
  })
}

function normalizeDocumentFieldValue(value: string) {
  return value.trim().replace(/\s+/g, ' ')
}

function documentContentSignature(documents: DocumentNode[]) {
  return documents
    .map((document) => ({
      id: document.id,
      name: document.name,
      category: document.category,
      module: document.module,
      contextKind: document.contextKind,
      fields: document.fields
        .map((field) => [
          field.key,
          normalizeDocumentFieldValue(field.value),
        ])
        .sort(([left], [right]) => String(left).localeCompare(String(right))),
    }))
    .sort((left, right) => left.id.localeCompare(right.id))
}

function hashDocumentSignature(signature: unknown) {
  const value = JSON.stringify(signature)
  let first = 0x811c9dc5
  let second = 0x9e3779b9
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index)
    first = Math.imul(first ^ code, 0x01000193)
    second = Math.imul(second ^ code, 0x85ebca6b)
    second ^= second >>> 13
  }
  return `${(first >>> 0).toString(16).padStart(8, '0')}${(
    second >>> 0
  )
    .toString(16)
    .padStart(8, '0')}`
}

function documentContentFingerprint(documents: DocumentNode[]) {
  return hashDocumentSignature(documentContentSignature(documents))
}

function getHisDocumentsForPatient(patient: PatientVisit) {
  const base = getDocumentNodes(
    patient.lsh,
    patient.historyAvailable,
    patient.visitType,
  )
  return applyStoredDocumentSnapshot(
    base,
    readHisDocumentContent()[patient.lsh],
  )
}

function readDoctorQcFingerprints(): Record<string, string> {
  return readStoredJson(DOCTOR_QC_FINGERPRINT_KEY, {})
}

function rememberDoctorQcFingerprint(lsh: string, fingerprint: string) {
  const current = readDoctorQcFingerprints()
  current[lsh] = fingerprint
  localStorage.setItem(DOCTOR_QC_FINGERPRINT_KEY, JSON.stringify(current))
}

function updateStoredDocumentSnapshot(
  lsh: string,
  snapshot: StoredDocumentValues,
  meta: StoredDocumentSaveMeta,
) {
  const saved = readStoredJson<Record<string, StoredDocumentValues>>(
    DOCTOR_SAVED_SNAPSHOT_KEY,
    {},
  )
  saved[lsh] = snapshot
  localStorage.setItem(DOCTOR_SAVED_SNAPSHOT_KEY, JSON.stringify(saved))
  const drafts = readStoredJson<Record<string, StoredDocumentValues>>(
    DOCTOR_DRAFT_SNAPSHOT_KEY,
    {},
  )
  delete drafts[lsh]
  localStorage.setItem(DOCTOR_DRAFT_SNAPSHOT_KEY, JSON.stringify(drafts))
  const backups = readStoredJson<Record<string, StoredDocumentValues>>(
    DOCTOR_LOCAL_BACKUP_KEY,
    {},
  )
  delete backups[lsh]
  localStorage.setItem(DOCTOR_LOCAL_BACKUP_KEY, JSON.stringify(backups))
  const metas = readStoredJson<Record<string, StoredDocumentSaveMeta>>(
    DOCTOR_SAVE_META_KEY,
    {},
  )
  metas[lsh] = meta
  localStorage.setItem(DOCTOR_SAVE_META_KEY, JSON.stringify(metas))
}

function syncDoctorLocalDraftToHis(
  lsh: string,
  session: AuthSession,
  explicitSnapshot?: StoredDocumentValues,
): DoctorDraftSyncResult {
  const patient = patientVisits.find((item) => item.lsh === lsh)
  if (!patient) throw new ApiError('NOT_FOUND', '病历不存在或未同步')
  const currentPatient = applyDoctorPatientProjection(patient)
  assertPatientScope(session, currentPatient)
  if (currentPatient.archiveStatus === 'archived') {
    throw new ApiError('ARCHIVED', '病历已归档，不能同步 HIS')
  }
  const hisDocuments = getHisDocumentsForPatient(patient)
  const hisVersions = Object.fromEntries(
    hisDocuments.map((document) => [
      document.id,
      getHisDocumentVersion(lsh, document.id),
    ]),
  )
  const snapshot = explicitSnapshot ?? readDoctorPendingSnapshot(lsh)
  if (!snapshot) {
    return { synced: true, changed: false, hisVersions }
  }
  const localDocuments = applyStoredDocumentSnapshot(hisDocuments, snapshot)
  if (
    documentContentFingerprint(localDocuments) ===
    documentContentFingerprint(hisDocuments)
  ) {
    const syncedAt = formatDateTime()
    updateStoredDocumentSnapshot(lsh, snapshot, {
      mode: 'saved',
      savedAt: syncedAt,
      hisSyncedAt: syncedAt,
      hisVersions,
    })
    return { synced: true, changed: false, syncedAt, hisVersions }
  }

  const meta = readStoredJson<Record<string, StoredDocumentSaveMeta>>(
    DOCTOR_SAVE_META_KEY,
    {},
  )[lsh]
  const storedHisVersion = meta?.hisVersion
  const baseVersions: Record<string, number> =
    meta?.hisVersions ??
    (storedHisVersion != null
      ? Object.fromEntries(
          hisDocuments.map((document) => [document.id, storedHisVersion]),
        )
      : {})
  const conflict = Object.entries(baseVersions).some(
    ([docId, baseVersion]) =>
      getHisDocumentVersion(lsh, docId) > baseVersion,
  )
  if (conflict) {
    appendAudit(
      'HIS 文书版本冲突',
      lsh,
      session.user.name,
      session.user.roleName,
    )
    return {
      synced: false,
      changed: true,
      conflict: true,
      hisVersions,
    }
  }

  const nextVersions = { ...hisVersions }
  localDocuments.forEach((document) => {
    const currentVersion = hisVersions[document.id] ?? 1
    const baseFields = hisDocuments.find((item) => item.id === document.id)
    if (
      baseFields &&
      documentContentFingerprint([baseFields]) ===
        documentContentFingerprint([document])
    ) {
      return
    }
    const nextVersion = currentVersion + 1
    writeHisDocumentVersion(lsh, document.id, nextVersion)
    nextVersions[document.id] = nextVersion
  })
  writeHisDocumentContent(lsh, snapshot)
  const syncedAt = formatDateTime()
  updateStoredDocumentSnapshot(lsh, snapshot, {
    mode: 'saved',
    savedAt: syncedAt,
    hisSyncedAt: syncedAt,
    hisVersions: nextVersions,
  })
  invalidateRecordContext(lsh)
  appendAudit(
    '同步文书内容至 HIS',
    `${lsh}（批量同步 ${Object.keys(snapshot).length} 份文书）`,
    session.user.name,
    session.user.roleName,
  )
  return { synced: true, changed: true, syncedAt, hisVersions: nextVersions }
}

function readPatientLeases(): Record<string, PatientLeaseSnapshot> {
  return readStoredJson(PATIENT_LEASE_KEY, {})
}

function writePatientLeases(leases: Record<string, PatientLeaseSnapshot>) {
  localStorage.setItem(PATIENT_LEASE_KEY, JSON.stringify(leases))
}

export function tryAcquirePatientLease(
  lsh: string,
  session: AuthSession,
  ownerId: string,
): { acquired: boolean; holder?: PatientLeaseSnapshot } {
  const leases = readPatientLeases()
  const now = Date.now()
  const existing = leases[lsh]
  if (
    existing &&
    existing.ownerId !== ownerId &&
    existing.expiresAt > now
  ) {
    return { acquired: false, holder: existing }
  }
  const lease: PatientLeaseSnapshot = {
    ownerId,
    userId: session.user.id,
    userName: session.user.name,
    roleName: session.user.roleName,
    acquiredAt: existing?.ownerId === ownerId ? existing.acquiredAt : now,
    expiresAt: now + 30_000,
  }
  leases[lsh] = lease
  writePatientLeases(leases)
  return { acquired: true, holder: lease }
}

export function renewPatientLease(lsh: string, ownerId: string) {
  const leases = readPatientLeases()
  const existing = leases[lsh]
  if (!existing || existing.ownerId !== ownerId) return false
  leases[lsh] = { ...existing, expiresAt: Date.now() + 30_000 }
  writePatientLeases(leases)
  return true
}

export function releasePatientLease(lsh: string, ownerId: string) {
  const leases = readPatientLeases()
  if (leases[lsh]?.ownerId !== ownerId) return
  delete leases[lsh]
  writePatientLeases(leases)
}

function normalizeRuleModifyMode(rule: QcRule): QcRule {
  const baseRule = rules.find((item) => item.id === rule.id)
  const normalizedRule = {
    ...rule,
    modifyMode: rule.modifyMode ?? baseRule?.modifyMode ?? 'suggest',
    severity:
      rule.severity ??
      baseRule?.severity ??
      inferRuleSeverity(rule.dimension) ??
      'review',
  }
  const resolvedScore = resolveRuleScore(normalizedRule)
  return {
    ...normalizedRule,
    scoreMode: resolvedScore.mode,
    scoreValue: resolvedScore.value,
    scoreUnit: resolvedScore.mode === 'per_unit' ? '次' : undefined,
    enabled:
      normalizedRule.enabled && isRuleScoreConfigured(normalizedRule),
  }
}

function readRuleCatalog(): QcRule[] {
  try {
    const stored = localStorage.getItem(RULE_CATALOG_STORAGE_KEY)
    if (!stored) {
      return rules.map((rule) => normalizeRuleModifyMode({ ...rule }))
    }
    const parsed = JSON.parse(stored) as QcRule[]
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed.map(normalizeRuleModifyMode)
      : rules.map((rule) => normalizeRuleModifyMode({ ...rule }))
  } catch {
    return rules.map((rule) => normalizeRuleModifyMode({ ...rule }))
  }
}

function writeRuleCatalog(nextRules: QcRule[]) {
  localStorage.setItem(RULE_CATALOG_STORAGE_KEY, JSON.stringify(nextRules))
}

function nextManualRuleCode(existing: QcRule[]) {
  const max = existing.reduce((current, rule) => {
    const match = rule.ruleCode.match(/^RULE-(\d+)$/)
    return match ? Math.max(current, Number(match[1])) : current
  }, 0)
  return `RULE-${String(max + 1).padStart(6, '0')}`
}

function formatRuleScore(
  mode: RuleScoreMode,
  value?: number,
) {
  if (mode === 'none') return '不计分'
  if (mode === 'unset') return '待设置'
  if (mode === 'per_unit') return `${value}/次`
  return String(value)
}

function validateRuleInput(input: CreateRuleInput, allowUnset = false) {
  if (!input.ruleContent.trim()) {
    throw new ApiError('VALIDATION', '请填写规则内容')
  }
  if (input.severity !== 'high' && input.severity !== 'review') {
    throw new ApiError('VALIDATION', '请选择规则等级')
  }
  if (!input.module.trim()) throw new ApiError('VALIDATION', '请选择所属模块')
  if (!input.recordType.trim()) {
    throw new ApiError('VALIDATION', '请选择适用病历类型')
  }
  if (input.scoreMode === 'unset' && !allowUnset) {
    throw new ApiError('VALIDATION', '请选择计分方式')
  }
  if (
    (input.scoreMode === 'fixed' || input.scoreMode === 'per_unit') &&
    (!input.scoreValue || input.scoreValue <= 0)
  ) {
    throw new ApiError('VALIDATION', '请填写大于 0 的扣分值')
  }
}

interface DoctorQcResultSnapshot {
  lsh: string
  taskId: string
  recordVersion: number
  status: PatientVisit['qcStatus']
  score?: number
  highCount: number
  reviewCount: number
  latestQcTime?: string
  savedAt: string
  issues: QcIssue[]
}

interface ArchivedQcSnapshot {
  lsh: string
  taskId: string
  recordVersion: number
  score?: number
  highCount: number
  reviewCount: number
  latestQcTime?: string
  archivedAt: string
  issues: QcIssue[]
}

export interface RecordContextSnapshot {
  patient: PatientVisit
  documents: DocumentNode[]
  hisVersions: Record<string, number>
  issues: QcIssue[]
  managementIssues: QcIssue[]
  managementResult: ManagementQcSummary
  rounds: RectificationMessage[]
  rules: QcRule[]
  messages: RectificationMessage[]
  prefetchedAt: number
}

export interface ManagementQcSummary {
  status: PatientVisit['qcStatus']
  score?: number
  highCount: number
  reviewCount: number
  latestQcTime?: string
}

const RECORD_CONTEXT_TTL_MS = 60_000
const recordContextCache = new Map<
  string,
  { createdAt: number; value: Promise<RecordContextSnapshot> }
>()

function invalidateRecordContext(lsh: string) {
  for (const key of recordContextCache.keys()) {
    if (key.endsWith(`:${lsh}`)) recordContextCache.delete(key)
  }
}

function writeSystemUserOverrides(overrides: Record<string, SystemUserOverride>) {
  localStorage.setItem(SYSTEM_USER_OVERRIDE_KEY, JSON.stringify(overrides))
}

function readRoleOverrides(): RoleRow[] {
  return getConfiguredRoleRows()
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

type LegacyEvaluatedIssue = QcIssue & { evaluationStatus?: string }

function isRetiredNotEvaluatedIssue(issue: QcIssue) {
  const legacy = issue as LegacyEvaluatedIssue
  return (
    (legacy.evaluationStatus != null &&
      legacy.evaluationStatus !== 'evaluated') ||
    issue.id.startsWith('issue-not-evaluated-demo-')
  )
}

function filterRetiredIssues<T extends { issues: QcIssue[] }>(snapshot: T): T {
  const issues = snapshot.issues.filter(
    (issue) => !isRetiredNotEvaluatedIssue(issue),
  )
  return issues.length === snapshot.issues.length
    ? snapshot
    : { ...snapshot, issues }
}

function reconcileArchivedSnapshot(snapshot: ArchivedQcSnapshot): ArchivedQcSnapshot {
  const filtered = filterRetiredIssues(snapshot)
  const highCount = filtered.issues.filter(
    (issue) => issue.severity === 'high',
  ).length
  const reviewCount = filtered.issues.filter(
    (issue) => issue.severity === 'review',
  ).length
  if (
    filtered.highCount === highCount &&
    filtered.reviewCount === reviewCount
  ) {
    return filtered
  }
  return { ...filtered, highCount, reviewCount }
}

function readDoctorQcResults(): Record<string, DoctorQcResultSnapshot> {
  try {
    const parsed = JSON.parse(
      localStorage.getItem(DOCTOR_QC_RESULT_KEY) ?? '{}',
    ) as Record<string, DoctorQcResultSnapshot>
    return Object.fromEntries(
      Object.entries(parsed).map(([lsh, snapshot]) => [
        lsh,
        filterRetiredIssues(snapshot),
      ]),
    )
  } catch {
    return {}
  }
}

function writeDoctorQcResult(snapshot: DoctorQcResultSnapshot) {
  const current = readDoctorQcResults()
  current[snapshot.lsh] = snapshot
  localStorage.setItem(DOCTOR_QC_RESULT_KEY, JSON.stringify(current))
}

function readArchivedQcSnapshots(): Record<string, ArchivedQcSnapshot> {
  try {
    const parsed = JSON.parse(
      localStorage.getItem(ARCHIVED_QC_SNAPSHOT_KEY) ?? '{}',
    ) as Record<string, ArchivedQcSnapshot>
    return Object.fromEntries(
      Object.entries(parsed).map(([lsh, snapshot]) => [
        lsh,
        reconcileArchivedSnapshot(snapshot),
      ]),
    )
  } catch {
    return {}
  }
}

function writeArchivedQcSnapshot(snapshot: ArchivedQcSnapshot) {
  const current = readArchivedQcSnapshots()
  current[snapshot.lsh] = snapshot
  localStorage.setItem(ARCHIVED_QC_SNAPSHOT_KEY, JSON.stringify(current))
}

function cloneIssues(issues: QcIssue[]): QcIssue[] {
  return issues.map((issue) => {
    const normalized = ensureIssueTargetMetadata(issue)
    return {
      ...normalized,
      targets: normalized.targets?.map((target) => ({ ...target })),
      evidence: normalized.evidence.map((item) => ({ ...item })),
    }
  })
}

function scopeIssueIds(issues: QcIssue[], prefix: string): QcIssue[] {
  return cloneIssues(issues).map((issue) => ({
    ...issue,
    id: `${prefix}-${issue.id}`,
    evidence: issue.evidence.map((item, index) => ({
      ...item,
      id: `${prefix}-${item.id}-${index + 1}`,
    })),
  }))
}

function applyPatientOverride(patient: PatientVisit): PatientVisit {
  const storedOverride = readPatientOverrides()[patient.lsh] ?? {}
  const override = storedOverride
  const merged = { ...patient, ...override }
  if (override.clearQcResult) {
    merged.score = undefined
    merged.highCount = 0
    merged.reviewCount = 0
    merged.latestQcTime = undefined
    merged.qcResultSource = undefined
    merged.qcResultTaskId = undefined
    merged.qcResultVersion = undefined
    merged.qcResultAt = undefined
  }
  // Old prototype builds wrote doctor self-QC into the shared patient result.
  // Treat that legacy value as non-management data so the management pool stays clean.
  if (merged.qcResultSource === 'doctor') {
    merged.qcStatus = patient.qcStatus
    merged.score = patient.score
    merged.highCount = patient.highCount
    merged.reviewCount = patient.reviewCount
    merged.latestQcTime = patient.latestQcTime
    merged.qcResultSource = undefined
    merged.qcResultTaskId = undefined
    merged.qcResultVersion = undefined
    merged.qcResultAt = undefined
  }
  if (merged.submissionVersion == null) {
    merged.submissionVersion = 1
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

function readDoctorIssueStatuses(): Record<string, QcIssue['status']> {
  try {
    return JSON.parse(localStorage.getItem(DOCTOR_ISSUE_STATUS_KEY) ?? '{}')
  } catch {
    return {}
  }
}

function readDoctorIssueRuleFeedbackFlags(): Record<string, boolean> {
  try {
    return JSON.parse(
      localStorage.getItem(DOCTOR_ISSUE_RULE_FEEDBACK_KEY) ?? '{}',
    )
  } catch {
    return {}
  }
}

function decorateIssueList(issues: QcIssue[]): QcIssue[] {
  return decorateIssueDeductions(issues, readRuleCatalog()).map(
    ensureIssueTargetMetadata,
  )
}

function applyDoctorSelfCheckOverrides(issues: QcIssue[]): QcIssue[] {
  const statuses = readDoctorIssueStatuses()
  const feedbackFlags = readDoctorIssueRuleFeedbackFlags()
  let notes: Record<string, string> = {}
  try {
    notes = JSON.parse(localStorage.getItem(DOCTOR_ISSUE_NOTE_KEY) ?? '{}')
  } catch {
    notes = {}
  }
  return decorateIssueList(
    issues.map((issue) => {
      const status = statuses[issue.id] ?? issue.status
      const ruleFeedbackSubmitted = Boolean(
        feedbackFlags[issue.id] ||
          issue.ruleFeedbackSubmitted ||
          status === 'false_positive',
      )
      if (
        !statuses[issue.id] &&
        !ruleFeedbackSubmitted &&
        !notes[issue.id]
      ) {
        return issue
      }
      return {
        ...issue,
        status,
        falsePositiveReason: notes[issue.id] ?? issue.falsePositiveReason,
        ruleFeedbackSubmitted,
      }
    }),
  )
}

function readCreatedIssues(): QcIssue[] {
  try {
    const parsed = JSON.parse(
      localStorage.getItem(ISSUE_CREATED_KEY) ?? '[]',
    ) as QcIssue[]
    return Array.isArray(parsed)
      ? parsed.filter((issue) => !isRetiredNotEvaluatedIssue(issue))
      : []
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

const baselineQcIssues = cloneIssues(qcIssues)

function findKnownIssue(issueId: string): QcIssue | undefined {
  const managementIssue = qcIssues.find((item) => item.id === issueId)
  if (managementIssue) return managementIssue
  for (const result of Object.values(readDoctorQcResults())) {
    const doctorIssue = result.issues.find((item) => item.id === issueId)
    if (doctorIssue) return doctorIssue
  }
  for (const snapshot of Object.values(readArchivedQcSnapshots())) {
    const archivedIssue = snapshot.issues.find((item) => item.id === issueId)
    if (archivedIssue) return archivedIssue
  }
  return undefined
}

function isManagementQcPool(patient: PatientVisit) {
  return (
    patient.submitStatus === 'submitted' &&
    patient.qcStatus === 'done' &&
    patient.qcResultSource !== 'doctor'
  )
}

function getBaselineDoctorQcResult(patient: PatientVisit): DoctorQcResultSnapshot {
  const hasSeedResult =
    patient.submitStatus === 'unsubmitted' && patient.qcStatus !== 'not_run'
  return {
    lsh: patient.lsh,
    taskId: `doctor-seed-${patient.lsh}`,
    recordVersion: patient.submissionVersion ?? 1,
    status: hasSeedResult ? patient.qcStatus : 'not_run',
    score: hasSeedResult && patient.qcStatus === 'done' ? patient.score : undefined,
    highCount: hasSeedResult ? patient.highCount : 0,
    reviewCount: hasSeedResult ? patient.reviewCount : 0,
    latestQcTime: hasSeedResult ? patient.latestQcTime : undefined,
    savedAt: hasSeedResult ? patient.latestQcTime ?? '' : '',
    issues: hasSeedResult
      ? cloneIssues(
          applyDoctorSelfCheckOverrides(
            baselineQcIssues.filter((issue) => issue.lsh === patient.lsh),
          ),
        )
      : [],
  }
}

function getDoctorQcResult(patient: PatientVisit): DoctorQcResultSnapshot {
  return readDoctorQcResults()[patient.lsh] ?? getBaselineDoctorQcResult(patient)
}

function getArchivedManagementSnapshot(
  patient: PatientVisit,
  current: PatientVisit,
): ArchivedQcSnapshot {
  const stored = readArchivedQcSnapshots()[patient.lsh]
  if (stored) return stored
  const issues = loadManagementIssuesForPatient(patient.lsh, current)
  const snapshot: ArchivedQcSnapshot = {
    lsh: patient.lsh,
    taskId: current.qcResultTaskId ?? `archive-seed-${patient.lsh}`,
    recordVersion: current.qcResultVersion ?? current.submissionVersion ?? 1,
    score: current.score,
    highCount: issues.filter((issue) => issue.severity === 'high').length,
    reviewCount: issues.filter((issue) => issue.severity === 'review').length,
    latestQcTime: current.latestQcTime,
    archivedAt: current.archiveTime ?? '',
    issues,
  }
  writeArchivedQcSnapshot(snapshot)
  return snapshot
}

function getManagementQcSummary(patient: PatientVisit): ManagementQcSummary {
  const current = applyPatientOverride(patient)
  if (current.archiveStatus === 'archived') {
    const snapshot = getArchivedManagementSnapshot(patient, current)
    return {
      status: 'done',
      score: snapshot.score,
      highCount: snapshot.highCount,
      reviewCount: snapshot.reviewCount,
      latestQcTime: snapshot.latestQcTime,
    }
  }
  const done = current.qcStatus === 'done'
  return {
    status: current.qcStatus,
    score: done ? current.score : undefined,
    highCount: done ? current.highCount : 0,
    reviewCount: done ? current.reviewCount : 0,
    latestQcTime: current.latestQcTime,
  }
}

function applyDoctorPatientProjection(patient: PatientVisit): PatientVisit {
  const current = applyPatientOverride(patient)
  if (current.archiveStatus === 'archived') {
    const snapshot = getArchivedManagementSnapshot(patient, current)
    return {
      ...current,
      qcStatus: 'done',
      score: snapshot.score,
      highCount: snapshot.highCount,
      reviewCount: snapshot.reviewCount,
      latestQcTime: snapshot.latestQcTime,
      qcResultSource: 'management',
      qcResultTaskId: snapshot.taskId,
      qcResultVersion: snapshot.recordVersion,
      qcResultAt: snapshot.latestQcTime,
    }
  }
  if (current.submitStatus === 'submitted') {
    const summary = getManagementQcSummary(patient)
    return {
      ...current,
      qcStatus: summary.status,
      score: summary.score,
      highCount: summary.highCount,
      reviewCount: summary.reviewCount,
      latestQcTime: summary.latestQcTime,
      qcResultSource: 'management',
      qcResultTaskId: current.qcResultTaskId,
      qcResultVersion: current.qcResultVersion,
      qcResultAt: current.qcResultAt ?? summary.latestQcTime,
    }
  }
  const result = getDoctorQcResult(patient)
  return {
    ...current,
    qcStatus: result.status,
    score: result.status === 'done' ? result.score : undefined,
    highCount: result.status === 'done' ? result.highCount : 0,
    reviewCount: result.status === 'done' ? result.reviewCount : 0,
    latestQcTime: result.latestQcTime,
    qcResultSource: 'doctor',
    qcResultTaskId: result.taskId,
    qcResultVersion: result.recordVersion,
    qcResultAt: result.latestQcTime,
  }
}

function projectPatientForSession(
  patient: PatientVisit,
  session: AuthSession,
): PatientVisit {
  return isDoctorRole(session.user.roleCode)
    ? applyDoctorPatientProjection(patient)
    : applyPatientOverride(patient)
}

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
  roundId?: string,
) {
  const trimmedReason = reason.trim()
  if (!trimmedReason) return
  const existing = readRuleFeedback()
  if (
    existing.some(
      (record) =>
        record.issueId === issue.id && record.source === source,
    )
  ) {
    return
  }
  const patient = patientVisits.find((item) => item.lsh === issue.lsh)
  const record: RuleFeedbackRecord = {
    id: `rule-feedback-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    appealId: `appeal-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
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
    roundId,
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
  return [...merged, ...added].map(withLegacyRoundQcSnapshot)
}

function normalizeRectificationMessage(
  message: RectificationMessage,
): RectificationMessage {
  const legacyStatus = (message as { status: string }).status
  if (
    legacyStatus === '审核通过' ||
    legacyStatus === '复核通过' ||
    legacyStatus === '已整改待复核'
  ) {
    if (legacyStatus === '已整改待复核') {
      return { ...message, status: '已整改待确认' }
    }
    return { ...message, status: '确认通过', reviewResult: '确认通过' }
  }
  if (legacyStatus === '复核退回' || legacyStatus === '确认退回') {
    return { ...message, status: '已退回', reviewResult: '退回整改' }
  }
  if (message.reviewResult === '退回整改' && legacyStatus !== '已退回') {
    return { ...message, status: '已退回' }
  }
  return message
}

function writeMessageOverride(id: string, patch: Partial<RectificationMessage>) {
  const current = readMessageOverrides()
  current[id] = { ...current[id], ...patch }
  localStorage.setItem(MESSAGE_OVERRIDE_KEY, JSON.stringify(current))
  window.dispatchEvent(new CustomEvent('qc:messages-changed'))
}

function writeRoundQcState(
  roundId: string | undefined,
  patch: Partial<
    Pick<
      RectificationMessage,
      'qcStatus' | 'qcScore' | 'qcHighCount' | 'qcTaskId' | 'qcIssueIds'
    >
  >,
) {
  if (!roundId) return
  const round = applyMessageOverrides(rectificationMessages).find(
    (item) => item.roundId === roundId,
  )
  if (!round) return
  writeMessageOverride(round.id, patch)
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
    caseId?: string
    patientName: string
    doctorId: string
    doctorNo: string
    doctorName: string
    note: string
    issueIds: string[]
    markedIssueIds: string[]
    sourceRoundId?: string
    feedbackTime?: string
    qcStatus?: RectificationMessage['qcStatus']
    qcScore?: number
    qcHighCount?: number
    qcIssueIds?: string[]
  },
  existing: RectificationMessage[],
): RectificationMessage {
  const roundNo = nextRoundNo(existing, source.lsh)
  return {
    id: `msg-${source.lsh}-${roundNo}-${Date.now()}`,
    roundId: `round-${source.lsh}-${roundNo}`,
    roundNo,
    caseId: source.caseId,
    lsh: source.lsh,
    patientName: source.patientName,
    note: source.note,
    feedbackTime: source.feedbackTime ?? nowText(),
    doctorId: source.doctorId,
    doctorNo: source.doctorNo,
    doctorName: source.doctorName,
    status: '待整改',
    sourceRoundId: source.sourceRoundId,
    issueIds: source.issueIds,
    markedIssueIds: source.markedIssueIds,
    qcStatus: source.qcStatus,
    qcScore: source.qcScore,
    qcHighCount: source.qcHighCount,
    qcIssueIds: source.qcIssueIds,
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

function applyTaskOverrides(tasks: QcTask[]) {
  const overrides = readTaskOverrides()
  const knownIds = new Set(tasks.map((task) => task.id))
  const merged = [
    ...tasks,
    ...readCreatedTasks().filter((task) => !knownIds.has(task.id)),
  ]
  return merged.map((task) =>
    overrides[task.id] ? { ...task, ...overrides[task.id] } : task,
  )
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
    .filter(
      (run) =>
        !(run as ScheduledRun & { retryOfRunId?: string }).retryOfRunId,
    )
    .map((run) => ({ ...run, ...(runOverrides[run.id] ?? {}) }))
    .map(applyScheduledRunRecordOverrides)
    .sort((a, b) =>
      (b.startedAt || b.scheduledAt).localeCompare(a.startedAt || a.scheduledAt),
    )
}

function scheduledRunStatusFromRecords(
  records: ScheduledRunRecord[],
): ScheduledRun['status'] {
  if (records.some((record) => record.status === 'running')) return 'running'
  if (records.some((record) => record.status === 'queued')) return 'queued'
  const success = records.filter((record) => record.status === 'done').length
  const failed = records.filter((record) => record.status === 'failed').length
  const cancelled = records.filter(
    (record) => record.status === 'cancelled',
  ).length
  if (failed > 0 && success > 0) return 'partial_failed'
  if (failed > 0) return 'failed'
  if (cancelled > 0) return 'cancelled'
  return 'success'
}

function scheduledRunCounts(records: ScheduledRunRecord[]) {
  return {
    successCount: records.filter((record) => record.status === 'done').length,
    failedCount: records.filter((record) => record.status === 'failed').length,
  }
}

function notifyQcDataChanged() {
  window.dispatchEvent(new Event('qc:tasks-changed'))
  window.dispatchEvent(new Event('qc:patients-changed'))
}

function computeQcRunResult(
  lsh: string,
  patient: PatientVisit,
  options: {
    persist?: boolean
    seedIssues?: QcIssue[]
    issuePrefix?: string
    fresh?: boolean
  } = {},
): QcRunResult & {
  high: number
  review: number
} {
  const persist = options.persist !== false
  const currentRules = readRuleCatalog()
  const ruleSeverityByCode = new Map(
    currentRules.map((rule) => [rule.ruleCode, rule.severity]),
  )
  const isFreshRecheck = Boolean(options.fresh)
  let hadPriorIssues = false
  let issues: QcIssue[]
  if (isFreshRecheck) {
    const previous = loadManagementIssuesForPatient(lsh, {
      ...patient,
      qcStatus: 'done',
    })
    hadPriorIssues = previous.length > 0
    const documents = getHisDocumentsForPatient(patient)
    issues = previous
      .filter(
        (issue) =>
          issue.status !== 'fixed' &&
          !issueSourceFieldChanged(issue, documents),
      )
      .map((issue) => ({ ...issue, status: 'open' as const }))
  } else if (options.seedIssues) {
    issues = cloneIssues(options.seedIssues).map((issue) => ({
      ...issue,
      status: 'open' as const,
    }))
  } else {
    issues = decorateIssueList(
      qcIssues.filter((issue) => issue.lsh === lsh && issue.status === 'open'),
    )
  }
  const newIssueIds = new Set<string>()
  if (issues.length === 0 && !hadPriorIssues) {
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
    issues = ensureOneClickFixtureIssues(patient, issues)
    issues.forEach((issue) => newIssueIds.add(issue.id))
    if (persist) {
      writeCreatedIssues(lsh, issues)
      qcIssues.push(...issues)
    }
  } else if (!isFreshRecheck) {
    const withFixtures = ensureOneClickFixtureIssues(patient, issues)
    const fixtures = withFixtures.slice(issues.length)
    fixtures.forEach((issue) => newIssueIds.add(issue.id))
    if (persist && fixtures.length > 0) {
      writeCreatedIssues(lsh, withFixtures)
      qcIssues.push(...fixtures)
    }
    issues = withFixtures
  }
  issues = issues.map((issue) =>
    newIssueIds.has(issue.id)
      ? {
          ...issue,
          severity: ruleSeverityByCode.get(issue.ruleCode) ?? issue.severity,
        }
      : issue,
  )
  issues = decorateIssueDeductions(issues, currentRules, true)
  if (options.issuePrefix) {
    issues = scopeIssueIds(issues, options.issuePrefix)
  }
  const high = issues.filter((issue) => issue.severity === 'high').length
  const review = issues.filter((issue) => issue.severity === 'review').length
  const score = calculateQcScore(issues, currentRules)
  return { issues, score, high, review, latestQcTime: formatDateTime() }
}

function createFallbackIssuesByCount(
  patient: PatientVisit,
  highCount: number,
  reviewCount: number,
): QcIssue[] {
  const stamp = Date.now()
  const restored = [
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
  return ensureOneClickFixtureIssues(patient, restored)
}

function loadManagementIssuesForPatient(
  lsh: string,
  current: PatientVisit,
): QcIssue[] {
  if (current.qcStatus !== 'done') return []
  const created = readCreatedIssues().filter((issue) => issue.lsh === lsh)
  const matched = decorateIssueList(
    created.length > 0
      ? created
      : qcIssues.filter((issue) => issue.lsh === lsh),
  )
  const withFixtures = ensureOneClickFixtureIssues(current, matched)
  const fixtures = withFixtures.slice(matched.length)
  if (fixtures.length > 0) {
    writeCreatedIssues(lsh, withFixtures)
    qcIssues.push(...fixtures)
  }
  if (
    withFixtures.length > 0 ||
    ((current.highCount ?? 0) === 0 && (current.reviewCount ?? 0) === 0)
  ) {
    return withFixtures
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
}

function withLegacyRoundQcSnapshot(
  message: RectificationMessage,
): RectificationMessage {
  if (message.qcStatus) return message
  const patient = patientVisits.find((item) => item.lsh === message.lsh)
  if (!patient) return message
  const current = applyPatientOverride(patient)
  const issueIdSet = new Set(message.issueIds ?? [])
  const knownById = new Map(
    [...qcIssues, ...readCreatedIssues()].map((issue) => [issue.id, issue]),
  )
  let issues = Array.from(issueIdSet)
    .map((issueId) => knownById.get(issueId))
    .filter((issue): issue is QcIssue => Boolean(issue))
  if (issues.length === 0) {
    issues = loadManagementIssuesForPatient(message.lsh, current)
  }
  const currentRules = readRuleCatalog()
  const decorated = decorateIssueDeductions(
    cloneIssues(issues),
    currentRules,
    true,
  )
  return {
    ...message,
    qcStatus: 'done',
    qcScore: calculateQcScore(decorated, currentRules),
    qcHighCount: decorated.filter((issue) => issue.severity === 'high').length,
    qcIssueIds: issues.map((issue) => issue.id),
  }
}

function beginQcTask(
  lsh: string,
  triggerType: 'doctor' | 'realtime_batch',
  options?: { roundId?: string; session?: AuthSession },
): {
  task: QcTask
  completion: Promise<QcRunResult>
} {
  const session = options?.session ?? requireSession()
  const scenario = readScenario()
  const isManagementTask = triggerType === 'realtime_batch'
  const roundId = options?.roundId
  const patient = patientVisits.find((item) => item.lsh === lsh)
  if (!patient) throw new ApiError('NOT_FOUND', '病历不存在或未同步')
  const current = isManagementTask
    ? applyPatientOverride(patient)
    : applyDoctorPatientProjection(patient)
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
      ? ['待整改', '确认通过']
      : ['待整改', '已整改待确认', '确认通过']
    ).includes(latestRound.status)
  ) {
    throw new ApiError(
      'STATE_INVALID',
      isManagementTask
        ? '医生待整改或已确认通过，当前不可重新质控'
        : '该病历正在整改或确认中，不能发起质控',
    )
  }
  if (!isManagementTask) {
    rememberDoctorQcFingerprint(
      lsh,
      documentContentFingerprint(getHisDocumentsForPatient(patient)),
    )
  }
  const targetRoundId =
    roundId ??
    (isManagementTask && latestRound?.status === '已整改待确认'
      ? latestRound.roundId
      : undefined)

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
    roundId: targetRoundId,
    recordVersion: current.submissionVersion ?? 1,
  }
  writeCreatedTask(task)
  writeRoundQcState(targetRoundId, {
    qcStatus: 'queued',
    qcScore: undefined,
    qcHighCount: undefined,
    qcIssueIds: undefined,
    qcTaskId: task.id,
  })
  if (isManagementTask) {
    writePatientOverride(lsh, { qcStatus: 'queued' })
  } else {
    const previous = getDoctorQcResult(patient)
    writeDoctorQcResult({
      ...previous,
      taskId: task.id,
      recordVersion: task.recordVersion ?? 1,
      status: 'queued',
      savedAt: formatDateTime(),
    })
  }
  invalidateRecordContext(lsh)
  appendAudit(
    isManagementTask ? '创建管理端智能质控任务' : '创建医生智能质控任务',
    task.id,
    session.user.name,
    session.user.roleName,
  )
  notifyQcDataChanged()

  const completion = new Promise<QcRunResult>((resolve, reject) => {
    window.setTimeout(() => {
      const runningTask = applyTaskOverrides(qcTasks).find((item) => item.id === task.id)
      if (!runningTask || runningTask.status === 'cancelled') {
        writeTaskOverride(task.id, {
          status: 'failed',
          cancelReason: '质控任务已停止',
          failureReasonCode: 'other',
        })
        if (isManagementTask) {
          writePatientOverride(lsh, { qcStatus: 'failed' })
        }
        writeRoundQcState(targetRoundId, {
          qcStatus: 'failed',
          qcScore: undefined,
          qcHighCount: undefined,
          qcIssueIds: undefined,
        })
        invalidateRecordContext(lsh)
        notifyQcDataChanged()
        reject(new ApiError('STATE_INVALID', '质控任务已取消'))
        return
      }
      writeTaskOverride(task.id, { status: 'running' })
      writeRoundQcState(targetRoundId, {
        qcStatus: 'running',
        qcTaskId: task.id,
      })
      if (isManagementTask) {
        writePatientOverride(lsh, { qcStatus: 'running' })
      } else {
        const previous = getDoctorQcResult(patient)
        writeDoctorQcResult({
          ...previous,
          taskId: task.id,
          recordVersion: task.recordVersion ?? 1,
          status: 'running',
          savedAt: formatDateTime(),
        })
      }
        invalidateRecordContext(lsh)
      notifyQcDataChanged()

      window.setTimeout(() => {
        const finishedTask = applyTaskOverrides(qcTasks).find((item) => item.id === task.id)
        if (!finishedTask || finishedTask.status === 'cancelled') {
          reject(new ApiError('STATE_INVALID', '质控任务已取消'))
          return
        }
        const latestPatient = applyPatientOverride(patient)
        if (
          latestPatient.archiveStatus === 'archived' ||
          (isManagementTask && latestPatient.submitStatus !== 'submitted') ||
          (latestPatient.submissionVersion ?? 1) !== task.recordVersion
        ) {
          const reason =
            latestPatient.archiveStatus === 'archived'
              ? '病历已归档，本次质控已停止'
              : latestPatient.submissionVersion !== task.recordVersion
                ? '病历版本已变化，本次质控结果已丢弃'
                : '病历当前不可质控'
          writeTaskOverride(task.id, {
            status: 'failed',
            cancelReason: reason,
            failureReasonCode:
              latestPatient.submissionVersion !== task.recordVersion
                ? 'version_changed'
                : 'other',
          })
          if (isManagementTask) {
            writePatientOverride(lsh, { qcStatus: 'failed' })
          }
          writeRoundQcState(targetRoundId, {
            qcStatus: 'failed',
            qcScore: undefined,
            qcHighCount: undefined,
            qcIssueIds: undefined,
          })
          invalidateRecordContext(lsh)
          notifyQcDataChanged()
          reject(new ApiError('STATE_INVALID', '病历版本已变化，本次质控结果已丢弃'))
          return
        }
        const result = isManagementTask
          ? computeQcRunResult(lsh, current, {
              fresh: true,
            })
          : computeQcRunResult(lsh, current, {
              persist: false,
              seedIssues: baselineQcIssues.filter(
                (issue) => issue.lsh === lsh,
              ),
              issuePrefix: `doctor-${task.id}`,
            })
        if (isManagementTask) {
          writePatientOverride(lsh, {
            qcStatus: 'done',
            score: result.score,
            latestQcTime: result.latestQcTime,
            highCount: result.high,
            reviewCount: result.review,
            clearQcResult: false,
            qcResultSource: 'management',
            qcResultTaskId: task.id,
            qcResultVersion: task.recordVersion ?? current.submissionVersion ?? 1,
            qcResultAt: result.latestQcTime,
            archiveSource: 'direct',
            processStatus:
              current.submitStatus === 'submitted'
                ? '待处理'
                : current.processStatus,
          })
        } else {
          writeDoctorQcResult({
            lsh,
            taskId: task.id,
            recordVersion: task.recordVersion ?? current.submissionVersion ?? 1,
            status: 'done',
            score: result.score,
            highCount: result.high,
            reviewCount: result.review,
            latestQcTime: result.latestQcTime,
            savedAt: formatDateTime(),
            issues: cloneIssues(result.issues),
          })
        }
        writeTaskOverride(task.id, {
          status: 'done',
          score: result.score,
          highCount: result.high,
          issueCount: result.issues.length,
        })
        writeRoundQcState(targetRoundId, {
          qcStatus: 'done',
          qcScore: result.score,
          qcHighCount: result.high,
          qcIssueIds: result.issues.map((issue) => issue.id),
          qcTaskId: task.id,
        })
        invalidateRecordContext(lsh)
        appendAudit('完成智能质控', lsh, session.user.name, session.user.roleName)
        notifyQcDataChanged()
        resolve(result)
      }, Math.max(0, scenario.qcRunningMs))
    }, Math.max(0, scenario.qcQueuedMs))
  })

  return { task, completion }
}

function resumeQcTask(
  task: QcTask,
  isManagementTask: boolean,
  session: AuthSession,
) {
  const scenario = readScenario()
  window.setTimeout(() => {
    const runningTask = applyTaskOverrides(qcTasks).find(
      (item) => item.id === task.id,
    )
    if (!runningTask || runningTask.status !== 'queued') return
    writeTaskOverride(task.id, { status: 'running' })
    writeRoundQcState(task.roundId, {
      qcStatus: 'running',
      qcTaskId: task.id,
    })
    if (isManagementTask) {
      writePatientOverride(task.lsh, { qcStatus: 'running' })
    } else {
      const patient = patientVisits.find((item) => item.lsh === task.lsh)
      if (patient) {
        writeDoctorQcResult({
          ...getDoctorQcResult(patient),
          taskId: task.id,
          recordVersion: task.recordVersion ?? 1,
          status: 'running',
          savedAt: formatDateTime(),
        })
      }
    }
    invalidateRecordContext(task.lsh)
    notifyQcDataChanged()

    window.setTimeout(() => {
      const finishedTask = applyTaskOverrides(qcTasks).find(
        (item) => item.id === task.id,
      )
      if (!finishedTask || finishedTask.status !== 'running') return
      const patient = patientVisits.find((item) => item.lsh === task.lsh)
      if (!patient) return
      const latest = isManagementTask
        ? applyPatientOverride(patient)
        : applyDoctorPatientProjection(patient)
      if (
        latest.archiveStatus === 'archived' ||
        (isManagementTask && latest.submitStatus !== 'submitted') ||
        (latest.submissionVersion ?? 1) !== (task.recordVersion ?? 1)
      ) {
        const reason =
          latest.archiveStatus === 'archived'
            ? '病历已归档，本次质控已停止'
            : latest.submissionVersion !== task.recordVersion
              ? '病历版本已变化，本次质控结果已丢弃'
              : '病历当前不可质控'
        writeTaskOverride(task.id, {
          status: 'failed',
          cancelReason: reason,
          failureReasonCode:
            latest.submissionVersion !== task.recordVersion
              ? 'version_changed'
              : 'other',
        })
        writeRoundQcState(task.roundId, {
          qcStatus: 'failed',
          qcScore: undefined,
          qcHighCount: undefined,
          qcIssueIds: undefined,
        })
        if (isManagementTask) {
          writePatientOverride(task.lsh, { qcStatus: 'failed' })
        } else {
          writeDoctorQcResult({
            ...getDoctorQcResult(patient),
            taskId: task.id,
            recordVersion: task.recordVersion ?? 1,
            status: 'failed',
            savedAt: formatDateTime(),
          })
        }
        invalidateRecordContext(task.lsh)
        notifyQcDataChanged()
        return
      }
      const result = isManagementTask
        ? computeQcRunResult(task.lsh, latest, { fresh: true })
        : computeQcRunResult(task.lsh, latest, {
            persist: false,
            seedIssues: baselineQcIssues.filter(
              (issue) => issue.lsh === task.lsh,
            ),
            issuePrefix: `doctor-${task.id}`,
          })
      if (isManagementTask) {
        writePatientOverride(task.lsh, {
          qcStatus: 'done',
          score: result.score,
          latestQcTime: result.latestQcTime,
          highCount: result.high,
          reviewCount: result.review,
          clearQcResult: false,
          qcResultSource: 'management',
          qcResultTaskId: task.id,
          qcResultVersion: task.recordVersion ?? latest.submissionVersion ?? 1,
          qcResultAt: result.latestQcTime,
        })
      } else {
        writeDoctorQcResult({
          lsh: task.lsh,
          taskId: task.id,
          recordVersion: task.recordVersion ?? latest.submissionVersion ?? 1,
          status: 'done',
          score: result.score,
          highCount: result.high,
          reviewCount: result.review,
          latestQcTime: result.latestQcTime,
          savedAt: formatDateTime(),
          issues: cloneIssues(result.issues),
        })
      }
      writeTaskOverride(task.id, {
        status: 'done',
        score: result.score,
        highCount: result.high,
        issueCount: result.issues.length,
        cancelReason: undefined,
      })
      writeRoundQcState(task.roundId, {
        qcStatus: 'done',
        qcScore: result.score,
        qcHighCount: result.high,
        qcIssueIds: result.issues.map((issue) => issue.id),
        qcTaskId: task.id,
      })
      invalidateRecordContext(task.lsh)
      appendAudit(
        '重试后完成智能质控',
        task.lsh,
        session.user.name,
        session.user.roleName,
      )
      notifyQcDataChanged()
    }, Math.max(0, scenario.qcRunningMs))
  }, Math.max(0, scenario.qcQueuedMs))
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

  const donePatients = Array.from(
    new Map(
      allPatients
        .filter(
          (patient) =>
            isManagementQcPool(patient) &&
            matchesPatient(patient) &&
            inOverviewRange(patient.latestQcTime, filters.from, filters.to),
        )
        .map((patient) => [patient.lsh, patient]),
    ).values(),
  )
  const patientByLsh = new Map(allPatients.map((patient) => [patient.lsh, patient]))
  const catalogRules = readRuleCatalog()
  const ruleByCode = new Map(catalogRules.map((rule) => [rule.ruleCode, rule]))
  const doneResults = donePatients.map((patient) => {
    const current = applyPatientOverride(patient)
    const rawIssues =
      current.archiveStatus === 'archived'
        ? getArchivedManagementSnapshot(patient, current).issues
        : loadManagementIssuesForPatient(patient.lsh, current)
    const issues = Array.from(
      new Map(rawIssues.map((issue) => [issue.id, issue])).values(),
    )
    const summary = getManagementQcSummary(patient)
    return {
      patient,
      issues,
      score: summary.score ?? patient.score,
    }
  })

  const issueRows: OverviewDashboardData['issueRows'] = []
  doneResults.forEach(({ patient, issues }) => {
    issues.forEach((issue) => {
      const rule = ruleByCode.get(issue.ruleCode)
      issueRows.push({
        lsh: issue.lsh,
        patientName: patient.name,
        dept: patient.dept,
        doctorName: patient.doctorName,
        qcTime: patient.latestQcTime ?? '',
        visitType: patient.visitType,
        ruleId: issue.ruleCode || '未映射',
        issueName: issue.title,
        severity: issue.severity,
        module: rule?.module ?? issue.docName ?? '病历文书',
        recordType:
          rule?.recordType ??
          (patient.visitType === 'outpatient' ? '门诊病历' : '住院病历'),
      })
    })
  })

  const feedbackByRule = new Map<string, number>()
  readRuleFeedback().forEach((record) => {
    if (record.source !== '自主质控') return
    if (!inOverviewRange(record.time, filters.from, filters.to)) return
    const patient = patientByLsh.get(record.lsh)
    if (!patient || !matchesPatient(patient)) return
    feedbackByRule.set(
      record.ruleCode,
      (feedbackByRule.get(record.ruleCode) ?? 0) + 1,
    )
  })

  const topRuleMap = new Map<string, OverviewDashboardData['topRules'][number]>()
  issueRows.forEach((issue) => {
    const rule = ruleByCode.get(issue.ruleId)
    const issueName = rule?.dimension ?? issue.issueName
    const severity = rule?.severity ?? issue.severity
    const current = topRuleMap.get(issue.ruleId)
    if (current) {
      current.count += 1
    }
    else {
      topRuleMap.set(issue.ruleId, {
        ruleId: issue.ruleId,
        issueName,
        severity,
        module: issue.module,
        recordType: issue.recordType,
        count: 1,
        feedbackCount: feedbackByRule.get(issue.ruleId) ?? 0,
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
  doneResults.forEach(({ patient, issues }) => {
    const key = overviewBucketKey(overviewDateKey(patient.latestQcTime), filters.granularity)
    const current = bucketMap.get(key) ?? { issues: 0, high: 0 }
    current.issues += issues.length
    current.high += issues.filter((issue) => issue.severity === 'high').length
    bucketMap.set(key, current)
  })
  const trend = Array.from(bucketMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => ({
      label: overviewBucketLabel(key, filters.granularity),
      issues: value.issues,
      high: value.high,
    }))

  const messages = applyMessageOverrides(rectificationMessages)
  const messageMatchesPatient = (message: (typeof messages)[number]) => {
    const patient = patientByLsh.get(message.lsh)
    return Boolean(patient && matchesPatient(patient))
  }
  const latestMessageByLsh = new Map<string, (typeof messages)[number]>()
  messages
    .slice()
    .sort(
      (a, b) =>
        b.roundNo - a.roundNo || b.feedbackTime.localeCompare(a.feedbackTime),
    )
    .forEach((message) => {
      if (!latestMessageByLsh.has(message.lsh)) {
        latestMessageByLsh.set(message.lsh, message)
      }
    })
  const rectifyingLsh = new Set(
    Array.from(latestMessageByLsh.values())
      .filter(
        (message) =>
          messageMatchesPatient(message) &&
          ['待整改', '已整改待确认'].includes(message.status),
      )
      .map((message) => message.lsh),
  )
  allPatients.forEach((patient) => {
    if (patient.archiveStatus === 'archived') rectifyingLsh.delete(patient.lsh)
  })

  const passReviewTimes = new Map<string, string>()
  messages.forEach((message) => {
    const passed =
      message.status === '确认通过' ||
      message.reviewResult === '确认通过'
    if (!passed || !message.reviewTime) return
    const existing = passReviewTimes.get(message.lsh)
    if (!existing || message.reviewTime > existing) {
      passReviewTimes.set(message.lsh, message.reviewTime)
    }
  })
  allPatients.forEach((patient) => {
    if (
      patient.archiveStatus !== 'archived' ||
      !patient.archiveTime ||
      !matchesPatient(patient)
    ) {
      return
    }
    const existing = passReviewTimes.get(patient.lsh)
    if (!existing || patient.archiveTime > existing) {
      passReviewTimes.set(patient.lsh, patient.archiveTime)
    }
  })

  const passedByEnd = new Set<string>()
  passReviewTimes.forEach((time, lsh) => {
    if (time.slice(0, 10) <= filters.to) passedByEnd.add(lsh)
  })

  const confirmedPassed = new Map<string, number | undefined>()
  passReviewTimes.forEach((time, lsh) => {
    const patient = patientByLsh.get(lsh)
    if (
      !patient ||
      !matchesPatient(patient) ||
      !inOverviewRange(time, filters.from, filters.to)
    ) {
      return
    }
    confirmedPassed.set(
      lsh,
      getManagementQcSummary(patient).score ?? patient.score,
    )
  })

  const enteredRectification = new Set(
    messages
      .filter(
        (message) =>
          messageMatchesPatient(message) &&
          inOverviewRange(message.feedbackTime, filters.from, filters.to),
      )
      .map((message) => message.lsh),
  )
  const completedFromRectification = Array.from(enteredRectification).filter(
    (lsh) => passedByEnd.has(lsh),
  )
  const confirmedLshSet = new Set(confirmedPassed.keys())
  const interceptedConfirmed = Array.from(confirmedLshSet).filter((lsh) =>
    messages.some(
      (message) =>
        message.lsh === lsh &&
        (message.reviewResult === '退回整改' || message.status === '已退回'),
    ),
  )

  const scores = doneResults
    .map((result) => result.score)
    .filter((score): score is number => score != null)
  const passedScores = Array.from(confirmedPassed.values()).filter(
    (score): score is number => score != null,
  )

  return {
    metrics: {
      reviewed: doneResults.length,
      high: doneResults.reduce(
        (sum, result) =>
          sum + result.issues.filter((issue) => issue.severity === 'high').length,
        0,
      ),
      avgScore: scores.length
        ? scores.reduce((sum, score) => sum + score, 0) / scores.length
        : null,
      rectifying: rectifyingLsh.size,
      confirmedPassed: confirmedPassed.size,
      rectifyRate: enteredRectification.size
        ? Math.round(
            (completedFromRectification.length / enteredRectification.size) * 100,
          )
        : null,
      interceptRate: confirmedPassed.size
        ? Math.round((interceptedConfirmed.length / confirmedPassed.size) * 100)
        : null,
      passedAvgScore: passedScores.length
        ? passedScores.reduce((sum, score) => sum + score, 0) /
          passedScores.length
        : null,
    },
    trend,
    topRules,
    issueRows,
    options: { departments, doctors },
  }
}

export const dataService = {
  patientName(lsh: string): string {
    return patientVisits.find((patient) => patient.lsh === lsh)?.name ?? ''
  },

  scheduledRunName(runId: string): string {
    return listMergedScheduledRuns().find((run) => run.id === runId)?.runName ?? '批次详情'
  },

  async listPatients(): Promise<PatientVisit[]> {
    const session = requireSession()
    const scenario = readScenario()
    return simulate(
      () => {
        if (scenario.failureMode === 'empty') return []
        return [...patientVisits]
          .sort((a, b) => b.visitTime.localeCompare(a.visitTime))
          .map((patient) => projectPatientForSession(patient, session))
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
      const next = projectPatientForSession(patient, session)
      assertPatientScope(session, next)
      return next
    })
  },

  getRecordContext(lsh: string): Promise<RecordContextSnapshot> {
    const session = requireSession()
    const cacheKey = `${session.user.roleCode}:${session.user.id}:${lsh}`
    const cached = recordContextCache.get(cacheKey)
    if (cached && Date.now() - cached.createdAt < RECORD_CONTEXT_TTL_MS) {
      return cached.value.then((snapshot) => ({
        ...snapshot,
        rules: readRuleCatalog(),
      }))
    }
    const issuesPromise = this.getIssues(lsh)
    const managementIssuesPromise = isDoctorRole(session.user.roleCode)
      ? this.getManagementIssues(lsh)
      : issuesPromise
    const value = Promise.all([
      this.getPatient(lsh),
      this.getDocuments(lsh),
      issuesPromise,
      managementIssuesPromise,
      this.listPatientRounds(lsh),
      this.listRules(),
      this.listMessages(),
    ]).then(
      ([patient, documents, issues, managementIssues, rounds, rules, messages]) => {
        const basePatient = patientVisits.find((item) => item.lsh === lsh)
        if (!basePatient) {
          throw new ApiError('NOT_FOUND', '病历不存在或未同步')
        }
        return {
          patient,
          documents,
          hisVersions: Object.fromEntries(
            documents.map((document) => [
              document.id,
              getHisDocumentVersion(lsh, document.id),
            ]),
          ),
          issues,
          managementIssues,
          managementResult: getManagementQcSummary(basePatient),
          rounds,
          rules,
          messages,
          prefetchedAt: Date.now(),
        }
      },
    )
    recordContextCache.set(cacheKey, { createdAt: Date.now(), value })
    value.catch(() => recordContextCache.delete(cacheKey))
    return value
  },

  prefetchRecordContext(lsh: string): Promise<RecordContextSnapshot> {
    return this.getRecordContext(lsh)
  },

  invalidateRecordContext(lsh: string) {
    invalidateRecordContext(lsh)
  },

  async getDocuments(lsh: string): Promise<DocumentNode[]> {
    const session = requireSession()
    return simulate(() => {
      const patient = patientVisits.find((item) => item.lsh === lsh)
      if (!patient) throw new ApiError('NOT_FOUND', '病历不存在或未同步')
      assertPatientScope(session, patient)
      const next = applyPatientOverride(patient)
      assertPatientScope(session, next)
      return getHisDocumentsForPatient(patient)
    })
  },

  async getIssues(lsh: string): Promise<QcIssue[]> {
    const session = requireSession()
    return simulate(() => {
      if (readScenario().failureMode === 'empty') return []
      const patient = patientVisits.find((item) => item.lsh === lsh)
      if (!patient) throw new ApiError('NOT_FOUND', '病历不存在或未同步')
      const current = projectPatientForSession(patient, session)
      assertPatientScope(session, current)
      if (current.archiveStatus === 'archived') {
        return cloneIssues(
          getArchivedManagementSnapshot(patient, applyPatientOverride(patient)).issues,
        )
      }
      if (current.submitStatus === 'submitted') {
        if (current.qcStatus !== 'done') return []
        return loadManagementIssuesForPatient(lsh, current)
      }
      if (isDoctorRole(session.user.roleCode)) {
        const result = getDoctorQcResult(patient)
        return result.status === 'done'
          ? applyDoctorSelfCheckOverrides(cloneIssues(result.issues))
          : []
      }
      if (current.qcStatus !== 'done') return []
      return loadManagementIssuesForPatient(lsh, current)
    })
  },

  async getManagementIssues(lsh: string): Promise<QcIssue[]> {
    const session = requireSession()
    return simulate(() => {
      if (readScenario().failureMode === 'empty') return []
      const patient = patientVisits.find((item) => item.lsh === lsh)
      if (!patient) throw new ApiError('NOT_FOUND', '病历不存在或未同步')
      const current = applyPatientOverride(patient)
      assertPatientScope(session, current)
      if (current.archiveStatus === 'archived') {
        return cloneIssues(getArchivedManagementSnapshot(patient, current).issues)
      }
      if (current.qcStatus !== 'done') return []
      return loadManagementIssuesForPatient(lsh, current)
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

  async syncDoctorDraftToHis(
    lsh: string,
    snapshot?: StoredDocumentValues,
  ): Promise<DoctorDraftSyncResult> {
    const session = requireSession()
    return simulate(
      () => syncDoctorLocalDraftToHis(lsh, session, snapshot),
      { failMode: 'timeout' },
    )
  },

  flushDoctorDraftOnUnload(
    lsh: string,
    snapshot?: StoredDocumentValues,
  ): DoctorDraftSyncResult {
    const session = requireSession()
    return syncDoctorLocalDraftToHis(lsh, session, snapshot)
  },

  async autoRunDoctorQcOnEntry(): Promise<{
    triggered: string[]
    skipped: string[]
    conflicts: string[]
  }> {
    const session = requireSession()
    return simulate(
      () => {
        if (!isDoctorRole(session.user.roleCode)) {
          return { triggered: [], skipped: [], conflicts: [] }
        }
        const messages = applyMessageOverrides(rectificationMessages)
        const latestRoundByLsh = new Map<string, RectificationMessage>()
        messages
          .slice()
          .sort(
            (left, right) =>
              right.roundNo - left.roundNo ||
              right.feedbackTime.localeCompare(left.feedbackTime),
          )
          .forEach((message) => {
            if (!latestRoundByLsh.has(message.lsh)) {
              latestRoundByLsh.set(message.lsh, message)
            }
          })
        const pendingPatients = patientVisits
          .map(applyDoctorPatientProjection)
          .filter(
            (patient) =>
              patient.doctorId === session.user.id &&
              (!session.user.visitScope ||
                patient.visitType === session.user.visitScope) &&
              patient.archiveStatus !== 'archived' &&
              patient.submitStatus === 'unsubmitted' &&
              !latestRoundByLsh.has(patient.lsh),
          )
        const triggered: string[] = []
        const skipped: string[] = []
        const conflicts: string[] = []
        pendingPatients.forEach((patient) => {
          try {
            const syncResult = syncDoctorLocalDraftToHis(
              patient.lsh,
              session,
            )
            if (!syncResult.synced) {
              conflicts.push(patient.lsh)
              return
            }
          } catch {
            skipped.push(patient.lsh)
            return
          }
          const current = applyDoctorPatientProjection(
            patientVisits.find((item) => item.lsh === patient.lsh)!,
          )
          if (
            current.qcStatus === 'queued' ||
            current.qcStatus === 'running'
          ) {
            skipped.push(patient.lsh)
            return
          }
          const fingerprint = documentContentFingerprint(
            getHisDocumentsForPatient(
              patientVisits.find((item) => item.lsh === patient.lsh)!,
            ),
          )
          const previousFingerprint =
            readDoctorQcFingerprints()[patient.lsh]
          const changed =
            !previousFingerprint || previousFingerprint !== fingerprint
          if (
            !changed &&
            (current.qcStatus === 'done' ||
              current.qcStatus === 'failed' ||
              current.qcStatus === 'cancelled')
          ) {
            skipped.push(patient.lsh)
            return
          }
          try {
            const { completion } = beginQcTask(
              patient.lsh,
              'doctor',
              { session },
            )
            completion.catch(() => undefined)
            triggered.push(patient.lsh)
          } catch {
            skipped.push(patient.lsh)
          }
        })
        return { triggered, skipped, conflicts }
      },
      { failMode: 'forbidden' },
    )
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
    const doctorRole = isDoctorRole(session.user.roleCode)
    return beginQcTask(lsh, doctorRole ? 'doctor' : 'realtime_batch')
      .completion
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
      invalidateRecordContext(lsh)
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
      appendAudit('取消智能质控', lsh, session.user.name, session.user.roleName)
      notifyQcDataChanged()
      return applyPatientOverride(patient)
    })
  },

  async updateDoctorIssueStatus(
    issueId: string,
    status: QcIssue['status'],
    reason?: string,
  ): Promise<void> {
    const session = requireSession()
    await simulate(() => {
      const currentIssue = findKnownIssue(issueId)
      if (currentIssue) invalidateRecordContext(currentIssue.lsh)
      const statuses = readDoctorIssueStatuses()
      statuses[issueId] = status
      localStorage.setItem(DOCTOR_ISSUE_STATUS_KEY, JSON.stringify(statuses))
      if (reason?.trim()) {
        let notes: Record<string, string> = {}
        try {
          notes = JSON.parse(
            localStorage.getItem(DOCTOR_ISSUE_NOTE_KEY) ?? '{}',
          )
        } catch {
          notes = {}
        }
        notes[issueId] = reason.trim()
        localStorage.setItem(DOCTOR_ISSUE_NOTE_KEY, JSON.stringify(notes))
      }
    })
  },

  async reportDoctorFalsePositive(
    issueId: string,
    reason: string,
  ): Promise<void> {
    const session = requireSession()
    await simulate(() => {
      const currentIssue = findKnownIssue(issueId)
      if (currentIssue) invalidateRecordContext(currentIssue.lsh)
      const statuses = readDoctorIssueStatuses()
      if (statuses[issueId] !== 'fixed') {
        statuses[issueId] = 'false_positive'
      }
      localStorage.setItem(DOCTOR_ISSUE_STATUS_KEY, JSON.stringify(statuses))
      const feedbackFlags = readDoctorIssueRuleFeedbackFlags()
      feedbackFlags[issueId] = true
      localStorage.setItem(
        DOCTOR_ISSUE_RULE_FEEDBACK_KEY,
        JSON.stringify(feedbackFlags),
      )
      let notes: Record<string, string> = {}
      try {
        notes = JSON.parse(
          localStorage.getItem(DOCTOR_ISSUE_NOTE_KEY) ?? '{}',
        )
      } catch {
        notes = {}
      }
      notes[issueId] = reason
      localStorage.setItem(DOCTOR_ISSUE_NOTE_KEY, JSON.stringify(notes))
      const issue = findKnownIssue(issueId)
      if (issue) {
        appendRuleFeedback(issue, reason, '自主质控', session)
      }
      appendAudit('提交规则反馈', issueId, session.user.name, session.user.roleName)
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
      const isDoctorTask = task.triggerType === 'doctor'
      let patch: Partial<QcTask> = { status, cancelReason }
      if (status === 'queued') {
        if (task.status !== 'failed' && task.status !== 'cancelled') {
          throw new ApiError('STATE_INVALID', '当前任务状态不可重试')
        }
        const patient = patientVisits.find((item) => item.lsh === task.lsh)
        if (!patient) throw new ApiError('NOT_FOUND', '病历不存在或未同步')
        const current = isDoctorTask
          ? applyDoctorPatientProjection(patient)
          : applyPatientOverride(patient)
        if (
          current.archiveStatus === 'archived' ||
          (!isDoctorTask && current.submitStatus !== 'submitted')
        ) {
          throw new ApiError('STATE_INVALID', '病历当前不可质控，请稍后重新发起')
        }
        if ((current.submissionVersion ?? 1) !== (task.recordVersion ?? 1)) {
          throw new ApiError('STATE_INVALID', '病历版本已变化，请重新发起质控')
        }
        if (isDoctorTask) {
          rememberDoctorQcFingerprint(
            task.lsh,
            documentContentFingerprint(
              getHisDocumentsForPatient(patient),
            ),
          )
        }
        patch = {
          status: 'queued',
          cancelReason: undefined,
          cancelReasonCode: undefined,
          failureReasonCode: undefined,
          cancelledAt: undefined,
        }
        writeRoundQcState(task.roundId, {
          qcStatus: 'queued',
          qcScore: undefined,
          qcHighCount: undefined,
          qcIssueIds: undefined,
          qcTaskId: task.id,
        })
        if (isDoctorTask) {
          writeDoctorQcResult({
            ...getDoctorQcResult(patient),
            taskId: task.id,
            recordVersion: task.recordVersion ?? 1,
            status: 'queued',
            savedAt: formatDateTime(),
          })
        } else {
          writePatientOverride(task.lsh, { qcStatus: 'queued' })
        }
      }
      if (status === 'cancelled') {
        patch = {
          status: 'cancelled',
          cancelReason: cancelReason || '质控人员手动取消',
          cancelReasonCode: 'manual_cancel',
          cancelledAt: formatDateTime(),
        }
        const patient = patientVisits.find((item) => item.lsh === task.lsh)
        if (isDoctorTask && patient) {
          writeDoctorQcResult({
            ...getDoctorQcResult(patient),
            taskId: task.id,
            status: 'cancelled',
            savedAt: formatDateTime(),
          })
        } else if (patient) {
          writePatientOverride(task.lsh, { qcStatus: 'cancelled' })
        }
        writeRoundQcState(task.roundId, {
          qcStatus: 'failed',
          qcScore: undefined,
          qcHighCount: undefined,
          qcIssueIds: undefined,
        })
      }
      writeTaskOverride(taskId, patch)
      invalidateRecordContext(task.lsh)
      notifyQcDataChanged()
      appendAudit(
        status === 'cancelled' ? '取消质控任务' : '重试质控任务',
        taskId,
        session.user.name,
        session.user.roleName,
      )
      if (status === 'queued') {
        resumeQcTask({ ...task, ...patch }, !isDoctorTask, session)
      }
      return { ...task, ...patch }
    })
  },

  async listAllIssues(): Promise<QcIssue[]> {
    requireSession()
    return simulate(() => {
      if (readScenario().failureMode === 'empty') return []
      const createdIssues = readCreatedIssues()
      const createdLsh = new Set(createdIssues.map((issue) => issue.lsh))
      return decorateIssueList([
        ...qcIssues.filter((issue) => !createdLsh.has(issue.lsh)),
        ...createdIssues,
      ])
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
        if (message.status !== '已整改待确认') {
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
        throw new ApiError('NOTE_REQUIRED', '请填写整改意见')
      }
      const messages = applyMessageOverrides(rectificationMessages)
      const hasActiveRound = messages.some(
        (message) =>
          message.lsh === lsh &&
          ['待整改', '已整改待确认'].includes(message.status),
      )
      if (hasActiveRound) {
        throw new ApiError('STATE_INVALID', '当前已有待整改或待确认轮次')
      }
      const openIssues = loadManagementIssuesForPatient(lsh, patient).filter(
        (issue) => issue.status === 'open',
      )
      const issueIds = openIssues.map((issue) => issue.id)
      const validMarkedIssueIds = Array.from(
        new Set(markedIssueIds.filter((issueId) => issueIds.includes(issueId))),
      )
      const message = createRound(
        {
          lsh,
          caseId: `case-${lsh}`,
          patientName: patient.name,
          doctorId: patient.doctorId,
          doctorNo: '',
          doctorName: patient.doctorName,
          note: note.trim(),
          issueIds,
          markedIssueIds: validMarkedIssueIds,
          qcStatus: 'done',
          qcScore: patient.score,
          qcHighCount: patient.highCount,
          qcIssueIds: issueIds,
        },
        messages,
      )
      writeMessageOverride(message.id, message)
      invalidateRecordContext(lsh)
      appendAudit('发起整改', message.roundId, session.user.name, session.user.roleName)
      notifyQcDataChanged()
      return message
    })
  },

  async submitRectification(
    messageId: string,
    status: RectificationMessage['status'],
    _doctorNote: string,
    issueActions: Array<{
      issueId: string
      action: 'fixed'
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
      if (status !== '已整改待确认') {
        throw new ApiError('STATE_INVALID', '当前整改轮次只能提交为已整改待确认')
      }
      const submittedAt = nowText()
      const patch = {
        status,
        doctorSubmitTime: submittedAt,
        issueStates: Object.fromEntries(
          issueActions.map((action) => [
            action.issueId,
            {
              status: action.action,
              at: submittedAt,
            },
          ]),
        ),
      }
      writeMessageOverride(message.id, patch)
      let latest: RectificationMessage = { ...message, ...patch }
      try {
        const { completion } = beginQcTask(message.lsh, 'realtime_batch', {
          roundId: message.roundId,
          session,
        })
        completion.catch(() => undefined)
        latest =
          applyMessageOverrides(rectificationMessages).find(
            (item) => item.id === message.id,
          ) ?? latest
      } catch {
        writeRoundQcState(message.roundId, {
          qcStatus: 'failed',
          qcScore: undefined,
          qcHighCount: undefined,
          qcIssueIds: undefined,
        })
        latest =
          applyMessageOverrides(rectificationMessages).find(
            (item) => item.id === message.id,
          ) ?? latest
      }
      invalidateRecordContext(message.lsh)
      appendAudit('提交整改', message.roundId, session.user.name, session.user.roleName)
      notifyQcDataChanged()
      return latest
    })
  },

  async reviewRectification(
    messageId: string,
    action: '确认通过' | '退回整改',
    note: string,
    markedIssueIds: string[] = [],
  ): Promise<RectificationMessage> {
    const session = requireSession()
    return simulate(() => {
      const message = applyMessageOverrides(rectificationMessages).find(
        (item) => item.id === messageId,
      )
      if (!message) throw new ApiError('NOT_FOUND', '整改消息不存在')
      if (message.status !== '已整改待确认') {
        throw new ApiError('STATE_INVALID', '当前整改轮次不可确认')
      }
      if ((message.qcStatus ?? 'done') !== 'done') {
        throw new ApiError('STATE_INVALID', '本轮质控尚未完成，不能确认')
      }
      if (action === '退回整改' && note.trim().length < 4) {
        throw new ApiError('NOTE_REQUIRED', '请填写整改意见')
      }
      const reviewedAt = nowText()
      const patch = {
        status: action === '确认通过' ? ('确认通过' as const) : ('已退回' as const),
        reviewResult: action,
        reviewTime: reviewedAt,
        reviewerId: session.user.id,
        reviewer: session.user.name,
        reviewNote: note.trim(),
        closedAt: reviewedAt,
      }
      writeMessageOverride(message.id, patch)
      invalidateRecordContext(message.lsh)
      if (action === '退回整改') {
        const messages = applyMessageOverrides(rectificationMessages).map((item) =>
          item.id === message.id ? { ...item, ...patch } : item,
        )
        const base = patientVisits.find((item) => item.lsh === message.lsh)
        const current = base ? applyPatientOverride(base) : undefined
        const latestIssues = current
          ? loadManagementIssuesForPatient(message.lsh, current)
          : []
        const latestIssueIds = message.qcIssueIds ?? latestIssues.map((issue) => issue.id)
        const issueIds =
          message.qcIssueIds ??
          (latestIssueIds.length > 0 ? latestIssueIds : message.issueIds ?? [])
        const validIssueIds = new Set(issueIds)
        const nextMarkedIssueIds = Array.from(
          new Set(
            markedIssueIds.filter((issueId) =>
              validIssueIds.size === 0 || validIssueIds.has(issueId),
            ),
          ),
        )
        const next = createRound(
          {
            lsh: message.lsh,
            caseId: message.caseId ?? `case-${message.lsh}`,
            patientName: message.patientName,
            doctorId: message.doctorId,
            doctorNo: message.doctorNo,
            doctorName: message.doctorName,
            // 后续轮次的触发说明统一读取上一轮整改意见，不在新轮次重复写入。
            note: '',
            issueIds,
            markedIssueIds: nextMarkedIssueIds,
            sourceRoundId: message.roundId,
            feedbackTime: reviewedAt,
            qcStatus: 'done',
            qcScore: message.qcScore ?? current?.score,
            qcHighCount:
              message.qcHighCount ??
              latestIssues.filter((issue) => issue.severity === 'high').length,
            qcIssueIds: issueIds,
          },
          messages,
        )
        writeMessageOverride(next.id, next)
      } else {
        const base = patientVisits.find((item) => item.lsh === message.lsh)
        if (base) {
          const current = applyPatientOverride(base)
          const confirmedAt = reviewedAt
          const frozenIssues = cloneIssues(
            loadManagementIssuesForPatient(message.lsh, current),
          )
          writeArchivedQcSnapshot({
            lsh: message.lsh,
            taskId: current.qcResultTaskId ?? `confirm-${message.lsh}`,
            recordVersion:
              current.qcResultVersion ?? current.submissionVersion ?? 1,
            score: current.score,
            highCount: frozenIssues.filter(
              (issue) => issue.severity === 'high',
            ).length,
            reviewCount: frozenIssues.filter(
              (issue) => issue.severity === 'review',
            ).length,
            latestQcTime: current.latestQcTime,
            archivedAt: confirmedAt,
            issues: frozenIssues,
          })
          writePatientOverride(message.lsh, {
            archiveStatus: 'archived',
            processStatus: '已通过',
            archiveSource: 'review_passed',
            archiveTime: confirmedAt,
            archiveOperator: session.user.name,
          })
        }
      }
      appendAudit(
        action === '确认通过' ? '整改确认通过' : '退回整改',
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
      const source = listMergedScheduledRuns().find((item) => item.id === runId)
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
      const now = nowText()
      const scope: ScheduledRunAttempt['scope'] = recordIds?.length
        ? 'single'
        : 'failed_batch'
      const attempts = [...(source.attempts ?? [])]
      const newAttemptIds = new Map<string, string>()

      failedRecords.forEach((record) => {
        const existing = attempts.filter((attempt) => attempt.recordId === record.id)
        if (existing.length === 0) {
          attempts.push({
            id: `scheduled-attempt-${record.id}-original-${Date.now()}`,
            recordId: record.id,
            attemptNo: 1,
            scope,
            submittedAt: source.startedAt || source.scheduledAt,
            finishedAt: source.finishedAt,
            status: 'failed',
            score: record.score,
            highCount: record.highCount,
            issueCount: record.issueCount,
            failureReason:
              record.cancelReason ??
              (record.failureReasonCode
                ? `原始执行失败（${record.failureReasonCode}）`
                : '原始执行失败'),
            failureReasonCode: record.failureReasonCode,
          })
        }
        const attemptNo =
          Math.max(0, ...attempts.filter((item) => item.recordId === record.id).map((item) => item.attemptNo)) +
          1
        const attemptId = `scheduled-attempt-${record.id}-${attemptNo}-${Date.now()}`
        attempts.push({
          id: attemptId,
          recordId: record.id,
          attemptNo,
          scope,
          submittedAt: now,
          status: 'queued',
        })
        newAttemptIds.set(record.id, attemptId)
      })

      failedRecords.forEach((record) => {
        writeScheduledRunRecordOverride(runId, record.id, {
          status: 'queued',
          score: undefined,
          highCount: 0,
          issueCount: 0,
          cancelReason: undefined,
          cancelReasonCode: undefined,
          failureReasonCode: undefined,
          cancelledAt: undefined,
        })
      })

      const updatedRecords = source.records.map((record) =>
        failedRecords.some((item) => item.id === record.id)
          ? {
              ...record,
              status: 'queued' as const,
              score: undefined,
              highCount: 0,
              issueCount: 0,
              cancelReason: undefined,
              cancelReasonCode: undefined,
              failureReasonCode: undefined,
              cancelledAt: undefined,
            }
          : record,
      )
      writeScheduledRunOverride(runId, {
        status: 'queued',
        finishedAt: undefined,
        ...scheduledRunCounts(updatedRecords),
        attempts,
      })

      window.dispatchEvent(new Event('qc:scheduled-runs-changed'))
      appendAudit(
        '重新运行定时质控失败病历',
        runId,
        session.user.name,
        session.user.roleName,
      )

      window.setTimeout(() => {
        const current = listMergedScheduledRuns().find((item) => item.id === runId)
        if (!current || current.status === 'cancelled') return
        const retryIds = new Set(failedRecords.map((record) => record.id))
        const runningRecords = current.records.map((record) =>
          retryIds.has(record.id) ? { ...record, status: 'running' as const } : record,
        )
        runningRecords.forEach((record) => {
          if (retryIds.has(record.id)) {
            writeScheduledRunRecordOverride(runId, record.id, {
              status: 'running',
            })
          }
        })
        const startedAt = nowText()
        const runningAttempts = current.attempts?.map((attempt) =>
          retryIds.has(attempt.recordId) &&
          attempt.id === newAttemptIds.get(attempt.recordId)
            ? { ...attempt, status: 'running' as const, startedAt }
            : attempt,
        )
        writeScheduledRunOverride(runId, {
          status: 'running',
          ...scheduledRunCounts(runningRecords),
          attempts: runningAttempts,
        })
        window.dispatchEvent(new Event('qc:scheduled-runs-changed'))

        window.setTimeout(() => {
          const latest = listMergedScheduledRuns().find((item) => item.id === runId)
          if (!latest || latest.status === 'cancelled') return
          const finishedAt = nowText()
          const resultByRecordId = new Map(
            latest.records
              .filter((record) => retryIds.has(record.id))
              .map((record, index) => [
                record.id,
                {
                  score: 86 + ((index * 3) % 11),
                  highCount: 0,
                  issueCount: 0,
                },
              ]),
          )
          const completedRecords = latest.records.map((record) => {
            const result = resultByRecordId.get(record.id)
            if (!result) return record
            writeScheduledRunRecordOverride(runId, record.id, {
              status: 'done',
              score: result.score,
              highCount: result.highCount,
              issueCount: result.issueCount,
            })
            return { ...record, status: 'done' as const, ...result }
          })
          const completedAttempts = latest.attempts?.map((attempt) => {
            if (
              !retryIds.has(attempt.recordId) ||
              attempt.id !== newAttemptIds.get(attempt.recordId)
            ) {
              return attempt
            }
            const result = resultByRecordId.get(attempt.recordId)
            return {
              ...attempt,
              status: 'done' as const,
              finishedAt,
              score: result?.score,
              highCount: result?.highCount,
              issueCount: result?.issueCount,
            }
          })
          writeScheduledRunOverride(runId, {
            status: scheduledRunStatusFromRecords(completedRecords),
            finishedAt,
            ...scheduledRunCounts(completedRecords),
            attempts: completedAttempts,
          })
          window.dispatchEvent(new Event('qc:scheduled-runs-changed'))
          appendAudit(
            '完成定时质控失败重试',
            runId,
            session.user.name,
            session.user.roleName,
          )
        }, 1100)
      }, 450)

      return (
        listMergedScheduledRuns().find((item) => item.id === runId) ?? {
          ...source,
          status: 'queued',
          ...scheduledRunCounts(updatedRecords),
          attempts,
        }
      )
    })
  },

  async listRules(): Promise<QcRule[]> {
    requireSession()
    return simulate(() => readRuleCatalog())
  },

  async checkCreateRule(input: CreateRuleInput): Promise<RuleMatchResult> {
    requireSession()
    return simulate(() => {
      validateRuleInput(input)
      return matchRule(
        {
          dimension: input.ruleContent,
          module: input.module,
          recordType: input.recordType,
        },
        readRuleCatalog(),
      )
    })
  },

  async createRule(
    input: CreateRuleInput,
    decision: RuleImportDecision = {
      resolution: 'create',
      targetRuleIds: [],
    },
  ): Promise<QcRule | null> {
    const session = requireSession()
    return simulate(() => {
      if (decision.resolution === 'keep_existing') return null
      validateRuleInput(input)
      const ruleContent = input.ruleContent.trim()
      const existingRules = readRuleCatalog().map((rule) => ({ ...rule }))
      const changedAt = formatDateTime()
      const enabled =
        input.enabled &&
        (input.scoreMode === 'none' ||
          ((input.scoreMode === 'fixed' ||
            input.scoreMode === 'per_unit') &&
            Boolean(input.scoreValue && input.scoreValue > 0)))
      const modifyMode = inferRuleModifyMode(ruleContent)

      if (decision.resolution === 'merge') {
        const targetIndex = existingRules.findIndex(
          (rule) =>
            rule.id === decision.targetRuleIds[0] && !rule.deletedAt,
        )
        if (targetIndex < 0) {
          throw new ApiError('NOT_FOUND', '未找到要合并的已有规则')
        }
        const previous = existingRules[targetIndex]
        const merged: QcRule = {
          ...previous,
          dimension: ruleContent,
          severity: input.severity,
          module: input.module,
          recordType: input.recordType,
          sourceCategory: input.sourceCategory.trim(),
          modifyMode,
          source: '手工创建',
          sourceFile: '手工创建',
          score: formatRuleScore(
            input.scoreMode,
            input.scoreValue,
          ),
          scoreMode: input.scoreMode,
          scoreValue: input.scoreValue,
          scoreUnit: input.scoreMode === 'per_unit' ? '次' : undefined,
          executor: '人工录入',
          enabled,
          updatedAt: changedAt,
        }
        existingRules[targetIndex] = merged
        writeRuleCatalog(existingRules)
        appendAudit(
          '编辑规则',
          merged.ruleCode,
          session.user.name,
          session.user.roleName,
        )
        return merged
      }

      const replacedRuleCodes: string[] = []
      if (decision.resolution === 'replace') {
        decision.targetRuleIds.forEach((targetRuleId) => {
          const targetIndex = existingRules.findIndex(
            (rule) => rule.id === targetRuleId && !rule.deletedAt,
          )
          if (targetIndex < 0) return
          const target = existingRules[targetIndex]
          existingRules[targetIndex] = {
            ...target,
            enabled: false,
            deletedAt: changedAt,
            deletedBy: session.user.name,
          }
          replacedRuleCodes.push(target.ruleCode)
        })
      }

      const rule: QcRule = {
        id: `rule-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        source: '手工创建',
        sourceCategory: input.sourceCategory.trim(),
        sourceFile: '手工创建',
        importedAt: formatDateTime(),
        ruleCode: nextManualRuleCode(existingRules),
        dimension: ruleContent,
        severity: input.severity,
        module: input.module,
        recordType: input.recordType,
        businessEvent: '',
        modifyMode,
        score: formatRuleScore(
          input.scoreMode,
          input.scoreValue,
        ),
        scoreMode: input.scoreMode,
        scoreValue: input.scoreValue,
        scoreUnit: input.scoreMode === 'per_unit' ? '次' : undefined,
        executor: '人工录入',
        enabled,
      }
      writeRuleCatalog([rule, ...existingRules])
      appendAudit('新增规则', rule.ruleCode, session.user.name, session.user.roleName)
      replacedRuleCodes.forEach((ruleCode) => {
        appendAudit(
          '删除规则',
          ruleCode,
          session.user.name,
          session.user.roleName,
        )
      })
      return rule
    })
  },

  async updateRule(ruleId: string, input: UpdateRuleInput): Promise<QcRule> {
    const session = requireSession()
    return simulate(() => {
      validateRuleInput(input, true)
      const existingRules = readRuleCatalog()
      const index = existingRules.findIndex((rule) => rule.id === ruleId)
      if (index < 0) throw new ApiError('NOT_FOUND', '规则不存在')
      const match = matchRule(
        {
          dimension: input.ruleContent,
          module: input.module,
          recordType: input.recordType,
        },
        existingRules,
        ruleId,
      )
      if (match.status !== 'new') {
        throw new ApiError(
          'RULE_CONFLICT',
          `修改后的规则与已有规则 ${match.rules
            .map((rule) => rule.ruleCode)
            .join('、')} ${match.status === 'duplicate' ? '重复' : '冲突'}，请调整规则内容后再保存`,
        )
      }
      const previous = existingRules[index]
      const ruleContent = input.ruleContent.trim()
      const updated: QcRule = {
        ...previous,
        dimension: ruleContent,
        severity: input.severity,
        module: input.module,
        recordType: input.recordType,
        sourceCategory: input.sourceCategory.trim(),
        modifyMode: inferRuleModifyMode(ruleContent),
        score: formatRuleScore(
          input.scoreMode,
          input.scoreValue,
        ),
        scoreMode: input.scoreMode,
        scoreValue: input.scoreValue,
        scoreUnit: input.scoreMode === 'per_unit' ? '次' : undefined,
        enabled:
          input.scoreMode !== 'unset' &&
          input.enabled &&
          (input.scoreMode === 'none' ||
            Boolean(input.scoreValue && input.scoreValue > 0)),
        updatedAt: formatDateTime(),
      }
      const nextRules = [...existingRules]
      nextRules[index] = updated
      writeRuleCatalog(nextRules)
      appendAudit(
        '编辑规则',
        previous.ruleCode,
        session.user.name,
        session.user.roleName,
      )
      return updated
    })
  },

  async deleteRule(ruleId: string): Promise<QcRule> {
    const session = requireSession()
    return simulate(() => {
      const existingRules = readRuleCatalog()
      const index = existingRules.findIndex((rule) => rule.id === ruleId)
      if (index < 0) throw new ApiError('NOT_FOUND', '规则不存在')
      const deleted: QcRule = {
        ...existingRules[index],
        enabled: false,
        deletedAt: formatDateTime(),
        deletedBy: session.user.name,
      }
      const nextRules = [...existingRules]
      nextRules[index] = deleted
      writeRuleCatalog(nextRules)
      appendAudit(
        '删除规则',
        deleted.ruleCode,
        session.user.name,
        session.user.roleName,
      )
      return deleted
    })
  },

  async commitRuleImport(
    batches: Array<{
      sourceCategory: string
      sourceFile: string
      candidates: QcRule[]
    }>,
    decisions: Record<string, RuleImportDecision> = {},
  ): Promise<RuleImportCommitResult> {
    const session = requireSession()
    return simulate(() => {
      const importedAt = formatDateTime()
      const nextRules = readRuleCatalog().map((rule) => ({ ...rule }))
      const candidateCount = batches.reduce(
        (sum, batch) => sum + batch.candidates.length,
        0,
      )
      if (candidateCount === 0) {
        throw new ApiError('VALIDATION', '没有可保存的规则变更')
      }
      const created: QcRule[] = []
      const merged: QcRule[] = []
      const replaced: QcRule[] = []
      let skipped = 0

      batches.forEach((batch) => {
        const source = batch.sourceFile.replace(/\.(pdf|docx)$/i, '')
        batch.candidates.forEach((candidate) => {
          const decision = decisions[candidate.id] ?? {
            resolution: 'create',
            targetRuleIds: [],
          }
          if (decision.resolution === 'keep_existing') {
            skipped += 1
            return
          }
          if (candidate.severity !== 'high' && candidate.severity !== 'review') {
            throw new ApiError(
              'VALIDATION',
              `规则“${candidate.dimension || '未识别'}”未设置等级`,
            )
          }

          if (decision.resolution === 'merge') {
            const targetId = decision.targetRuleIds[0]
            const targetIndex = nextRules.findIndex(
              (rule) => rule.id === targetId && !rule.deletedAt,
            )
            if (targetIndex < 0) {
              skipped += 1
              return
            }
            const previous = nextRules[targetIndex]
            const updated: QcRule = {
              ...previous,
              dimension: candidate.dimension.trim(),
              severity: candidate.severity,
              module: candidate.module,
              recordType: candidate.recordType,
              businessEvent:
                candidate.businessEvent ?? previous.businessEvent,
              modifyMode:
                candidate.modifyMode ??
                inferRuleModifyMode(candidate.dimension),
              score: candidate.score,
              scoreMode: candidate.scoreMode,
              scoreValue: candidate.scoreValue,
              scoreUnit: candidate.scoreUnit,
              executor: candidate.executor,
              sourceCategory:
                candidate.sourceCategory?.trim() ||
                batch.sourceCategory.trim(),
              sourceFile: batch.sourceFile,
              enabled:
                candidate.enabled && isRuleScoreConfigured(candidate),
              updatedAt: importedAt,
            }
            nextRules[targetIndex] = updated
            merged.push(updated)
            return
          }

          if (decision.resolution === 'replace') {
            decision.targetRuleIds.forEach((targetRuleId) => {
              const targetIndex = nextRules.findIndex(
                (rule) => rule.id === targetRuleId && !rule.deletedAt,
              )
              if (targetIndex < 0) return
              const target = nextRules[targetIndex]
              nextRules[targetIndex] = {
                ...target,
                enabled: false,
                deletedAt: importedAt,
                deletedBy: session.user.name,
              }
              replaced.push(nextRules[targetIndex])
            })
          }

          const ruleCode = nextManualRuleCode(nextRules)
          const nextRule: QcRule = {
            ...candidate,
            id: `rule-import-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
            ruleCode,
            dimension: candidate.dimension.trim(),
            modifyMode:
              candidate.modifyMode ?? inferRuleModifyMode(candidate.dimension),
            source,
            sourceCategory:
              candidate.sourceCategory?.trim() || batch.sourceCategory.trim(),
            sourceFile: batch.sourceFile,
            importedAt,
            updatedAt: undefined,
            enabled: candidate.enabled && isRuleScoreConfigured(candidate),
            deletedAt: undefined,
            deletedBy: undefined,
          }
          nextRules.unshift(nextRule)
          created.push(nextRule)
        })
      })

      writeRuleCatalog(nextRules)
      if (created.length > 0 || merged.length > 0 || replaced.length > 0) {
        const fileNames = batches
          .filter((batch) => batch.candidates.length > 0)
          .map((batch) => batch.sourceFile)
          .join('、')
        appendAudit(
          '导入规则',
          `${fileNames}（新增${created.length}条、合并${merged.length}条、替换${replaced.length}条）`,
          session.user.name,
          session.user.roleName,
        )
      }
      return { created, merged, replaced, skipped }
    })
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
    const session = requireSession()
    await simulate(() => {
      const reviewedAt = nowText()
      writeRuleFeedback(
        readRuleFeedback().map((record) =>
          record.lsh === lsh &&
          record.roundNo === roundNo
            ? {
                ...record,
                reviewNote: reviewNote.trim(),
                reviewerId: session.user.id,
                reviewer: session.user.name,
                reviewedAt,
              }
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
      return systemUsers.map((user) => ({ ...user, ...(overrides[user.id] ?? {}) }))
    })
  },

  async assignSystemUserRole(userId: string, roleName: string) {
    const session = requireSession()
    return simulate(() => {
      const role = readRoleOverrides().find((item) => item.name === roleName)
      if (!role) {
        throw new ApiError('ROLE_NOT_FOUND', '未找到该角色')
      }
      if (role.status === '停用') {
        throw new ApiError('ROLE_DISABLED', '该角色已停用，不能分配给用户')
      }
      const overrides = readSystemUserOverrides()
      overrides[userId] = { ...overrides[userId], roles: roleName }
      writeSystemUserOverrides(overrides)
      window.dispatchEvent(new Event('qc:users-changed'))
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
      window.dispatchEvent(new Event('qc:users-changed'))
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
        const current = projectPatientForSession(patient, session)
        assertPatientScope(session, current)
        if (current.archiveStatus === 'archived') {
          throw new ApiError('ARCHIVED', '病历已归档，不能保存')
        }
        invalidateRecordContext(lsh)
        return { savedAt: formatDateTime() }
      },
      { failMode: 'conflict' },
    )
  },

  async saveDocumentDraft(lsh: string, _docId: string): Promise<{ savedAt: string }> {
    const session = requireSession()
    return simulate(
      () => {
        const patient = patientVisits.find((item) => item.lsh === lsh)
        if (!patient) throw new ApiError('NOT_FOUND', '病历不存在或未同步')
        const current = projectPatientForSession(patient, session)
        assertPatientScope(session, current)
        if (current.archiveStatus === 'archived') {
          throw new ApiError('ARCHIVED', '病历已归档，不能保存草稿')
        }
        if (current.qcStatus === 'queued' || current.qcStatus === 'running') {
          throw new ApiError('STATE_INVALID', '智能质控运行中，不能保存草稿')
        }
        return { savedAt: formatDateTime() }
      },
      { failMode: 'conflict' },
    )
  },

  async syncDocumentContentToHis(
    lsh: string,
    docId: string,
    options?: {
      baseHisVersion?: number
      idempotencyKey?: string
      content?: Record<string, string>
    },
  ): Promise<{ syncedAt: string; hisVersion: number }> {
    const session = requireSession()
    return simulate(
      () => {
        const patient = patientVisits.find((item) => item.lsh === lsh)
        if (!patient) throw new ApiError('NOT_FOUND', '病历不存在或未同步')
        const current = projectPatientForSession(patient, session)
        assertPatientScope(session, current)
        if (current.archiveStatus === 'archived') {
          throw new ApiError('ARCHIVED', '病历已归档，不能同步 HIS')
        }
        const currentVersion = getHisDocumentVersion(lsh, docId)
        if (
          options?.baseHisVersion != null &&
          options.baseHisVersion !== currentVersion
        ) {
          appendAudit(
            'HIS 文书版本冲突',
            `${lsh}/${docId}`,
            session.user.name,
            session.user.roleName,
          )
          throw new ApiError(
            'HIS_VERSION_CONFLICT',
            'HIS 文书版本已更新，请重新加载后核对',
          )
        }
        const nextVersion = currentVersion + 1
        writeHisDocumentVersion(lsh, docId, nextVersion)
        if (options?.content) {
          const hisContent = readHisDocumentContent()
          hisContent[lsh] = {
            ...(hisContent[lsh] ?? {}),
            [docId]: { ...options.content },
          }
          localStorage.setItem(
            HIS_DOCUMENT_CONTENT_KEY,
            JSON.stringify(hisContent),
          )
        }
        invalidateRecordContext(lsh)
        appendAudit(
          '同步文书内容至 HIS',
          `${lsh}/${docId}${options?.idempotencyKey ? ` · ${options.idempotencyKey}` : ''}`,
          session.user.name,
          session.user.roleName,
        )
        return { syncedAt: formatDateTime(), hisVersion: nextVersion }
      },
      { failMode: 'timeout' },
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
        clearQcResult: true,
        archiveSource: undefined,
        submissionVersion: (current.submissionVersion ?? 1) + 1,
      })
      invalidateRecordContext(lsh)
      appendAudit('电子签名并提交病历', lsh, session.user.name, '医生')
      notifyQcDataChanged()
      return applyDoctorPatientProjection(patient)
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
      if (
        current.qcStatus !== 'done' ||
        current.score == null ||
        current.qcResultSource === 'doctor'
      ) {
        throw new ApiError('STATE_INVALID', '病历完成质控后方可归档')
      }
      const activeRound = applyMessageOverrides(rectificationMessages).some(
        (message) =>
          message.lsh === lsh &&
          ['待整改', '已整改待确认'].includes(message.status),
      )
      if (activeRound) {
        throw new ApiError('STATE_INVALID', '整改或确认中的病历不可归档')
      }
      const latestRound = applyMessageOverrides(rectificationMessages)
        .filter((message) => message.lsh === lsh)
        .sort(
          (a, b) =>
            a.roundNo - b.roundNo || a.feedbackTime.localeCompare(b.feedbackTime),
        )
        .at(-1)
      const archivedAt = nowText()
      const archivedIssues = cloneIssues(
        loadManagementIssuesForPatient(lsh, current),
      )
      writeArchivedQcSnapshot({
        lsh,
        taskId: current.qcResultTaskId ?? `archive-${lsh}`,
        recordVersion: current.qcResultVersion ?? current.submissionVersion ?? 1,
        score: current.score,
        highCount: archivedIssues.filter(
          (issue) => issue.severity === 'high',
        ).length,
        reviewCount: archivedIssues.filter(
          (issue) => issue.severity === 'review',
        ).length,
        latestQcTime: current.latestQcTime,
        archivedAt,
        issues: archivedIssues,
      })
      writePatientOverride(lsh, {
        archiveStatus: 'archived',
        processStatus: '已通过',
        archiveSource:
          current.archiveSource ??
          (latestRound?.status === '确认通过' ? 'review_passed' : 'direct'),
        archiveTime: archivedAt,
        archiveOperator: session.user.name,
      })
      invalidateRecordContext(lsh)
      appendAudit('确认通过病历', lsh, session.user.name, session.user.roleName)
      notifyQcDataChanged()
      return projectPatientForSession(patient, session)
    })
  },

  async confirmPass(lsh: string): Promise<PatientVisit> {
    return this.archivePatient(lsh)
  },
}
