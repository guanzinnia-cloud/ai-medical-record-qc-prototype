import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BedDouble,
  BookOpen,
  Building2,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  ClipboardCheck,
  Clock3,
  Download,
  Eye,
  FileSearch,
  FileText,
  Import,
  ListChecks,
  LocateFixed,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  TriangleAlert,
  UsersRound,
  XCircle,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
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
import { EvidenceList } from '../components/EvidenceList'
import { DocumentBody } from '../components/DocumentBody'
import { FieldHistoryValue } from '../components/FieldHistoryValue'
import { QcFailureReasonTag } from '../components/QcFailureReason'
import { QcIssueContent } from '../components/QcIssueContent'
import { QcScanOverlay } from '../components/QcScanOverlay'
import { RectificationTimeline } from '../components/RectificationTimeline'
import {
  dataService,
  releasePatientLease,
  renewPatientLease,
  tryAcquirePatientLease,
} from '../services/dataService'
import { formatDateTime } from '../services/dateTime'
import {
  ensurePrototypeFieldHistory,
  FIELD_HISTORY_CHANGED_EVENT,
  getFieldModificationHistory,
} from '../services/fieldModificationHistory'
import {
  DOCUMENT_CATEGORY_ORDER,
  compareDocumentNodes,
  groupDocumentPages,
  groupDocumentModules,
  groupHistoryDocumentVisits,
  isPagedDocument,
} from '../services/documentCatalog'
import {
  getIssueNavigationTarget,
  getIssueTargetDocumentIds,
  getIssueTargetText,
} from '../services/issueTargets'
import {
  canArchiveManagementRecord,
  canRerunManagementQc,
  countMarkedIssues,
  rectificationRoundIntro,
} from '../services/patientStatus'
import {
  canRetryQcTask,
  qcTaskDisplayLabel,
} from '../services/qcTaskStatus'
import {
  closeWorkspaceDetail,
  normalizeQcQueue,
  qcQueuePath,
  queueStateKey,
  readQueueState,
  writeQueueScroll,
  writeQueueState,
} from '../services/workspaceState'
import type {
  DocumentNode,
  OverviewData,
  PatientVisit,
  QcEvidence,
  QcIssue,
  QcRule,
  QcTask,
  RectificationMessage,
  RuleFeedbackRecord,
  ScheduledRun,
  ScheduledTask,
} from '../types'

const QC_REVIEW_DRAFT_STORE = 'qc_mock_management_review_draft_v1'

interface QcReviewDraft {
  markedIssueIds: string[]
  feedbackNote: string
}

function readQcReviewDraft(key: string): QcReviewDraft | undefined {
  try {
    const all = JSON.parse(
      localStorage.getItem(QC_REVIEW_DRAFT_STORE) ?? '{}',
    ) as Record<string, QcReviewDraft>
    return all[key]
  } catch {
    return undefined
  }
}

function writeQcReviewDraft(key: string, draft: QcReviewDraft) {
  try {
    const all = JSON.parse(
      localStorage.getItem(QC_REVIEW_DRAFT_STORE) ?? '{}',
    ) as Record<string, QcReviewDraft>
    all[key] = draft
    localStorage.setItem(QC_REVIEW_DRAFT_STORE, JSON.stringify(all))
  } catch {
    // Draft recovery is best-effort; the saved round remains authoritative.
  }
}

function clearQcReviewDraft(key: string) {
  try {
    const all = JSON.parse(
      localStorage.getItem(QC_REVIEW_DRAFT_STORE) ?? '{}',
    ) as Record<string, QcReviewDraft>
    delete all[key]
    localStorage.setItem(QC_REVIEW_DRAFT_STORE, JSON.stringify(all))
  } catch {
    // Ignore unavailable storage.
  }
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

function Switch({
  checked,
  disabled,
  label,
  onChange,
}: {
  checked: boolean
  disabled?: boolean
  label: string
  onChange: () => void
}) {
  return (
    <label className={`switch ${disabled ? 'disabled' : ''}`} title={disabled ? '当前角色仅可查看' : label}>
      <input
        type="checkbox"
        aria-label={label}
        checked={checked}
        disabled={disabled}
        onChange={onChange}
      />
      <span />
    </label>
  )
}

function downloadCsv(filename: string, rows: Array<Array<string | number>>) {
  const body = rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n')
  const blob = new Blob([`\uFEFF${body}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

export function QcOverviewPage() {
  const { push } = useToast()
  const [data, setData] = useState<OverviewData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [period, setPeriod] = useState('7d')
  const [exportOpen, setExportOpen] = useState(false)
  const [exportFormat, setExportFormat] = useState<'html' | 'csv'>('html')

  const load = () => {
    setLoading(true)
    setError('')
    dataService
      .getOverview()
      .then(setData)
      .catch((reason) => setError(reason instanceof Error ? reason.message : '加载失败'))
      .finally(() => setLoading(false))
  }

  useEffect(load, [])

  const trend = useMemo(() => {
    if (!data) return []
    const factor = period === '30d' ? 1.35 : 1
    return data.trend.map((item) => ({
      ...item,
      issues: Math.round(item.issues * factor),
      high: Math.round(item.high * factor),
    }))
  }, [data, period])

  if (loading) return <LoadingState label="正在加载质控总览" />
  if (error || !data) return <ErrorState description={error} onRetry={load} />

  const reviewed = data.outpatient.reviewed + data.inpatient.reviewed
  const high = data.outpatient.high + data.inpatient.high
  const rectifying = data.outpatient.rectifying + data.inpatient.rectifying
  const archived = data.outpatient.archived + data.inpatient.archived
  const avgScore = (
    (data.outpatient.avgScore * data.outpatient.reviewed +
      data.inpatient.avgScore * data.inpatient.reviewed) /
    Math.max(1, reviewed)
  ).toFixed(1)

  return (
    <div className="page-stack">
      <PageHeading
        title="质控总览"
        actions={
          <>
            <select className="select" value={period} onChange={(event) => setPeriod(event.target.value)}>
              <option value="7d">近7日</option>
              <option value="30d">近30日</option>
            </select>
            <button
              className="btn"
              type="button"
              onClick={() => setExportOpen(true)}
            >
              <Download size={14} />
              导出报表
            </button>
          </>
        }
      />

      <div className="metric-grid">
        <div className="metric-card">
          <span>质控完成</span>
          <strong>{reviewed}</strong>
        </div>
        <div className="metric-card danger">
          <span>高危问题</span>
          <strong>{high}</strong>
        </div>
        <div className="metric-card success">
          <span>平均得分</span>
          <strong>{avgScore}</strong>
        </div>
        <div className="metric-card warning">
          <span>整改中</span>
          <strong>{rectifying}</strong>
        </div>
        <div className="metric-card">
          <span>已归档</span>
          <strong>{archived}</strong>
        </div>
      </div>

      <div className="overview-grid">
        <section className="panel">
          <div className="panel-header">
            <div>
              <div className="panel-title">质控问题趋势</div>
              <div className="panel-subtitle">问题总数与高危问题按日统计</div>
            </div>
          </div>
          <div className="panel-body">
            <div className="chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trend} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="issueFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#1677ff" stopOpacity={0.22} />
                      <stop offset="100%" stopColor="#1677ff" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#eef1f5" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#8a94a6' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#8a94a6' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Area
                    type="monotone"
                    dataKey="issues"
                    name="问题总数"
                    stroke="#1677ff"
                    strokeWidth={2}
                    fill="url(#issueFill)"
                  />
                  <Area
                    type="monotone"
                    dataKey="high"
                    name="高危问题"
                    stroke="#d92d20"
                    strokeWidth={2}
                    fill="transparent"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <div className="panel-title">高频问题 TOP10</div>
              <div className="panel-subtitle">按本次周期命中次数排序</div>
            </div>
          </div>
          <div className="panel-body">
            <div className="rank-list">
              {data.topRules.map((rule, index) => (
                <div className="rank-row" key={rule.name}>
                  <span className="rank-index">{index + 1}</span>
                  <span>{rule.name}</span>
                  <strong>{rule.count}</strong>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      <section className="panel">
        <div className="panel-header">
          <div>
            <div className="panel-title">问题类型概览</div>
            <div className="panel-subtitle">当前周期内七类质控问题命中数量</div>
          </div>
        </div>
        <div className="panel-body">
          <div className="type-overview">
            {data.issueTypes.map((item) => (
              <div className="type-stat" key={item.name}>
                <span>{item.name}</span>
                <strong>{item.count}</strong>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <div className="panel-title">科室质控概览</div>
            <div className="panel-subtitle">各科室质控量、问题数与平均得分</div>
          </div>
        </div>
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>科室</th>
                <th>质控量</th>
                <th>问题数</th>
                <th>高危问题</th>
                <th>平均得分</th>
                <th>质控状态</th>
              </tr>
            </thead>
            <tbody>
              {data.departments.map((row) => (
                <tr key={row.dept}>
                  <td className="strong">{row.dept}</td>
                  <td>{row.reviewed}</td>
                  <td>{row.issues}</td>
                  <td>{row.high ? <span className="tag red">{row.high}</span> : '-'}</td>
                  <td>{row.score.toFixed(1)}</td>
                  <td>
                    <StatusTag value={row.high > 3 ? '需复核' : '已质控'} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <Modal
        open={exportOpen}
        title="导出统计报表"
        onClose={() => setExportOpen(false)}
        footer={
          <>
            <button className="btn" type="button" onClick={() => setExportOpen(false)}>
              取消
            </button>
            <button
              className="btn primary"
              type="button"
              onClick={() => {
                if (exportFormat === 'csv') {
                  downloadCsv(`质控总览_${period === '7d' ? '近7日' : '近30日'}.csv`, [
                    ['指标', '数值'],
                    ['质控完成', reviewed],
                    ['高危问题', high],
                    ['平均得分', avgScore],
                    ['整改中', rectifying],
                    ['已归档', archived],
                    ...data.issueTypes.map((row) => [row.name, row.count]),
                    ...data.departments.map((row) => [
                      row.dept,
                      `${row.reviewed}份 / ${row.issues}问题 / ${row.score}分`,
                    ]),
                  ])
                } else {
                  const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>质控统计报表</title><style>body{font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;padding:32px;color:#1f2329}h1{font-size:22px;margin:0 0 6px}p{color:#666;font-size:12px}table{width:100%;border-collapse:collapse;margin-top:18px;font-size:12px}th,td{padding:8px 10px;border-bottom:1px solid #e9edf3;text-align:left}th{background:#f5f7fa}.metrics{display:flex;gap:10px;margin-top:18px}.metric{border:1px solid #e9edf3;border-radius:8px;padding:10px 14px;min-width:120px}.metric span{display:block;color:#888;font-size:11px}.metric strong{display:block;font-size:20px;margin-top:4px}</style></head><body><h1>病历智能质控系统 · 统计报表</h1><p>统计周期：${period === '7d' ? '近7日' : '近30日'} · 导出时间：${formatDateTime()}</p><div class="metrics"><div class="metric"><span>质控完成</span><strong>${reviewed}</strong></div><div class="metric"><span>高危问题</span><strong>${high}</strong></div><div class="metric"><span>平均得分</span><strong>${avgScore}</strong></div><div class="metric"><span>整改中</span><strong>${rectifying}</strong></div><div class="metric"><span>已归档</span><strong>${archived}</strong></div></div><table><thead><tr><th>科室</th><th>质控量</th><th>问题数</th><th>高危问题</th><th>平均得分</th></tr></thead><tbody>${data.departments
                    .map(
                      (row) =>
                        `<tr><td>${row.dept}</td><td>${row.reviewed}</td><td>${row.issues}</td><td>${row.high}</td><td>${row.score.toFixed(1)}</td></tr>`,
                    )
                    .join('')}</tbody></table></body></html>`
                  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
                  const url = URL.createObjectURL(blob)
                  const anchor = document.createElement('a')
                  anchor.href = url
                  anchor.download = `质控统计报表_${period === '7d' ? '近7日' : '近30日'}.html`
                  anchor.click()
                  URL.revokeObjectURL(url)
                }
                push('统计报表已导出')
                setExportOpen(false)
              }}
            >
              导出
            </button>
          </>
        }
      >
        <div className="detail-stack">
          <div className="confirm-summary">
            <div>
              <span>统计范围</span>
              <strong>{period === '7d' ? '近7日' : '近30日'} · 全院门诊与住院</strong>
            </div>
          </div>
          <label className="form-field">
            <span>导出格式</span>
            <select
              className="select"
              value={exportFormat}
              onChange={(event) => setExportFormat(event.target.value as 'html' | 'csv')}
            >
              <option value="html">固定版式 HTML</option>
              <option value="csv">Excel 统计数据（CSV）</option>
            </select>
          </label>
        </div>
      </Modal>
    </div>
  )
}

const scheduledRunStatusLabel: Record<ScheduledRun['status'], string> = {
  queued: '排队中',
  running: '运行中',
  success: '全部成功',
  partial_failed: '部分失败',
  failed: '失败',
  cancelled: '已取消',
}

const scheduledRunStatusTone: Record<ScheduledRun['status'], string> = {
  queued: '',
  running: 'blue',
  success: 'green',
  partial_failed: 'orange',
  failed: 'red',
  cancelled: '',
}

const weekDayOptions = [
  { value: 1, label: '周一' },
  { value: 2, label: '周二' },
  { value: 3, label: '周三' },
  { value: 4, label: '周四' },
  { value: 5, label: '周五' },
  { value: 6, label: '周六' },
  { value: 7, label: '周日' },
]

function schedulePlanText(
  task: Pick<ScheduledTask, 'repeat' | 'weekDays' | 'monthDay' | 'monthDays' | 'time'>,
) {
  if (task.repeat === 'daily') return `每天 · ${task.time}`
  if (task.repeat === 'weekly') {
    const days = (task.weekDays ?? [])
      .map((value) => weekDayOptions.find((item) => item.value === value)?.label)
      .filter(Boolean)
      .join('、')
    return `每周${days || '一'} · ${task.time}`
  }
  const days = (task.monthDays ?? (task.monthDay ? [task.monthDay] : [1]))
    .slice()
    .sort((a, b) => a - b)
    .join('、')
  return `每月 ${days} 日 · ${task.time}`
}

function scheduleValidityText(task: ScheduledTask) {
  if (task.validityMode === 'long_term') return '长期有效'
  return `${task.startDate || '未设置'} 至 ${task.endDate || '未设置'}`
}

function scheduleScopeSummary(task: ScheduledTask) {
  const depts = task.scope.deptNames.length ? task.scope.deptNames.join('、') : '全部科室'
  const doctors = task.scope.doctorNames.length
    ? task.scope.doctorNames.join('、')
    : '全部医师'
  const range = '当前未质控'
  return { depts, doctors, range }
}

function defaultScheduleName(
  type: ScheduledTask['type'],
  repeat: ScheduledTask['repeat'],
  existingNames: string[] = [],
) {
  const prefix = type === '住院质控' ? '住院' : '门诊'
  const repeatText = repeat === 'daily' ? '每日' : repeat === 'weekly' ? '每周' : '月度'
  const base = `${prefix}病历${repeatText}智能质控`
  if (!existingNames.includes(base)) return base
  let index = 2
  while (existingNames.includes(`${base}（${index}）`)) index += 1
  return `${base}（${index}）`
}

function formatRunDuration(run: ScheduledRun, now = Date.now()) {
  if (!run.startedAt) return '—'
  const start = new Date(run.startedAt.replace(' ', 'T')).getTime()
  const end = run.finishedAt
    ? new Date(run.finishedAt.replace(' ', 'T')).getTime()
    : run.status === 'running'
      ? now
      : start
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return '—'
  const seconds = Math.round((end - start) / 1000)
  if (seconds < 60) return `${seconds}秒`
  return `${Math.floor(seconds / 60)}分${seconds % 60}秒`
}

type RunDatePreset = 'today' | 'week' | 'month' | 'custom'

function formatDateInput(value: Date) {
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`
}

function startOfCurrentWeek() {
  const today = new Date()
  const day = today.getDay()
  today.setDate(today.getDate() - (day === 0 ? 6 : day - 1))
  return today
}

function startOfCurrentMonth() {
  const today = new Date()
  today.setDate(1)
  return today
}

function scheduledRecordDisplayLabel(
  record: ScheduledRun['records'][number],
) {
  return qcTaskDisplayLabel(record)
}

function toggleStringValue(values: string[], value: string) {
  return values.includes(value)
    ? values.filter((item) => item !== value)
    : [...values, value]
}

interface ScheduleFormState {
  name: string
  nameTouched: boolean
  type: ScheduledTask['type']
  repeat: ScheduledTask['repeat']
  weekDays: number[]
  monthDays: number[]
  time: string
  validityMode: ScheduledTask['validityMode']
  startDate: string
  endDate: string
  deptMode: 'all' | 'custom'
  deptNames: string[]
  doctorMode: 'all' | 'custom'
  doctorNames: string[]
  qcRange: ScheduledTask['scope']['qcRange']
}

function createScheduleForm(
  task?: ScheduledTask,
  existingNames: string[] = [],
): ScheduleFormState {
  if (task) {
    return {
      name: task.name,
      nameTouched: true,
      type: task.type,
      repeat: task.repeat,
      weekDays: task.weekDays ?? [],
      monthDays: task.monthDays ?? (task.monthDay ? [task.monthDay] : [1]),
      time: task.time,
      validityMode: task.validityMode,
      startDate: task.startDate ?? '',
      endDate: task.endDate ?? '',
      deptMode: task.scope.deptNames.length ? 'custom' : 'all',
      deptNames: task.scope.deptNames,
      doctorMode: task.scope.doctorNames.length ? 'custom' : 'all',
      doctorNames: task.scope.doctorNames,
      qcRange: task.scope.qcRange,
    }
  }
  return {
    name: defaultScheduleName('住院质控', 'daily', existingNames),
    nameTouched: false,
    type: '住院质控',
    repeat: 'daily',
    weekDays: [],
    monthDays: [1],
    time: '09:00',
    validityMode: 'long_term',
    startDate: '',
    endDate: '',
    deptMode: 'all',
    deptNames: [],
    doctorMode: 'all',
    doctorNames: [],
    qcRange: 'unqc',
  }
}

export function QcTasksPage({ embedded = false }: { embedded?: boolean } = {}) {
  const navigate = useNavigate()
  const { can } = useAuth()
  const { push } = useToast()
  const canOperate = can('qc.tasks.operate')
  const [searchParams] = useSearchParams()
  const [tasks, setTasks] = useState<QcTask[]>([])
  const [autoStatus, setAutoStatus] = useState(
    () => searchParams.get('status') || 'all',
  )
  const [autoPagination, setAutoPagination] = useState<
    Record<string, { page: number; pageSize: number }>
  >(() => {
    const status = searchParams.get('status') || 'all'
    return {
      [status]: {
        page: Number(searchParams.get('page')) || 1,
        pageSize: Number(searchParams.get('pageSize')) || 20,
      },
    }
  })
  const focusTaskId = searchParams.get('focusTask') ?? ''
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [cancelTarget, setCancelTarget] = useState<QcTask | null>(null)

  const load = () => {
    setLoading(true)
    setError('')
    dataService
      .listManagementTasks()
      .then(setTasks)
      .catch((reason) => setError(reason instanceof Error ? reason.message : '加载失败'))
      .finally(() => setLoading(false))
  }

  useEffect(load, [])

  useEffect(() => {
    const refreshTasks = () => {
      dataService
        .listManagementTasks()
        .then(setTasks)
        .catch(() => undefined)
    }
    window.addEventListener('qc:tasks-changed', refreshTasks)
    return () => window.removeEventListener('qc:tasks-changed', refreshTasks)
  }, [])

  const filteredTasks = tasks
    .filter((task) => autoStatus === 'all' || task.status === autoStatus)
    .sort((a, b) => b.triggerTime.localeCompare(a.triggerTime))
  const currentAutoPagination = autoPagination[autoStatus] ?? {
    page: 1,
    pageSize: 20,
  }
  const autoPageCount = Math.max(
    1,
    Math.ceil(filteredTasks.length / currentAutoPagination.pageSize),
  )
  const autoPage = Math.min(currentAutoPagination.page, autoPageCount)
  const pagedTasks = filteredTasks.slice(
    (autoPage - 1) * currentAutoPagination.pageSize,
    autoPage * currentAutoPagination.pageSize,
  )
  const buildTaskReturnPath = (task: QcTask) => {
    const params = new URLSearchParams({
      status: autoStatus,
      page: String(autoPage),
      pageSize: String(currentAutoPagination.pageSize),
      focusTask: task.id,
    })
    if (embedded) params.set('view', 'auto')
    return `${embedded ? '/qc/scheduled-tasks' : '/qc/tasks'}?${params.toString()}`
  }
  useEffect(() => {
    if (!focusTaskId || loading) return
    const timer = window.setTimeout(() => {
      document
        .querySelector(`[data-row-task-id="${focusTaskId}"]`)
        ?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    }, 80)
    return () => window.clearTimeout(timer)
  }, [focusTaskId, loading, autoPage, autoStatus])
  const updateAutoPagination = (
    patch: Partial<{ page: number; pageSize: number }>,
  ) => {
    setAutoPagination((current) => ({
      ...current,
      [autoStatus]: {
        ...(current[autoStatus] ?? { page: 1, pageSize: 20 }),
        ...patch,
      },
    }))
  }
  const autoStatusTabs = [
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

  const retryTask = (task: QcTask) => {
    if (!canOperate) return
    void dataService
      .updateQcTaskStatus(task.id, 'queued')
      .then((next) => {
        setTasks((current) => current.map((item) => (item.id === next.id ? next : item)))
        push('任务已重新进入排队')
      })
      .catch((reason) => push(reason instanceof Error ? reason.message : '重试失败'))
  }

  if (loading) return <LoadingState label="正在加载质控任务" />
  if (error) return <ErrorState description={error} onRetry={load} />

  return (
    <div className={embedded ? 'qc-tasks-embedded' : 'page-stack qc-records-page'}>
      {embedded ? null : <PageHeading title="自主质控任务" />}

      <section className="panel qc-records-panel">
        <div className="sub-tabs" data-ann="qc-task-tabs">
          {autoStatusTabs.map((tab) => (
            <button
              key={tab.key}
              className={`sub-tab ${autoStatus === tab.key ? 'active' : ''}`}
              type="button"
              onClick={() => setAutoStatus(tab.key)}
            >
              <span>{tab.label}</span>
              <em className="tab-count">{tab.count}</em>
            </button>
          ))}
        </div>
        {filteredTasks.length === 0 ? null : (
          <div className="data-table-wrap">
            <table className="data-table" data-ann="qc-task-table">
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
                    <td className="actions" data-ann="qc-task-row-actions">
                      {task.status === 'done' ? (
                        <button
                          className="btn sm"
                          type="button"
                          onClick={() => {
                            const params = new URLSearchParams({
                              context: 'review',
                              task: task.id,
                              returnTo: buildTaskReturnPath(task),
                            })
                            if (task.roundId) params.set('round', task.roundId)
                            navigate(`/qc/records/${task.lsh}?${params.toString()}`)
                          }}
                        >
                          查看
                        </button>
                      ) : null}
                      {task.status === 'queued' || task.status === 'running' ? (
                        <button
                          className="btn sm action-cancel-btn"
                          type="button"
                          disabled={!canOperate}
                          onClick={() => setCancelTarget(task)}
                        >
                          <XCircle size={12} />
                          取消质控
                        </button>
                      ) : null}
                      {canRetryQcTask(task) ? (
                        <button
                          className="btn sm warning"
                          type="button"
                          disabled={!canOperate}
                          onClick={() => retryTask(task)}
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
        )}
        {filteredTasks.length > 0 ? (
          <QcTablePagination
            total={filteredTasks.length}
            page={autoPage}
            pageSize={currentAutoPagination.pageSize}
            onPageChange={(page) => updateAutoPagination({ page })}
            onPageSizeChange={(pageSize) =>
              updateAutoPagination({ page: 1, pageSize })
            }
          />
        ) : null}
      </section>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="取消质控任务"
        confirmText="确认取消"
        onCancel={() => setCancelTarget(null)}
        onConfirm={() => {
          if (!canOperate || !cancelTarget) return
          void dataService
            .updateQcTaskStatus(cancelTarget.id, 'cancelled', '管理端手动取消')
            .then((next) => {
              setTasks((current) =>
                current.map((item) => (item.id === next.id ? next : item)),
              )
              setCancelTarget(null)
            })
            .catch((reason) => push(reason instanceof Error ? reason.message : '取消失败'))
        }}
      >
        <p className="confirm-message">确认取消该病历的质控任务？</p>
      </ConfirmDialog>

    </div>
  )
}

export function QcScheduledPage() {
  const navigate = useNavigate()
  const { can } = useAuth()
  const { push } = useToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const canOperate = can('qc.scheduled.operate')
  const [tasks, setTasks] = useState<ScheduledTask[]>([])
  const [runs, setRuns] = useState<ScheduledRun[]>([])
  const [scopeOptions, setScopeOptions] = useState<{
    departments: string[]
    doctors: Array<{ name: string; dept: string }>
  }>({ departments: [], doctors: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<ScheduledTask | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState<ScheduleFormState>(() => createScheduleForm())
  const rawView = searchParams.get('view')
  const activeView: 'runs' | 'tasks' =
    rawView === 'tasks' ? 'tasks' : 'runs'
  const scheduleFilter = searchParams.get('schedule') ?? 'all'
  const runStatusFilter = searchParams.get('runStatus') ?? 'all'
  const [runDateFrom, setRunDateFrom] = useState(
    () => searchParams.get('runDateFrom') ?? formatDateInput(startOfCurrentWeek()),
  )
  const [runDateTo, setRunDateTo] = useState(
    () => searchParams.get('runDateTo') ?? formatDateInput(new Date()),
  )
  const [runDatePreset, setRunDatePreset] = useState<RunDatePreset>(() =>
    searchParams.get('runDateFrom') || searchParams.get('runDateTo')
      ? 'custom'
      : 'week',
  )
  const focusRunId = searchParams.get('focusRun') ?? ''
  const [runPagination, setRunPagination] = useState(() => ({
    page: Number(searchParams.get('page')) || 1,
    pageSize: Number(searchParams.get('pageSize')) || 20,
  }))
  const [taskPagination, setTaskPagination] = useState({ page: 1, pageSize: 6 })
  const [nowTick, setNowTick] = useState(Date.now())
  const [cancelRunTarget, setCancelRunTarget] = useState<ScheduledRun | null>(null)
  const [cancellingRun, setCancellingRun] = useState(false)

  const load = () => {
    setLoading(true)
    setError('')
    Promise.all([
      dataService.listScheduledTasks(),
      dataService.getScheduledScopeOptions(),
      dataService.listScheduledRuns(),
    ])
      .then(([taskData, options, runData]) => {
        setTasks(taskData)
        setScopeOptions(options)
        setRuns(runData)
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : '加载失败'))
      .finally(() => setLoading(false))
  }

  useEffect(load, [])

  useEffect(() => {
    const refreshRuns = () => {
      dataService
        .listScheduledRuns()
        .then(setRuns)
        .catch(() => undefined)
    }
    window.addEventListener('qc:scheduled-runs-changed', refreshRuns)
    return () =>
      window.removeEventListener('qc:scheduled-runs-changed', refreshRuns)
  }, [])

  useEffect(() => {
    if (!runs.some((run) => run.status === 'running')) return
    const timer = window.setInterval(() => setNowTick(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [runs])

  const switchView = (view: 'runs' | 'tasks') => {
    const next = new URLSearchParams(searchParams)
    if (view === 'runs') next.delete('view')
    else next.set('view', view)
    if (view !== 'runs') next.delete('schedule')
    setSearchParams(next, { replace: true })
  }

  const updateScheduleFilter = (value: string) => {
    const next = new URLSearchParams(searchParams)
    if (value === 'all') next.delete('schedule')
    else next.set('schedule', value)
    next.delete('focusRun')
    setSearchParams(next, { replace: true })
    setRunPagination((current) => ({ ...current, page: 1 }))
  }

  const updateRunStatusFilter = (value: string) => {
    const next = new URLSearchParams(searchParams)
    if (value === 'all') next.delete('runStatus')
    else next.set('runStatus', value)
    next.delete('focusRun')
    next.set('page', '1')
    setSearchParams(next, { replace: true })
    setRunPagination((current) => ({ ...current, page: 1 }))
  }

  const updateRunDateFilter = (
    key: 'runDateFrom' | 'runDateTo',
    value: string,
  ) => {
    setRunDatePreset('custom')
    if (key === 'runDateFrom') setRunDateFrom(value)
    else setRunDateTo(value)
    const next = new URLSearchParams(searchParams)
    if (value) next.set(key, value)
    else next.delete(key)
    next.delete('focusRun')
    next.set('page', '1')
    setSearchParams(next, { replace: true })
    setRunPagination((current) => ({ ...current, page: 1 }))
  }

  const applyRunDatePreset = (preset: RunDatePreset) => {
    setRunDatePreset(preset)
    if (preset === 'custom') return
    const today = formatDateInput(new Date())
    const from =
      preset === 'today'
        ? today
        : preset === 'week'
          ? formatDateInput(startOfCurrentWeek())
          : formatDateInput(startOfCurrentMonth())
    setRunDateFrom(from)
    setRunDateTo(today)
    const next = new URLSearchParams(searchParams)
    next.set('runDateFrom', from)
    next.set('runDateTo', today)
    next.delete('focusRun')
    next.set('page', '1')
    setSearchParams(next, { replace: true })
    setRunPagination((current) => ({ ...current, page: 1 }))
  }

  const cancelRun = () => {
    if (!canOperate || !cancelRunTarget) return
    setCancellingRun(true)
    void dataService
      .cancelScheduledRun(cancelRunTarget.id)
      .then((next) => {
        setRuns((current) =>
          current.map((run) => (run.id === next.id ? next : run)),
        )
        setCancelRunTarget(null)
      })
      .catch((reason) =>
        push(reason instanceof Error ? reason.message : '取消失败'),
      )
      .finally(() => setCancellingRun(false))
  }

  const openCreate = () => {
    setEditing(null)
    setForm(createScheduleForm(undefined, tasks.map((task) => task.name)))
    setFormOpen(true)
  }

  const openEdit = (task: ScheduledTask) => {
    setEditing(task)
    setForm(createScheduleForm(task))
    setFormOpen(true)
  }

  const closeForm = () => {
    if (saving) return
    setFormOpen(false)
    setEditing(null)
  }

  const changeType = (type: ScheduledTask['type']) => {
    setForm((current) => ({
      ...current,
      type,
      name: current.nameTouched
        ? current.name
        : defaultScheduleName(type, current.repeat, tasks.map((task) => task.name)),
    }))
  }

  const changeRepeat = (repeat: ScheduledTask['repeat']) => {
    setForm((current) => ({
      ...current,
      repeat,
      name: current.nameTouched
        ? current.name
        : defaultScheduleName(
            current.type,
            repeat,
            tasks.map((task) => task.name),
          ),
    }))
  }

  const saveSchedule = () => {
    if (!form.name.trim()) {
      push('请填写任务名称')
      return
    }
    if (form.repeat === 'weekly' && form.weekDays.length === 0) {
      push('请选择每周执行日期')
      return
    }
    if (form.repeat === 'monthly' && form.monthDays.length === 0) {
      push('请选择每月执行日期')
      return
    }
    if (form.validityMode === 'date_range') {
      if (!form.startDate || !form.endDate) {
        push('请选择有效期起止日期')
        return
      }
      if (form.startDate > form.endDate) {
        push('有效期开始日期不能晚于结束日期')
        return
      }
    }
    if (form.deptMode === 'custom' && form.deptNames.length === 0) {
      push('请选择质控科室')
      return
    }
    if (form.doctorMode === 'custom' && form.doctorNames.length === 0) {
      push('请选择质控医师')
      return
    }

    const now = formatDateTime()
    const task: ScheduledTask = {
      id: editing?.id ?? `schedule-${Date.now()}`,
      name: form.name.trim(),
      type: form.type,
      repeat: form.repeat,
      weekDays: form.repeat === 'weekly' ? form.weekDays : undefined,
      monthDay: form.repeat === 'monthly' ? form.monthDays[0] : undefined,
      monthDays:
        form.repeat === 'monthly'
          ? form.monthDays.slice().sort((a, b) => a - b)
          : undefined,
      time: form.time,
      validityMode: form.validityMode,
      startDate: form.validityMode === 'date_range' ? form.startDate : undefined,
      endDate: form.validityMode === 'date_range' ? form.endDate : undefined,
      scope: {
        deptNames: form.deptMode === 'custom' ? form.deptNames : [],
        doctorNames: form.doctorMode === 'custom' ? form.doctorNames : [],
        qcRange: 'unqc',
      },
      enabled: editing?.enabled ?? true,
      createdAt: editing?.createdAt ?? now,
    }
    setSaving(true)
    void dataService
      .saveScheduledTask(task)
      .then((saved) => {
        setTasks((current) => {
          const exists = current.some((item) => item.id === saved.id)
          return exists
            ? current.map((item) => (item.id === saved.id ? saved : item))
            : [...current, saved]
        })
        setFormOpen(false)
        setEditing(null)
        push(editing ? '定时任务已更新' : '定时任务已创建')
      })
      .catch((reason) => push(reason instanceof Error ? reason.message : '保存失败'))
      .finally(() => setSaving(false))
  }

  const toggleTask = (task: ScheduledTask) => {
    if (!canOperate) return
    void dataService
      .setScheduledTaskEnabled(task.id, !task.enabled)
      .then((next) => {
        setTasks((current) => current.map((item) => (item.id === next.id ? next : item)))
        push(next.enabled ? '定时任务已启用' : '定时任务已停用')
      })
      .catch((reason) => push(reason instanceof Error ? reason.message : '操作失败'))
  }

  const sortedRuns = runs
    .filter((run) => {
      if (scheduleFilter !== 'all' && run.scheduleId !== scheduleFilter) return false
      if (runStatusFilter !== 'all' && run.status !== runStatusFilter) return false
      const runDate = (run.startedAt || run.scheduledAt).slice(0, 10)
      if (runDateFrom && runDate < runDateFrom) return false
      if (runDateTo && runDate > runDateTo) return false
      return true
    })
    .sort((a, b) =>
      (b.startedAt || b.scheduledAt).localeCompare(a.startedAt || a.scheduledAt),
    )
  const runPageCount = Math.max(
    1,
    Math.ceil(sortedRuns.length / runPagination.pageSize),
  )
  const runPage = Math.min(runPagination.page, runPageCount)
  const pagedRuns = sortedRuns.slice(
    (runPage - 1) * runPagination.pageSize,
    runPage * runPagination.pageSize,
  )
  const taskPageCount = Math.max(
    1,
    Math.ceil(tasks.length / taskPagination.pageSize),
  )
  const taskPage = Math.min(taskPagination.page, taskPageCount)
  const pagedTasks = tasks.slice(
    (taskPage - 1) * taskPagination.pageSize,
    taskPage * taskPagination.pageSize,
  )
  const scheduleFilterOptions = new Map(
    tasks.map((task) => [task.id, task.name] as const),
  )
  runs.forEach((run) => {
    if (!scheduleFilterOptions.has(run.scheduleId)) {
      scheduleFilterOptions.set(run.scheduleId, run.scheduleName)
    }
  })
  const scopedDoctors = useMemo(() => {
    if (form.deptMode !== 'custom' || form.deptNames.length === 0) {
      return scopeOptions.doctors
    }
    return scopeOptions.doctors.filter((doctor) =>
      form.deptNames.includes(doctor.dept),
    )
  }, [form.deptMode, form.deptNames, scopeOptions.doctors])
  const scopedDoctorGroups = useMemo(() => {
    const groups = new Map<string, typeof scopedDoctors>()
    scopedDoctors.forEach((doctor) => {
      const current = groups.get(doctor.dept) ?? []
      current.push(doctor)
      groups.set(doctor.dept, current)
    })
    return Array.from(groups.entries()).sort(([a], [b]) =>
      a.localeCompare(b, 'zh-CN'),
    )
  }, [scopedDoctors])

  useEffect(() => {
    if (!focusRunId || loading || activeView !== 'runs') return
    const timer = window.setTimeout(() => {
      document
        .querySelector(`[data-row-run-id="${focusRunId}"]`)
        ?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    }, 80)
    return () => window.clearTimeout(timer)
  }, [
    activeView,
    focusRunId,
    loading,
    runPage,
    scheduleFilter,
    runStatusFilter,
    runDateFrom,
    runDateTo,
  ])

  if (loading) return <LoadingState label="正在加载定时批量质控" />
  if (error) return <ErrorState description={error} onRetry={load} />

  return (
    <div className="page-stack scheduled-page">
      {activeView === 'runs' ? (
        <section className="panel scheduled-runs-panel" data-ann="qc-scheduled-runs-panel">
          <div className="filter-row" data-ann="qc-scheduled-run-filters">
            <select
              className="select"
              value={scheduleFilter}
              onChange={(event) => updateScheduleFilter(event.target.value)}
              aria-label="筛选定时任务"
            >
              <option value="all">全部定时任务</option>
              {Array.from(scheduleFilterOptions.entries()).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
            <select
              className="select"
              value={runStatusFilter}
              onChange={(event) => updateRunStatusFilter(event.target.value)}
              aria-label="筛选批次状态"
            >
              <option value="all">全部批次状态</option>
              {Object.entries(scheduledRunStatusLabel).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <div className="segmented small" aria-label="运行开始日期范围">
              {[
                { key: 'today' as const, label: '今日' },
                { key: 'week' as const, label: '本周' },
                { key: 'month' as const, label: '本月' },
                { key: 'custom' as const, label: '自定义' },
              ].map((item) => (
                <button
                  key={item.key}
                  className={runDatePreset === item.key ? 'active' : ''}
                  type="button"
                  onClick={() => applyRunDatePreset(item.key)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="filter-date-range">
              <span>运行开始日期</span>
              <input
                className="input"
                type="date"
                value={runDateFrom}
                onChange={(event) =>
                  updateRunDateFilter('runDateFrom', event.target.value)
                }
                aria-label="运行开始日期起"
              />
              <span>至</span>
              <input
                className="input"
                type="date"
                value={runDateTo}
                onChange={(event) =>
                  updateRunDateFilter('runDateTo', event.target.value)
                }
                aria-label="运行开始日期止"
              />
            </div>
            <button
              className="btn primary scheduled-config-entry"
              data-ann="qc-scheduled-config-entry"
              type="button"
              onClick={() => switchView('tasks')}
            >
              <CalendarClock size={14} />
              定时任务配置
            </button>
          </div>
          <div className="data-table-wrap">
            <table className="data-table" data-ann="qc-scheduled-run-table">
              <thead>
                <tr>
                  <th>批次名称</th>
                  <th>定时任务名称</th>
                  <th>运行开始时间</th>
                  <th>运行结束时间</th>
                  <th>批次状态</th>
                  <th>运行进度</th>
                  <th>成功</th>
                  <th>失败</th>
                  <th>耗时</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {pagedRuns.map((run) => {
                  const processed = Math.min(
                    run.totalCount,
                    run.successCount + run.failedCount,
                  )
                  return (
                    <tr key={run.id} data-row-run-id={run.id}>
                      <td className="strong">
                        <span className="run-name-cell">{run.runName}</span>
                      </td>
                      <td>{run.scheduleName}</td>
                      <td>{run.startedAt || '—'}</td>
                      <td>{run.finishedAt || '—'}</td>
                      <td>
                        <span
                          className={`tag ${scheduledRunStatusTone[run.status]}`}
                        >
                          {scheduledRunStatusLabel[run.status]}
                        </span>
                      </td>
                      <td>
                        <span className="run-progress">
                          已处理 {processed} / 计划 {run.totalCount}
                        </span>
                      </td>
                      <td>
                        <span className="run-count success">
                          {run.successCount}
                        </span>
                      </td>
                      <td>
                        <span className="run-count failed">{run.failedCount}</span>
                      </td>
                      <td>{formatRunDuration(run, nowTick)}</td>
                      <td className="actions" data-ann="qc-scheduled-run-row-actions">
                        <button
                          className="btn sm"
                          type="button"
                          onClick={() =>
                            navigate(
                              `/qc/scheduled-runs/${encodeURIComponent(
                                run.id,
                              )}?returnTo=${encodeURIComponent(
                                (() => {
                                  const params = new URLSearchParams({
                                    schedule: scheduleFilter,
                                    page: String(runPage),
                                    pageSize: String(runPagination.pageSize),
                                    focusRun: run.id,
                                  })
                                  if (runStatusFilter !== 'all') {
                                    params.set('runStatus', runStatusFilter)
                                  }
                                  if (runDateFrom) {
                                    params.set('runDateFrom', runDateFrom)
                                  }
                                  if (runDateTo) {
                                    params.set('runDateTo', runDateTo)
                                  }
                                  return `/qc/scheduled-tasks?${params.toString()}`
                                })(),
                              )}`,
                            )
                          }
                        >
                          批次详情
                        </button>
                        {run.status === 'queued' || run.status === 'running' ? (
                          <button
                            className="btn sm action-cancel-btn"
                            type="button"
                            disabled={!canOperate}
                            title={!canOperate ? '当前角色仅可查看' : undefined}
                            onClick={() => setCancelRunTarget(run)}
                          >
                            <XCircle size={12} />
                            取消批次
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <QcTablePagination
            total={sortedRuns.length}
            page={runPage}
            pageSize={runPagination.pageSize}
            onPageChange={(page) =>
              setRunPagination((current) => ({ ...current, page }))
            }
            onPageSizeChange={(pageSize) =>
              setRunPagination({ page: 1, pageSize })
            }
          />
        </section>
      ) : activeView === 'tasks' ? (
        <section className="panel scheduled-task-panel" data-ann="qc-scheduled-task-panel">
          <div className="page-toolbar scheduled-task-toolbar">
            <div className="page-toolbar-actions">
              <button
                className="btn"
                type="button"
                onClick={() => switchView('runs')}
              >
                <ArrowLeft size={14} />
                返回运行记录
              </button>
              <button
                className="btn primary"
                data-ann="qc-scheduled-create"
                type="button"
                disabled={!canOperate}
                title={!canOperate ? '当前角色仅可查看' : undefined}
                onClick={openCreate}
              >
                <Plus size={14} />
                新建定时任务
              </button>
            </div>
          </div>
          <div className="card-grid scheduled-card-grid">
            {pagedTasks.map((task) => {
              const scope = scheduleScopeSummary(task)
              return (
                <article
                  className={`schedule-card ${task.enabled ? '' : 'disabled'}`}
                  key={task.id}
                >
                  <div className="schedule-card-head">
                    <h3>{task.name}</h3>
                    <span
                      className={`tag ${
                        task.type === '住院质控' ? 'blue' : 'teal'
                      }`}
                    >
                      {task.type}
                    </span>
                  </div>
                  <div className="schedule-facts">
                    <div className="schedule-fact">
                      <CalendarClock size={15} />
                      <div>
                        <span>执行计划</span>
                        <strong>{schedulePlanText(task)}</strong>
                        <small>{scheduleValidityText(task)}</small>
                      </div>
                    </div>
                    <div className="schedule-fact">
                      <Building2 size={15} />
                      <div>
                        <span>质控科室</span>
                        <strong>{scope.depts}</strong>
                      </div>
                    </div>
                    <div className="schedule-fact">
                      <UsersRound size={15} />
                      <div>
                        <span>质控医师</span>
                        <strong>{scope.doctors}</strong>
                      </div>
                    </div>
                    <div className="schedule-fact">
                      <ListChecks size={15} />
                      <div>
                        <span>病历状态</span>
                        <strong>执行前未质控</strong>
                      </div>
                    </div>
                  </div>
                  <div className="schedule-card-foot">
                    <div className="schedule-card-actions">
                      <button
                        className="link-btn"
                        type="button"
                        onClick={() =>
                          navigate(
                            `/qc/scheduled-tasks?schedule=${encodeURIComponent(task.id)}`,
                          )
                        }
                      >
                        查看运行记录
                        <ArrowRight size={12} />
                      </button>
                      <button
                        className="link-btn"
                        type="button"
                        disabled={!canOperate}
                        onClick={() => openEdit(task)}
                      >
                        <Pencil size={12} />
                        编辑
                      </button>
                    </div>
                    <div className="schedule-toggle">
                      <span>{task.enabled ? '启用中' : '已停用'}</span>
                      <Switch
                        checked={task.enabled}
                        disabled={!canOperate}
                        label={task.enabled ? '停用定时任务' : '启用定时任务'}
                        onChange={() => toggleTask(task)}
                      />
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
          <QcTablePagination
            total={tasks.length}
            page={taskPage}
            pageSize={taskPagination.pageSize}
            onPageChange={(page) =>
              setTaskPagination((current) => ({ ...current, page }))
            }
            onPageSizeChange={(pageSize) =>
              setTaskPagination({ page: 1, pageSize })
            }
          />
        </section>
      ) : null}

      <ConfirmDialog
        open={Boolean(cancelRunTarget)}
        title="取消质控批次"
        confirmText={cancellingRun ? '取消中...' : '确认取消'}
        danger
        onCancel={() => {
          if (!cancellingRun) setCancelRunTarget(null)
        }}
        onConfirm={cancelRun}
      >
        <p className="confirm-message">确认取消当前定时质控批次？</p>
      </ConfirmDialog>

      <Modal
        className="schedule-form-modal"
        open={formOpen}
        title={editing ? '编辑定时任务' : '新建定时任务'}
        onClose={closeForm}
        footer={
          <>
            <button className="btn" type="button" onClick={closeForm} disabled={saving}>
              取消
            </button>
            <button className="btn primary" type="button" onClick={saveSchedule} disabled={saving}>
              {saving ? '保存中...' : '保存'}
            </button>
          </>
        }
      >
        <div className="schedule-form">
          <label className="form-field">
            <span>任务名称</span>
            <input
              className="input"
              value={form.name}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  name: event.target.value,
                  nameTouched: true,
                }))
              }
            />
          </label>

          <div className="form-field">
            <span>质控类型</span>
            <div className="segmented">
              {(['住院质控', '门诊质控'] as const).map((type) => (
                <button
                  key={type}
                  className={form.type === type ? 'active' : ''}
                  type="button"
                  onClick={() => changeType(type)}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>

          <div className="schedule-form-section full">
            <div className="schedule-form-section-title">
              <Clock3 size={14} />
              执行计划
            </div>
            <div className="segmented">
              {[
                { value: 'daily' as const, label: '重复：每天' },
                { value: 'weekly' as const, label: '重复：每周' },
                { value: 'monthly' as const, label: '重复：每月' },
              ].map((option) => (
                <button
                  key={option.value}
                  className={form.repeat === option.value ? 'active' : ''}
                  type="button"
                  onClick={() => changeRepeat(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <div className="schedule-plan-editor">
              {form.repeat === 'weekly' ? (
                <div className="weekday-picker" aria-label="选择每周执行日期">
                  {weekDayOptions.map((day) => (
                    <button
                      key={day.value}
                      className={form.weekDays.includes(day.value) ? 'active' : ''}
                      type="button"
                      onClick={() =>
                        setForm((current) => ({
                          ...current,
                          weekDays: current.weekDays.includes(day.value)
                            ? current.weekDays.filter((item) => item !== day.value)
                            : [...current.weekDays, day.value].sort((a, b) => a - b),
                        }))
                      }
                    >
                      {day.label.replace('周', '')}
                    </button>
                  ))}
                </div>
              ) : null}
              {form.repeat === 'monthly' ? (
                <details className="month-day-select">
                  <summary>
                    {form.monthDays.length === 0
                      ? '选择每月日期'
                      : form.monthDays.length <= 3
                        ? `每月 ${form.monthDays.join('、')} 日`
                        : `每月已选 ${form.monthDays.length} 天`}
                  </summary>
                  <div className="month-day-menu" aria-label="选择每月执行日期">
                    {Array.from({ length: 31 }, (_, index) => index + 1).map(
                      (day) => (
                        <label key={day}>
                          <input
                            type="checkbox"
                            checked={form.monthDays.includes(day)}
                            onChange={() =>
                              setForm((current) => ({
                                ...current,
                                monthDays: current.monthDays.includes(day)
                                  ? current.monthDays.filter(
                                      (item) => item !== day,
                                    )
                                  : [...current.monthDays, day].sort(
                                      (a, b) => a - b,
                                    ),
                              }))
                            }
                          />
                          <span>{day}</span>
                        </label>
                      ),
                    )}
                  </div>
                </details>
              ) : null}
              <label className="inline-field">
                <CalendarDays size={14} />
                <span>时间</span>
                <input
                  className="input"
                  type="time"
                  value={form.time}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, time: event.target.value }))
                  }
                />
              </label>
            </div>
          </div>

          <div className="schedule-form-section full">
            <div className="schedule-form-section-title">有效期</div>
            <div className="segmented">
              <button
                className={form.validityMode === 'long_term' ? 'active' : ''}
                type="button"
                onClick={() =>
                  setForm((current) => ({ ...current, validityMode: 'long_term' }))
                }
              >
                长期有效
              </button>
              <button
                className={form.validityMode === 'date_range' ? 'active' : ''}
                type="button"
                onClick={() =>
                  setForm((current) => ({ ...current, validityMode: 'date_range' }))
                }
              >
                指定日期起止
              </button>
            </div>
            {form.validityMode === 'date_range' ? (
              <div className="date-range-row">
                <input
                  className="input"
                  type="date"
                  value={form.startDate}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, startDate: event.target.value }))
                  }
                />
                <span>至</span>
                <input
                  className="input"
                  type="date"
                  value={form.endDate}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, endDate: event.target.value }))
                  }
                />
              </div>
            ) : null}
          </div>

          <div className="schedule-form-section full">
            <div className="schedule-form-section-title">质控范围</div>
            <div className="scope-editor">
              <div className="scope-editor-row">
                <span>科室</span>
                <div className="segmented small">
                  <button
                    className={form.deptMode === 'all' ? 'active' : ''}
                    type="button"
                    onClick={() => setForm((current) => ({ ...current, deptMode: 'all' }))}
                  >
                    全部科室
                  </button>
                  <button
                    className={form.deptMode === 'custom' ? 'active' : ''}
                    type="button"
                    onClick={() =>
                      setForm((current) => ({ ...current, deptMode: 'custom' }))
                    }
                  >
                    指定科室
                  </button>
                </div>
              </div>
              {form.deptMode === 'custom' ? (
                <div className="scope-picker">
                  <select
                    className="select"
                    value=""
                    onChange={(event) => {
                      const dept = event.currentTarget.value
                      if (!dept) return
                      if (dept === '__all__') {
                        setForm((current) => ({
                          ...current,
                          deptMode: 'all',
                          deptNames: [],
                        }))
                        event.currentTarget.value = ''
                        return
                      }
                      setForm((current) => {
                        const deptNames = toggleStringValue(
                          current.deptNames,
                          dept,
                        )
                        const allowedDoctors = new Set(
                          scopeOptions.doctors
                            .filter((doctor) => deptNames.includes(doctor.dept))
                            .map((doctor) => doctor.name),
                        )
                        return {
                          ...current,
                          deptNames,
                          doctorNames: current.doctorNames.filter((name) =>
                            allowedDoctors.has(name),
                          ),
                        }
                      })
                      event.currentTarget.value = ''
                    }}
                  >
                    <option value="__all__">全部科室</option>
                    <option value="">选择科室</option>
                    {scopeOptions.departments
                      .filter((dept) => !form.deptNames.includes(dept))
                      .map((dept) => (
                        <option key={dept} value={dept}>
                          {dept}
                        </option>
                      ))}
                  </select>
                  <div className="selected-tags">
                    {form.deptNames.map((dept) => (
                      <span className="selected-tag" key={dept}>
                        {dept}
                        <button
                          type="button"
                          aria-label={`移除${dept}`}
                          onClick={() =>
                            setForm((current) => {
                              const deptNames = current.deptNames.filter(
                                (item) => item !== dept,
                              )
                              const allowedDoctors = new Set(
                                scopeOptions.doctors
                                  .filter((doctor) =>
                                    deptNames.includes(doctor.dept),
                                  )
                                  .map((doctor) => doctor.name),
                              )
                              return {
                                ...current,
                                deptNames,
                                doctorNames: current.doctorNames.filter((name) =>
                                  allowedDoctors.has(name),
                                ),
                              }
                            })
                          }
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}
              <div className="scope-editor-row">
                <span>医师</span>
                <div className="segmented small">
                  <button
                    className={form.doctorMode === 'all' ? 'active' : ''}
                    type="button"
                    onClick={() =>
                      setForm((current) => ({ ...current, doctorMode: 'all' }))
                    }
                  >
                    全部医师
                  </button>
                  <button
                    className={form.doctorMode === 'custom' ? 'active' : ''}
                    type="button"
                    onClick={() =>
                      setForm((current) => ({ ...current, doctorMode: 'custom' }))
                    }
                  >
                    指定医师
                  </button>
                </div>
              </div>
              {form.doctorMode === 'custom' ? (
                <div className="scope-picker">
                  <select
                    className="select"
                    value=""
                    onChange={(event) => {
                      const doctorName = event.currentTarget.value
                      if (!doctorName) return
                      if (doctorName === '__all__') {
                        setForm((current) => ({
                          ...current,
                          doctorMode: 'all',
                          doctorNames: [],
                        }))
                        event.currentTarget.value = ''
                        return
                      }
                      setForm((current) => ({
                        ...current,
                        doctorNames: toggleStringValue(
                          current.doctorNames,
                          doctorName,
                        ),
                      }))
                      event.currentTarget.value = ''
                    }}
                  >
                    <option value="__all__">全部医师</option>
                    <option value="">选择医师</option>
                    {scopedDoctorGroups.map(([dept, doctors]) => (
                      <optgroup key={dept} label={dept}>
                        {doctors
                          .filter(
                            (doctor) => !form.doctorNames.includes(doctor.name),
                          )
                          .map((doctor) => (
                            <option
                              key={`${doctor.name}-${doctor.dept}`}
                              value={doctor.name}
                            >
                              {doctor.name}
                            </option>
                          ))}
                      </optgroup>
                    ))}
                  </select>
                  <div className="selected-tags">
                    {form.doctorNames.map((doctorName) => (
                      <span className="selected-tag" key={doctorName}>
                        {doctorName}
                        <button
                          type="button"
                          aria-label={`移除${doctorName}`}
                          onClick={() =>
                            setForm((current) => ({
                              ...current,
                              doctorNames: current.doctorNames.filter(
                                (item) => item !== doctorName,
                              ),
                            }))
                          }
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
            <div className="scope-editor-row">
              <span>病历状态</span>
              <strong
                className="scope-fixed-value"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                执行时间前所有未质控病历
                <span
                  className="rule-help"
                  tabIndex={0}
                  title="仅自动质控同时满足以下条件的病历：医生已在 HIS 提交、尚未确认通过、未进入整改或待确认状态、当前未质控，且没有排队中或质控中的任务。"
                  aria-label="仅自动质控同时满足以下条件的病历：医生已在 HIS 提交、尚未确认通过、未进入整改或待确认状态、当前未质控，且没有排队中或质控中的任务。"
                >
                  <CircleHelp size={14} />
                </span>
              </strong>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  )
}

export function QcScheduledRunPage() {
  const { runId = '' } = useParams()
  const navigate = useNavigate()
  const { can } = useAuth()
  const { push } = useToast()
  const canOperate = can('qc.scheduled.operate')
  const [searchParams] = useSearchParams()
  const [run, setRun] = useState<ScheduledRun | null>(null)
  const [status, setStatus] = useState('all')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retrying, setRetrying] = useState(false)
  const [retryingRecordId, setRetryingRecordId] = useState('')
  const [nowTick, setNowTick] = useState(Date.now())
  const focusRecordId = searchParams.get('focusRecord') ?? ''
  const returnTo = searchParams.get('returnTo') ?? ''

  const load = () => {
    setLoading(true)
    setError('')
    dataService
      .getScheduledRun(runId)
      .then(setRun)
      .catch((reason) => setError(reason instanceof Error ? reason.message : '加载失败'))
      .finally(() => setLoading(false))
  }

  useEffect(load, [runId])

  useEffect(() => {
    const refreshRun = () => {
      dataService
        .getScheduledRun(runId)
        .then(setRun)
        .catch(() => undefined)
    }
    window.addEventListener('qc:scheduled-runs-changed', refreshRun)
    return () =>
      window.removeEventListener('qc:scheduled-runs-changed', refreshRun)
  }, [runId])

  useEffect(() => {
    if (run?.status !== 'running') return
    const timer = window.setInterval(() => setNowTick(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [run?.status])

  useEffect(() => {
    if (!focusRecordId || loading) return
    const timer = window.setTimeout(() => {
      document
        .querySelector(`[data-row-record-id="${focusRecordId}"]`)
        ?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    }, 80)
    return () => window.clearTimeout(timer)
  }, [focusRecordId, loading, page, status])

  if (loading) return <LoadingState label="正在加载批次详情" />
  if (error || !run) return <ErrorState description={error} onRetry={load} />

  const statusRank: Record<ScheduledRun['records'][number]['status'], number> = {
    failed: 0,
    running: 1,
    queued: 2,
    done: 3,
    cancelled: 4,
  }
  const records = run.records
    .filter((record) => status === 'all' || record.status === status)
    .filter((record) => {
      const keyword = query.trim().toLowerCase()
      if (!keyword) return true
      return (
        record.patientName.toLowerCase().includes(keyword) ||
        record.lsh.toLowerCase().includes(keyword)
      )
    })
    .sort(
      (a, b) =>
        statusRank[a.status] - statusRank[b.status] ||
        a.lsh.localeCompare(b.lsh),
    )
  const pageCount = Math.max(1, Math.ceil(records.length / pageSize))
  const safePage = Math.min(page, pageCount)
  const pagedRecords = records.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  )
  const avgScore = (() => {
    const scored = run.records.filter((record) => record.score != null)
    if (scored.length === 0) return '—'
    return (
      scored.reduce((sum, record) => sum + (record.score ?? 0), 0) / scored.length
    ).toFixed(1)
  })()
  const highTotal = run.records.reduce((sum, record) => sum + record.highCount, 0)
  const cancelledCount = run.records.filter(
    (record) => record.status === 'cancelled',
  ).length
  const processed = Math.min(
    run.totalCount,
    run.successCount + run.failedCount + cancelledCount,
  )
  const statusTabs = [
    { key: 'all', label: '全部', count: run.records.length },
    {
      key: 'done',
      label: '已完成',
      count: run.records.filter((record) => record.status === 'done').length,
    },
    {
      key: 'running',
      label: '运行中',
      count: run.records.filter((record) => record.status === 'running').length,
    },
    {
      key: 'queued',
      label: '排队中',
      count: run.records.filter((record) => record.status === 'queued').length,
    },
    {
      key: 'failed',
      label: '失败',
      count: run.records.filter((record) => record.status === 'failed').length,
    },
  ]
  const buildReturnPath = (recordId: string) => {
    const params = new URLSearchParams({
      status,
      page: String(safePage),
      pageSize: String(pageSize),
      focusRecord: recordId,
    })
    if (returnTo) params.set('returnTo', returnTo)
    return `/qc/scheduled-runs/${encodeURIComponent(run.id)}?${params.toString()}`
  }

  const retryFailed = () => {
    if (!canOperate || run.status === 'cancelled') return
    const retryCount = run.records.filter(
      (record) => record.status === 'failed',
    ).length
    setRetrying(true)
    dataService
      .retryScheduledRun(run.id)
      .then((next) => {
        setRun(next)
        push(`已重新提交 ${retryCount} 份失败病历，当前批次继续运行`)
      })
      .catch((reason) =>
        push(reason instanceof Error ? reason.message : '重试提交失败'),
      )
      .finally(() => setRetrying(false))
  }

  const retryRecord = (recordId: string) => {
    if (!canOperate || run.status === 'cancelled') return
    setRetryingRecordId(recordId)
    dataService
      .retryScheduledRun(run.id, [recordId])
      .then((next) => {
        setRun(next)
        push('已重新提交该失败病历')
      })
      .catch((reason) =>
        push(reason instanceof Error ? reason.message : '重试失败'),
      )
      .finally(() => setRetryingRecordId(''))
  }

  return (
    <div className="page-stack scheduled-run-page">
      <PageHeading
        title={run.runName}
        actions={
          <button
            className="btn"
            type="button"
            onClick={() => navigate(returnTo || '/qc/scheduled-tasks')}
          >
            <ArrowLeft size={14} />
            返回定时质控任务
          </button>
        }
      />

      <section className="panel scheduled-run-summary" data-ann="qc-scheduled-run-summary">
        <div className="scheduled-run-title">
          <div>
            <h2>{run.scheduleName}</h2>
            <p>定时任务名称</p>
          </div>
          <span className={`tag ${scheduledRunStatusTone[run.status]}`}>
            {scheduledRunStatusLabel[run.status]}
          </span>
        </div>
        <div className="scheduled-run-metrics">
          <div>
            <span>运行开始时间</span>
            <strong>{run.startedAt || '—'}</strong>
          </div>
          <div>
            <span>运行结束时间</span>
            <strong>{run.finishedAt || '—'}</strong>
          </div>
          <div>
            <span>耗时</span>
            <strong>{formatRunDuration(run, nowTick)}</strong>
          </div>
          <div>
            <span>平均质控得分</span>
            <strong>{avgScore}</strong>
          </div>
          <div>
            <span>高危问题总数</span>
            <strong>{highTotal}</strong>
          </div>
          <div>
            <span>运行进度</span>
            <strong>
              已处理 {processed} / 计划 {run.totalCount}
            </strong>
          </div>
          <div>
            <span>成功</span>
            <strong className="run-count success">{run.successCount}</strong>
          </div>
          <div>
            <span>失败</span>
            <strong className="run-count failed">{run.failedCount}</strong>
          </div>
        </div>
      </section>

      <section className="panel scheduled-run-panel" data-ann="qc-scheduled-run-records">
        <div className="sub-tabs" data-ann="qc-scheduled-run-status-tabs">
          {statusTabs.map((tab) => (
            <button
              key={tab.key}
              className={`sub-tab ${status === tab.key ? 'active' : ''}`}
              type="button"
              onClick={() => {
                setStatus(tab.key)
                setPage(1)
              }}
            >
              <span>{tab.label}</span>
              <em className="tab-count">{tab.count}</em>
            </button>
          ))}
        </div>
        <div className="filter-row scheduled-run-toolbar" data-ann="qc-scheduled-run-toolbar">
          <label className="search-field">
            <Search size={13} />
            <input
              className="input"
              data-ann="qc-scheduled-run-search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setPage(1)
              }}
              placeholder="搜索患者姓名、流水号"
            />
          </label>
          {status === 'all' || status === 'failed' ? (
            <button
              className="btn sm warning"
              data-ann="qc-scheduled-run-retry-failed"
              type="button"
              disabled={
                !canOperate ||
                run.status === 'cancelled' ||
                run.status === 'queued' ||
                run.status === 'running' ||
                run.failedCount === 0 ||
                retrying
              }
              title={
                !canOperate
                  ? '当前角色仅可查看'
                  : run.status === 'cancelled'
                    ? '已取消批次不可重试'
                    : undefined
              }
              onClick={retryFailed}
            >
              <RotateCcw size={12} />
              {retrying ? '提交中...' : '重试全部失败'}
            </button>
          ) : null}
        </div>
        <div className="data-table-wrap">
          <table className="data-table" data-ann="qc-scheduled-run-record-table">
            <thead>
              <tr>
                <th>流水号</th>
                <th>患者</th>
                <th>科室</th>
                <th>医师</th>
                <th>质控状态</th>
                <th>失败原因</th>
                <th>质控得分</th>
                <th>高危问题数</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {pagedRecords.map((record) => (
                <tr key={record.id} data-row-record-id={record.id}>
                  <td className="strong">{record.lsh}</td>
                  <td>{record.patientName}</td>
                  <td>{record.dept}</td>
                  <td>{record.doctorName}</td>
                  <td>
                    <StatusTag value={scheduledRecordDisplayLabel(record)} />
                  </td>
                  <td>
                    <QcFailureReasonTag record={record} />
                  </td>
                  <td>{record.score ?? '-'}</td>
                  <td>
                    {record.highCount > 0 ? (
                      <span className="tag red">{record.highCount}</span>
                    ) : record.status === 'done' ? (
                      '0'
                    ) : (
                      '-'
                    )}
                  </td>
                  <td className="actions" data-ann="qc-scheduled-run-record-actions">
                    {record.status === 'done' ? (
                      <button
                        className="btn sm"
                        type="button"
                        onClick={() => {
                          const params = new URLSearchParams({
                            context: 'review',
                            task: record.id,
                            returnTo: buildReturnPath(record.id),
                          })
                          navigate(`/qc/records/${record.lsh}?${params.toString()}`)
                        }}
                      >
                        查看
                      </button>
                    ) : record.status === 'failed' &&
                      canOperate &&
                      run.status !== 'cancelled' &&
                      run.status !== 'queued' &&
                      run.status !== 'running' ? (
                      <button
                        className="btn sm warning"
                        type="button"
                        disabled={retryingRecordId === record.id}
                        onClick={() => retryRecord(record.id)}
                      >
                        <RotateCcw size={12} />
                        {retryingRecordId === record.id ? '提交中...' : '重试'}
                      </button>
                    ) : (
                      '-'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <QcTablePagination
          total={records.length}
          page={safePage}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={(nextPageSize) => {
            setPageSize(nextPageSize)
            setPage(1)
          }}
        />
      </section>
    </div>
  )
}

export { RuleLibraryPage as QcRulesPage } from './RuleLibraryPage'

type QcMainTab =
  | 'pending'
  | 'issues'
  | 'rectify'
  | 'archiveReady'
  | 'archived'

function perQcTab<T>(
  initialTab: QcMainTab,
  initialValue: T,
  fallback: T,
): Record<QcMainTab, T> {
  return {
    pending: initialTab === 'pending' ? initialValue : fallback,
    issues: initialTab === 'issues' ? initialValue : fallback,
    rectify: initialTab === 'rectify' ? initialValue : fallback,
    archiveReady: initialTab === 'archiveReady' ? initialValue : fallback,
    archived: initialTab === 'archived' ? initialValue : fallback,
  }
}
type RectifySubTab = 'pending' | 'review'

function qcStatusLabel(status: PatientVisit['qcStatus']) {
  return status === 'done'
    ? '已质控'
    : status === 'queued'
      ? '排队中'
    : status === 'running'
      ? '质控中'
      : status === 'failed'
        ? '质控失败'
        : status === 'cancelled'
          ? '已取消'
          : '未质控'
}

function latestQcTimeLabel(record: PatientVisit) {
  return record.latestQcTime ?? '-'
}

function latestQcTimeLabelWithTask(record: PatientVisit, task?: QcTask) {
  const recordTime = record.latestQcTime ?? ''
  const taskTime = task?.triggerTime ?? ''
  if (recordTime && taskTime) {
    return recordTime >= taskTime ? recordTime : taskTime
  }
  return recordTime || taskTime || '-'
}

function roundStatusLabel(status: RectificationMessage['status']) {
  return status
}

function roundQcStatusLabel(status?: RectificationMessage['qcStatus']) {
  if (status === 'queued') return '排队中'
  if (status === 'running') return '质控中'
  if (status === 'failed') return '质控失败'
  return '已完成'
}

function latestRounds(messages: RectificationMessage[]) {
  const byLsh = new Map<string, RectificationMessage>()
  messages
    .slice()
    .sort((a, b) => b.roundNo - a.roundNo || b.feedbackTime.localeCompare(a.feedbackTime))
    .forEach((message) => {
      if (!byLsh.has(message.lsh)) byLsh.set(message.lsh, message)
    })
  return Array.from(byLsh.values())
}

function isActiveRound(message?: RectificationMessage) {
  return Boolean(
    message &&
      ['待整改', '已整改待确认'].includes(message.status),
  )
}

function QcTablePagination({
  total,
  page,
  pageSize,
  selectedCount,
  onPageChange,
  onPageSizeChange,
}: {
  total: number
  page: number
  pageSize: number
  selectedCount?: number
  onPageChange: (page: number) => void
  onPageSizeChange: (pageSize: number) => void
}) {
  return (
    <TablePagination
      total={total}
      page={page}
      pageSize={pageSize}
      selectedCount={selectedCount}
      onPageChange={onPageChange}
      onPageSizeChange={onPageSizeChange}
    />
  )
}

function QcEvidencePanel({
  issue,
  rule,
  documents,
  onClose,
}: {
  issue: QcIssue | null
  rule?: QcRule
  documents?: DocumentNode[]
  onClose: () => void
}) {
  return (
    <Drawer open={Boolean(issue)} title="问题依据" onClose={onClose}>
      {issue ? (
        <div className="evidence-drawer">
          <div className="evidence-head">
            <span
              className={`tag ${
                issue.severity === 'high' ? 'red' : 'orange'
              }`}
            >
              {issue.severity === 'high' ? '高危' : '需复核'}
            </span>
            <strong>{rule?.dimension ?? issue.title}</strong>
            <span>
              <em>问题位置</em>
              {getIssueTargetText(issue, documents)}
            </span>
          </div>
          <EvidenceList items={issue.evidence} fallbackDocName={issue.docName} />
        </div>
      ) : null}
    </Drawer>
  )
}

export function QcRecordsPage({ type }: { type: 'outpatient' | 'inpatient' }) {
  const [searchParams] = useSearchParams()
  const rawTab = searchParams.get('tab')
  const tab = normalizeQcQueue(rawTab) as QcMainTab
  const activeTab: QcMainTab =
    searchParams.get('view') === 'issues' || rawTab === 'issues'
      ? 'issues'
      : tab
  return <QcQueuePage key={`${type}:${activeTab}`} type={type} activeTab={activeTab} />
}

function QcQueuePage({
  type,
  activeTab,
}: {
  type: 'outpatient' | 'inpatient'
  activeTab: QcMainTab
}) {
  const { can, session } = useAuth()
  const { push } = useToast()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const queueKey = session
    ? queueStateKey(session.user.id, `qc:${type}`, activeTab)
    : ''
  const savedQueue = queueKey ? readQueueState(queueKey) : undefined
  const savedParams = savedQueue?.params ?? {}
  const initialParam = (name: string, fallback = '') =>
    searchParams.get(name) ?? savedParams[name] ?? fallback
  const canOperate = can(
    type === 'outpatient' ? 'qc.outpatient.operate' : 'qc.inpatient.operate',
  )
  const [records, setRecords] = useState<PatientVisit[]>([])
  const [issues, setIssues] = useState<QcIssue[]>([])
  const [messages, setMessages] = useState<RectificationMessage[]>([])
  const [managementTasks, setManagementTasks] = useState<QcTask[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const initialRectifySub = initialParam('sub', 'review')
  const [rectifySub, setRectifySub] = useState<RectifySubTab>(
    initialRectifySub === 'pending' ? 'pending' : 'review',
  )
  const [rectifyQcFilter, setRectifyQcFilter] = useState(
    initialParam('rectifyQc', 'all'),
  )
  const [searchByTab, setSearchByTab] = useState(() =>
    perQcTab(activeTab, initialParam('q'), ''),
  )
  const [deptByTab, setDeptByTab] = useState(() =>
    perQcTab(activeTab, initialParam('dept', 'all'), 'all'),
  )
  const [doctorByTab, setDoctorByTab] = useState(() =>
    perQcTab(activeTab, initialParam('doctor', 'all'), 'all'),
  )
  const [qcFilter, setQcFilter] = useState(initialParam('qc', 'all'))
  const focusLsh = searchParams.get('focusLsh') ?? ''
  const [submitDateFrom, setSubmitDateFrom] = useState(
    initialParam('submitFrom'),
  )
  const [submitDateTo, setSubmitDateTo] = useState(initialParam('submitTo'))
  const [scoreMin, setScoreMin] = useState(initialParam('scoreMin'))
  const [scoreMax, setScoreMax] = useState(initialParam('scoreMax'))
  const [archiveSort, setArchiveSort] = useState<'submitTime' | 'highDesc'>(
    initialParam('archiveSort', 'submitTime') === 'highDesc'
      ? 'highDesc'
      : 'submitTime',
  )
  const [issueSeverity, setIssueSeverity] = useState(
    initialParam('severity', 'all'),
  )
  const [issueSubmitFrom, setIssueSubmitFrom] = useState(
    initialParam('issueSubmitFrom'),
  )
  const [issueSubmitTo, setIssueSubmitTo] = useState(
    initialParam('issueSubmitTo'),
  )
  const [archiveDateFrom, setArchiveDateFrom] = useState(
    initialParam('archiveFrom'),
  )
  const [archiveDateTo, setArchiveDateTo] = useState(
    initialParam('archiveTo'),
  )
  const [archiveScoreMin, setArchiveScoreMin] = useState(
    initialParam('archiveScoreMin'),
  )
  const [archiveScoreMax, setArchiveScoreMax] = useState(
    initialParam('archiveScoreMax'),
  )
  const [selected, setSelected] = useState<string[]>([])
  const [batchMode, setBatchMode] = useState<'qc' | 'archive' | null>(null)
  const [qcConfirmOpen, setQcConfirmOpen] = useState(false)
  const [cancelQcTarget, setCancelQcTarget] = useState<PatientVisit | null>(
    null,
  )
  const [cancellingQc, setCancellingQc] = useState(false)
  const [archiveTargets, setArchiveTargets] = useState<PatientVisit[]>([])
  const [evidenceIssue, setEvidenceIssue] = useState<QcIssue | null>(null)
  const [recordPage, setRecordPage] = useState(
    Number(initialParam('page', '1')) || 1,
  )
  const focusHandledRef = useRef('')
  const focusResetRef = useRef('')
  const [issuePage, setIssuePage] = useState(
    Number(initialParam('issuePage', '1')) || 1,
  )
  const [rectifyPage, setRectifyPage] = useState(
    Number(initialParam('rectifyPage', '1')) || 1,
  )
  const [archiveReadyPage, setArchivePage] = useState(
    Number(initialParam('archiveReadyPage', '1')) || 1,
  )
  const [archivedPage, setArchivedPage] = useState(
    Number(initialParam('archivedPage', '1')) || 1,
  )
  const [pageSizeByTab, setPageSizeByTab] = useState(() =>
    perQcTab(activeTab, Number(initialParam('pageSize')) || 20, 20),
  )
  const pageSize = pageSizeByTab[activeTab]
  const setPageForTab = (tab: QcMainTab, page: number) => {
    if (tab === 'pending') setRecordPage(page)
    else if (tab === 'issues') setIssuePage(page)
    else if (tab === 'rectify') setRectifyPage(page)
    else if (tab === 'archiveReady') setArchivePage(page)
    else setArchivedPage(page)
  }
  const search = searchByTab[activeTab]
  const deptFilter = deptByTab[activeTab]
  const doctorFilter = doctorByTab[activeTab]
  const setSearch = (value: string) => {
    setSearchByTab((current) => ({ ...current, [activeTab]: value }))
    setPageForTab(activeTab, 1)
  }
  const setDeptFilter = (value: string) => {
    setDeptByTab((current) => ({ ...current, [activeTab]: value }))
    setDoctorByTab((current) => ({ ...current, [activeTab]: 'all' }))
    setPageForTab(activeTab, 1)
  }
  const setDoctorFilter = (value: string) => {
    setDoctorByTab((current) => ({ ...current, [activeTab]: value }))
    setPageForTab(activeTab, 1)
  }
  const setPageSize = (value: number) => {
    setPageSizeByTab((current) => ({ ...current, [activeTab]: value }))
    setPageForTab(activeTab, 1)
  }
  const panelRef = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!queueKey) return
    writeQueueState(queueKey, {
      params: {
        q: search,
        dept: deptFilter,
        doctor: doctorFilter,
        qc: qcFilter,
        submitFrom: submitDateFrom,
        submitTo: submitDateTo,
        scoreMin,
        scoreMax,
        archiveSort,
        severity: issueSeverity,
        issueSubmitFrom,
        issueSubmitTo,
        archiveFrom: archiveDateFrom,
        archiveTo: archiveDateTo,
        archiveScoreMin,
        archiveScoreMax,
        rectifyQc: rectifyQcFilter,
        page: String(recordPage),
        issuePage: String(issuePage),
        rectifyPage: String(rectifyPage),
        archiveReadyPage: String(archiveReadyPage),
        archivedPage: String(archivedPage),
        pageSize: String(pageSize),
        sub: rectifySub,
      },
    })
  }, [
    queueKey,
    search,
    deptFilter,
    doctorFilter,
    qcFilter,
    submitDateFrom,
    submitDateTo,
    scoreMin,
    scoreMax,
    archiveSort,
    issueSeverity,
    issueSubmitFrom,
    issueSubmitTo,
    archiveDateFrom,
    archiveDateTo,
    archiveScoreMin,
    archiveScoreMax,
    rectifyQcFilter,
    recordPage,
    issuePage,
    rectifyPage,
    archiveReadyPage,
    archivedPage,
    pageSize,
    rectifySub,
  ])

  useEffect(() => {
    if (loading) return
    const top = savedQueue?.scrollTop ?? 0
    if (!top) return
    requestAnimationFrame(() => {
      const wrap = panelRef.current?.querySelector(
        '.data-table-wrap',
      ) as HTMLElement | null
      wrap?.scrollTo({ top, behavior: 'auto' })
    })
  }, [loading, savedQueue?.scrollTop])

  useEffect(() => {
    if (!queueKey) return
    return () => {
      const wrap = panelRef.current?.querySelector(
        '.data-table-wrap',
      ) as HTMLElement | null
      writeQueueScroll(queueKey, wrap?.scrollTop ?? 0)
    }
  }, [queueKey])

  const load = (silent = false) => {
    if (!silent) {
      setLoading(true)
      setError('')
    }
    Promise.all([
      dataService.listQcRecords(type),
      dataService.listAllIssues(),
      dataService.listMessages(),
      dataService.listManagementTasks(),
    ])
      .then(([nextRecords, nextIssues, nextMessages, nextTasks]) => {
        setRecords(nextRecords)
        setIssues(nextIssues)
        setMessages(nextMessages)
        setManagementTasks(nextTasks)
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
  }, [type])
  useEffect(() => {
    const refresh = () => load(true)
    window.addEventListener('qc:patients-changed', refresh)
    return () => window.removeEventListener('qc:patients-changed', refresh)
  }, [type])

  const scopedLsh = useMemo(() => new Set(records.map((record) => record.lsh)), [records])
  const latestTaskByLsh = useMemo(() => {
    const map = new Map<string, QcTask>()
    managementTasks
      .slice()
      .sort((a, b) => b.triggerTime.localeCompare(a.triggerTime))
      .forEach((task) => {
        if (!map.has(task.lsh)) map.set(task.lsh, task)
      })
    return map
  }, [managementTasks])
  const scopedIssues = useMemo(
    () => issues.filter((issue) => scopedLsh.has(issue.lsh)),
    [issues, scopedLsh],
  )
  const scopedMessages = useMemo(
    () => messages.filter((message) => scopedLsh.has(message.lsh)),
    [messages, scopedLsh],
  )
  const latestByLsh = useMemo(() => {
    const map = new Map<string, RectificationMessage>()
    latestRounds(scopedMessages).forEach((message) => map.set(message.lsh, message))
    return map
  }, [scopedMessages])
  const departments = useMemo(
    () => Array.from(new Set(records.map((record) => record.dept))).sort(),
    [records],
  )
  const doctorOptions = useMemo(() => {
    const byKey = new Map<
      string,
      { key: string; name: string; dept: string }
    >()
    records.forEach((record) => {
      if (deptFilter !== 'all' && record.dept !== deptFilter) return
      const key = `${record.dept}\u0001${record.doctorName}`
      if (!byKey.has(key)) {
        byKey.set(key, {
          key,
          name: record.doctorName,
          dept: record.dept,
        })
      }
    })
    return Array.from(byKey.values()).sort(
      (a, b) =>
        a.dept.localeCompare(b.dept, 'zh-CN') ||
        a.name.localeCompare(b.name, 'zh-CN'),
    )
  }, [records, deptFilter])
  const doctorGroups = useMemo(() => {
    const groups = new Map<string, typeof doctorOptions>()
    doctorOptions.forEach((item) => {
      const current = groups.get(item.dept) ?? []
      current.push(item)
      groups.set(item.dept, current)
    })
    return Array.from(groups.entries()).sort(([a], [b]) =>
      a.localeCompare(b, 'zh-CN'),
    )
  }, [doctorOptions])
  const keyword = search.trim().toLowerCase()
  const matchesKeywordAndDept = (record: PatientVisit) =>
    (!keyword ||
      record.name.toLowerCase().includes(keyword) ||
      record.lsh.toLowerCase().includes(keyword)) &&
    (deptFilter === 'all' || record.dept === deptFilter) &&
    (doctorFilter === 'all' ||
      doctorFilter === `${record.dept}\u0001${record.doctorName}`)
  const matchesDateRange = (value: string | undefined, from: string, to: string) => {
    if (!from && !to) return true
    const date = value?.slice(0, 10) ?? ''
    return Boolean(date) && (!from || date >= from) && (!to || date <= to)
  }
  const matchesSubmitDate = (record: PatientVisit) => {
    return matchesDateRange(record.submitTime, submitDateFrom, submitDateTo)
  }
  const matchesScore = (record: PatientVisit) => {
    if (!scoreMin && !scoreMax) return true
    if (record.score == null) return false
    return (
      (!scoreMin || record.score >= Number(scoreMin)) &&
      (!scoreMax || record.score <= Number(scoreMax))
    )
  }
  const matchesPendingBase = (record: PatientVisit) =>
    matchesKeywordAndDept(record) && matchesSubmitDate(record)
  const sortBySubmitTimeDesc = (items: PatientVisit[]) =>
    items.slice().sort(
      (a, b) =>
        (b.submitTime ?? '').localeCompare(a.submitTime ?? '') ||
        b.visitTime.localeCompare(a.visitTime),
    )
  const activeLsh = useMemo(
    () =>
      new Set(
        Array.from(latestByLsh.values())
          .filter((message) => isActiveRound(message))
          .map((message) => message.lsh),
      ),
    [latestByLsh],
  )
  const archiveReadyLsh = useMemo(
    () =>
      new Set(
        Array.from(latestByLsh.values())
          .filter((message) => message.status === '确认通过')
          .map((message) => message.lsh),
      ),
    [latestByLsh],
  )
  const workbenchRecords = useMemo(
    () =>
      sortBySubmitTimeDesc(
        records.filter(
          (record) =>
            matchesPendingBase(record) &&
            record.archiveStatus !== 'archived' &&
            !activeLsh.has(record.lsh),
        ),
      ),
    [
      records,
      search,
      deptFilter,
      doctorFilter,
      submitDateFrom,
      submitDateTo,
      scoreMin,
      scoreMax,
      activeLsh,
    ],
  )
  const pendingRecords = useMemo(
    () =>
      workbenchRecords.filter(
        (record) =>
          record.qcStatus !== 'done' &&
          (qcFilter === 'all' || record.qcStatus === qcFilter),
      ),
    [workbenchRecords, qcFilter],
  )
  const archiveReadyRecords = useMemo(
    () => {
      const filtered = workbenchRecords.filter(
        (record) => record.qcStatus === 'done' && matchesScore(record),
      )
      if (archiveSort === 'highDesc') {
        return filtered.slice().sort(
          (a, b) =>
            b.highCount - a.highCount ||
            (b.submitTime ?? '').localeCompare(a.submitTime ?? '') ||
            b.visitTime.localeCompare(a.visitTime),
        )
      }
      return filtered
    },
    [workbenchRecords, scoreMin, scoreMax, archiveSort],
  )
  const issueRows = useMemo(
    () =>
      scopedIssues
        .filter((issue) => {
          const record = records.find((item) => item.lsh === issue.lsh)
          return Boolean(
            record &&
              matchesKeywordAndDept(record) &&
              matchesDateRange(record.submitTime, issueSubmitFrom, issueSubmitTo) &&
              (issueSeverity === 'all' || issue.severity === issueSeverity) &&
              record.qcStatus === 'done' &&
              record.archiveStatus !== 'archived' &&
              !activeLsh.has(record.lsh) &&
              !archiveReadyLsh.has(record.lsh) &&
              issue.status === 'open',
          )
        })
        .sort((a, b) => {
          const level = Number(b.severity === 'high') - Number(a.severity === 'high')
          if (level !== 0) return level
          const aTime =
            records.find((record) => record.lsh === a.lsh)?.submitTime ?? ''
          const bTime =
            records.find((record) => record.lsh === b.lsh)?.submitTime ?? ''
          return bTime.localeCompare(aTime)
        }),
    [
      scopedIssues,
      records,
      search,
      deptFilter,
      doctorFilter,
      issueSubmitFrom,
      issueSubmitTo,
      issueSeverity,
      activeLsh,
      archiveReadyLsh,
    ],
  )
  const rectifyRows = useMemo(
    () => {
      return Array.from(latestByLsh.values())
        .filter((message) => {
          const record = records.find((item) => item.lsh === message.lsh)
          return Boolean(
            record &&
              matchesKeywordAndDept(record) &&
              (rectifyQcFilter === 'all' ||
                (message.qcStatus ?? 'done') === rectifyQcFilter),
          )
        })
        .filter((message) =>
          rectifySub === 'pending'
            ? message.status === '待整改'
            : message.status === '已整改待确认',
        )
        .sort((a, b) =>
          b.feedbackTime.localeCompare(a.feedbackTime),
        )
    },
    [
      latestByLsh,
      records,
      search,
      deptFilter,
      doctorFilter,
      rectifySub,
      rectifyQcFilter,
    ],
  )
  const archivedRecords = useMemo(
    () =>
      records
        .filter(
          (record) =>
            matchesKeywordAndDept(record) &&
            matchesDateRange(record.archiveTime, archiveDateFrom, archiveDateTo) &&
            (() => {
              if (!archiveScoreMin && !archiveScoreMax) return true
              if (record.score == null) return false
              return (
                (!archiveScoreMin || record.score >= Number(archiveScoreMin)) &&
                (!archiveScoreMax || record.score <= Number(archiveScoreMax))
              )
            })() &&
            record.archiveStatus === 'archived',
        )
        .sort((a, b) => (b.archiveTime ?? '').localeCompare(a.archiveTime ?? '')),
    [
      records,
      search,
      deptFilter,
      doctorFilter,
      archiveDateFrom,
      archiveDateTo,
      archiveScoreMin,
      archiveScoreMax,
    ],
  )

  useEffect(() => {
    setPageForTab(activeTab, 1)
  }, [
    qcFilter,
    submitDateFrom,
    submitDateTo,
    scoreMin,
    scoreMax,
    archiveSort,
    issueSubmitFrom,
    issueSubmitTo,
    issueSeverity,
    archiveDateFrom,
    archiveDateTo,
    archiveScoreMin,
    archiveScoreMax,
    rectifySub,
    rectifyQcFilter,
    type,
  ])

  useEffect(() => {
    setSelected([])
    setBatchMode(null)
  }, [
    activeTab,
    search,
    deptFilter,
    doctorFilter,
    qcFilter,
    submitDateFrom,
    submitDateTo,
    scoreMin,
    scoreMax,
    type,
  ])

  useEffect(() => {
    if (batchMode === null) return
    setSelected((current) => {
      const next = current.filter((lsh) => {
        const record = records.find((item) => item.lsh === lsh)
        if (!record) return false
        return batchMode === 'qc'
          ? canRerunManagementQc(record, latestByLsh.get(record.lsh))
          : canArchiveManagementRecord(record, latestByLsh.get(record.lsh))
      })
      return next.length === current.length ? current : next
    })
  }, [batchMode, records, latestByLsh])

  const pagedPending = pendingRecords.slice((recordPage - 1) * pageSize, recordPage * pageSize)
  const pagedIssues = issueRows.slice((issuePage - 1) * pageSize, issuePage * pageSize)
  const pagedRectify = rectifyRows.slice((rectifyPage - 1) * pageSize, rectifyPage * pageSize)
  const pagedArchiveReady = archiveReadyRecords.slice(
    (archiveReadyPage - 1) * pageSize,
    archiveReadyPage * pageSize,
  )
  const pagedArchived = archivedRecords.slice(
    (archivedPage - 1) * pageSize,
    archivedPage * pageSize,
  )

  useEffect(() => {
    if (!focusLsh || loading) return
    const rows =
      activeTab === 'pending'
        ? pendingRecords
        : activeTab === 'issues'
          ? issueRows
          : activeTab === 'rectify'
            ? rectifyRows
            : activeTab === 'archiveReady'
              ? archiveReadyRecords
              : archivedRecords
    const targetIndex = rows.findIndex((row) => row.lsh === focusLsh)
    if (targetIndex < 0) {
      const targetInQueue =
        activeTab === 'pending'
          ? records.some(
              (record) =>
                record.lsh === focusLsh &&
                record.archiveStatus !== 'archived' &&
                record.qcStatus !== 'done' &&
                !activeLsh.has(record.lsh),
            )
          : activeTab === 'issues'
            ? scopedIssues.some(
                (issue) => issue.lsh === focusLsh && issue.status === 'open',
              )
            : activeTab === 'rectify'
              ? (() => {
                  const message = latestByLsh.get(focusLsh)
                  return Boolean(
                    message &&
                      (rectifySub === 'pending'
                        ? message.status === '待整改'
                        : message.status === '已整改待确认'),
                  )
                })()
              : activeTab === 'archiveReady'
                ? records.some(
                    (record) =>
                      record.lsh === focusLsh &&
                      record.archiveStatus !== 'archived' &&
                      record.qcStatus === 'done' &&
                      !activeLsh.has(record.lsh),
                  )
                : records.some(
                    (record) =>
                      record.lsh === focusLsh &&
                      record.archiveStatus === 'archived',
                  )
      const resetKey = `${activeTab}:${focusLsh}`
      if (!targetInQueue || focusResetRef.current === resetKey) return
      focusResetRef.current = resetKey
      setSearch('')
      setDeptFilter('all')
      if (activeTab === 'pending') {
        setQcFilter('all')
        setSubmitDateFrom('')
        setSubmitDateTo('')
        setScoreMin('')
        setScoreMax('')
      } else if (activeTab === 'issues') {
        setIssueSeverity('all')
        setIssueSubmitFrom('')
        setIssueSubmitTo('')
      } else if (activeTab === 'rectify') {
        setRectifyQcFilter('all')
      } else if (activeTab === 'archiveReady') {
        setScoreMin('')
        setScoreMax('')
        setArchiveSort('submitTime')
      } else if (activeTab === 'archived') {
        setArchiveDateFrom('')
        setArchiveDateTo('')
        setArchiveScoreMin('')
        setArchiveScoreMax('')
      }
      return
    }
    const targetPage = Math.floor(targetIndex / pageSize) + 1
    const currentPage =
      activeTab === 'pending'
        ? recordPage
        : activeTab === 'issues'
          ? issuePage
          : activeTab === 'rectify'
            ? rectifyPage
            : activeTab === 'archiveReady'
              ? archiveReadyPage
              : archivedPage
    if (currentPage !== targetPage) {
      setPageForTab(activeTab, targetPage)
      return
    }
    const focusKey = `${focusLsh}:${activeTab}:${currentPage}`
    if (focusHandledRef.current === focusKey) return
    const timer = window.setTimeout(() => {
      const row = document.querySelector(`[data-row-lsh="${focusLsh}"]`)
      row?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      if (row) focusHandledRef.current = focusKey
    }, 80)
    return () => window.clearTimeout(timer)
  }, [
    focusLsh,
    activeTab,
    loading,
    pendingRecords,
    issueRows,
    rectifyRows,
    archiveReadyRecords,
    archivedRecords,
    pageSize,
    recordPage,
    issuePage,
    rectifyPage,
    archiveReadyPage,
    archivedPage,
    records,
    activeLsh,
    latestByLsh,
    scopedIssues,
    rectifySub,
  ])

  const toggle = (lsh: string) =>
    setSelected((current) =>
      current.includes(lsh) ? current.filter((item) => item !== lsh) : [...current, lsh],
    )

  const buildReturnPath = () => {
    const params = new URLSearchParams({
      tab: activeTab === 'issues' ? 'archiveReady' : activeTab,
      sub: rectifySub,
      q: search,
      dept: deptFilter,
      doctor: doctorFilter,
      qc: qcFilter,
      submitFrom: submitDateFrom,
      submitTo: submitDateTo,
      scoreMin,
      scoreMax,
      archiveSort,
      severity: issueSeverity,
      issueSubmitFrom,
      issueSubmitTo,
      archiveFrom: archiveDateFrom,
      archiveTo: archiveDateTo,
      archiveScoreMin,
      archiveScoreMax,
      rectifyQc: rectifyQcFilter,
      page: String(recordPage),
      issuePage: String(issuePage),
      rectifyPage: String(rectifyPage),
      archiveReadyPage: String(archiveReadyPage),
      archivedPage: String(archivedPage),
      pageSize: String(pageSize),
    })
    if (activeTab === 'issues') params.set('view', 'issues')
    return `/qc/${type}?${params.toString()}`
  }

  const openRecord = (
    lsh: string,
    context: 'view' | 'rectification' | 'review',
    extra: Record<string, string> = {},
  ) => {
    const params = new URLSearchParams({
      context,
      returnTo: buildReturnPath(),
      ...extra,
    })
    void dataService.prefetchRecordContext(lsh)
    navigate(`/qc/records/${lsh}?${params.toString()}`)
  }

  const cancelSingleQc = async () => {
    if (!canOperate || !cancelQcTarget) return
    setCancellingQc(true)
    try {
      const next = await dataService.cancelQc(cancelQcTarget.lsh)
      setRecords((current) =>
        current.map((record) =>
          record.lsh === next.lsh ? { ...record, ...next } : record,
        ),
      )
      setCancelQcTarget(null)
    } catch (reason) {
      push(reason instanceof Error ? reason.message : '取消失败')
    } finally {
      setCancellingQc(false)
    }
  }

  const retrySingleQc = async (record: PatientVisit) => {
    if (!canOperate) return
    try {
      const task = latestTaskByLsh.get(record.lsh)
      if (task && canRetryQcTask(task)) {
        await dataService.updateQcTaskStatus(task.id, 'queued')
      } else {
        await dataService.triggerManagementQcBatch([record.lsh])
      }
      load(true)
    } catch (reason) {
      push(reason instanceof Error ? reason.message : '重试失败')
    }
  }

  const retryFailedTasks = async () => {
    if (!canOperate) return
    const failed = pendingRecords.filter(
      (record) => record.qcStatus === 'failed',
    )
    if (failed.length === 0) {
      push('当前列表中没有可重试的失败病历')
      return
    }
    try {
      let retried = 0
      for (const record of failed) {
        const task = latestTaskByLsh.get(record.lsh)
        if (task && canRetryQcTask(task)) {
          await dataService.updateQcTaskStatus(task.id, 'queued')
          retried += 1
        }
      }
      if (retried < failed.length) {
        await dataService.triggerManagementQcBatch(
          failed
            .filter((record) => {
              const task = latestTaskByLsh.get(record.lsh)
              return !task || !canRetryQcTask(task)
            })
            .map((record) => record.lsh),
        )
        retried = failed.length
      }
      load(true)
    } catch (reason) {
      push(reason instanceof Error ? reason.message : '重试失败')
    }
  }

  const runQc = async () => {
    if (!canOperate) return
    const targets = records.filter(
      (record) =>
        selected.includes(record.lsh) &&
        canRerunManagementQc(record, latestByLsh.get(record.lsh)),
    )
    setQcConfirmOpen(false)
    try {
      await dataService.triggerManagementQcBatch(targets.map((record) => record.lsh))
      push(`已发起 ${targets.length} 份智能质控`)
      setSelected([])
      setBatchMode(null)
      load(true)
    } catch (reason) {
      push(reason instanceof Error ? reason.message : '智能质控发起失败')
    }
  }

  const confirmSelectedPass = async () => {
    if (!canOperate || !archiveTargets.length) return
    try {
      for (const record of archiveTargets) {
        await dataService.confirmPass(record.lsh)
      }
      push(`已确认通过 ${archiveTargets.length} 份病历`)
      setArchiveTargets([])
      setSelected([])
      setBatchMode(null)
      load(true)
    } catch (reason) {
      push(reason instanceof Error ? reason.message : '确认通过失败')
    }
  }

  if (loading) return <LoadingState label="正在加载质控病历" />
  if (error) return <ErrorState description={error} onRetry={load} />

  const doctorLabel = type === 'outpatient' ? '接诊医师' : '经治医师'
  const visitTimeLabel = type === 'outpatient' ? '接诊时间' : '入院时间'
  const selectedRecords = records.filter((record) => selected.includes(record.lsh))
  const qcEligibleRecords = selectedRecords.filter((record) =>
    canRerunManagementQc(record, latestByLsh.get(record.lsh)),
  )
  const confirmEligibleRecords = selectedRecords.filter(
    (record) =>
      canArchiveManagementRecord(record, latestByLsh.get(record.lsh)),
  )
  const canSelectForBatch = (record: PatientVisit) => {
    if (batchMode === null) return false
    return batchMode === 'qc'
      ? canRerunManagementQc(record, latestByLsh.get(record.lsh))
      : true
  }
  const batchHint =
    batchMode === null
      ? '请选择批量操作后，再勾选符合条件的病历。'
      : activeTab === 'pending'
        ? '排队中和质控中不可选'
        : ''
  const rectifyMessages = Array.from(latestByLsh.values())
  const rectifyTotalCount = rectifyMessages.filter((message) =>
    ['待整改', '已整改待确认'].includes(message.status),
  ).length
  const rectifyReviewCount = rectifyMessages.filter(
    (message) => message.status === '已整改待确认',
  ).length
  const rectifyPendingCount = rectifyTotalCount - rectifyReviewCount
  return (
    <div className="page-stack qc-records-page">
      <section
        className="panel qc-records-panel"
        ref={panelRef}
        onScrollCapture={(event) => {
          const target = event.target as HTMLElement
          if (
            queueKey &&
            target.classList.contains('data-table-wrap')
          ) {
            writeQueueScroll(queueKey, target.scrollTop)
          }
        }}
      >

        <div className="filter-row" data-ann="qc-record-filters">
          <div className="search-field">
            <Search size={15} />
            <input
              className="input"
              data-ann="qc-record-search"
              placeholder="患者姓名 / 流水号"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <select className="select" value={deptFilter} onChange={(event) => setDeptFilter(event.target.value)}>
            <option value="all">全部科室</option>
            {departments.map((dept) => (
              <option key={dept} value={dept}>{dept}</option>
            ))}
          </select>
          <select
            className="select"
            value={doctorFilter}
            onChange={(event) => setDoctorFilter(event.target.value)}
            aria-label="医生"
          >
            <option value="all">全部医生</option>
            {deptFilter === 'all'
              ? doctorGroups.map(([groupDept, items]) => (
                  <optgroup key={groupDept} label={groupDept}>
                    {items.map((item) => (
                      <option key={item.key} value={item.key}>
                        {item.name}
                      </option>
                    ))}
                  </optgroup>
                ))
              : doctorOptions.map((item) => (
                  <option key={item.key} value={item.key}>
                    {item.name}
                  </option>
                ))}
          </select>
          {activeTab === 'pending' ? (
            <>
              <select
                className="select"
                value={qcFilter}
                onChange={(event) => setQcFilter(event.target.value)}
                aria-label="质控状态"
              >
                <option value="all">全部状态</option>
                <option value="not_run">未质控</option>
                <option value="queued">排队中</option>
                <option value="running">质控中</option>
                <option value="failed">质控失败</option>
                <option value="cancelled">已取消</option>
              </select>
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
              <button
                className="btn filter-reset"
                type="button"
                onClick={() => {
                  setSearch('')
                  setDeptFilter('all')
                  setQcFilter('all')
                  setSubmitDateFrom('')
                  setSubmitDateTo('')
                }}
              >
                重置
              </button>
            </>
          ) : activeTab === 'issues' ? (
            <>
              <select
                className="select"
                value={issueSeverity}
                onChange={(event) => setIssueSeverity(event.target.value)}
                aria-label="问题级别"
              >
                <option value="all">全部问题级别</option>
                <option value="high">高危</option>
                <option value="review">需复核</option>
              </select>
              <div className="filter-date-range">
                <span>提交时间</span>
                <input
                  className="input"
                  type="date"
                  aria-label="问题提交时间起"
                  title="按病历提交时间筛选"
                  value={issueSubmitFrom}
                  onChange={(event) => setIssueSubmitFrom(event.target.value)}
                />
                <span>至</span>
                <input
                  className="input"
                  type="date"
                  aria-label="问题提交时间止"
                  title="按病历提交时间筛选"
                  value={issueSubmitTo}
                  onChange={(event) => setIssueSubmitTo(event.target.value)}
                />
              </div>
              <button
                className="btn filter-reset"
                type="button"
                onClick={() => {
                  setSearch('')
                  setDeptFilter('all')
                  setIssueSeverity('all')
                  setIssueSubmitFrom('')
                  setIssueSubmitTo('')
                }}
              >
                重置
              </button>
            </>
          ) : activeTab === 'rectify' ? (
            <>
              <select
                className="select"
                value={rectifyQcFilter}
                onChange={(event) => {
                  setRectifyQcFilter(event.target.value)
                  setRectifyPage(1)
                }}
                aria-label="质控状态"
              >
                <option value="all">全部状态</option>
                <option value="queued">排队中</option>
                <option value="running">质控中</option>
                <option value="done">已完成</option>
                <option value="failed">质控失败</option>
              </select>
              <button
                className="btn filter-reset"
                type="button"
                onClick={() => {
                  setSearch('')
                  setDeptFilter('all')
                  setRectifyQcFilter('all')
                }}
              >
                重置
              </button>
            </>
          ) : activeTab === 'archiveReady' ? (
            <>
              <div className="filter-score-range">
                <span>得分</span>
                <input
                  className="input"
                  type="number"
                  min="0"
                  max="100"
                  placeholder="最低"
                  aria-label="待通过确认最低得分"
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
                  aria-label="待通过确认最高得分"
                  value={scoreMax}
                  onChange={(event) => setScoreMax(event.target.value)}
                />
              </div>
              <select
                className="select"
                value={archiveSort}
                onChange={(event) =>
                  setArchiveSort(
                    event.target.value === 'highDesc'
                      ? 'highDesc'
                      : 'submitTime',
                  )
                }
                aria-label="排序方式"
              >
                <option value="submitTime">按提交时间（最新在前）</option>
                <option value="highDesc">按高危问题数（多在前）</option>
              </select>
              <button
                className="btn filter-reset"
                type="button"
                onClick={() => {
                  setSearch('')
                  setDeptFilter('all')
                  setScoreMin('')
                  setScoreMax('')
                  setArchiveSort('submitTime')
                }}
              >
                重置
              </button>
              <button
                className="btn sm danger"
                type="button"
                onClick={() =>
                  navigate(
                    qcQueuePath(type, 'archiveReady', { view: 'issues' }),
                  )
                }
              >
                问题明细
              </button>
            </>
          ) : activeTab === 'archived' ? (
            <>
              <div className="filter-date-range">
                <span>通过时间</span>
                <input
                  className="input"
                  type="date"
                  aria-label="通过时间起"
                  title="按通过时间筛选"
                  value={archiveDateFrom}
                  onChange={(event) => setArchiveDateFrom(event.target.value)}
                />
                <span>至</span>
                <input
                  className="input"
                  type="date"
                  aria-label="通过时间止"
                  title="按通过时间筛选"
                  value={archiveDateTo}
                  onChange={(event) => setArchiveDateTo(event.target.value)}
                />
              </div>
              <div className="filter-score-range">
                <span>得分</span>
                <input
                  className="input"
                  type="number"
                  min="0"
                  max="100"
                  placeholder="最低"
                  aria-label="已通过最低得分"
                  value={archiveScoreMin}
                  onChange={(event) => setArchiveScoreMin(event.target.value)}
                />
                <span>至</span>
                <input
                  className="input"
                  type="number"
                  min="0"
                  max="100"
                  placeholder="最高"
                  aria-label="已通过最高得分"
                  value={archiveScoreMax}
                  onChange={(event) => setArchiveScoreMax(event.target.value)}
                />
              </div>
              <button
                className="btn filter-reset"
                type="button"
                onClick={() => {
                  setSearch('')
                  setDeptFilter('all')
                  setArchiveDateFrom('')
                  setArchiveDateTo('')
                  setArchiveScoreMin('')
                  setArchiveScoreMax('')
                }}
              >
                重置
              </button>
            </>
          ) : null}
        </div>

        {activeTab === 'pending' || activeTab === 'archiveReady' ? (
          <div
            className={`patient-selection-bar ${
              selectedRecords.length > 0 ? 'is-active' : 'is-idle'
            }`}
          >
            <strong>
              {selectedRecords.length > 0
                ? `已选 ${selectedRecords.length} 份`
                : '未选择病历'}
            </strong>
            <div className="selection-actions">
              {activeTab === 'pending' ? (
                <button
                  className={`btn sm batch-qc-btn ${batchMode === 'qc' ? 'is-active' : ''}`}
                  data-ann="qc-record-batch-qc"
                  type="button"
                  disabled={!canOperate}
                  title={
                    batchMode === 'qc' && qcEligibleRecords.length === 0
                      ? '再次点击退出批量智能质控'
                      : undefined
                  }
                  onClick={() => {
                    if (batchMode !== 'qc') {
                      setBatchMode('qc')
                      setSelected([])
                      return
                    }
                    if (qcEligibleRecords.length > 0) {
                      setQcConfirmOpen(true)
                      return
                    }
                    setBatchMode(null)
                  }}
                >
                  <Sparkles size={14} />
                  批量智能质控
                  {batchMode === 'qc' && qcEligibleRecords.length > 0
                    ? `（${qcEligibleRecords.length}）`
                    : ''}
                </button>
              ) : (
                <button
                  className={`btn sm batch-archive-btn ${
                    batchMode === 'archive' ? 'is-active' : ''
                  }`}
                  data-ann="qc-record-batch-archive"
                  type="button"
                  disabled={!canOperate}
                  title={
                    batchMode === 'archive' && selectedRecords.length === 0
                      ? '再次点击退出批量通过确认'
                      : undefined
                  }
                  onClick={() => {
                    if (batchMode !== 'archive') {
                      setBatchMode('archive')
                      setSelected([])
                      return
                    }
                    if (confirmEligibleRecords.length > 0) {
                      setArchiveTargets(confirmEligibleRecords)
                      return
                    }
                    setBatchMode(null)
                  }}
                >
                  <CheckCircle2 size={14} />
                  批量通过确认
                  {batchMode === 'archive' && confirmEligibleRecords.length > 0
                    ? `（${confirmEligibleRecords.length}）`
                    : ''}
                </button>
              )}
            </div>
            {batchHint ? (
              <span className="selection-hint">{batchHint}</span>
            ) : null}
            {activeTab === 'pending' ? (
              <button
                className="btn sm warning selection-retry-all"
                type="button"
                disabled={!canOperate}
                onClick={() => void retryFailedTasks()}
              >
                <RotateCcw size={14} />
                重试全部失败
              </button>
            ) : null}
          </div>
        ) : null}

        {activeTab === 'pending' ? (
          <>
              <div className="data-table-wrap">
                <table className="data-table" data-ann="qc-record-pending-table">
                  <thead>
                    <tr>
                      <th>
                        <input
                          type="checkbox"
                          aria-label="选择当前页可批量操作病历"
                          disabled={
                            batchMode === null ||
                            !pagedPending.some(canSelectForBatch)
                          }
                          checked={
                            batchMode !== null &&
                            pagedPending.some(canSelectForBatch) &&
                            pagedPending
                              .filter(canSelectForBatch)
                              .every((record) => selected.includes(record.lsh))
                          }
                          onChange={(event) =>
                            setSelected(
                              event.target.checked
                                ? Array.from(
                                    new Set([
                                      ...selected,
                                      ...pagedPending
                                        .filter(canSelectForBatch)
                                        .map((record) => record.lsh),
                                    ]),
                                  )
                                : selected.filter(
                                    (lsh) => !pagedPending.some((record) => record.lsh === lsh),
                                  ),
                            )
                          }
                        />
                      </th>
                      <th>流水号</th>
                      <th>患者姓名</th>
                      <th>科室</th>
                      <th>{doctorLabel}</th>
                      <th>提交时间</th>
                      <th>质控状态</th>
                      <th>失败原因</th>
                      <th>最新质控时间</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedPending.map((record) => (
                      <tr
                        key={record.lsh}
                        data-row-lsh={record.lsh}
                        className={record.lsh === focusLsh ? 'row-focus' : undefined}
                      >
                        <td>
                          <input
                            type="checkbox"
                            aria-label={`选择${record.name}`}
                            checked={selected.includes(record.lsh)}
                            disabled={!canSelectForBatch(record)}
                            onChange={() => toggle(record.lsh)}
                          />
                        </td>
                        <td>
                          <button
                            className="record-link"
                            type="button"
                            onClick={() => openRecord(record.lsh, 'view')}
                          >
                            {record.lsh}
                          </button>
                        </td>
                        <td>{record.name}</td>
                        <td>{record.dept}</td>
                        <td>{record.doctorName}</td>
                        <td>{record.submitTime ?? '-'}</td>
                        <td>
                          <StatusTag value={qcStatusLabel(record.qcStatus)} />
                        </td>
                        <td>
                          {record.qcStatus === 'failed' &&
                          latestTaskByLsh.get(record.lsh) ? (
                            <QcFailureReasonTag
                              record={latestTaskByLsh.get(record.lsh)!}
                            />
                          ) : (
                            '-'
                          )}
                        </td>
                        <td>
                          {latestQcTimeLabelWithTask(
                            record,
                            latestTaskByLsh.get(record.lsh),
                          )}
                        </td>
                        <td className="actions" data-ann="qc-record-pending-row-actions">
                          <button
                            className="btn sm"
                            type="button"
                            onClick={() => openRecord(record.lsh, 'view')}
                          >
                            查看
                          </button>
                          {record.qcStatus === 'queued' ||
                          record.qcStatus === 'running' ? (
                            <button
                              className="btn sm action-cancel-btn"
                              type="button"
                              disabled={!canOperate}
                              onClick={() => setCancelQcTarget(record)}
                            >
                              <XCircle size={12} />
                              取消质控
                            </button>
                          ) : record.qcStatus === 'failed' ? (
                            <button
                              className="btn sm warning"
                              type="button"
                              disabled={!canOperate}
                              onClick={() => void retrySingleQc(record)}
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
              <QcTablePagination
                total={pendingRecords.length}
                page={recordPage}
                pageSize={pageSize}
                selectedCount={selected.length}
                onPageChange={setRecordPage}
                onPageSizeChange={setPageSize}
              />
          </>
        ) : null}

        {activeTab === 'issues' ? (
          <>
              <div className="data-table-wrap">
                <table className="data-table" data-ann="qc-record-issue-table">
                  <thead>
                    <tr>
                      <th>级别</th>
                      <th>问题名称</th>
                      <th>判断说明</th>
                      <th>流水号</th>
                      <th>患者姓名</th>
                      <th>科室</th>
                      <th>{doctorLabel}</th>
                      <th>提交时间</th>
                      <th>最新质控时间</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedIssues.map((issue) => {
                      const record = records.find((item) => item.lsh === issue.lsh)
                      return (
                        <tr key={issue.id} data-row-lsh={issue.lsh}>
                          <td>
                            <span className={`tag ${issue.severity === 'high' ? 'red' : 'orange'}`}>
                              {issue.severity === 'high' ? '高危' : '需复核'}
                            </span>
                          </td>
                          <td className="strong">{issue.title}</td>
                          <td>{issue.aiExplanation}</td>
                          <td>
                            <button
                              className="record-link"
                              type="button"
                              onClick={() =>
                                openRecord(issue.lsh, 'view', { issue: issue.id })
                              }
                            >
                              {issue.lsh}
                            </button>
                          </td>
                          <td>{record?.name ?? '-'}</td>
                          <td>{record?.dept ?? '-'}</td>
                          <td>{record?.doctorName ?? '-'}</td>
                          <td>{record?.submitTime ?? '-'}</td>
                          <td>{record ? latestQcTimeLabel(record) : '-'}</td>
                          <td className="actions" data-ann="qc-record-issue-row-actions">
                            <button
                              className="btn sm action-process-btn"
                              type="button"
                              disabled={!canOperate}
                              title={
                                !canOperate ? '当前角色仅可查看' : undefined
                              }
                              onClick={() =>
                                openRecord(issue.lsh, 'rectification', { issue: issue.id })
                              }
                            >
                              去审核
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <QcTablePagination
                total={issueRows.length}
                page={issuePage}
                pageSize={pageSize}
                onPageChange={setIssuePage}
                onPageSizeChange={setPageSize}
              />
          </>
        ) : null}

        {activeTab === 'rectify' ? (
          <>
            <div className="sub-tabs" style={{ margin: '4px 0 10px', padding: 0, border: 0 }}>
              <button
                className={`sub-tab ${rectifySub === 'review' ? 'active' : ''}`}
                type="button"
                onClick={() => setRectifySub('review')}
              >
                待确认
                <span className="tab-count-inline tab-count-inline-alert">
                  （{rectifyReviewCount}）
                </span>
              </button>
              <button
                className={`sub-tab ${rectifySub === 'pending' ? 'active' : ''}`}
                type="button"
                onClick={() => setRectifySub('pending')}
              >
                待整改
                <span className="tab-count-inline">（{rectifyPendingCount}）</span>
              </button>
            </div>
            <div className="data-table-wrap">
                <table className="data-table" data-ann="qc-record-rectify-table">
                  <thead>
                    <tr>
                      <th>流水号</th>
                      <th>患者姓名</th>
                      <th>科室</th>
                      <th>{doctorLabel}</th>
                      <th>整改轮次</th>
                      <th>本轮质控得分</th>
                      <th>本轮高危问题数</th>
                      <th>本轮标注问题数</th>
                      <th>轮次状态</th>
                      {rectifySub === 'review' ? (
                        <>
                          <th>质控状态</th>
                          <th>本轮医生整改时间</th>
                        </>
                      ) : null}
                      <th>本轮整改意见时间</th>
                      <th>本轮整改意见</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedRectify.map((message) => {
                      const record = records.find((item) => item.lsh === message.lsh)
                      const feedback = rectificationRoundIntro(message, scopedMessages)
                      const roundQcStatus = message.qcStatus ?? 'done'
                      return (
                        <tr key={message.id} data-row-lsh={message.lsh}>
                          <td>
                            <button
                              className="record-link"
                              type="button"
                              onClick={() =>
                                openRecord(message.lsh, 'view', {
                                  round: message.roundId,
                                })
                              }
                            >
                              {message.lsh}
                            </button>
                          </td>
                          <td>{message.patientName}</td>
                          <td>{record?.dept ?? '-'}</td>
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
                          <td><StatusTag value={roundStatusLabel(message.status)} /></td>
                          {rectifySub === 'review' ? (
                            <>
                              <td>
                                <StatusTag value={roundQcStatusLabel(roundQcStatus)} />
                              </td>
                              <td>{message.doctorSubmitTime ?? '-'}</td>
                            </>
                          ) : null}
                          <td>{feedback.time}</td>
                          <td>{feedback.text || '-'}</td>
                          <td className="actions" data-ann="qc-record-rectify-row-actions">
                            {rectifySub === 'pending' ? (
                              <button
                                className="btn sm"
                                type="button"
                                onClick={() =>
                                  openRecord(message.lsh, 'view', { round: message.roundId })
                                }
                              >
                                查看
                              </button>
                            ) : (
                              <button
                                className="btn sm primary"
                                type="button"
                                disabled={
                                  !canOperate || roundQcStatus !== 'done'
                                }
                                title={
                                  !canOperate
                                    ? '当前角色仅可查看'
                                    : roundQcStatus === 'failed'
                                      ? '智能质控失败，请重试后再确认'
                                      : roundQcStatus !== 'done'
                                        ? '智能质控进行中，完成后可确认'
                                        : undefined
                                }
                                onClick={() =>
                                  openRecord(message.lsh, 'review', {
                                    round: message.roundId,
                                  })
                                }
                              >
                                整改确认
                              </button>
                            )}
                            {roundQcStatus === 'failed' && record ? (
                              <button
                                className="btn sm warning"
                                type="button"
                                disabled={!canOperate}
                                onClick={() => void retrySingleQc(record)}
                              >
                                <RotateCcw size={12} />
                                重试
                              </button>
                            ) : null}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
            </div>
            <QcTablePagination
              total={rectifyRows.length}
              page={rectifyPage}
              pageSize={pageSize}
              onPageChange={setRectifyPage}
              onPageSizeChange={setPageSize}
            />
          </>
        ) : null}

        {activeTab === 'archiveReady' ? (
          <>
              <div className="data-table-wrap">
                <table className="data-table" data-ann="qc-record-archive-ready-table">
                  <thead>
                    <tr>
                      <th>
                        <input
                          type="checkbox"
                          aria-label="选择当前页可批量通过确认病历"
                          disabled={
                            batchMode !== 'archive' ||
                            !pagedArchiveReady.some(canSelectForBatch)
                          }
                          checked={
                            batchMode === 'archive' &&
                            pagedArchiveReady.some(canSelectForBatch) &&
                            pagedArchiveReady
                              .filter(canSelectForBatch)
                              .every((record) => selected.includes(record.lsh))
                          }
                          onChange={(event) =>
                            setSelected(
                              event.target.checked
                                ? Array.from(
                                    new Set([
                                      ...selected,
                                      ...pagedArchiveReady
                                        .filter(canSelectForBatch)
                                        .map((record) => record.lsh),
                                    ]),
                                  )
                                : selected.filter(
                                    (lsh) =>
                                      !pagedArchiveReady.some(
                                        (record) => record.lsh === lsh,
                                      ),
                                  ),
                            )
                          }
                        />
                      </th>
                      <th>流水号</th>
                      <th>患者姓名</th>
                      <th>科室</th>
                      <th>{doctorLabel}</th>
                      <th>提交时间</th>
                      <th>最新质控时间</th>
                      <th>质控得分</th>
                      <th>高危</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedArchiveReady.map((record) => {
                      return (
                        <tr key={record.lsh} data-row-lsh={record.lsh}>
                          <td>
                            <input
                              type="checkbox"
                              aria-label={`选择${record.name}确认通过`}
                              checked={selected.includes(record.lsh)}
                              disabled={!canSelectForBatch(record)}
                              onChange={() => toggle(record.lsh)}
                            />
                          </td>
                          <td>
                            <button
                              className="record-link"
                              type="button"
                              onClick={() => openRecord(record.lsh, 'review')}
                            >
                              {record.lsh}
                            </button>
                          </td>
                          <td>
                            <button
                              className="record-link"
                              type="button"
                              onClick={() => openRecord(record.lsh, 'review')}
                            >
                              {record.name}
                            </button>
                          </td>
                          <td>{record.dept}</td>
                          <td>{record.doctorName}</td>
                          <td>{record.submitTime ?? '-'}</td>
                          <td>{latestQcTimeLabel(record)}</td>
                          <td>{record.score ?? '-'}</td>
                          <td>
                            <span className="tag red">{record.highCount}</span>
                          </td>
                          <td className="actions" data-ann="qc-record-archive-ready-row-actions">
                            <button
                              className="btn sm action-process-btn"
                              type="button"
                              disabled={!canOperate}
                              title={!canOperate ? '当前角色仅可查看' : undefined}
                              onClick={() => openRecord(record.lsh, 'rectification')}
                            >
                              去审核
                            </button>
                            <button
                              className="btn sm action-archive-btn"
                              type="button"
                              disabled={
                                !canOperate ||
                                !canArchiveManagementRecord(
                                  record,
                                  latestByLsh.get(record.lsh),
                                )
                              }
                              onClick={() => setArchiveTargets([record])}
                            >
                              <CheckCircle2 size={12} />
                              确认通过
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <QcTablePagination
                total={archiveReadyRecords.length}
                page={archiveReadyPage}
                pageSize={pageSize}
                selectedCount={selected.length}
                onPageChange={setArchivePage}
                onPageSizeChange={setPageSize}
              />
          </>
        ) : null}

        {activeTab === 'archived' ? (
          <>
              <div className="data-table-wrap">
                <table className="data-table" data-ann="qc-record-archived-table">
                  <thead>
                    <tr>
                      <th>流水号</th>
                      <th>患者姓名</th>
                      <th>科室</th>
                      <th>{doctorLabel}</th>
                      <th>质控得分</th>
                      <th>高危</th>
                      <th>最新质控时间</th>
                      <th>通过时间</th>
                      <th>确认人</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedArchived.map((record) => (
                      <tr key={record.lsh} data-row-lsh={record.lsh}>
                        <td>
                          <button
                            className="record-link"
                            type="button"
                            onClick={() => openRecord(record.lsh, 'view')}
                          >
                            {record.lsh}
                          </button>
                        </td>
                        <td>{record.name}</td>
                        <td>{record.dept}</td>
                        <td>{record.doctorName}</td>
                        <td>{record.score ?? '-'}</td>
                        <td><span className="tag red">{record.highCount}</span></td>
                        <td>{record.latestQcTime ?? '-'}</td>
                        <td>{record.archiveTime ?? '-'}</td>
                        <td>{record.archiveOperator ?? '王敏'}</td>
                        <td className="actions" data-ann="qc-record-archived-row-actions">
                          <button
                            className="btn sm"
                            type="button"
                            onClick={() => openRecord(record.lsh, 'view')}
                          >
                            查看
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <QcTablePagination
                total={archivedRecords.length}
                page={archivedPage}
                pageSize={pageSize}
                onPageChange={setArchivedPage}
                onPageSizeChange={setPageSize}
              />
          </>
        ) : null}
      </section>

      <ConfirmDialog
        open={Boolean(cancelQcTarget)}
        title="取消质控"
        confirmText={cancellingQc ? '取消中...' : '确认取消'}
        danger
        onCancel={() => {
          if (!cancellingQc) setCancelQcTarget(null)
        }}
        onConfirm={() => void cancelSingleQc()}
      >
        <p className="confirm-message">确认取消该病历的质控任务？</p>
      </ConfirmDialog>

      <ConfirmDialog
        open={qcConfirmOpen}
        title="批量智能质控"
        confirmText="开始质控"
        onCancel={() => setQcConfirmOpen(false)}
        onConfirm={runQc}
      >
        <div className="confirm-summary">
          <div>
            <span>本次质控</span>
            <strong>{qcEligibleRecords.length} 份病历</strong>
          </div>
          <div>
            <span>任务运行</span>
            <strong>在当前列表更新排队、运行和完成状态，不创建重试批次。</strong>
          </div>
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={archiveTargets.length > 0}
        title={archiveTargets.length > 1 ? '批量通过确认' : '确认通过'}
        confirmText="确认通过"
        onCancel={() => setArchiveTargets([])}
        onConfirm={() => void confirmSelectedPass()}
      >
        <div className="confirm-summary">
          <div>
            <span>本次操作</span>
            <strong>{archiveTargets.length} 份病历</strong>
          </div>
          <div>
            <span>结果</span>
            <strong>确认通过后直接进入“已通过”。</strong>
          </div>
        </div>
      </ConfirmDialog>

      <QcEvidencePanel issue={evidenceIssue} onClose={() => setEvidenceIssue(null)} />
    </div>
  )
}

function QcDocumentTree({
  documents,
  selectedDocId,
  onSelect,
  highIssueCounts,
}: {
  documents: DocumentNode[]
  selectedDocId: string
  onSelect: (id: string) => void
  highIssueCounts: Record<string, number>
}) {
  const current = documents.filter((doc) => doc.contextKind === 'current')
  const history = documents.filter((doc) => doc.contextKind === 'history')
  const historyGroups = groupHistoryDocumentVisits(history)

  const renderDocButtons = (docs: DocumentNode[]) =>
    docs
      .slice()
      .sort(compareDocumentNodes)
      .map((doc) => (
        <button
          key={doc.id}
          type="button"
          className={`tree-node ${doc.id === selectedDocId ? 'active' : ''}`}
          onClick={() => onSelect(doc.id)}
        >
          <FileText size={12} className="tree-node-icon" />
          <span className="tree-node-label">{doc.name}</span>
          {isPagedDocument(doc) && groupDocumentPages(doc).length > 1 ? (
            <span className="tree-node-meta">
              共{groupDocumentPages(doc).length}页
            </span>
          ) : null}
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
      ))

  const renderDocs = (docs: DocumentNode[]) =>
    DOCUMENT_CATEGORY_ORDER.map((category) => {
      const categoryDocs = docs
        .filter((doc) => doc.category === category)
        .sort(compareDocumentNodes)
      if (categoryDocs.length === 0) return null
      const modules = groupDocumentModules(categoryDocs)
      const hasNestedGroup =
        modules.length > 1 || (modules.length === 1 && modules[0] !== category)
      return (
        <details className="tree-disclosure level-2 tree-category" key={category} open>
          <summary className="tree-disclosure-toggle">
            <ChevronDown size={13} className="tree-chevron-open" />
            <ChevronRight size={13} className="tree-chevron-closed" />
            <span>{category}</span>
          </summary>
          <div className="tree-disclosure-children">
            {hasNestedGroup
              ? modules.map((module) => (
                  <details
                    className="tree-disclosure level-3 tree-module"
                    key={module}
                    open
                  >
                    <summary className="tree-disclosure-toggle">
                      <ChevronDown size={13} className="tree-chevron-open" />
                      <ChevronRight size={13} className="tree-chevron-closed" />
                      <span>{module}</span>
                    </summary>
                    <div className="tree-disclosure-children">
                      {renderDocButtons(
                        categoryDocs.filter((doc) => doc.module === module),
                      )}
                    </div>
                  </details>
                ))
              : renderDocButtons(categoryDocs)}
          </div>
        </details>
      )
    })

  return (
    <div className="doc-tree" style={{ borderRight: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '2px 6px 8px' }}>
        <strong style={{ fontSize: 12 }}>文书目录</strong>
      </div>
      <details className="tree-disclosure level-1 tree-group" open>
        <summary className="tree-disclosure-toggle">
          <ChevronDown size={13} className="tree-chevron-open" />
          <ChevronRight size={13} className="tree-chevron-closed" />
          <span>本次记录</span>
        </summary>
        <div className="tree-disclosure-children">{renderDocs(current)}</div>
      </details>
      <details className="tree-disclosure level-1 tree-group">
        <summary className="tree-disclosure-toggle">
          <ChevronRight size={13} className="tree-chevron-closed" />
          <ChevronDown size={13} className="tree-chevron-open" />
          <span>历史资料</span>
        </summary>
        <div className="tree-disclosure-children">
          {historyGroups.length > 0 ? (
            historyGroups.map((visit) => (
              <details className="tree-disclosure level-2 tree-visit" key={visit.key}>
                <summary className="tree-disclosure-toggle">
                  <ChevronRight size={13} className="tree-chevron-closed" />
                  <ChevronDown size={13} className="tree-chevron-open" />
                  <span>
                    {visit.visitTime} · {visit.dept} · {visit.key}
                  </span>
                </summary>
                <div className="tree-disclosure-children">{renderDocs(visit.docs)}</div>
              </details>
            ))
          ) : (
            <div className="tree-empty">暂无历史资料</div>
          )}
        </div>
      </details>
    </div>
  )
}

export function QcRecordPage() {
  const { lsh = '' } = useParams()
  const { session, can } = useAuth()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { push } = useToast()
  const context = searchParams.get('context') ?? 'view'
  const roundId = searchParams.get('round') ?? ''
  const taskId = searchParams.get('task') ?? ''
  const focusIssueId = searchParams.get('issue') ?? ''
  const returnTo = searchParams.get('returnTo') ?? ''
  const [patient, setPatient] = useState<PatientVisit | null>(null)
  const [documents, setDocuments] = useState<DocumentNode[]>([])
  const [issues, setIssues] = useState<QcIssue[]>([])
  const [rounds, setRounds] = useState<RectificationMessage[]>([])
  const [rules, setRules] = useState<QcRule[]>([])
  const [selectedDocId, setSelectedDocId] = useState('')
  const [highlight, setHighlight] = useState<{
    docId: string
    fieldKey?: string
    severity: QcIssue['severity']
  } | null>(null)
  const [markedIssueIds, setMarkedIssueIds] = useState<string[]>([])
  const [feedbackNote, setFeedbackNote] = useState('')
  const [evidenceIssue, setEvidenceIssue] = useState<QcIssue | null>(null)
  const [confirm, setConfirm] = useState<
    'return' | 'reject' | 'approve' | null
  >(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [qcSubmitting, setQcSubmitting] = useState(false)
  const [qcCompletedHere, setQcCompletedHere] = useState(false)
  const [fieldHistoryTick, setFieldHistoryTick] = useState(0)
  const leaseOwnerIdRef = useRef(
    `qc:${session?.user.id ?? 'anonymous'}:${Date.now()}:${Math.random()
      .toString(36)
      .slice(2)}`,
  )
  const [leaseHolder, setLeaseHolder] = useState<string | null>(null)
  const [leaseGranted, setLeaseGranted] = useState(false)
  const [leaseRetry, setLeaseRetry] = useState(0)
  const leaseRenewTimerRef = useRef<number | null>(null)
  const leaseGrantedRef = useRef(false)
  leaseGrantedRef.current = leaseGranted

  useEffect(() => {
    if (!session || !lsh) return
    if (patient?.archiveStatus === 'archived') {
      leaseGrantedRef.current = true
      setLeaseHolder(null)
      setLeaseGranted(true)
      return
    }
    const result = tryAcquirePatientLease(
      lsh,
      session,
      leaseOwnerIdRef.current,
    )
    if (!result.acquired) {
      leaseGrantedRef.current = false
      setLeaseHolder(result.holder?.userName ?? '其他用户')
      setLeaseGranted(false)
      return
    }
    leaseGrantedRef.current = true
    setLeaseHolder(null)
    setLeaseGranted(true)
    if (leaseRenewTimerRef.current != null) {
      window.clearInterval(leaseRenewTimerRef.current)
    }
    leaseRenewTimerRef.current = window.setInterval(() => {
      renewPatientLease(lsh, leaseOwnerIdRef.current)
    }, 10_000)
    const handlePageHide = () => {
      releasePatientLease(lsh, leaseOwnerIdRef.current)
    }
    window.addEventListener('pagehide', handlePageHide)
    return () => {
      window.removeEventListener('pagehide', handlePageHide)
      if (leaseRenewTimerRef.current != null) {
        window.clearInterval(leaseRenewTimerRef.current)
        leaseRenewTimerRef.current = null
      }
      releasePatientLease(lsh, leaseOwnerIdRef.current)
    }
  }, [lsh, leaseRetry, patient?.archiveStatus, session])

  const releaseLeaseForCurrentUser = () => {
    if (leaseRenewTimerRef.current != null) {
      window.clearInterval(leaseRenewTimerRef.current)
      leaseRenewTimerRef.current = null
    }
    releasePatientLease(lsh, leaseOwnerIdRef.current)
    leaseGrantedRef.current = false
    setLeaseGranted(false)
    setLeaseHolder(null)
  }

  const load = (silent = false) => {
    if (!silent) {
      setLoading(true)
      setError('')
    }
    dataService
      .getRecordContext(lsh)
      .then(({ patient: nextPatient, documents: nextDocuments, issues: nextIssues, rounds: nextRounds, rules: nextRules }) => {
        setPatient(nextPatient)
        setDocuments(nextDocuments)
        setIssues(nextIssues)
        setRounds(nextRounds)
        setRules(nextRules)
        if (!silent) {
          setSelectedDocId((current) =>
            nextDocuments.some((document) => document.id === current)
              ? current
              : nextDocuments[0]?.id || '',
          )
        }
        const round =
          nextRounds.find((item) => item.roundId === roundId) ??
          (roundId || taskId ? undefined : nextRounds[0])
        if (!silent) {
          const validIssueIds = new Set(nextIssues.map((issue) => issue.id))
          const draft = readQcReviewDraft(
            `${lsh}::${round?.roundId ?? 'pending-confirm'}`,
          )
          const initialMarked =
            round?.status === '待整改'
              ? round.markedIssueIds ?? []
              : round?.status === '已整改待确认'
                ? []
                : round?.markedIssueIds ?? []
          setMarkedIssueIds(
            Array.from(
              new Set(
                (draft?.markedIssueIds ?? initialMarked).filter((issueId) =>
                  validIssueIds.has(issueId),
                ),
              ),
            ),
          )
          setFeedbackNote(draft?.feedbackNote ?? '')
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
    if (loading) return
    if (!focusIssueId) {
      setHighlight(null)
      return
    }
    const issue = issues.find((item) => item.id === focusIssueId)
    if (!issue) return
    const target = getIssueNavigationTarget(issue, documents)
    if (!target) return
    setSelectedDocId(target.docId)
    setHighlight({
      docId: target.docId,
      fieldKey: target.fieldKey,
      severity: target.severity,
    })
    const activeRound =
      rounds.find((item) => item.roundId === roundId) ??
      (roundId || taskId ? undefined : rounds[0])
    const draft = readQcReviewDraft(
      `${lsh}::${activeRound?.roundId ?? 'pending-confirm'}`,
    )
    if (context === 'rectification' && !draft) {
      setMarkedIssueIds((current) =>
        current.includes(issue.id) ? current : [...current, issue.id],
      )
    }
  }, [
    focusIssueId,
    issues,
    context,
    loading,
    documents,
    rounds,
    roundId,
    taskId,
    lsh,
  ])

  useEffect(() => {
    setQcCompletedHere(false)
  }, [lsh])

  useEffect(() => {
    if (loading || documents.length === 0 || rounds.length === 0) return
    ensurePrototypeFieldHistory({
      lsh,
      documents,
      rounds,
      issues,
    })
  }, [documents, issues, loading, lsh, rounds])

  useEffect(() => {
    const refresh = () => setFieldHistoryTick((current) => current + 1)
    window.addEventListener(FIELD_HISTORY_CHANGED_EVENT, refresh)
    return () => window.removeEventListener(FIELD_HISTORY_CHANGED_EVENT, refresh)
  }, [])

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
    if (!highlight?.fieldKey || highlight.docId !== selectedDocId) return
    const timer = window.setTimeout(() => setHighlight(null), 8000)
    requestAnimationFrame(() => {
      const field = document.querySelector(
        `[data-field-key="${highlight.fieldKey ?? ''}"]`,
      ) as HTMLElement | null
      field?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    })
    return () => window.clearTimeout(timer)
  }, [highlight, selectedDocId])

  const locateIssueOriginal = (issue: QcIssue) => {
    const target = getIssueNavigationTarget(issue, documents)
    if (!target) return
    setSelectedDocId(target.docId)
    setHighlight({
      docId: target.docId,
      fieldKey: target.fieldKey,
      severity: target.severity,
    })
  }

  const runManagementQc = async () => {
    if (!leaseGrantedRef.current) {
      push('当前仅可查看，无法发起智能质控')
      return
    }
    if (!patient || !canRunManagementQc) return
    clearQcReviewDraft(`${lsh}::${round?.roundId ?? 'pending-confirm'}`)
    setMarkedIssueIds([])
    setFeedbackNote('')
    setQcSubmitting(true)
    setPatient((current) =>
      current ? { ...current, qcStatus: 'running' } : current,
    )
    try {
      const result = await dataService.runQc(lsh)
      setIssues(result.issues)
      setQcCompletedHere(true)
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
      const problemCount = result.issues.length
      push(
        problemCount > 0
          ? `智能质控已完成，当前 ${problemCount} 个问题`
          : '智能质控已完成，本次无问题',
      )
      load(true)
    } catch (reason) {
      push(reason instanceof Error ? reason.message : '智能质控失败')
      load(true)
    } finally {
      setQcSubmitting(false)
    }
  }

  const round =
    rounds.find((item) => item.roundId === roundId) ??
    (roundId || taskId ? undefined : rounds[0])
  const reviewDraftKey = `${lsh}::${round?.roundId ?? 'pending-confirm'}`
  const canOperate = Boolean(
    patient &&
      can(
        patient.visitType === 'outpatient'
          ? 'qc.outpatient.operate'
          : 'qc.inpatient.operate',
      ),
  )
  const reviewableRound = Boolean(
    round && round.status === '已整改待确认',
  )
  const canReviewWithoutRound = Boolean(
    !round &&
      patient?.qcStatus === 'done' &&
      (['rectification', 'review'].includes(context) || qcCompletedHere),
  )
  const recordLocked = patient?.archiveStatus === 'archived'
  const roundQcStatus = round?.qcStatus ?? 'done'
  const roundQcScanning =
    roundQcStatus === 'queued' || roundQcStatus === 'running'
  const roundQcFailed = roundQcStatus === 'failed'
  const qcScanning =
    patient?.qcStatus === 'running' ||
    patient?.qcStatus === 'queued' ||
    roundQcScanning
  const reviewDecisionBlocked = Boolean(
    patient &&
      (patient.qcStatus !== 'done' ||
        (round?.status === '已整改待确认' && roundQcStatus !== 'done')),
  )
  const reviewDecisionBlockedReason = !patient
    ? undefined
    : round?.status === '已整改待确认' && roundQcStatus !== 'done'
      ? roundQcFailed
        ? '智能质控失败，请重试后再确认'
        : '智能质控进行中，完成后可确认'
      : qcScanning
        ? '智能质控进行中，完成后可确认'
        : patient.qcStatus === 'failed'
          ? '智能质控失败，请重试后再确认'
          : patient.qcStatus === 'cancelled'
            ? '智能质控已取消，请重新发起后再确认'
            : undefined
  const canRunManagementQc = Boolean(
    leaseGranted &&
      patient &&
      canOperate &&
      !qcSubmitting &&
      !roundQcScanning &&
      canRerunManagementQc(patient, round),
  )
  const qcLockedReason = recordLocked
    ? '病历已通过'
    : !leaseGranted
      ? leaseHolder
        ? `${leaseHolder}正在编辑或确认，当前仅可查看`
        : '当前仅可查看'
    : patient?.qcStatus === 'queued' ||
        patient?.qcStatus === 'running' ||
        roundQcScanning
      ? '智能质控运行中'
      : round?.status === '待整改'
        ? '医生整改中，暂不可发起智能质控'
        : round?.status === '确认通过'
          ? '本轮已确认通过'
          : !canOperate
            ? '当前角色仅可查看'
            : ''
  const actionMode: 'return' | 'review' | 'readonly' = !canOperate
    || recordLocked
    || !leaseGranted
    ? 'readonly'
    : reviewableRound || canReviewWithoutRound
      ? 'review'
      : 'readonly'
  const roundIssues = (() => {
    if (!round) return [...issues]
    const roundIssueIds = round.qcIssueIds ?? round.issueIds
    const scoped = roundIssueIds
      ? issues.filter((issue) => roundIssueIds.includes(issue.id))
      : issues
    return [...scoped].sort(
      (a, b) =>
        Number(b.severity === 'high') - Number(a.severity === 'high'),
    )
  })()
  const effectiveMarkedIssueIds = Array.from(
    new Set(
      markedIssueIds.filter((issueId) =>
        roundIssues.some((issue) => issue.id === issueId),
      ),
    ),
  )
  const selectedDoc = documents.find((doc) => doc.id === selectedDocId)
  const highIssueCounts = issues
    .filter((issue) => issue.severity === 'high')
    .reduce<Record<string, number>>((counts, issue) => {
      getIssueTargetDocumentIds(issue, documents).forEach((documentId) => {
        counts[documentId] = (counts[documentId] ?? 0) + 1
      })
      return counts
    }, {})
  const highCount = roundIssues.filter((issue) => issue.severity === 'high').length
  const reviewCount = roundIssues.filter((issue) => issue.severity === 'review').length
  const displayedScore = round
    ? roundQcStatus === 'done'
      ? round.qcScore ?? '-'
      : '-'
    : patient?.qcStatus === 'done'
      ? patient.score ?? '-'
      : '-'
  const canEditNote = actionMode !== 'readonly'
  const canMark = actionMode !== 'readonly'

  useEffect(() => {
    if (loading || actionMode === 'readonly') return
    writeQcReviewDraft(reviewDraftKey, {
      markedIssueIds,
      feedbackNote,
    })
  }, [
    loading,
    actionMode,
    reviewDraftKey,
    markedIssueIds,
    feedbackNote,
  ])

  useEffect(() => {
    if (!focusIssueId) return
    const timer = window.setTimeout(() => {
      document
        .querySelector(`[data-issue-id="${focusIssueId}"]`)
        ?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    }, 0)
    return () => window.clearTimeout(timer)
  }, [focusIssueId, round?.roundId])

  const queueType =
    patient?.visitType === 'inpatient' ? 'inpatient' : 'outpatient'
  const isQueueNavigation =
    !returnTo || /^\/qc\/(outpatient|inpatient)/.test(returnTo)
  const finishQueueFlow = (
    queue: 'rectify' | 'archiveReady' | 'archived',
    sub?: 'pending' | 'review',
  ) => {
    closeWorkspaceDetail(`qc-record:${lsh}`)
    navigate(qcQueuePath(queueType, queue, { sub, focusLsh: lsh }))
  }

  const submit = async () => {
    if (!canOperate || !leaseGrantedRef.current) return
    if (
      (confirm === 'reject' || confirm === 'return') &&
      feedbackNote.trim().length < 4
    ) {
      push('请填写整改意见')
      return
    }
    setSubmitting(true)
    try {
      if (confirm === 'return') {
        await dataService.returnForRectification(
          lsh,
          feedbackNote,
          effectiveMarkedIssueIds,
        )
        push('已退回医生整改')
      } else if (confirm === 'approve') {
        if (round) {
          await dataService.reviewRectification(
            round.id,
            '确认通过',
            feedbackNote,
            effectiveMarkedIssueIds,
          )
        } else {
          await dataService.confirmPass(lsh)
        }
        push('确认通过，病历已进入已通过')
      } else if (confirm === 'reject' && round) {
        await dataService.reviewRectification(
          round.id,
          '退回整改',
          feedbackNote,
          effectiveMarkedIssueIds,
        )
        push('已退回整改并生成新一轮次')
      }
      clearQcReviewDraft(reviewDraftKey)
      setConfirm(null)
      releaseLeaseForCurrentUser()
      if (isQueueNavigation) {
        if (confirm === 'approve') {
          finishQueueFlow('archived')
        } else {
          finishQueueFlow('rectify', 'pending')
        }
        return
      }
      const backPath =
        returnTo ||
        `/qc/${patient?.visitType === 'outpatient' ? 'outpatient' : 'inpatient'}`
      if (confirm === 'approve') {
        const target = new URL(backPath, window.location.origin)
        target.searchParams.set('tab', 'archived')
        target.searchParams.set('focusLsh', lsh)
        navigate(`${target.pathname}${target.search}`)
      } else {
        navigate(backPath)
      }
    } catch (reason) {
      push(reason instanceof Error ? reason.message : '提交失败')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) return <LoadingState label="正在加载病历质控详情" />
  if (error || !patient) return <ErrorState description={error} onRetry={load} />

  return (
    <div
      className={`page-stack record-page${
        !leaseGranted && leaseHolder ? ' has-lease-notice' : ''
      }`}
    >
      {!leaseGranted && leaseHolder ? (
        <div
          className="notice warning"
          role="status"
          style={{ alignItems: 'center', justifyContent: 'space-between' }}
        >
          <span>
            {leaseHolder}正在编辑或确认，当前为只读查看；你仍可查看文书、质控结果和整改意见。
          </span>
          <button
            className="btn sm"
            type="button"
            onClick={() => setLeaseRetry((current) => current + 1)}
          >
            <RotateCcw size={12} />
            重新获取编辑权
          </button>
        </div>
      ) : null}
      <div className="record-layout">
        <section className="record-panel" data-ann="qc-record-document-panel">
          <div className="record-context">
            <div className="patient-title">
              <h2>
                {patient.name}
                <span className="patient-dept">{patient.dept}</span>
              </h2>
            </div>
            <div className="patient-meta">
              <span>{patient.lsh}</span>
              <span>{patient.sex} · {patient.age}岁</span>
              {patient.bedNo ? <span>{patient.bedNo}</span> : null}
              {recordLocked ? <span className="tag">已锁定</span> : null}
            </div>
          </div>
          <div className="record-main single-pane">
            <QcDocumentTree
              documents={documents}
              selectedDocId={selectedDocId}
              onSelect={setSelectedDocId}
              highIssueCounts={highIssueCounts}
            />
          </div>
        </section>

        <section className="record-panel">
          <div className="record-context">
            <div className="record-context-main">
              <div className="patient-title">
                <h2>{selectedDoc?.name ?? '文书'}</h2>
                {selectedDoc?.contextKind === 'history' ? (
                  <span className="tag gray">历史只读</span>
                ) : selectedDoc?.displayMode === 'readonly' ? (
                  <span className="tag gray">只读</span>
                ) : selectedDoc ? (
                  <span
                    className={`tag ${
                      actionMode !== 'readonly' ? 'green' : 'gray'
                    }`}
                  >
                    {actionMode !== 'readonly' ? '可编辑' : '只读'}
                  </span>
                ) : null}
              </div>
            </div>
          </div>
          <div className="record-document-surface">
            <div className="doc-body">
              {selectedDoc ? (
                <DocumentBody
                  document={selectedDoc}
                  focusFieldKey={
                    highlight?.docId === selectedDoc.id
                      ? highlight.fieldKey
                      : undefined
                  }
                  renderField={(field) => {
                    const history = getFieldModificationHistory(
                      lsh,
                      selectedDoc.id,
                      field.key,
                    )
                    return (
                      <FieldHistoryValue
                        key={`${field.key}-${fieldHistoryTick}`}
                        fieldKey={field.key}
                        label={
                          field.signature
                            ? `${field.label} · HIS签名`
                            : field.label
                        }
                        value={field.value || '—'}
                        history={history}
                        highlighted={
                          highlight?.docId === selectedDoc.id &&
                          highlight.fieldKey === field.key
                            ? highlight.severity
                            : undefined
                        }
                      />
                    )
                  }}
                />
              ) : null}
            </div>
            <QcScanOverlay
              active={qcScanning}
              label={patient.qcStatus === 'running' ? '正在分析病历' : '正在准备质控'}
            />
          </div>
        </section>

        <aside className="record-panel assist-panel" data-ann="qc-record-assist-panel">
          <div className="assist-tabs" style={{ gridTemplateColumns: '1fr' }}>
            <button type="button" className="active">
              整改处理
            </button>
          </div>
          <div className="assist-body rectify-body">
            <div className="rectify-scroll">
            <div
              className="quality-metrics"
              data-ann="qc-record-metrics"
              style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}
            >
              <div className="quality-metric red">
                <strong>{highCount}</strong>
                <span>高危</span>
              </div>
              <div className="quality-metric orange">
                <strong>{reviewCount}</strong>
                <span>需复核</span>
              </div>
              <div className="quality-metric green">
                <strong>{displayedScore}</strong>
                <span>质控得分</span>
              </div>
            </div>
            <div className="toolbar" style={{ marginTop: 9 }}>
              <button
                className="btn primary sm"
                data-ann="qc-record-run-qc"
                type="button"
                disabled={!canRunManagementQc}
                title={qcLockedReason || undefined}
                onClick={() => void runManagementQc()}
              >
                <Sparkles size={13} />
                智能质控
              </button>
            </div>

            {round ? (
              <RectificationTimeline rounds={rounds} currentRoundId={round.roundId} />
            ) : null}

            {roundIssues.map((issue) => {
              const marked =
                markedIssueIds.includes(issue.id) || Boolean(issue.marked)
              const focused = issue.id === focusIssueId
              return (
                <article
                  key={issue.id}
                  data-issue-id={issue.id}
                  className={`issue-card ${issue.severity === 'review' ? 'review' : ''} ${
                    marked ? 'marked' : ''
                  }`}
                  style={focused ? { outline: '2px solid var(--primary)' } : undefined}
                >
                  <QcIssueContent
                    issue={issue}
                    rule={rules.find((item) => item.ruleCode === issue.ruleCode)}
                    documents={documents}
                    onEvidence={() => setEvidenceIssue(issue)}
                    leading={
                      canMark ? (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                          }}
                        >
                          <input
                            type="checkbox"
                            aria-label={`标注${issue.title}`}
                            checked={markedIssueIds.includes(issue.id)}
                            onChange={(event) =>
                              setMarkedIssueIds((current) =>
                                event.target.checked
                                  ? Array.from(new Set([...current, issue.id]))
                                  : current.filter((id) => id !== issue.id),
                              )
                            }
                          />
                        </span>
                      ) : marked ? (
                        <AlertCircle size={13} color="var(--warning)" />
                      ) : null
                    }
                    actions={
                      <>
                        <button
                          className="btn sm"
                          type="button"
                          disabled={!getIssueNavigationTarget(issue, documents)}
                          title={
                            getIssueNavigationTarget(issue, documents)
                              ? undefined
                              : '当前问题无可定位原文'
                          }
                          onClick={() => locateIssueOriginal(issue)}
                        >
                          <LocateFixed size={12} />
                          定位原文
                        </button>
                      </>
                    }
                  />
                </article>
              )
            })}

            {canEditNote ? (
              <label className="form-field" style={{ marginTop: 10 }}>
                <span>整改意见</span>
                <textarea
                  className="input"
                  data-ann="qc-record-feedback-note"
                  style={{ minHeight: 84, padding: 9 }}
                  value={feedbackNote}
                  placeholder="退回整改时必填"
                  onChange={(event) => setFeedbackNote(event.target.value)}
                />
              </label>
            ) : null}

            </div>
            {actionMode !== 'readonly' ? (
              <div className="rectify-footer" data-ann="qc-record-decision-actions">
              {actionMode === 'review' ? (
                <>
                  <button
                    className="btn primary"
                    data-ann="qc-record-approve"
                    type="button"
                    disabled={reviewDecisionBlocked}
                    title={reviewDecisionBlockedReason}
                    onClick={() => setConfirm('approve')}
                  >
                    <CheckCircle2 size={13} />
                    确认通过
                  </button>
                  <button
                    className="btn danger"
                    data-ann="qc-record-reject"
                    type="button"
                    disabled={
                      feedbackNote.trim().length < 4 ||
                      reviewDecisionBlocked
                    }
                    title={reviewDecisionBlockedReason}
                    onClick={() => setConfirm(round ? 'reject' : 'return')}
                  >
                    <XCircle size={13} />
                    退回整改
                  </button>
                </>
              ) : null}
              </div>
            ) : null}
          </div>
        </aside>
      </div>

      <ConfirmDialog
        open={Boolean(confirm)}
        title={
          confirm === 'approve'
            ? '确认通过'
            : '确认退回整改'
        }
        confirmText={submitting ? '提交中' : '确认'}
        danger={confirm === 'return' || confirm === 'reject'}
        onCancel={() => setConfirm(null)}
        onConfirm={submit}
      >
        <div className="confirm-summary">
          <div>
            <span>病历</span>
            <strong>{patient.name} · {patient.lsh}</strong>
          </div>
          <div>
            <span>本轮操作</span>
            <strong>
              {confirm === 'approve'
                ? '确认通过后直接进入“已通过”，最终质控结果将冻结。'
                : '生成本轮整改要求，历史轮次保留。'}
            </strong>
          </div>
          <div>
            <span>重点标注</span>
            <strong>{effectiveMarkedIssueIds.length} 个问题</strong>
          </div>
        </div>
      </ConfirmDialog>

      <QcEvidencePanel
        issue={evidenceIssue}
        documents={documents}
        rule={
          evidenceIssue
            ? rules.find((item) => item.ruleCode === evidenceIssue.ruleCode)
            : undefined
        }
        onClose={() => setEvidenceIssue(null)}
      />
    </div>
  )
}
