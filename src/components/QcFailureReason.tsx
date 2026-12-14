import { qcFailureReason } from '../services/qcFailure'
import type { QcFailureReasonCode } from '../types'

export function QcFailureReasonTag({
  record,
}: {
  record: {
    status: string
    cancelReason?: string
    failureReasonCode?: QcFailureReasonCode
  }
}) {
  const reason = qcFailureReason(record)
  if (!reason) return <span className="muted-text">-</span>
  return (
    <span className="tag red" title={reason.detail ?? reason.label}>
      {reason.label}
    </span>
  )
}
