import { ChevronDown, ChevronRight } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'

export interface DocumentSectionCommand {
  open: boolean
  tick: number
}

export function DocumentSection({
  sectionName,
  children,
  command,
}: {
  sectionName: string
  children: ReactNode
  command?: DocumentSectionCommand
}) {
  const [open, setOpen] = useState(true)

  useEffect(() => {
    if (!command) return
    setOpen(command.open)
  }, [command])

  return (
    <section className={`doc-section${open ? ' open' : ''}`}>
      <button
        type="button"
        className="doc-section-toggle"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        <span>{sectionName}</span>
      </button>
      {open ? <div className="doc-section-body">{children}</div> : null}
    </section>
  )
}
