import { EmptyState } from '../../components/ui'

export interface P1ReservedPageProps {
  title: string
}

export function P1ReservedPage({ title }: P1ReservedPageProps) {
  return (
    <div className="page-stack">
      <section className="panel">
        <EmptyState title={title} />
      </section>
    </div>
  )
}
