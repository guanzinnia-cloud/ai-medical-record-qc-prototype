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

function buildFieldHistoryLevels(value: string, count: number) {
  const normalized = value.replace(/\s+/g, ' ').trim()
  if (!normalized || count <= 0) return []
  if (count === 1) return [value]
  const maxRounds = Math.max(1, normalized.length - 1)
  if (count > maxRounds) return []
  const maxIntermediate = normalized.length - 1
  const lengths = Array.from({ length: count - 1 }, (_, index) =>
    Math.max(
      1,
      Math.min(
        maxIntermediate,
        Math.floor(((index + 1) * maxIntermediate) / count),
      ),
    ),
  )
  for (let index = 1; index < lengths.length; index += 1) {
    if (lengths[index] <= lengths[index - 1]) {
      lengths[index] = lengths[index - 1] + 1
    }
  }
  if (lengths.some((length) => length >= normalized.length)) return []
  return [...lengths.map((length) => normalized.slice(0, length)), value]
}

function buildFixtureFieldSnapshots(
  value: string,
  rounds: RectificationMessage[],
): FieldRoundModification[] {
  const normalized = value.replace(/\s+/g, ' ').trim()
  if (!normalized || rounds.length === 0) return []
  const maxRounds = Math.max(1, normalized.length - 1)
  const targetRounds = rounds.slice(-maxRounds)
  const levels = buildFieldHistoryLevels(value, targetRounds.length)
  if (levels.length === 0) return []
  const shortenedBefore = shortenFieldValue(levels[0], 0.72)
  const firstBefore =
    shortenedBefore && shortenedBefore !== levels[0]
      ? shortenedBefore
      : levels[0].length > 1
        ? levels[0].slice(0, Math.max(1, levels[0].length - 1))
        : ''
  return targetRounds.map((round, index) => ({
    roundId: round.roundId,
    roundNo: round.roundNo,
    time: roundSnapshotTime(round),
    before: index === 0 ? firstBefore : levels[index - 1],
    after: levels[index],
  }))
}

/**
 * Seed coherent display history for pre-existing fixture rounds. Rounds with
 * a stored baseline came from the real submit flow and are never overwritten.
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
  const isFixtureRound = (round: RectificationMessage) =>
    round.roundId.startsWith('demo-round-') ||
    /^round-\d+$/.test(round.roundId)
  const baselineMap = readBaselineMap()
  const fixtureRounds = orderedRounds.filter(
    (round) =>
      isFixtureRound(round) &&
      round.status !== '待整改' &&
      !baselineMap[roundBaselineKey(input.lsh, round.roundId)],
  )
  if (fixtureRounds.length === 0) return
  const fixtureRoundIds = new Set(fixtureRounds.map((round) => round.roundId))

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
    const preserved = existing.filter(
      (snapshot) => !fixtureRoundIds.has(snapshot.roundId),
    )
    const lastFixtureRoundNo = fixtureRounds[fixtureRounds.length - 1].roundNo
    const nextPreserved = preserved
      .slice()
      .sort((a, b) => a.roundNo - b.roundNo)
      .find((snapshot) => snapshot.roundNo > lastFixtureRoundNo)
    const targetValue = nextPreserved?.before || field.value
    const fixtureSnapshots = buildFixtureFieldSnapshots(
      targetValue,
      fixtureRounds,
    )
    if (fixtureSnapshots.length === 0) return
    const nextSnapshots = [...preserved, ...fixtureSnapshots].sort(
      (a, b) => b.roundNo - a.roundNo || b.time.localeCompare(a.time),
    )
    const signature = (snapshots: FieldRoundModification[]) =>
      snapshots
        .map(
          (snapshot) =>
            `${snapshot.roundId}|${snapshot.roundNo}|${snapshot.time}|${snapshot.before}|${snapshot.after}`,
        )
        .sort()
        .join('\n')
    if (signature(existing) === signature(nextSnapshots)) return
    changed = true
    historyMap[profileKey] = {
      lsh: input.lsh,
      docId: field.docId,
      fieldKey: field.fieldKey,
      snapshots: nextSnapshots,
    }
  })

  if (changed) writeHistoryMap(historyMap)
}
