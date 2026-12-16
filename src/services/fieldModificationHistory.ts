import type {
  DocumentNode,
  QcIssue,
  RectificationMessage,
} from '../types'
import { ensureIssueTargetMetadata } from './issueTargets'

export interface FieldRoundModification {
  roundId: string
  roundNo: number
  time: string
  before: string
  after: string
}

export interface FieldModificationHistory {
  lsh: string
  docId: string
  fieldKey: string
  snapshots: FieldRoundModification[]
}

type FieldModificationHistoryMap = Record<string, FieldModificationHistory>
type RoundFieldBaselineMap = Record<
  string,
  { time: string; values: Record<string, string> }
>

const FIELD_HISTORY_KEY = 'qc_field_round_snapshots_v1'
const ROUND_BASELINE_KEY = 'qc_round_field_baseline_v2'

export const FIELD_HISTORY_CHANGED_EVENT = 'qc:field-history-changed'

function fieldHistoryKey(lsh: string, docId: string, fieldKey: string) {
  return `${lsh}::${docId}::${fieldKey}`
}

function roundBaselineKey(lsh: string, roundId: string) {
  return `${lsh}::${roundId}`
}

function docFieldKey(docId: string, fieldKey: string) {
  return `${docId}::${fieldKey}`
}

function readHistoryMap(): FieldModificationHistoryMap {
  try {
    return JSON.parse(
      localStorage.getItem(FIELD_HISTORY_KEY) ?? '{}',
    ) as FieldModificationHistoryMap
  } catch {
    return {}
  }
}

function writeHistoryMap(map: FieldModificationHistoryMap) {
  localStorage.setItem(FIELD_HISTORY_KEY, JSON.stringify(map))
  window.dispatchEvent(new Event(FIELD_HISTORY_CHANGED_EVENT))
}

function readBaselineMap(): RoundFieldBaselineMap {
  try {
    return JSON.parse(
      localStorage.getItem(ROUND_BASELINE_KEY) ?? '{}',
    ) as RoundFieldBaselineMap
  } catch {
    return {}
  }
}

function writeBaselineMap(map: RoundFieldBaselineMap) {
  localStorage.setItem(ROUND_BASELINE_KEY, JSON.stringify(map))
}

function currentClockText() {
  return new Date().toLocaleTimeString('zh-CN', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function getFieldModificationHistory(
  lsh: string,
  docId: string,
  fieldKey: string,
): FieldModificationHistory | undefined {
  const history = readHistoryMap()[fieldHistoryKey(lsh, docId, fieldKey)]
  if (!history || history.snapshots.length === 0) return undefined
  return {
    ...history,
    snapshots: [...history.snapshots].sort(
      (a, b) => b.roundNo - a.roundNo || b.time.localeCompare(a.time),
    ),
  }
}

export function ensureRoundFieldBaselines(
  lsh: string,
  roundId: string,
  documents: DocumentNode[],
  time = '',
) {
  if (!lsh || !roundId || documents.length === 0) return
  const map = readBaselineMap()
  const key = roundBaselineKey(lsh, roundId)
  if (map[key]) return
  const values: Record<string, string> = {}
  documents.forEach((doc) => {
    doc.fields.forEach((field) => {
      values[docFieldKey(doc.id, field.key)] = field.value
    })
  })
  map[key] = { time, values }
  writeBaselineMap(map)
}

export function recordRoundFieldChanges(input: {
  lsh: string
  roundId: string
  roundNo: number
  documents: DocumentNode[]
  time?: string
}) {
  const baseline = readBaselineMap()[roundBaselineKey(input.lsh, input.roundId)]
  if (!baseline) return
  const historyMap = readHistoryMap()
  const submittedAt = input.time || currentClockText()
  let changed = false

  input.documents.forEach((doc) => {
    doc.fields.forEach((field) => {
      const original = baseline.values[docFieldKey(doc.id, field.key)]
      if (original === undefined) return
      const profileKey = fieldHistoryKey(input.lsh, doc.id, field.key)
      const existing = historyMap[profileKey]
      const remaining = (existing?.snapshots ?? []).filter(
        (snapshot) => snapshot.roundId !== input.roundId,
      )
      if (original === field.value) {
        if (remaining.length !== (existing?.snapshots.length ?? 0)) {
          changed = true
          if (remaining.length === 0) {
            delete historyMap[profileKey]
          } else {
            historyMap[profileKey] = {
              lsh: input.lsh,
              docId: doc.id,
              fieldKey: field.key,
              snapshots: remaining.sort(
                (a, b) =>
                  b.roundNo - a.roundNo || b.time.localeCompare(a.time),
              ),
            }
          }
        }
        return
      }
      const snapshots = [
        ...remaining,
        {
          roundId: input.roundId,
          roundNo: input.roundNo,
          time: submittedAt,
          before: original,
          after: field.value,
        },
      ].sort(
        (a, b) => b.roundNo - a.roundNo || b.time.localeCompare(a.time),
      )
      historyMap[profileKey] = {
        lsh: input.lsh,
        docId: doc.id,
        fieldKey: field.key,
        snapshots,
      }
      changed = true
    })
  })

  if (changed) writeHistoryMap(historyMap)
}

function shortenFieldValue(value: string, ratio = 0.6) {
  const normalized = value.replace(/\s+/g, ' ').trim()
  if (!normalized) return ''
  if (normalized.length <= 6) return `${normalized}（已补充）`
  const target = Math.max(2, Math.floor(normalized.length * ratio))
  const head = normalized.slice(0, target)
  const boundary = Math.max(
    head.lastIndexOf('。'),
    head.lastIndexOf('，'),
    head.lastIndexOf('；'),
    head.lastIndexOf('.'),
  )
  const cut =
    boundary >= Math.floor(target * 0.45) ? boundary + 1 : target
  let shortened = normalized.slice(0, cut).replace(/[，；,;]$/, '。')
  if (!/[。！？.!?]$/.test(shortened)) shortened += '。'
  return shortened === normalized
    ? `${normalized.slice(0, Math.max(1, target))}。`
    : shortened
}

function roundSnapshotTime(round: RectificationMessage) {
  const raw =
    round.doctorSubmitTime ?? round.reviewTime ?? round.feedbackTime ?? ''
  return raw.match(/\b(\d{2}:\d{2})/)?.[1] ?? '09:00'
}

/**
 * The prototype starts with pre-existing multi-round messages that were not
 * created through the interactive submit flow. Fill missing display history
 * for those rounds without overwriting snapshots produced by real submits.
 */
export function ensurePrototypeFieldHistory(input: {
  lsh: string
  documents: DocumentNode[]
  rounds: RectificationMessage[]
  issues?: QcIssue[]
}) {
  const orderedRounds = input.rounds
    .filter((round) => round.lsh === input.lsh)
    .slice()
    .sort(
      (a, b) =>
        a.roundNo - b.roundNo ||
        a.feedbackTime.localeCompare(b.feedbackTime),
    )
  // Fixture rounds pre-date the interactive submit flow. Rounds created by
  // recordRoundFieldChanges already contain the exact changed-round history,
  // so only seeded rounds may use the odd-round demo pattern.
  const isFixtureRound = (round: RectificationMessage) =>
    round.roundId.startsWith('demo-round-') ||
    /^round-\d+$/.test(round.roundId)
  const changedRounds = orderedRounds.filter(
    (round) => isFixtureRound(round) && round.roundNo % 2 === 1,
  )
  if (changedRounds.length < 2) return

  const fieldByKey = new Map<
    string,
    { docId: string; fieldKey: string; value: string }
  >()
  input.documents.forEach((doc) => {
    doc.fields.forEach((field) => {
      if (field.value.trim().length < 6) return
      fieldByKey.set(docFieldKey(doc.id, field.key), {
        docId: doc.id,
        fieldKey: field.key,
        value: field.value,
      })
    })
  })
  if (fieldByKey.size === 0) return

  const historyMap = readHistoryMap()
  const existingForLsh = new Map(
    Object.entries(historyMap)
      .filter(([, history]) => history.lsh === input.lsh)
      .map(([key, history]) => [key, history]),
  )
  const targetKeys = new Set(
    (input.issues ?? [])
      .filter((issue) => issue.lsh === input.lsh)
      .flatMap((issue) => ensureIssueTargetMetadata(issue).targets ?? [])
      .filter(
        (target): target is { docId: string; fieldKey: string } =>
          Boolean(target.docId && target.fieldKey),
      )
      .map((target) => docFieldKey(target.docId, target.fieldKey)),
  )
  const candidateKeys = new Set(existingForLsh.keys())
  if (candidateKeys.size === 0) {
    Array.from(fieldByKey.keys()).forEach((key) => {
      if (targetKeys.has(key) && candidateKeys.size < 3) candidateKeys.add(key)
    })
    if (candidateKeys.size === 0) {
      Array.from(fieldByKey.keys()).slice(0, 2).forEach((key) => {
        candidateKeys.add(key)
      })
    }
  }

  let changed = false
  candidateKeys.forEach((key) => {
    const field = fieldByKey.get(key)
    if (!field) return
    const profileKey = fieldHistoryKey(input.lsh, field.docId, field.fieldKey)
    const existing = historyMap[profileKey]?.snapshots ?? []
    const existingRoundNos = new Set(existing.map((item) => item.roundNo))
    let nextSnapshots = [...existing]
    let touched = false

    if (existing.length === 0) {
      const levels = changedRounds.map((_, index) =>
        index === changedRounds.length - 1
          ? field.value
          : shortenFieldValue(
              field.value,
              (index + 1) / changedRounds.length,
            ),
      )
      nextSnapshots = changedRounds.map((round, index) => ({
        roundId: round.roundId,
        roundNo: round.roundNo,
        time: roundSnapshotTime(round),
        before:
          index === 0
            ? shortenFieldValue(levels[index], 0.72)
            : levels[index - 1],
        after: levels[index],
      }))
      touched = true
    } else {
      const orderedExisting = existing
        .slice()
        .sort((a, b) => a.roundNo - b.roundNo)
      let previousState = ''
      for (const round of changedRounds) {
        if (existingRoundNos.has(round.roundNo)) {
          const saved = orderedExisting.find(
            (snapshot) => snapshot.roundNo === round.roundNo,
          )
          if (saved) previousState = saved.after
          continue
        }
        const nextExisting = orderedExisting.find(
          (snapshot) => snapshot.roundNo > round.roundNo,
        )
        const after =
          nextExisting?.before ||
          (previousState
            ? field.value
            : shortenFieldValue(field.value, 0.6))
        if (!after) continue
        const before = previousState || shortenFieldValue(after, 0.72)
        nextSnapshots.push({
          roundId: round.roundId,
          roundNo: round.roundNo,
          time: roundSnapshotTime(round),
          before,
          after,
        })
        previousState = after
        touched = true
      }
    }

    if (!touched) return
    changed = true
    historyMap[profileKey] = {
      lsh: input.lsh,
      docId: field.docId,
      fieldKey: field.fieldKey,
      snapshots: nextSnapshots.sort(
        (a, b) => b.roundNo - a.roundNo || b.time.localeCompare(a.time),
      ),
    }
  })

  if (changed) writeHistoryMap(historyMap)
}
