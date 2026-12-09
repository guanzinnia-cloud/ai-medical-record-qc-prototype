import { useEffect, useRef } from 'react'
import type { FieldSourceReference, QcEvidence } from '../types'

const DIRECTORY_ORDER = ['本次记录', '历史资料'] as const

const DOCUMENT_ORDER = [
  '病案首页',
  '入院病历（大病历）',
  '入院记录',
  '首次病程记录',
  '日常病程记录',
  '上级医师查房记录',
  '会诊记录',
  '术前讨论/术前小结',
  '手术记录',
  '阶段小结',
  '转科记录',
  '出院记录',
  '门急诊记录',
  '门诊初诊记录',
  '门诊复诊记录',
  '门诊手术记录',
  '门诊麻醉记录',
  '入院检验报告',
  '血常规报告',
  '检验报告',
  '胸部 CT',
  '腹部超声报告',
  '心电图报告',
  '检查报告',
  '病理检查报告',
  '生命体征记录',
]

type EvidenceItem = QcEvidence | FieldSourceReference

export interface OrderedEvidence {
  item: EvidenceItem
  no: number
  docName: string
  fieldName: string
}

function looksLikeDocument(type: string) {
  return /记录|报告|病案首页|CT|超声|心电图|检验/.test(type)
}

function resolveDocumentName(item: EvidenceItem, fallbackDocName?: string) {
  if ('text' in item) {
    if (item.type && looksLikeDocument(item.type)) return item.type
    return fallbackDocName || item.sourceName
  }
  return item.sourceName
}

function resolveFieldName(item: EvidenceItem) {
  if ('text' in item) {
    if (item.type && !looksLikeDocument(item.type)) return item.type
    return item.sourceName
  }
  return item.sourcePath.split(' / ').at(-1) || item.relation
}

function documentOrderIndex(name: string) {
  const index = DOCUMENT_ORDER.indexOf(name)
  return index === -1 ? DOCUMENT_ORDER.length : index
}

export function orderEvidence(
  items: EvidenceItem[],
  fallbackDocName?: string,
): OrderedEvidence[] {
  return items
    .map((item, index) => ({
      item,
      index,
      docName: resolveDocumentName(item, fallbackDocName),
      fieldName: resolveFieldName(item),
    }))
    .sort(
      (left, right) =>
        documentOrderIndex(left.docName) - documentOrderIndex(right.docName) ||
        left.index - right.index,
    )
    .map(({ item, docName, fieldName }, index) => ({
      item,
      no: index + 1,
      docName,
      fieldName,
    }))
}

function evidenceText(item: EvidenceItem) {
  return 'text' in item ? item.text : item.quoteText
}

export function EvidenceList({
  items,
  fallbackDocName,
  highlightIndex,
}: {
  items: EvidenceItem[]
  fallbackDocName?: string
  highlightIndex?: number
}) {
  const ordered = orderEvidence(items, fallbackDocName)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (highlightIndex == null) return
    rootRef.current
      ?.querySelector<HTMLElement>(`[data-evidence-no="${highlightIndex + 1}"]`)
      ?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [highlightIndex])

  return (
    <div className="evidence-list" ref={rootRef}>
      {DIRECTORY_ORDER.map((directory) => {
        const sectionItems = ordered.filter(
          (entry) => entry.item.directory === directory,
        )
        if (sectionItems.length === 0) return null
        const documentGroups = Array.from(
          sectionItems.reduce((groups, entry) => {
            const current = groups.get(entry.docName) ?? []
            groups.set(entry.docName, [...current, entry])
            return groups
          }, new Map<string, OrderedEvidence[]>()),
        )
        return (
          <section className="evidence-group" key={directory}>
            <h4>{directory}</h4>
            {documentGroups.map(([docName, entries]) => (
              <div className="evidence-type-group" key={`${directory}-${docName}`}>
                <h5>{docName}</h5>
                {entries.map((entry) => (
                  <div
                    className={`evidence-item ${
                      highlightIndex === entry.no - 1 ? 'evidence-highlight' : ''
                    }`}
                    data-evidence-no={entry.no}
                    key={entry.item.id}
                  >
                    <div className="evidence-source">
                      <strong>{entry.fieldName}</strong>
                      <span className="tag blue">依据 {entry.no}</span>
                    </div>
                    <p>{evidenceText(entry.item)}</p>
                  </div>
                ))}
              </div>
            ))}
          </section>
        )
      })}
    </div>
  )
}
