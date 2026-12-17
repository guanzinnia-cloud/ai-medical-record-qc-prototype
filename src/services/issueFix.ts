import type { DocumentNode, QcIssue, QcRule } from '../types'
import { resolveIssueTargets } from './issueTargets'

export type IssueFixCheck =
  | { canApply: true; value: string }
  | { canApply: false; reason: string }

function normalizeText(value: string) {
  return value.replace(/[\s，。；;、,.!?！？：:]/g, '').trim()
}

function normalizeFieldValue(value: string) {
  return value.replace(/\r\n/g, '\n').trim()
}

function resolveFixMode(
  issue: QcIssue,
  documents: DocumentNode[],
): QcIssue['fixMode'] {
  if (issue.fixMode) return issue.fixMode
  return issue.modifiable &&
    primaryIssueTarget(issue, documents).fieldKey &&
    issue.proposedValue
    ? 'replace_field'
    : 'none'
}

function primaryIssueTarget(issue: QcIssue, documents: DocumentNode[]) {
  const target = resolveIssueTargets(issue, documents).find((item) => item.docId)
  return {
    docId: target?.docId ?? issue.docId,
    fieldKey: target?.fieldKey ?? issue.targetFieldKey,
  }
}

export function issueSourceFieldChanged(
  issue: QcIssue,
  documents: DocumentNode[],
): boolean {
  const target = primaryIssueTarget(issue, documents)
  const document = documents.find((item) => item.id === target.docId)
  if (!document || !target.fieldKey) return false
  const field = document.fields.find((item) => item.key === target.fieldKey)
  if (!field) return false
  if (issue.sourceFieldValue !== undefined) {
    return normalizeFieldValue(field.value) !== normalizeFieldValue(issue.sourceFieldValue)
  }
  const original = normalizeText(issue.original)
  return Boolean(original) && !normalizeText(field.value).includes(original)
}

export function issueFixCheck(
  issue: QcIssue,
  documents: DocumentNode[],
  _issues: QcIssue[],
  rule?: QcRule,
): IssueFixCheck {
  if (issue.status === 'fixed') {
    return { canApply: false, reason: '当前问题已一键修改' }
  }
  if (!issue.modifiable) return { canApply: false, reason: '当前问题仅提供整改建议' }
  if (resolveFixMode(issue, documents) !== 'replace_field') {
    return { canApply: false, reason: '当前问题不支持自动写入' }
  }
  if (!rule) {
    return { canApply: false, reason: '未找到规则配置，不能自动写入' }
  }
  if (rule.modifyMode !== 'one_click') {
    return { canApply: false, reason: '当前规则仅支持整改建议' }
  }
  if (issue.evidenceStatus !== 'available') {
    return { canApply: false, reason: '证据不足，不能自动写入' }
  }
  const target = primaryIssueTarget(issue, documents)
  if (!target.fieldKey) {
    return { canApply: false, reason: '当前问题未绑定可修改字段' }
  }
  const document = documents.find((item) => item.id === target.docId)
  if (!document) return { canApply: false, reason: '目标文书不存在' }
  if (!document.editable || document.contextKind !== 'current') {
    return { canApply: false, reason: '目标文书不可编辑' }
  }
  const field = document.fields.find((item) => item.key === target.fieldKey)
  if (!field) return { canApply: false, reason: '目标字段不存在' }
  if (field.signature) {
    return { canApply: false, reason: '签名区由 HIS 签署，不能在本系统修改' }
  }
  const value = issue.proposedValue?.trim() ?? ''
  if (!value) return { canApply: false, reason: '整改建议未给出可写入内容' }
  if (value.length > 5000) return { canApply: false, reason: '建议内容超出单字段长度限制' }
  if (normalizeText(value) === normalizeText(field.value)) {
    return { canApply: false, reason: '字段内容已与建议一致' }
  }
  return { canApply: true, value }
}
