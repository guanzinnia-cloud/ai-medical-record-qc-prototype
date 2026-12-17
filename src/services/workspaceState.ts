export type DoctorQueueKey =
  | 'pendingSubmit'
  | 'rectification'
  | 'submitted'

export type QcQueueKey =
  | 'pending'
  | 'issues'
  | 'rectify'
  | 'archiveReady'
  | 'archived'

export type QcVisitType = 'outpatient' | 'inpatient'

export interface QueueStateSnapshot {
  params: Record<string, string>
  scrollTop: number
}

const queueState = new Map<string, QueueStateSnapshot>()

export const DOCTOR_QUEUES: DoctorQueueKey[] = [
  'pendingSubmit',
  'rectification',
  'submitted',
]

export const QC_QUEUES: QcQueueKey[] = [
  'rectify',
  'pending',
  'archiveReady',
  'archived',
]

export const doctorQueueLabels: Record<DoctorQueueKey, string> = {
  pendingSubmit: '待提交',
  rectification: '整改与反馈',
  submitted: '已提交',
}

export const qcQueueLabels: Record<QcQueueKey, string> = {
  pending: '质控处理',
  issues: '问题明细',
  rectify: '整改与复核',
  archiveReady: '待归档',
  archived: '已归档',
}

export function normalizeDoctorQueue(value: string | null): DoctorQueueKey {
  if (
    value === 'pendingSubmit' ||
    value === 'rectification' ||
    value === 'submitted' ||
    value === 'archiveReady' ||
    value === 'archived'
  ) {
    return value === 'archiveReady' || value === 'archived'
      ? 'submitted'
      : value
  }
  return 'pendingSubmit'
}

export function normalizeQcQueue(value: string | null): QcQueueKey {
  if (
    value === 'pending' ||
    value === 'issues' ||
    value === 'rectify' ||
    value === 'archiveReady' ||
    value === 'archived'
  ) {
    return value
  }
  return 'pending'
}

export function inferQcVisitType(lsh: string): QcVisitType {
  return lsh.startsWith('MZ') ? 'outpatient' : 'inpatient'
}

export function doctorQueuePath(
  queue: DoctorQueueKey,
  focusLsh?: string,
): string {
  const params = new URLSearchParams({ tab: queue })
  if (focusLsh) params.set('focusLsh', focusLsh)
  return `/doctor/patients?${params.toString()}`
}

export function qcQueuePath(
  type: QcVisitType,
  queue: QcQueueKey,
  options?: { sub?: 'pending' | 'review'; focusLsh?: string; view?: 'issues' },
): string {
  const params = new URLSearchParams({ tab: queue })
  if (queue === 'rectify' && options?.sub) {
    params.set('sub', options.sub)
  }
  if (queue === 'archiveReady' && options?.view === 'issues') {
    params.set('view', 'issues')
  }
  if (options?.focusLsh) params.set('focusLsh', options.focusLsh)
  return `/qc/${type}?${params.toString()}`
}

export function queueStateKey(
  userId: string,
  scope: string,
  queue: string,
): string {
  return `${userId}:${scope}:${queue}`
}

export function readQueueState(key: string): QueueStateSnapshot | undefined {
  return queueState.get(key)
}

export function writeQueueState(
  key: string,
  snapshot: {
    params?: Record<string, string>
    scrollTop?: number
  },
) {
  const current = queueState.get(key) ?? { params: {}, scrollTop: 0 }
  queueState.set(key, {
    params: snapshot.params ?? current.params,
    scrollTop: snapshot.scrollTop ?? current.scrollTop,
  })
}

export function writeQueueScroll(key: string, scrollTop: number) {
  const current = queueState.get(key) ?? { params: {}, scrollTop: 0 }
  queueState.set(key, { ...current, scrollTop })
}

export const CLOSE_WORKSPACE_DETAIL_EVENT = 'workspace:close-detail'

export function closeWorkspaceDetail(key: string) {
  window.dispatchEvent(
    new CustomEvent(CLOSE_WORKSPACE_DETAIL_EVENT, { detail: { key } }),
  )
}
