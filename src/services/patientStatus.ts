import type { PatientVisit, RectificationMessage } from '../types'

export type DoctorMainStatus =
  | '未提交'
  | '已提交'
  | '待整改'
  | '待复核'
  | '复核通过'
  | '已退回'
  | '已归档'
export type DoctorStatusLabel =
  | '未提交'
  | '已提交'
  | '待整改'
  | '已整改待复核'
  | '复核通过'
  | '已退回'
  | '已归档'

type DoctorStatusPatient = Pick<PatientVisit, 'submitStatus' | 'archiveStatus'>
type DoctorStatusRound = Pick<RectificationMessage, 'status' | 'roundNo'>

/**
 * 医生端主状态只由提交、整改和归档动作决定，质控执行状态不参与计算。
 */
export function doctorStatusLabel(
  patient: DoctorStatusPatient,
  latestRound?: DoctorStatusRound | null,
): DoctorStatusLabel {
  if (patient.archiveStatus === 'archived' && patient.submitStatus === 'submitted') {
    return '已归档'
  }
  if (latestRound?.status === '待整改') {
    return '待整改'
  }
  if (latestRound?.status === '已整改待复核') return '已整改待复核'
  if (latestRound?.status === '复核通过') return '复核通过'
  if (latestRound?.status === '已退回') return '已退回'
  if (patient.submitStatus === 'unsubmitted') return '未提交'
  return '已提交'
}

export function resolveDoctorMainStatus(
  patient: DoctorStatusPatient,
  latestRound?: DoctorStatusRound | null,
): DoctorMainStatus {
  const label = doctorStatusLabel(patient, latestRound)
  if (label === '已整改待复核') {
    return '待复核'
  }
  return label
}

export function rectificationStatusLabel(status: RectificationMessage['status']): string {
  return status
}

export function canRerunManagementQc(
  patient: PatientVisit,
  latestRound?: RectificationMessage | null,
): boolean {
  if (
    patient.submitStatus !== 'submitted' ||
    patient.archiveStatus === 'archived' ||
    patient.qcStatus === 'queued' ||
    patient.qcStatus === 'running'
  ) {
    return false
  }
  if (!latestRound) return true
  return !['待整改', '复核通过'].includes(latestRound.status)
}

export function canRunDoctorQc(
  patient: PatientVisit,
  latestRound?: RectificationMessage | null,
): boolean {
  if (patient.archiveStatus === 'archived') return false
  if (patient.qcStatus === 'queued' || patient.qcStatus === 'running') return false
  return !(
    latestRound &&
    ['待整改', '已整改待复核', '复核通过'].includes(latestRound.status)
  )
}

export function canArchiveManagementRecord(
  patient: PatientVisit,
  latestRound?: RectificationMessage | null,
): boolean {
  if (
    patient.submitStatus !== 'submitted' ||
    patient.archiveStatus === 'archived' ||
    patient.qcStatus !== 'done'
  ) {
    return false
  }
  return !(
    latestRound &&
    ['待整改', '已整改待复核'].includes(latestRound.status)
  )
}

export function rectificationRoundIntro(
  message: Pick<
    RectificationMessage,
    'lsh' | 'roundNo' | 'sourceRoundId' | 'note' | 'feedbackTime'
  >,
  rounds: RectificationMessage[],
): { label: '质控反馈' | '复核意见'; text: string; time: string } {
  if (message.roundNo === 1 || !message.sourceRoundId) {
    return {
      label: '质控反馈',
      text: message.note,
      time: message.feedbackTime,
    }
  }
  const sourceRound =
    rounds.find(
      (round) =>
        round.lsh === message.lsh && round.roundId === message.sourceRoundId,
    ) ??
    rounds.find(
      (round) => round.lsh === message.lsh && round.roundNo === message.roundNo - 1,
    )
  return {
    label: '复核意见',
    text:
      sourceRound?.reviewNote?.trim() ||
      sourceRound?.note.trim() ||
      message.note.trim(),
    time:
      sourceRound?.reviewTime ??
      sourceRound?.feedbackTime ??
      message.feedbackTime,
  }
}

export type IssueActionState = {
  status: 'fixed'
  at: string
  roundNo: number
}

export function latestIssueAction(
  rounds: RectificationMessage[],
  issueId: string,
): IssueActionState | null {
  const ordered = rounds
    .slice()
    .sort((a, b) => b.roundNo - a.roundNo || b.feedbackTime.localeCompare(a.feedbackTime))
  for (const round of ordered) {
    const state = round.issueStates?.[issueId]
    if (state) return { ...state, roundNo: round.roundNo }
  }
  return null
}

export function rectificationRoundStatusLabel(
  message: Pick<RectificationMessage, 'status'>,
): string {
  return message.status
}

export function countMarkedIssues(
  message: Pick<RectificationMessage, 'issueIds' | 'markedIssueIds'>,
): number {
  const marked = new Set(message.markedIssueIds ?? [])
  if (marked.size === 0) return 0
  if (!message.issueIds?.length) return marked.size
  return message.issueIds.filter((issueId) => marked.has(issueId)).length
}
