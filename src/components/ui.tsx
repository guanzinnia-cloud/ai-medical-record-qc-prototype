import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Inbox,
  LoaderCircle,
  RotateCcw,
  X,
} from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'

export function TablePagination({
  total,
  page,
  pageSize,
  selectedCount,
  leftContent,
  rightContent,
  onPageChange,
  onPageSizeChange,
}: {
  total: number
  page: number
  pageSize: number
  selectedCount?: number
  leftContent?: ReactNode
  rightContent?: ReactNode
  onPageChange: (page: number) => void
  onPageSizeChange: (pageSize: number) => void
}) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  const safePage = Math.min(Math.max(1, page), pageCount)
  const [jumpValue, setJumpValue] = useState(String(safePage))

  useEffect(() => {
    setJumpValue(String(safePage))
  }, [safePage])

  const commitJump = () => {
    const next = Number(jumpValue)
    if (!Number.isFinite(next)) {
      setJumpValue(String(safePage))
      return
    }
    onPageChange(Math.min(pageCount, Math.max(1, Math.trunc(next))))
  }

  return (
    <div className="pagination qc-table-footer">
      {leftContent ?? <span>共 {total} 条</span>}
      {selectedCount != null ? <span>已选 {selectedCount} 条</span> : null}
      <span className="right">
        {rightContent}
        <select
          className="select"
          style={{ width: 92 }}
          value={pageSize}
          onChange={(event) => onPageSizeChange(Number(event.target.value))}
          aria-label="每页条数"
        >
          <option value={10}>10条/页</option>
          <option value={20}>20条/页</option>
          <option value={50}>50条/页</option>
        </select>
        <span className="muted-text">共 {pageCount} 页</span>
        <form
          className="page-jump"
          onSubmit={(event) => {
            event.preventDefault()
            commitJump()
          }}
        >
          <span>前往</span>
          <input
            className="input"
            inputMode="numeric"
            aria-label="跳转页码"
            value={jumpValue}
            onChange={(event) => setJumpValue(event.target.value.replace(/\D/g, ''))}
            onBlur={commitJump}
          />
          <span>页</span>
        </form>
        <button
          className="icon-btn"
          type="button"
          aria-label="上一页"
          disabled={safePage <= 1}
          title={safePage <= 1 ? '已是第一页' : '上一页'}
          onClick={() => onPageChange(Math.max(1, safePage - 1))}
        >
          <ChevronLeft size={14} />
        </button>
        <button
          className="icon-btn"
          type="button"
          aria-label="下一页"
          disabled={safePage >= pageCount}
          title={safePage >= pageCount ? '已是最后一页' : '下一页'}
          onClick={() => onPageChange(Math.min(pageCount, safePage + 1))}
        >
          <ChevronRight size={14} />
        </button>
      </span>
    </div>
  )
}

export function StatusTag({ value }: { value: string }) {
  const className = (() => {
    if (value === '待整改') return 'orange'
    if (value === '待归档') return 'blue'
    if (value === '已整改待确认') return 'blue'
    if (value === '已退回') return 'red'
    if (value.startsWith('已取消')) return 'gray'
    if (['排队中', '质控中'].includes(value)) return 'gray'
    if (value.startsWith('待确认') || value.startsWith('待整改')) return 'orange'
    if (value.startsWith('已归档')) return 'green'
    if (value.startsWith('已提交')) return 'blue'
    if (
      ['已归档', '已通过', '确认通过', '成功', '已质控', '已完成', '已映射', '启用'].includes(
        value,
      )
    ) {
      return 'green'
    }
    if (
      ['高危', '失败', '质控失败', '拒绝', '停用', '未映射'].includes(value)
    ) {
      return 'red'
    }
    if (
      ['需复核', '待处理', '整改中', '运行中', '部分失败'].includes(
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
