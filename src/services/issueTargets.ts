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

const LEGACY_FIELD_LABELS: Record<string, string[]> = {
  chief_complaint: ['主诉'],
  present_illness: ['现病史', '病史'],
  past_history: ['既往史'],
  allergy_history: ['药物过敏史', '药物过敏', '过敏史'],
  tcm_four_diagnosis: ['中医望闻切诊', '中医四诊'],
  treatment_principle: ['诊疗计划', '治则治法', '诊疗意见'],
  prescription: ['诊疗计划', '出院医嘱', '诊疗意见'],
  admission_date: ['入院时间', '入院日期'],
  birth_place: ['出生地'],
  occupation: ['职业', '工作单位及地址'],
  marital: ['婚姻', '婚况'],
  ethnicity: ['民族'],
  blood_type: ['血型', 'ABO血型'],
  drug_allergy: ['药物过敏', '药物过敏史', '过敏史'],
  pathology_diagnosis: ['病理诊断'],
  condition_change: ['日常病程记录的内容', '病情变化', '病程记录'],
  lab_review: ['辅助检查', '辅助检查结果'],
  course_summary: ['诊疗经过', '日常病程记录的内容'],
  discharge_advice: ['出院医嘱', '诊疗意见'],
  initial_diagnosis: ['初步诊断', '诊断'],
  tcm_diagnosis: ['中医诊断', '诊断'],
  treatment_plan: ['诊疗计划', '处理意见', '诊疗意见'],
}

function legacyDocumentCode(docId: string, documents: DocumentNode[]) {
  if (docId.endsWith('-doc-outpatient-first')) return 'OP-CZ'
  if (docId.endsWith('-doc-outpatient-followup')) return 'OP-JL'
  if (docId.endsWith('-doc-outpatient-visit')) return 'OP-JZ'
  if (docId.endsWith('-doc-admission')) return 'IP-ADM'
  if (docId.endsWith('-doc-first-course')) return 'IP-SCBC'
  if (docId.endsWith('-doc-daily-course')) return 'IP-RCBC'
  if (docId.endsWith('-doc-senior-round')) return 'IP-CFJL'
  if (docId.endsWith('-doc-consult')) return 'IP-HZJL'
  if (
    docId.endsWith('-doc-preop-discussion') ||
    docId.endsWith('-doc-preop-summary')
  ) {
    return 'IP-SQXJTL'
  }
  if (docId.endsWith('-doc-surgery')) return 'IP-SSJL'
  if (
    docId.endsWith('-doc-transfer-out') ||
    docId.endsWith('-doc-transfer-in')
  ) {
    return 'IP-ZKJL'
  }
  if (docId.endsWith('-doc-discharge')) return 'IP-CYJL'
  const outpatient = documents.some(
    (document) =>
      document.contextKind === 'current' &&
      document.docTypeCode?.startsWith('OP-'),
  )
  if (docId.endsWith('-home')) return outpatient ? 'OP-HOME' : 'IP-HOME'
  if (docId.endsWith('-report-lab')) return outpatient ? 'OP-LAB' : 'IP-LAB'
  if (docId.endsWith('-report-exam')) return outpatient ? 'OP-IMG' : 'IP-IMG'
  if (docId.endsWith('-report-pathology')) {
    return outpatient ? 'OP-PATH' : 'IP-PATH'
  }
  return undefined
}

function resolveTargetDocument(
  target: QcIssueTarget,
  issue: QcIssue,
  documents: DocumentNode[],
) {
  if (!target.docId) return undefined
  const direct = documents.find((document) => document.id === target.docId)
  if (direct) return direct
  const code = legacyDocumentCode(target.docId, documents)
  if (!code) return undefined
  return documents.find(
    (document) =>
      document.contextKind === 'current' &&
      document.docTypeCode === code,
  )
}

function findTargetField(
  target: QcIssueTarget,
  issue: QcIssue,
  document: DocumentNode | undefined,
  documents: DocumentNode[],
) {
  if (document) {
    const direct = target.fieldKey
      ? document.fields.find((field) => field.key === target.fieldKey)
      : undefined
    if (direct) return { document, field: direct }
  }
  const candidates =
    (target.fieldKey && LEGACY_FIELD_LABELS[target.fieldKey]) ||
    (target.fieldLabel ? [target.fieldLabel] : [])
  if (candidates.length === 0) return { document, field: undefined }
  const exact = (doc: DocumentNode) =>
    doc.fields.find(
      (field) =>
        !field.signature &&
        candidates.some((label) => field.label === label),
    )
  const partial = (doc: DocumentNode) =>
    doc.fields.find(
      (field) =>
        !field.signature &&
        candidates.some((label) => field.label.includes(label)),
    )
  if (document) {
    const field = exact(document) ?? partial(document)
    if (field) return { document, field }
  }
  const currentDocuments = documents.filter(
    (item) => item.contextKind === 'current',
  )
  for (const label of candidates) {
    for (const candidateDocument of currentDocuments) {
      const field = candidateDocument.fields.find(
        (item) => !item.signature && item.label === label,
      )
      if (field) return { document: candidateDocument, field }
    }
  }
  for (const label of candidates) {
    for (const candidateDocument of currentDocuments) {
      const field = candidateDocument.fields.find(
        (item) => !item.signature && item.label.includes(label),
      )
      if (field) return { document: candidateDocument, field }
    }
  }
  return { document, field: undefined }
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
    const initialDocument = resolveTargetDocument(target, issue, documents)
    const { document, field } = findTargetField(
      target,
      issue,
      initialDocument,
      documents,
    )
    const resolved: QcIssueTarget = {
      ...target,
      docId: document?.id ?? target.docId,
      docName:
        document?.name ??
        target.docName ??
        (target.docId === issue.docId ? issue.docName : undefined),
      fieldKey: field?.key ?? target.fieldKey,
      fieldLabel:
        field?.label ??
        target.fieldLabel ??
        (target.fieldKey === issue.targetFieldKey
          ? issue.targetFieldLabel
          : undefined),
      sectionName: field?.sectionName ?? target.sectionName,
      editable: Boolean(
        document?.editable &&
          document.contextKind === 'current' &&
          field &&
          !field.signature,
      ),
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
