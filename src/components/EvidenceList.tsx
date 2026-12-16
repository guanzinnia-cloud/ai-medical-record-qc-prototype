import { useEffect, useRef } from 'react'
import { getStandardDocumentOrder } from '../services/documentCatalog'
import type { QcEvidence } from '../types'

const DIRECTORY_ORDER = ['本次记录', '历史资料'] as const

type EvidenceItem = QcEvidence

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
  if (item.sourceDocumentName) return item.sourceDocumentName
  if (item.type && looksLikeDocument(item.type)) return item.type
  return fallbackDocName || item.sourceName
}

function resolveFieldName(item: EvidenceItem) {
  if (item.sourceFieldLabel) return item.sourceFieldLabel
  if (item.type && !looksLikeDocument(item.type)) return item.type
  return item.sourceName
}

function documentOrderIndex(name: string) {
  return getStandardDocumentOrder(name)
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
  return item.text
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
