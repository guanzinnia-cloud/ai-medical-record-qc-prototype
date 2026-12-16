import type { QcTask } from '../types'

const statusLabels: Record<QcTask['status'], string> = {
  queued: '排队中',
  running: '运行中',
  done: '已完成',
  failed: '失败',
  cancelled: '已取消',
}

export function qcTaskDisplayLabel(
  task: Pick<QcTask, 'status'>,
) {
  return statusLabels[task.status]
}

export function canRetryQcTask(
  task: Pick<QcTask, 'status' | 'cancelReasonCode'>,
) {
  if (task.status === 'failed') return true
  return task.status === 'cancelled' && task.cancelReasonCode === 'manual_cancel'
}
