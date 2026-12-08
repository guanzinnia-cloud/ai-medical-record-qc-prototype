import {
  AlertCircle,
  CheckCircle2,
  Inbox,
  LoaderCircle,
  RotateCcw,
  X,
} from 'lucide-react'
import type { ReactNode } from 'react'

export function StatusTag({ value }: { value: string }) {
  const className = (() => {
    if (value === '待整改') return 'orange'
    if (value === '待归档') return 'teal'
    if (value === '已整改待复核') return 'blue'
    if (value === '已申诉待复核') return 'teal'
    if (value.startsWith('待复核') || value.startsWith('待整改')) return 'orange'
    if (value.startsWith('已归档')) return 'green'
    if (value.startsWith('已提交')) return 'blue'
    if (['已归档', '复核通过', '成功', '已质控', '已完成', '已映射', '启用'].includes(value)) {
      return 'green'
    }
    if (
      ['高危', '失败', '质控失败', '拒绝', '停用', '未映射', '已取消'].includes(value)
    ) {
      return 'red'
    }
    if (
      ['需复核', '待处理', '已处理待整改', '整改中', '运行中', '排队中', '质控中', '部分失败'].includes(
        value,
      )
    ) {
      return 'orange'
    }
    if (
      ['已提交', '已提交待质控', '已质控', '已完成', '已开启'].includes(
        value,
      )
    ) {
      return 'blue'
    }
    return ''
  })()
  return <span className={`tag ${className}`}>{value}</span>
}

export function LoadingState({ label = '正在加载' }: { label?: string }) {
  return (
    <div className="empty-state">
      <LoaderCircle size={22} className="spin-icon" />
      <span>{label}</span>
    </div>
  )
}

export function EmptyState({
  title = '暂无数据',
  description,
  action,
}: {
  title?: string
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="empty-state">
      <Inbox size={24} />
      <strong>{title}</strong>
      {description ? <span>{description}</span> : null}
      {action}
    </div>
  )
}

export function ErrorState({
  title = '加载失败',
  description,
  onRetry,
}: {
  title?: string
  description?: string
  onRetry?: () => void
}) {
  return (
    <div className="empty-state">
      <AlertCircle size={24} color="var(--danger)" />
      <strong>{title}</strong>
      {description ? <span>{description}</span> : null}
      {onRetry ? (
        <button className="btn sm" type="button" onClick={onRetry}>
          <RotateCcw size={13} />
          重试
        </button>
      ) : null}
    </div>
  )
}

export function SuccessState({
  title,
  description,
  action,
}: {
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="empty-state">
      <CheckCircle2 size={24} color="var(--success)" />
      <strong>{title}</strong>
      {description ? <span>{description}</span> : null}
      {action}
    </div>
  )
}

export function ConfirmDialog({
  open,
  title,
  children,
  confirmText = '确认',
  onConfirm,
  onCancel,
  danger = false,
}: {
  open: boolean
  title: string
  children: ReactNode
  confirmText?: string
  onConfirm: () => void
  onCancel: () => void
  danger?: boolean
}) {
  if (!open) return null
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onCancel}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="modal-head">{title}</div>
        <div className="modal-body">{children}</div>
        <div className="modal-foot">
          <button className="btn" type="button" onClick={onCancel}>
            取消
          </button>
          <button
            className={`btn ${danger ? 'danger' : 'primary'}`}
            type="button"
            onClick={onConfirm}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  )
}

export function Modal({
  open,
  title,
  children,
  onClose,
  footer,
  className = '',
}: {
  open: boolean
  title: string
  children: ReactNode
  onClose: () => void
  footer?: ReactNode
  className?: string
}) {
  if (!open) return null
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <div
        className={`modal ${className}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="modal-head" style={{ display: 'flex', alignItems: 'center' }}>
          <span>{title}</span>
          <button
            className="icon-btn"
            type="button"
            style={{ marginLeft: 'auto', border: 0 }}
            onClick={onClose}
            aria-label="关闭"
          >
            <X size={15} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer ? <div className="modal-foot">{footer}</div> : null}
      </div>
    </div>
  )
}

export function Drawer({
  open,
  title,
  children,
  onClose,
}: {
  open: boolean
  title: string
  children: ReactNode
  onClose: () => void
}) {
  if (!open) return null
  return (
    <div className="drawer-backdrop" role="presentation" onMouseDown={onClose}>
      <aside
        className="drawer"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="drawer-head">
          <strong>{title}</strong>
          <button className="icon-btn" type="button" onClick={onClose} aria-label="关闭">
            <X size={15} />
          </button>
        </div>
        <div className="drawer-body">{children}</div>
      </aside>
    </div>
  )
}
