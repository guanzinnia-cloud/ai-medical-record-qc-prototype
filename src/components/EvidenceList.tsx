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

function historyContextLabel(item: FieldSourceReference) {
  const time = item.visitTime ?? ''
  return [time, item.visitKey].filter(Boolean).join(' · ')
}

function orderFieldSources(items: FieldSourceReference[]): FieldSourceReference[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort((left, right) => {
      const leftDirectory = left.item.contextKind === 'history' ? 1 : 0
      const rightDirectory = right.item.contextKind === 'history' ? 1 : 0
      if (leftDirectory !== rightDirectory) return leftDirectory - rightDirectory
      if (leftDirectory === 1) {
        const visitOrder = (right.item.visitTime ?? '').localeCompare(
          left.item.visitTime ?? '',
        )
        if (visitOrder !== 0) return visitOrder
      }
      return (
        documentOrderIndex(left.item.sourceName) -
          documentOrderIndex(right.item.sourceName) ||
        left.index - right.index
      )
    })
    .map(({ item }) => item)
}

function evidenceText(item: EvidenceItem) {
  return 'text' in item ? item.text : item.quoteText
}

export function FieldEvidenceList({ items }: { items: FieldSourceReference[] }) {
  return (
    <div className="evidence-list evidence-list-flat">
      {orderFieldSources(items).map((item, index) => {
        const fieldName = item.sourcePath.split(' / ').at(-1) ?? item.sourceName
        return (
          <div className="evidence-item evidence-item-flat" key={item.id}>
            <span className="evidence-index">{index + 1}</span>
            <div className="evidence-flat-main">
              {item.contextKind === 'history' ? (
                <div className="evidence-context">
                  <span className="tag teal">历史资料</span>
                  <span>{historyContextLabel(item)}</span>
                </div>
              ) : null}
              <div className="evidence-source">
                <strong>
                  {item.sourceName} · {fieldName}
                </strong>
              </div>
              <p>{item.quoteText}</p>
            </div>
          </div>
        )
      })}
    </div>
  )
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
                    <span className="evidence-index">{entry.no}</span>
                    <div className="evidence-flat-main">
                      <div className="evidence-source">
                        <strong>{entry.fieldName}</strong>
                      </div>
                      <p>{evidenceText(entry.item)}</p>
                    </div>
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
