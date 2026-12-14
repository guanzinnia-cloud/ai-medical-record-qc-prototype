import type { QcTask } from '../types'

const statusLabels: Record<QcTask['status'], string> = {
  queued: '排队中',
  running: '运行中',
  done: '已完成',
  failed: '失败',
  cancelled: '已取消',
}

export function qcTaskDisplayLabel(
  task: Pick<QcTask, 'status' | 'cancelReasonCode'>,
) {
  if (task.status !== 'cancelled') return statusLabels[task.status]
  if (task.cancelReasonCode === 'manual_cancel') return '已取消 · 手动取消'
  if (task.cancelReasonCode === 'doctor_unlock') return '已取消 · 医生解锁'
  if (task.cancelReasonCode === 'service_timeout') return '已取消 · 自动取消'
  return '已取消 · 其他原因'
}

export function canRetryQcTask(
  task: Pick<QcTask, 'status' | 'cancelReasonCode'>,
) {
  if (task.status === 'failed') return true
  return task.status === 'cancelled' && task.cancelReasonCode === 'manual_cancel'
}
