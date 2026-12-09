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
import { ElectronicSignatureModal } from '../components/ElectronicSignatureModal'
import { QcIssueContent } from '../components/QcIssueContent'
import { dataService } from '../services/dataService'
import { pageWindow } from '../services/pagination'
import {
  canRunDoctorQc,
  doctorStatusLabel,
  latestIssueAction,
  rectificationRoundIntro,
  rectificationRoundStatusLabel,
  rectificationStatusLabel,
  resolveDoctorMainStatus,
} from '../services/patientStatus'
import type {
  DocumentCategory,
  DocumentField,
  DocumentNode,
  DocumentTreeGroup,
  EvidenceCategory,
  FieldSourceReference,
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

type GeneratedSourceSpec = {
  docName: string
  fieldKey: string
}

const generatedSourceSpecs: Record<string, GeneratedSourceSpec[]> = {
  chief_complaint: [{ docName: '入院记录', fieldKey: 'chief_complaint' }],
  present_illness: [{ docName: '入院记录', fieldKey: 'present_illness' }],
  past_history: [{ docName: '入院记录', fieldKey: 'past_history' }],
  allergy_history: [{ docName: '入院记录', fieldKey: 'allergy_history' }],
  tcm_four_diagnosis: [{ docName: '入院记录', fieldKey: 'tcm_four_diagnosis' }],
  tcm_diagnosis: [{ docName: '入院记录', fieldKey: 'tcm_diagnosis' }],
  tcm_syndrome: [{ docName: '入院记录', fieldKey: 'tcm_syndrome' }],
  treatment_principle: [{ docName: '入院记录', fieldKey: 'treatment_principle' }],
  prescription: [{ docName: '入院记录', fieldKey: 'prescription' }],
  condition_change: [{ docName: '日常病程记录', fieldKey: 'condition_change' }],
  lab_review: [
    { docName: '日常病程记录', fieldKey: 'lab_review' },
    { docName: '血常规报告', fieldKey: 'result' },
    { docName: '胸部 CT 报告', fieldKey: 'conclusion' },
  ],
  plan: [{ docName: '日常病程记录', fieldKey: 'plan' }],
  case_summary: [{ docName: '首次病程记录', fieldKey: 'case_summary' }],
  initial_diagnosis: [{ docName: '首次病程记录', fieldKey: 'initial_diagnosis' }],
  treatment_plan: [{ docName: '首次病程记录', fieldKey: 'treatment_plan' }],
  admission_diagnosis: [
    { docName: '首次病程记录', fieldKey: 'initial_diagnosis' },
    { docName: '入院记录', fieldKey: 'tcm_diagnosis' },
  ],
  course_summary: [
    { docName: '入院记录', fieldKey: 'present_illness' },
    { docName: '首次病程记录', fieldKey: 'treatment_plan' },
    { docName: '日常病程记录', fieldKey: 'condition_change' },
    { docName: '日常病程记录', fieldKey: 'lab_review' },
    { docName: '胸部 CT 报告', fieldKey: 'conclusion' },
  ],
  discharge_advice: [
    { docName: '日常病程记录', fieldKey: 'plan' },
    { docName: '阶段小结', fieldKey: 'next_plan' },
    { docName: '上级医师查房记录', fieldKey: 'round_plan' },
  ],
  followup_plan: [
    { docName: '日常病程记录', fieldKey: 'plan' },
    { docName: '阶段小结', fieldKey: 'next_plan' },
  ],
}

function buildGeneratedSources(
  targetDoc: DocumentNode,
  fieldKey: string,
  documents: DocumentNode[],
): FieldSourceReference[] {
  const seen = new Set<string>()
  return (generatedSourceSpecs[fieldKey] ?? []).flatMap((spec, index) => {
    const sourceDoc =
      documents.find(
        (doc) => doc.name === spec.docName && doc.contextKind === 'current',
      ) ?? documents.find((doc) => doc.name === spec.docName)
    const sourceField = sourceDoc?.fields.find((field) => field.key === spec.fieldKey)
    if (!sourceDoc || !sourceField?.value.trim()) return []
    const uniqueKey = `${sourceDoc.id}|${sourceField.key}|${sourceField.value}`
    if (seen.has(uniqueKey)) return []
    seen.add(uniqueKey)
    const relation: FieldSourceReference['relation'] =
      sourceDoc.id === targetDoc.id
        ? '当前文书'
        : sourceDoc.contextKind === 'history'
          ? '历史文书'
          : sourceDoc.category === '检验'
            ? '检验报告'
            : sourceDoc.category === '检查'
              ? '检查报告'
              : sourceDoc.category === '病理'
                ? '病理报告'
                : '同次其他文书'
    return [
      {
        id: `ai-source-${targetDoc.id}-${fieldKey}-${index + 1}`,
        directory: sourceDoc.contextKind === 'history' ? '历史资料' : '本次记录',
        category: sourceDoc.category,
        relation,
        sourceId: sourceDoc.id,
        sourceName: sourceDoc.name,
        sourcePath: `${sourceDoc.name} / ${sourceField.label}`,
        quoteText: sourceField.value,
        status: 'available' as const,
      },
    ]
  })
}

function buildGeneratedDraft(
  doc: DocumentNode,
  patient: PatientVisit | null,
  documents: DocumentNode[],
): DocumentField[] {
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
    const sources = buildGeneratedSources(doc, field.key, documents)
    const source: DocumentField['source'] = sources.some(
      (item) => item.directory === '历史资料',
    )
      ? '历史资料'
      : sources.some((item) => item.category === '检验')
        ? '检验'
        : sources.some((item) => item.category === '检查')
          ? '检查'
          : sources.some((item) => item.category === '病理')
            ? '病理'
            : '本次记录'
    return {
      ...field,
      value,
      source,
      sources,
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
          {pageWindow(page, pageCount).map((pageNumber) => (
            <button
              key={pageNumber}
              className={`page-number ${page === pageNumber ? 'active' : ''}`}
              type="button"
              aria-label={`第${pageNumber}页`}
              aria-current={page === pageNumber ? 'page' : undefined}
              onClick={() => onPageChange(pageNumber)}
            >
              {pageNumber}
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
                  {pageWindow(
                    table.getState().pagination.pageIndex + 1,
                    table.getPageCount(),
                  ).map((pageNumber) => (
                    <button
                      key={pageNumber}
                      className={`page-number ${
                        table.getState().pagination.pageIndex === pageNumber - 1
                          ? 'active'
                          : ''
                      }`}
                      type="button"
                      aria-label={`第${pageNumber}页`}
                      aria-current={
                        table.getState().pagination.pageIndex === pageNumber - 1
                          ? 'page'
                          : undefined
                      }
                      onClick={() => table.setPageIndex(pageNumber - 1)}
                    >
                      {pageNumber}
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
          load()
        }}
      />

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
              <span>处理结果</span>
              <strong>退回未提交</strong>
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
  const evidenceCount = field.sources?.length ?? 0
  return (
    <div
      className={`field-row ${highlight ? `field-highlight ${highlight}` : ''}`}
      data-field-key={field.key}
    >
      <label>
        {field.label}
        {evidenceCount > 0 && onSourceClick ? (
          <button
            type="button"
            className="tag blue field-source-tag"
            title="查看字段依据"
            onClick={onSourceClick}
          >
            依据 {evidenceCount}
          </button>
        ) : null}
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
  const { session } = useAuth()
  const { push } = useToast()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const returnTo = searchParams.get('returnTo') ?? '/doctor/patients'
  const rectificationContext =
    searchParams.get('panel') === 'rectification' ||
    returnTo.includes('/doctor/messages')
  const [patient, setPatient] = useState<PatientVisit | null>(null)
  const [documents, setDocuments] = useState<DocumentNode[]>([])
  const [issues, setIssues] = useState<QcIssue[]>([])
  const [rules, setRules] = useState<QcRule[]>([])
  const [selectedDocId, setSelectedDocId] = useState('')
  const [assistTab, setAssistTab] = useState<'qc' | 'rectification' | 'voice'>(
    searchParams.get('panel') === 'rectification' ||
      (searchParams.get('returnTo') ?? '').includes('/doctor/messages')
      ? 'rectification'
      : 'qc',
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
  const [rectificationReasons, setRectificationReasons] = useState<Record<string, string>>({})
  const [rectificationNote, setRectificationNote] = useState('')
  const [rectificationSignOpen, setRectificationSignOpen] = useState(false)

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
    const refresh = () => load()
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
  const issueStateOf = (issueId: string) => {
    const localStatus = rectificationActions[issueId]
    if (localStatus) {
      return {
        status: localStatus,
        reason: rectificationReasons[issueId],
        at: '',
        roundNo: relatedRound?.roundNo ?? 0,
      }
    }
    return latestIssueAction(patientRounds, issueId)
  }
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
  const hasActiveRound = Boolean(
    relatedRound &&
      ['待整改', '已整改待复核', '已申诉待复核'].includes(relatedRound.status),
  )
  const assistTabs =
    hasActiveRound || (rectificationContext && relatedRound)
    ? [
        {
          key: 'rectification' as const,
          label: hasActiveRound ? '整改消息' : '整改记录',
        },
      ]
    : [
        { key: 'qc' as const, label: 'AI质控' },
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
  const qcLockedReason = isArchived
    ? '病历已归档，不可重新质控'
    : ['待整改', '已整改待复核', '已申诉待复核'].includes(relatedRound?.status ?? '')
      ? '整改或复核中的病历不可重新质控'
      : ''
  const fieldSourceItems = fieldEvidence?.sources ?? []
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
      setAiDraft(buildGeneratedDraft(selectedDoc, patient, documents))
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
                status: 'appealed',
                falsePositiveReason: falsePositiveReason.trim(),
              }
            : item,
        ),
      )
      setFalsePositiveIssue(null)
      setFalsePositiveReason('')
      push('申诉已记录')
    } catch (reason) {
      push(reason instanceof Error ? reason.message : '申诉提交失败，请重试')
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

  const processLabel =
    isArchived
      ? '已归档'
      : rectificationContext && relatedRound
        ? rectificationRoundStatusLabel(relatedRound)
        : doctorStatusLabel(patient, relatedRound)
  const hasActiveRectification = ['待整改', '已整改待复核', '已申诉待复核'].includes(
    relatedRound?.status ?? '',
  )
  const submitDisabledReason = isArchived
    ? '病历已归档'
    : hasActiveRectification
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
          <div className="record-main single-pane">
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
                      field.sources?.length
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
              <div className="quality-metrics">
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
                <div className="quality-metric green">
                  <strong>{qcRunning ? '…' : patient?.score ?? '-'}</strong>
                  <span>质控得分</span>
                </div>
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
                    <QcIssueContent
                      issue={issue}
                      rule={ruleByCode.get(issue.ruleCode)}
                      onEvidence={() => setEvidenceIssue(issue)}
                      actions={
                        <>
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
                            申诉
                          </button>
                        </>
                      }
                    />
                  </article>
                ))
              )}
            </div>
          ) : null}

          {assistTab === 'rectification' ? (
            <div className="assist-body rectify-body">
              <div className="rectify-scroll">
                {relatedRound ? (
                  <div className="rectify-panel">
                  <div className="quality-metrics">
                    <div className="quality-metric red">
                      <strong>
                        {roundIssues.filter((issue) => issue.severity === 'high').length}
                      </strong>
                      <span>高危</span>
                    </div>
                    <div className="quality-metric orange">
                      <strong>
                        {roundIssues.filter((issue) => issue.severity === 'review').length}
                      </strong>
                      <span>需复核</span>
                    </div>
                    <div className="quality-metric green">
                      <strong>{patient.score ?? '-'}</strong>
                      <span>质控得分</span>
                    </div>
                  </div>
                  <div className="rectification-history">
                    <section className="rectification-history-card">
                      <header>
                        <strong>第 {relatedRound.roundNo} 轮</strong>
                        <StatusTag value={rectificationRoundStatusLabel(relatedRound)} />
                        <time>
                          {relatedRoundIntro?.time ?? relatedRound.feedbackTime}
                        </time>
                      </header>
                      <div className="rectification-history-row">
                        <span>{relatedRoundIntro?.label ?? '质控反馈'}</span>
                        <p>{relatedRoundIntro?.text ?? relatedRound.note}</p>
                      </div>
                      {relatedRound.doctorNote ? (
                        <div className="rectification-history-row">
                          <span>医生整改说明</span>
                          <p>{relatedRound.doctorNote}</p>
                          <time>{relatedRound.doctorSubmitTime ?? '-'}</time>
                        </div>
                      ) : null}
                      {relatedRound.reviewNote ? (
                        <div className="rectification-history-row">
                          <span>复核意见</span>
                          <p>{relatedRound.reviewNote}</p>
                          <time>{relatedRound.reviewTime ?? '-'}</time>
                        </div>
                      ) : null}
                    </section>
                  </div>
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
                                onClick={() => locateIssue(issue)}
                              >
                                <LocateFixed size={12} />
                                定位原文
                              </button>
                              {issueState ? (
                                <span
                                  className={`tag ${
                                    issueState.status === 'fixed' ? 'green' : 'orange'
                                  }`}
                                >
                                  {issueState.status === 'fixed' ? '已一键修改' : '已申诉'}
                                </span>
                              ) : rectificationEditable ? (
                                <>
                                  <button
                                    className="btn sm"
                                    type="button"
                                    disabled={!issue.modifiable || !issue.targetFieldKey}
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
                                    onClick={() => {
                                      setIssueAction({ issue, mode: 'appeal' })
                                      setIssueActionNote('')
                                    }}
                                  >
                                    <XCircle size={12} />
                                    申诉
                                  </button>
                                </>
                              ) : null}
                            </>
                          }
                        />
                        {issueState?.status === 'appealed' ? (
                          <div className="issue-copy">
                            <strong style={{ color: 'var(--text)' }}>申诉说明：</strong>
                            {issueState.reason || '医生已提交申诉'}
                          </div>
                        ) : null}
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
                          style={{ minHeight: 76, padding: 9 }}
                          value={rectificationNote}
                          placeholder="请说明本轮整改处理情况"
                          onChange={(event) => setRectificationNote(event.target.value)}
                        />
                      </label>
                    ) : null}
                  </div>
                ) : (
                  <EmptyState title="暂无整改消息" description="当前病历没有待处理的整改轮次。" />
                )}
              </div>
              {rectificationEditable ? (
                <div className="rectify-footer">
                  <button
                    className="btn primary sm"
                    type="button"
                    disabled={rectificationNote.trim().length < 4}
                    title={
                      rectificationNote.trim().length < 4 ? '请填写整改说明' : undefined
                    }
                    onClick={() => {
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
            {evidenceIssue.evidence.some((item) => item.directory !== '规则依据') ? (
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
          </div>
        ) : null}
      </Drawer>

      <Drawer open={Boolean(fieldEvidence)} title="字段依据" onClose={() => setFieldEvidence(null)}>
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
          if (roundIssues.some((item) => item.id === issue.id)) {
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
                <span>问题位置</span>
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
        title="问题申诉"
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
              确认申诉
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
              <strong style={{ color: 'var(--text)' }}>AI判断说明</strong>
              <div style={{ marginTop: 4 }}>{falsePositiveIssue.aiExplanation}</div>
            </div>
            <label className="form-field">
              <span>
                申诉说明 <span style={{ color: 'var(--danger)' }}>*</span>
              </span>
              <textarea
                className="input"
                style={{ minHeight: 96, padding: 9 }}
                value={falsePositiveReason}
                placeholder="请说明不认可该问题的依据"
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
              onClick={async () => {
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
                  const reason = issueActionNote.trim()
                  try {
                    await dataService.updateIssueStatus(
                      issue.id,
                      'appealed',
                      reason,
                      relatedRound?.roundId,
                    )
                  } catch (error) {
                    push(error instanceof Error ? error.message : '申诉提交失败，请重试')
                    return
                  }
                  setIssues((current) =>
                    current.map((item) =>
                      item.id === issue.id ? { ...item, status: 'appealed' } : item,
                    ),
                  )
                  setRectificationActions((current) => ({ ...current, [issue.id]: 'appealed' }))
                  setRectificationReasons((current) => ({ ...current, [issue.id]: reason }))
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
                <strong>
                  {ruleByCode.get(issueAction.issue.ruleCode)?.dimension ??
                    issueAction.issue.title}
                </strong>
              </div>
              <div>
                <span>问题位置</span>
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
          setDirty(false)
          setSignOpen(false)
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
          const hasAppealed = Object.values(rectificationActions).includes('appealed')
          const nextStatus = hasAppealed ? '已申诉待复核' : '已整改待复核'
          const issueActions = Object.entries(rectificationActions).map(
            ([issueId, action]) => ({
              issueId,
              action,
              reason: action === 'appealed' ? rectificationReasons[issueId] : undefined,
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
            current ? { ...current, processStatus: nextStatus } : current,
          )
          setRectificationActions({})
          setRectificationReasons({})
          setRectificationNote('')
          setRectificationSignOpen(false)
          push('整改已提交，等待质控复核')
        }}
      />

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
                  <th>标注问题数</th>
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
                    <td>{message.markedIssueIds?.length ?? 0}</td>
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
  const displayTaskStatus = (task: QcTask) => {
    if (task.status !== 'cancelled') return statusLabel[task.status]
    if (task.cancelReasonCode === 'doctor_unlock' || task.cancelReason?.includes('解锁')) {
      return '已取消 · 医生解锁'
    }
    if (task.cancelReasonCode === 'manual_cancel' || task.cancelReason?.includes('取消')) {
      return '已取消 · 手动取消'
    }
    return '已取消'
  }
  const canRetryTask = (task: QcTask) =>
    task.status === 'failed' ||
    (task.status === 'cancelled' &&
      task.cancelReasonCode !== 'doctor_unlock' &&
      !task.cancelReason?.includes('解锁'))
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
                      <StatusTag value={displayTaskStatus(task)} />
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
                      {canRetryTask(task) ? (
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
