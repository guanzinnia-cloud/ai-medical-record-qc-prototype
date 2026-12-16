import type {
  DocumentNode,
  IssueTargetScope,
  QcEvidence,
  QcIssue,
  QcIssueTarget,
} from '../types'

export const ISSUE_TARGET_SCOPE_LABELS: Record<IssueTargetScope, string> = {
  field: '字段级',
  document: '文书级',
  cross_document: '跨文书',
  visit: '整份病历',
}

function targetKey(target: QcIssueTarget) {
  return `${target.docId ?? ''}|${target.fieldKey ?? ''}`
}

export function inferIssueTargetScope(
  targets: QcIssueTarget[],
  explicit?: IssueTargetScope,
): IssueTargetScope {
  if (explicit) return explicit
  const documentIds = new Set(
    targets.map((target) => target.docId).filter(Boolean),
  )
  if (documentIds.size > 1) return 'cross_document'
  if (targets.length > 1) return 'document'
  if (targets.some((target) => Boolean(target.fieldKey))) return 'field'
  if (documentIds.size === 1) return 'document'
  return 'visit'
}

export function ensureIssueTargetMetadata(issue: QcIssue): QcIssue {
  const targets =
    issue.targets && issue.targets.length > 0
      ? issue.targets.map((target) => ({ ...target }))
      : issue.docId
        ? [
            {
              docId: issue.docId,
              docName: issue.docName,
              fieldKey: issue.targetFieldKey,
              fieldLabel: issue.targetFieldLabel,
            },
          ]
        : []
  return {
    ...issue,
    targets,
    targetScope: inferIssueTargetScope(targets, issue.targetScope),
  }
}

export function resolveIssueTargets(
  issue: QcIssue,
  documents: DocumentNode[] = [],
): QcIssueTarget[] {
  const normalized = ensureIssueTargetMetadata(issue).targets ?? []
  const unique = new Map<string, QcIssueTarget>()
  normalized.forEach((target) => {
    const document = target.docId
      ? documents.find((item) => item.id === target.docId)
      : undefined
    const field = target.fieldKey
      ? document?.fields.find((item) => item.key === target.fieldKey)
      : undefined
    const resolved: QcIssueTarget = {
      ...target,
      docName:
        document?.name ??
        target.docName ??
        (target.docId === issue.docId ? issue.docName : undefined),
      fieldLabel:
        field?.label ??
        target.fieldLabel ??
        (target.fieldKey === issue.targetFieldKey
          ? issue.targetFieldLabel
          : undefined),
      editable: document?.editable ?? target.editable,
    }
    unique.set(targetKey(resolved), resolved)
  })
  return Array.from(unique.values())
}

export function getIssueTargetScope(
  issue: QcIssue,
  targets = ensureIssueTargetMetadata(issue).targets ?? [],
) {
  return inferIssueTargetScope(targets, issue.targetScope)
}

export function formatIssueTarget(target: QcIssueTarget) {
  return [target.docName, target.fieldLabel ?? target.fieldKey]
    .filter(Boolean)
    .join(' · ')
}

export function getIssueTargetText(
  issue: QcIssue,
  documents: DocumentNode[] = [],
) {
  const targets = resolveIssueTargets(issue, documents)
  if (targets.length === 0) {
    return issue.targetScope === 'visit' ? '整份病历' : issue.location
  }
  return targets.map(formatIssueTarget).join('；')
}

export function getIssueTargetDocumentIds(
  issue: QcIssue,
  documents: DocumentNode[] = [],
) {
  return Array.from(
    new Set(
      resolveIssueTargets(issue, documents)
        .map((target) => target.docId)
        .filter((docId): docId is string => Boolean(docId)),
    ),
  )
}

export function getIssueNavigationTarget(
  issue: QcIssue,
  documents: DocumentNode[],
) {
  const target = resolveIssueTargets(issue, documents).find((item) => {
    if (!item.docId) return false
    return documents.some((document) => document.id === item.docId)
  })
  if (!target?.docId) return null
  const document = documents.find((item) => item.id === target.docId)
  if (!document) return null
  const fieldKey =
    target.fieldKey &&
    document.fields.some((field) => field.key === target.fieldKey)
      ? target.fieldKey
      : undefined
  return {
    docId: document.id,
    fieldKey,
    severity: issue.severity,
  }
}

function evidenceIsReadonly(item: QcEvidence) {
  if (item.readonly !== undefined) return item.readonly
  return (
    item.directory === '历史资料' ||
    item.category === '检验' ||
    item.category === '检查' ||
    item.category === '病理'
  )
}

export function formatEvidenceSource(item: QcEvidence) {
  const documentName = item.sourceDocumentName
  const fieldName = item.sourceFieldLabel
  const parts =
    documentName || fieldName
      ? [documentName, fieldName]
      : [item.type, item.sourceName]
  const label = Array.from(
    new Set(parts.map((part) => part?.trim()).filter(Boolean)),
  ).join(' · ')
  return evidenceIsReadonly(item) ? `${label}（只读）` : label
}

export function getIssueEvidenceSources(issue: QcIssue) {
  return Array.from(new Set(issue.evidence.map(formatEvidenceSource))).filter(
    Boolean,
  )
}
