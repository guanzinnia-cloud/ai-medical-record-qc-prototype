import {
  AlertCircle,
  AudioLines,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  FileText,
  FileSignature,
  LocateFixed,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Stethoscope,
  Square,
  Undo2,
  Redo2,
  XCircle,
} from 'lucide-react'
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
} from '@tanstack/react-table'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useAuth, useToast } from '../app/AppProviders'
import {
  ConfirmDialog,
  Drawer,
  ErrorState,
  LoadingState,
  Modal,
  StatusTag,
  TablePagination,
} from '../components/ui'
import { ElectronicSignatureModal } from '../components/ElectronicSignatureModal'
import { EvidenceList } from '../components/EvidenceList'
import { QcFailureReasonTag } from '../components/QcFailureReason'
import { QcIssueContent } from '../components/QcIssueContent'
import { QcScanOverlay } from '../components/QcScanOverlay'
import { RectificationTimeline } from '../components/RectificationTimeline'
import { ApiError } from '../services/apiClient'
import { dataService, type ManagementQcSummary } from '../services/dataService'
import {
  canRunDoctorQc,
  countMarkedIssues,
  doctorStatusLabel,
  rectificationRoundIntro,
  rectificationStatusLabel,
  resolveDoctorMainStatus,
} from '../services/patientStatus'
import {
  canRetryQcTask,
  qcTaskDisplayLabel,
} from '../services/qcTaskStatus'
import { issueFixCheck } from '../services/issueFix'
import {
  DOCUMENT_CATEGORY_ORDER,
  DOCUMENT_MODULE_ORDER,
  compareDocumentNodes,
  groupHistoryDocumentVisits,
} from '../services/documentCatalog'
import {
  getIssueNavigationTarget,
  getIssueTargetDocumentIds,
  getIssueTargetText,
} from '../services/issueTargets'
import {
  ensurePrototypeFieldHistory,
  ensureRoundFieldBaselines,
  FIELD_HISTORY_CHANGED_EVENT,
  getFieldModificationHistory,
  recordRoundFieldChanges,
  type FieldModificationHistory,
} from '../services/fieldModificationHistory'
import { registerLeaveGuard } from '../services/leaveGuard'
import {
  closeWorkspaceDetail,
  doctorQueuePath,
  readQueueState,
  queueStateKey,
  writeQueueScroll,
  writeQueueState,
} from '../services/workspaceState'
import type {
  DocumentCategory,
  DocumentField,
  DocumentNode,
  DocumentTreeGroup,
  PatientVisit,
  QcEvidence,
  QcIssue,
  QcRule,
  QcTask,
  RectificationMessage,
  TemplateItem,
} from '../types'

function PageHeading({
  title,
  description,
  actions,
}: {
  title: string
  description?: string
  actions?: React.ReactNode
}) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        {description ? <p>{description}</p> : null}
      </div>
      {actions ? <div className="page-heading-actions">{actions}</div> : null}
    </div>
  )
}

function TreeDisclosure({
  label,
  children,
  defaultOpen = false,
  className = '',
  level = 0,
}: {
  label: React.ReactNode
  children: React.ReactNode
  defaultOpen?: boolean
  className?: string
  level?: number
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className={`tree-disclosure level-${level} ${className}`}>
      <button
        className="tree-disclosure-toggle"
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        <span>{label}</span>
      </button>
      {open ? <div className="tree-disclosure-children">{children}</div> : null}
    </div>
  )
}

function clockText(value?: string) {
  const match = value?.match(/(\d{1,2}):(\d{2})(?::\d{2})?$/)
  return match ? `${match[1].padStart(2, '0')}:${match[2]}` : ''
}

function voiceRecordTime(value = new Date()) {
  const parts = value
    .toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
    .split(/[/\s:]+/)
  return `${parts[0]}-${parts[1]}-${parts[2]} ${parts[3]}:${parts[4]}`
}

function issueSourceLabel(issue: QcIssue): DocumentField['source'] {
  if (issue.evidence.some((item) => item.category === '检验')) return '检验'
  if (issue.evidence.some((item) => item.category === '检查')) return '检查'
  if (issue.evidence.some((item) => item.category === '病理')) return '病理'
  if (issue.evidence.some((item) => item.directory === '历史资料')) return '历史资料'
  if (issue.evidence.some((item) => item.category === '病案首页')) return '病案首页'
  return '本次记录'
}

type VoiceState =
  | 'idle'
  | 'recording'
  | 'paused'
  | 'transcribed'
  | 'recognizing'
  | 'review'
  | 'applied'
  | 'discarded'

interface VoiceField {
  key: string
  label: string
  value: string
  quote?: string
  selected: boolean
}

interface VoiceRecord {
  id: string
  patientName: string
  createdAt: string
  duration: number
  state: VoiceState
  transcript: string
  fields?: VoiceField[]
}

const DOCUMENT_SAVED_STORE = 'qc_mock_document_saved_v1'
const SERVER_DOCUMENT_DRAFT_STORE = 'qc_mock_server_document_draft_v1'
const DOCUMENT_LOCAL_BACKUP_STORE = 'qc_mock_document_local_backup_v1'
const DOCUMENT_SAVE_META_STORE = 'qc_mock_document_save_meta_v1'
const AUTO_SAVE_IDLE_MS = 8000
const AUTO_SAVE_MAX_MS = 60000

type DocumentValues = Record<string, Record<string, string>>
type VisitDocumentSnapshot = Record<string, DocumentValues>

interface DocumentSaveMeta {
  mode: 'draft' | 'saved'
  savedAt: string
  hisSyncedAt?: string
  hisSyncFailed?: boolean
  hisVersion?: number
}

type DocumentSaveMetaMap = Record<string, DocumentSaveMeta>

interface SaveResult {
  saved: boolean
  hisSynced: boolean
  conflict?: boolean
}

type SaveUiStatus =
  | 'saved'
  | 'unsaved'
  | 'saving_draft'
  | 'draft_saved'
  | 'saving'
  | 'his_sync_failed'
  | 'error'

interface SaveUiState {
  status: SaveUiStatus
  savedAt?: string
  hisSyncedAt?: string
  message?: string
}

function readDocumentSnapshot(key: string): VisitDocumentSnapshot {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '{}') as VisitDocumentSnapshot
  } catch {
    return {}
  }
}

function writeDocumentSnapshot(key: string, lsh: string, documents: DocumentNode[]) {
  const all = readDocumentSnapshot(key)
  all[lsh] = Object.fromEntries(
    documents.map((doc) => [
      doc.id,
      Object.fromEntries(doc.fields.map((field) => [field.key, field.value])),
    ]),
  )
  localStorage.setItem(key, JSON.stringify(all))
}

function clearDocumentSnapshot(key: string, lsh: string) {
  const all = readDocumentSnapshot(key)
  delete all[lsh]
  localStorage.setItem(key, JSON.stringify(all))
}

function readDocumentSaveMetas(): DocumentSaveMetaMap {
  try {
    return JSON.parse(
      localStorage.getItem(DOCUMENT_SAVE_META_STORE) ?? '{}',
    ) as DocumentSaveMetaMap
  } catch {
    return {}
  }
}

function readDocumentSaveMeta(lsh: string): DocumentSaveMeta | undefined {
  return readDocumentSaveMetas()[lsh]
}

function writeDocumentSaveMeta(lsh: string, meta: DocumentSaveMeta) {
  const all = readDocumentSaveMetas()
  localStorage.setItem(DOCUMENT_SAVE_META_STORE, JSON.stringify({ ...all, [lsh]: meta }))
}

function currentClockText() {
  return new Date().toLocaleTimeString('zh-CN', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
  })
}

function isHisVersionConflict(reason: unknown) {
  return (
    (reason instanceof ApiError && reason.code === 'HIS_VERSION_CONFLICT') ||
    (reason instanceof Error && reason.message.includes('HIS 文书版本'))
  )
}

function applyDocumentSnapshot(
  documents: DocumentNode[],
  snapshot?: DocumentValues,
): DocumentNode[] {
  if (!snapshot) return documents
  return documents.map((doc) => {
    const values = snapshot[doc.id]
    if (!values) return doc
    return {
      ...doc,
      fields: doc.fields.map((field) =>
        field.key in values ? { ...field, value: values[field.key] } : field,
      ),
    }
  })
}

function defaultPatientPageSize() {
  return 20
}

function DoctorTablePagination({
  total,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
}: {
  total: number
  page: number
  pageSize: number
  onPageChange: (page: number) => void
  onPageSizeChange: (pageSize: number) => void
}) {
  return (
    <TablePagination
      total={total}
      page={page}
      pageSize={pageSize}
      onPageChange={onPageChange}
      onPageSizeChange={onPageSizeChange}
    />
  )
}

function doctorQcTimeLabel(patient: PatientVisit) {
  if (
    patient.qcStatus === 'not_run' ||
    patient.qcStatus === 'queued' ||
    patient.qcStatus === 'running'
  ) {
    return '-'
  }
  return patient.latestQcTime ?? '-'
}

type DoctorPatientSort =
  | 'visitTime'
  | 'submitTime'
  | 'archiveTime'
  | 'latestQc'
  | 'scoreAsc'
  | 'highDesc'
type DoctorListTab = 'pendingSubmit' | 'rectification' | 'submitted'
type DoctorArchiveFilter = 'all' | 'ready' | 'archived'

function normalizeDoctorListTab(value: string | null): DoctorListTab {
  if (
    value === 'pendingSubmit' ||
    value === 'rectification' ||
    value === 'submitted' ||
    value === 'archiveReady' ||
    value === 'archived'
  ) {
    return value === 'archiveReady' || value === 'archived'
      ? 'submitted'
      : value
  }
  return 'pendingSubmit'
}

function groupRectificationMessages(messages: RectificationMessage[]) {
  const latestByLsh = new Map<string, RectificationMessage>()
  messages
    .slice()
    .sort(
      (a, b) =>
        a.roundNo - b.roundNo || a.feedbackTime.localeCompare(b.feedbackTime),
    )
    .forEach((message) => {
      latestByLsh.set(message.lsh, message)
    })
  return latestByLsh
}

const rectificationStatusPriority: Record<RectificationMessage['status'], number> = {
  待整改: 0,
  已整改待复核: 1,
  复核通过: 2,
  已退回: 3,
}

const doctorQcStatusFilters: Array<'all' | PatientVisit['qcStatus']> = [
  'all',
  'not_run',
  'queued',
  'running',
  'done',
  'failed',
  'cancelled',
]

export function DoctorPatientsPage() {
  const [searchParams] = useSearchParams()
  const listTab = normalizeDoctorListTab(searchParams.get('tab'))
  return <DoctorPatientQueuePage key={listTab} listTab={listTab} />
}

function DoctorPatientQueuePage({ listTab }: { listTab: DoctorListTab }) {
  const { session } = useAuth()
  const { push } = useToast()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const queueKey = session
    ? queueStateKey(session.user.id, 'doctor', listTab)
    : ''
  const savedQueue = queueKey ? readQueueState(queueKey) : undefined
  const savedParams = savedQueue?.params ?? {}
  const initialParam = (name: string, fallback = '') =>
    savedParams[name] ?? searchParams.get(name) ?? fallback
  const [patients, setPatients] = useState<PatientVisit[]>([])
  const [messages, setMessages] = useState<RectificationMessage[]>([])
  const [tasks, setTasks] = useState<QcTask[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState(initialParam('q'))
  const [scoreMin, setScoreMin] = useState(initialParam('scoreMin'))
  const [scoreMax, setScoreMax] = useState(initialParam('scoreMax'))
  const [rectificationStatus, setRectificationStatus] = useState<
    'all' | '待整改' | '已整改待复核' | '已退回'
  >(() => {
    const initial = initialParam('rectificationStatus', 'all')
    return initial === '待整改' ||
      initial === '已整改待复核' ||
      initial === '已退回'
      ? initial
      : 'all'
  })
  const [rectificationPage, setRectificationPage] = useState(
    Math.max(1, Number(initialParam('rectificationPage', '1')) || 1),
  )
  const [rectificationPageSize, setRectificationPageSize] = useState(
    Number(initialParam('rectificationPageSize')) || defaultPatientPageSize(),
  )
  const [qcStatus, setQcStatus] = useState<'all' | PatientVisit['qcStatus']>(() => {
    const initial = initialParam('qc', 'all')
    return doctorQcStatusFilters.includes(initial as 'all' | PatientVisit['qcStatus'])
      ? (initial as 'all' | PatientVisit['qcStatus'])
      : 'all'
  })
  const [archiveStatus, setArchiveStatus] = useState<DoctorArchiveFilter>(() => {
    const rawTab = searchParams.get('tab')
    if (rawTab === 'archived') return 'archived'
    if (rawTab === 'archiveReady') return 'ready'
    const initial = initialParam('archive', 'all')
    return initial === 'ready' || initial === 'archived' ? initial : 'all'
  })
  const [visitDateFrom, setVisitDateFrom] = useState(initialParam('from'))
  const [visitDateTo, setVisitDateTo] = useState(initialParam('to'))
  const [sort, setSort] = useState<DoctorPatientSort>(() => {
    const initial = initialParam(
      'sort',
      listTab === 'submitted' ? 'submitTime' : 'visitTime',
    )
    return initial === 'submitTime' ||
      initial === 'archiveTime' ||
      initial === 'latestQc' ||
      initial === 'scoreAsc' ||
      initial === 'highDesc'
      ? initial
      : listTab === 'submitted'
        ? 'submitTime'
        : 'visitTime'
  })
  const [submitDateFrom, setSubmitDateFrom] = useState(
    initialParam('submitFrom'),
  )
  const [submitDateTo, setSubmitDateTo] = useState(
    initialParam('submitTo'),
  )
  const [archiveDateFrom, setArchiveDateFrom] = useState(
    initialParam('archiveFrom'),
  )
  const [archiveDateTo, setArchiveDateTo] = useState(
    initialParam('archiveTo'),
  )
  const [rowSelectionByTab, setRowSelectionByTab] = useState<
    Record<DoctorListTab, Record<string, boolean>>
  >({
    pendingSubmit: {},
    rectification: {},
    submitted: {},
  })
  const [batchModeByTab, setBatchModeByTab] = useState<
    Record<DoctorListTab, 'submit' | 'qc' | null>
  >({
    pendingSubmit: null,
    rectification: null,
    submitted: null,
  })
  const rowSelection = rowSelectionByTab[listTab]
  const batchMode = batchModeByTab[listTab]
  const setRowSelection = (
    updater:
      | Record<string, boolean>
      | ((current: Record<string, boolean>) => Record<string, boolean>),
  ) => {
    setRowSelectionByTab((current) => ({
      ...current,
      [listTab]:
        typeof updater === 'function' ? updater(current[listTab]) : updater,
    }))
  }
  const setBatchMode = (value: 'submit' | 'qc' | null) => {
    setBatchModeByTab((current) => ({ ...current, [listTab]: value }))
  }
  const [pagination, setPagination] = useState(() => ({
    pageIndex: Math.max(0, (Number(initialParam('page', '1')) || 1) - 1),
    pageSize: Number(initialParam('pageSize')) || defaultPatientPageSize(),
  }))
  const [batchSubmitOpen, setBatchSubmitOpen] = useState(false)
  const [batchQcOpen, setBatchQcOpen] = useState(false)
  const [cancelTaskTarget, setCancelTaskTarget] = useState<QcTask | null>(null)
  const tableWrapRef = useRef<HTMLDivElement>(null)
  const filterSignature = [
    search,
    scoreMin,
    scoreMax,
    qcStatus,
    archiveStatus,
    visitDateFrom,
    visitDateTo,
    submitDateFrom,
    submitDateTo,
    archiveDateFrom,
    archiveDateTo,
  ].join('|')
  const previousFilterSignatureRef = useRef(filterSignature)
  const pageResetSignature = [filterSignature, sort].join('|')
  const previousPageResetSignatureRef = useRef(pageResetSignature)
  const doctorColumnLabel = session?.user.visitScope === 'outpatient' ? '接诊医师' : '经治医师'
  const visitTimeLabel = session?.user.visitScope === 'outpatient' ? '就诊时间' : '入院时间'

  const load = (silent = false) => {
    if (!silent) {
      setLoading(true)
      setError('')
    }
    Promise.all([
      dataService.listPatients(),
      dataService.listMessages(),
      dataService.listTasks(),
    ])
      .then(([nextPatients, nextMessages, nextTasks]) => {
        setPatients(nextPatients)
        setMessages(nextMessages)
        setTasks(nextTasks)
      })
      .catch((reason) => {
        if (!silent) {
          setError(reason instanceof Error ? reason.message : '加载失败')
        }
      })
      .finally(() => {
        if (!silent) setLoading(false)
      })
  }

  useEffect(() => {
    load()
  }, [])
  useEffect(() => {
    const refresh = () => load(true)
    window.addEventListener('qc:patients-changed', refresh)
    return () => window.removeEventListener('qc:patients-changed', refresh)
  }, [])
  useEffect(() => {
    if (previousFilterSignatureRef.current === filterSignature) return
    previousFilterSignatureRef.current = filterSignature
    setRowSelection({})
    setBatchMode(null)
  }, [filterSignature])

  useEffect(() => {
    if (previousPageResetSignatureRef.current === pageResetSignature) return
    previousPageResetSignatureRef.current = pageResetSignature
    setPagination((current) =>
      current.pageIndex === 0 ? current : { ...current, pageIndex: 0 },
    )
  }, [pageResetSignature])

  const latestRoundByLsh = useMemo(
    () => groupRectificationMessages(messages),
    [messages],
  )
  const patientByLsh = useMemo(
    () => new Map(patients.map((patient) => [patient.lsh, patient])),
    [patients],
  )
  const latestTaskByLsh = useMemo(() => {
    const byLsh = new Map<string, QcTask>()
    tasks
      .slice()
      .sort((a, b) => b.triggerTime.localeCompare(a.triggerTime))
      .forEach((task) => {
        if (!byLsh.has(task.lsh)) byLsh.set(task.lsh, task)
      })
    return byLsh
  }, [tasks])

  const isEligibleForBatch = (
    patient: PatientVisit,
    tab: DoctorListTab = listTab,
    mode: 'submit' | 'qc' | null = batchMode,
  ) => {
    if (
      tab !== 'pendingSubmit' ||
      patient.archiveStatus === 'archived' ||
      patient.qcStatus === 'queued' ||
      patient.qcStatus === 'running' ||
      mode === null
    ) {
      return false
    }
    const status = resolveDoctorMainStatus(patient, latestRoundByLsh.get(patient.lsh))
    if (mode === 'submit') {
      return status === '未提交'
    }
    return (
      status === '未提交' &&
      canRunDoctorQc(patient, latestRoundByLsh.get(patient.lsh))
    )
  }

  useEffect(() => {
    setRowSelectionByTab((current) => {
      const next = { ...current }
      let changed = false
      for (const tab of [
        'pendingSubmit',
        'rectification',
        'submitted',
      ] as DoctorListTab[]) {
        const mode = batchModeByTab[tab]
        const selection = current[tab]
        const allowed = Object.keys(selection).filter((lsh) => {
          const patient = patients.find((item) => item.lsh === lsh)
          return Boolean(patient && isEligibleForBatch(patient, tab, mode))
        })
        if (allowed.length !== Object.keys(selection).length) {
          next[tab] = Object.fromEntries(allowed.map((lsh) => [lsh, true]))
          changed = true
        }
      }
      return changed ? next : current
    })
  }, [batchModeByTab, patients, latestRoundByLsh])

  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    const matchesVisitDate = (patient: PatientVisit) => {
      if (!visitDateFrom && !visitDateTo) return true
      const date = patient.visitTime.slice(0, 10)
      return (
        (!visitDateFrom || date >= visitDateFrom) &&
        (!visitDateTo || date <= visitDateTo)
      )
    }
    const matchesSubmitDate = (patient: PatientVisit) => {
      if (!submitDateFrom && !submitDateTo) return true
      const date = patient.submitTime?.slice(0, 10) ?? ''
      return Boolean(date) &&
        (!submitDateFrom || date >= submitDateFrom) &&
        (!submitDateTo || date <= submitDateTo)
    }
    const matchesArchiveDate = (patient: PatientVisit) => {
      if (!archiveDateFrom && !archiveDateTo) return true
      const date = patient.archiveTime?.slice(0, 10) ?? ''
      return Boolean(date) && (!archiveDateFrom || date >= archiveDateFrom) &&
        (!archiveDateTo || date <= archiveDateTo)
    }
    const matchesScore = (patient: PatientVisit) => {
      if (listTab !== 'pendingSubmit' || (!scoreMin && !scoreMax)) return true
      if (patient.score == null) return false
      return (
        (!scoreMin || patient.score >= Number(scoreMin)) &&
        (!scoreMax || patient.score <= Number(scoreMax))
      )
    }
    return patients
      .filter((patient) => {
        const latestRound = latestRoundByLsh.get(patient.lsh)
        const matchesKeyword =
          !keyword ||
          patient.name.toLowerCase().includes(keyword) ||
          patient.lsh.toLowerCase().includes(keyword)
        const matchesListTab =
          listTab === 'pendingSubmit'
            ? patient.archiveStatus !== 'archived' &&
              doctorStatusLabel(patient, latestRound) === '未提交'
            : patient.submitStatus === 'submitted' &&
              (patient.archiveStatus === 'archived' ||
                !latestRound ||
                latestRound.status === '复核通过')
        const matchesArchiveStatus =
          listTab !== 'submitted' ||
          archiveStatus === 'all' ||
          (archiveStatus === 'archived'
            ? patient.archiveStatus === 'archived'
            : patient.archiveStatus !== 'archived')
        return (
          matchesKeyword &&
          matchesListTab &&
          matchesArchiveStatus &&
          matchesScore(patient) &&
          (qcStatus === 'all' || patient.qcStatus === qcStatus) &&
          (listTab === 'submitted'
            ? archiveStatus === 'archived'
              ? matchesArchiveDate(patient)
              : matchesSubmitDate(patient)
            : matchesVisitDate(patient))
        )
      })
      .sort((a, b) => {
        if (sort === 'archiveTime') {
          return (b.archiveTime ?? '').localeCompare(a.archiveTime ?? '')
        }
        if (sort === 'latestQc') {
          return (
            (b.latestQcTime ?? '').localeCompare(a.latestQcTime ?? '') ||
            b.visitTime.localeCompare(a.visitTime)
          )
        }
        if (sort === 'submitTime') {
          return (
            (b.submitTime ?? '').localeCompare(a.submitTime ?? '') ||
            b.visitTime.localeCompare(a.visitTime)
          )
        }
        if (sort === 'scoreAsc') {
          return (a.score ?? 101) - (b.score ?? 101)
        }
        if (sort === 'highDesc') {
          return b.highCount - a.highCount || (b.score ?? 0) - (a.score ?? 0)
        }
        return b.visitTime.localeCompare(a.visitTime)
      })
  }, [
    patients,
    latestRoundByLsh,
    search,
    listTab,
    archiveStatus,
    qcStatus,
    visitDateFrom,
    visitDateTo,
    submitDateFrom,
    submitDateTo,
    scoreMin,
    scoreMax,
    sort,
    archiveDateFrom,
    archiveDateTo,
  ])

  const scopedRectificationRows = useMemo(
    () =>
      Array.from(latestRoundByLsh.values()).filter((message) => {
        const patient = patientByLsh.get(message.lsh)
        return Boolean(
          patient &&
            patient.archiveStatus !== 'archived' &&
            message.status !== '复核通过',
        )
      }),
    [latestRoundByLsh, patientByLsh],
  )
  const filteredRectificationRows = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    const sortTime = (message: RectificationMessage) => {
      if (message.status === '待整改') {
        return message.reviewTime ?? message.feedbackTime
      }
      if (message.status === '复核通过') {
        return (
          message.reviewTime ??
          message.doctorSubmitTime ??
          message.feedbackTime
        )
      }
      return message.doctorSubmitTime ?? message.feedbackTime
    }
    return scopedRectificationRows
      .filter(
        (message) =>
          (!keyword ||
            message.patientName.toLowerCase().includes(keyword) ||
            message.lsh.toLowerCase().includes(keyword)) &&
          (rectificationStatus === 'all' ||
            message.status === rectificationStatus),
      )
      .sort(
        (a, b) =>
          rectificationStatusPriority[a.status] -
            rectificationStatusPriority[b.status] ||
          sortTime(b).localeCompare(sortTime(a)),
      )
  }, [scopedRectificationRows, search, rectificationStatus])
  const rectificationPageCount = Math.max(
    1,
    Math.ceil(filteredRectificationRows.length / rectificationPageSize),
  )
  const pagedRectificationRows = filteredRectificationRows.slice(
    (rectificationPage - 1) * rectificationPageSize,
    rectificationPage * rectificationPageSize,
  )
  useEffect(() => {
    setRectificationPage(1)
  }, [search, rectificationStatus])
  useEffect(() => {
    setRectificationPage((current) =>
      Math.min(current, rectificationPageCount),
    )
  }, [rectificationPageCount])

  useEffect(() => {
    if (!queueKey) return
    writeQueueState(queueKey, {
      params: {
        q: search,
        scoreMin,
        scoreMax,
        qc: qcStatus,
        archive: archiveStatus,
        from: visitDateFrom,
        to: visitDateTo,
        submitFrom: submitDateFrom,
        submitTo: submitDateTo,
        sort,
        archiveFrom: archiveDateFrom,
        archiveTo: archiveDateTo,
        rectificationStatus,
        rectificationPage: String(rectificationPage),
        rectificationPageSize: String(rectificationPageSize),
        page: String(pagination.pageIndex + 1),
        pageSize: String(pagination.pageSize),
      },
    })
  }, [
    queueKey,
    search,
    scoreMin,
    scoreMax,
    qcStatus,
    archiveStatus,
    visitDateFrom,
    visitDateTo,
    submitDateFrom,
    submitDateTo,
    sort,
    archiveDateFrom,
    archiveDateTo,
    rectificationStatus,
    rectificationPage,
    rectificationPageSize,
    pagination.pageIndex,
    pagination.pageSize,
  ])

  const buildReturnPath = () => {
    const params = new URLSearchParams({
      q: search,
      tab: listTab,
      scoreMin,
      scoreMax,
      qc: qcStatus,
      archive: archiveStatus,
      from: visitDateFrom,
      to: visitDateTo,
      submitFrom: submitDateFrom,
      submitTo: submitDateTo,
      sort,
      archiveFrom: archiveDateFrom,
      archiveTo: archiveDateTo,
      rectificationStatus,
      rectificationPage: String(rectificationPage),
      rectificationPageSize: String(rectificationPageSize),
      page: String(pagination.pageIndex + 1),
      pageSize: String(pagination.pageSize),
    })
    return `/doctor/patients?${params.toString()}`
  }

  const openRecord = (
    lsh: string,
    options?: { panel?: 'rectification'; roundId?: string },
  ) => {
    const returnPath = buildReturnPath()
    void dataService.prefetchRecordContext(lsh)
    if (queueKey) {
      writeQueueScroll(queueKey, tableWrapRef.current?.scrollTop ?? 0)
    }
    const params = new URLSearchParams({ returnTo: returnPath })
    if (options?.panel) params.set('panel', options.panel)
    if (options?.roundId) params.set('round', options.roundId)
    navigate(`/doctor/records/${lsh}?${params.toString()}`)
  }

  useEffect(() => {
    if (loading) return
    const top = savedQueue?.scrollTop ?? 0
    if (!top) return
    requestAnimationFrame(() => {
      tableWrapRef.current?.scrollTo({ top, behavior: 'auto' })
    })
  }, [loading, savedQueue?.scrollTop])

  useEffect(() => {
    if (!queueKey) return
    return () => {
      writeQueueScroll(queueKey, tableWrapRef.current?.scrollTop ?? 0)
    }
  }, [queueKey])

  const focusLsh = searchParams.get('focusLsh') ?? ''
  const focusHandledRef = useRef('')
  const focusResetRef = useRef('')
  useEffect(() => {
    if (!focusLsh || loading) return
    const targetIndex =
      listTab === 'rectification'
        ? filteredRectificationRows.findIndex((message) => message.lsh === focusLsh)
        : filtered.findIndex((patient) => patient.lsh === focusLsh)
    if (targetIndex < 0) {
      const targetInQueue =
        listTab === 'rectification'
          ? scopedRectificationRows.some((message) => message.lsh === focusLsh)
          : patients.some((patient) => {
              if (patient.lsh !== focusLsh) return false
              const latestRound = latestRoundByLsh.get(patient.lsh)
              if (listTab === 'pendingSubmit') {
                return (
                  patient.archiveStatus !== 'archived' &&
                  doctorStatusLabel(patient, latestRound) === '未提交'
                )
              }
              return (
                patient.submitStatus === 'submitted' &&
                (patient.archiveStatus === 'archived' ||
                  !latestRound ||
                  latestRound.status === '复核通过')
              )
            })
      const resetKey = `${listTab}:${focusLsh}`
      if (!targetInQueue || focusResetRef.current === resetKey) return
      focusResetRef.current = resetKey
      setSearch('')
      if (listTab === 'rectification') {
        setRectificationStatus('all')
      } else if (listTab === 'submitted') {
        setArchiveStatus('all')
        setArchiveDateFrom('')
        setArchiveDateTo('')
        setSubmitDateFrom('')
        setSubmitDateTo('')
        setQcStatus('all')
        setSort('submitTime')
      } else {
        setQcStatus('all')
        setVisitDateFrom('')
        setVisitDateTo('')
        setSubmitDateFrom('')
        setSubmitDateTo('')
        setScoreMin('')
        setScoreMax('')
      }
      return
    }
    if (listTab === 'rectification') {
      const targetPage = Math.floor(targetIndex / rectificationPageSize) + 1
      if (rectificationPage !== targetPage) {
        setRectificationPage(targetPage)
        return
      }
    } else {
      const targetPage = Math.floor(targetIndex / pagination.pageSize) + 1
      if (pagination.pageIndex + 1 !== targetPage) {
        setPagination((current) => ({
          ...current,
          pageIndex: targetPage - 1,
        }))
        return
      }
    }
    if (focusHandledRef.current === focusLsh) return
    const timer = window.setTimeout(() => {
      const row = document.querySelector(`[data-row-lsh="${focusLsh}"]`)
      row?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      focusHandledRef.current = focusLsh
    }, 60)
    return () => window.clearTimeout(timer)
  }, [
    focusLsh,
    loading,
    listTab,
    filtered,
    filteredRectificationRows,
    pagination.pageIndex,
    pagination.pageSize,
    rectificationPage,
    rectificationPageSize,
    patients,
    latestRoundByLsh,
    scopedRectificationRows,
  ])

  const columnHelper = createColumnHelper<PatientVisit>()
  const columns = useMemo(
    () => [
      ...(listTab === 'pendingSubmit'
        ? [
            columnHelper.display({
              id: 'select',
              header: ({ table }) => (
                <input
                  type="checkbox"
                  aria-label="选择全部"
                  checked={
                    table
                      .getRowModel()
                      .rows.filter((row) => row.getCanSelect())
                      .every((row) => row.getIsSelected()) &&
                    table.getRowModel().rows.some((row) => row.getCanSelect())
                  }
                  disabled={!batchMode || !table.getRowModel().rows.some((row) => row.getCanSelect())}
                  onChange={(event) => {
                    table
                      .getRowModel()
                      .rows.filter((row) => row.getCanSelect())
                      .forEach((row) => row.toggleSelected(event.target.checked))
                  }}
                />
              ),
              cell: ({ row }) => (
                <input
                  type="checkbox"
                  aria-label={`选择${row.original.name}`}
                  checked={row.getIsSelected()}
                  disabled={!row.getCanSelect()}
                  onChange={row.getToggleSelectedHandler()}
                />
              ),
            }),
          ]
        : []),
      columnHelper.accessor('lsh', {
        header: '流水号',
        cell: (info) => <span className="strong">{info.getValue()}</span>,
      }),
      columnHelper.accessor('name', {
        header: '患者姓名',
        cell: (info) => <span className="strong">{info.getValue()}</span>,
      }),
      columnHelper.accessor('sex', { header: '性别' }),
      columnHelper.accessor('age', { header: '年龄' }),
      columnHelper.accessor('idCard', { header: '身份证' }),
      columnHelper.accessor('doctorName', { header: doctorColumnLabel }),
      columnHelper.accessor('visitTime', {
        header: visitTimeLabel,
        cell: (info) => info.getValue(),
      }),
      ...(listTab !== 'pendingSubmit'
        ? [
            columnHelper.accessor('submitTime', {
              header: '提交时间',
              cell: (info) => info.getValue() ?? '-',
            }),
          ]
        : []),
      ...(listTab === 'submitted'
        ? [
            columnHelper.display({
              id: 'archiveStatus',
              header: '归档状态',
              cell: ({ row }) => (
                <StatusTag
                  value={
                    row.original.archiveStatus === 'archived'
                      ? '已归档'
                      : '待归档'
                  }
                />
              ),
            }),
            columnHelper.accessor('archiveTime', {
              header: '归档时间',
              cell: (info) => info.getValue() ?? '-',
            }),
          ]
        : []),
      columnHelper.accessor('qcStatus', {
        header: listTab === 'pendingSubmit' ? '自检状态' : '质控状态',
        cell: (info) => {
          const labels: Record<PatientVisit['qcStatus'], string> = {
            not_run: '未质控',
            queued: '排队中',
            running: '质控中',
            done: '已质控',
            failed: '质控失败',
            cancelled: '已取消',
          }
          return (
            <StatusTag value={labels[info.getValue()]} />
          )
        },
      }),
      ...(listTab === 'pendingSubmit'
        ? [
            columnHelper.display({
              id: 'failureReason',
              header: '失败原因',
              cell: ({ row }) => {
                const task = latestTaskByLsh.get(row.original.lsh)
                return row.original.qcStatus === 'failed' && task ? (
                  <QcFailureReasonTag record={task} />
                ) : (
                  '-'
                )
              },
            }),
          ]
        : []),
      columnHelper.accessor('latestQcTime', {
        header: listTab === 'pendingSubmit' ? '最新自检时间' : '最新质控时间',
        cell: ({ row }) => doctorQcTimeLabel(row.original),
      }),
      columnHelper.accessor('score', {
        header: listTab === 'pendingSubmit' ? '自检得分' : '质控得分',
        cell: (info) => (info.getValue() ?? '-'),
      }),
      columnHelper.accessor('highCount', {
        header: '高危问题',
        cell: (info) =>
          info.getValue() > 0 ? (
            <span className="tag red">{info.getValue()}</span>
          ) : (
            <span>-</span>
          ),
      }),
      columnHelper.display({
        id: 'actions',
        header: '操作',
        cell: ({ row }) => {
          const task = latestTaskByLsh.get(row.original.lsh)
          return (
            <div className="row-actions" data-ann="doctor-patient-row-actions">
              <button
                className="btn sm"
                data-ann="doctor-patient-view-record"
                type="button"
                onClick={() => openRecord(row.original.lsh)}
              >
                查看
              </button>
              {listTab === 'pendingSubmit' &&
              row.original.qcStatus === 'failed' &&
              task &&
              canRetryQcTask(task) ? (
                <button
                  className="btn sm warning"
                  type="button"
                  onClick={() => {
                    void dataService
                      .updateQcTaskStatus(task.id, 'queued')
                      .then(() => {
                        load(true)
                      })
                      .catch((reason) =>
                        push(
                          reason instanceof Error
                            ? reason.message
                            : '重试失败',
                        ),
                      )
                  }}
                >
                  <RotateCcw size={12} />
                  重试
                </button>
              ) : null}
              {listTab === 'pendingSubmit' &&
              (row.original.qcStatus === 'queued' ||
                row.original.qcStatus === 'running') &&
              task ? (
                <button
                  className="btn sm action-cancel-btn"
                  type="button"
                  onClick={() => setCancelTaskTarget(task)}
                >
                  <XCircle size={12} />
                  取消质控
                </button>
              ) : null}
            </div>
          )
        },
      }),
    ],
    [
      columnHelper,
      listTab,
      doctorColumnLabel,
      latestRoundByLsh,
      latestTaskByLsh,
      batchMode,
      openRecord,
      visitTimeLabel,
    ],
  )

  const table = useReactTable({
    data: filtered,
    columns,
    state: { rowSelection, pagination },
    enableRowSelection: (row) => {
      if (listTab !== 'pendingSubmit') return false
      return isEligibleForBatch(row.original)
    },
    onRowSelectionChange: setRowSelection,
    onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getRowId: (row) => row.lsh,
    autoResetPageIndex: false,
  })

  const selected = table.getSelectedRowModel().rows
  const selectedPatients = selected.map((row) => row.original)
  const batchSubmitPatients =
    listTab === 'pendingSubmit'
      ? selectedPatients.filter((patient) => {
          return (
            resolveDoctorMainStatus(patient, latestRoundByLsh.get(patient.lsh)) ===
            '未提交'
          )
        })
      : []
  const batchQcPatients = selectedPatients.filter((patient) => {
    const status = resolveDoctorMainStatus(
      patient,
      latestRoundByLsh.get(patient.lsh),
    )
    return (
      listTab === 'pendingSubmit' &&
      status === '未提交' &&
      canRunDoctorQc(patient, latestRoundByLsh.get(patient.lsh))
    )
  })
  const batchTargets =
    batchMode === 'submit'
      ? batchSubmitPatients
      : batchMode === 'qc'
        ? batchQcPatients
        : []
  const batchHint =
    batchMode === null
      ? '请选择批量操作后，再勾选符合条件的病历。'
      : '排队中和质控中不可选'

  return (
    <div className="page-stack patient-list-page">
      <section className="panel patient-list-panel">
        <div className="filter-row" data-ann="doctor-patient-filters">
          <div className="search-field">
            <Search size={15} />
            <input
              className="input"
              data-ann="doctor-patient-search"
              placeholder="患者姓名 / 流水号"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          {listTab === 'rectification' ? (
            <select
              className="select"
              data-ann="doctor-rectification-status-filter"
              value={rectificationStatus}
              onChange={(event) =>
                setRectificationStatus(
                  event.target.value as
                    | 'all'
                    | '待整改'
                    | '已整改待复核'
                    | '已退回',
                )
              }
              aria-label="整改状态"
            >
              <option value="all">全部整改状态</option>
              <option value="待整改">待整改</option>
              <option value="已整改待复核">
                {rectificationStatusLabel('已整改待复核')}
              </option>
            </select>
          ) : listTab === 'submitted' ? (
            <>
              <select
                className="select"
                data-ann="doctor-patient-archive-status-filter"
                value={archiveStatus}
                onChange={(event) =>
                  setArchiveStatus(event.target.value as DoctorArchiveFilter)
                }
                aria-label="归档状态"
              >
                <option value="all">全部归档状态</option>
                <option value="ready">待归档</option>
                <option value="archived">已归档</option>
              </select>
              <select
                className="select"
                data-ann="doctor-patient-qc-filter"
                value={qcStatus}
                onChange={(event) =>
                  setQcStatus(event.target.value as 'all' | PatientVisit['qcStatus'])
                }
              >
                <option value="all">全部质控状态</option>
                <option value="not_run">未质控</option>
                <option value="queued">排队中</option>
                <option value="running">质控中</option>
                <option value="done">已质控</option>
                <option value="cancelled">已取消</option>
                <option value="failed">质控失败</option>
              </select>
              {archiveStatus === 'archived' ? (
                <div className="filter-date-range">
                  <span>归档时间</span>
                  <input
                    className="input"
                    type="date"
                    aria-label="归档时间起"
                    title="按归档时间筛选"
                    value={archiveDateFrom}
                    onChange={(event) => setArchiveDateFrom(event.target.value)}
                  />
                  <span>至</span>
                  <input
                    className="input"
                    type="date"
                    aria-label="归档时间止"
                    title="按归档时间筛选"
                    value={archiveDateTo}
                    onChange={(event) => setArchiveDateTo(event.target.value)}
                  />
                </div>
              ) : (
                <div className="filter-date-range">
                  <span>提交时间</span>
                  <input
                    className="input"
                    type="date"
                    aria-label="提交时间起"
                    title="按提交时间筛选"
                    value={submitDateFrom}
                    onChange={(event) => setSubmitDateFrom(event.target.value)}
                  />
                  <span>至</span>
                  <input
                    className="input"
                    type="date"
                    aria-label="提交时间止"
                    title="按提交时间筛选"
                    value={submitDateTo}
                    onChange={(event) => setSubmitDateTo(event.target.value)}
                  />
                </div>
              )}
              <select
                className="select"
                value={sort}
                onChange={(event) => setSort(event.target.value as DoctorPatientSort)}
                aria-label="排序方式"
              >
                <option value="submitTime">按提交时间（最新在前）</option>
                <option value="archiveTime">按归档时间（最新在前）</option>
                <option value="latestQc">按最新质控时间</option>
                <option value="scoreAsc">按质控得分（低分在前）</option>
                <option value="highDesc">按高危问题（多在前）</option>
              </select>
            </>
          ) : (
            <>
              <select
                className="select"
                data-ann="doctor-patient-qc-filter"
                value={qcStatus}
                onChange={(event) =>
                  setQcStatus(event.target.value as 'all' | PatientVisit['qcStatus'])
                }
              >
                <option value="all">全部质控状态</option>
                <option value="not_run">未质控</option>
                <option value="queued">排队中</option>
                <option value="running">质控中</option>
                <option value="done">已质控</option>
                <option value="cancelled">已取消</option>
                <option value="failed">质控失败</option>
              </select>
              <div className="filter-date-range">
                <span>{visitTimeLabel}</span>
                <input
                  className="input"
                  type="date"
                  aria-label={`${visitTimeLabel}起`}
                  title={`按${visitTimeLabel}筛选`}
                  value={visitDateFrom}
                  onChange={(event) => setVisitDateFrom(event.target.value)}
                />
                <span>至</span>
                <input
                  className="input"
                  type="date"
                  aria-label={`${visitTimeLabel}止`}
                  title={`按${visitTimeLabel}筛选`}
                  value={visitDateTo}
                  onChange={(event) => setVisitDateTo(event.target.value)}
                />
              </div>
              <div className="filter-score-range">
                <span>自检得分</span>
                <input
                  className="input"
                  type="number"
                  min="0"
                  max="100"
                  placeholder="最低"
                  aria-label="最低自检得分"
                  value={scoreMin}
                  onChange={(event) => setScoreMin(event.target.value)}
                />
                <span>至</span>
                <input
                  className="input"
                  type="number"
                  min="0"
                  max="100"
                  placeholder="最高"
                  aria-label="最高自检得分"
                  value={scoreMax}
                  onChange={(event) => setScoreMax(event.target.value)}
                />
              </div>
              <select
                className="select"
                value={sort}
                onChange={(event) => setSort(event.target.value as DoctorPatientSort)}
                aria-label="排序方式"
              >
                <option value="visitTime">按{visitTimeLabel}（最新在前）</option>
                <option value="latestQc">按最新质控时间</option>
                <option value="scoreAsc">按自检得分（低分在前）</option>
                <option value="highDesc">按高危问题（多在前）</option>
              </select>
            </>
          )}
          <button
            className="btn"
            data-ann="doctor-patient-reset-filter"
            type="button"
            onClick={() => {
              setSearch('')
              if (listTab === 'rectification') {
                setRectificationStatus('all')
                setRectificationPage(1)
              } else if (listTab === 'submitted') {
                setArchiveStatus('all')
                setArchiveDateFrom('')
                setArchiveDateTo('')
                setSubmitDateFrom('')
                setSubmitDateTo('')
                setQcStatus('all')
                setSort('submitTime')
              } else {
                setQcStatus('all')
                setVisitDateFrom('')
                setVisitDateTo('')
                setSubmitDateFrom('')
                setSubmitDateTo('')
                setScoreMin('')
                setScoreMax('')
                setSort('visitTime')
              }
            }}
          >
            重置
          </button>
        </div>

        {listTab === 'pendingSubmit' ? (
          <div
            className={`patient-selection-bar ${
              selectedPatients.length > 0 ? 'is-active' : 'is-idle'
            }`}
          >
            <strong>
              {selectedPatients.length > 0
                ? `已选 ${selectedPatients.length} 份`
                : '未选择病历'}
            </strong>
            <div className="selection-actions">
              {listTab === 'pendingSubmit' ? (
                <button
                  className={`btn sm batch-submit-btn ${batchMode === 'submit' ? 'is-active' : ''}`}
                  data-ann="doctor-patient-batch-submit"
                  type="button"
                  title={
                    batchMode === 'submit' && batchTargets.length === 0
                      ? '再次点击退出批量提交'
                      : undefined
                  }
                  onClick={() => {
                    if (batchMode !== 'submit') {
                      setBatchMode('submit')
                      setRowSelection({})
                      return
                    }
                    if (batchSubmitPatients.length > 0) {
                      setBatchSubmitOpen(true)
                      return
                    }
                    setBatchMode(null)
                  }}
                >
                  <FileSignature size={13} />
                  批量提交
                  {batchMode === 'submit' && batchSubmitPatients.length > 0
                    ? `（${batchSubmitPatients.length}）`
                    : ''}
                </button>
              ) : null}
              <button
                className={`btn sm batch-qc-btn ${batchMode === 'qc' ? 'is-active' : ''}`}
                data-ann="doctor-patient-batch-qc"
                type="button"
                title={
                  batchMode === 'qc' && batchTargets.length === 0
                    ? '再次点击退出批量智能质控'
                    : undefined
                }
                onClick={() => {
                  if (batchMode !== 'qc') {
                    setBatchMode('qc')
                    setRowSelection({})
                    return
                  }
                  if (batchQcPatients.length > 0) {
                    setBatchQcOpen(true)
                    return
                  }
                  setBatchMode(null)
                }}
              >
                <Sparkles size={13} />
                批量智能质控
                {batchMode === 'qc' && batchQcPatients.length > 0
                  ? `（${batchQcPatients.length}）`
                  : ''}
              </button>
            </div>
            <span className="selection-hint">{batchHint}</span>
          </div>
        ) : null}

        {loading ? (
          <LoadingState label="正在加载环节质控" />
        ) : error ? (
          <ErrorState description={error} onRetry={load} />
        ) : listTab === 'rectification' ? (
          <>
              <div
                className="data-table-wrap"
                ref={tableWrapRef}
                onScroll={(event) => {
                  if (queueKey) {
                    writeQueueScroll(queueKey, event.currentTarget.scrollTop)
                  }
                }}
              >
                <table
                  className="data-table"
                  data-ann="doctor-rectification-table"
                >
                  <thead>
                    <tr>
                      <th>流水号</th>
                      <th>患者姓名</th>
                      <th>科室</th>
                      <th>{doctorColumnLabel}</th>
                      <th>整改轮次</th>
                      <th>本轮质控得分</th>
                      <th>本轮高危问题数</th>
                      <th>标注问题数</th>
                      <th>整改状态</th>
                      <th>本轮意见时间</th>
                      <th>本轮意见</th>
                      <th>医生提交时间</th>
                      <th>医生整改说明</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedRectificationRows.map((message) => {
                      const intro = rectificationRoundIntro(message, messages)
                      return (
                        <tr key={message.id} data-row-lsh={message.lsh}>
                          <td>
                            <button
                              className="record-link"
                              type="button"
                              onClick={() =>
                                openRecord(message.lsh, {
                                  panel: 'rectification',
                                  roundId: message.roundId,
                                })
                              }
                            >
                              {message.lsh}
                            </button>
                          </td>
                          <td>{message.patientName}</td>
                          <td>{patientByLsh.get(message.lsh)?.dept ?? '-'}</td>
                          <td>{message.doctorName}</td>
                          <td>第 {message.roundNo} 轮</td>
                          <td>{message.qcScore ?? '-'}</td>
                          <td>
                            {message.qcHighCount != null ? (
                              <span className="tag red">{message.qcHighCount}</span>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td>{countMarkedIssues(message)}</td>
                          <td>
                            <StatusTag
                              value={rectificationStatusLabel(message.status)}
                            />
                          </td>
                          <td>{intro.time}</td>
                          <td>
                            <strong>{intro.label}：</strong>
                            {intro.text || '-'}
                          </td>
                          <td>{message.doctorSubmitTime ?? '-'}</td>
                          <td>{message.doctorNote ?? '-'}</td>
                          <td
                            className="actions"
                            data-ann="doctor-rectification-row-actions"
                          >
                            <button
                              className={`btn sm ${
                                message.status === '待整改' ? 'primary' : ''
                              }`}
                              type="button"
                              onClick={() =>
                                openRecord(message.lsh, {
                                  panel: 'rectification',
                                  roundId: message.roundId,
                                })
                              }
                            >
                              {message.status === '待整改' ? '去整改' : '查看'}
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <DoctorTablePagination
                total={filteredRectificationRows.length}
                page={rectificationPage}
                pageSize={rectificationPageSize}
                onPageChange={setRectificationPage}
                onPageSizeChange={(nextPageSize) => {
                  setRectificationPageSize(nextPageSize)
                  setRectificationPage(1)
                }}
              />
          </>
        ) : (
          <>
            <div
              className="data-table-wrap"
              ref={tableWrapRef}
              onScroll={(event) => {
                if (queueKey) {
                  writeQueueScroll(queueKey, event.currentTarget.scrollTop)
                }
              }}
            >
              <table className="data-table" data-ann="doctor-patient-table">
                <thead>
                  {table.getHeaderGroups().map((group) => (
                    <tr key={group.id}>
                      {group.headers.map((header) => (
                        <th key={header.id}>
                          {flexRender(header.column.columnDef.header, header.getContext())}
                        </th>
                      ))}
                    </tr>
                  ))}
                </thead>
                <tbody>
                  {table.getRowModel().rows.map((row) => (
                    <tr key={row.id} data-row-lsh={row.original.lsh}>
                      {row.getVisibleCells().map((cell) => (
                        <td
                          key={cell.id}
                          className={cell.column.id === 'actions' ? 'actions' : undefined}
                        >
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <TablePagination
              total={filtered.length}
              page={table.getState().pagination.pageIndex + 1}
              pageSize={pagination.pageSize}
              onPageChange={(page) => table.setPageIndex(page - 1)}
              onPageSizeChange={(pageSize) =>
                setPagination({ pageIndex: 0, pageSize })
              }
            />
          </>
        )}
      </section>

      <ElectronicSignatureModal
        open={batchSubmitOpen}
        action="submit-records"
        actionLabel="提交"
        signerName={session?.user.name ?? '-'}
        signerRole={session?.user.roleName}
        recordIds={batchSubmitPatients.map((patient) => patient.lsh)}
        details={[
          { label: '签名事项', value: '提交病历' },
          { label: '提交病历', value: `${batchSubmitPatients.length} 份` },
        ]}
        records={batchSubmitPatients.map((patient) => ({
          name: patient.name,
          lsh: patient.lsh,
          dept: patient.dept,
          doctorName: patient.doctorName,
        }))}
        onClose={() => setBatchSubmitOpen(false)}
        onSigned={async () => {
          for (const patient of batchSubmitPatients) {
            await dataService.submitPatient(patient.lsh)
          }
          push(`已完成 ${batchSubmitPatients.length} 份病历的电子签名并提交`)
          setBatchSubmitOpen(false)
          setRowSelection({})
          setBatchMode(null)
          load(true)
        }}
      />

      <ConfirmDialog
        open={batchQcOpen}
        title="批量智能质控"
        confirmText="开始质控"
        onCancel={() => setBatchQcOpen(false)}
        onConfirm={async () => {
          try {
            await dataService.triggerDoctorQcBatch(
              batchQcPatients.map((patient) => patient.lsh),
            )
            push(
              `已发起 ${batchQcPatients.length} 份智能质控`,
            )
            setBatchQcOpen(false)
            setRowSelection({})
            setBatchMode(null)
            load(true)
          } catch (reason) {
            push(reason instanceof Error ? reason.message : '批量质控失败')
          }
        }}
      >
        已选择 {batchQcPatients.length} 份符合条件的病历，将发起智能质控。
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(cancelTaskTarget)}
        title="取消质控"
        confirmText="确认取消"
        danger
        onCancel={() => setCancelTaskTarget(null)}
        onConfirm={() => {
          if (!cancelTaskTarget) return
          void dataService
            .updateQcTaskStatus(
              cancelTaskTarget.id,
              'cancelled',
              '医生手动取消',
            )
            .then((next) => {
              setTasks((current) =>
                current.map((item) =>
                  item.id === next.id ? next : item,
                ),
              )
              setCancelTaskTarget(null)
              load(true)
            })
            .catch((reason) =>
              push(
                reason instanceof Error ? reason.message : '取消失败',
              ),
            )
        }}
      >
        <p className="confirm-message">确认取消该病历的质控任务？</p>
      </ConfirmDialog>
    </div>
  )
}

function DocumentFieldRow({
  field,
  editing,
  onChange,
  highlight,
  fieldHistory,
  onFieldBlur,
}: {
  field: DocumentField
  editing: boolean
  onChange: (value: string) => void
  highlight?: 'high' | 'review'
  fieldHistory?: FieldModificationHistory
  onFieldBlur?: () => void
}) {
  const [historyOpen, setHistoryOpen] = useState(false)
  const [historyPinned, setHistoryPinned] = useState(false)
  const [expandedRound, setExpandedRound] = useState<string | null>(null)
  const [popoverPosition, setPopoverPosition] = useState({
    left: 12,
    top: 12,
    width: 360,
    maxHeight: 360,
  })
  const fieldRowRef = useRef<HTMLDivElement>(null)
  const historyTriggerRef = useRef<HTMLButtonElement>(null)
  const historyPopoverRef = useRef<HTMLDivElement>(null)
  const closeTimerRef = useRef<number | null>(null)

  const clearCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
  }

  const positionHistoryPopover = (measuredHeight?: number) => {
    const rowRect = fieldRowRef.current?.getBoundingClientRect()
    if (!rowRect) return
    const viewportPadding = 12
    const gap = 8
    const width = Math.min(400, window.innerWidth - viewportPadding * 2)
    const left = Math.max(
      viewportPadding,
      Math.min(rowRect.left, window.innerWidth - width - viewportPadding),
    )
    const naturalHeight =
      measuredHeight ?? Math.min(360, window.innerHeight - viewportPadding * 2)
    const spaceBelow = window.innerHeight - rowRect.bottom - gap - viewportPadding
    const spaceAbove = rowRect.top - gap - viewportPadding
    const placeBelow = spaceBelow >= naturalHeight || spaceBelow >= spaceAbove
    const availableHeight = Math.max(160, placeBelow ? spaceBelow : spaceAbove)
    const maxHeight = Math.min(420, availableHeight)
    const top = placeBelow
      ? rowRect.bottom + gap
      : Math.max(
          viewportPadding,
          rowRect.top - gap - Math.min(naturalHeight, maxHeight),
        )
    setPopoverPosition({ left, top, width, maxHeight })
  }

  const openHistory = () => {
    clearCloseTimer()
    positionHistoryPopover()
    setHistoryOpen(true)
  }

  const scheduleHistoryClose = () => {
    if (historyPinned) return
    clearCloseTimer()
    closeTimerRef.current = window.setTimeout(() => setHistoryOpen(false), 120)
  }

  useEffect(() => {
    if (!historyOpen || !historyPinned) return
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Node
      if (
        !historyTriggerRef.current?.contains(target) &&
        !historyPopoverRef.current?.contains(target)
      ) {
        setHistoryPinned(false)
        setHistoryOpen(false)
      }
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [historyOpen, historyPinned])

  useEffect(() => {
    if (!historyOpen) return
    const closeOnViewportChange = (event: Event) => {
      if (
        event.type === 'scroll' &&
        event.target instanceof Node &&
        historyPopoverRef.current?.contains(event.target)
      ) {
        return
      }
      setHistoryPinned(false)
      setHistoryOpen(false)
    }
    window.addEventListener('resize', closeOnViewportChange)
    window.addEventListener('scroll', closeOnViewportChange, true)
    return () => {
      window.removeEventListener('resize', closeOnViewportChange)
      window.removeEventListener('scroll', closeOnViewportChange, true)
    }
  }, [historyOpen])

  useLayoutEffect(() => {
    if (!historyOpen) return
    const measuredHeight = historyPopoverRef.current?.getBoundingClientRect().height
    if (measuredHeight) positionHistoryPopover(measuredHeight)
  }, [historyOpen])

  useEffect(
    () => () => {
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current)
    },
    [],
  )

  return (
    <div
      ref={fieldRowRef}
      className={`field-row ${highlight ? `field-highlight ${highlight}` : ''}`}
      data-field-key={field.key}
    >
      <label className="field-label">
        {fieldHistory ? (
          <button
            ref={historyTriggerRef}
            type="button"
            className="field-history-trigger"
            aria-label={`查看${field.label}字段修改记录`}
            aria-expanded={historyOpen}
            aria-haspopup="dialog"
            title="查看字段修改记录"
            onMouseEnter={openHistory}
            onMouseLeave={scheduleHistoryClose}
            onFocus={openHistory}
            onBlur={(event) => {
              if (!historyPopoverRef.current?.contains(event.relatedTarget as Node)) {
                scheduleHistoryClose()
              }
            }}
            onClick={() => {
              if (historyPinned) {
                setHistoryPinned(false)
                setHistoryOpen(false)
              } else {
                setHistoryPinned(true)
                openHistory()
              }
            }}
          >
            <span className="field-history-dot" />
          </button>
        ) : null}
        <span className="field-label-text">{field.label}</span>
      </label>
      {editing ? (
        field.multiline ? (
          <textarea
            value={field.value}
            onChange={(event) => onChange(event.target.value)}
            onBlur={onFieldBlur}
          />
        ) : (
          <input
            value={field.value}
            onChange={(event) => onChange(event.target.value)}
            onBlur={onFieldBlur}
          />
        )
      ) : (
        <div className="field-value">{field.value}</div>
      )}
      {fieldHistory && historyOpen
        ? createPortal(
            <div
              ref={historyPopoverRef}
              className="field-history-popover"
              style={{
                left: popoverPosition.left,
                top: popoverPosition.top,
                width: popoverPosition.width,
                maxHeight: popoverPosition.maxHeight,
              }}
              role="dialog"
              aria-label={`${field.label}字段修改记录`}
              onMouseEnter={clearCloseTimer}
              onMouseLeave={scheduleHistoryClose}
              onFocusCapture={clearCloseTimer}
              onBlurCapture={(event) => {
                const target = event.relatedTarget as Node | null
                if (
                  !historyTriggerRef.current?.contains(target) &&
                  !historyPopoverRef.current?.contains(target)
                ) {
                  scheduleHistoryClose()
                }
              }}
            >
              <div className="field-history-head">
                <div>
                  <strong>字段修改记录</strong>
                  <span>{field.label}</span>
                </div>
                <button
                  type="button"
                  className="field-history-close"
                  aria-label="关闭字段修改记录"
                  onClick={() => {
                    setHistoryPinned(false)
                    setHistoryOpen(false)
                  }}
                >
                  <XCircle size={14} />
                </button>
              </div>
              <ol className="field-history-list">
                {fieldHistory.snapshots.map((snapshot) => {
                  const expanded = expandedRound === snapshot.roundId
                  const isLong =
                    snapshot.before.length > 72 ||
                    snapshot.after.length > 72 ||
                    snapshot.before.includes('\n') ||
                    snapshot.after.includes('\n')
                  return (
                    <li key={snapshot.roundId} className="field-history-item">
                      <div className="field-history-meta">
                        <span className="field-history-version">
                          第 {snapshot.roundNo} 轮
                        </span>
                        {snapshot.time ? <time>{snapshot.time}</time> : null}
                      </div>
                      <div className="field-history-diff">
                        <div className="field-history-diff-row">
                        <span className="field-history-diff-label">本轮修改前</span>
                          <p
                            className={`field-history-value ${
                              isLong && !expanded ? 'is-collapsed' : ''
                            }`}
                          >
                            {snapshot.before || '（空）'}
                          </p>
                        </div>
                        <div className="field-history-diff-row">
                          <span className="field-history-diff-label">本轮提交后</span>
                          <p
                            className={`field-history-value ${
                              isLong && !expanded ? 'is-collapsed' : ''
                            }`}
                          >
                            {snapshot.after || '（空）'}
                          </p>
                        </div>
                      </div>
                      {isLong ? (
                        <button
                          type="button"
                          className="field-history-expand"
                          onClick={() =>
                            setExpandedRound(
                              expanded ? null : snapshot.roundId,
                            )
                          }
                        >
                          {expanded ? '收起' : '展开全文'}
                        </button>
                      ) : null}
                    </li>
                  )
                })}
              </ol>
            </div>,
            document.body,
          )
        : null}
    </div>
  )
}

export function DoctorRecordPage() {
  const { lsh = '' } = useParams()
  const { session } = useAuth()
  const { push } = useToast()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const returnTo = searchParams.get('returnTo') ?? '/doctor/patients'
  const rectificationContext =
    searchParams.get('panel') === 'rectification' ||
    returnTo.includes('/doctor/messages') ||
    returnTo.includes('tab=rectification')
  const [patient, setPatient] = useState<PatientVisit | null>(null)
  const [documents, setDocuments] = useState<DocumentNode[]>([])
  const [issues, setIssues] = useState<QcIssue[]>([])
  const [managementIssues, setManagementIssues] = useState<QcIssue[]>([])
  const [managementResult, setManagementResult] =
    useState<ManagementQcSummary | null>(null)
  const [rules, setRules] = useState<QcRule[]>([])
  const [selectedDocId, setSelectedDocId] = useState('')
  const [assistTab, setAssistTab] = useState<'qc' | 'rectification' | 'voice'>(
    searchParams.get('panel') === 'rectification' ||
      (searchParams.get('returnTo') ?? '').includes('/doctor/messages') ||
      (searchParams.get('returnTo') ?? '').includes('tab=rectification')
      ? 'rectification'
      : 'qc',
  )
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [qcRunState, setQcRunState] = useState<
    'idle' | 'queued' | 'running' | 'done' | 'failed' | 'cancelled'
  >('idle')
  const [latestQcAt, setLatestQcAt] = useState('')
  const [issueFilter, setIssueFilter] = useState<'all' | 'high' | 'review'>('all')
  const [evidenceIssue, setEvidenceIssue] = useState<QcIssue | null>(null)
  const [oneClickIssue, setOneClickIssue] = useState<QcIssue | null>(null)
  const [fieldHistoryTick, setFieldHistoryTick] = useState(0)
  const [falsePositiveIssue, setFalsePositiveIssue] = useState<QcIssue | null>(null)
  const [falsePositiveReason, setFalsePositiveReason] = useState('')
  const [highlight, setHighlight] = useState<{
    docId: string
    fieldKey?: string
    severity: QcIssue['severity']
  } | null>(null)
  const [voiceState, setVoiceState] = useState<VoiceState>('idle')
  const [voiceSeconds, setVoiceSeconds] = useState(0)
  const [voiceSegments, setVoiceSegments] = useState<Array<{ text: string; at: number }>>([])
  const [voiceFields, setVoiceFields] = useState<VoiceField[]>([])
  const [voiceRecords, setVoiceRecords] = useState<VoiceRecord[]>([])
  const [voiceDrawerOpen, setVoiceDrawerOpen] = useState(false)
  const [voiceRecordId, setVoiceRecordId] = useState<string | null>(null)
  const [expandedVoiceId, setExpandedVoiceId] = useState<string | null>(null)
  const [voiceConfirm, setVoiceConfirm] = useState<'finish' | 'discard' | null>(null)
  const [messages, setMessages] = useState<RectificationMessage[]>([])
  const [undoStack, setUndoStack] = useState<DocumentNode[][]>([])
  const [redoStack, setRedoStack] = useState<DocumentNode[][]>([])
  const [saveState, setSaveState] = useState<SaveUiState>({
    status: 'saved',
    savedAt: '10:26',
  })
  const [dirty, setDirty] = useState(false)
  const documentsRef = useRef<DocumentNode[]>([])
  const dirtyRef = useRef(false)
  const selectedDocIdRef = useRef('')
  const editRevisionRef = useRef(0)
  const dirtySinceRef = useRef<number | null>(null)
  const saveInFlightRef = useRef<Promise<unknown> | null>(null)
  const hisBaseVersionsRef = useRef<Record<string, number>>({})
  const refreshHisBaselineRef = useRef(false)
  const autoSaveDraftRef = useRef<() => Promise<boolean>>(async () => false)
  const restoredDraftRef = useRef(false)
  const [signOpen, setSignOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [conflictOpen, setConflictOpen] = useState(false)
  const [leaveDialog, setLeaveDialog] = useState<
    'his' | 'save_failed' | 'conflict' | null
  >(null)
  const leaveResolverRef = useRef<((proceed: boolean) => void) | null>(null)
  const saveStateRef = useRef(saveState)
  const [rectificationActions, setRectificationActions] = useState<
    Record<string, 'fixed'>
  >({})
  const [rectificationNote, setRectificationNote] = useState('')
  const [rectificationSignOpen, setRectificationSignOpen] = useState(false)

  const load = (silent = false) => {
    if (!silent) {
      setLoading(true)
      setError('')
    }
    dataService
      .getRecordContext(lsh)
      .then(({
        patient: nextPatient,
        documents: nextDocuments,
        hisVersions: nextHisVersions,
        issues: nextIssues,
        managementIssues: nextManagementIssues,
        managementResult: nextManagementResult,
        rules: nextRules,
        messages: nextMessages,
      }) => {
        setPatient(nextPatient)
        setManagementResult(nextManagementResult)
        if (
          refreshHisBaselineRef.current ||
          Object.keys(hisBaseVersionsRef.current).length === 0
        ) {
          hisBaseVersionsRef.current = { ...nextHisVersions }
        } else {
          nextDocuments.forEach((document) => {
            if (hisBaseVersionsRef.current[document.id] == null) {
              hisBaseVersionsRef.current[document.id] =
                nextHisVersions[document.id] ?? 1
            }
          })
        }
        refreshHisBaselineRef.current = false
        if (!silent) {
          const saved = readDocumentSnapshot(DOCUMENT_SAVED_STORE)[lsh]
          const serverDraft = readDocumentSnapshot(SERVER_DOCUMENT_DRAFT_STORE)[lsh]
          const localBackup = readDocumentSnapshot(DOCUMENT_LOCAL_BACKUP_STORE)[lsh]
          const saveMeta = readDocumentSaveMeta(lsh)
          const currentDocId =
            selectedDocIdRef.current || nextDocuments[0]?.id || ''
          const hasLocalState = Boolean(saved || serverDraft || localBackup)
          const baselineVersion =
            hisBaseVersionsRef.current[currentDocId] ??
            nextHisVersions[currentDocId] ??
            1
          const hisVersionChanged = Boolean(
            hasLocalState &&
              saveMeta?.hisVersion != null &&
              baselineVersion > saveMeta.hisVersion,
          )
          if (hisVersionChanged) {
            setDocuments(nextDocuments)
            editRevisionRef.current = 0
            dirtyRef.current = false
            setDirty(false)
            dirtySinceRef.current = null
            setSaveState({
              status: 'saved',
              savedAt: saveMeta?.savedAt ?? '10:26',
              hisSyncedAt: saveMeta?.hisSyncedAt,
            })
            setConflictOpen(true)
            push('HIS 文书版本已更新，请重新加载最新内容')
          } else {
            let restored = applyDocumentSnapshot(nextDocuments, saved)
            restored = applyDocumentSnapshot(restored, serverDraft)
            restored = applyDocumentSnapshot(restored, localBackup)
            setDocuments(restored)
            editRevisionRef.current = 0
            if (localBackup) {
              dirtyRef.current = true
              setDirty(true)
              dirtySinceRef.current = Date.now()
              setSaveState({ status: 'unsaved' })
              if (!restoredDraftRef.current) {
                restoredDraftRef.current = true
                push('已恢复本地临时备份，尚未保存到本系统')
              }
            } else if (serverDraft) {
              dirtyRef.current = false
              setDirty(false)
              dirtySinceRef.current = null
              setSaveState({
                status: 'draft_saved',
                savedAt: saveMeta?.mode === 'draft' ? saveMeta.savedAt : undefined,
              })
              if (!restoredDraftRef.current) {
                restoredDraftRef.current = true
                push('已恢复本系统草稿')
              }
            } else {
              dirtyRef.current = false
              setDirty(false)
              dirtySinceRef.current = null
              setSaveState({
                status: 'saved',
                savedAt: saveMeta?.savedAt ?? '10:26',
                hisSyncedAt: saveMeta?.hisSyncedAt,
              })
            }
          }
        }
        setIssues(nextIssues)
        setManagementIssues(nextManagementIssues)
        setRules(nextRules)
        setMessages(nextMessages)
        setQcRunState(
          nextPatient.qcStatus === 'done'
            ? 'done'
            : nextPatient.qcStatus === 'queued'
              ? 'queued'
            : nextPatient.qcStatus === 'running'
              ? 'running'
              : nextPatient.qcStatus === 'failed'
                ? 'failed'
              : nextPatient.qcStatus === 'cancelled'
                ? 'cancelled'
                : 'idle',
        )
        setLatestQcAt(clockText(nextPatient.latestQcTime))
        if (!silent) {
          setSelectedDocId((current) =>
            nextDocuments.some((document) => document.id === current)
              ? current
              : nextDocuments[0]?.id || '',
          )
        }
      })
      .catch((reason) => {
        if (!silent) {
          setError(reason instanceof Error ? reason.message : '加载失败')
        }
      })
      .finally(() => {
        if (!silent) setLoading(false)
      })
  }

  useEffect(() => {
    load()
  }, [lsh])

  useEffect(() => {
    if (loading || documents.length === 0) return
    const patientRounds = messages
      .filter((message) => message.lsh === lsh)
      .sort(
        (a, b) =>
          b.roundNo - a.roundNo || b.feedbackTime.localeCompare(a.feedbackTime),
      )
    ensurePrototypeFieldHistory({
      lsh,
      documents,
      rounds: patientRounds,
      issues: managementIssues,
    })
    const pendingRound = patientRounds
      .find((message) => message.status === '待整改')
    if (pendingRound) {
      ensureRoundFieldBaselines(
        lsh,
        pendingRound.roundId,
        documents,
        clockText(pendingRound.reviewTime ?? pendingRound.feedbackTime),
      )
    }
  }, [documents, loading, lsh, managementIssues, messages])

  useEffect(() => {
    documentsRef.current = documents
  }, [documents])

  useEffect(() => {
    selectedDocIdRef.current = selectedDocId
  }, [selectedDocId])

  useEffect(() => {
    const refresh = () => setFieldHistoryTick((current) => current + 1)
    window.addEventListener(FIELD_HISTORY_CHANGED_EVENT, refresh)
    return () => window.removeEventListener(FIELD_HISTORY_CHANGED_EVENT, refresh)
  }, [])

  useEffect(() => {
    dirtyRef.current = dirty
  }, [dirty])

  useEffect(() => {
    saveStateRef.current = saveState
  }, [saveState])

  useEffect(() => {
    if (searchParams.get('panel') === 'rectification' || rectificationContext) {
      setAssistTab('rectification')
      return
    }
    setAssistTab((current) => (current === 'voice' ? current : 'qc'))
  }, [
    lsh,
    rectificationContext,
    searchParams.get('panel'),
    searchParams.get('returnTo'),
  ])

  useEffect(() => {
    if (loading || !dirty) return
    const timer = window.setTimeout(() => {
      writeDocumentSnapshot(DOCUMENT_LOCAL_BACKUP_STORE, lsh, documents)
    }, 600)
    return () => window.clearTimeout(timer)
  }, [documents, dirty, lsh, loading])

  useEffect(() => {
    const flushLocalBackup = () => {
      if (dirtyRef.current) {
        writeDocumentSnapshot(DOCUMENT_LOCAL_BACKUP_STORE, lsh, documentsRef.current)
      }
    }
    const flushWhenHidden = () => {
      if (document.visibilityState === 'hidden') flushLocalBackup()
    }
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('pagehide', flushLocalBackup)
    window.addEventListener('beforeunload', warnBeforeUnload)
    document.addEventListener('visibilitychange', flushWhenHidden)
    return () => {
      window.removeEventListener('pagehide', flushLocalBackup)
      window.removeEventListener('beforeunload', warnBeforeUnload)
      document.removeEventListener('visibilitychange', flushWhenHidden)
    }
  }, [lsh])

  useEffect(() => {
    const refresh = () => load(true)
    window.addEventListener('qc:patients-changed', refresh)
    window.addEventListener('qc:messages-changed', refresh)
    return () => {
      window.removeEventListener('qc:patients-changed', refresh)
      window.removeEventListener('qc:messages-changed', refresh)
    }
  }, [lsh])

  useEffect(() => {
    if (!highlight) return
    const clear = () => setHighlight(null)
    const timer = window.setTimeout(clear, 8000)
    const clickTimer = window.setTimeout(() => {
      window.addEventListener('click', clear, { once: true })
    }, 0)
    let firstFrame = 0
    let secondFrame = 0
    firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => {
        const target = document.querySelector(
          highlight.fieldKey
            ? `[data-field-key="${highlight.fieldKey}"]`
            : '.record-document-surface',
        ) as HTMLElement | null
        target?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      })
    })
    return () => {
      window.clearTimeout(timer)
      window.clearTimeout(clickTimer)
      cancelAnimationFrame(firstFrame)
      cancelAnimationFrame(secondFrame)
      window.removeEventListener('click', clear)
    }
  }, [highlight, selectedDocId])

  useEffect(() => {
    if (voiceState !== 'recording') return
    const timer = window.setInterval(() => {
      setVoiceSeconds((current) => current + 1)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [voiceState])

  useEffect(() => {
    if (voiceState !== 'recording') return
    const segments = [
      '患者三天前无明显诱因出现胃脘胀满。',
      '进食后加重，伴嗳气，无恶心呕吐。',
      '既往有慢性胃炎病史，近期未规律服药。',
      '查体腹软，上腹轻压痛，无反跳痛。',
      '舌淡红，苔薄白，脉弦。',
    ]
    if (voiceSeconds > 0) {
      setVoiceSegments((current) =>
        current.length < segments.length
          ? [...current, { text: segments[current.length], at: voiceSeconds }]
          : current,
      )
    }
  }, [voiceSeconds, voiceState])

  useEffect(() => {
    if (!voiceRecordId) return
    setVoiceRecords((current) =>
      current.map((record) =>
        record.id === voiceRecordId
          ? {
              ...record,
              duration: voiceSeconds,
              transcript: voiceSegments.map((segment) => segment.text).join(''),
              state: voiceState,
              fields: voiceFields,
            }
          : record,
      ),
    )
  }, [voiceRecordId, voiceFields, voiceSeconds, voiceSegments, voiceState])

  const selectedDoc = documents.find((doc) => doc.id === selectedDocId)
  const isArchived = patient?.archiveStatus === 'archived'
  const qcBusy = qcRunState === 'queued' || qcRunState === 'running'
  const ruleByCode = useMemo(
    () => new Map(rules.map((rule) => [rule.ruleCode, rule])),
    [rules],
  )
  const documentOrder = new Map(documents.map((doc, index) => [doc.id, index]))
  const issueDocumentOrder = (issue: QcIssue) => {
    const primaryDocumentId =
      getIssueTargetDocumentIds(issue, documents)[0] ?? issue.docId
    return documentOrder.get(primaryDocumentId) ?? documents.length
  }
  const sortedIssues = [...issues].sort((a, b) => {
    const severityOrder = Number(b.severity === 'high') - Number(a.severity === 'high')
    if (severityOrder !== 0) return severityOrder
    return issueDocumentOrder(a) - issueDocumentOrder(b)
  })
  const visibleIssues = sortedIssues.filter(
    (issue) => issueFilter === 'all' || issue.severity === issueFilter,
  )
  const highIssueCounts = issues
    .filter((issue) => issue.severity === 'high')
    .reduce<Record<string, number>>((counts, issue) => {
      getIssueTargetDocumentIds(issue, documents).forEach((documentId) => {
        counts[documentId] = (counts[documentId] ?? 0) + 1
      })
      return counts
    }, {})
  const highCount = issues.filter(
    (issue) => issue.severity === 'high',
  ).length
  const reviewCount = issues.filter(
    (issue) => issue.severity === 'review',
  ).length
  const patientRounds = messages
    .filter((message) => message.lsh === lsh)
    .sort((a, b) => b.roundNo - a.roundNo)
  const requestedRoundId = searchParams.get('round')
  const taskId = searchParams.get('task')
  const relatedRound =
    patientRounds.find((message) => message.roundId === requestedRoundId) ??
    (requestedRoundId || taskId ? undefined : patientRounds[0])
  useEffect(() => {
    setRectificationActions({})
  }, [relatedRound?.roundId])
  const rectificationEditable = relatedRound?.status === '待整改' && !isArchived
  const roundIssues = (() => {
    if (!relatedRound) return []
    const roundIssueIds = relatedRound.qcIssueIds ?? relatedRound.issueIds
    const scoped = roundIssueIds
      ? managementIssues.filter((issue) =>
          roundIssueIds.includes(issue.id),
        )
      : managementIssues
    return [...scoped].sort((a, b) => {
      const severityOrder =
        Number(b.severity === 'high') - Number(a.severity === 'high')
      if (severityOrder !== 0) return severityOrder
      return issueDocumentOrder(a) - issueDocumentOrder(b)
    })
  })()
  const issueStateOf = (issueId: string) => {
    const localStatus = rectificationActions[issueId]
    if (localStatus) {
      return {
        status: localStatus,
        at: '',
        roundNo: relatedRound?.roundNo ?? 0,
      }
    }
    const currentRoundState = relatedRound?.issueStates?.[issueId]
    return currentRoundState && relatedRound
      ? { ...currentRoundState, roundNo: relatedRound.roundNo }
      : null
  }
  const editing = Boolean(
    selectedDoc?.editable &&
      patient?.archiveStatus !== 'archived' &&
      !qcBusy &&
      (patient?.submitStatus === 'unsubmitted' || rectificationEditable),
  )
  const voiceEditable = editing
  const voiceSupported =
    patient?.visitType === 'outpatient' &&
    ['门诊初诊记录', '门诊复诊记录', '门急诊记录'].includes(selectedDoc?.name ?? '')
  const hasActiveRound = Boolean(
    relatedRound &&
      ['待整改', '已整改待复核'].includes(relatedRound.status),
  )
  const managementResultView = Boolean(
    patient &&
      !(rectificationContext && relatedRound) &&
      (patient.archiveStatus === 'archived' ||
        (patient.submitStatus === 'submitted' && !hasActiveRound)),
  )
  const managementResultIssues = relatedRound
    ? roundIssues
    : [...managementIssues].sort(
        (a, b) =>
          Number(b.severity === 'high') - Number(a.severity === 'high'),
      )
  const managementHighCount = managementResultIssues.filter(
    (issue) => issue.severity === 'high',
  ).length
  const managementReviewCount = managementResultIssues.filter(
    (issue) => issue.severity === 'review',
  ).length
  const managementQcDisabledReason = isArchived
    ? '病历已归档'
    : patient?.qcStatus === 'queued' || patient?.qcStatus === 'running'
      ? '智能质控运行中'
      : relatedRound?.status === '待整改'
        ? '医生整改中，暂不可发起智能质控'
        : relatedRound?.status === '复核通过'
          ? '本轮已复核通过'
          : '仅质控端可发起智能质控'
  const assistTabs = managementResultView
    ? [{ key: 'qc' as const, label: '整改处理' }]
    : hasActiveRound || (rectificationContext && relatedRound)
      ? [
          {
            key: 'rectification' as const,
            label: hasActiveRound ? '整改消息' : '整改记录',
          },
        ]
      : [
          { key: 'qc' as const, label: '智能质控' },
          ...(patientRounds.length > 0
            ? [{ key: 'rectification' as const, label: '整改记录' }]
            : []),
          ...(voiceSupported && (voiceEditable || voiceRecords.length > 0)
            ? [{ key: 'voice' as const, label: voiceEditable ? '语音录入' : '语音记录' }]
            : []),
        ]
  const assistTabKeys = assistTabs.map((tab) => tab.key).join('|')
  useEffect(() => {
    if (!assistTabs.some((tab) => tab.key === assistTab)) {
      setAssistTab(assistTabs[0]?.key ?? 'qc')
    }
  }, [assistTab, assistTabKeys, assistTabs])
  const qcRunning = qcRunState === 'running'
  const managementQcDone = managementResult?.status === 'done'
  const displayedHighCount = managementResultView
    ? managementQcDone
      ? managementResult?.highCount ?? 0
      : null
    : highCount
  const displayedReviewCount = managementResultView
    ? managementQcDone
      ? managementResult?.reviewCount ?? 0
      : null
    : reviewCount
  const displayedQcScore = managementResultView
    ? managementQcDone
      ? managementResult?.score ?? null
      : null
    : qcRunning || patient?.qcStatus !== 'done'
      ? null
      : patient?.score ?? null
  const qcAllowed = Boolean(
    patient && !qcBusy && canRunDoctorQc(patient, relatedRound),
  )
  const qcLockedReason = isArchived
    ? '病历已归档'
    : qcBusy
      ? '智能质控运行中'
      : relatedRound &&
          ['待整改', '已整改待复核', '复核通过'].includes(relatedRound.status)
        ? '当前处于整改或复核流程中'
        : !qcAllowed
          ? '当前状态暂不可发起智能质控'
          : ''
  const currentDocuments = documents.filter((doc) => doc.contextKind === 'current')
  const historyDocuments = documents.filter((doc) => doc.contextKind === 'history')
  const historyVisits = groupHistoryDocumentVisits(historyDocuments).map(
    (visit) => ({
      ...visit,
      dept: visit.dept || patient?.dept || '',
    }),
  )
  const categoryOrder = DOCUMENT_CATEGORY_ORDER
  const moduleOrderIndex = (module: string) =>
    (DOCUMENT_MODULE_ORDER as readonly string[]).indexOf(module)

  const renderDocumentButton = (doc: DocumentNode) => (
    <div key={doc.id} className={`tree-node-row ${doc.id === selectedDocId ? 'active' : ''}`}>
      <button
        type="button"
        className={`tree-node ${doc.id === selectedDocId ? 'active' : ''}`}
        title={`${doc.name} · ${doc.sourceSystem}${doc.editMode === 'readonly' ? ' · 只读' : ''}`}
        onClick={() => {
          setSelectedDocId(doc.id)
          if (assistTab === 'voice') setAssistTab('qc')
        }}
      >
        <FileText size={12} className="tree-node-icon" />
        <span
          style={{
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {doc.name}
        </span>
        {highIssueCounts[doc.id] ? (
          <span
            className="danger-dot"
            title={`存在 ${highIssueCounts[doc.id]} 项高危问题`}
            aria-label={`存在 ${highIssueCounts[doc.id]} 项高危问题`}
          >
            !
          </span>
        ) : null}
      </button>
    </div>
  )

  const renderCategoryBlock = (
    category: DocumentCategory,
    docs: DocumentNode[],
    contextKey: string,
    isHistory: boolean,
  ) => {
    const categoryDocs = docs.filter((doc) => doc.category === category)
    if (categoryDocs.length === 0) return null
    if (category === '病历文书') {
      const modules = Array.from(new Set(categoryDocs.map((doc) => doc.module))).sort(
        (a, b) => moduleOrderIndex(a) - moduleOrderIndex(b),
      )
      return (
        <TreeDisclosure
          key={`${contextKey}-${category}`}
          className="tree-category"
          label={category}
          level={2}
          defaultOpen={!isHistory}
        >
          {modules.map((module) => (
            <TreeDisclosure
              key={`${contextKey}-${category}-${module}`}
              className="tree-module"
              label={module}
              level={3}
              defaultOpen={!isHistory}
            >
              {categoryDocs
                .filter((doc) => doc.module === module)
                .slice()
                .sort(compareDocumentNodes)
                .map(renderDocumentButton)}
            </TreeDisclosure>
          ))}
        </TreeDisclosure>
      )
    }
    return (
      <TreeDisclosure
        key={`${contextKey}-${category}`}
        className="tree-category"
        label={category}
        level={2}
        defaultOpen={!isHistory && category === '病案首页'}
      >
        {categoryDocs.slice().sort(compareDocumentNodes).map(renderDocumentButton)}
      </TreeDisclosure>
    )
  }

  const renderDocumentCategories = (
    docs: DocumentNode[],
    contextKey: string,
    isHistory = false,
  ) =>
    categoryOrder.map((category) =>
      renderCategoryBlock(category, docs, contextKey, isHistory),
    )

  const runQualityControl = async () => {
    const saveResult = await saveDocuments(false)
    if (!saveResult.saved || !saveResult.hisSynced) return
    setQcRunState('queued')
    setQcRunState('running')
    push('智能质控已发起')
    try {
      const result = await dataService.runDoctorQc(lsh)
      const problemCount = result.issues.length
      setIssues(result.issues)
      setLatestQcAt(clockText(result.latestQcTime))
      setPatient((current) =>
        current
          ? {
              ...current,
              qcStatus: 'done',
              score: result.score,
              latestQcTime: result.latestQcTime,
              highCount: result.issues.filter(
                (issue) => issue.severity === 'high',
              ).length,
              reviewCount: result.issues.filter(
                (issue) => issue.severity === 'review',
              ).length,
            }
          : current,
      )
      setQcRunState('done')
      push(
        problemCount > 0
          ? `质控已完成，当前 ${problemCount} 个问题`
          : result.issues.length === 0
          ? '质控已完成，本次无待处理问题'
          : '质控已完成',
      )
    } catch (reason) {
      setQcRunState('failed')
      push(reason instanceof Error ? reason.message : '质控失败，请重试')
    }
  }

  const applyFieldValue = (
    docId: string,
    fieldKey: string,
    value: string,
    source?: DocumentField['source'],
  ) => {
    setUndoStack((current) => [...current.slice(-29), documents])
    setRedoStack([])
    markDirty()
    setDocuments((current) =>
      current.map((doc) =>
        doc.id === docId
          ? {
              ...doc,
              fields: doc.fields.map((field) =>
                field.key === fieldKey ? { ...field, value, source: source ?? field.source } : field,
              ),
            }
          : doc,
      ),
    )
  }

  const updateField = (key: string, value: string) => {
    applyFieldValue(selectedDocId, key, value)
  }

  const undo = () => {
    const previous = undoStack[undoStack.length - 1]
    if (!previous) return
    setUndoStack((current) => current.slice(0, -1))
    setRedoStack((current) => [...current, documents])
    setDocuments(previous)
    markDirty()
  }

  const redo = () => {
    const next = redoStack[redoStack.length - 1]
    if (!next) return
    setRedoStack((current) => current.slice(0, -1))
    setUndoStack((current) => [...current, documents])
    setDocuments(next)
    markDirty()
  }

  const markDirty = () => {
    editRevisionRef.current += 1
    if (dirtySinceRef.current == null) dirtySinceRef.current = Date.now()
    dirtyRef.current = true
    setDirty(true)
    setSaveState({ status: 'unsaved' })
  }

  const autoSaveDraft = useCallback(async (): Promise<boolean> => {
    if (!dirtyRef.current || saveInFlightRef.current) return false
    const docId = selectedDocIdRef.current || documentsRef.current[0]?.id
    if (!docId) return false
    const snapshot = documentsRef.current
    const revision = editRevisionRef.current
    const run = (async () => {
      try {
        setSaveState((current) => ({
          status: 'saving_draft',
          savedAt: current.status === 'draft_saved' ? current.savedAt : undefined,
        }))
        const result = await dataService.saveDocumentDraft(lsh, docId)
        const savedAt = clockText(result.savedAt) || currentClockText()
        const currentMeta = readDocumentSaveMeta(lsh)
        writeDocumentSnapshot(SERVER_DOCUMENT_DRAFT_STORE, lsh, snapshot)
        writeDocumentSaveMeta(lsh, {
          mode: 'draft',
          savedAt,
          hisSyncedAt: currentMeta?.hisSyncedAt,
          hisVersion: currentMeta?.hisVersion,
        })
        if (editRevisionRef.current === revision) {
          dirtyRef.current = false
          setDirty(false)
          dirtySinceRef.current = null
          clearDocumentSnapshot(DOCUMENT_LOCAL_BACKUP_STORE, lsh)
          setSaveState({ status: 'draft_saved', savedAt })
        } else {
          setSaveState({ status: 'unsaved' })
          window.setTimeout(() => {
            if (dirtyRef.current) void autoSaveDraftRef.current()
          }, 1000)
        }
        return true
      } catch (reason) {
        const message = reason instanceof Error ? reason.message : '保存失败'
        setSaveState({ status: 'error', message })
        return false
      } finally {
        saveInFlightRef.current = null
      }
    })()
    saveInFlightRef.current = run
    return run
  }, [lsh])

  const saveDocuments = useCallback(async (
    notify = true,
    surfaceConflict = true,
  ): Promise<SaveResult> => {
    if (saveInFlightRef.current) {
      await saveInFlightRef.current.catch(() => undefined)
    }
    const docId = selectedDocIdRef.current || documentsRef.current[0]?.id
    if (!docId) return { saved: false, hisSynced: false }
    const snapshot = documentsRef.current
    const revision = editRevisionRef.current
    const baseHisVersion =
      hisBaseVersionsRef.current[docId] ?? readDocumentSaveMeta(lsh)?.hisVersion ?? 1
    const idempotencyKey = `${lsh}:${docId}:${revision}:${Date.now()}`
    setSaving(true)
    const run = (async (): Promise<SaveResult> => {
      try {
        setSaveState({ status: 'saving' })
        const result = await dataService.saveDocument(lsh, docId)
        const savedAt = clockText(result.savedAt) || currentClockText()
        const changedDuringSave = editRevisionRef.current !== revision
        writeDocumentSnapshot(DOCUMENT_SAVED_STORE, lsh, snapshot)
        if (!changedDuringSave) {
          dirtyRef.current = false
          setDirty(false)
          dirtySinceRef.current = null
          clearDocumentSnapshot(SERVER_DOCUMENT_DRAFT_STORE, lsh)
          clearDocumentSnapshot(DOCUMENT_LOCAL_BACKUP_STORE, lsh)
        }
        writeDocumentSaveMeta(lsh, {
          mode: 'saved',
          savedAt,
          hisVersion: baseHisVersion,
        })
        setSaveState({ status: 'saving', savedAt })
        try {
          const synced = await dataService.syncDocumentContentToHis(lsh, docId, {
            baseHisVersion,
            idempotencyKey,
          })
          hisBaseVersionsRef.current[docId] = synced.hisVersion
          const hisSyncedAt = clockText(synced.syncedAt) || currentClockText()
          if (changedDuringSave) {
            writeDocumentSaveMeta(lsh, {
              mode: 'saved',
              savedAt,
              hisSyncedAt,
              hisVersion: synced.hisVersion,
            })
            setSaveState({ status: 'unsaved' })
            return { saved: true, hisSynced: true }
          }
          writeDocumentSaveMeta(lsh, {
            mode: 'saved',
            savedAt,
            hisSyncedAt,
            hisVersion: synced.hisVersion,
          })
          setSaveState({ status: 'saved', savedAt, hisSyncedAt })
          if (notify) push('文书已保存并同步 HIS')
          return { saved: true, hisSynced: true }
        } catch (reason) {
          const message = reason instanceof Error ? reason.message : 'HIS 同步失败'
          const conflict = isHisVersionConflict(reason)
          writeDocumentSaveMeta(lsh, {
            mode: 'saved',
            savedAt,
            hisVersion: baseHisVersion,
            hisSyncFailed: true,
          })
          if (changedDuringSave) {
            setSaveState({ status: 'unsaved' })
          } else if (conflict) {
            setSaveState({ status: 'his_sync_failed', savedAt, message })
          } else {
            setSaveState({ status: 'his_sync_failed', savedAt, message })
            push(`文书已保存到本系统，HIS 同步失败：${message}`)
          }
          if (conflict) {
            if (surfaceConflict) setConflictOpen(true)
            push('HIS 文书版本已更新，本次内容未覆盖最新版本')
          }
          return { saved: true, hisSynced: false, conflict }
        }
      } catch (reason) {
        const message = reason instanceof Error ? reason.message : '保存失败'
        setSaveState({ status: 'error', message })
        if (message.includes('版本')) {
          if (surfaceConflict) setConflictOpen(true)
        } else {
          push(message)
        }
        return {
          saved: false,
          hisSynced: false,
          conflict: message.includes('版本'),
        }
      } finally {
        saveInFlightRef.current = null
        setSaving(false)
      }
    })()
    saveInFlightRef.current = run
    return run
  }, [lsh, push])

  const saveNow = () => {
    void saveDocuments(true)
  }

  const reloadAfterConflict = () => {
    clearDocumentSnapshot(DOCUMENT_SAVED_STORE, lsh)
    clearDocumentSnapshot(SERVER_DOCUMENT_DRAFT_STORE, lsh)
    clearDocumentSnapshot(DOCUMENT_LOCAL_BACKUP_STORE, lsh)
    writeDocumentSaveMeta(lsh, {
      mode: 'saved',
      savedAt: currentClockText(),
    })
    refreshHisBaselineRef.current = true
    setConflictOpen(false)
    dirtyRef.current = false
    setDirty(false)
    dirtySinceRef.current = null
    setSaveState({ status: 'saved', savedAt: currentClockText() })
    load()
  }

  const locateIssue = (issue: QcIssue) => {
    const target = getIssueNavigationTarget(issue, documents)
    if (!target) return
    setSelectedDocId(target.docId)
    setHighlight({
      docId: target.docId,
      fieldKey: target.fieldKey,
      severity: target.severity,
    })
  }

  const issueLocatable = (issue: QcIssue) =>
    Boolean(getIssueNavigationTarget(issue, documents))

  const getIssueFixCheck = (issue: QcIssue) =>
    issueFixCheck(issue, documents, issues, ruleByCode.get(issue.ruleCode))

  const patchIssueState = (
    issueId: string,
    patch: Partial<
      Pick<
        QcIssue,
        'status' | 'falsePositiveReason' | 'ruleFeedbackSubmitted'
      >
    >,
  ) => {
    const apply = (current: QcIssue[]) =>
      current.map((item) => (item.id === issueId ? { ...item, ...patch } : item))
    setIssues(apply)
  }

  const applyIssueFieldFix = (issue: QcIssue) => {
    const check = getIssueFixCheck(issue)
    if (!check.canApply) {
      push(check.reason)
      return false
    }
    const target = getIssueNavigationTarget(issue, documents)
    if (!target?.fieldKey) {
      push('目标字段不存在')
      return false
    }
    setSelectedDocId(target.docId)
    applyFieldValue(
      target.docId,
      target.fieldKey,
      check.value,
      issueSourceLabel(issue),
    )
    return true
  }

  const getIssueFixTitle = (issue: QcIssue) => {
    const check = getIssueFixCheck(issue)
    return check.canApply ? undefined : check.reason
  }
  const openIssueFix = (issue: QcIssue) => {
    const check = getIssueFixCheck(issue)
    if (check.canApply) setOneClickIssue(issue)
    else push(check.reason)
  }

  const openFalsePositive = (issue: QcIssue) => {
    setFalsePositiveIssue(issue)
    setFalsePositiveReason('')
  }

  const submitFalsePositive = async () => {
    if (!falsePositiveIssue || falsePositiveReason.trim().length < 4) return
    try {
      const alreadyFixed = falsePositiveIssue.status === 'fixed'
      await dataService.reportDoctorFalsePositive(
        falsePositiveIssue.id,
        falsePositiveReason.trim(),
      )
      patchIssueState(falsePositiveIssue.id, {
        ...(alreadyFixed ? {} : { status: 'false_positive' as const }),
        falsePositiveReason: falsePositiveReason.trim(),
        ruleFeedbackSubmitted: true,
      })
      setFalsePositiveIssue(null)
      setFalsePositiveReason('')
      push('规则反馈已提交')
    } catch (reason) {
      push(reason instanceof Error ? reason.message : '规则反馈提交失败，请重试')
    }
  }

  const startVoiceRecording = () => {
    if (!voiceEditable) return
    const id = `voice-${Date.now()}`
    setVoiceRecordId(id)
    setVoiceSeconds(0)
    setVoiceSegments([])
    setVoiceFields([])
    setVoiceState('recording')
    setVoiceRecords((current) => [
      {
        id,
        patientName: patient?.name ?? '未知患者',
        createdAt: voiceRecordTime(),
        duration: 0,
        state: 'recording',
        transcript: '',
      },
      ...current,
    ])
  }

  const toggleVoiceRecording = () => {
    if (!voiceEditable) return
    if (voiceState === 'recording') {
      setVoiceState('paused')
      return
    }
    if (voiceState === 'paused') {
      setVoiceState('recording')
      return
    }
    startVoiceRecording()
  }

  const finishVoiceRecording = () => {
    if (voiceSegments.length === 0) {
      setVoiceSegments([
        {
          text: '患者三天前无明显诱因出现胃脘胀满。',
          at: Math.max(1, voiceSeconds),
        },
      ])
    }
    setVoiceState('transcribed')
    setVoiceConfirm(null)
  }

  const discardVoiceRecording = () => {
    setVoiceState('discarded')
    setVoiceConfirm(null)
  }

  const extractVoiceFields = async () => {
    if (!voiceEditable) return
    const documentAtStart = selectedDoc
    setVoiceState('recognizing')
    await new Promise((resolve) => window.setTimeout(resolve, 900))
    const findSegment = (pattern: RegExp) =>
      voiceSegments.find((segment) => pattern.test(segment.text))?.text ?? ''
    const stomachSegment = findSegment(/胃脘胀满/)
    const aggravatingSegment = findSegment(/进食后加重/)
    const historySegment = findSegment(/既往|病史/)
    const tongueSegment = findSegment(/舌.*脉/)
    const extracted: Record<string, { value: string; quote: string }> = {}
    if (stomachSegment) {
      extracted.chief_complaint = {
        value: '胃脘胀满3天。',
        quote: stomachSegment,
      }
      extracted.present_illness = {
        value: [stomachSegment, aggravatingSegment].filter(Boolean).join(''),
        quote: [stomachSegment, aggravatingSegment].filter(Boolean).join(''),
      }
    }
    if (historySegment) {
      extracted.past_history = {
        value: '慢性胃炎病史，近期未规律服药。',
        quote: historySegment,
      }
    }
    if (tongueSegment) {
      extracted.tcm_four_diagnosis = {
        value: '舌淡红，苔薄白，脉弦。',
        quote: tongueSegment,
      }
    }
    const next = (documentAtStart?.fields ?? []).flatMap((field) => {
      const result = extracted[field.key]
      if (!result?.value.trim()) return []
      return [
        {
          key: field.key,
          label: field.label,
          value: result.value,
          quote: result.quote,
          selected: true,
        },
      ]
    })
    setVoiceFields(next)
    setVoiceState('review')
  }

  const applyVoiceFields = () => {
    if (!voiceEditable) return
    if (!selectedDoc) return
    const selected = voiceFields.filter((field) => field.selected)
    if (selected.length === 0) {
      push('请至少选择一个字段')
      return
    }
    setUndoStack((current) => [...current.slice(-29), documents])
    setRedoStack([])
    setDocuments((current) =>
      current.map((doc) =>
        doc.id === selectedDoc.id
          ? {
              ...doc,
              fields: doc.fields.map((field) => {
                const match = selected.find((item) => item.key === field.key)
                return match
                  ? { ...field, value: match.value, source: '语音' }
                  : field
              }),
            }
          : doc,
      ),
    )
    markDirty()
    setVoiceState('applied')
    push('语音内容已回填，将自动保存到本系统草稿')
  }

  useEffect(() => {
    if (loading) return
    if (assistTab === 'rectification' && !relatedRound) setAssistTab('qc')
    if (assistTab === 'voice' && !voiceSupported) setAssistTab('qc')
  }, [assistTab, loading, relatedRound, voiceSupported])

  useEffect(() => {
    autoSaveDraftRef.current = autoSaveDraft
  }, [autoSaveDraft])

  useEffect(() => {
    if (loading || !dirty) return
    const timer = window.setTimeout(() => {
      void autoSaveDraftRef.current()
    }, AUTO_SAVE_IDLE_MS)
    return () => window.clearTimeout(timer)
  }, [documents, dirty, lsh, loading])

  useEffect(() => {
    if (loading || !dirty) return
    const startedAt = dirtySinceRef.current ?? Date.now()
    dirtySinceRef.current = startedAt
    const remaining = Math.max(0, AUTO_SAVE_MAX_MS - (Date.now() - startedAt))
    const timer = window.setTimeout(() => {
      void autoSaveDraftRef.current()
    }, remaining)
    return () => window.clearTimeout(timer)
  }, [dirty, lsh, loading])

  const openLeaveDialog = (
    kind: 'his' | 'save_failed' | 'conflict',
  ): Promise<boolean> =>
    new Promise<boolean>((resolve) => {
      leaveResolverRef.current = resolve
      setLeaveDialog(kind)
    })

  const finishLeaveResolution = (proceed: boolean) => {
    const resolve = leaveResolverRef.current
    leaveResolverRef.current = null
    setLeaveDialog(null)
    resolve?.(proceed)
  }

  const retrySaveAndLeave = async () => {
    const resolve = leaveResolverRef.current
    setLeaveDialog(null)
    const result = await saveDocuments(false, false)
    if (!result.saved || result.conflict || dirtyRef.current) {
      setConflictOpen(false)
      setLeaveDialog(result.conflict ? 'conflict' : 'save_failed')
      return
    }
    if (!result.hisSynced) {
      setLeaveDialog('his')
      return
    }
    leaveResolverRef.current = null
    resolve?.(true)
  }

  useEffect(() => {
    registerLeaveGuard(async () => {
      if (
        !dirtyRef.current &&
        saveStateRef.current.status !== 'his_sync_failed'
      ) {
        return true
      }
      setConflictOpen(false)
      const result = await saveDocuments(false, false)
      if (!result.saved || result.conflict || dirtyRef.current) {
        return openLeaveDialog(result.conflict ? 'conflict' : 'save_failed')
      }
      if (!result.hisSynced) return openLeaveDialog('his')
      return true
    })
    return () => {
      registerLeaveGuard(null)
      const resolve = leaveResolverRef.current
      leaveResolverRef.current = null
      resolve?.(false)
    }
  }, [lsh, saveDocuments])

  if (loading) return <LoadingState label="正在加载病历" />
  if (error || !patient) return <ErrorState description={error} onRetry={load} />

  const hasActiveRectification = ['待整改', '已整改待复核'].includes(
    relatedRound?.status ?? '',
  )
  const submitDisabledReason = isArchived
    ? '病历已归档'
    : qcBusy
      ? '智能质控运行中'
      : hasActiveRectification
        ? '请通过整改消息提交'
        : patient.submitStatus === 'submitted'
            ? '已提交，如需修改请联系管理端退回'
          : ''
  const saveStatusLabel = (() => {
    const savedClock = saveState.savedAt ? ` ${saveState.savedAt}` : ''
    if (saveState.status === 'unsaved') return '未保存'
    if (saveState.status === 'saving_draft') return '正在保存草稿…'
    if (saveState.status === 'draft_saved') return `草稿已保存${savedClock}`
    if (saveState.status === 'saving') {
      return saveState.savedAt ? '正在同步 HIS…' : '正在保存…'
    }
    if (saveState.status === 'his_sync_failed') {
      return `已保存${savedClock} · HIS 同步失败`
    }
    if (saveState.status === 'error') {
      return `保存失败${saveState.message ? `：${saveState.message}` : ''}`
    }
    if (saveState.hisSyncedAt) {
      return `已保存${savedClock} · 已同步 HIS ${saveState.hisSyncedAt}`
    }
    return `已保存${savedClock}`
  })()
  const saveButtonLabel = saving
    ? saveState.status === 'saving' && saveState.savedAt
      ? '同步中'
      : '保存中'
    : '保存'

  return (
    <div className="page-stack record-page">
      <div
        className={`record-layout${assistTabs.length === 0 ? ' record-layout-no-assist' : ''}`}
      >
        <section className="record-panel">
          <div className="record-context">
            <div className="patient-title">
              <h2>
                {patient.name}
                <span className="patient-dept">{patient.dept}</span>
              </h2>
            </div>
            <div className="patient-meta">
              <span>{patient.lsh}</span>
              <span>
                {patient.sex} · {patient.age}岁
              </span>
              {patient.bedNo ? <span>{patient.bedNo}</span> : null}
            </div>
          </div>
          <div className="record-main single-pane">
            <div className="doc-tree" data-ann="doctor-record-doc-tree" style={{ borderRight: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '2px 6px 8px' }}>
                <strong style={{ fontSize: 12 }}>文书目录</strong>
              </div>
              <TreeDisclosure
                className="tree-group"
                label="本次记录"
                level={1}
                defaultOpen
              >
                {renderDocumentCategories(currentDocuments, 'current')}
              </TreeDisclosure>
              <TreeDisclosure
                className="tree-group"
                label="历史资料"
                level={1}
                defaultOpen={false}
              >
                {historyVisits.length > 0 ? (
                  historyVisits.map((visit) => (
                    <TreeDisclosure
                      className="tree-visit"
                      key={visit.key}
                      level={2}
                      label={
                        <>
                          {visit.visitTime ? `${visit.visitTime} · ` : ''}
                          {visit.dept} · {visit.key}
                        </>
                      }
                    >
                      {renderDocumentCategories(visit.docs, `history-${visit.key}`, true)}
                    </TreeDisclosure>
                  ))
                ) : (
                  <div className="tree-empty">暂无历史资料</div>
                )}
              </TreeDisclosure>
            </div>
          </div>
        </section>

        <section className="record-panel">
          <div className="record-context">
            <div className="record-context-main">
              <div className="patient-title">
                <h2>{selectedDoc?.name ?? '文书'}</h2>
                {selectedDoc?.displayMode === 'readonly' ? (
                  <span className="tag">只读</span>
                ) : null}
              </div>
              <div className="record-actions" data-ann="doctor-record-actions">
                <button className="btn sm" data-ann="doctor-record-undo" type="button" disabled={!editing || undoStack.length === 0} onClick={undo}>
                  <Undo2 size={13} />
                  撤销
                </button>
                <button className="btn sm" data-ann="doctor-record-redo" type="button" disabled={!editing || redoStack.length === 0} onClick={redo}>
                  <Redo2 size={13} />
                  重做
                </button>
                <button
                  className="btn sm"
                  data-ann="doctor-record-save"
                  type="button"
                  disabled={!editing || !selectedDoc?.editable || saving}
                  onClick={saveNow}
                >
                  {saveButtonLabel}
                </button>
                <button
                  className="btn sm primary"
                  data-ann="doctor-record-submit-sign"
                  type="button"
                  disabled={Boolean(submitDisabledReason)}
                  title={submitDisabledReason || undefined}
                  onClick={async () => {
                    const saveResult = await saveDocuments(false)
                    if (!saveResult.saved || !saveResult.hisSynced) return
                    setSignOpen(true)
                  }}
                >
                  <FileSignature size={13} />
                  提交签名
                </button>
              </div>
            </div>
            {editing ? (
              <div className="patient-meta">
                <span className={`save-status ${saveState.status}`}>{saveStatusLabel}</span>
              </div>
            ) : null}
          </div>
          <div className="record-document-surface">
            <div className="doc-body">
              <div className="field-group">
                <h4>文书内容</h4>
                <div className="field-grid" style={{ gridTemplateColumns: '1fr' }}>
                  {selectedDoc?.fields.map((field) => (
                    <DocumentFieldRow
                      key={`${field.key}-${fieldHistoryTick}`}
                      field={field}
                      editing={editing && Boolean(selectedDoc.editable)}
                      onChange={(value) => updateField(field.key, value)}
                      fieldHistory={
                        relatedRound
                          ? getFieldModificationHistory(
                              lsh,
                              selectedDoc.id,
                              field.key,
                            )
                          : undefined
                      }
                      highlight={
                        highlight?.docId === selectedDoc?.id && highlight.fieldKey === field.key
                          ? highlight.severity
                          : undefined
                      }
                    />
                  ))}
                </div>
              </div>
            </div>
            <QcScanOverlay
              active={qcBusy}
              label={qcRunning ? '正在分析病历' : '正在准备质控'}
            />
          </div>
        </section>

        {assistTabs.length > 0 ? (
        <aside className="record-panel assist-panel">
          {assistTabs.length > 0 ? (
            <div
              className="assist-tabs"
              data-ann="doctor-record-assist-tabs"
              role="tablist"
              style={{ gridTemplateColumns: `repeat(${assistTabs.length}, minmax(0, 1fr))` }}
            >
              {assistTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                className={assistTab === tab.key ? 'active' : ''}
                onClick={() => setAssistTab(tab.key)}
              >
                {tab.label}
              </button>
              ))}
            </div>
          ) : null}

          {assistTab === 'qc' && assistTabs.some((tab) => tab.key === 'qc') ? (
            managementResultView ? (
              <div className="assist-body rectify-body">
                <div className="rectify-scroll">
                  <div
                    className="quality-metrics"
                    style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}
                  >
                    <div className="quality-metric red">
                      <strong>{managementHighCount}</strong>
                      <span>高危</span>
                    </div>
                    <div className="quality-metric orange">
                      <strong>{managementReviewCount}</strong>
                      <span>需复核</span>
                    </div>
                    <div className="quality-metric green">
                      <strong>
                        {managementResult?.status === 'done'
                          ? managementResult.score ?? '-'
                          : '-'}
                      </strong>
                      <span>质控得分</span>
                    </div>
                  </div>
                  <div className="toolbar" style={{ marginTop: 9 }}>
                    <button
                      className="btn primary sm"
                      data-ann="doctor-record-run-qc"
                      type="button"
                      disabled
                      title={managementQcDisabledReason}
                    >
                      <Sparkles size={13} />
                      智能质控
                    </button>
                  </div>
                  {relatedRound ? (
                    <RectificationTimeline
                      rounds={patientRounds}
                      currentRoundId={relatedRound.roundId}
                    />
                  ) : null}
                  {managementResultIssues.map((issue) => {
                    const marked =
                      issue.marked ||
                      Boolean(relatedRound?.markedIssueIds?.includes(issue.id))
                    return (
                      <article
                        key={issue.id}
                        data-issue-id={issue.id}
                        className={`issue-card ${
                          issue.severity === 'review' ? 'review' : ''
                        } ${marked ? 'marked' : ''}`}
                      >
                        <QcIssueContent
                          issue={issue}
                          rule={ruleByCode.get(issue.ruleCode)}
                          documents={documents}
                          onEvidence={() => setEvidenceIssue(issue)}
                          leading={
                            marked ? (
                              <AlertCircle
                                size={13}
                                color="var(--warning)"
                              />
                            ) : null
                          }
                          actions={
                            <button
                              className="btn sm"
                              type="button"
                              disabled={!issueLocatable(issue)}
                              title={
                                issueLocatable(issue)
                                  ? undefined
                                  : '当前问题无可定位原文'
                              }
                              onClick={() => locateIssue(issue)}
                            >
                              <LocateFixed size={12} />
                              定位原文
                            </button>
                          }
                        />
                      </article>
                    )
                  })}
                </div>
              </div>
            ) : (
              <div className="assist-body">
                <div className="quality-metrics">
                  <button
                    className={`quality-metric red ${issueFilter === 'high' ? 'active' : ''}`}
                    type="button"
                    aria-pressed={issueFilter === 'high'}
                    onClick={() =>
                      setIssueFilter((current) =>
                        current === 'high' ? 'all' : 'high',
                      )
                    }
                  >
                    <strong>{displayedHighCount ?? '-'}</strong>
                    <span>高危</span>
                  </button>
                  <button
                    className={`quality-metric orange ${issueFilter === 'review' ? 'active' : ''}`}
                    type="button"
                    aria-pressed={issueFilter === 'review'}
                    onClick={() =>
                      setIssueFilter((current) =>
                        current === 'review' ? 'all' : 'review',
                      )
                    }
                  >
                    <strong>{displayedReviewCount ?? '-'}</strong>
                    <span>需复核</span>
                  </button>
                  <div className="quality-metric green">
                    <strong>{displayedQcScore ?? '-'}</strong>
                    <span>质控得分</span>
                  </div>
                </div>
                <div className="toolbar" style={{ marginTop: 9 }}>
                  <button
                    className="btn primary sm"
                    data-ann="doctor-record-run-qc"
                    type="button"
                    disabled={!qcAllowed}
                    title={qcLockedReason || undefined}
                    onClick={runQualityControl}
                  >
                    <Sparkles size={13} />
                    智能质控
                  </button>
                </div>
                {issues.length === 0
                  ? null
                  : visibleIssues.map((issue) => (
                      <article
                        key={issue.id}
                        className={`issue-card ${
                          issue.severity === 'review' ? 'review' : ''
                        }`}
                      >
                        <QcIssueContent
                          issue={issue}
                          rule={ruleByCode.get(issue.ruleCode)}
                          documents={documents}
                          onEvidence={() => setEvidenceIssue(issue)}
                          actions={
                            <>
                              <button
                                className="btn sm"
                                type="button"
                                disabled={!issueLocatable(issue)}
                                title={
                                  issueLocatable(issue)
                                    ? undefined
                                    : '当前问题无可定位原文'
                                }
                                onClick={() => locateIssue(issue)}
                              >
                                <LocateFixed size={12} />
                                定位原文
                              </button>
                              {issue.status === 'fixed' ? (
                                <span className="tag green">已一键修改</span>
                              ) : (
                                <button
                                  className="btn sm"
                                  data-ann="doctor-issue-one-click-fix"
                                  type="button"
                                  disabled={
                                    isArchived ||
                                    !getIssueFixCheck(issue).canApply
                                  }
                                  title={
                                    isArchived
                                      ? '病历已归档'
                                      : getIssueFixTitle(issue)
                                  }
                                  onClick={() => openIssueFix(issue)}
                                >
                                  一键修改
                                </button>
                              )}
                              {issue.ruleFeedbackSubmitted ||
                              issue.status === 'false_positive' ? (
                                <span
                                  className="tag green"
                                  data-ann="doctor-issue-rule-feedback-submitted"
                                >
                                  已反馈
                                </span>
                              ) : (
                                <button
                                  className="btn sm"
                                  data-ann="doctor-issue-rule-feedback"
                                  type="button"
                                  disabled={isArchived}
                                  title={isArchived ? '病历已归档' : undefined}
                                  onClick={() => openFalsePositive(issue)}
                                >
                                  规则反馈
                                </button>
                              )}
                            </>
                          }
                        />
                      </article>
                    ))}
              </div>
            )
          ) : null}

          {assistTab === 'rectification' ? (
            <div className="assist-body rectify-body">
              <div className="rectify-scroll">
                {relatedRound ? (
                  <div className="rectify-panel">
                  <div className="quality-metrics">
                    <div className="quality-metric red">
                      <strong>
                        {
                          roundIssues.filter(
                            (issue) => issue.severity === 'high',
                          ).length
                        }
                      </strong>
                      <span>高危</span>
                    </div>
                    <div className="quality-metric orange">
                      <strong>
                        {
                          roundIssues.filter(
                            (issue) => issue.severity === 'review',
                          ).length
                        }
                      </strong>
                      <span>需复核</span>
                    </div>
                    <div className="quality-metric green">
                      <strong>
                        {managementResult?.status === 'done'
                          ? managementResult.score ?? '-'
                          : '-'}
                      </strong>
                      <span>质控得分</span>
                    </div>
                  </div>
                  <RectificationTimeline
                    rounds={patientRounds}
                    currentRoundId={relatedRound.roundId}
                  />
                  {roundIssues.map((issue) => {
                    const marked =
                      issue.marked || Boolean(relatedRound.markedIssueIds?.includes(issue.id))
                    const issueState = issueStateOf(issue.id)
                    return (
                      <article
                        key={issue.id}
                        className={`rectify-issue ${marked ? 'marked' : ''}`}
                      >
                        <QcIssueContent
                          issue={issue}
                          rule={ruleByCode.get(issue.ruleCode)}
                          documents={documents}
                          onEvidence={() => setEvidenceIssue(issue)}
                          leading={
                            marked ? (
                              <span className="marked-check" title="质控人员标注的重点问题">
                                <AlertCircle size={13} />
                              </span>
                            ) : null
                          }
                          actions={
                            <>
                              <button
                                className="btn sm"
                                type="button"
                                disabled={!issueLocatable(issue)}
                                title={
                                  issueLocatable(issue)
                                    ? undefined
                                    : '当前问题无可定位原文'
                                }
                                onClick={() => locateIssue(issue)}
                              >
                                <LocateFixed size={12} />
                                定位原文
                              </button>
                              {issueState ? (
                                <span className="tag green">已一键修改</span>
                              ) : rectificationEditable ? (
                                <button
                                  className="btn sm"
                                  data-ann="doctor-issue-one-click-fix"
                                  type="button"
                                  disabled={!getIssueFixCheck(issue).canApply}
                                  title={getIssueFixTitle(issue)}
                                  onClick={() => openIssueFix(issue)}
                                >
                                  <CheckCircle2 size={12} />
                                  一键修改
                                </button>
                              ) : null}
                            </>
                          }
                        />
                      </article>
                    )
                  })}
                    {rectificationEditable ? (
                      <label className="form-field">
                        <span>
                          整改说明 <span style={{ color: 'var(--danger)' }}>*</span>
                        </span>
                        <textarea
                          className="input"
                          data-ann="doctor-record-rectification-note"
                          style={{ minHeight: 76, padding: 9 }}
                          value={rectificationNote}
                          placeholder="请说明本轮整改处理情况"
                          onChange={(event) => setRectificationNote(event.target.value)}
                        />
                      </label>
                    ) : null}
                  </div>
                ) : null}
              </div>
              {rectificationEditable ? (
                <div className="rectify-footer">
                  <button
                    className="btn primary sm"
                    data-ann="doctor-record-submit-rectification"
                    type="button"
                    disabled={rectificationNote.trim().length < 4}
                    title={
                      rectificationNote.trim().length < 4 ? '请填写整改说明' : undefined
                    }
                    onClick={async () => {
                      const saveResult = await saveDocuments(false)
                      if (!saveResult.saved || !saveResult.hisSynced) return
                      setRectificationSignOpen(true)
                    }}
                  >
                    提交本轮整改
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}

          {assistTab === 'voice' ? (
            <div className="assist-body">
              <div className="voice-topline">
                <strong>{voiceEditable ? '语音录入' : '语音记录'}</strong>
                <button className="btn sm" type="button" onClick={() => setVoiceDrawerOpen(true)}>
                  语音记录 {voiceRecords.length}
                </button>
              </div>
              <div className="voice-head">
                <button
                  className={`voice-mic ${voiceState === 'recording' ? 'recording' : ''}`}
                  data-ann="doctor-record-voice-mic"
                  type="button"
                  disabled={!voiceEditable || voiceState === 'recognizing'}
                  title={!voiceEditable ? '当前病历已冻结，仅可查看语音记录' : undefined}
                  onClick={toggleVoiceRecording}
                  aria-label={
                    voiceState === 'recording'
                      ? '暂停录音'
                      : voiceState === 'paused'
                        ? '继续录音'
                        : '开始语音录入'
                  }
                >
                  {voiceState === 'recording' ? (
                    <Pause size={20} />
                  ) : voiceState === 'paused' ? (
                    <Play size={20} />
                  ) : (
                    <Mic size={20} />
                  )}
                </button>
                <div className="voice-state">
                  <div className="voice-state-title">
                    {!voiceEditable
                      ? '病历已冻结，仅可查看语音记录'
                      : voiceState === 'idle'
                      ? '点击麦克风开始语音录入'
                      : voiceState === 'recording'
                        ? '正在录音，点击麦克风暂停'
                        : voiceState === 'paused'
                          ? '录音已暂停，点击麦克风继续'
                          : voiceState === 'transcribed'
                            ? '录音已结束，可提取并填回病历'
                            : voiceState === 'recognizing'
                              ? '正在提取结构化字段'
                              : voiceState === 'review'
                                ? '请核对并选择要回填的字段'
                                : voiceState === 'applied'
                                  ? '已回填并保存到病历'
                                  : '本次录音已放弃'}
                  </div>
                  <div className="voice-state-meta">
                    <span className="tag blue">
                      {voiceState === 'idle'
                        ? '未开始'
                        : voiceState === 'recording'
                          ? '录音中'
                          : voiceState === 'paused'
                            ? '已暂停'
                            : voiceState === 'transcribed'
                              ? '待提取'
                              : voiceState === 'recognizing'
                                ? '识别中'
                                : voiceState === 'review'
                                  ? '待核对'
                                  : voiceState === 'applied'
                                    ? '已入病历'
                                    : '已放弃'}
                    </span>
                    <strong>
                      {String(Math.floor(voiceSeconds / 3600)).padStart(2, '0')}:
                      {String(Math.floor((voiceSeconds % 3600) / 60)).padStart(2, '0')}:
                      {String(voiceSeconds % 60).padStart(2, '0')}
                    </strong>
                  </div>
                </div>
              </div>
              {voiceState === 'recording' || voiceState === 'paused' || voiceState === 'transcribed' ? (
                <div className="voice-action-row">
                  {voiceState === 'recording' || voiceState === 'paused' ? (
                    <>
                      <button className="btn sm" type="button" onClick={() => setVoiceConfirm('finish')}>
                        <Square size={12} />
                        结束录制
                      </button>
                      <button className="btn sm danger" type="button" onClick={() => setVoiceConfirm('discard')}>
                        放弃
                      </button>
                    </>
                  ) : null}
                  {voiceState === 'transcribed' ? (
                    <button className="btn sm primary" type="button" onClick={extractVoiceFields}>
                      <AudioLines size={12} />
                      智能提取并回填
                    </button>
                  ) : null}
                </div>
              ) : null}
              <div className="voice-transcript">
                {voiceSegments.length === 0 ? (
                  <span className="muted-text">实时转录文本</span>
                ) : (
                  voiceSegments.map((segment, index) => (
                    <p key={`${segment.at}-${index}`}>
                      <time className="voice-time">
                        {String(Math.floor(segment.at / 60)).padStart(2, '0')}:
                        {String(segment.at % 60).padStart(2, '0')}
                      </time>
                      {segment.text}
                    </p>
                  ))
                )}
              </div>
              {voiceState === 'review' && voiceFields.length === 0 ? (
                <p className="muted-text" style={{ margin: '8px 0 0' }}>
                  未提取到结构化病历内容，转录原文已保留。
                </p>
              ) : null}
              {voiceState === 'review' && voiceFields.length > 0 ? (
                <div className="voice-fields">
                  {voiceFields.map((field, index) => (
                    <label key={field.key} className="voice-field">
                      <input
                        type="checkbox"
                        checked={field.selected}
                        onChange={(event) =>
                          setVoiceFields((current) =>
                            current.map((item, itemIndex) =>
                              itemIndex === index
                                ? { ...item, selected: event.target.checked }
                                : item,
                            ),
                          )
                        }
                      />
                      <span>{field.label}</span>
                      <textarea
                        value={field.value}
                        onChange={(event) =>
                          setVoiceFields((current) =>
                            current.map((item, itemIndex) =>
                              itemIndex === index
                                ? { ...item, value: event.target.value }
                                : item,
                            ),
                          )
                        }
                      />
                      {field.quote ? (
                        <small className="voice-quote">原句：{field.quote}</small>
                      ) : null}
                    </label>
                  ))}
                </div>
              ) : null}
              {voiceState === 'review' && voiceFields.length > 0 ? (
                <div className="voice-action-row sticky-actions">
                  <button className="btn sm primary" type="button" onClick={applyVoiceFields}>
                    回填
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
        </aside>
        ) : null}
      </div>

      <Drawer open={Boolean(evidenceIssue)} title="问题依据" onClose={() => setEvidenceIssue(null)}>
        {evidenceIssue ? (
          <div className="evidence-drawer">
            <div className="evidence-head">
              <span
                className={`tag ${
                  evidenceIssue.severity === 'high' ? 'red' : 'orange'
                }`}
              >
                {evidenceIssue.severity === 'high' ? '高危' : '需复核'}
              </span>
              <strong>
                {ruleByCode.get(evidenceIssue.ruleCode)?.dimension ?? evidenceIssue.title}
              </strong>
              <span>
                <em>问题位置</em>
                {getIssueTargetText(evidenceIssue, documents)}
              </span>
            </div>
            <EvidenceList
              items={evidenceIssue.evidence}
              fallbackDocName={evidenceIssue.docName}
            />
          </div>
        ) : null}
      </Drawer>

      <ConfirmDialog
        open={Boolean(oneClickIssue)}
        title="一键修改确认"
        confirmText="确认修改"
        onCancel={() => setOneClickIssue(null)}
        onConfirm={async () => {
          if (!oneClickIssue) return
          const issue = oneClickIssue
          if (!applyIssueFieldFix(issue)) return
          if (relatedRound && assistTab === 'rectification') {
            setRectificationActions((current) => ({ ...current, [issue.id]: 'fixed' }))
          } else {
            try {
              await dataService.updateDoctorIssueStatus(issue.id, 'fixed')
              patchIssueState(issue.id, { status: 'fixed' })
            } catch (reason) {
              push(
                reason instanceof Error
                  ? reason.message
                  : '一键修改状态保存失败，请重试',
              )
              return
            }
          }
          setOneClickIssue(null)
          push('已填入修改内容，请核对后保存')
        }}
      >
        {oneClickIssue ? (
          <div className="detail-stack">
            <div className="confirm-summary">
              <div>
                <span>问题</span>
                <strong>{oneClickIssue.title}</strong>
              </div>
              <div>
                <span>问题位置</span>
                <strong>{getIssueTargetText(oneClickIssue, documents)}</strong>
              </div>
            </div>
            <div className="notice" style={{ display: 'block' }}>
              <strong style={{ color: 'var(--text)' }}>判断说明</strong>
              <div style={{ marginTop: 4 }}>{oneClickIssue.aiExplanation}</div>
            </div>
            <div className="notice" style={{ display: 'block' }}>
              <strong style={{ color: 'var(--text)' }}>原文</strong>
              <div style={{ marginTop: 4 }}>{oneClickIssue.original}</div>
            </div>
            <div className="notice" style={{ display: 'block' }}>
              <strong style={{ color: 'var(--text)' }}>整改建议</strong>
              <div style={{ marginTop: 4 }}>{oneClickIssue.suggestion}</div>
            </div>
            <div className="notice suggested-value" style={{ display: 'block' }}>
              <strong>建议值</strong>
              <div className="suggested-value-text">{oneClickIssue.proposedValue}</div>
            </div>
            <div className="confirm-footnote">
              该建议基于质控时的原文内容生成，仅供辅助修改
            </div>
          </div>
        ) : null}
      </ConfirmDialog>

      <Modal
        open={Boolean(falsePositiveIssue)}
        title="规则反馈"
        onClose={() => setFalsePositiveIssue(null)}
        footer={
          <>
            <button className="btn" type="button" onClick={() => setFalsePositiveIssue(null)}>
              取消
            </button>
            <button
              className="btn primary"
              type="button"
              disabled={falsePositiveReason.trim().length < 4}
              onClick={submitFalsePositive}
            >
              确认反馈
            </button>
          </>
        }
      >
        {falsePositiveIssue ? (
          <div className="detail-stack">
            <div className="confirm-summary">
              <div>
                <span>问题</span>
                <strong>{falsePositiveIssue.title}</strong>
              </div>
              <div>
                <span>问题位置</span>
                <strong>{falsePositiveIssue.location}</strong>
              </div>
            </div>
            <div className="notice" style={{ display: 'block' }}>
              <strong style={{ color: 'var(--text)' }}>判断说明</strong>
              <div style={{ marginTop: 4 }}>{falsePositiveIssue.aiExplanation}</div>
            </div>
            <div className="notice" style={{ display: 'block' }}>
              <strong style={{ color: 'var(--text)' }}>原文</strong>
              <div style={{ marginTop: 4 }}>
                {falsePositiveIssue.original || '（空）'}
              </div>
            </div>
            <label className="form-field">
              <span>
                规则反馈 <span style={{ color: 'var(--danger)' }}>*</span>
              </span>
              <textarea
                className="input"
                style={{ minHeight: 96, padding: 9 }}
                value={falsePositiveReason}
                placeholder="请说明不认可该规则判断的依据"
                onChange={(event) => setFalsePositiveReason(event.target.value)}
              />
            </label>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(voiceConfirm)}
        title={voiceConfirm === 'discard' ? '放弃本次录音' : '结束录音'}
        confirmText={voiceConfirm === 'discard' ? '确认放弃' : '结束录音'}
        danger={voiceConfirm === 'discard'}
        onCancel={() => setVoiceConfirm(null)}
        onConfirm={voiceConfirm === 'discard' ? discardVoiceRecording : finishVoiceRecording}
      >
        <div className="confirm-summary">
          <div>
            <span>当前录音</span>
            <strong>
              时长 {String(Math.floor(voiceSeconds / 60)).padStart(2, '0')}:
              {String(voiceSeconds % 60).padStart(2, '0')}
            </strong>
          </div>
          <div>
            <span>下一步</span>
            <strong>
              {voiceConfirm === 'discard'
                ? '本次录音标记为已放弃，可在语音记录中只读查看。'
                : '保留当前转录文本，结束后再点击“智能提取并回填”。'}
            </strong>
          </div>
        </div>
      </ConfirmDialog>

      <Drawer open={voiceDrawerOpen} title="语音记录" onClose={() => setVoiceDrawerOpen(false)}>
        <div className="voice-record-list">
          {voiceRecords.length === 0 ? (
            null
          ) : (
            voiceRecords.map((record) => (
              <article
                className={`voice-record ${expandedVoiceId === record.id ? 'expanded' : ''}`}
                key={record.id}
              >
                <div className="voice-record-head">
                  <div className="voice-record-title">
                    <strong>
                      {record.patientName} {record.createdAt}
                    </strong>
                  </div>
                  <StatusTag
                    value={
                      record.state === 'recording'
                        ? '录音中'
                        : record.state === 'paused'
                          ? '已暂停'
                          : record.state === 'transcribed'
                            ? '待提取'
                            : record.state === 'recognizing'
                              ? '识别中'
                              : record.state === 'review'
                                ? '待核对'
                                : record.state === 'applied'
                                  ? '已入病历'
                                  : '已放弃'
                    }
                  />
                </div>
                <span className="muted-text">
                  时长 {String(Math.floor(record.duration / 60)).padStart(2, '0')}:
                  {String(record.duration % 60).padStart(2, '0')}
                </span>
                <div
                  className={`voice-record-transcript ${
                    expandedVoiceId === record.id ? 'expanded' : 'collapsed'
                  }`}
                >
                  {record.transcript || '暂无转录文本'}
                </div>
                {expandedVoiceId === record.id ? (
                  <>
                    <div className="voice-record-section-title">结构化结果</div>
                    {record.fields?.length ? (
                      <div className="voice-record-fields">
                        {record.fields.map((field) => (
                          <label className="voice-record-field" key={field.key}>
                            <input type="checkbox" checked={field.selected} disabled readOnly />
                            <span>{field.label}</span>
                            <strong>{field.value || '-'}</strong>
                          </label>
                        ))}
                      </div>
                    ) : (
                      <span className="muted-text">尚未生成结构化结果</span>
                    )}
                  </>
                ) : null}
                <div className="voice-record-footer">
                  <button
                    className="voice-record-toggle"
                    type="button"
                    onClick={() =>
                      setExpandedVoiceId((current) =>
                        current === record.id ? null : record.id,
                      )
                    }
                  >
                    {expandedVoiceId === record.id ? (
                      <ChevronDown size={12} />
                    ) : (
                      <ChevronRight size={12} />
                    )}
                    {expandedVoiceId === record.id ? '收起详情' : '展开详情'}
                  </button>
                </div>
              </article>
            ))
          )}
        </div>
      </Drawer>

      <ElectronicSignatureModal
        open={signOpen}
        action="submit-record"
        actionLabel="提交"
        signerName={session?.user.name ?? patient.doctorName}
        signerRole={session?.user.roleName}
        recordIds={[lsh]}
        details={[
          { label: '签名事项', value: '提交病历' },
          { label: '病历', value: `${patient.name} · ${patient.lsh}` },
        ]}
        onClose={() => setSignOpen(false)}
        onSigned={async () => {
          const next = await dataService.submitPatient(lsh)
          setPatient(next)
          dirtyRef.current = false
          setDirty(false)
          setSignOpen(false)
          closeWorkspaceDetail(`record:${lsh}`)
          navigate(doctorQueuePath('submitted', lsh))
          push('电子签名完成，病历已提交')
        }}
      />

      <ElectronicSignatureModal
        open={rectificationSignOpen}
        action="submit-rectification"
        actionLabel="提交"
        signerName={session?.user.name ?? patient.doctorName}
        signerRole={session?.user.roleName}
        recordIds={[lsh]}
        details={[
          { label: '签名事项', value: '提交整改' },
          { label: '病历', value: `${patient.name} · ${patient.lsh}` },
          { label: '整改说明', value: rectificationNote },
        ]}
        onClose={() => setRectificationSignOpen(false)}
        onSigned={async () => {
          if (!relatedRound) return
          recordRoundFieldChanges({
            lsh,
            roundId: relatedRound.roundId,
            roundNo: relatedRound.roundNo,
            documents,
            time: currentClockText(),
          })
          const nextStatus = '已整改待复核'
          const issueActions = Object.entries(rectificationActions).map(
            ([issueId, action]) => ({
              issueId,
              action: 'fixed' as const,
            }),
          )
          const next = await dataService.submitRectification(
            relatedRound.id,
            nextStatus,
            rectificationNote,
            issueActions,
          )
          setMessages((current) =>
            current.map((message) => (message.id === next.id ? next : message)),
          )
          setPatient((current) =>
            current ? { ...current, processStatus: '待处理' } : current,
          )
          setRectificationActions({})
          setRectificationNote('')
          setRectificationSignOpen(false)
          push('整改已提交，等待质控复核')
        }}
      />

      <ConfirmDialog
        open={conflictOpen}
        title="内容已在其他窗口更新"
        confirmText="重新加载最新内容"
        onCancel={() => setConflictOpen(false)}
        onConfirm={reloadAfterConflict}
      >
        <div className="confirm-summary">
          <div>
            <span>原因</span>
            <strong>本次修改未覆盖最新版本。</strong>
          </div>
          <div>
            <span>下一步</span>
            <strong>请重新加载后再编辑。</strong>
          </div>
        </div>
      </ConfirmDialog>

      <Modal
        open={Boolean(leaveDialog)}
        title={
          leaveDialog === 'his'
            ? 'HIS 尚未同步'
            : leaveDialog === 'conflict'
              ? '内容已在其他窗口更新'
              : '保存失败，暂时无法离开'
        }
        onClose={() => finishLeaveResolution(false)}
        footer={
          leaveDialog === 'his' ? (
            <>
              <button
                className="btn"
                type="button"
                onClick={() => finishLeaveResolution(false)}
              >
                留在当前页
              </button>
              <button
                className="btn danger"
                type="button"
                onClick={() => finishLeaveResolution(true)}
              >
                仍然离开
              </button>
            </>
          ) : leaveDialog === 'conflict' ? (
            <>
              <button
                className="btn"
                type="button"
                onClick={() => finishLeaveResolution(false)}
              >
                留在当前页
              </button>
              <button
                className="btn primary"
                type="button"
                onClick={() => {
                  finishLeaveResolution(false)
                  reloadAfterConflict()
                }}
              >
                重新加载最新内容
              </button>
            </>
          ) : (
            <>
              <button
                className="btn"
                type="button"
                onClick={() => finishLeaveResolution(false)}
              >
                留在当前页
              </button>
              <button
                className="btn primary"
                type="button"
                onClick={() => void retrySaveAndLeave()}
              >
                重试并离开
              </button>
            </>
          )
        }
      >
        {leaveDialog === 'his' ? (
          <div className="notice warning">
            <AlertCircle size={15} />
            <span>
              文书已保存到本系统，但尚未同步到 HIS。离开后 HIS 仍显示旧内容。
            </span>
          </div>
        ) : leaveDialog === 'conflict' ? (
          <div className="notice warning">
            <AlertCircle size={15} />
            <span>本次修改未覆盖最新版本，请重新加载后再编辑。</span>
          </div>
        ) : (
          <div className="notice warning">
            <AlertCircle size={15} />
            <span>当前文书尚未保存到本系统。</span>
          </div>
        )}
      </Modal>
    </div>
  )
}

export function DoctorMessagesPage() {
  const { session } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const tableWrapRef = useRef<HTMLDivElement>(null)
  const [messages, setMessages] = useState<RectificationMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState(searchParams.get('q') ?? '')
  const [status, setStatus] = useState(searchParams.get('status') ?? 'all')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(defaultPatientPageSize)
  const doctorColumnLabel =
    session?.user.visitScope === 'outpatient' ? '接诊医师' : '经治医师'

  useEffect(() => {
    const loadMessages = () => {
      dataService
        .listMessages()
        .then(setMessages)
        .catch((reason) =>
          setError(reason instanceof Error ? reason.message : '加载失败'),
        )
        .finally(() => setLoading(false))
    }
    loadMessages()
    window.addEventListener('qc:messages-changed', loadMessages)
    return () => window.removeEventListener('qc:messages-changed', loadMessages)
  }, [])

  const latestByLsh = groupRectificationMessages(messages)
  const statusPriority: Record<RectificationMessage['status'], number> = {
    待整改: 0,
    已整改待复核: 1,
    复核通过: 2,
    已退回: 3,
  }
  const sortTime = (message: RectificationMessage) => {
    if (message.status === '待整改') {
      return message.feedbackTime
    }
    if (message.status === '复核通过') {
      return message.reviewTime ?? message.doctorSubmitTime ?? message.feedbackTime
    }
    return message.doctorSubmitTime ?? message.feedbackTime
  }
  const filtered = Array.from(latestByLsh.values())
    .filter(
      (message) =>
        (!search ||
          message.patientName.includes(search) ||
          message.lsh.toLowerCase().includes(search.toLowerCase())) &&
        (status === 'all' || message.status === status),
    )
    .sort(
      (a, b) =>
        statusPriority[a.status] - statusPriority[b.status] ||
        sortTime(b).localeCompare(sortTime(a)),
    )
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const pagedMessages = filtered.slice((page - 1) * pageSize, page * pageSize)
  useEffect(() => {
    setPage(1)
  }, [search, status])
  useEffect(() => {
    setPage((current) => Math.min(current, pageCount))
  }, [pageCount])
  const buildReturnPath = () => {
    const params = new URLSearchParams({ q: search, status })
    return `/doctor/messages?${params.toString()}`
  }
  const scrollKey = `doctor-messages-scroll:${buildReturnPath()}`

  useEffect(() => {
    if (loading) return
    const saved = sessionStorage.getItem(scrollKey)
    if (!saved) return
    const top = Number(saved)
    if (!Number.isFinite(top)) return
    requestAnimationFrame(() => {
      tableWrapRef.current?.scrollTo({ top, behavior: 'auto' })
    })
  }, [loading, scrollKey])

  const openRecord = (message: RectificationMessage) => {
    const returnPath = buildReturnPath()
    sessionStorage.setItem(
      `doctor-messages-scroll:${returnPath}`,
      String(tableWrapRef.current?.scrollTop ?? 0),
    )
    navigate(
      `/doctor/records/${message.lsh}?panel=rectification&round=${message.roundId}&returnTo=${encodeURIComponent(returnPath)}`,
    )
  }

  return (
    <div className="page-stack doctor-table-page">
      <PageHeading title="整改与反馈" />
      <section className="panel doctor-messages-panel">
        <div className="filter-row" data-ann="doctor-rectification-filters">
          <div className="search-field">
            <Search size={15} />
            <input
              className="input"
              data-ann="doctor-rectification-search"
              placeholder="患者姓名 / 流水号"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <select
            className="select"
            data-ann="doctor-rectification-status-filter"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="all">全部整改状态</option>
            <option value="待整改">待整改</option>
            <option value="已整改待复核">{rectificationStatusLabel('已整改待复核')}</option>
            <option value="复核通过">{rectificationStatusLabel('复核通过')}</option>
          </select>
        </div>
        {loading ? (
          <LoadingState />
        ) : error ? (
          <ErrorState description={error} />
        ) : filtered.length === 0 ? null : (
          <>
            <div className="data-table-wrap" ref={tableWrapRef}>
            <table className="data-table" data-ann="doctor-rectification-table">
              <thead>
                <tr>
                  <th>流水号</th>
                  <th>患者姓名</th>
                  <th>本轮意见时间</th>
                  <th>本轮意见</th>
                  <th>整改轮次</th>
                  <th>标注问题数</th>
                  <th>{doctorColumnLabel}</th>
                  <th>整改状态</th>
                  <th>医生提交时间</th>
                  <th>医生整改说明</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {pagedMessages.map((message) => {
                  const intro = rectificationRoundIntro(message, messages)
                  return (
                    <tr key={message.id}>
                      <td className="strong">{message.lsh}</td>
                      <td>{message.patientName}</td>
                      <td>{intro.time}</td>
                      <td>
                        <strong>{intro.label}：</strong>
                        {intro.text || '-'}
                      </td>
                      <td>第 {message.roundNo} 轮</td>
                      <td>{countMarkedIssues(message)}</td>
                      <td>{message.doctorName}</td>
                      <td>
                        <StatusTag value={rectificationStatusLabel(message.status)} />
                      </td>
                      <td>{message.doctorSubmitTime ?? '-'}</td>
                      <td>{message.doctorNote ?? '-'}</td>
                      <td className="actions" data-ann="doctor-rectification-row-actions">
                        <button
                          className={`btn sm ${message.status === '待整改' ? 'primary' : ''}`}
                          type="button"
                          onClick={() => openRecord(message)}
                        >
                          {message.status === '待整改' ? '去整改' : '查看'}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            </div>
            <DoctorTablePagination
              total={filtered.length}
              page={page}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={(nextPageSize) => {
                setPageSize(nextPageSize)
                setPage(1)
              }}
            />
          </>
        )}
      </section>
    </div>
  )
}

export function DoctorTasksPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { push } = useToast()
  const [tasks, setTasks] = useState<QcTask[]>([])
  const [active, setActive] = useState(() => searchParams.get('status') || 'all')
  const [paginationByTab, setPaginationByTab] = useState<
    Record<string, { page: number; pageSize: number }>
  >(() => {
    const status = searchParams.get('status') || 'all'
    return {
      [status]: {
        page: Number(searchParams.get('page')) || 1,
        pageSize: Number(searchParams.get('pageSize')) || defaultPatientPageSize(),
      },
    }
  })
  const [loading, setLoading] = useState(true)
  const [cancelTask, setCancelTask] = useState<QcTask | null>(null)
  const focusTaskId = searchParams.get('focusTask') ?? ''

  const loadTasks = () => {
    dataService
      .listTasks()
      .then(setTasks)
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadTasks()
    window.addEventListener('qc:tasks-changed', loadTasks)
    return () => window.removeEventListener('qc:tasks-changed', loadTasks)
  }, [])

  const tabs = [
    { key: 'all', label: '全部', count: tasks.length },
    {
      key: 'done',
      label: '已完成',
      count: tasks.filter((task) => task.status === 'done').length,
    },
    {
      key: 'queued',
      label: '排队中',
      count: tasks.filter((task) => task.status === 'queued').length,
    },
    {
      key: 'running',
      label: '运行中',
      count: tasks.filter((task) => task.status === 'running').length,
    },
    {
      key: 'failed',
      label: '失败',
      count: tasks.filter((task) => task.status === 'failed').length,
    },
    {
      key: 'cancelled',
      label: '已取消',
      count: tasks.filter((task) => task.status === 'cancelled').length,
    },
  ]
  const filtered = tasks
    .filter((task) => active === 'all' || task.status === active)
    .sort((a, b) => b.triggerTime.localeCompare(a.triggerTime))
  const currentPagination = paginationByTab[active] ?? {
    page: 1,
    pageSize: defaultPatientPageSize(),
  }
  const pageCount = Math.max(1, Math.ceil(filtered.length / currentPagination.pageSize))
  const page = Math.min(currentPagination.page, pageCount)
  const pagedTasks = filtered.slice(
    (page - 1) * currentPagination.pageSize,
    page * currentPagination.pageSize,
  )
  const buildTaskReturnPath = (task: QcTask) => {
    const params = new URLSearchParams({
      status: active,
      page: String(page),
      pageSize: String(currentPagination.pageSize),
      focusTask: task.id,
    })
    return `/doctor/tasks?${params.toString()}`
  }
  useEffect(() => {
    if (!focusTaskId || loading) return
    const timer = window.setTimeout(() => {
      document
        .querySelector(`[data-row-task-id="${focusTaskId}"]`)
        ?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    }, 80)
    return () => window.clearTimeout(timer)
  }, [focusTaskId, loading, page, active])
  const updatePagination = (
    tab: string,
    patch: Partial<{ page: number; pageSize: number }>,
  ) => {
    setPaginationByTab((current) => {
      const existing = current[tab] ?? {
        page: 1,
        pageSize: defaultPatientPageSize(),
      }
      return { ...current, [tab]: { ...existing, ...patch } }
    })
  }

  return (
    <div className="page-stack doctor-table-page">
      <PageHeading title="质控任务" />
      <section className="panel doctor-tasks-panel">
        <div className="sub-tabs" data-ann="doctor-task-tabs">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              className={`sub-tab ${active === tab.key ? 'active' : ''}`}
              type="button"
              onClick={() => setActive(tab.key)}
            >
              <span>{tab.label}</span>
              <em className="tab-count">{tab.count}</em>
            </button>
          ))}
        </div>
        {loading ? (
          <LoadingState />
        ) : filtered.length === 0 ? null : (
          <>
            <div className="data-table-wrap">
            <table className="data-table" data-ann="doctor-task-table">
              <thead>
                <tr>
                  <th>任务名称</th>
                  <th>流水号</th>
                  <th>患者</th>
                  <th>状态</th>
                  <th>失败原因</th>
                  <th>触发时间</th>
                  <th>质控得分</th>
                  <th>高危问题</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {pagedTasks.map((task) => (
                  <tr key={task.id} data-row-task-id={task.id}>
                    <td className="strong">{task.name}</td>
                    <td className="strong">{task.lsh}</td>
                    <td>{task.patientName}</td>
                    <td>
                      <StatusTag value={qcTaskDisplayLabel(task)} />
                    </td>
                    <td>
                      <QcFailureReasonTag record={task} />
                    </td>
                    <td>{task.triggerTime}</td>
                    <td>{task.score ?? '-'}</td>
                    <td>
                      {task.highCount > 0 ? (
                        <span className="tag red">{task.highCount}</span>
                      ) : (
                        '-'
                      )}
                    </td>
                    <td className="actions" data-ann="doctor-task-row-actions">
                      {task.status === 'done' ? (
                        <button
                          className="btn sm"
                          type="button"
                          onClick={() => {
                            const params = new URLSearchParams({
                              task: task.id,
                              returnTo: buildTaskReturnPath(task),
                            })
                            if (task.roundId) params.set('round', task.roundId)
                            navigate(`/doctor/records/${task.lsh}?${params.toString()}`)
                          }}
                        >
                          查看
                        </button>
                      ) : null}
                      {task.status === 'queued' || task.status === 'running' ? (
                        <button
                          className="btn sm action-cancel-btn"
                          type="button"
                          onClick={() => setCancelTask(task)}
                        >
                          <XCircle size={12} />
                          取消质控
                        </button>
                      ) : null}
                      {canRetryQcTask(task) ? (
                        <button
                          className="btn sm warning"
                          type="button"
                          onClick={() => {
                            void dataService
                              .updateQcTaskStatus(task.id, 'queued')
                              .then((next) => {
                                setTasks((current) =>
                                  current.map((item) =>
                                    item.id === next.id ? next : item,
                                  ),
                                )
                                push('任务已重新进入排队')
                              })
                              .catch((reason) =>
                                push(
                                  reason instanceof Error ? reason.message : '重试失败',
                                ),
                              )
                          }}
                        >
                          <RotateCcw size={12} />
                          重试
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
            <DoctorTablePagination
              total={filtered.length}
              page={page}
              pageSize={currentPagination.pageSize}
              onPageChange={(nextPage) => updatePagination(active, { page: nextPage })}
              onPageSizeChange={(nextPageSize) =>
                updatePagination(active, { page: 1, pageSize: nextPageSize })
              }
            />
          </>
        )}
      </section>
      <ConfirmDialog
        open={Boolean(cancelTask)}
        title="取消质控任务"
        confirmText="确认取消"
        onCancel={() => setCancelTask(null)}
        onConfirm={() => {
          if (!cancelTask) return
          void dataService
            .updateQcTaskStatus(cancelTask.id, 'cancelled', '医生手动取消')
            .then((next) => {
              setTasks((current) =>
                current.map((item) => (item.id === next.id ? next : item)),
              )
              setCancelTask(null)
            })
            .catch((reason) =>
              push(reason instanceof Error ? reason.message : '取消失败'),
            )
        }}
      >
        <p className="confirm-message">确认取消该病历的质控任务？</p>
      </ConfirmDialog>
    </div>
  )
}

export function DoctorTemplatesPage() {
  const { push } = useToast()
  const [templates, setTemplates] = useState<TemplateItem[]>([])
  const [search, setSearch] = useState('')
  const [module, setModule] = useState('all')
  const [editTemplate, setEditTemplate] = useState<TemplateItem | null>(null)
  const [templateDraft, setTemplateDraft] = useState<DocumentField[]>([])
  const [templateNameDraft, setTemplateNameDraft] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    dataService
      .listTemplates()
      .then(setTemplates)
      .finally(() => setLoading(false))
  }, [])

  const modules = Array.from(new Set(templates.map((template) => template.module)))
  const filtered = templates.filter(
    (template) =>
      (!search || template.name.includes(search)) &&
      (module === 'all' || template.module === module),
  )

  return (
    <div className="page-stack">
      <PageHeading title="模板管理" />
      <section className="panel">
        <div className="filter-row">
          <div className="search-field">
            <Search size={15} />
            <input
              className="input"
              placeholder="模板名称"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <select className="select" value={module} onChange={(event) => setModule(event.target.value)}>
            <option value="all">全部模块</option>
            {modules.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>
        {loading ? (
          <LoadingState />
        ) : (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>模板名称</th>
                  <th>模块</th>
                  <th>适用范围</th>
                  <th>创建时间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((template) => (
                  <tr key={template.id}>
                    <td className="strong">{template.name}</td>
                    <td>{template.module}</td>
                    <td>{template.scope}</td>
                    <td>{template.createdAt}</td>
                    <td className="actions">
                      <button
                        className="btn sm"
                        type="button"
                        onClick={() => {
                          setTemplateDraft((template.fields ?? []).map((field) => ({ ...field })))
                          setTemplateNameDraft(template.name)
                          setEditTemplate(template)
                        }}
                      >
                        编辑
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <Modal
        open={Boolean(editTemplate)}
        title="编辑模板"
        onClose={() => setEditTemplate(null)}
        footer={
          <>
            <button className="btn" type="button" onClick={() => setEditTemplate(null)}>
              取消
            </button>
            <button
              className="btn primary"
              type="button"
              onClick={() => {
                setTemplates((current) =>
                  current.map((item) =>
                    item.id === editTemplate?.id
                      ? { ...item, name: templateNameDraft, fields: templateDraft }
                      : item,
                  ),
                )
                setEditTemplate(null)
                push('模板已保存')
              }}
            >
              保存
            </button>
          </>
        }
      >
        {editTemplate ? (
          <div style={{ display: 'grid', gap: 10 }}>
            <label style={{ display: 'grid', gap: 5, fontSize: 12 }}>
              模板名称
              <input
                className="input"
                value={templateNameDraft}
                onChange={(event) => setTemplateNameDraft(event.target.value)}
              />
            </label>
            <div className="template-field-list">
              {templateDraft.map((field, index) => (
                <label key={field.key} className="form-field">
                  <span>{field.label}</span>
                  {field.multiline ? (
                    <textarea
                      className="input"
                      style={{ minHeight: 64, padding: 9 }}
                      value={field.value}
                      onChange={(event) =>
                        setTemplateDraft((current) =>
                          current.map((item, itemIndex) =>
                            itemIndex === index ? { ...item, value: event.target.value } : item,
                          ),
                        )
                      }
                    />
                  ) : (
                    <input
                      className="input"
                      value={field.value}
                      onChange={(event) =>
                        setTemplateDraft((current) =>
                          current.map((item, itemIndex) =>
                            itemIndex === index ? { ...item, value: event.target.value } : item,
                          ),
                        )
                      }
                    />
                  )}
                </label>
              ))}
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
