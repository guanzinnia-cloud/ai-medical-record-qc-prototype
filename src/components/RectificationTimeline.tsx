import { ChevronDown, ChevronRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { RectificationMessage } from '../types'
import {
  rectificationRoundIntro,
  rectificationRoundStatusLabel,
} from '../services/patientStatus'
import { StatusTag } from './ui'

export function RectificationTimeline({
  rounds,
  currentRoundId,
}: {
  rounds: RectificationMessage[]
  currentRoundId?: string
}) {
  const ordered = rounds
    .slice()
    .sort((a, b) => a.roundNo - b.roundNo || a.feedbackTime.localeCompare(b.feedbackTime))
  const currentId = currentRoundId ?? ordered[ordered.length - 1]?.roundId
  const [expanded, setExpanded] = useState<Set<string>>(
    () => new Set(currentId ? [currentId] : []),
  )

  useEffect(() => {
    if (!currentId) return
    setExpanded((current) => new Set(current).add(currentId))
  }, [currentId, rounds.length])

  if (ordered.length === 0) return null

  return (
    <div className="rectification-history rectification-timeline">
      {ordered.map((round) => {
        const isCurrent = round.roundId === currentId
        const isFirst = round.roundNo === 1 || !round.sourceRoundId
        const intro = rectificationRoundIntro(round, ordered)
        const hasNextRound = ordered.some(
          (item) => item.sourceRoundId === round.roundId,
        )
        const initiatedAt = isFirst
          ? round.feedbackTime
          : intro.time
        const isExpanded = expanded.has(round.roundId)
        const toggle = () =>
          setExpanded((current) => {
            const next = new Set(current)
            if (next.has(round.roundId)) next.delete(round.roundId)
            else next.add(round.roundId)
            return next
          })
        return (
          <section
            key={round.roundId}
            className={`rectification-history-card${isCurrent ? ' is-current' : ''}`}
            aria-current={isCurrent ? 'step' : undefined}
          >
            <header>
              <button
                className="rectification-round-toggle"
                type="button"
                aria-expanded={isExpanded}
                onClick={toggle}
              >
                {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                <span className="rectification-round-title">
                  <strong>第 {round.roundNo} 轮</strong>
                  {isCurrent ? <span className="tag">当前轮次</span> : null}
                </span>
              </button>
              <StatusTag value={rectificationRoundStatusLabel(round)} />
              <time title={isFirst ? '本轮发起时间' : '上一轮复核退回时间'}>
                {initiatedAt}
              </time>
            </header>
            {isExpanded ? (
              <>
                {intro.text ? (
                  <div className="rectification-history-row">
                    <span>{isFirst ? '质控反馈' : '复核意见'}</span>
                    <p>{intro.text}</p>
                  </div>
                ) : null}
                {round.doctorNote ? (
                  <div className="rectification-history-row">
                    <span>医生整改说明</span>
                    <p>{round.doctorNote}</p>
                    <time>{round.doctorSubmitTime ?? '-'}</time>
                  </div>
                ) : null}
                {round.reviewNote && !hasNextRound ? (
                  <div className="rectification-history-row">
                    <span>复核意见</span>
                    <p>{round.reviewNote}</p>
                    <time>{round.reviewTime ?? '-'}</time>
                  </div>
                ) : null}
              </>
            ) : null}
          </section>
        )
      })}
    </div>
  )
}
