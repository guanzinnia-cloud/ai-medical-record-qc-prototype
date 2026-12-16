import type {
  DocumentCategory,
  DocumentNode,
  StandardDocumentTypeCode,
  VisitType,
} from '../types'

export const DOCUMENT_CATEGORY_ORDER: readonly DocumentCategory[] = [
  '病案首页',
  '病历文书',
  '检验',
  '检查',
  '病理',
]

export const DOCUMENT_MODULE_ORDER = [
  '病案首页',
  '入院文书',
  '病程记录',
  '出院文书',
  '门诊文书',
  '门诊手术',
  '门诊麻醉',
  '检验',
  '检查',
  '病理',
] as const

export interface StandardDocumentDefinition {
  code: StandardDocumentTypeCode
  name: string
  visitType: VisitType
  category: DocumentCategory
  module: (typeof DOCUMENT_MODULE_ORDER)[number]
  order: number
}

export const STANDARD_DOCUMENT_DEFINITIONS: readonly StandardDocumentDefinition[] = [
  {
    code: 'outpatient-emergency-record',
    name: '门急诊记录',
    visitType: 'outpatient',
    category: '病历文书',
    module: '门诊文书',
    order: 1,
  },
  {
    code: 'outpatient-first-record',
    name: '门诊初诊记录',
    visitType: 'outpatient',
    category: '病历文书',
    module: '门诊文书',
    order: 2,
  },
  {
    code: 'outpatient-followup-record',
    name: '门诊复诊记录',
    visitType: 'outpatient',
    category: '病历文书',
    module: '门诊文书',
    order: 3,
  },
  {
    code: 'outpatient-surgery-record',
    name: '门诊手术记录',
    visitType: 'outpatient',
    category: '病历文书',
    module: '门诊手术',
    order: 4,
  },
  {
    code: 'outpatient-anesthesia-record',
    name: '门诊麻醉记录',
    visitType: 'outpatient',
    category: '病历文书',
    module: '门诊麻醉',
    order: 5,
  },
  {
    code: 'outpatient-lab-report',
    name: '门诊检验报告',
    visitType: 'outpatient',
    category: '检验',
    module: '检验',
    order: 6,
  },
  {
    code: 'outpatient-exam-report',
    name: '门诊检查报告',
    visitType: 'outpatient',
    category: '检查',
    module: '检查',
    order: 7,
  },
  {
    code: 'outpatient-pathology-report',
    name: '门诊病理报告',
    visitType: 'outpatient',
    category: '病理',
    module: '病理',
    order: 8,
  },
  {
    code: 'inpatient-medical-record-home',
    name: '病案首页',
    visitType: 'inpatient',
    category: '病案首页',
    module: '病案首页',
    order: 9,
  },
  {
    code: 'inpatient-admission-record',
    name: '入院记录',
    visitType: 'inpatient',
    category: '病历文书',
    module: '入院文书',
    order: 10,
  },
  {
    code: 'inpatient-first-course',
    name: '首次病程记录',
    visitType: 'inpatient',
    category: '病历文书',
    module: '病程记录',
    order: 11,
  },
  {
    code: 'inpatient-daily-course',
    name: '日常病程记录',
    visitType: 'inpatient',
    category: '病历文书',
    module: '病程记录',
    order: 12,
  },
  {
    code: 'inpatient-senior-round',
    name: '上级医师查房记录',
    visitType: 'inpatient',
    category: '病历文书',
    module: '病程记录',
    order: 13,
  },
  {
    code: 'inpatient-consultation',
    name: '会诊记录',
    visitType: 'inpatient',
    category: '病历文书',
    module: '病程记录',
    order: 14,
  },
  {
    code: 'inpatient-preop-discussion',
    name: '术前讨论',
    visitType: 'inpatient',
    category: '病历文书',
    module: '病程记录',
    order: 15,
  },
  {
    code: 'inpatient-preop-summary',
    name: '术前小结',
    visitType: 'inpatient',
    category: '病历文书',
    module: '病程记录',
    order: 16,
  },
  {
    code: 'inpatient-surgery-record',
    name: '手术记录',
    visitType: 'inpatient',
    category: '病历文书',
    module: '病程记录',
    order: 17,
  },
  {
    code: 'inpatient-transfer-out',
    name: '转出记录',
    visitType: 'inpatient',
    category: '病历文书',
    module: '病程记录',
    order: 18,
  },
  {
    code: 'inpatient-transfer-in',
    name: '转入记录',
    visitType: 'inpatient',
    category: '病历文书',
    module: '病程记录',
    order: 19,
  },
  {
    code: 'inpatient-discharge-record',
    name: '出院记录',
    visitType: 'inpatient',
    category: '病历文书',
    module: '出院文书',
    order: 20,
  },
  {
    code: 'inpatient-lab-report',
    name: '住院检验报告',
    visitType: 'inpatient',
    category: '检验',
    module: '检验',
    order: 21,
  },
  {
    code: 'inpatient-exam-report',
    name: '住院检查报告',
    visitType: 'inpatient',
    category: '检查',
    module: '检查',
    order: 22,
  },
  {
    code: 'inpatient-pathology-report',
    name: '住院病理报告',
    visitType: 'inpatient',
    category: '病理',
    module: '病理',
    order: 23,
  },
]

const definitionByCode = new Map(
  STANDARD_DOCUMENT_DEFINITIONS.map((item) => [item.code, item]),
)
const definitionByName = new Map(
  STANDARD_DOCUMENT_DEFINITIONS.map((item) => [item.name, item]),
)
const categoryOrder = new Map<DocumentCategory, number>(
  DOCUMENT_CATEGORY_ORDER.map((category, index) => [category, index]),
)
const moduleOrder = new Map<string, number>(
  DOCUMENT_MODULE_ORDER.map((module, index) => [module, index]),
)

export function getStandardDocumentDefinition(
  code?: string,
): StandardDocumentDefinition | undefined {
  return code ? definitionByCode.get(code as StandardDocumentTypeCode) : undefined
}

export function getStandardDocumentDefinitionByName(
  name?: string,
): StandardDocumentDefinition | undefined {
  if (!name) return undefined
  return (
    definitionByName.get(name) ??
    definitionByName.get(name.split(' · ')[0] ?? '')
  )
}

export function getStandardDocumentOrder(name: string) {
  return getStandardDocumentDefinitionByName(name)?.order ?? 999
}

export function formatDocumentInstanceName(
  definition: StandardDocumentDefinition,
  instance: Pick<DocumentNode, 'instanceLabel' | 'recordTime'>,
) {
  return [definition.name, instance.instanceLabel, instance.recordTime]
    .filter(Boolean)
    .join(' · ')
}

export function compareDocumentNodes(left: DocumentNode, right: DocumentNode) {
  const leftDefinition =
    getStandardDocumentDefinition(left.docTypeCode) ??
    getStandardDocumentDefinitionByName(left.name)
  const rightDefinition =
    getStandardDocumentDefinition(right.docTypeCode) ??
    getStandardDocumentDefinitionByName(right.name)
  return (
    (categoryOrder.get(left.category) ?? 99) -
      (categoryOrder.get(right.category) ?? 99) ||
    (moduleOrder.get(left.module) ?? 99) -
      (moduleOrder.get(right.module) ?? 99) ||
    (leftDefinition?.order ?? 999) -
      (rightDefinition?.order ?? 999) ||
    (left.recordTime ?? '').localeCompare(right.recordTime ?? '') ||
    left.name.localeCompare(right.name, 'zh-CN') ||
    left.id.localeCompare(right.id)
  )
}

export function applyDocumentInstanceNames(docs: DocumentNode[]): DocumentNode[] {
  const counts = new Map<string, number>()
  docs.forEach((doc) => {
    if (!doc.docTypeCode) return
    const key = `${doc.contextKind}|${doc.visitKey}|${doc.docTypeCode}`
    counts.set(key, (counts.get(key) ?? 0) + 1)
  })
  return docs.map((doc) => {
    if (!doc.docTypeCode) return doc
    const key = `${doc.contextKind}|${doc.visitKey}|${doc.docTypeCode}`
    if ((counts.get(key) ?? 0) <= 1) return doc
    const definition = getStandardDocumentDefinition(doc.docTypeCode)
    return definition
      ? { ...doc, name: formatDocumentInstanceName(definition, doc) }
      : doc
  })
}

export function sortDocumentNodesByCatalog(docs: DocumentNode[]): DocumentNode[] {
  const current = docs
    .filter((doc) => doc.contextKind === 'current')
    .sort(compareDocumentNodes)
  const historyGroups = new Map<string, DocumentNode[]>()
  docs
    .filter((doc) => doc.contextKind === 'history')
    .forEach((doc) => {
      const group = historyGroups.get(doc.visitKey) ?? []
      group.push(doc)
      historyGroups.set(doc.visitKey, group)
    })
  const history = Array.from(historyGroups.values())
    .sort((left, right) =>
      (right[0]?.visitTime ?? '').localeCompare(left[0]?.visitTime ?? ''),
    )
    .flatMap((group) => group.sort(compareDocumentNodes))
  return applyDocumentInstanceNames([...current, ...history])
}

export function groupHistoryDocumentVisits(docs: DocumentNode[]) {
  return Array.from(
    docs
      .filter((doc) => doc.contextKind === 'history')
      .reduce((groups, doc) => {
        const existing = groups.get(doc.visitKey)
        groups.set(doc.visitKey, {
          key: doc.visitKey,
          visitTime: doc.visitTime ?? '',
          dept: doc.dept ?? '',
          docs: [...(existing?.docs ?? []), doc],
        })
        return groups
      }, new Map<string, { key: string; visitTime: string; dept: string; docs: DocumentNode[] }>()),
  )
    .map(([, group]) => ({
      ...group,
      docs: group.docs.slice().sort(compareDocumentNodes),
    }))
    .sort((left, right) => right.visitTime.localeCompare(left.visitTime))
}
