import { BookOpen } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { resolveRuleScore } from '../services/ruleScoring'
import {
  ISSUE_TARGET_SCOPE_LABELS,
  getIssueEvidenceSources,
  getIssueTargetScope,
  getIssueTargetText,
} from '../services/issueTargets'
import type { DocumentNode, QcIssue, QcRule } from '../types'

export function issueDimension(issue: QcIssue, rule?: QcRule) {
  return rule?.dimension ?? issue.title
}

export function issueDeduction(issue: QcIssue, rule?: QcRule) {
  if (issue.scoreMode === 'none' || issue.scoreMode === 'unset') {
    return '未计分'
  }
  if (issue.deduction != null && issue.deduction > 0) {
    return `扣${issue.deduction}分`
  }
  if (rule) {
    const resolved = resolveRuleScore(rule)
    if (
      (resolved.mode === 'fixed' || resolved.mode === 'per_unit') &&
      resolved.value &&
      resolved.value > 0
    ) {
      const quantity =
        resolved.mode === 'per_unit' ? Math.max(1, issue.scoreQuantity ?? 1) : 1
      return `扣${resolved.value * quantity}分`
    }
  }
  return '未计分'
}

export function hasAdditionalIssueEvidence(issue: QcIssue) {
  return issue.evidence.length > 0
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
  documents,
  onEvidence,
  showEvidence,
  leading,
  children,
  actions,
}: {
  issue: QcIssue
  rule?: QcRule
  documents?: DocumentNode[]
  onEvidence?: () => void
  showEvidence?: boolean
  leading?: ReactNode
  children?: ReactNode
  actions?: ReactNode
}) {
  const evidenceVisible = showEvidence ?? hasAdditionalIssueEvidence(issue)
  const deduction = issueDeduction(issue, rule)
  const targetScope = getIssueTargetScope(issue)
  const targetText = getIssueTargetText(issue, documents)
  const evidenceSources = getIssueEvidenceSources(issue)
  const evidenceSummary =
    evidenceSources.length > 2
      ? `${evidenceSources.slice(0, 2).join('；')}等 ${evidenceSources.length} 处`
      : evidenceSources.join('；')

  return (
    <>
      <div className="issue-title">
        {leading}
        <span className={`tag ${issue.severity === 'high' ? 'red' : 'orange'}`}>
          {issue.severity === 'high' ? '高危' : '需复核'}
        </span>
        <span className="issue-title-text">{issueDimension(issue, rule)}</span>
        <span
          className={`issue-score${deduction === '未计分' ? ' unscored' : ''}`}
        >
          {deduction}
        </span>
      </div>
      <div className="issue-location-row">
        <span className="issue-location">
          <span className="issue-target-line">
            <em>问题位置</em>
            <span className="issue-scope">
              {ISSUE_TARGET_SCOPE_LABELS[targetScope]}
            </span>
            <span>{targetText}</span>
          </span>
          {evidenceSummary ? (
            <span className="issue-evidence-summary">
              <em>证据来源</em>
              {evidenceSummary}
            </span>
          ) : null}
        </span>
        {evidenceVisible && onEvidence ? (
          <button
            className="btn sm"
            data-ann="qc-issue-evidence"
            type="button"
            onClick={onEvidence}
          >
            <BookOpen size={12} />
            查看依据
          </button>
        ) : null}
      </div>
      {issue.aiExplanation ? (
        <div className="issue-copy">
          <strong style={{ color: 'var(--text)' }}>判断说明：</strong>
          {issue.aiExplanation}
        </div>
      ) : null}
      {issue.original ? <IssueOriginal text={issue.original} /> : null}
      {issue.suggestion ? (
        <div className="issue-copy">
          <strong style={{ color: 'var(--text)' }}>整改建议：</strong>
          {issue.suggestion}
        </div>
      ) : null}
      {children}
      {actions ? (
        <div className="issue-actions" data-ann="qc-issue-actions">
          {actions}
        </div>
      ) : null}
    </>
  )
}
