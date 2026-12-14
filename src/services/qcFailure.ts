import type { QcFailureReasonCode } from '../types'

type FailureLike = {
  status: string
  cancelReason?: string
  failureReasonCode?: QcFailureReasonCode
}

const labels: Record<QcFailureReasonCode, string> = {
  timeout: '服务超时',
  model_error: '模型调用失败',
  data_unsynced: '病历数据未同步',
  version_changed: '病历版本已变化',
  cancelled: '任务已取消',
  permission_denied: '权限不足',
  other: '其他',
}

function inferFailureReason(text: string): QcFailureReasonCode {
  if (/超时|timeout/i.test(text)) return 'timeout'
  if (/模型|model|llm/i.test(text)) return 'model_error'
  if (/未同步|同步失败|同步异常/i.test(text)) return 'data_unsynced'
  if (/版本/.test(text)) return 'version_changed'
  if (/取消/.test(text)) return 'cancelled'
  if (/权限|forbidden/i.test(text)) return 'permission_denied'
  return 'other'
}

export function qcFailureReason(record: FailureLike): {
  code: QcFailureReasonCode
  label: string
  detail?: string
} | null {
  if (record.status !== 'failed') return null
  const detail = record.cancelReason?.trim() || undefined
  const code = record.failureReasonCode ?? inferFailureReason(detail ?? '')
  return { code, label: labels[code], detail }
}
