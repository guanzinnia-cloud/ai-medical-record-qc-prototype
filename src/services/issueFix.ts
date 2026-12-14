import type { DocumentNode, QcIssue } from '../types'

export type IssueFixCheck =
  | { canApply: true; value: string }
  | { canApply: false; reason: string }

function normalizeText(value: string) {
  return value.replace(/[\s，。；;、,.!?！？：:]/g, '').trim()
}

function resolveFixMode(issue: QcIssue): QcIssue['fixMode'] {
  if (issue.fixMode) return issue.fixMode
  return issue.modifiable && issue.targetFieldKey && issue.proposedValue
    ? 'replace_field'
    : 'none'
}

export function issueFixCheck(
  issue: QcIssue,
  documents: DocumentNode[],
  issues: QcIssue[],
): IssueFixCheck {
  if (issue.status !== 'open') return { canApply: false, reason: '当前问题已处理' }
  if (!issue.modifiable) return { canApply: false, reason: '当前问题仅提供整改建议' }
  if (resolveFixMode(issue) !== 'replace_field') {
    return { canApply: false, reason: '当前问题不支持自动写入' }
  }
  if (issue.evidenceStatus !== 'available') {
    return { canApply: false, reason: '证据不足，不能自动写入' }
  }
  if (!issue.targetFieldKey) {
    return { canApply: false, reason: '当前问题未绑定可修改字段' }
  }
  const document = documents.find((item) => item.id === issue.docId)
  if (!document) return { canApply: false, reason: '目标文书不存在' }
  if (!document.editable) return { canApply: false, reason: '目标文书不可编辑' }
  const field = document.fields.find((item) => item.key === issue.targetFieldKey)
  if (!field) return { canApply: false, reason: '目标字段不存在' }
  const value = issue.proposedValue?.trim() ?? ''
  if (!value) return { canApply: false, reason: '整改建议未给出可写入内容' }
  if (value.length > 5000) return { canApply: false, reason: '建议内容超出单字段长度限制' }
  if (normalizeText(value) === normalizeText(field.value)) {
    return { canApply: false, reason: '字段内容已与建议一致' }
  }
  const original = normalizeText(issue.original)
  if (original && !normalizeText(field.value).includes(original)) {
    return { canApply: false, reason: '字段原文已变化，请重新质控' }
  }
  const hasConflict = issues.some(
    (other) =>
      other.id !== issue.id &&
      other.status === 'open' &&
      other.docId === issue.docId &&
      other.targetFieldKey === issue.targetFieldKey &&
      resolveFixMode(other) === 'replace_field',
  )
  if (hasConflict) {
    return { canApply: false, reason: '同一字段存在多个修改建议，请逐条确认' }
  }
  return { canApply: true, value }
}
