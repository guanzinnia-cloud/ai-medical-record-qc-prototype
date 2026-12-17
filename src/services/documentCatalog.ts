import documentCatalogV2 from '../mocks/documentCatalogV2.json'
import type {
  DocumentCategory,
  DocumentField,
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
  '门诊病历',
  '入院记录',
  '病程记录',
  '出院与死亡记录',
  '手术麻醉与操作',
  '知情同意与告知',
  '日间/专科病历',
  '检验报告',
  '医学影像报告',
  '病理诊断报告',
] as const

export interface StandardDocumentFieldDefinition {
  id: string
  label: string
  order: number
  itemType: string
  signature: boolean
}

export interface StandardDocumentSectionDefinition {
  order: number
  name: string
  fields: StandardDocumentFieldDefinition[]
}

export interface StandardDocumentDefinition {
  code: StandardDocumentTypeCode
  name: string
  role: '门诊接诊医师' | '住院医师'
  visitType: VisitType
  category: DocumentCategory
  group: (typeof DOCUMENT_MODULE_ORDER)[number]
  order: number
  sourceSystem: 'EMR' | 'LIS' | 'PACS' | '病理系统' | 'HIS'
  nodeType: DocumentNode['nodeType']
  displayMode: DocumentNode['displayMode']
  primaryDisplay: string
  parseMode: string
  pageMode: string
  editable: boolean
  localDraft: boolean
  syncHis: boolean
  writeback: boolean
  signatureQc: boolean
  qcContext: boolean
  issueTarget: boolean
  oneClickFix: boolean
  historyReadonly: boolean
  signMode: string
  sections: StandardDocumentSectionDefinition[]
}

export const STANDARD_DOCUMENT_DEFINITIONS = (
  documentCatalogV2 as unknown as ReadonlyArray<
    Omit<StandardDocumentDefinition, 'code'> & { id: string }
  >
).map(({ id, ...definition }) => ({ ...definition, code: id }))

const definitionByCode = new Map(
  STANDARD_DOCUMENT_DEFINITIONS.map((item) => [item.code, item]),
)
const definitionByName = new Map(
  STANDARD_DOCUMENT_DEFINITIONS.map((item) => [item.name, item]),
)
const categoryOrder = new Map<DocumentCategory, number>(
  DOCUMENT_CATEGORY_ORDER.map((category, index) => [category, index]),
)

export function getStandardDocumentDefinition(
  code?: string,
): StandardDocumentDefinition | undefined {
  return code ? definitionByCode.get(code) : undefined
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

export function getDocumentDisplayName(name: string) {
  return name.replace(/(?:（[^（）]*）)+$/g, '').trim() || name
}

export function getStandardDocumentOrder(name: string) {
  return getStandardDocumentDefinitionByName(name)?.order ?? 999
}

export function getDefinitionsForVisitType(visitType: VisitType) {
  return STANDARD_DOCUMENT_DEFINITIONS.filter(
    (definition) => definition.visitType === visitType,
  ).sort((left, right) => left.order - right.order)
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
    (leftDefinition?.order ?? 999) - (rightDefinition?.order ?? 999) ||
    (left.recordTime ?? '').localeCompare(right.recordTime ?? '') ||
    left.name.localeCompare(right.name, 'zh-CN') ||
    left.id.localeCompare(right.id)
  )
}

export function groupDocumentModules(docs: DocumentNode[]) {
  return Array.from(
    new Set(
      docs
        .slice()
        .sort(compareDocumentNodes)
        .map((doc) => doc.module),
    ),
  )
}

export function groupDocumentFields(fields: DocumentField[]) {
  return Array.from(
    fields
      .reduce((sections, field) => {
        const order = field.sectionOrder ?? 1
        const name = field.sectionName ?? '正文'
        const current = sections.get(order) ?? {
          order,
          name,
          fields: [] as DocumentField[],
        }
        current.fields.push(field)
        sections.set(order, current)
        return sections
      }, new Map<number, { order: number; name: string; fields: DocumentField[] }>())
      .values(),
  ).sort((left, right) => left.order - right.order)
}

export interface DocumentPageGroup {
  pageNo: number
  sections: ReturnType<typeof groupDocumentFields>
}

export function isPagedDocument(
  document: Pick<DocumentNode, 'pageMode'>,
) {
  return (
    document.pageMode?.startsWith('固定多页') ||
    document.pageMode?.startsWith('可续页')
  )
}

export function groupDocumentPages(
  document: Pick<DocumentNode, 'fields' | 'pageMode'>,
): DocumentPageGroup[] {
  const sections = groupDocumentFields(document.fields)
  if (!isPagedDocument(document)) {
    return [{ pageNo: 1, sections }]
  }
  if (document.pageMode?.startsWith('固定多页')) {
    const appendixIndex = sections.findIndex((section) =>
      section.name.includes('附页'),
    )
    if (appendixIndex > 0) {
      return [
        { pageNo: 1, sections: sections.slice(0, appendixIndex) },
        { pageNo: 2, sections: sections.slice(appendixIndex) },
      ]
    }
  }
  return [{ pageNo: 1, sections }]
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
