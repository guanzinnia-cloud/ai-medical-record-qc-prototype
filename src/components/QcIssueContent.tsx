import { BookOpen } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { QcIssue, QcRule } from '../types'

export function issueDimension(issue: QcIssue, rule?: QcRule) {
  return rule?.dimension ?? issue.title
}

export function issueDeduction(rule?: QcRule) {
  const match = rule?.score?.match(/(\d+(?:\.\d+)?)/)
  return match ? `扣${match[1]}分` : ''
}

export function hasAdditionalIssueEvidence(issue: QcIssue) {
  const items = issue.evidence.filter((item) => item.directory !== '规则依据')
  if (items.length === 0) return false
  if (items.length > 1) return true
  const normalize = (value: string) =>
    value.replace(/[\s，。；：、,.;:!?！？"'“”‘’（）()]/g, '').trim()
  const evidenceText = normalize(items[0].text)
  const originalText = normalize(issue.original)
  if (!evidenceText || !originalText) return true
  return !(
    evidenceText === originalText ||
    evidenceText.includes(originalText) ||
    originalText.includes(evidenceText)
  )
}

function IssueOriginal({ text }: { text: string }) {
  const textRef = useRef<HTMLSpanElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [canExpand, setCanExpand] = useState(false)

  useEffect(() => {
    if (expanded) return
    const element = textRef.current
    if (!element) return
    const measure = () => {
      setCanExpand(element.scrollHeight > element.clientHeight + 1)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [expanded, text])

  return (
    <div className="issue-copy issue-original">
      <strong style={{ color: 'var(--text)' }}>原文：</strong>
      <span
        ref={textRef}
        className={`issue-original-text${expanded ? ' expanded' : ''}`}
      >
        {text}
      </span>
      {canExpand || expanded ? (
        <button
          className="issue-inline-toggle"
          type="button"
          onClick={() => setExpanded((current) => !current)}
        >
          {expanded ? '收起' : '展开'}
        </button>
      ) : null}
    </div>
  )
}

export function QcIssueContent({
  issue,
  rule,
  onEvidence,
  showEvidence,
  leading,
  children,
  actions,
}: {
  issue: QcIssue
  rule?: QcRule
  onEvidence?: () => void
  showEvidence?: boolean
  leading?: ReactNode
  children?: ReactNode
  actions?: ReactNode
}) {
  const evidenceVisible = showEvidence ?? hasAdditionalIssueEvidence(issue)
  const deduction = issueDeduction(rule)

  return (
    <>
      <div className="issue-title">
        {leading}
        <span className={`tag ${issue.severity === 'high' ? 'red' : 'orange'}`}>
          {issue.severity === 'high' ? '高危' : '需复核'}
        </span>
        <span className="issue-title-text">{issueDimension(issue, rule)}</span>
        {deduction ? <span className="issue-score">{deduction}</span> : null}
      </div>
      <div className="issue-location-row">
        <span className="issue-location">
          <em>问题位置</em>
          {issue.location}
        </span>
        {evidenceVisible && onEvidence ? (
          <button className="btn sm" type="button" onClick={onEvidence}>
            <BookOpen size={12} />
            查看依据
          </button>
        ) : null}
      </div>
      {issue.aiExplanation ? (
        <div className="issue-copy">
          <strong style={{ color: 'var(--text)' }}>AI判断说明：</strong>
          {issue.aiExplanation}
        </div>
      ) : null}
      {issue.original ? <IssueOriginal text={issue.original} /> : null}
      {issue.suggestion ? (
        <div className="issue-copy">
          <strong style={{ color: 'var(--text)' }}>AI整改建议：</strong>
          {issue.suggestion}
        </div>
      ) : null}
      {children}
      {actions ? <div className="issue-actions">{actions}</div> : null}
    </>
  )
}
