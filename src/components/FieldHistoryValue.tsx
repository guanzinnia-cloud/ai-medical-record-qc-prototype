import { XCircle } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { FieldModificationHistory } from '../services/fieldModificationHistory'

export function FieldHistoryValue({
  fieldKey,
  label,
  value,
  history,
  highlighted,
}: {
  fieldKey?: string
  label: string
  value: string
  history?: FieldModificationHistory
  highlighted?: 'high' | 'review'
}) {
  const [open, setOpen] = useState(false)
  const [pinned, setPinned] = useState(false)
  const [expandedRound, setExpandedRound] = useState<string | null>(null)
  const [position, setPosition] = useState({
    left: 12,
    top: 12,
    width: 380,
    maxHeight: 360,
  })
  const rowRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const closeTimerRef = useRef<number | null>(null)

  const clearCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
  }

  const positionPopover = (measuredHeight?: number) => {
    const rect = rowRef.current?.getBoundingClientRect()
    if (!rect) return
    const padding = 12
    const gap = 8
    const width = Math.min(400, window.innerWidth - padding * 2)
    const left = Math.max(
      padding,
      Math.min(rect.left, window.innerWidth - width - padding),
    )
    const naturalHeight =
      measuredHeight ?? Math.min(360, window.innerHeight - padding * 2)
    const below = window.innerHeight - rect.bottom - gap - padding
    const above = rect.top - gap - padding
    const placeBelow = below >= naturalHeight || below >= above
    const maxHeight = Math.min(420, Math.max(160, placeBelow ? below : above))
    const top = placeBelow
      ? rect.bottom + gap
      : Math.max(padding, rect.top - gap - Math.min(naturalHeight, maxHeight))
    setPosition({ left, top, width, maxHeight })
  }

  const openPopover = () => {
    clearCloseTimer()
    positionPopover()
    setOpen(true)
  }

  const scheduleClose = () => {
    if (pinned) return
    clearCloseTimer()
    closeTimerRef.current = window.setTimeout(() => setOpen(false), 120)
  }

  useLayoutEffect(() => {
    if (!open) return
    const height = popoverRef.current?.getBoundingClientRect().height
    if (height) positionPopover(height)
  }, [open])

  useEffect(() => {
    if (!open) return
    const onViewportChange = (event: Event) => {
      if (
        event.type === 'scroll' &&
        event.target instanceof Node &&
        popoverRef.current?.contains(event.target)
      ) {
        return
      }
      setPinned(false)
      setOpen(false)
    }
    window.addEventListener('resize', onViewportChange)
    window.addEventListener('scroll', onViewportChange, true)
    return () => {
      window.removeEventListener('resize', onViewportChange)
      window.removeEventListener('scroll', onViewportChange, true)
    }
  }, [open])

  useEffect(() => {
    if (!open || !pinned) return
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Node
      if (
        !triggerRef.current?.contains(target) &&
        !popoverRef.current?.contains(target)
      ) {
        setPinned(false)
        setOpen(false)
      }
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [open, pinned])

  useEffect(
    () => () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current)
      }
    },
    [],
  )

  return (
    <div
      ref={rowRef}
      data-field-key={fieldKey}
      className={`field-row ${
        highlighted ? `field-highlight ${highlighted}` : ''
      }`}
    >
      <label className="field-label">
        {history ? (
          <button
            ref={triggerRef}
            type="button"
            className="field-history-trigger"
            aria-label={`查看${label}字段修改记录`}
            aria-expanded={open}
            aria-haspopup="dialog"
            title="查看字段修改记录"
            onMouseEnter={openPopover}
            onMouseLeave={scheduleClose}
            onFocus={openPopover}
            onBlur={(event) => {
              if (
                !popoverRef.current?.contains(event.relatedTarget as Node)
              ) {
                scheduleClose()
              }
            }}
            onClick={() => {
              if (pinned) {
                setPinned(false)
                setOpen(false)
              } else {
                setPinned(true)
                openPopover()
              }
            }}
          >
            <span className="field-history-dot" />
          </button>
        ) : null}
        <span className="field-label-text">{label}</span>
      </label>
      <div className="field-value">{value}</div>
      {history && open
        ? createPortal(
            <div
              ref={popoverRef}
              className="field-history-popover"
              style={{
                left: position.left,
                top: position.top,
                width: position.width,
                maxHeight: position.maxHeight,
              }}
              role="dialog"
              aria-label={`${label}字段修改记录`}
              onMouseEnter={clearCloseTimer}
              onMouseLeave={scheduleClose}
              onFocusCapture={clearCloseTimer}
              onBlurCapture={(event) => {
                const target = event.relatedTarget as Node | null
                if (
                  !triggerRef.current?.contains(target) &&
                  !popoverRef.current?.contains(target)
                ) {
                  scheduleClose()
                }
              }}
            >
              <div className="field-history-head">
                <div>
                  <strong>字段修改记录</strong>
                  <span>{label}</span>
                </div>
                <button
                  type="button"
                  className="field-history-close"
                  aria-label="关闭字段修改记录"
                  onClick={() => {
                    setPinned(false)
                    setOpen(false)
                  }}
                >
                  <XCircle size={14} />
                </button>
              </div>
              <ol className="field-history-list">
                {history.snapshots.map((snapshot) => {
                  const expanded = expandedRound === snapshot.roundId
                  const isLong =
                    snapshot.before.length > 72 ||
                    snapshot.after.length > 72 ||
                    snapshot.before.includes('\n') ||
                    snapshot.after.includes('\n')
                  return (
                    <li key={snapshot.roundId} className="field-history-item">
                      <div className="field-history-meta">
                        <span className="field-history-version">
                          第 {snapshot.roundNo} 轮
                        </span>
                        {snapshot.time ? <time>{snapshot.time}</time> : null}
                      </div>
                      <div className="field-history-diff">
                        <div className="field-history-diff-row">
                          <span className="field-history-diff-label">本轮修改前</span>
                          <p
                            className={`field-history-value ${
                              isLong && !expanded ? 'is-collapsed' : ''
                            }`}
                          >
                            {snapshot.before || '（空）'}
                          </p>
                        </div>
                        <div className="field-history-diff-row">
                          <span className="field-history-diff-label">本轮提交后</span>
                          <p
                            className={`field-history-value ${
                              isLong && !expanded ? 'is-collapsed' : ''
                            }`}
                          >
                            {snapshot.after || '（空）'}
                          </p>
                        </div>
                      </div>
                      {isLong ? (
                        <button
                          type="button"
                          className="field-history-expand"
                          onClick={() =>
                            setExpandedRound(
                              expanded ? null : snapshot.roundId,
                            )
                          }
                        >
                          {expanded ? '收起' : '展开全文'}
                        </button>
                      ) : null}
                    </li>
                  )
                })}
              </ol>
            </div>,
            document.body,
          )
        : null}
    </div>
  )
}

