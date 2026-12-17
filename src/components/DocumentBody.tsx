import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { DocumentField, DocumentNode } from '../types'
import { groupDocumentPages } from '../services/documentCatalog'
import {
  DocumentSection,
  type DocumentSectionCommand,
} from './DocumentSection'

export function DocumentBody({
  document,
  renderField,
  focusFieldKey,
}: {
  document: DocumentNode
  renderField: (field: DocumentField) => ReactNode
  focusFieldKey?: string
}) {
  const pages = useMemo(() => groupDocumentPages(document), [document])
  const multiPage = pages.length > 1
  const sectionCount = pages.reduce(
    (count, page) => count + page.sections.length,
    0,
  )
  const singleSection = pages.length === 1 && sectionCount === 1
  const [activePageNo, setActivePageNo] = useState(1)
  const [showAllPages, setShowAllPages] = useState(false)
  const [sectionCommand, setSectionCommand] = useState<DocumentSectionCommand>()

  useEffect(() => {
    setActivePageNo(1)
    setShowAllPages(false)
    setSectionCommand(undefined)
  }, [document.id])

  useEffect(() => {
    if (!focusFieldKey) return
    const page = pages.find((item) =>
      item.sections.some((section) =>
        section.fields.some((field) => field.key === focusFieldKey),
      ),
    )
    if (!page) return
    setActivePageNo(page.pageNo)
    setShowAllPages(false)
  }, [focusFieldKey, pages])

  const activePage =
    pages.find((page) => page.pageNo === activePageNo) ?? pages[0]
  const pagesToRender =
    multiPage && !showAllPages && activePage ? [activePage] : pages
  const setAllSectionsOpen = (open: boolean) => {
    setSectionCommand((current) => ({
      open,
      tick: (current?.tick ?? 0) + 1,
    }))
  }

  return (
    <>
      {multiPage || sectionCount > 1 ? (
        <div className="doc-view-toolbar">
          {multiPage ? (
            <div className="doc-page-tabs" role="tablist" aria-label="文书页码">
              {pages.map((page) => (
                <button
                  key={page.pageNo}
                  type="button"
                  role="tab"
                  aria-selected={!showAllPages && activePageNo === page.pageNo}
                  className={`doc-page-tab${
                    !showAllPages && activePageNo === page.pageNo ? ' active' : ''
                  }`}
                  onClick={() => {
                    setActivePageNo(page.pageNo)
                    setShowAllPages(false)
                  }}
                >
                  第{page.pageNo}页
                </button>
              ))}
              <button
                type="button"
                className={`doc-page-tab${showAllPages ? ' active' : ''}`}
                aria-pressed={showAllPages}
                onClick={() => setShowAllPages(true)}
              >
                全部页面
              </button>
            </div>
          ) : (
            <span />
          )}
          {sectionCount > 1 ? (
            <div className="doc-section-actions">
              <button
                type="button"
                className="doc-section-action"
                onClick={() => setAllSectionsOpen(true)}
              >
                展开全部
              </button>
              <button
                type="button"
                className="doc-section-action"
                onClick={() => setAllSectionsOpen(false)}
              >
                收起全部
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
      {pagesToRender.map((page) => (
        <div
          key={`${document.id}-${page.pageNo}`}
          className={
            multiPage && showAllPages
              ? 'doc-page-block'
              : undefined
          }
        >
          {multiPage && showAllPages ? (
            <div className="doc-page-heading">第{page.pageNo}页</div>
          ) : null}
          {page.sections.map((section) => {
            const fieldGrid =
              section.fields.length > 0 ? (
                <div
                  className="field-grid"
                  style={{ gridTemplateColumns: '1fr' }}
                >
                  {section.fields.map((field) => (
                    <Fragment key={field.key}>{renderField(field)}</Fragment>
                  ))}
                </div>
              ) : null
            if (singleSection) {
              return (
                <section
                  key={`${page.pageNo}-${section.order}`}
                  className="doc-section doc-section-plain"
                >
                  <div className="doc-section-body">{fieldGrid}</div>
                </section>
              )
            }
            return (
              <DocumentSection
                key={`${page.pageNo}-${section.order}`}
                sectionName={section.name}
                command={sectionCommand}
              >
                {fieldGrid}
              </DocumentSection>
            )
          })}
        </div>
      ))}
    </>
  )
}
