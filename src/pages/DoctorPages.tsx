import {
  AlertCircle,
  ArrowLeft,
  AudioLines,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileText,
  FileSignature,
  LockOpen,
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
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useAuth, useToast } from '../app/AppProviders'
import {
  ConfirmDialog,
  Drawer,
  EmptyState,
  ErrorState,
  LoadingState,
  Modal,
  StatusTag,
} from '../components/ui'
import { dataService } from '../services/dataService'
import {
  canRunDoctorQc,
  doctorStatusLabel,
  rectificationRoundIntro,
  rectificationStatusLabel,
  resolveDoctorMainStatus,
} from '../services/patientStatus'
import type {
  DocumentCategory,
  DocumentField,
  DocumentNode,
  DocumentTreeGroup,
  EvidenceCategory,
  PatientVisit,
  QcEvidence,
  QcIssue,
  QcRule,
  QcTask,
  RectificationMessage,
  TemplateItem,
} from '../types'

const documentModuleOrder = [
  '入院文书',
  '病程记录',
  '出院文书',
  '门诊文书',
  '门诊手术',
  '门诊麻醉',
]
const documentNameOrder = [
  '入院病历（大病历）',
  '入院记录',
  '首次病程记录',
  '日常病程记录',
  '上级医师查房记录',
  '会诊记录',
  '术前讨论/术前小结',
  '手术记录',
  '阶段小结',
  '出院记录',
  '转科记录',
  '门急诊记录',
  '门诊初诊记录',
  '门诊复诊记录',
  '门诊手术记录',
  '门诊麻醉记录',
]

function documentOrderIndex(order: string[], value: string) {
  const index = order.indexOf(value)
  return index === -1 ? 99 : index
}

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

function buildGeneratedDraft(doc: DocumentNode, patient: PatientVisit | null): DocumentField[] {
  const generatedValues: Record<string, string> = {
    chief_complaint:
      patient?.lsh === 'MZ20261206002'
        ? '胃脘胀满反复 1 月，加重 3 天。'
        : '胸闷心悸反复 2 年，加重 1 周。',
    present_illness:
      patient?.lsh === 'MZ20261206002'
        ? '患者 1 月前无明显诱因出现胃脘胀满，进食后加重，伴嗳气、反酸，近 3 天症状加重。'
        : '患者 2 年前无明显诱因出现胸闷、心悸，活动后明显，近 1 周加重并伴乏力。',
    past_history:
      patient?.lsh === 'MZ20261206002'
        ? '慢性胃炎病史 3 年，间断服药；否认高血压、糖尿病病史。'
        : '高血压病史 8 年，规律服用氨氯地平；否认糖尿病、脑卒中病史。',
    allergy_history: '否认药物及食物过敏史。',
    tcm_four_diagnosis:
      patient?.lsh === 'MZ20261206002'
        ? '面色少华，舌淡红、苔薄白，脉弦细。'
        : '面色少华，舌淡暗、苔薄白，脉沉细。',
    tcm_diagnosis: patient?.lsh === 'MZ20261206002' ? '胃痞（脾胃虚弱证）' : '心悸（气阴两虚证）',
    tcm_syndrome: patient?.lsh === 'MZ20261206002' ? '脾胃虚弱证' : '气阴两虚证',
    treatment_principle: patient?.lsh === 'MZ20261206002' ? '健脾和胃，理气消痞。' : '益气养阴，宁心安神。',
    prescription:
      patient?.lsh === 'MZ20261206002'
        ? '香砂六君子汤加减：党参 12g，白术 10g，茯苓 12g，陈皮 6g，木香 6g，砂仁 3g。'
        : '炙甘草汤加减：炙甘草 10g，党参 12g，生地黄 15g，麦冬 12g，桂枝 6g，阿胶 6g。',
    condition_change:
      '患者今日诉胸闷较前缓解，活动后仍有轻度气短，夜间可平卧。查体：血压 138/82 mmHg，心率 76 次/分。',
    lab_review:
      '血常规未见明显异常；胸部 CT 提示双肺纹理增粗，心影稍大，建议结合临床。',
    plan: '继续当前治疗，监测血压及心率变化，根据复查结果调整用药。',
    case_summary: '患者老年男性，慢性病程急性加重，以胸闷心悸为主要表现，结合舌脉考虑气阴两虚。',
    initial_diagnosis: '中医：心悸（气阴两虚证）；西医：冠状动脉粥样硬化性心脏病。',
    treatment_plan:
      patient?.visitType === 'outpatient'
        ? patient.lsh === 'MZ20261206002'
          ? '健脾和胃、理气消痞；结合幽门螺杆菌阳性结果转消化专科评估，1 周后复诊。'
          : '益气养阴、宁心安神；完善心电图检查，1 周后复诊。'
        : '完善心电图、心脏超声及心肌损伤标志物检查；予益气养阴中药及规范西药治疗。',
    admission_diagnosis: '心悸（气阴两虚证）；冠状动脉粥样硬化性心脏病。',
    course_summary: '入院后完善相关检查，予益气养阴、宁心安神中药及冠心病二级预防治疗，症状较前改善。',
    discharge_advice: '规律服药，低盐低脂饮食，1 周后门诊复诊。',
    followup_plan: '继续健脾和胃中药治疗；结合幽门螺杆菌阳性结果转消化专科评估，2 周后复诊。',
  }
  return doc.fields.map((field) => {
    const value =
      generatedValues[field.key] ||
      field.value ||
      `${field.label}：根据当前患者本次就诊资料整理，待医生核对。`
    const source =
      field.key === 'past_history' || field.key === 'allergy_history'
        ? '历史资料'
        : field.key === 'lab_review'
          ? '检查'
          : field.key === 'prescription'
            ? '医嘱'
            : '本次记录'
    return {
      ...field,
      value,
      source,
      sources: [
        {
          id: `ai-source-${doc.id}-${field.key}`,
          directory:
            source === '历史资料'
              ? '历史资料'
              : source === '检查'
                ? '本次记录'
                : source === '医嘱'
                  ? '规则依据'
                  : '本次记录',
          category:
            source === '历史资料'
              ? '病历文书'
              : source === '检查'
                ? '检查'
                : source === '医嘱'
                  ? '规则依据'
                  : '病历文书',
          relation:
            source === '历史资料'
              ? '历史文书'
              : source === '检查'
                ? '检查报告'
                : source === '医嘱'
                  ? '医嘱'
                  : '当前文书',
          sourceName:
            source === '历史资料'
              ? '既往住院记录'
              : source === '检查'
                ? '胸部 CT 报告'
                : source === '医嘱'
                  ? '中药医嘱'
                  : doc.name,
          sourcePath: field.label,
          quoteText: value,
          status: 'available',
        },
      ],
    }
  })
}

function issueSourceLabel(issue: QcIssue): DocumentField['source'] {
  if (issue.evidence.some((item) => item.category === '检验')) return '检验'
  if (issue.evidence.some((item) => item.category === '检查')) return '检查'
  if (issue.evidence.some((item) => item.category === '病理')) return '病理'
  if (issue.evidence.some((item) => item.directory === '历史资料')) return '历史资料'
  if (issue.evidence.some((item) => item.category === '病案首页')) return '病案首页'
  if (issue.evidence.some((item) => item.directory === '规则依据')) return '规则依据'
  return '本次记录'
}

function evidenceCategory(source: {
  directory: string
  category?: string
  relation: string
  type?: string
}): EvidenceCategory {
  if (source.category) return source.category as EvidenceCategory
  if (source.relation === '检验报告' || source.type?.includes('检验')) return '检验'
  if (
    source.relation === '检查报告' ||
    source.type?.includes('检查')
  ) {
    return '检查'
  }
  if (source.relation === '病理报告' || source.type?.includes('病理')) return '病理'
  if (source.directory === '规则依据') return '规则依据'
  return '病历文书'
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

function defaultPatientPageSize() {
  return window.matchMedia('(min-width: 1280px)').matches ? 20 : 10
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
  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  return (
    <div className="pagination">
      <span>共 {total} 条</span>
      <span className="right">
        <select
          className="select"
          style={{ width: 92 }}
          value={pageSize}
          onChange={(event) => onPageSizeChange(Number(event.target.value))}
          aria-label="每页条数"
        >
          <option value={10}>10条/页</option>
          <option value={20}>20条/页</option>
          <option value={50}>50条/页</option>
        </select>
        <span className="muted-text">
          第 {page} / {pageCount} 页
        </span>
        <span className="page-numbers">
          {Array.from({ length: pageCount }, (_, index) => (
            <button
              key={index}
              className={`page-number ${page === index + 1 ? 'active' : ''}`}
              type="button"
              aria-label={`第${index + 1}页`}
              aria-current={page === index + 1 ? 'page' : undefined}
              onClick={() => onPageChange(index + 1)}
            >
              {index + 1}
            </button>
          ))}
        </span>
        <button
          className="icon-btn"
          type="button"
          disabled={page <= 1}
          title={page <= 1 ? '已是第一页' : '上一页'}
          onClick={() => onPageChange(Math.max(1, page - 1))}
        >
          <ChevronLeft size={14} />
        </button>
        <button
          className="icon-btn"
          type="button"
          disabled={page >= pageCount}
          title={page >= pageCount ? '已是最后一页' : '下一页'}
          onClick={() => onPageChange(Math.min(pageCount, page + 1))}
        >
          <ChevronRight size={14} />
        </button>
      </span>
    </div>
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
  | 'latestQc'
  | 'scoreAsc'
  | 'highDesc'
type DoctorListTab = 'pendingSubmit' | 'submitted' | 'archived'
type DoctorArchiveSort = 'archiveTime' | 'scoreAsc' | 'highDesc'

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
  const { session } = useAuth()
  const { push } = useToast()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [patients, setPatients] = useState<PatientVisit[]>([])
  const [messages, setMessages] = useState<RectificationMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState(searchParams.get('q') ?? '')
  const [listTab, setListTab] = useState<DoctorListTab>(() => {
    const initial = searchParams.get('tab')
    return initial === 'archived' || initial === 'submitted'
      ? initial
      : 'pendingSubmit'
  })
  const [qcStatus, setQcStatus] = useState<'all' | PatientVisit['qcStatus']>(() => {
    const initial = searchParams.get('qc')
    return doctorQcStatusFilters.includes(initial as 'all' | PatientVisit['qcStatus'])
      ? (initial as 'all' | PatientVisit['qcStatus'])
      : 'all'
  })
  const [visitDateFrom, setVisitDateFrom] = useState(searchParams.get('from') ?? '')
  const [visitDateTo, setVisitDateTo] = useState(searchParams.get('to') ?? '')
  const [sort, setSort] = useState<DoctorPatientSort>(() => {
    const initial = searchParams.get('sort')
    return initial === 'submitTime' ||
      initial === 'latestQc' ||
      initial === 'scoreAsc' ||
      initial === 'highDesc'
      ? initial
      : 'visitTime'
  })
  const [submitDateFrom, setSubmitDateFrom] = useState(
    searchParams.get('submitFrom') ?? '',
  )
  const [submitDateTo, setSubmitDateTo] = useState(
    searchParams.get('submitTo') ?? '',
  )
  const [archiveDateFrom, setArchiveDateFrom] = useState(
    searchParams.get('archiveFrom') ?? '',
  )
  const [archiveDateTo, setArchiveDateTo] = useState(
    searchParams.get('archiveTo') ?? '',
  )
  const [archiveSort, setArchiveSort] = useState<DoctorArchiveSort>(() => {
    const initial = searchParams.get('archiveSort')
    return initial === 'scoreAsc' || initial === 'highDesc'
      ? initial
      : 'archiveTime'
  })
  const [rowSelectionByTab, setRowSelectionByTab] = useState<
    Record<DoctorListTab, Record<string, boolean>>
  >({ pendingSubmit: {}, submitted: {}, archived: {} })
  const [batchModeByTab, setBatchModeByTab] = useState<
    Record<DoctorListTab, 'submit' | 'qc' | null>
  >({ pendingSubmit: null, submitted: null, archived: null })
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
    pageIndex: Math.max(0, (Number(searchParams.get('page')) || 1) - 1),
    pageSize: Number(searchParams.get('pageSize')) || defaultPatientPageSize(),
  }))
  const [batchSubmitOpen, setBatchSubmitOpen] = useState(false)
  const [batchSubmitSignature, setBatchSubmitSignature] = useState(false)
  const [batchSubmitRunning, setBatchSubmitRunning] = useState(false)
  const [batchQcOpen, setBatchQcOpen] = useState(false)
  const [unlockTarget, setUnlockTarget] = useState<PatientVisit | null>(null)
  const [unlockReason, setUnlockReason] = useState('')
  const [unlockConfirm, setUnlockConfirm] = useState<PatientVisit | null>(null)
  const tableWrapRef = useRef<HTMLDivElement>(null)
  const filterSignature = [
    search,
    qcStatus,
    visitDateFrom,
    visitDateTo,
    submitDateFrom,
    submitDateTo,
    archiveDateFrom,
    archiveDateTo,
  ].join('|')
  const previousFilterSignatureRef = useRef(filterSignature)
  const pageResetSignature = [filterSignature, sort, archiveSort].join('|')
  const previousPageResetSignatureRef = useRef(pageResetSignature)
  const doctorColumnLabel = session?.user.visitScope === 'outpatient' ? '接诊医师' : '经治医师'
  const visitTimeLabel = session?.user.visitScope === 'outpatient' ? '就诊时间' : '入院时间'

  const load = () => {
    setLoading(true)
    setError('')
    Promise.all([dataService.listPatients(), dataService.listMessages()])
      .then(([nextPatients, nextMessages]) => {
        setPatients(nextPatients)
        setMessages(nextMessages)
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : '加载失败'))
      .finally(() => setLoading(false))
  }

  useEffect(load, [])
  useEffect(() => {
    window.addEventListener('qc:patients-changed', load)
    return () => window.removeEventListener('qc:patients-changed', load)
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

  const latestRoundByLsh = useMemo(() => {
    const byLsh = new Map<string, RectificationMessage>()
    messages
      .slice()
      .sort((a, b) => b.roundNo - a.roundNo || b.feedbackTime.localeCompare(a.feedbackTime))
      .forEach((message) => {
        if (!byLsh.has(message.lsh)) byLsh.set(message.lsh, message)
      })
    return byLsh
  }, [messages])

  const isEligibleForBatch = (
    patient: PatientVisit,
    tab: DoctorListTab = listTab,
    mode: 'submit' | 'qc' | null = batchMode,
  ) => {
    if (patient.archiveStatus === 'archived' || mode === null) return false
    const status = resolveDoctorMainStatus(patient, latestRoundByLsh.get(patient.lsh))
    if (mode === 'submit') {
      return tab === 'pendingSubmit' && status === '未提交'
    }
    return (
      ((tab === 'pendingSubmit' && status === '未提交') ||
        (tab === 'submitted' && status === '已提交')) &&
      canRunDoctorQc(patient, latestRoundByLsh.get(patient.lsh))
    )
  }

  useEffect(() => {
    setRowSelectionByTab((current) => {
      const next = { ...current }
      let changed = false
      for (const tab of ['pendingSubmit', 'submitted', 'archived'] as DoctorListTab[]) {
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
    return patients
      .filter((patient) => {
        const latestRound = latestRoundByLsh.get(patient.lsh)
        const matchesKeyword =
          !keyword ||
          patient.name.toLowerCase().includes(keyword) ||
          patient.lsh.toLowerCase().includes(keyword)
        const matchesListTab =
          listTab === 'archived'
            ? patient.archiveStatus === 'archived'
            : patient.archiveStatus !== 'archived' &&
              (listTab === 'pendingSubmit'
                ? doctorStatusLabel(patient, latestRound) === '未提交'
                : doctorStatusLabel(patient, latestRound) === '已提交')
        return (
          matchesKeyword &&
          matchesListTab &&
          (listTab === 'archived'
            ? matchesArchiveDate(patient)
            : (qcStatus === 'all' || patient.qcStatus === qcStatus) &&
              (listTab === 'submitted'
                ? matchesSubmitDate(patient)
                : matchesVisitDate(patient)))
        )
      })
      .sort((a, b) => {
        if (listTab === 'archived') {
          if (archiveSort === 'scoreAsc') {
            return (a.score ?? 101) - (b.score ?? 101)
          }
          if (archiveSort === 'highDesc') {
            return b.highCount - a.highCount || (b.score ?? 0) - (a.score ?? 0)
          }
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
    qcStatus,
    visitDateFrom,
    visitDateTo,
    submitDateFrom,
    submitDateTo,
    sort,
    archiveDateFrom,
    archiveDateTo,
    archiveSort,
  ])

  const buildReturnPath = () => {
    const params = new URLSearchParams({
      q: search,
      tab: listTab,
      qc: qcStatus,
      from: visitDateFrom,
      to: visitDateTo,
      submitFrom: submitDateFrom,
      submitTo: submitDateTo,
      sort,
      archiveFrom: archiveDateFrom,
      archiveTo: archiveDateTo,
      archiveSort,
      page: String(pagination.pageIndex + 1),
      pageSize: String(pagination.pageSize),
    })
    return `/doctor/patients?${params.toString()}`
  }

  const openRecord = (lsh: string) => {
    const returnPath = buildReturnPath()
    sessionStorage.setItem(
      `doctor-patients-scroll:${returnPath}`,
      String(tableWrapRef.current?.scrollTop ?? 0),
    )
    navigate(`/doctor/records/${lsh}?returnTo=${encodeURIComponent(returnPath)}`)
  }

  const scrollKey = `doctor-patients-scroll:${buildReturnPath()}`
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

  const columnHelper = createColumnHelper<PatientVisit>()
  const columns = useMemo(
    () => [
      ...(listTab !== 'archived'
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
      columnHelper.accessor('qcStatus', {
        header: '质控状态',
        cell: (info) => {
          const labels: Record<PatientVisit['qcStatus'], string> = {
            not_run: '未质控',
            queued: '排队中',
            running: '质控中',
            done: '已质控',
            failed: '质控失败',
            cancelled: '已取消',
          }
          return <StatusTag value={labels[info.getValue()]} />
        },
      }),
      columnHelper.accessor('latestQcTime', {
        header: '最新质控时间',
        cell: ({ row }) => doctorQcTimeLabel(row.original),
      }),
      ...(listTab === 'archived'
        ? [
            columnHelper.accessor('archiveTime', {
              header: '归档时间',
              cell: (info) => info.getValue() ?? '-',
            }),
          ]
        : []),
      columnHelper.accessor('score', {
        header: listTab === 'archived' ? '归档时质控得分' : '质控得分',
        cell: (info) => (info.getValue() ?? '-'),
      }),
      columnHelper.accessor('highCount', {
        header: listTab === 'archived' ? '归档时高危问题数' : '高危问题',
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
          const unlockable =
            listTab === 'submitted' &&
            row.original.archiveStatus !== 'archived' &&
            resolveDoctorMainStatus(
              row.original,
              latestRoundByLsh.get(row.original.lsh),
            ) === '已提交'
          return (
            <div className="row-actions">
              <button
                className="btn sm"
                type="button"
                onClick={() => openRecord(row.original.lsh)}
              >
                查看质控详情
              </button>
              {unlockable ? (
                <button
                  className="btn sm"
                  type="button"
                  onClick={() => {
                    setUnlockReason('')
                    setUnlockTarget(row.original)
                  }}
                >
                  <LockOpen size={12} />
                  解锁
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
      if (listTab === 'archived') return false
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
      ((listTab === 'pendingSubmit' && status === '未提交') ||
        (listTab === 'submitted' && status === '已提交')) &&
      canRunDoctorQc(patient, latestRoundByLsh.get(patient.lsh))
    )
  })
  const batchTargets =
    batchMode === 'submit'
      ? batchSubmitPatients
      : batchMode === 'qc'
        ? batchQcPatients
        : []
  const pendingSubmitCount = patients.filter(
    (patient) =>
      patient.archiveStatus !== 'archived' &&
      doctorStatusLabel(patient, latestRoundByLsh.get(patient.lsh)) === '未提交',
  ).length
  const submittedCount = patients.filter(
    (patient) =>
      patient.archiveStatus !== 'archived' &&
      doctorStatusLabel(patient, latestRoundByLsh.get(patient.lsh)) === '已提交',
  ).length
  const archivedPatientCount = patients.filter(
    (patient) => patient.archiveStatus === 'archived',
  ).length
  const batchHint =
    batchMode === null
      ? '请选择批量操作后，再勾选符合条件的病历。'
      : batchTargets.length === 0
        ? batchMode === 'submit'
          ? '请勾选未提交病历。'
          : '请勾选未归档且未在排队或质控中的病历。'
        : `已选 ${batchTargets.length} 份符合条件的病历。`

  return (
    <div className="page-stack patient-list-page">
      <PageHeading title="患者列表" />

      <section className="panel patient-list-panel">
        <div className="sub-tabs">
          <button
            className={`sub-tab ${listTab === 'pendingSubmit' ? 'active' : ''}`}
            type="button"
            onClick={() => {
              setListTab('pendingSubmit')
              if (sort === 'submitTime') setSort('visitTime')
              setUnlockTarget(null)
              setPagination((current) =>
                current.pageIndex === 0 ? current : { ...current, pageIndex: 0 },
              )
            }}
          >
            待提交
            <em className="tab-count">{pendingSubmitCount}</em>
          </button>
          <button
            className={`sub-tab ${listTab === 'submitted' ? 'active' : ''}`}
            type="button"
            onClick={() => {
              setListTab('submitted')
              setUnlockTarget(null)
              setPagination((current) =>
                current.pageIndex === 0 ? current : { ...current, pageIndex: 0 },
              )
            }}
          >
            已提交
            <em className="tab-count">{submittedCount}</em>
          </button>
          <button
            className={`sub-tab ${listTab === 'archived' ? 'active' : ''}`}
            type="button"
            onClick={() => {
              setListTab('archived')
              setUnlockTarget(null)
              setPagination((current) =>
                current.pageIndex === 0 ? current : { ...current, pageIndex: 0 },
              )
            }}
          >
            已归档
            <em className="tab-count">{archivedPatientCount}</em>
          </button>
        </div>
        <div className="filter-row">
          <div className="search-field">
            <Search size={15} />
            <input
              className="input"
              placeholder="患者姓名 / 流水号"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          {listTab === 'archived' ? (
            <>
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
              <select
                className="select"
                value={archiveSort}
                onChange={(event) =>
                  setArchiveSort(event.target.value as DoctorArchiveSort)
                }
                aria-label="归档排序方式"
              >
                <option value="archiveTime">按归档时间（最新在前）</option>
                <option value="scoreAsc">按归档时质控得分（低分在前）</option>
                <option value="highDesc">按归档时高危问题数（多在前）</option>
              </select>
            </>
          ) : (
            <>
              <select
                className="select"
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
              {listTab === 'submitted' ? (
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
              ) : (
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
              )}
              <select
                className="select"
                value={sort}
                onChange={(event) => setSort(event.target.value as DoctorPatientSort)}
                aria-label="排序方式"
              >
                <option value="visitTime">按{visitTimeLabel}（最新在前）</option>
                {listTab === 'submitted' ? (
                  <option value="submitTime">按提交时间（最新在前）</option>
                ) : null}
                <option value="latestQc">按最新质控时间</option>
                <option value="scoreAsc">按质控得分（低分在前）</option>
                <option value="highDesc">按高危问题（多在前）</option>
              </select>
            </>
          )}
          <button
            className="btn"
            type="button"
            onClick={() => {
              setSearch('')
              if (listTab === 'archived') {
                setArchiveDateFrom('')
                setArchiveDateTo('')
                setArchiveSort('archiveTime')
              } else {
                setQcStatus('all')
                setVisitDateFrom('')
                setVisitDateTo('')
                setSubmitDateFrom('')
                setSubmitDateTo('')
                setSort('visitTime')
              }
            }}
          >
            重置
          </button>
        </div>

        {listTab !== 'archived' ? (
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
                      setBatchSubmitSignature(false)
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
                type="button"
                title={
                  batchMode === 'qc' && batchTargets.length === 0
                    ? '再次点击退出批量AI质控'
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
                批量AI质控
                {batchMode === 'qc' && batchQcPatients.length > 0
                  ? `（${batchQcPatients.length}）`
                  : ''}
              </button>
            </div>
            <span className="selection-hint">{batchHint}</span>
          </div>
        ) : null}

        {loading ? (
          <LoadingState label="正在加载患者列表" />
        ) : error ? (
          <ErrorState description={error} onRetry={load} />
        ) : filtered.length === 0 ? (
          <EmptyState
            title={
              listTab === 'archived'
                ? '暂无已归档病历'
                : listTab === 'pendingSubmit'
                  ? '暂无待提交病历'
                  : '暂无已提交病历'
            }
            description="调整筛选条件后重试。"
          />
        ) : (
          <>
            <div className="data-table-wrap" ref={tableWrapRef}>
              <table className="data-table">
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
                    <tr key={row.id}>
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
            <div className="pagination">
              <span>共 {filtered.length} 条</span>
              <span className="right">
                <select
                  className="select"
                  style={{ width: 92 }}
                  value={pagination.pageSize}
                  onChange={(event) =>
                    setPagination({ pageIndex: 0, pageSize: Number(event.target.value) })
                  }
                >
                  <option value={10}>10条/页</option>
                  <option value={20}>20条/页</option>
                  <option value={50}>50条/页</option>
                </select>
                <span className="muted-text">
                  第 {table.getState().pagination.pageIndex + 1} / {table.getPageCount()} 页
                </span>
                <span className="page-numbers">
                  {Array.from({ length: table.getPageCount() }, (_, index) => (
                    <button
                      key={index}
                      className={`page-number ${
                        table.getState().pagination.pageIndex === index ? 'active' : ''
                      }`}
                      type="button"
                      aria-label={`第${index + 1}页`}
                      aria-current={
                        table.getState().pagination.pageIndex === index ? 'page' : undefined
                      }
                      onClick={() => table.setPageIndex(index)}
                    >
                      {index + 1}
                    </button>
                  ))}
                </span>
                <button
                  className="icon-btn"
                  type="button"
                  disabled={!table.getCanPreviousPage()}
                  title={!table.getCanPreviousPage() ? '已是第一页' : '上一页'}
                  onClick={() => table.previousPage()}
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  className="icon-btn"
                  type="button"
                  disabled={!table.getCanNextPage()}
                  title={!table.getCanNextPage() ? '已是最后一页' : '下一页'}
                  onClick={() => table.nextPage()}
                >
                  <ChevronRight size={14} />
                </button>
              </span>
            </div>
          </>
        )}
      </section>

      <Modal
        open={batchSubmitOpen}
        title="电子签名并提交"
        onClose={() => {
          setBatchSubmitOpen(false)
          setBatchSubmitSignature(false)
        }}
        footer={
          <>
            <button
              className="btn"
              type="button"
              onClick={() => {
                setBatchSubmitOpen(false)
                setBatchSubmitSignature(false)
              }}
            >
              取消
            </button>
            <button
              className="btn primary"
              type="button"
              disabled={!batchSubmitSignature || batchSubmitRunning}
              onClick={async () => {
                if (!batchSubmitSignature) return
                setBatchSubmitRunning(true)
                try {
                  for (const patient of batchSubmitPatients) {
                    await dataService.submitPatient(patient.lsh)
                  }
                  push(`已完成 ${batchSubmitPatients.length} 份病历的电子签名并提交`)
                  setBatchSubmitOpen(false)
                  setBatchSubmitSignature(false)
                  setRowSelection({})
                  setBatchMode(null)
                  load()
                } catch (reason) {
                  push(reason instanceof Error ? reason.message : '批量提交失败')
                } finally {
                  setBatchSubmitRunning(false)
                }
              }}
            >
              {batchSubmitRunning ? '提交中' : '确认签名并提交'}
            </button>
          </>
        }
      >
        <div className="detail-stack">
          <div className="confirm-summary">
            <div>
              <span>提交病历</span>
              <strong>{batchSubmitPatients.length} 份</strong>
            </div>
            <div>
              <span>签名医师</span>
              <strong>{session?.user.name ?? '-'} · 医院个人数字证书</strong>
            </div>
            <div>
              <span>提交后</span>
              <strong>病历进入待质控，医生不可直接改写正式病历。</strong>
            </div>
          </div>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>患者</th>
                  <th>流水号</th>
                  <th>科室</th>
                  <th>{doctorColumnLabel}</th>
                  <th>{session?.user.visitScope === 'outpatient' ? '就诊时间' : '入院时间'}</th>
                </tr>
              </thead>
              <tbody>
                {batchSubmitPatients.map((patient) => (
                  <tr key={patient.lsh}>
                    <td>{patient.name}</td>
                    <td>{patient.lsh}</td>
                    <td>{patient.dept}</td>
                    <td>{patient.doctorName}</td>
                    <td>{patient.visitTime}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <label className="check-line">
            <input
              type="checkbox"
              checked={batchSubmitSignature}
              onChange={(event) => setBatchSubmitSignature(event.target.checked)}
            />
            <span>确认以上病历内容真实完整，并使用本人电子签名提交。</span>
          </label>
        </div>
      </Modal>

      <ConfirmDialog
        open={batchQcOpen}
        title="批量AI质控"
        confirmText="开始质控"
        onCancel={() => setBatchQcOpen(false)}
        onConfirm={async () => {
          try {
            await dataService.triggerDoctorQcBatch(
              batchQcPatients.map((patient) => patient.lsh),
            )
            push(
              `已触发 ${batchQcPatients.length} 份质控，任务运行情况请在左侧质控任务下查看。`,
            )
            setBatchQcOpen(false)
            setRowSelection({})
            setBatchMode(null)
            load()
          } catch (reason) {
            push(reason instanceof Error ? reason.message : '批量质控失败')
          }
        }}
      >
        已选择 {batchQcPatients.length} 份符合条件病历，将为每份病历创建质控任务，运行情况可在左侧质控任务查看。
      </ConfirmDialog>

      <Modal
        open={Boolean(unlockTarget)}
        title="解锁病历"
        onClose={() => setUnlockTarget(null)}
        footer={
          <>
            <button className="btn" type="button" onClick={() => setUnlockTarget(null)}>
              取消
            </button>
            <button
              className="btn primary"
              type="button"
              disabled={unlockReason.trim().length < 4}
              onClick={() => {
                if (!unlockTarget) return
                setUnlockConfirm(unlockTarget)
                setUnlockTarget(null)
              }}
            >
              下一步
            </button>
          </>
        }
      >
        {unlockTarget ? (
          <div className="detail-stack">
            <div className="confirm-summary">
              <div>
                <span>解锁对象</span>
                <strong>
                  {unlockTarget.name} · {unlockTarget.lsh}
                </strong>
              </div>
              <div>
                <span>当前状态</span>
                <StatusTag
                  value={doctorStatusLabel(
                    unlockTarget,
                    latestRoundByLsh.get(unlockTarget.lsh),
                  )}
                />
              </div>
            </div>
            <label className="form-field">
              <span>
                解锁原因 <span style={{ color: 'var(--danger)' }}>*</span>
              </span>
              <textarea
                className="input"
                style={{ minHeight: 88, padding: 9 }}
                value={unlockReason}
                placeholder="请填写需要继续修改的内容"
                onChange={(event) => setUnlockReason(event.target.value)}
              />
            </label>
            <div className="notice warning">
              <LockOpen size={15} />
              <span>
                解锁后病历状态退回未提交；已完成质控得分、问题结果和审计记录保持不变。
                {unlockTarget.qcStatus === 'queued' || unlockTarget.qcStatus === 'running'
                  ? ' 管理端该病历的排队中或运行中质控任务会同时取消，迟到的质控结果不会写回。'
                  : ''}
              </span>
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(unlockConfirm)}
        title="确认解锁"
        confirmText="确认解锁"
        onCancel={() => setUnlockConfirm(null)}
        onConfirm={async () => {
          if (!unlockConfirm) return
          try {
            await dataService.unlockPatient(unlockConfirm.lsh, unlockReason)
            push('病历已解锁，质控端已收到通知')
            setUnlockConfirm(null)
            load()
          } catch (reason) {
            push(reason instanceof Error ? reason.message : '解锁失败')
          }
        }}
      >
        {unlockConfirm ? (
          <div className="confirm-summary">
            <div>
              <span>对象</span>
              <strong>
                {unlockConfirm.name} · {unlockConfirm.lsh}
              </strong>
            </div>
            <div>
              <span>影响范围</span>
              <strong>退回编辑中/未提交并移出管理端当前列表；已完成质控结果保留，排队中或运行中的管理端任务取消，原因记为“医生已解锁退回”。</strong>
            </div>
          </div>
        ) : null}
      </ConfirmDialog>
    </div>
  )
}

function DocumentFieldRow({
  field,
  editing,
  onChange,
  highlight,
  onSourceClick,
}: {
  field: DocumentField
  editing: boolean
  onChange: (value: string) => void
  highlight?: 'high' | 'review'
  onSourceClick?: () => void
}) {
  const sourceLabels = Array.from(
    new Set(
      field.sources?.length
        ? field.sources.map((source) => source.sourceName)
        : field.source
          ? [field.source]
          : [],
    ),
  )
  return (
    <div
      className={`field-row ${highlight ? `field-highlight ${highlight}` : ''}`}
      data-field-key={field.key}
    >
      <label>
        {field.label}
        {sourceLabels.map((label) =>
          onSourceClick ? (
            <button
              key={label}
              type="button"
              className="tag blue field-source-tag"
              title="查看字段依据"
              onClick={onSourceClick}
            >
              {label}
            </button>
          ) : (
            <span key={label} className="tag blue" style={{ marginLeft: 6, height: 18 }}>
              {label}
            </span>
          ),
        )}
      </label>
      {editing ? (
        field.multiline ? (
          <textarea value={field.value} onChange={(event) => onChange(event.target.value)} />
        ) : (
          <input value={field.value} onChange={(event) => onChange(event.target.value)} />
        )
      ) : (
        <div className="field-value">{field.value}</div>
      )}
    </div>
  )
}

export function DoctorRecordPage() {
  const { lsh = '' } = useParams()
  const { push } = useToast()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const returnTo = searchParams.get('returnTo') ?? '/doctor/patients'
  const [patient, setPatient] = useState<PatientVisit | null>(null)
  const [documents, setDocuments] = useState<DocumentNode[]>([])
  const [issues, setIssues] = useState<QcIssue[]>([])
  const [rules, setRules] = useState<QcRule[]>([])
  const [selectedDocId, setSelectedDocId] = useState('')
  const [assistTab, setAssistTab] = useState<'qc' | 'rectification' | 'voice'>(
    searchParams.get('panel') === 'rectification' ? 'rectification' : 'qc',
  )
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [qcRunState, setQcRunState] = useState<
    'idle' | 'queued' | 'running' | 'done' | 'failed'
  >('idle')
  const [latestQcAt, setLatestQcAt] = useState('')
  const [issueFilter, setIssueFilter] = useState<'all' | 'high' | 'review'>('all')
  const [evidenceIssue, setEvidenceIssue] = useState<QcIssue | null>(null)
  const [fieldEvidence, setFieldEvidence] = useState<DocumentField | null>(null)
  const [oneClickIssue, setOneClickIssue] = useState<QcIssue | null>(null)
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
  const [lastSaved, setLastSaved] = useState('10:26')
  const [dirty, setDirty] = useState(false)
  const [aiOpen, setAiOpen] = useState(false)
  const [aiDraft, setAiDraft] = useState<DocumentField[]>([])
  const [aiRunning, setAiRunning] = useState(false)
  const [aiElapsed, setAiElapsed] = useState(0)
  const [signOpen, setSignOpen] = useState(false)
  const [signConfirmed, setSignConfirmed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [conflictOpen, setConflictOpen] = useState(false)
  const [issueAction, setIssueAction] = useState<{
    issue: QcIssue
    mode: 'modify' | 'appeal'
  } | null>(null)
  const [issueActionNote, setIssueActionNote] = useState('')
  const [rectificationActions, setRectificationActions] = useState<
    Record<string, 'fixed' | 'appealed'>
  >({})
  const [rectificationNote, setRectificationNote] = useState('')
  const [rectificationSignOpen, setRectificationSignOpen] = useState(false)
  const [rectificationSignConfirmed, setRectificationSignConfirmed] = useState(false)
  const [submittingRound, setSubmittingRound] = useState(false)

  const load = () => {
    setLoading(true)
    setError('')
    Promise.all([
      dataService.getPatient(lsh),
      dataService.getDocuments(lsh),
      dataService.getIssues(lsh),
      dataService.listRules(),
    ])
      .then(([nextPatient, nextDocuments, nextIssues, nextRules]) => {
        setPatient(nextPatient)
        setDocuments(nextDocuments)
        setIssues(nextIssues)
        setRules(nextRules)
        setQcRunState(
          nextPatient.qcStatus === 'done'
            ? 'done'
            : nextPatient.qcStatus === 'queued'
              ? 'queued'
            : nextPatient.qcStatus === 'running'
              ? 'running'
              : nextPatient.qcStatus === 'failed'
                ? 'failed'
                : 'idle',
        )
        setLatestQcAt(clockText(nextPatient.latestQcTime))
        setSelectedDocId((current) => current || nextDocuments[0]?.id || '')
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : '加载失败'))
      .finally(() => setLoading(false))
    dataService.listMessages().then(setMessages).catch(() => undefined)
  }

  useEffect(load, [lsh])

  useEffect(() => {
    if (!highlight) return
    const clear = () => setHighlight(null)
    const timer = window.setTimeout(clear, 8000)
    const clickTimer = window.setTimeout(() => {
      window.addEventListener('click', clear, { once: true })
    }, 0)
    requestAnimationFrame(() => {
      document
        .querySelector(`[data-field-key="${highlight.fieldKey ?? ''}"]`)
        ?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    })
    return () => {
      window.clearTimeout(timer)
      window.clearTimeout(clickTimer)
      window.removeEventListener('click', clear)
    }
  }, [highlight])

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
    if (voiceSeconds > 0 && voiceSeconds % 4 === 0) {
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

  useEffect(() => {
    if (!aiRunning) return
    const timer = window.setInterval(() => setAiElapsed((current) => current + 1), 1000)
    return () => window.clearInterval(timer)
  }, [aiRunning])

  const selectedDoc = documents.find((doc) => doc.id === selectedDocId)
  const isArchived = patient?.archiveStatus === 'archived'
  const ruleByCode = useMemo(
    () => new Map(rules.map((rule) => [rule.ruleCode, rule])),
    [rules],
  )
  const issueDimension = (issue: QcIssue) =>
    ruleByCode.get(issue.ruleCode)?.dimension || issue.issueType
  const openIssues = issues.filter((issue) => issue.status === 'open')
  const documentOrder = new Map(documents.map((doc, index) => [doc.id, index]))
  const sortedIssues = [...openIssues].sort((a, b) => {
    const severityOrder = Number(b.severity === 'high') - Number(a.severity === 'high')
    if (severityOrder !== 0) return severityOrder
    return (documentOrder.get(a.docId) ?? 0) - (documentOrder.get(b.docId) ?? 0)
  })
  const visibleIssues = sortedIssues.filter(
    (issue) => issueFilter === 'all' || issue.severity === issueFilter,
  )
  const highIssueCounts = openIssues
    .filter((issue) => issue.severity === 'high' && issue.status === 'open')
    .reduce<Record<string, number>>((counts, issue) => {
      counts[issue.docId] = (counts[issue.docId] ?? 0) + 1
      return counts
    }, {})
  const highCount = openIssues.filter(
    (issue) => issue.severity === 'high' && issue.status === 'open',
  ).length
  const reviewCount = openIssues.filter(
    (issue) => issue.severity === 'review' && issue.status === 'open',
  ).length
  const patientRounds = messages
    .filter((message) => message.lsh === lsh)
    .sort((a, b) => b.roundNo - a.roundNo)
  const requestedRoundId = searchParams.get('round')
  const relatedRound =
    patientRounds.find((message) => message.roundId === requestedRoundId) ?? patientRounds[0]
  const relatedRoundIntro = relatedRound
    ? rectificationRoundIntro(relatedRound, patientRounds)
    : null
  const rectificationEditable = relatedRound?.status === '待整改' && !isArchived
  const roundIssues = relatedRound
    ? [...issues.filter((issue) =>
        relatedRound.issueIds?.length
          ? relatedRound.issueIds.includes(issue.id)
          : issue.roundId === relatedRound.roundId,
      )].sort((a, b) => {
        const severityOrder = Number(b.severity === 'high') - Number(a.severity === 'high')
        if (severityOrder !== 0) return severityOrder
        return (documentOrder.get(a.docId) ?? 0) - (documentOrder.get(b.docId) ?? 0)
      })
    : []
  const editing = Boolean(
    selectedDoc?.editable &&
      patient?.archiveStatus !== 'archived' &&
      (patient?.submitStatus === 'unsubmitted' || rectificationEditable),
  )
  const voiceEditable = editing
  const canAiGenerate = Boolean(
    editing &&
      selectedDoc?.nodeType === 'clinical_document' &&
      patient?.visitType === 'inpatient' &&
      selectedDoc.name === '出院记录',
  )
  const voiceSupported =
    patient?.visitType === 'outpatient' &&
    ['门诊初诊记录', '门诊复诊记录', '门急诊记录'].includes(selectedDoc?.name ?? '')
  const assistTabs = [
    { key: 'qc' as const, label: 'AI质控' },
    ...(relatedRound ? [{ key: 'rectification' as const, label: '整改消息' }] : []),
    ...(voiceSupported
      ? [{ key: 'voice' as const, label: voiceEditable ? '语音录入' : '语音记录' }]
      : []),
  ]
  const qcRunning = qcRunState === 'running'
  const qcLockedReason = isArchived
    ? '病历已归档，不可重新质控'
    : ['待整改', '已整改待复核', '已申诉待复核'].includes(relatedRound?.status ?? '')
      ? '整改或复核中的病历不可重新质控'
      : ''
  const fieldSourceItems = fieldEvidence
    ? fieldEvidence.sources?.length
      ? fieldEvidence.sources
      : [
          {
            id: `field-source-${selectedDoc?.id ?? 'doc'}-${fieldEvidence.key}`,
            directory: '本次记录' as const,
            category: '病历文书' as const,
            relation: '当前文书' as const,
            sourceName: selectedDoc?.name ?? '当前文书',
            sourcePath: fieldEvidence.label,
            quoteText: fieldEvidence.value,
            status: 'available' as const,
          },
        ]
    : []
  const evidenceRule = evidenceIssue ? ruleByCode.get(evidenceIssue.ruleCode) : undefined
  const showEvidenceSources =
    Boolean(evidenceIssue?.evidence.some((item) => item.directory !== '规则依据')) &&
    evidenceRule?.executor !== 'R'
  const ruleModule = evidenceRule?.module ?? evidenceIssue?.docName ?? '病历文书'
  const ruleRecordType =
    evidenceRule?.recordType ??
    (evidenceIssue?.docName.includes('门诊') ? '门诊病历' : '住院病历')

  const currentDocuments = documents.filter((doc) => doc.contextKind === 'current')
  const historyDocuments = documents.filter((doc) => doc.contextKind === 'history')
  const historyVisits = Array.from(
    historyDocuments.reduce((groups, doc) => {
      const key = doc.visitKey
      const existing = groups.get(key)
      groups.set(key, {
        key,
        visitTime: doc.visitTime ?? '',
        dept: doc.dept ?? patient?.dept ?? '',
        docs: [...(existing?.docs ?? []), doc],
      })
      return groups
    }, new Map<string, { key: string; visitTime: string; dept: string; docs: DocumentNode[] }>()),
  )
    .map(([, value]) => value)
    .sort((a, b) => b.visitTime.localeCompare(a.visitTime))

  const categoryOrder: DocumentCategory[] = ['病案首页', '病历文书', '检验', '检查', '病理']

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
        (a, b) => documentOrderIndex(documentModuleOrder, a) - documentOrderIndex(documentModuleOrder, b),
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
                .sort(
                  (a, b) =>
                    documentOrderIndex(documentNameOrder, a.name) -
                      documentOrderIndex(documentNameOrder, b.name) ||
                    a.name.localeCompare(b.name, 'zh-CN'),
                )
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
        {categoryDocs.map(renderDocumentButton)}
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
    setQcRunState('running')
    push('已触发 AI 质控，任务运行情况请在左侧质控任务下查看。')
    try {
      const result = await dataService.runDoctorQc(lsh)
      setIssues(result.issues)
      setLatestQcAt(clockText(result.latestQcTime))
      setPatient((current) =>
        current
          ? {
              ...current,
              qcStatus: 'done',
              score: result.score,
              latestQcTime: result.latestQcTime,
              highCount: result.issues.filter((issue) => issue.severity === 'high').length,
              reviewCount: result.issues.filter((issue) => issue.severity === 'review').length,
            }
          : current,
      )
      setQcRunState('done')
      push(
        result.issues.length === 0
          ? '质控已完成，本次无待处理问题'
          : '质控已完成，可在左侧质控任务查看记录',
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
    setDirty(true)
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
    setDirty(true)
  }

  const redo = () => {
    const next = redoStack[redoStack.length - 1]
    if (!next) return
    setRedoStack((current) => current.slice(0, -1))
    setUndoStack((current) => [...current, documents])
    setDocuments(next)
    setDirty(true)
  }

  const openAiGenerate = () => {
    if (!selectedDoc) return
    setAiDraft([])
    setAiRunning(true)
    setAiElapsed(0)
    setAiOpen(true)
    window.setTimeout(() => {
      setAiDraft(buildGeneratedDraft(selectedDoc, patient))
      setAiRunning(false)
    }, 1200)
  }

  const saveNow = async () => {
    if (!selectedDoc) return
    setSaving(true)
    try {
      await dataService.saveDocument(lsh, selectedDoc.id)
      setLastSaved(new Date().toLocaleTimeString('zh-CN', { hour12: false, hour: '2-digit', minute: '2-digit' }))
      setDirty(false)
      push('当前文书已保存')
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : '保存失败'
      if (message.includes('版本')) {
        setConflictOpen(true)
      } else {
        push(message)
      }
    } finally {
      setSaving(false)
    }
  }

  const locateIssue = (issue: QcIssue) => {
    setSelectedDocId(issue.docId)
    setIssueFilter('all')
    setHighlight({
      docId: issue.docId,
      fieldKey: issue.targetFieldKey,
      severity: issue.severity,
    })
  }

  const applyIssueFieldFix = (issue: QcIssue) => {
    if (!issue.targetFieldKey || !issue.proposedValue) return false
    const targetDoc = documents.find((doc) => doc.id === issue.docId)
    if (!targetDoc || !targetDoc.editable) {
      push('当前文书不可编辑，无法写入修改内容')
      return false
    }
    setSelectedDocId(issue.docId)
    applyFieldValue(
      issue.docId,
      issue.targetFieldKey,
      issue.proposedValue,
      issueSourceLabel(issue),
    )
    setIssues((current) =>
      current.map((item) => (item.id === issue.id ? { ...item, status: 'fixed' } : item)),
    )
    void dataService.updateIssueStatus(issue.id, 'fixed').catch(() => undefined)
    return true
  }

  const openFalsePositive = (issue: QcIssue) => {
    setFalsePositiveIssue(issue)
    setFalsePositiveReason('')
  }

  const openFieldSources = (field: DocumentField) => {
    if (!selectedDoc) return
    setFieldEvidence(field)
  }

  const submitFalsePositive = async () => {
    if (!falsePositiveIssue || falsePositiveReason.trim().length < 4) return
    try {
      await dataService.reportFalsePositive(falsePositiveIssue.id, falsePositiveReason.trim())
      setIssues((current) =>
        current.map((item) =>
          item.id === falsePositiveIssue.id
            ? {
                ...item,
                status: 'false_positive',
                falsePositiveReason: falsePositiveReason.trim(),
              }
            : item,
        ),
      )
      setFalsePositiveIssue(null)
      setFalsePositiveReason('')
      push('误报已反馈')
    } catch (reason) {
      push(reason instanceof Error ? reason.message : '误报反馈失败，请重试')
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
    setVoiceState('transcribed')
    setVoiceConfirm(null)
  }

  const discardVoiceRecording = () => {
    setVoiceState('discarded')
    setVoiceConfirm(null)
  }

  const extractVoiceFields = async () => {
    if (!voiceEditable) return
    setVoiceState('recognizing')
    await new Promise((resolve) => window.setTimeout(resolve, 900))
    const transcript = voiceSegments.map((segment) => segment.text).join('')
    const candidates: Record<string, string> = {
      chief_complaint: '胃脘胀满3天。',
      present_illness: transcript,
      past_history: '慢性胃炎病史，近期未规律服药。',
      condition_change: transcript,
      tcm_four_diagnosis: '舌淡红，苔薄白，脉弦。',
    }
    const next = (selectedDoc?.fields ?? []).map((field, index) => ({
      key: field.key,
      label: field.label,
      value:
        candidates[field.key] ??
        (index === 0 ? transcript : field.value),
      selected: true,
    }))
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
    setDirty(true)
    setVoiceState('applied')
    push('语音内容已回填并保存到病历')
  }

  useEffect(() => {
    if (loading) return
    if (assistTab === 'rectification' && !relatedRound) setAssistTab('qc')
    if (assistTab === 'voice' && !voiceSupported) setAssistTab('qc')
  }, [assistTab, loading, relatedRound, voiceSupported])

  if (loading) return <LoadingState label="正在加载病历" />
  if (error || !patient) return <ErrorState description={error} onRetry={load} />

  const processLabel = doctorStatusLabel(patient, relatedRound)
  const hasActiveRound = ['待整改', '已整改待复核', '已申诉待复核'].includes(
    relatedRound?.status ?? '',
  )
  const submitDisabledReason = isArchived
    ? '病历已归档'
    : hasActiveRound
      ? '请通过整改消息提交'
      : patient.submitStatus === 'submitted'
        ? '已提交，解锁后可再次提交'
        : dirty
          ? '请先保存当前修改'
          : ''
  const returnLabel = returnTo.startsWith('/doctor/messages')
    ? '返回整改与反馈'
    : returnTo.startsWith('/doctor/tasks')
      ? '返回质控任务'
    : '返回患者列表'

  return (
    <div className="page-stack">
      <PageHeading
        title="病历质控详情"
        actions={
          <button className="btn" type="button" onClick={() => navigate(returnTo)}>
            <ArrowLeft size={14} />
            {returnLabel}
          </button>
        }
      />

      <div className="record-layout">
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
          <div className="record-main" style={{ display: 'block' }}>
            <div className="doc-tree" style={{ borderRight: 0 }}>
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
                <span className="tag blue">
                  {selectedDoc?.displayMode === 'readonly' ? '只读' : processLabel}
                </span>
              </div>
              <div className="record-actions">
                <button className="btn sm" type="button" disabled={!editing || undoStack.length === 0} onClick={undo}>
                  <Undo2 size={13} />
                  撤销
                </button>
                <button className="btn sm" type="button" disabled={!editing || redoStack.length === 0} onClick={redo}>
                  <Redo2 size={13} />
                  重做
                </button>
                {canAiGenerate ? (
                  <button className="btn sm" type="button" onClick={openAiGenerate}>
                    <Sparkles size={13} />
                    AI生成
                  </button>
                ) : null}
                <button
                  className="btn sm"
                  type="button"
                  disabled={!editing || !selectedDoc?.editable || saving}
                  onClick={saveNow}
                >
                  {saving ? '保存中' : '保存'}
                </button>
                <button
                  className="btn sm primary"
                  type="button"
                  disabled={Boolean(submitDisabledReason)}
                  title={submitDisabledReason || undefined}
                  onClick={() => {
                    setSignConfirmed(false)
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
                <span>最后保存 {lastSaved}</span>
              </div>
            ) : null}
          </div>
          <div className="doc-body">
            <div className="field-group">
              <h4>文书内容</h4>
              <div className="field-grid" style={{ gridTemplateColumns: '1fr' }}>
                {selectedDoc?.fields.map((field) => (
                  <DocumentFieldRow
                    key={field.key}
                    field={field}
                    editing={editing && Boolean(selectedDoc.editable)}
                    onChange={(value) => updateField(field.key, value)}
                    onSourceClick={
                      field.source || field.sources?.length
                        ? () => openFieldSources(field)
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
        </section>

        <aside className="record-panel assist-panel">
          {assistTabs.length > 0 ? (
            <div
              className="assist-tabs"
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

          {assistTab === 'qc' ? (
            <div className="assist-body">
              <div
                className="quality-metrics"
                style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}
              >
                <button
                  className={`quality-metric red ${issueFilter === 'high' ? 'active' : ''}`}
                  type="button"
                  aria-pressed={issueFilter === 'high'}
                  onClick={() => setIssueFilter((current) => (current === 'high' ? 'all' : 'high'))}
                >
                  <strong>{highCount}</strong>
                  <span>高危</span>
                </button>
                <button
                  className={`quality-metric orange ${issueFilter === 'review' ? 'active' : ''}`}
                  type="button"
                  aria-pressed={issueFilter === 'review'}
                  onClick={() => setIssueFilter((current) => (current === 'review' ? 'all' : 'review'))}
                >
                  <strong>{reviewCount}</strong>
                  <span>需复核</span>
                </button>
              </div>
              <div className="toolbar" style={{ marginTop: 9 }}>
                <button
                  className="btn primary sm"
                  type="button"
                  disabled={qcRunning || qcRunState === 'queued' || Boolean(qcLockedReason)}
                  title={
                    qcLockedReason
                      ? qcLockedReason
                      : qcRunState === 'queued'
                        ? '质控任务排队中'
                        : undefined
                  }
                  onClick={runQualityControl}
                >
                  <Sparkles size={13} />
                  {qcRunning
                    ? '质控运行中'
                    : qcRunState === 'queued'
                      ? '排队中'
                    : qcRunState === 'done'
                      ? '重新运行AI质控'
                      : qcRunState === 'failed'
                        ? '重试AI质控'
                        : '开始AI质控'}
                </button>
                <span
                  className={`tag ${
                    qcRunning || qcRunState === 'queued'
                      ? 'blue'
                      : qcRunState === 'done'
                        ? 'green'
                        : qcRunState === 'failed'
                          ? 'red'
                          : ''
                  }`}
                >
                  {qcRunning
                    ? '运行中'
                    : qcRunState === 'queued'
                      ? '排队中'
                    : qcRunState === 'done'
                      ? `已完成${latestQcAt ? ` · ${latestQcAt}` : ''}`
                      : qcRunState === 'failed'
                        ? '质控失败'
                        : '未运行'}
                </span>
              </div>
              {qcRunning ? (
                <LoadingState label="正在分析病历，请稍候" />
              ) : qcRunState === 'queued' ? (
                <EmptyState title="质控任务排队中" />
              ) : openIssues.length === 0 ? (
                <EmptyState
                  title={
                    qcRunState === 'done'
                      ? '本次质控无待处理问题'
                      : qcRunState === 'failed'
                        ? '质控未完成'
                        : '尚未运行AI质控'
                  }
                  description={
                    qcRunState === 'failed'
                      ? '请重新运行AI质控。'
                      : qcRunState === 'idle'
                        ? '点击开始AI质控后查看问题清单。'
                        : undefined
                  }
                />
              ) : (
                visibleIssues.map((issue) => (
                  <article
                    key={issue.id}
                    className={`issue-card ${issue.severity === 'review' ? 'review' : ''}`}
                  >
                    <div className="issue-title">
                      <span className={`tag ${issue.severity === 'high' ? 'red' : 'orange'}`}>
                        {issue.severity === 'high' ? '高危' : '需复核'}
                      </span>
                      <span>{issue.title}</span>
                    </div>
                    <div className="issue-location-row">
                      <span className="issue-location">
                        <em>问题位置</em>
                        {issue.location}
                      </span>
                      {issue.evidence.length > 0 || issue.ruleBasis ? (
                        <button className="btn sm" type="button" onClick={() => setEvidenceIssue(issue)}>
                          <BookOpen size={12} />
                          查看依据
                        </button>
                      ) : null}
                    </div>
                    <div className="issue-copy">
                      <div className="issue-dimension">质控维度：{issueDimension(issue)}</div>
                      {ruleByCode.get(issue.ruleCode)?.executor !== 'R' && issue.aiExplanation ? (
                        <div>
                          <strong style={{ color: 'var(--text)' }}>AI判断说明：</strong>
                          {issue.aiExplanation}
                        </div>
                      ) : null}
                    </div>
                    <div className="issue-copy">
                      <strong style={{ color: 'var(--text)' }}>原文：</strong>
                      {issue.original}
                    </div>
                    <div className="issue-copy">
                      <strong style={{ color: 'var(--text)' }}>AI整改建议：</strong>
                      {issue.suggestion}
                    </div>
                    <div className="issue-actions">
                      <button className="btn sm" type="button" onClick={() => locateIssue(issue)}>
                        <LocateFixed size={12} />
                        定位原文
                      </button>
                      <button
                        className="btn sm"
                        type="button"
                        disabled={isArchived || !issue.modifiable || !issue.targetFieldKey}
                        title={
                          isArchived
                            ? '病历已归档'
                            : !issue.modifiable
                            ? '当前问题仅提供建议'
                            : !issue.targetFieldKey
                              ? '当前问题未开放字段修改'
                              : undefined
                        }
                        onClick={() => setOneClickIssue(issue)}
                      >
                        一键修改
                      </button>
                      <button
                        className="btn sm"
                        type="button"
                        disabled={isArchived || issue.status !== 'open'}
                        title={
                          isArchived
                            ? '病历已归档'
                            : issue.status !== 'open'
                              ? '当前问题已处理'
                              : undefined
                        }
                        onClick={() => openFalsePositive(issue)}
                      >
                        反馈误报
                      </button>
                    </div>
                  </article>
                ))
              )}
            </div>
          ) : null}

          {assistTab === 'rectification' ? (
            <div className="assist-body">
              {relatedRound ? (
                <div className="rectify-panel">
                  <div className="rectify-summary">
                    <div>
                      <span>流水号</span>
                      <strong>{relatedRound.lsh}</strong>
                    </div>
                    <div>
                      <span>患者姓名</span>
                      <strong>{relatedRound.patientName}</strong>
                    </div>
                    <div>
                      <span>整改状态</span>
                      <StatusTag value={rectificationStatusLabel(relatedRound.status)} />
                    </div>
                    <div>
                      <span>科室</span>
                      <strong>{patient.dept}</strong>
                    </div>
                    <div>
                      <span>{relatedRoundIntro?.label === '质控整改反馈' ? '反馈时间' : '复核时间'}</span>
                      <strong>{relatedRoundIntro?.time ?? relatedRound.feedbackTime}</strong>
                    </div>
                    <div>
                      <span>整改轮次</span>
                      <strong>第 {relatedRound.roundNo} 轮</strong>
                    </div>
                  </div>
                  <div className="notice" style={{ alignItems: 'flex-start' }}>
                    <ClipboardCheck size={15} />
                    <div>
                      <strong style={{ color: 'var(--text)' }}>
                        {relatedRoundIntro?.label}
                      </strong>
                      <div style={{ marginTop: 4 }}>{relatedRoundIntro?.text}</div>
                    </div>
                  </div>
                  {roundIssues.map((issue) => {
                    const marked =
                      issue.marked || Boolean(relatedRound.markedIssueIds?.includes(issue.id))
                    return (
                      <article
                        key={issue.id}
                        className={`rectify-issue ${marked ? 'marked' : ''}`}
                      >
                        <div className="issue-title">
                          {marked ? (
                            <span className="marked-check" title="质控人员标注的重点问题">
                              <AlertCircle size={13} />
                            </span>
                          ) : null}
                          <span
                            className={`tag ${issue.severity === 'high' ? 'red' : 'orange'}`}
                          >
                            {issue.severity === 'high' ? '高危' : '需复核'}
                          </span>
                          <span>{issue.title}</span>
                        </div>
                        <div className="issue-location-row">
                          <span className="issue-location">
                            <em>问题位置</em>
                            {issue.location}
                          </span>
                          {issue.evidence.length > 0 || issue.ruleBasis ? (
                            <button
                              className="btn sm"
                              type="button"
                              onClick={() => setEvidenceIssue(issue)}
                            >
                              <BookOpen size={12} />
                              查看依据
                            </button>
                          ) : null}
                        </div>
                        <div className="issue-copy">
                          <div className="issue-dimension">质控维度：{issueDimension(issue)}</div>
                          {ruleByCode.get(issue.ruleCode)?.executor !== 'R' &&
                          issue.aiExplanation ? (
                            <div>
                              <strong style={{ color: 'var(--text)' }}>AI判断说明：</strong>
                              {issue.aiExplanation}
                            </div>
                          ) : null}
                        </div>
                        <div className="issue-copy">
                          <strong style={{ color: 'var(--text)' }}>原文：</strong>
                          {issue.original}
                        </div>
                        <div className="issue-copy">
                          <strong style={{ color: 'var(--text)' }}>AI整改建议：</strong>
                          {issue.suggestion}
                        </div>
                        {rectificationEditable ? (
                          <div className="issue-actions">
                            <button
                              className="btn sm"
                              type="button"
                              disabled={Boolean(rectificationActions[issue.id])}
                              onClick={() => locateIssue(issue)}
                            >
                              <LocateFixed size={12} />
                              定位原文
                            </button>
                            <button
                              className="btn sm"
                              type="button"
                              disabled={
                                Boolean(rectificationActions[issue.id]) ||
                                !issue.modifiable ||
                                !issue.targetFieldKey
                              }
                              title={
                                !issue.modifiable
                                  ? '当前问题仅提供建议'
                                  : !issue.targetFieldKey
                                    ? '当前问题未开放字段修改'
                                    : undefined
                              }
                              onClick={() => setOneClickIssue(issue)}
                            >
                              <CheckCircle2 size={12} />
                              一键修改
                            </button>
                            <button
                              className="btn sm"
                              type="button"
                              disabled={Boolean(rectificationActions[issue.id])}
                              onClick={() => {
                                setIssueAction({ issue, mode: 'appeal' })
                                setIssueActionNote('')
                              }}
                            >
                              <XCircle size={12} />
                              申诉
                            </button>
                          </div>
                        ) : null}
                      </article>
                    )
                  })}
                  {rectificationEditable ? (
                    <>
                      <label className="form-field">
                        <span>
                          整改说明 <span style={{ color: 'var(--danger)' }}>*</span>
                        </span>
                        <textarea
                          className="input"
                          style={{ minHeight: 76, padding: 9 }}
                          value={rectificationNote}
                          placeholder="请说明本轮整改处理情况"
                          onChange={(event) => setRectificationNote(event.target.value)}
                        />
                      </label>
                      <button
                        className="btn primary sm"
                        type="button"
                        disabled={rectificationNote.trim().length < 4 || submittingRound}
                        title={
                          rectificationNote.trim().length < 4 ? '请填写整改说明' : undefined
                        }
                        onClick={() => {
                          setRectificationSignConfirmed(false)
                          setRectificationSignOpen(true)
                        }}
                      >
                        {submittingRound ? '提交中' : '提交本轮整改'}
                      </button>
                    </>
                  ) : (
                    <div className="notice" style={{ display: 'block' }}>
                      <strong style={{ color: 'var(--text)' }}>医生整改说明</strong>
                      <div style={{ marginTop: 4 }}>{relatedRound.doctorNote ?? '未填写'}</div>
                      {relatedRound.reviewTime ? (
                        <div className="muted-text" style={{ marginTop: 6 }}>
                          审核人：{relatedRound.reviewer ?? '-'} · {relatedRound.reviewTime}
                          {relatedRound.reviewNote ? ` · ${relatedRound.reviewNote}` : ''}
                        </div>
                      ) : null}
                    </div>
                  )}
                </div>
              ) : (
                <EmptyState title="暂无整改消息" description="当前病历没有待处理的整改轮次。" />
              )}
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
                      AI提取并回填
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
              {voiceState === 'review' ? (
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
                              itemIndex === index ? { ...item, value: event.target.value } : item,
                            ),
                          )
                        }
                      />
                    </label>
                  ))}
                </div>
              ) : null}
              {voiceState === 'review' ? (
                <div className="voice-action-row sticky-actions">
                  <button className="btn sm primary" type="button" onClick={applyVoiceFields}>
                    回填
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
        </aside>
      </div>

      <Drawer open={Boolean(evidenceIssue)} title="问题依据" onClose={() => setEvidenceIssue(null)}>
        {evidenceIssue ? (
          <div className="evidence-drawer">
            <div className="evidence-head">
              <span className={`tag ${evidenceIssue.severity === 'high' ? 'red' : 'orange'}`}>
                {evidenceIssue.severity === 'high' ? '高危' : '需复核'}
              </span>
              <strong>{evidenceIssue.title}</strong>
              <span>
                <em>问题位置</em>
                {evidenceIssue.location}
              </span>
            </div>
            {showEvidenceSources ? (
              <div className="evidence-source-block">
                <h3>资料依据</h3>
                {(['本次记录', '历史资料'] as const).map((section) => {
                  const sectionItems = evidenceIssue.evidence.filter(
                    (item) =>
                      item.directory === section && evidenceCategory(item) !== '规则依据',
                  )
                  if (sectionItems.length === 0) return null
                  const types = Array.from(
                    new Set(sectionItems.map((item) => item.type || '其他资料')),
                  )
                  return (
                    <section className="evidence-group" key={section}>
                      <h4>{section}</h4>
                      {types.map((type) => (
                        <div className="evidence-type-group" key={`${section}-${type}`}>
                          <h5>{type}</h5>
                          {sectionItems
                            .filter((item) => (item.type || '其他资料') === type)
                            .map((item) => (
                              <div className="evidence-item" key={item.id}>
                                <div className="evidence-source">
                                  <strong>{item.sourceName}</strong>
                                </div>
                                <p>{item.text}</p>
                                {item.sourcePath ? (
                                  <span className="evidence-meta">{item.sourcePath}</span>
                                ) : null}
                              </div>
                            ))}
                        </div>
                      ))}
                    </section>
                  )
                })}
              </div>
            ) : null}
            <section className="evidence-group" key="规则依据">
              <h4>规则依据</h4>
              <div className="rule-basis-card">
                <dl className="rule-meta-grid">
                  <div>
                    <dt>规则ID</dt>
                    <dd>{evidenceRule?.ruleCode ?? evidenceIssue.ruleCode}</dd>
                  </div>
                  <div>
                    <dt>质控维度</dt>
                    <dd>{evidenceRule?.dimension ?? '未映射规则'}</dd>
                  </div>
                  <div>
                    <dt>所属分组</dt>
                    <dd>{ruleModule}</dd>
                  </div>
                  <div>
                    <dt>适用病历类型</dt>
                    <dd>{ruleRecordType}</dd>
                  </div>
                </dl>
              </div>
            </section>
          </div>
        ) : null}
      </Drawer>

      <Drawer open={Boolean(fieldEvidence)} title="字段来源" onClose={() => setFieldEvidence(null)}>
        {fieldEvidence ? (
          <div className="evidence-drawer">
            <div className="evidence-head">
              <strong>{fieldEvidence.label}</strong>
              <span>{selectedDoc?.name ?? '当前文书'}</span>
            </div>
            {(['本次记录', '历史资料', '规则依据'] as const).map((directory) => {
              const items = fieldSourceItems.filter((item) => item.directory === directory)
              if (items.length === 0) return null
              return (
                <section className="evidence-group" key={directory}>
                  <h4>{directory}</h4>
                  {items.map((item) => (
                    <div className="evidence-item" key={item.id}>
                      <div className="evidence-source">
                        <strong>{item.sourceName}</strong>
                        {item.category ? <span className="tag blue">{item.category}</span> : null}
                      </div>
                      <p>{item.quoteText}</p>
                      <span className="evidence-meta">
                        {item.relation}
                        {item.sourcePath ? ` · ${item.sourcePath}` : ''}
                      </span>
                    </div>
                  ))}
                </section>
              )
            })}
          </div>
        ) : null}
      </Drawer>

      <ConfirmDialog
        open={Boolean(oneClickIssue)}
        title="一键修改确认"
        confirmText="确认修改"
        onCancel={() => setOneClickIssue(null)}
        onConfirm={() => {
          if (!oneClickIssue) return
          const issue = oneClickIssue
          if (!applyIssueFieldFix(issue)) return
          if (relatedRound?.roundId === issue.roundId) {
            setRectificationActions((current) => ({ ...current, [issue.id]: 'fixed' }))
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
                <span>文书定位</span>
                <strong>{oneClickIssue.location}</strong>
              </div>
            </div>
            <div className="notice" style={{ display: 'block' }}>
              <strong style={{ color: 'var(--text)' }}>AI判断说明</strong>
              <div style={{ marginTop: 4 }}>{oneClickIssue.aiExplanation}</div>
            </div>
            <div className="notice" style={{ display: 'block' }}>
              <strong style={{ color: 'var(--text)' }}>原文</strong>
              <div style={{ marginTop: 4 }}>{oneClickIssue.original}</div>
            </div>
            <div className="notice" style={{ display: 'block' }}>
              <strong style={{ color: 'var(--text)' }}>AI整改建议</strong>
              <div style={{ marginTop: 4 }}>{oneClickIssue.suggestion}</div>
            </div>
          </div>
        ) : null}
      </ConfirmDialog>

      <Modal
        open={Boolean(falsePositiveIssue)}
        title="反馈误报"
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
              提交反馈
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
                <span>文书定位</span>
                <strong>{falsePositiveIssue.location}</strong>
              </div>
            </div>
            <div className="notice" style={{ display: 'block' }}>
              <strong style={{ color: 'var(--text)' }}>AI判断说明</strong>
              <div style={{ marginTop: 4 }}>{falsePositiveIssue.aiExplanation}</div>
            </div>
            <label className="form-field">
              <span>
                误报说明 <span style={{ color: 'var(--danger)' }}>*</span>
              </span>
              <textarea
                className="input"
                style={{ minHeight: 96, padding: 9 }}
                value={falsePositiveReason}
                placeholder="请说明判断为误报的依据"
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
                : '保留当前转录文本，结束后再点击“AI提取并回填”。'}
            </strong>
          </div>
        </div>
      </ConfirmDialog>

      <Drawer open={voiceDrawerOpen} title="语音记录" onClose={() => setVoiceDrawerOpen(false)}>
        <div className="voice-record-list">
          {voiceRecords.length === 0 ? (
            <EmptyState title="暂无语音记录" />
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

      <Modal
        open={Boolean(issueAction)}
        title={issueAction?.mode === 'appeal' ? '问题申诉' : '问题修改'}
        onClose={() => setIssueAction(null)}
        footer={
          <>
            <button className="btn" type="button" onClick={() => setIssueAction(null)}>
              取消
            </button>
            <button
              className="btn primary"
              type="button"
              disabled={issueAction?.mode === 'appeal' && issueActionNote.trim().length < 4}
              onClick={() => {
                if (!issueAction) return
                const { issue, mode } = issueAction
                if (mode === 'modify') {
                  if (issue.targetFieldKey && issue.proposedValue) {
                    if (!applyIssueFieldFix(issue)) return
                  } else {
                    setIssues((current) =>
                      current.map((item) =>
                        item.id === issue.id ? { ...item, status: 'fixed' } : item,
                      ),
                    )
                    void dataService.updateIssueStatus(issue.id, 'fixed').catch(() => undefined)
                  }
                  setRectificationActions((current) => ({ ...current, [issue.id]: 'fixed' }))
                  push('修改已应用，请核对后保存')
                } else {
                  setIssues((current) =>
                    current.map((item) =>
                      item.id === issue.id ? { ...item, status: 'appealed' } : item,
                    ),
                  )
                  void dataService.updateIssueStatus(issue.id, 'appealed').catch(() => undefined)
                  setRectificationActions((current) => ({ ...current, [issue.id]: 'appealed' }))
                  push('申诉已记录，提交本轮整改后进入复核')
                }
                setIssueAction(null)
              }}
            >
              {issueAction?.mode === 'appeal' ? '确认申诉' : '确认修改'}
            </button>
          </>
        }
      >
        {issueAction ? (
          <div className="detail-stack">
            <div className="confirm-summary">
              <div>
                <span>问题</span>
                <strong>{issueAction.issue.title}</strong>
              </div>
              <div>
                <span>文书定位</span>
                <strong>{issueAction.issue.location}</strong>
              </div>
            </div>
            <div className="notice" style={{ display: 'block' }}>
              <strong style={{ color: 'var(--text)' }}>AI判断说明</strong>
              <div style={{ marginTop: 4 }}>{issueAction.issue.aiExplanation}</div>
            </div>
            {issueAction.mode === 'modify' ? (
              <>
                <div className="notice" style={{ display: 'block' }}>
                  <strong style={{ color: 'var(--text)' }}>原文</strong>
                  <div style={{ marginTop: 4 }}>{issueAction.issue.original}</div>
                </div>
                <div className="notice" style={{ display: 'block' }}>
                  <strong style={{ color: 'var(--text)' }}>AI整改建议</strong>
                  <div style={{ marginTop: 4 }}>{issueAction.issue.suggestion}</div>
                </div>
              </>
            ) : (
              <label className="form-field">
                <span>
                  申诉理由 <span style={{ color: 'var(--danger)' }}>*</span>
                </span>
                <textarea
                  className="input"
                  style={{ minHeight: 92, padding: 9 }}
                  value={issueActionNote}
                  placeholder="请填写不认可该问题的依据"
                  onChange={(event) => setIssueActionNote(event.target.value)}
                />
              </label>
            )}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={aiOpen}
        title="AI生成确认"
        onClose={() => setAiOpen(false)}
        footer={
          <>
            <button className="btn" type="button" onClick={() => setAiOpen(false)}>
              取消
            </button>
            <button
              className="btn primary"
              type="button"
              disabled={aiRunning || aiDraft.length === 0}
              onClick={() => {
                if (!selectedDoc) return
                setUndoStack((current) => [...current.slice(-29), documents])
                setRedoStack([])
                setDocuments((current) =>
                  current.map((doc) =>
                    doc.id === selectedDoc.id ? { ...doc, fields: aiDraft } : doc,
                  ),
                )
                setDirty(true)
                setAiOpen(false)
                push('AI生成内容已确认回填')
              }}
            >
              确认回填
            </button>
          </>
        }
      >
        <div className="detail-stack">
          <div className="notice">
            <Sparkles size={15} />
            <span>
              {aiRunning
                ? `正在生成，已用时 ${aiElapsed} 秒`
                : '基于本次记录文书、检验、检查、病理与历史资料生成，需逐项确认后写入当前文书。'}
            </span>
          </div>
          {aiRunning ? (
            <LoadingState label="正在生成文书内容" />
          ) : (
            aiDraft.map((field, index) => (
              <div className="ai-draft-field" key={field.key}>
                <div className="ai-draft-head">
                  <span>{field.label}</span>
                  {field.sources?.length ? (
                    <button className="btn sm" type="button" onClick={() => openFieldSources(field)}>
                      <BookOpen size={12} />
                      查看依据
                    </button>
                  ) : null}
                </div>
                {field.multiline ? (
                  <textarea
                    className="input"
                    style={{ minHeight: 74, padding: 9 }}
                    value={field.value}
                    onChange={(event) =>
                      setAiDraft((current) =>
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
                      setAiDraft((current) =>
                        current.map((item, itemIndex) =>
                          itemIndex === index ? { ...item, value: event.target.value } : item,
                        ),
                      )
                    }
                  />
                )}
              </div>
            ))
          )}
        </div>
      </Modal>

      <Modal
        open={signOpen}
        title="电子签名并提交"
        onClose={() => setSignOpen(false)}
        footer={
          <>
            <button className="btn" type="button" onClick={() => setSignOpen(false)}>
              取消
            </button>
            <button
              className="btn primary"
              type="button"
              disabled={!signConfirmed}
              onClick={async () => {
                try {
                  const next = await dataService.submitPatient(lsh)
                  setPatient(next)
                  setDirty(false)
                  setSignOpen(false)
                  push('电子签名完成，病历已提交')
                } catch (reason) {
                  push(reason instanceof Error ? reason.message : '提交失败')
                }
              }}
            >
              确认签名并提交
            </button>
          </>
        }
      >
        <div className="detail-stack">
          <div className="confirm-summary">
            <div>
              <span>提交对象</span>
              <strong>
                {patient.name} · {patient.lsh}
              </strong>
            </div>
            <div>
              <span>签名医师</span>
              <strong>{patient.doctorName} · 医院个人数字证书</strong>
            </div>
            <div>
              <span>影响范围</span>
              <strong>提交后进入待质控，医生不可直接改写正式病历。</strong>
            </div>
          </div>
          <label className="check-line">
            <input
              type="checkbox"
              checked={signConfirmed}
              onChange={(event) => setSignConfirmed(event.target.checked)}
            />
            <span>确认文书内容真实完整，并使用本人电子签名提交。</span>
          </label>
        </div>
      </Modal>

      <Modal
        open={rectificationSignOpen}
        title="电子签名并提交整改"
        onClose={() => setRectificationSignOpen(false)}
        footer={
          <>
            <button
              className="btn"
              type="button"
              onClick={() => setRectificationSignOpen(false)}
            >
              取消
            </button>
            <button
              className="btn primary"
              type="button"
              disabled={!rectificationSignConfirmed || submittingRound}
              onClick={async () => {
                if (!relatedRound) return
                const hasAppealed = Object.values(rectificationActions).includes('appealed')
                const nextStatus = hasAppealed ? '已申诉待复核' : '已整改待复核'
                setSubmittingRound(true)
                try {
                  const next = await dataService.submitRectification(
                    relatedRound.id,
                    nextStatus,
                    rectificationNote,
                  )
                  setMessages((current) =>
                    current.map((message) => (message.id === next.id ? next : message)),
                  )
                  setPatient((current) =>
                    current ? { ...current, processStatus: nextStatus } : current,
                  )
                  setRectificationActions({})
                  setRectificationNote('')
                  setRectificationSignOpen(false)
                  push('整改已提交，等待质控复核')
                } catch (reason) {
                  push(reason instanceof Error ? reason.message : '整改提交失败')
                } finally {
                  setSubmittingRound(false)
                }
              }}
            >
              {submittingRound ? '提交中' : '确认签名并提交'}
            </button>
          </>
        }
      >
        <div className="detail-stack">
          <div className="confirm-summary">
            <div>
              <span>提交对象</span>
              <strong>
                {patient.name} · {patient.lsh}
              </strong>
            </div>
            <div>
              <span>整改说明</span>
              <strong>{rectificationNote}</strong>
            </div>
            <div>
              <span>签名医师</span>
              <strong>{patient.doctorName} · 医院个人数字证书</strong>
            </div>
          </div>
          <label className="check-line">
            <input
              type="checkbox"
              checked={rectificationSignConfirmed}
              onChange={(event) => setRectificationSignConfirmed(event.target.checked)}
            />
            <span>确认本轮整改内容真实完整，并使用本人电子签名提交复核。</span>
          </label>
        </div>
      </Modal>

      <ConfirmDialog
        open={conflictOpen}
        title="版本冲突"
        confirmText="重新加载"
        onCancel={() => setConflictOpen(false)}
        onConfirm={() => {
          setConflictOpen(false)
          load()
        }}
      >
        <div className="confirm-summary">
          <div>
            <span>原因</span>
            <strong>当前文书已在其他窗口更新，本次保存未覆盖最新版本。</strong>
          </div>
          <div>
            <span>下一步</span>
            <strong>重新加载最新文书，核对后再次编辑。</strong>
          </div>
        </div>
      </ConfirmDialog>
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
    dataService
      .listMessages()
      .then(setMessages)
      .catch((reason) => setError(reason instanceof Error ? reason.message : '加载失败'))
      .finally(() => setLoading(false))
  }, [])

  const roundsByLsh = new Map<string, RectificationMessage[]>()
  messages.forEach((message) => {
    const rounds = roundsByLsh.get(message.lsh) ?? []
    rounds.push(message)
    roundsByLsh.set(message.lsh, rounds)
  })
  const latestByLsh = new Map<string, RectificationMessage>()
  roundsByLsh.forEach((rounds, lsh) => {
    const orderedRounds = rounds
      .slice()
      .sort((a, b) => a.roundNo - b.roundNo || a.feedbackTime.localeCompare(b.feedbackTime))
    const latest = orderedRounds[orderedRounds.length - 1]
    const first = orderedRounds[0]
    const latestReview = orderedRounds
      .filter((round) => Boolean(round.reviewTime))
      .sort((a, b) => (b.reviewTime ?? '').localeCompare(a.reviewTime ?? ''))[0]
    const latestSubmission = orderedRounds
      .filter((round) => Boolean(round.doctorSubmitTime))
      .sort((a, b) => (b.doctorSubmitTime ?? '').localeCompare(a.doctorSubmitTime ?? ''))[0]
    latestByLsh.set(lsh, {
      ...latest,
      note: first.note,
      feedbackTime: first.feedbackTime,
      doctorSubmitTime: latestSubmission?.doctorSubmitTime,
      reviewTime: latestReview?.reviewTime,
      reviewer: latestReview?.reviewer,
      reviewNote: latestReview?.reviewNote,
    })
  })
  const statusPriority: Record<RectificationMessage['status'], number> = {
    待整改: 0,
    已申诉待复核: 1,
    已整改待复核: 2,
    复核通过: 3,
  }
  const sortTime = (message: RectificationMessage) => {
    if (message.status === '待整改') {
      return message.reviewTime ?? message.feedbackTime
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
        <div className="filter-row">
          <div className="search-field">
            <Search size={15} />
            <input
              className="input"
              placeholder="患者姓名 / 流水号"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <select className="select" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="all">全部整改状态</option>
            <option value="待整改">待整改</option>
            <option value="已整改待复核">{rectificationStatusLabel('已整改待复核')}</option>
            <option value="已申诉待复核">{rectificationStatusLabel('已申诉待复核')}</option>
            <option value="复核通过">{rectificationStatusLabel('复核通过')}</option>
          </select>
        </div>
        {loading ? (
          <LoadingState />
        ) : error ? (
          <ErrorState description={error} />
        ) : filtered.length === 0 ? (
          <EmptyState title="暂无整改消息" />
        ) : (
          <>
            <div className="data-table-wrap" ref={tableWrapRef}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>流水号</th>
                  <th>患者姓名</th>
                  <th>质控反馈说明</th>
                  <th>质控反馈时间</th>
                  <th>整改轮次</th>
                  <th>{doctorColumnLabel}</th>
                  <th>整改状态</th>
                  <th>最新提交时间</th>
                  <th>最新复核时间</th>
                  <th>审核人</th>
                  <th>最新复核意见</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {pagedMessages.map((message) => (
                  <tr key={message.id}>
                    <td className="strong">{message.lsh}</td>
                    <td>{message.patientName}</td>
                    <td>{message.note}</td>
                    <td>{message.feedbackTime}</td>
                    <td>第 {message.roundNo} 轮</td>
                    <td>{message.doctorName}</td>
                    <td>
                      <StatusTag value={rectificationStatusLabel(message.status)} />
                    </td>
                    <td>{message.doctorSubmitTime ?? '-'}</td>
                    <td>{message.reviewTime ?? '-'}</td>
                    <td>{message.reviewer ?? '-'}</td>
                    <td>{message.reviewNote ?? '-'}</td>
                    <td className="actions">
                      <button
                        className={`btn sm ${message.status === '待整改' ? 'primary' : ''}`}
                        type="button"
                        onClick={() => openRecord(message)}
                      >
                        {message.status === '待整改' ? '去整改' : '查看详情'}
                      </button>
                    </td>
                  </tr>
                ))}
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

  const statusLabel: Record<QcTask['status'], string> = {
    queued: '排队中',
    running: '运行中',
    done: '已完成',
    failed: '失败',
    cancelled: '已取消',
  }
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
        <div className="sub-tabs">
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
        ) : filtered.length === 0 ? (
          <EmptyState title="暂无任务" />
        ) : (
          <>
            <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>任务名称</th>
                  <th>流水号</th>
                  <th>患者</th>
                  <th>状态</th>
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
                      <StatusTag value={statusLabel[task.status]} />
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
                    <td className="actions">
                      {task.status === 'done' ? (
                        <button
                          className="btn sm"
                          type="button"
                          onClick={() =>
                            navigate(
                              `/doctor/records/${task.lsh}?returnTo=${encodeURIComponent(
                                buildTaskReturnPath(task),
                              )}`,
                            )
                          }
                        >
                          查看质控详情
                        </button>
                      ) : null}
                      {task.status === 'queued' || task.status === 'running' ? (
                        <button
                          className="btn sm"
                          type="button"
                          onClick={() => setCancelTask(task)}
                        >
                          取消任务
                        </button>
                      ) : null}
                      {task.status === 'failed' || task.status === 'cancelled' ? (
                        <button
                          className="btn sm"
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
              push('任务已取消')
            })
            .catch((reason) =>
              push(reason instanceof Error ? reason.message : '取消失败'),
            )
        }}
      >
        取消后当前任务停止运行，可稍后重新发起。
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
