import {
  AlertCircle,
  Archive,
  ArrowLeft,
  ArrowRight,
  BedDouble,
  BookOpen,
  Building2,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  Download,
  Eye,
  FileSearch,
  FileSignature,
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
  EmptyState,
  ErrorState,
  LoadingState,
  Modal,
  StatusTag,
} from '../components/ui'
import { dataService } from '../services/dataService'
import { formatDateTime } from '../services/dateTime'
import {
  canArchiveManagementRecord,
  canRerunManagementQc,
  managementProcessStatus,
  rectificationRoundIntro,
} from '../services/patientStatus'
import type {
  DocumentNode,
  OverviewData,
  PatientVisit,
  QcEvidence,
  QcIssue,
  QcRule,
  QcTask,
  RectificationMessage,
  ScheduledRun,
  ScheduledTask,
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

const issueStatusLabel: Record<QcIssue['status'], string> = {
  open: '未反馈',
  fixed: '已修改',
  appealed: '已申诉',
  false_positive: '误报已反馈',
}

type EvidenceCategory = '病历文书' | '检验' | '检查' | '病理' | '病案首页' | '规则依据'

const evidenceCategoryOrder: EvidenceCategory[] = [
  '病历文书',
  '检验',
  '检查',
  '病理',
  '病案首页',
  '规则依据',
]

function evidenceCategory(source: QcEvidence): EvidenceCategory {
  if (source.category) return source.category
  if (source.relation === '检验报告' || source.type.includes('检验')) return '检验'
  if (
    source.relation === '检查报告' ||
    source.type.includes('检查')
  ) {
    return '检查'
  }
  if (source.relation === '病理报告' || source.type.includes('病理')) return '病理'
  if (source.directory === '规则依据') return '规则依据'
  return '病历文书'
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
                  const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>质控统计报表</title><style>body{font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;padding:32px;color:#1f2329}h1{font-size:22px;margin:0 0 6px}p{color:#666;font-size:12px}table{width:100%;border-collapse:collapse;margin-top:18px;font-size:12px}th,td{padding:8px 10px;border-bottom:1px solid #e9edf3;text-align:left}th{background:#f5f7fa}.metrics{display:flex;gap:10px;margin-top:18px}.metric{border:1px solid #e9edf3;border-radius:8px;padding:10px 14px;min-width:120px}.metric span{display:block;color:#888;font-size:11px}.metric strong{display:block;font-size:20px;margin-top:4px}</style></head><body><h1>AI病历质控系统 · 统计报表</h1><p>统计周期：${period === '7d' ? '近7日' : '近30日'} · 导出时间：${formatDateTime()}</p><div class="metrics"><div class="metric"><span>质控完成</span><strong>${reviewed}</strong></div><div class="metric"><span>高危问题</span><strong>${high}</strong></div><div class="metric"><span>平均得分</span><strong>${avgScore}</strong></div><div class="metric"><span>整改中</span><strong>${rectifying}</strong></div><div class="metric"><span>已归档</span><strong>${archived}</strong></div></div><table><thead><tr><th>科室</th><th>质控量</th><th>问题数</th><th>高危问题</th><th>平均得分</th></tr></thead><tbody>${data.departments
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

const qcTaskStatusLabel: Record<QcTask['status'], string> = {
  queued: '排队中',
  running: '运行中',
  done: '已完成',
  failed: '失败',
  cancelled: '已取消',
}

const scheduledRunStatusLabel: Record<ScheduledRun['status'], string> = {
  queued: '排队中',
  running: '运行中',
  success: '已完成',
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
  const base = `${prefix}病历${repeatText}AI质控`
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

export function QcTasksPage() {
  const navigate = useNavigate()
  const { push } = useToast()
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
        pageSize: Number(searchParams.get('pageSize')) || 10,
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
    pageSize: 10,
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
    return `/qc/tasks?${params.toString()}`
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
        ...(current[autoStatus] ?? { page: 1, pageSize: 10 }),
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
    <div className="page-stack qc-records-page">
      <PageHeading title="自主质控任务" />

      <section className="panel qc-records-panel">
        <div className="sub-tabs">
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
        {filteredTasks.length === 0 ? (
          <EmptyState title="暂无自主质控任务" />
        ) : (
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
                      <StatusTag value={qcTaskStatusLabel[task.status]} />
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
                              `/qc/records/${task.lsh}?returnTo=${encodeURIComponent(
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
                          onClick={() => setCancelTarget(task)}
                        >
                          取消任务
                        </button>
                      ) : null}
                      {task.status === 'failed' || task.status === 'cancelled' ? (
                        <button
                          className="btn sm"
                          type="button"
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
          if (!cancelTarget) return
          void dataService
            .updateQcTaskStatus(cancelTarget.id, 'cancelled', '管理端手动取消')
            .then((next) => {
              setTasks((current) =>
                current.map((item) => (item.id === next.id ? next : item)),
              )
              setCancelTarget(null)
              push('任务已取消')
            })
            .catch((reason) => push(reason instanceof Error ? reason.message : '取消失败'))
        }}
      >
        取消后当前任务停止运行，可稍后重试。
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
  const activeView = searchParams.get('view') === 'tasks' ? 'tasks' : 'runs'
  const scheduleFilter = searchParams.get('schedule') ?? 'all'
  const [runDateFrom, setRunDateFrom] = useState(
    () => searchParams.get('runDateFrom') ?? '',
  )
  const [runDateTo, setRunDateTo] = useState(
    () => searchParams.get('runDateTo') ?? '',
  )
  const focusRunId = searchParams.get('focusRun') ?? ''
  const [runPagination, setRunPagination] = useState(() => ({
    page: Number(searchParams.get('page')) || 1,
    pageSize: Number(searchParams.get('pageSize')) || 10,
  }))
  const [taskPagination, setTaskPagination] = useState({ page: 1, pageSize: 6 })
  const [nowTick, setNowTick] = useState(Date.now())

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
    if (!runs.some((run) => run.status === 'running')) return
    const timer = window.setInterval(() => setNowTick(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [runs])

  const switchView = (view: 'runs' | 'tasks') => {
    const next = new URLSearchParams(searchParams)
    if (view === 'runs') next.delete('view')
    else next.set('view', 'tasks')
    if (view === 'tasks') next.delete('schedule')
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

  const updateRunDateFilter = (
    key: 'runDateFrom' | 'runDateTo',
    value: string,
  ) => {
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

  useEffect(() => {
    if (!focusRunId || loading || activeView !== 'runs') return
    const timer = window.setTimeout(() => {
      document
        .querySelector(`[data-row-run-id="${focusRunId}"]`)
        ?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    }, 80)
    return () => window.clearTimeout(timer)
  }, [activeView, focusRunId, loading, runPage, scheduleFilter, runDateFrom, runDateTo])

  if (loading) return <LoadingState label="正在加载定时批量质控" />
  if (error) return <ErrorState description={error} onRetry={load} />

  return (
    <div className="page-stack scheduled-page">
      <PageHeading
        title="定时批量质控"
        actions={
          activeView === 'tasks' ? (
            <button
              className="btn primary"
              type="button"
              disabled={!canOperate}
              title={!canOperate ? '当前角色仅可查看' : undefined}
              onClick={openCreate}
            >
              <Plus size={14} />
              新建定时任务
            </button>
          ) : undefined
        }
      />

      <div className="task-tabs" role="tablist" aria-label="定时批量质控视图">
        <button
          className={`task-tab ${activeView === 'runs' ? 'active' : ''}`}
          type="button"
          role="tab"
          aria-selected={activeView === 'runs'}
          onClick={() => switchView('runs')}
        >
          <span>运行看板</span>
          <em>{runs.length}</em>
        </button>
        <button
          className={`task-tab ${activeView === 'tasks' ? 'active' : ''}`}
          type="button"
          role="tab"
          aria-selected={activeView === 'tasks'}
          onClick={() => switchView('tasks')}
        >
          <span>定时任务管理</span>
          <em>{tasks.length}</em>
        </button>
      </div>

      {activeView === 'runs' ? (
        <section className="panel scheduled-runs-panel">
          <div className="filter-row">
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
          </div>
          {sortedRuns.length === 0 ? (
            <EmptyState title="暂无定时质控批次" />
          ) : (
            <div className="data-table-wrap">
              <table className="data-table">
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
                        <td className="actions">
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
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          {sortedRuns.length > 0 ? (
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
          ) : null}
        </section>
      ) : (
        <section className="panel scheduled-task-panel">
          {tasks.length === 0 ? (
            <EmptyState
              title="暂无定时质控任务"
              action={
                canOperate ? (
                  <button className="btn primary sm" type="button" onClick={openCreate}>
                    <Plus size={13} />
                    新建定时任务
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div className="card-grid scheduled-card-grid">
              {pagedTasks.map((task) => {
                const scope = scheduleScopeSummary(task)
                const hasRuns = runs.some((run) => run.scheduleId === task.id)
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
                        {hasRuns ? (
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
                        ) : null}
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
          )}
          {tasks.length > 0 ? (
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
          ) : null}
        </section>
      )}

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
                      setForm((current) => ({
                        ...current,
                        deptNames: toggleStringValue(current.deptNames, dept),
                      }))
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
                            setForm((current) => ({
                              ...current,
                              deptNames: current.deptNames.filter((item) => item !== dept),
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
                    {scopeOptions.doctors
                      .filter((doctor) => !form.doctorNames.includes(doctor.name))
                      .map((doctor) => (
                        <option
                          key={`${doctor.name}-${doctor.dept}`}
                          value={doctor.name}
                        >
                          {doctor.name} · {doctor.dept}
                        </option>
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
              <strong className="scope-fixed-value">
                每次执行前所有未质控病历
              </strong>
            </div>
            <p className="schedule-form-help">
              说明：仅处理已提交、未归档、当前未质控，且不在整改/复核中、无排队中/质控中任务的病历。
            </p>
          </div>
        </div>
      </Modal>
    </div>
  )
}

export function QcScheduledRunPage() {
  const { runId = '' } = useParams()
  const navigate = useNavigate()
  const { push } = useToast()
  const [searchParams] = useSearchParams()
  const [run, setRun] = useState<ScheduledRun | null>(null)
  const [status, setStatus] = useState('all')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retrying, setRetrying] = useState(false)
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
  const processed = Math.min(run.totalCount, run.successCount + run.failedCount)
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
    {
      key: 'cancelled',
      label: '已取消',
      count: run.records.filter((record) => record.status === 'cancelled').length,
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
    setRetrying(true)
    dataService
      .retryScheduledRun(run.id)
      .then((next) => {
        push(`已创建重试批次，共 ${next.totalCount} 份失败病历`)
        const params = new URLSearchParams()
        if (returnTo) params.set('returnTo', returnTo)
        navigate(
          `/qc/scheduled-runs/${encodeURIComponent(next.id)}${
            params.size > 0 ? `?${params.toString()}` : ''
          }`,
        )
      })
      .catch((reason) =>
        push(reason instanceof Error ? reason.message : '创建重试批次失败'),
      )
      .finally(() => setRetrying(false))
  }

  return (
    <div className="page-stack scheduled-run-page">
      <PageHeading
        title={run.runName}
        description="定时质控批次详情"
        actions={
          <button
            className="btn"
            type="button"
            onClick={() => navigate(returnTo || '/qc/scheduled-tasks')}
          >
            <ArrowLeft size={14} />
            返回运行看板
          </button>
        }
      />

      <section className="panel scheduled-run-summary">
        <div className="scheduled-run-title">
          <div>
            <h2>{run.scheduleName}</h2>
            <p>
              定时任务
              {run.retryOfRunId ? (
                <>
                  {' · '}
                  <button
                    className="link-btn"
                    type="button"
                    onClick={() =>
                      navigate(
                        `/qc/scheduled-runs/${encodeURIComponent(run.retryOfRunId!)}`,
                      )
                    }
                  >
                    查看原批次
                  </button>
                </>
              ) : null}
            </p>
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
          <div>
            <span>高危问题总数</span>
            <strong>{highTotal}</strong>
          </div>
          <div>
            <span>平均质控得分</span>
            <strong>{avgScore}</strong>
          </div>
        </div>
      </section>

      <section className="panel scheduled-run-panel">
        <div className="sub-tabs">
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
        <div className="filter-row scheduled-run-toolbar">
          <label className="search-field">
            <Search size={13} />
            <input
              className="input"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setPage(1)
              }}
              placeholder="搜索患者姓名、流水号"
            />
          </label>
          <button
            className="btn sm"
            type="button"
            disabled={run.failedCount === 0 || retrying}
            onClick={retryFailed}
          >
            <RotateCcw size={12} />
            {retrying ? '创建中...' : '重试全部失败'}
          </button>
        </div>
        {records.length === 0 ? (
          <EmptyState title="暂无符合条件的病历" />
        ) : (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>流水号</th>
                  <th>患者</th>
                  <th>科室</th>
                  <th>医师</th>
                  <th>病历质控状态</th>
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
                      <StatusTag value={qcTaskStatusLabel[record.status]} />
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
                    <td className="actions">
                      {record.status === 'done' ? (
                        <button
                          className="btn sm"
                          type="button"
                          onClick={() =>
                            navigate(
                              `/qc/records/${record.lsh}?context=review&returnTo=${encodeURIComponent(
                                buildReturnPath(record.id),
                              )}`,
                            )
                          }
                        >
                          {record.issueCount > 0 ? '整改处理' : '查看详情'}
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
        )}
        {records.length > 0 ? (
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
        ) : null}
      </section>
    </div>
  )
}

const emptyRule = {
  source: '院内规则',
  ruleCode: '',
  dimension: '',
  module: '入院记录',
  score: '固定 3 分',
  recordType: '住院病历',
  executor: 'M' as QcRule['executor'],
  severity: '需复核' as QcRule['severity'],
  modifyMode: '仅建议' as QcRule['modifyMode'],
  mappingStatus: '已映射' as QcRule['mappingStatus'],
  priority: 'P0' as NonNullable<QcRule['priority']>,
  issueType: '关键错误' as NonNullable<QcRule['issueType']>,
  parentRequirement: '',
  promptId: 'P-02',
  judgeCondition: '',
}

const ruleIssueTypes: Array<NonNullable<QcRule['issueType']>> = [
  '关键错误',
  '复制异常',
  '逻辑一致性',
  '中医辨证与用药核查',
  '已做检查未记录',
  '诊断与检查关联',
  '前后不一致',
]

export function QcRulesPage() {
  const { can } = useAuth()
  const { push } = useToast()
  const canOperate = can('qc.rules.operate')
  const [rules, setRules] = useState<QcRule[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [moduleFilter, setModuleFilter] = useState('all')
  const [severityFilter, setSeverityFilter] = useState('all')
  const [mappingTarget, setMappingTarget] = useState<QcRule | null>(null)
  const [editTarget, setEditTarget] = useState<QcRule | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [fileName, setFileName] = useState('')
  const [form, setForm] = useState({ ...emptyRule })

  const load = () => {
    setLoading(true)
    dataService
      .listRules()
      .then(setRules)
      .catch((reason) => setError(reason instanceof Error ? reason.message : '加载失败'))
      .finally(() => setLoading(false))
  }

  useEffect(load, [])

  const modules = useMemo(() => Array.from(new Set(rules.map((rule) => rule.module))), [rules])
  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    return rules.filter(
      (rule) =>
        (!keyword ||
          rule.dimension.toLowerCase().includes(keyword) ||
          rule.ruleCode.toLowerCase().includes(keyword)) &&
        (moduleFilter === 'all' || rule.module === moduleFilter) &&
        (severityFilter === 'all' || rule.severity === severityFilter),
    )
  }, [moduleFilter, rules, search, severityFilter])

  const openCreate = () => {
    setForm({ ...emptyRule })
    setCreateOpen(true)
  }

  const openEdit = (rule: QcRule) => {
    setForm({
      source: rule.source,
      ruleCode: rule.ruleCode,
      dimension: rule.dimension,
      module: rule.module,
      score: rule.score,
      recordType: rule.recordType,
      executor: rule.executor,
      severity: rule.severity,
      modifyMode: rule.modifyMode,
      mappingStatus: rule.mappingStatus,
      priority: rule.priority ?? 'P0',
      issueType: rule.issueType ?? '关键错误',
      parentRequirement: rule.parentRequirement ?? '',
      promptId: rule.promptId ?? '',
      judgeCondition: rule.judgeCondition ?? '',
    })
    setEditTarget(rule)
  }

  const saveRule = () => {
    if (!form.ruleCode.trim() || !form.dimension.trim()) {
      push('请填写规则编号和质控维度')
      return
    }
    if (editTarget) {
      setRules((current) =>
        current.map((rule) =>
          rule.id === editTarget.id
            ? {
                ...rule,
                ...form,
                ruleCode: form.ruleCode.trim(),
                dimension: form.dimension.trim(),
                enabled: form.priority === 'P1' || form.mappingStatus !== '已映射' ? false : rule.enabled,
              }
            : rule,
        ),
      )
      push('规则已更新')
      setEditTarget(null)
      return
    }
    setRules((current) => [
      ...current,
      {
        id: `rule-${Date.now()}`,
        ...form,
        ruleCode: form.ruleCode.trim(),
        dimension: form.dimension.trim(),
        enabled: false,
        status: '待确认',
      },
    ])
    push('规则已新增，完成确认和映射后方可启用')
    setCreateOpen(false)
  }

  if (loading) return <LoadingState label="正在加载质控规则" />
  if (error) return <ErrorState description={error} onRetry={load} />

  const enabledCount = rules.filter((rule) => rule.enabled).length
  const unmapped = rules.filter((rule) => rule.mappingStatus === '未映射').length
  const highCount = rules.filter((rule) => rule.severity === '高危').length

  return (
    <div className="page-stack">
      <PageHeading
        title="质控规则管理"
        actions={
          <>
            <button
              className="btn"
              type="button"
              disabled={!canOperate}
              title={!canOperate ? '当前角色仅可查看' : undefined}
              onClick={() => {
                setFileName('')
                setImportOpen(true)
              }}
            >
              <Import size={14} />
              导入规则
            </button>
            <button
              className="btn primary"
              type="button"
              disabled={!canOperate}
              title={!canOperate ? '当前角色仅可查看' : undefined}
              onClick={openCreate}
            >
              <Plus size={14} />
              新增规则
            </button>
          </>
        }
      />

      <div className="metric-grid">
        <div className="metric-card">
          <span>规则总数</span>
          <strong>{rules.length}</strong>
        </div>
        <div className="metric-card success">
          <span>已启用</span>
          <strong>{enabledCount}</strong>
        </div>
        <div className="metric-card danger">
          <span>高危规则</span>
          <strong>{highCount}</strong>
        </div>
        <div className="metric-card warning">
          <span>未映射</span>
          <strong>{unmapped}</strong>
        </div>
        <div className="metric-card">
          <span>已映射</span>
          <strong>{rules.length - unmapped}</strong>
        </div>
      </div>

      <section className="panel">
        <div className="filter-row">
          <div className="search-field">
            <Search size={15} />
            <input
              className="input"
              placeholder="规则编号 / 质控维度"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <select className="select" value={moduleFilter} onChange={(event) => setModuleFilter(event.target.value)}>
            <option value="all">全部文书模块</option>
            {modules.map((module) => (
              <option key={module} value={module}>
                {module}
              </option>
            ))}
          </select>
          <select className="select" value={severityFilter} onChange={(event) => setSeverityFilter(event.target.value)}>
            <option value="all">全部问题等级</option>
            <option value="高危">高危</option>
            <option value="需复核">需复核</option>
          </select>
          <span className="muted-text" style={{ marginLeft: 'auto' }}>
            共 {filtered.length} 条规则
          </span>
        </div>

        {filtered.length === 0 ? (
          <EmptyState title="暂无规则" />
        ) : (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>规则编号</th>
                  <th>优先级</th>
                  <th>质控维度</th>
                  <th>问题类型</th>
                  <th>来源</th>
                  <th>文书模块</th>
                  <th>记录类型</th>
                  <th>分值</th>
                  <th>等级</th>
                  <th>修改方式</th>
                  <th>Prompt</th>
                  <th>映射状态</th>
                  <th>启用</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((rule) => (
                  <tr key={rule.id}>
                    <td className="strong">{rule.ruleCode}</td>
                    <td>
                      <span className={`tag ${rule.priority === 'P1' ? 'orange' : 'blue'}`}>
                        {rule.priority ?? 'P0'}
                      </span>
                    </td>
                    <td>{rule.dimension}</td>
                    <td>{rule.issueType ?? '—'}</td>
                    <td>{rule.source}</td>
                    <td>{rule.module}</td>
                    <td>{rule.recordType}</td>
                    <td>{rule.score}</td>
                    <td>
                      <span className={`tag ${rule.severity === '高危' ? 'red' : 'orange'}`}>
                        {rule.severity}
                      </span>
                    </td>
                    <td>{rule.modifyMode}</td>
                    <td>{rule.promptId ?? '—'}</td>
                    <td>
                      <StatusTag value={rule.mappingStatus} />
                    </td>
                    <td>
                      <Switch
                        checked={rule.enabled}
                        disabled={
                          !canOperate || rule.priority === 'P1' || rule.mappingStatus !== '已映射'
                        }
                        label={`${rule.enabled ? '停用' : '启用'}${rule.ruleCode}`}
                        onChange={() => {
                          if (rule.priority === 'P1') {
                            push('P1规则当前仅记录规则资产，未开放启用')
                            return
                          }
                          if (rule.mappingStatus !== '已映射') {
                            push('未映射规则不得启用')
                            return
                          }
                          setRules((current) =>
                            current.map((item) =>
                              item.id === rule.id ? { ...item, enabled: !item.enabled } : item,
                            ),
                          )
                          push(rule.enabled ? '规则已停用' : '规则已启用')
                        }}
                      />
                    </td>
                    <td className="actions">
                      <button className="btn sm" type="button" onClick={() => setMappingTarget(rule)}>
                        查看映射
                      </button>
                      {canOperate ? (
                        <button className="btn sm" type="button" onClick={() => openEdit(rule)}>
                          <Pencil size={12} />
                          编辑
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal
        open={Boolean(mappingTarget)}
        title="规则映射"
        onClose={() => setMappingTarget(null)}
        footer={
          <button className="btn" type="button" onClick={() => setMappingTarget(null)}>
            关闭
          </button>
        }
      >
        {mappingTarget ? (
          <div className="detail-stack">
            <div className="detail-summary">
              <div>
                <span>规则编号</span>
                <strong>{mappingTarget.ruleCode}</strong>
              </div>
              <div>
                <span>优先级</span>
                <strong>{mappingTarget.priority ?? 'P0'}</strong>
              </div>
              <div>
                <span>问题类型</span>
                <strong>{mappingTarget.issueType ?? '—'}</strong>
              </div>
              <div>
                <span>问题等级</span>
                <StatusTag value={mappingTarget.severity} />
              </div>
              <div>
                <span>修改方式</span>
                <strong>{mappingTarget.modifyMode}</strong>
              </div>
              <div>
                <span>映射状态</span>
                <StatusTag value={mappingTarget.mappingStatus} />
              </div>
            </div>
            <div className="mapping-grid">
              <div>
                <span>文书模块</span>
                <strong>{mappingTarget.module}</strong>
              </div>
              <div>
                <span>定位字段</span>
                <strong>
                  {mappingTarget.module === '入院记录'
                    ? '现病史 / 中医诊断 / 治则治法'
                    : mappingTarget.module === '日常病程记录'
                      ? '检查结果 / 病情变化'
                      : '主要诊断 / 诊疗经过'}
                </strong>
              </div>
              <div>
                <span>证据来源</span>
                <strong>本次记录文书、检验、检查、病理与医嘱证据</strong>
              </div>
              <div>
                <span>执行角色</span>
                <strong>
                  {mappingTarget.executor === 'R'
                    ? '规则引擎'
                    : mappingTarget.executor === 'M'
                      ? '模型判断'
                      : '规则与模型协同'}
                </strong>
              </div>
              <div>
                <span>父需求</span>
                <strong>{mappingTarget.parentRequirement ?? '—'}</strong>
              </div>
              <div>
                <span>Prompt</span>
                <strong>{mappingTarget.promptId ?? '—'}</strong>
              </div>
              <div>
                <span>判断条件</span>
                <strong>{mappingTarget.judgeCondition ?? '待补充'}</strong>
              </div>
              <div>
                <span>AI判断说明</span>
                <strong>{mappingTarget.aiExplanationTemplate ?? '待补充'}</strong>
              </div>
            </div>
            <div className="detail-summary">
              <div>
                <span>证据来源</span>
                <strong>{mappingTarget.evidenceSources?.join('、') || '待补充'}</strong>
              </div>
              <div>
                <span>确认状态</span>
                <strong>{mappingTarget.status ?? '待确认'}</strong>
              </div>
            </div>
            <div className="notice warning">
              <TriangleAlert size={15} />
              <span>
                P1规则当前仅记录规则资产，不参与原型质控；未完成字段映射或修改方式确认的规则不会参与质控。
              </span>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={createOpen || Boolean(editTarget)}
        title={editTarget ? '编辑规则' : '新增规则'}
        onClose={() => {
          setCreateOpen(false)
          setEditTarget(null)
        }}
        footer={
          <>
            <button
              className="btn"
              type="button"
              onClick={() => {
                setCreateOpen(false)
                setEditTarget(null)
              }}
            >
              取消
            </button>
            <button className="btn primary" type="button" onClick={saveRule}>
              保存
            </button>
          </>
        }
      >
        <div className="form-grid">
          <label className="form-field">
            <span>规则编号</span>
            <input
              className="input"
              value={form.ruleCode}
              onChange={(event) => setForm({ ...form, ruleCode: event.target.value })}
            />
          </label>
          <label className="form-field">
            <span>来源</span>
            <input
              className="input"
              value={form.source}
              onChange={(event) => setForm({ ...form, source: event.target.value })}
            />
          </label>
          <label className="form-field">
            <span>优先级</span>
            <select
              className="select"
              value={form.priority}
              onChange={(event) =>
                setForm({ ...form, priority: event.target.value as NonNullable<QcRule['priority']> })
              }
            >
              <option value="P0">P0</option>
              <option value="P1">P1</option>
              <option value="P2">P2</option>
            </select>
          </label>
          <label className="form-field">
            <span>问题类型</span>
            <select
              className="select"
              value={form.issueType}
              onChange={(event) =>
                setForm({
                  ...form,
                  issueType: event.target.value as NonNullable<QcRule['issueType']>,
                })
              }
            >
              {ruleIssueTypes.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <label className="form-field">
            <span>父需求</span>
            <input
              className="input"
              value={form.parentRequirement}
              onChange={(event) => setForm({ ...form, parentRequirement: event.target.value })}
            />
          </label>
          <label className="form-field">
            <span>Prompt</span>
            <input
              className="input"
              value={form.promptId}
              onChange={(event) => setForm({ ...form, promptId: event.target.value })}
            />
          </label>
          <label className="form-field full">
            <span>质控维度</span>
            <input
              className="input"
              value={form.dimension}
              onChange={(event) => setForm({ ...form, dimension: event.target.value })}
            />
          </label>
          <label className="form-field full">
            <span>判断条件</span>
            <input
              className="input"
              value={form.judgeCondition}
              onChange={(event) => setForm({ ...form, judgeCondition: event.target.value })}
            />
          </label>
          <label className="form-field">
            <span>文书模块</span>
            <select className="select" value={form.module} onChange={(event) => setForm({ ...form, module: event.target.value })}>
              <option>入院记录</option>
              <option>日常病程记录</option>
              <option>出院记录</option>
              <option>病案首页</option>
              <option>通用</option>
            </select>
          </label>
          <label className="form-field">
            <span>问题等级</span>
            <select
              className="select"
              value={form.severity}
              onChange={(event) => setForm({ ...form, severity: event.target.value as QcRule['severity'] })}
            >
              <option value="高危">高危</option>
              <option value="需复核">需复核</option>
            </select>
          </label>
          <label className="form-field">
            <span>修改方式</span>
            <select
              className="select"
              value={form.modifyMode}
              onChange={(event) =>
                setForm({ ...form, modifyMode: event.target.value as QcRule['modifyMode'] })
              }
            >
              <option value="可一键修改">可一键修改</option>
              <option value="仅建议">仅建议</option>
              <option value="不可修改">不可修改</option>
            </select>
          </label>
          <label className="form-field">
            <span>映射状态</span>
            <select
              className="select"
              value={form.mappingStatus}
              onChange={(event) =>
                setForm({ ...form, mappingStatus: event.target.value as QcRule['mappingStatus'] })
              }
            >
              <option value="已映射">已映射</option>
              <option value="未映射">未映射</option>
            </select>
          </label>
        </div>
      </Modal>

      <Modal
        open={importOpen}
        title="导入规则"
        onClose={() => setImportOpen(false)}
        footer={
          <>
            <button className="btn" type="button" onClick={() => setImportOpen(false)}>
              取消
            </button>
            <button
              className="btn primary"
              type="button"
              disabled={!fileName}
              onClick={() => {
                setImportOpen(false)
                push('规则文件已进入解析，完成后可在列表核对')
              }}
            >
              开始导入
            </button>
          </>
        }
      >
        <div className="detail-stack">
          <label className="upload-box">
            <Import size={20} />
            <span>{fileName || '选择规则文件'}</span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={(event) => setFileName(event.target.files?.[0]?.name ?? '')}
            />
          </label>
          <div className="muted-text">导入后需核对规则编号、问题等级、修改方式与文书字段映射，确认后方可启用。</div>
        </div>
      </Modal>
    </div>
  )
}

type QcMainTab = 'pending' | 'issues' | 'rectify' | 'archived'

function perQcTab<T>(
  initialTab: QcMainTab,
  initialValue: T,
  fallback: T,
): Record<QcMainTab, T> {
  return {
    pending: initialTab === 'pending' ? initialValue : fallback,
    issues: initialTab === 'issues' ? initialValue : fallback,
    rectify: initialTab === 'rectify' ? initialValue : fallback,
    archived: initialTab === 'archived' ? initialValue : fallback,
  }
}
type RectifySubTab = 'pending' | 'review'
type QcRecordSort = 'submitTime' | 'scoreAsc' | 'highDesc'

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
  if (
    record.qcStatus === 'not_run' ||
    record.qcStatus === 'queued' ||
    record.qcStatus === 'running'
  ) {
    return '-'
  }
  return record.latestQcTime ?? '-'
}

function roundStatusLabel(status: RectificationMessage['status']) {
  return status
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
      ['待整改', '已整改待复核', '已申诉待复核'].includes(message.status),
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
  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  return (
    <div className="qc-table-footer">
      <span>共 {total} 条</span>
      {selectedCount != null ? <span>已选 {selectedCount} 条</span> : null}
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
          <ArrowLeft size={14} />
        </button>
        <button
          className="icon-btn"
          type="button"
          disabled={page >= pageCount}
          title={page >= pageCount ? '已是最后一页' : '下一页'}
          onClick={() => onPageChange(Math.min(pageCount, page + 1))}
        >
          <ArrowRight size={14} />
        </button>
      </span>
    </div>
  )
}

function QcEvidencePanel({
  issue,
  rule,
  onClose,
}: {
  issue: QcIssue | null
  rule?: QcRule
  onClose: () => void
}) {
  const showEvidenceSources =
    Boolean(issue?.evidence.some((item) => item.directory !== '规则依据')) &&
    rule?.executor !== 'R'
  const ruleModule = rule?.module ?? issue?.docName ?? '病历文书'
  const ruleRecordType =
    rule?.recordType ?? (issue?.docName.includes('门诊') ? '门诊病历' : '住院病历')
  return (
    <Drawer open={Boolean(issue)} title="问题依据" onClose={onClose}>
      {issue ? (
        <div className="evidence-drawer">
          <div className="evidence-head">
            <span className={`tag ${issue.severity === 'high' ? 'red' : 'orange'}`}>
              {issue.severity === 'high' ? '高危' : '需复核'}
            </span>
            <strong>{issue.title}</strong>
            <span>
              <em>问题位置</em>
              {issue.location}
            </span>
          </div>
          {showEvidenceSources ? (
            <div className="evidence-source-block">
              <h3>资料依据</h3>
              {(['本次记录', '历史资料'] as const).map((section) => {
                const sectionItems = issue.evidence.filter(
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
          <section className="evidence-group">
            <h4>规则依据</h4>
            <div className="rule-basis-card">
              <dl className="rule-meta-grid">
                <div>
                  <dt>规则ID</dt>
                  <dd>{rule?.ruleCode ?? issue.ruleCode}</dd>
                </div>
                <div>
                  <dt>质控维度</dt>
                  <dd>{rule?.dimension ?? '未映射规则'}</dd>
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
  )
}

export function QcRecordsPage({ type }: { type: 'outpatient' | 'inpatient' }) {
  const { can } = useAuth()
  const { push } = useToast()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const canOperate = can(
    type === 'outpatient' ? 'qc.outpatient.operate' : 'qc.inpatient.operate',
  )
  const [records, setRecords] = useState<PatientVisit[]>([])
  const [issues, setIssues] = useState<QcIssue[]>([])
  const [messages, setMessages] = useState<RectificationMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const initialTab = searchParams.get('tab')
  const initialRectifySub = searchParams.get('sub')
  const [activeTab, setActiveTab] = useState<QcMainTab>(
    initialTab === 'issues' || initialTab === 'rectify' || initialTab === 'archived'
      ? initialTab
      : 'pending',
  )
  const [rectifySub, setRectifySub] = useState<RectifySubTab>(
    initialRectifySub === 'review' ? 'review' : 'pending',
  )
  const [searchByTab, setSearchByTab] = useState(() =>
    perQcTab(activeTab, searchParams.get('q') ?? '', ''),
  )
  const [deptByTab, setDeptByTab] = useState(() =>
    perQcTab(activeTab, searchParams.get('dept') ?? 'all', 'all'),
  )
  const [qcFilter, setQcFilter] = useState(searchParams.get('qc') ?? 'all')
  const [processFilter, setProcessFilter] = useState<'all' | 'pending' | 'archive'>(() => {
    const initial = searchParams.get('process')
    return initial === 'pending' || initial === 'archive' ? initial : 'all'
  })
  const focusLsh = searchParams.get('focusLsh') ?? ''
  const [submitDateFrom, setSubmitDateFrom] = useState(searchParams.get('submitFrom') ?? '')
  const [submitDateTo, setSubmitDateTo] = useState(searchParams.get('submitTo') ?? '')
  const [scoreMin, setScoreMin] = useState(searchParams.get('scoreMin') ?? '')
  const [scoreMax, setScoreMax] = useState(searchParams.get('scoreMax') ?? '')
  const [issueSeverity, setIssueSeverity] = useState(searchParams.get('severity') ?? 'all')
  const [issueSubmitFrom, setIssueSubmitFrom] = useState(
    searchParams.get('issueSubmitFrom') ?? '',
  )
  const [issueSubmitTo, setIssueSubmitTo] = useState(
    searchParams.get('issueSubmitTo') ?? '',
  )
  const [issueQcFrom, setIssueQcFrom] = useState(searchParams.get('qcFrom') ?? '')
  const [issueQcTo, setIssueQcTo] = useState(searchParams.get('qcTo') ?? '')
  const [issueSort, setIssueSort] = useState<'severity' | 'latestQc'>(
    searchParams.get('issueSort') === 'latestQc' ? 'latestQc' : 'severity',
  )
  const [archiveDateFrom, setArchiveDateFrom] = useState(
    searchParams.get('archiveFrom') ?? '',
  )
  const [archiveDateTo, setArchiveDateTo] = useState(
    searchParams.get('archiveTo') ?? '',
  )
  const [archiveScoreMin, setArchiveScoreMin] = useState(
    searchParams.get('archiveScoreMin') ?? '',
  )
  const [archiveScoreMax, setArchiveScoreMax] = useState(
    searchParams.get('archiveScoreMax') ?? '',
  )
  const [archiveSort, setArchiveSort] = useState<
    'archiveTime' | 'scoreAsc' | 'highDesc'
  >(
    searchParams.get('archiveSort') === 'scoreAsc' ||
      searchParams.get('archiveSort') === 'highDesc'
      ? (searchParams.get('archiveSort') as 'scoreAsc' | 'highDesc')
      : 'archiveTime',
  )
  const initialSort = searchParams.get('sort')
  const [recordSort, setRecordSort] = useState<QcRecordSort>(
    initialSort === 'submitTime' ||
      initialSort === 'scoreAsc' ||
      initialSort === 'highDesc'
      ? initialSort
      : 'submitTime',
  )
  const [selected, setSelected] = useState<string[]>([])
  const [batchMode, setBatchMode] = useState<'qc' | 'archive' | null>(null)
  const [qcConfirmOpen, setQcConfirmOpen] = useState(false)
  const [archiveTargets, setArchiveTargets] = useState<PatientVisit[]>([])
  const [archiveSkipped, setArchiveSkipped] = useState(0)
  const [archiveSignature, setArchiveSignature] = useState(false)
  const [archiveRunning, setArchiveRunning] = useState(false)
  const [evidenceIssue, setEvidenceIssue] = useState<QcIssue | null>(null)
  const [recordPage, setRecordPage] = useState(Number(searchParams.get('page')) || 1)
  const focusHandledRef = useRef('')
  const [issuePage, setIssuePage] = useState(Number(searchParams.get('issuePage')) || 1)
  const [rectifyPage, setRectifyPage] = useState(Number(searchParams.get('rectifyPage')) || 1)
  const [archivedPage, setArchivedPage] = useState(Number(searchParams.get('archivedPage')) || 1)
  const [pageSizeByTab, setPageSizeByTab] = useState(() =>
    perQcTab(activeTab, Number(searchParams.get('pageSize')) || 10, 10),
  )
  const pageSize = pageSizeByTab[activeTab]
  const setPageForTab = (tab: QcMainTab, page: number) => {
    if (tab === 'pending') setRecordPage(page)
    else if (tab === 'issues') setIssuePage(page)
    else if (tab === 'rectify') setRectifyPage(page)
    else setArchivedPage(page)
  }
  const search = searchByTab[activeTab]
  const deptFilter = deptByTab[activeTab]
  const setSearch = (value: string) => {
    setSearchByTab((current) => ({ ...current, [activeTab]: value }))
    setPageForTab(activeTab, 1)
  }
  const setDeptFilter = (value: string) => {
    setDeptByTab((current) => ({ ...current, [activeTab]: value }))
    setPageForTab(activeTab, 1)
  }
  const setPageSize = (value: number) => {
    setPageSizeByTab((current) => ({ ...current, [activeTab]: value }))
    setPageForTab(activeTab, 1)
  }

  const load = () => {
    setLoading(true)
    setError('')
    Promise.all([
      dataService.listQcRecords(type),
      dataService.listAllIssues(),
      dataService.listMessages(),
    ])
      .then(([nextRecords, nextIssues, nextMessages]) => {
        setRecords(nextRecords)
        setIssues(nextIssues)
        setMessages(nextMessages)
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : '加载失败'))
      .finally(() => setLoading(false))
  }

  useEffect(load, [type])
  useEffect(() => {
    window.addEventListener('qc:patients-changed', load)
    return () => window.removeEventListener('qc:patients-changed', load)
  }, [type])

  const scopedLsh = useMemo(() => new Set(records.map((record) => record.lsh)), [records])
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
  const keyword = search.trim().toLowerCase()
  const matchesKeywordAndDept = (record: PatientVisit) =>
    (!keyword ||
      record.name.toLowerCase().includes(keyword) ||
      record.lsh.toLowerCase().includes(keyword)) &&
    (deptFilter === 'all' || record.dept === deptFilter)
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
    matchesKeywordAndDept(record) && matchesSubmitDate(record) && matchesScore(record)
  const sortRecords = (items: PatientVisit[]) =>
    items.slice().sort((a, b) => {
      if (recordSort === 'submitTime') {
        return (
          (b.submitTime ?? '').localeCompare(a.submitTime ?? '') ||
          b.visitTime.localeCompare(a.visitTime)
        )
      }
      if (recordSort === 'scoreAsc') {
        return (a.score ?? 101) - (b.score ?? 101)
      }
      if (recordSort === 'highDesc') {
        return b.highCount - a.highCount || (b.score ?? 0) - (a.score ?? 0)
      }
      return b.highCount - a.highCount || (b.score ?? 0) - (a.score ?? 0)
    })
  const activeLsh = useMemo(
    () =>
      new Set(
        Array.from(latestByLsh.values())
          .filter((message) => isActiveRound(message))
          .map((message) => message.lsh),
      ),
    [latestByLsh],
  )
  const firstFeedbackByLsh = useMemo(() => {
    const map = new Map<string, string>()
    scopedMessages.forEach((message) => {
      const current = map.get(message.lsh)
      if (!current || message.feedbackTime < current) {
        map.set(message.lsh, message.feedbackTime)
      }
    })
    return map
  }, [scopedMessages])
  const archiveReadyLsh = useMemo(
    () =>
      new Set(
        Array.from(latestByLsh.values())
          .filter((message) => message.status === '复核通过')
          .map((message) => message.lsh),
      ),
    [latestByLsh],
  )
  const workbenchRecords = useMemo(
    () =>
      sortRecords(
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
      submitDateFrom,
      submitDateTo,
      scoreMin,
      scoreMax,
      recordSort,
      activeLsh,
    ],
  )
  const pendingRecords = useMemo(
    () =>
      workbenchRecords.filter(
        (record) =>
          (processFilter === 'all' ||
            (processFilter === 'archive'
              ? managementProcessStatus(record) === '待归档'
              : managementProcessStatus(record) === '待处理')) &&
          (qcFilter === 'all' || record.qcStatus === qcFilter),
      ),
    [
      workbenchRecords,
      processFilter,
      qcFilter,
    ],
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
              matchesDateRange(record.latestQcTime, issueQcFrom, issueQcTo) &&
              (issueSeverity === 'all' || issue.severity === issueSeverity) &&
              record.qcStatus === 'done' &&
              record.archiveStatus !== 'archived' &&
              !activeLsh.has(record.lsh) &&
              !archiveReadyLsh.has(record.lsh) &&
              issue.status === 'open',
          )
        })
        .sort((a, b) => {
          if (issueSort === 'latestQc') {
            const aTime =
              records.find((record) => record.lsh === a.lsh)?.latestQcTime ?? ''
            const bTime =
              records.find((record) => record.lsh === b.lsh)?.latestQcTime ?? ''
            return bTime.localeCompare(aTime)
          }
          const level = Number(b.severity === 'high') - Number(a.severity === 'high')
          if (level !== 0) return level
          const aTime =
            records.find((record) => record.lsh === a.lsh)?.latestQcTime ?? ''
          const bTime =
            records.find((record) => record.lsh === b.lsh)?.latestQcTime ?? ''
          return bTime.localeCompare(aTime)
        }),
    [
      scopedIssues,
      records,
      search,
      deptFilter,
      issueSubmitFrom,
      issueSubmitTo,
      issueQcFrom,
      issueQcTo,
      issueSeverity,
      issueSort,
      activeLsh,
      archiveReadyLsh,
    ],
  )
  const rectifyRows = useMemo(
    () => {
      return Array.from(latestByLsh.values())
        .filter((message) => {
          const record = records.find((item) => item.lsh === message.lsh)
          return Boolean(record && matchesKeywordAndDept(record))
        })
        .filter((message) =>
          rectifySub === 'pending'
            ? message.status === '待整改'
            : message.status === '已整改待复核' || message.status === '已申诉待复核',
        )
        .sort((a, b) =>
          (firstFeedbackByLsh.get(b.lsh) ?? b.feedbackTime).localeCompare(
            firstFeedbackByLsh.get(a.lsh) ?? a.feedbackTime,
          ),
        )
    },
    [
      latestByLsh,
      scopedMessages,
      firstFeedbackByLsh,
      records,
      search,
      deptFilter,
      rectifySub,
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
        .sort((a, b) => {
          if (archiveSort === 'scoreAsc') {
            return (a.score ?? 101) - (b.score ?? 101)
          }
          if (archiveSort === 'highDesc') {
            return b.highCount - a.highCount || (b.score ?? 0) - (a.score ?? 0)
          }
          return (b.archiveTime ?? '').localeCompare(a.archiveTime ?? '')
        }),
    [
      records,
      search,
      deptFilter,
      archiveDateFrom,
      archiveDateTo,
      archiveScoreMin,
      archiveScoreMax,
      archiveSort,
    ],
  )

  useEffect(() => {
    setPageForTab(activeTab, 1)
  }, [
    qcFilter,
    processFilter,
    submitDateFrom,
    submitDateTo,
    scoreMin,
    scoreMax,
    issueSubmitFrom,
    issueSubmitTo,
    issueQcFrom,
    issueQcTo,
    issueSeverity,
    issueSort,
    archiveDateFrom,
    archiveDateTo,
    archiveScoreMin,
    archiveScoreMax,
    archiveSort,
    recordSort,
    rectifySub,
    type,
  ])

  useEffect(() => {
    setSelected([])
    setBatchMode(null)
  }, [
    search,
    deptFilter,
    qcFilter,
    processFilter,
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
  const pagedArchived = archivedRecords.slice(
    (archivedPage - 1) * pageSize,
    archivedPage * pageSize,
  )

  useEffect(() => {
    if (!focusLsh || activeTab !== 'pending' || loading) return
    const focusKey = `${focusLsh}:${processFilter}`
    if (focusHandledRef.current === focusKey) return
    const targetIndex = pendingRecords.findIndex((record) => record.lsh === focusLsh)
    if (targetIndex < 0) return
    const targetPage = Math.floor(targetIndex / pageSize) + 1
    if (recordPage !== targetPage) {
      setRecordPage(targetPage)
      return
    }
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
    processFilter,
    pendingRecords,
    pageSize,
    recordPage,
  ])

  const toggle = (lsh: string) =>
    setSelected((current) =>
      current.includes(lsh) ? current.filter((item) => item !== lsh) : [...current, lsh],
    )

  const buildReturnPath = () => {
    const params = new URLSearchParams({
      tab: activeTab,
      sub: rectifySub,
      q: search,
      dept: deptFilter,
      qc: qcFilter,
      process: processFilter,
      submitFrom: submitDateFrom,
      submitTo: submitDateTo,
      scoreMin,
      scoreMax,
      severity: issueSeverity,
      issueSubmitFrom,
      issueSubmitTo,
      qcFrom: issueQcFrom,
      qcTo: issueQcTo,
      issueSort,
      archiveFrom: archiveDateFrom,
      archiveTo: archiveDateTo,
      archiveScoreMin,
      archiveScoreMax,
      archiveSort,
      sort: recordSort,
      page: String(recordPage),
      issuePage: String(issuePage),
      rectifyPage: String(rectifyPage),
      archivedPage: String(archivedPage),
      pageSize: String(pageSize),
    })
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
    navigate(`/qc/records/${lsh}?${params.toString()}`)
  }

  const runSingleQc = async (record: PatientVisit) => {
    if (!canOperate) return
    try {
      await dataService.triggerManagementQcBatch([record.lsh])
      push(
        `已触发 ${record.name} 的质控，任务运行情况请在左侧质控任务下查看。`,
      )
      load()
    } catch (reason) {
      push(reason instanceof Error ? reason.message : 'AI质控发起失败')
    }
  }

  const cancelSingleQc = async (record: PatientVisit) => {
    if (!canOperate) return
    try {
      await dataService.cancelQc(record.lsh)
      push(`已取消 ${record.name} 的质控任务`)
      load()
    } catch (reason) {
      push(reason instanceof Error ? reason.message : '取消失败')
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
      push(`已触发 ${targets.length} 份质控，任务运行情况请在左侧质控任务下查看。`)
      setSelected([])
      setBatchMode(null)
      load()
    } catch (reason) {
      push(reason instanceof Error ? reason.message : 'AI质控发起失败')
    }
  }

  const archive = async () => {
    if (!archiveTargets.length || !archiveSignature) return
    setArchiveRunning(true)
    try {
      for (const record of archiveTargets) {
        await dataService.archivePatient(record.lsh)
      }
      push(`已完成电子签名并归档 ${archiveTargets.length} 份病历`)
      setArchiveTargets([])
      setArchiveSkipped(0)
      setArchiveSignature(false)
      setSelected([])
      setBatchMode(null)
      load()
    } catch (reason) {
      push(reason instanceof Error ? reason.message : '归档失败')
    } finally {
      setArchiveRunning(false)
    }
  }

  if (loading) return <LoadingState label="正在加载质控病历" />
  if (error) return <ErrorState description={error} onRetry={load} />

  const title = type === 'outpatient' ? '门诊质控处理' : '住院质控处理'
  const doctorLabel = type === 'outpatient' ? '接诊医师' : '经治医师'
  const visitTimeLabel = type === 'outpatient' ? '接诊时间' : '入院时间'
  const selectedRecords = records.filter((record) => selected.includes(record.lsh))
  const qcEligibleRecords = selectedRecords.filter((record) =>
    canRerunManagementQc(record, latestByLsh.get(record.lsh)),
  )
  const selectedRerunCount = qcEligibleRecords.filter(
    (record) => record.qcStatus === 'done',
  ).length
  const archiveEligibleRecords = selectedRecords.filter(
    (record) =>
      canArchiveManagementRecord(record, latestByLsh.get(record.lsh)),
  )
  const canSelectForBatch = (record: PatientVisit) => {
    if (batchMode === null) return false
    return batchMode === 'qc'
      ? canRerunManagementQc(record, latestByLsh.get(record.lsh))
      : canArchiveManagementRecord(record, latestByLsh.get(record.lsh))
  }
  const batchHint =
    batchMode === null
      ? '请选择批量操作后，再勾选符合条件的病历。'
      : selectedRecords.length === 0
        ? batchMode === 'qc'
          ? '请勾选待处理或未复核的待归档病历；排队中/质控中不可选。'
          : '请勾选已完成质控、且未在整改或复核中的病历。'
        : batchMode === 'qc'
          ? `已选 ${qcEligibleRecords.length} 份可重新质控的病历。`
          : `已选 ${selectedRecords.length} 份可归档病历。`
  const archiveIssueSummary = archiveTargets.reduce(
    (summary, record) => {
      const open = scopedIssues.filter(
        (issue) => issue.lsh === record.lsh && issue.status === 'open',
      )
      return {
        high: summary.high + open.filter((issue) => issue.severity === 'high').length,
        review: summary.review + open.filter((issue) => issue.severity === 'review').length,
        total: summary.total + open.length,
      }
    },
    { high: 0, review: 0, total: 0 },
  )

  return (
    <div className="page-stack qc-records-page">
      <PageHeading title={title} />

      <section className="panel qc-records-panel">
        <div className="sub-tabs">
          {[
            { key: 'pending' as const, label: `质控与归档（${workbenchRecords.length}）` },
            { key: 'issues' as const, label: `问题明细（${issueRows.length}）` },
            {
              key: 'rectify' as const,
              label: `整改与复核（${
                Array.from(latestByLsh.values()).filter((message) =>
                  ['待整改', '已整改待复核', '已申诉待复核'].includes(message.status),
                ).length
              }）`,
            },
            { key: 'archived' as const, label: `已归档（${archivedRecords.length}）` },
          ].map((tab) => (
            <button
              key={tab.key}
              className={`sub-tab ${activeTab === tab.key ? 'active' : ''}`}
              type="button"
              onClick={() => setActiveTab(tab.key)}
            >
              {tab.label}
            </button>
          ))}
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
          <select className="select" value={deptFilter} onChange={(event) => setDeptFilter(event.target.value)}>
            <option value="all">全部科室</option>
            {departments.map((dept) => (
              <option key={dept} value={dept}>{dept}</option>
            ))}
          </select>
          {activeTab === 'pending' ? (
            <>
              <select
                className="select"
                value={processFilter}
                onChange={(event) =>
                  setProcessFilter(event.target.value as 'all' | 'pending' | 'archive')
                }
                aria-label="处理状态"
              >
                <option value="all">全部处理状态</option>
                <option value="pending">待处理</option>
                <option value="archive">待归档</option>
              </select>
              <select className="select" value={qcFilter} onChange={(event) => setQcFilter(event.target.value)}>
                <option value="all">全部质控状态</option>
                <option value="not_run">未质控</option>
                <option value="queued">排队中</option>
                <option value="running">质控中</option>
                <option value="done">已质控</option>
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
              <div className="filter-score-range">
                <span>得分</span>
                <input
                  className="input"
                  type="number"
                  min="0"
                  max="100"
                  placeholder="最低"
                  aria-label="最低得分"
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
                  aria-label="最高得分"
                  value={scoreMax}
                  onChange={(event) => setScoreMax(event.target.value)}
                />
              </div>
              <select
                className="select"
                value={recordSort}
                onChange={(event) => setRecordSort(event.target.value as QcRecordSort)}
                aria-label="排序方式"
              >
                <option value="submitTime">提交时间（最新在前）</option>
                <option value="scoreAsc">质控得分（低到高）</option>
                <option value="highDesc">高危问题数（多到少）</option>
              </select>
              <button
                className="btn"
                type="button"
                onClick={() => {
                  setSearch('')
                  setDeptFilter('all')
                  setProcessFilter('all')
                  setQcFilter('all')
                  setSubmitDateFrom('')
                  setSubmitDateTo('')
                  setScoreMin('')
                  setScoreMax('')
                  setRecordSort('submitTime')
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
              <div className="filter-date-range">
                <span>质控时间</span>
                <input
                  className="input"
                  type="date"
                  aria-label="问题质控时间起"
                  title="按最新质控时间筛选"
                  value={issueQcFrom}
                  onChange={(event) => setIssueQcFrom(event.target.value)}
                />
                <span>至</span>
                <input
                  className="input"
                  type="date"
                  aria-label="问题质控时间止"
                  title="按最新质控时间筛选"
                  value={issueQcTo}
                  onChange={(event) => setIssueQcTo(event.target.value)}
                />
              </div>
              <select
                className="select"
                value={issueSort}
                onChange={(event) =>
                  setIssueSort(event.target.value as 'severity' | 'latestQc')
                }
                aria-label="问题排序方式"
              >
                <option value="severity">高危优先</option>
                <option value="latestQc">最新质控时间（最新在前）</option>
              </select>
              <button
                className="btn"
                type="button"
                onClick={() => {
                  setSearch('')
                  setDeptFilter('all')
                  setIssueSeverity('all')
                  setIssueSubmitFrom('')
                  setIssueSubmitTo('')
                  setIssueQcFrom('')
                  setIssueQcTo('')
                  setIssueSort('severity')
                }}
              >
                重置
              </button>
            </>
          ) : activeTab === 'rectify' ? (
            <>
              <button
                className="btn"
                type="button"
                onClick={() => {
                  setSearch('')
                  setDeptFilter('all')
                }}
              >
                重置
              </button>
            </>
          ) : activeTab === 'archived' ? (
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
              <div className="filter-score-range">
                <span>得分</span>
                <input
                  className="input"
                  type="number"
                  min="0"
                  max="100"
                  placeholder="最低"
                  aria-label="归档最低得分"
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
                  aria-label="归档最高得分"
                  value={archiveScoreMax}
                  onChange={(event) => setArchiveScoreMax(event.target.value)}
                />
              </div>
              <select
                className="select"
                value={archiveSort}
                onChange={(event) =>
                  setArchiveSort(
                    event.target.value as 'archiveTime' | 'scoreAsc' | 'highDesc',
                  )
                }
                aria-label="归档排序方式"
              >
                <option value="archiveTime">归档时间（最新在前）</option>
                <option value="scoreAsc">质控得分（低到高）</option>
                <option value="highDesc">高危问题数（多到少）</option>
              </select>
              <button
                className="btn"
                type="button"
                onClick={() => {
                  setSearch('')
                  setDeptFilter('all')
                  setArchiveDateFrom('')
                  setArchiveDateTo('')
                  setArchiveScoreMin('')
                  setArchiveScoreMax('')
                  setArchiveSort('archiveTime')
                }}
              >
                重置
              </button>
            </>
          ) : null}
        </div>

        {activeTab === 'pending' ? (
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
              <button
                className={`btn sm batch-qc-btn ${batchMode === 'qc' ? 'is-active' : ''}`}
                type="button"
                disabled={!canOperate}
                title={
                  batchMode === 'qc' && qcEligibleRecords.length === 0
                    ? '再次点击退出批量AI质控'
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
                批量AI质控
                {batchMode === 'qc' && qcEligibleRecords.length > 0
                  ? `（${qcEligibleRecords.length}）`
                  : ''}
              </button>
              <button
                className={`btn sm batch-archive-btn ${
                  batchMode === 'archive' ? 'is-active' : ''
                }`}
                type="button"
                disabled={!canOperate}
                title={
                  batchMode === 'archive' && selectedRecords.length === 0
                    ? '再次点击退出批量归档'
                    : undefined
                }
                onClick={() => {
                  if (batchMode !== 'archive') {
                    setBatchMode('archive')
                    setSelected([])
                    return
                  }
                  if (archiveEligibleRecords.length > 0) {
                    setArchiveSignature(false)
                    setArchiveSkipped(
                      selectedRecords.length - archiveEligibleRecords.length,
                    )
                    setArchiveTargets(archiveEligibleRecords)
                    return
                  }
                  setBatchMode(null)
                }}
              >
                <Archive size={14} />
                批量归档
                {batchMode === 'archive' && archiveEligibleRecords.length > 0
                  ? `（${archiveEligibleRecords.length}）`
                  : ''}
              </button>
            </div>
            <span className="selection-hint">{batchHint}</span>
          </div>
        ) : null}

        {activeTab === 'pending' ? (
          pendingRecords.length === 0 ? (
            <EmptyState
              title={
                processFilter === 'archive'
                  ? '暂无待归档病历'
                  : processFilter === 'pending'
                    ? '暂无待处理病历'
                    : '暂无可处理病历'
              }
            />
          ) : (
            <>
              <div className="data-table-wrap">
                <table className="data-table">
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
                      <th>处理状态</th>
                      <th>质控状态</th>
                      <th>复核结果</th>
                      <th>最新质控时间</th>
                      <th>质控得分</th>
                      <th>高危</th>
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
                        <td className="strong">{record.lsh}</td>
                        <td>{record.name}</td>
                        <td>{record.dept}</td>
                        <td>{record.doctorName}</td>
                        <td>{record.submitTime ?? '-'}</td>
                        <td>
                          <StatusTag value={managementProcessStatus(record)} />
                        </td>
                        <td><StatusTag value={qcStatusLabel(record.qcStatus)} /></td>
                        <td>
                          {latestByLsh.get(record.lsh)?.status === '复核通过' ? (
                            <StatusTag value="复核通过" />
                          ) : (
                            '-'
                          )}
                        </td>
                        <td>{latestQcTimeLabel(record)}</td>
                        <td>{record.qcStatus === 'done' ? record.score ?? '-' : '-'}</td>
                        <td>
                          {record.qcStatus === 'done' ? (
                            <span className="tag red">{record.highCount}</span>
                          ) : (
                            '-'
                          )}
                        </td>
                        <td className="actions">
                          {record.qcStatus === 'queued' ||
                          record.qcStatus === 'running' ? (
                            <button
                              className="btn sm"
                              type="button"
                              disabled={!canOperate}
                              onClick={() => void cancelSingleQc(record)}
                            >
                              取消质控
                            </button>
                          ) : record.qcStatus === 'done' ? (
                            <>
                              {canRerunManagementQc(
                                record,
                                latestByLsh.get(record.lsh),
                              ) ? (
                                <button
                                  className="btn sm batch-qc-btn"
                                  type="button"
                                  disabled={!canOperate}
                                  onClick={() => void runSingleQc(record)}
                                >
                                  重新质控
                                </button>
                              ) : null}
                              {latestByLsh.get(record.lsh)?.status !== '复核通过' ? (
                                <button
                                  className="btn sm action-review-btn"
                                  type="button"
                                  onClick={() => openRecord(record.lsh, 'rectification')}
                                >
                                  整改处理
                                </button>
                              ) : null}
                              {canArchiveManagementRecord(
                                record,
                                latestByLsh.get(record.lsh),
                              ) ? (
                                <button
                                  className="btn sm batch-archive-btn"
                                  type="button"
                                  disabled={!canOperate}
                                  onClick={() => {
                                    setArchiveSignature(false)
                                    setArchiveSkipped(0)
                                    setArchiveTargets([record])
                                  }}
                                >
                                  <Archive size={12} />
                                  提交归档
                                </button>
                              ) : null}
                            </>
                          ) : (
                            <button
                              className="btn sm batch-qc-btn"
                              type="button"
                              disabled={!canOperate}
                              onClick={() => {
                                void runSingleQc(record)
                              }}
                            >
                              {record.qcStatus === 'not_run' ? '发起质控' : '重新质控'}
                            </button>
                          )}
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
          )
        ) : null}

        {activeTab === 'issues' ? (
          issueRows.length === 0 ? (
            <EmptyState title="暂无问题明细" />
          ) : (
            <>
              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>级别</th>
                      <th>问题名称</th>
                      <th>AI判断说明</th>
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
                        <tr key={issue.id}>
                          <td>
                            <span className={`tag ${issue.severity === 'high' ? 'red' : 'orange'}`}>
                              {issue.severity === 'high' ? '高危' : '需复核'}
                            </span>
                          </td>
                          <td className="strong">{issue.title}</td>
                          <td>{issue.aiExplanation}</td>
                          <td>{issue.lsh}</td>
                          <td>{record?.name ?? '-'}</td>
                          <td>{record?.dept ?? '-'}</td>
                          <td>{record?.doctorName ?? '-'}</td>
                          <td>{record?.submitTime ?? '-'}</td>
                          <td>{record ? latestQcTimeLabel(record) : '-'}</td>
                          <td className="actions">
                            <button
                              className="btn sm"
                              type="button"
                              onClick={() =>
                                openRecord(issue.lsh, 'rectification', { issue: issue.id })
                              }
                            >
                              整改处理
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
          )
        ) : null}

        {activeTab === 'rectify' ? (
          <>
            <div className="sub-tabs" style={{ margin: '4px 0 10px', padding: 0, border: 0 }}>
              <button
                className={`sub-tab ${rectifySub === 'pending' ? 'active' : ''}`}
                type="button"
                onClick={() => setRectifySub('pending')}
              >
                待整改（{Array.from(latestByLsh.values()).filter((message) => message.status === '待整改').length}）
              </button>
              <button
                className={`sub-tab ${rectifySub === 'review' ? 'active' : ''}`}
                type="button"
                onClick={() => setRectifySub('review')}
              >
                待复核（{Array.from(latestByLsh.values()).filter((message) => ['已整改待复核', '已申诉待复核'].includes(message.status)).length}）
              </button>
            </div>
            {rectifyRows.length === 0 ? (
              <EmptyState title={rectifySub === 'pending' ? '暂无待整改病历' : '暂无待复核病历'} />
            ) : (
              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>流水号</th>
                      <th>患者姓名</th>
                      <th>科室</th>
                      <th>{doctorLabel}</th>
                      <th>整改轮次</th>
                      <th>标注问题数</th>
                      <th>状态</th>
                      <th>质控反馈时间</th>
                      <th>质控反馈说明</th>
                      <th>最新提交时间</th>
                      <th>医生整改说明</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedRectify.map((message) => {
                      const record = records.find((item) => item.lsh === message.lsh)
                      const feedback = rectificationRoundIntro(message, scopedMessages)
                      return (
                        <tr key={message.id}>
                          <td className="strong">{message.lsh}</td>
                          <td>{message.patientName}</td>
                          <td>{record?.dept ?? '-'}</td>
                          <td>{message.doctorName}</td>
                          <td>第 {message.roundNo} 轮</td>
                          <td>{message.markedIssueIds?.length ?? 0}</td>
                          <td><StatusTag value={roundStatusLabel(message.status)} /></td>
                          <td>{feedback.time}</td>
                          <td>{feedback.text}</td>
                          <td>{message.doctorSubmitTime ?? '-'}</td>
                          <td>{message.doctorNote ?? '-'}</td>
                          <td className="actions">
                            {rectifySub === 'pending' ? (
                              <button
                                className="btn sm"
                                type="button"
                                onClick={() =>
                                  openRecord(message.lsh, 'view', { round: message.roundId })
                                }
                              >
                                查看病历
                              </button>
                            ) : (
                              <button
                                className="btn sm"
                                type="button"
                                onClick={() =>
                                  openRecord(message.lsh, 'review', { round: message.roundId })
                                }
                              >
                                复核
                              </button>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {rectifyRows.length > 0 ? (
              <QcTablePagination
                total={rectifyRows.length}
                page={rectifyPage}
                pageSize={pageSize}
                onPageChange={setRectifyPage}
                onPageSizeChange={setPageSize}
              />
            ) : null}
          </>
        ) : null}

        {activeTab === 'archived' ? (
          archivedRecords.length === 0 ? (
            <EmptyState title="暂无已归档病历" />
          ) : (
            <>
              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>流水号</th>
                      <th>患者姓名</th>
                      <th>科室</th>
                      <th>{doctorLabel}</th>
                      <th>质控得分</th>
                      <th>高危</th>
                      <th>最新质控时间</th>
                      <th>归档时间</th>
                      <th>归档人</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedArchived.map((record) => (
                      <tr key={record.lsh}>
                        <td className="strong">{record.lsh}</td>
                        <td>{record.name}</td>
                        <td>{record.dept}</td>
                        <td>{record.doctorName}</td>
                        <td>{record.score ?? '-'}</td>
                        <td><span className="tag red">{record.highCount}</span></td>
                        <td>{record.latestQcTime ?? '-'}</td>
                        <td>{record.archiveTime ?? '-'}</td>
                        <td>{record.archiveOperator ?? '王敏'}</td>
                        <td>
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
          )
        ) : null}
      </section>

      <ConfirmDialog
        open={qcConfirmOpen}
        title="批量AI质控"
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
            <span>其中重新质控</span>
            <strong>{selectedRerunCount} 份</strong>
          </div>
          <div>
            <span>任务运行</span>
            <strong>创建患者级质控任务，请在左侧质控任务下查看运行情况。</strong>
          </div>
        </div>
      </ConfirmDialog>

      <Modal
        open={archiveTargets.length > 0}
        title="电子签名并归档"
        onClose={() => {
          setArchiveTargets([])
          setArchiveSkipped(0)
          setArchiveSignature(false)
        }}
        footer={
          <>
            <button
              className="btn"
              type="button"
              onClick={() => {
                setArchiveTargets([])
                setArchiveSkipped(0)
                setArchiveSignature(false)
              }}
            >
              取消
            </button>
            <button
              className="btn primary"
              type="button"
              disabled={!archiveSignature || archiveRunning}
              onClick={archive}
            >
              {archiveRunning ? '归档中' : '确认签名并归档'}
            </button>
          </>
        }
      >
        <div className="detail-stack">
          {archiveSkipped > 0 ? (
            <div className="notice warning">
              <TriangleAlert size={15} />
              <span>
                已跳过 {archiveSkipped} 份未完成质控或处于整改/复核中的病历，仅归档符合条件的病历。
              </span>
            </div>
          ) : null}
          <div className="confirm-summary">
            <div>
              <span>归档病历</span>
              <strong>{archiveTargets.length} 份</strong>
            </div>
            <div>
              <span>未关闭问题</span>
              <strong>{archiveIssueSummary.total} 项（高危 {archiveIssueSummary.high} / 需复核 {archiveIssueSummary.review}）</strong>
            </div>
            <div>
              <span>归档后</span>
              <strong>病历只读，不再允许编辑与重新质控。</strong>
            </div>
          </div>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>患者</th>
                  <th>流水号</th>
                  <th>科室</th>
                  <th>医师</th>
                  <th>质控得分</th>
                  <th>未关闭问题</th>
                </tr>
              </thead>
              <tbody>
                {archiveTargets.map((record) => {
                  const open = scopedIssues.filter(
                    (issue) => issue.lsh === record.lsh && issue.status === 'open',
                  )
                  return (
                    <tr key={record.lsh}>
                      <td>{record.name}</td>
                      <td>{record.lsh}</td>
                      <td>{record.dept}</td>
                      <td>{record.doctorName}</td>
                      <td>{record.score ?? '-'}</td>
                      <td>{open.length}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <label className="check-line">
            <input
              type="checkbox"
              checked={archiveSignature}
              onChange={(event) => setArchiveSignature(event.target.checked)}
            />
            <span>确认以本人电子签名执行本次归档。</span>
          </label>
        </div>
      </Modal>

      <QcEvidencePanel issue={evidenceIssue} onClose={() => setEvidenceIssue(null)} />
    </div>
  )
}

const qcCategoryOrder = ['病案首页', '病历文书', '检验', '检查', '病理'] as const
const qcDocumentModuleOrder = [
  '入院文书',
  '病程记录',
  '出院文书',
  '门诊文书',
  '门诊手术',
  '门诊麻醉',
]
const qcDocumentNameOrder = [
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

function qcDocumentOrderIndex(order: string[], value: string) {
  const index = order.indexOf(value)
  return index === -1 ? 99 : index
}

function QcDocumentTree({
  documents,
  selectedDocId,
  onSelect,
}: {
  documents: DocumentNode[]
  selectedDocId: string
  onSelect: (id: string) => void
}) {
  const current = documents.filter((doc) => doc.contextKind === 'current')
  const history = documents.filter((doc) => doc.contextKind === 'history')
  const historyGroups = Array.from(
    history.reduce((groups, doc) => {
      const existing = groups.get(doc.visitKey)
      groups.set(doc.visitKey, [...(existing ?? []), doc])
      return groups
    }, new Map<string, DocumentNode[]>()),
  ).sort((a, b) => (b[1][0]?.visitTime ?? '').localeCompare(a[1][0]?.visitTime ?? ''))

  const renderDocButtons = (docs: DocumentNode[]) =>
    docs
      .slice()
      .sort(
        (a, b) =>
          qcDocumentOrderIndex(qcDocumentNameOrder, a.name) -
            qcDocumentOrderIndex(qcDocumentNameOrder, b.name) ||
          a.name.localeCompare(b.name, 'zh-CN'),
      )
      .map((doc) => (
        <button
          key={doc.id}
          type="button"
          className={`tree-node ${doc.id === selectedDocId ? 'active' : ''}`}
          onClick={() => onSelect(doc.id)}
        >
          <FileText size={12} className="tree-node-icon" />
          <span className="tree-node-label">{doc.name}</span>
        </button>
      ))

  const renderDocs = (docs: DocumentNode[]) =>
    qcCategoryOrder.map((category) => {
      const categoryDocs = docs.filter((doc) => doc.category === category)
      if (categoryDocs.length === 0) return null
      if (category !== '病历文书') {
        return (
          <details className="tree-disclosure level-2 tree-category" key={category} open>
            <summary className="tree-disclosure-toggle">{category}</summary>
            <div className="tree-disclosure-children">{renderDocButtons(categoryDocs)}</div>
          </details>
        )
      }
      const modules = Array.from(new Set(categoryDocs.map((doc) => doc.module))).sort(
        (a, b) =>
          qcDocumentOrderIndex(qcDocumentModuleOrder, a) -
          qcDocumentOrderIndex(qcDocumentModuleOrder, b),
      )
      return (
        <details className="tree-disclosure level-2 tree-category" key={category} open>
          <summary className="tree-disclosure-toggle">{category}</summary>
          <div className="tree-disclosure-children">
            {modules.map((module) => (
              <details className="tree-disclosure level-3 tree-module" key={module} open>
                <summary className="tree-disclosure-toggle">{module}</summary>
                <div className="tree-disclosure-children">
                  {renderDocButtons(categoryDocs.filter((doc) => doc.module === module))}
                </div>
              </details>
            ))}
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
        <summary className="tree-disclosure-toggle">本次记录</summary>
        <div className="tree-disclosure-children">{renderDocs(current)}</div>
      </details>
      <details className="tree-disclosure level-1 tree-group">
        <summary className="tree-disclosure-toggle">历史资料</summary>
        <div className="tree-disclosure-children">
          {historyGroups.length > 0 ? (
            historyGroups.map(([visitKey, docs]) => (
              <details className="tree-disclosure level-2 tree-visit" key={visitKey}>
                <summary className="tree-disclosure-toggle">
                  {docs[0]?.visitTime} · {docs[0]?.dept} · {visitKey}
                </summary>
                <div className="tree-disclosure-children">{renderDocs(docs)}</div>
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
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { push } = useToast()
  const context = searchParams.get('context') ?? 'view'
  const roundId = searchParams.get('round') ?? ''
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
  const [confirm, setConfirm] = useState<'return' | 'reject' | 'approve' | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const load = () => {
    setLoading(true)
    setError('')
    Promise.all([
      dataService.getPatient(lsh),
      dataService.getDocuments(lsh),
      dataService.getIssues(lsh),
      dataService.listPatientRounds(lsh),
      dataService.listRules(),
    ])
      .then(([nextPatient, nextDocuments, nextIssues, nextRounds, nextRules]) => {
        setPatient(nextPatient)
        setDocuments(nextDocuments)
        setIssues(nextIssues)
        setRounds(nextRounds)
        setRules(nextRules)
        setSelectedDocId((current) => current || nextDocuments[0]?.id || '')
        const round = nextRounds.find((item) => item.roundId === roundId) ?? nextRounds[0]
        setMarkedIssueIds(round?.markedIssueIds ?? [])
        setFeedbackNote('')
        if (focusIssueId) {
          const issue = nextIssues.find((item) => item.id === focusIssueId)
          if (issue) {
            setSelectedDocId(issue.docId)
            setHighlight({
              docId: issue.docId,
              fieldKey: issue.targetFieldKey,
              severity: issue.severity,
            })
            if (context === 'rectification') {
              setMarkedIssueIds((current) => Array.from(new Set([...current, issue.id])))
            }
          }
        }
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : '加载失败'))
      .finally(() => setLoading(false))
  }

  useEffect(load, [lsh, roundId, focusIssueId])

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
    setSelectedDocId(issue.docId)
    setHighlight({
      docId: issue.docId,
      fieldKey: issue.targetFieldKey,
      severity: issue.severity,
    })
  }

  const round = rounds.find((item) => item.roundId === roundId) ?? rounds[0]
  const roundIssues = round
    ? issues
        .filter((issue) =>
          round.issueIds?.length ? round.issueIds.includes(issue.id) : issue.lsh === lsh,
        )
        .sort((a, b) => Number(b.severity === 'high') - Number(a.severity === 'high'))
    : issues
  const roundHistory = rounds
    .slice()
    .sort((a, b) => b.roundNo - a.roundNo || b.feedbackTime.localeCompare(a.feedbackTime))
  const selectedDoc = documents.find((doc) => doc.id === selectedDocId)
  const highCount = roundIssues.filter((issue) => issue.severity === 'high').length
  const reviewCount = roundIssues.filter((issue) => issue.severity === 'review').length
  const canEditNote = context === 'rectification' || context === 'review'
  const canMark = context === 'rectification' || context === 'review'

  useEffect(() => {
    if (!focusIssueId) return
    const timer = window.setTimeout(() => {
      document
        .querySelector(`[data-issue-id="${focusIssueId}"]`)
        ?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    }, 0)
    return () => window.clearTimeout(timer)
  }, [focusIssueId, round?.roundId])

  const submit = async () => {
    if (
      (confirm === 'approve' || confirm === 'reject' || confirm === 'return') &&
      feedbackNote.trim().length < 4
    ) {
      push('请填写复核意见或整改反馈说明')
      return
    }
    setSubmitting(true)
    try {
      if (confirm === 'return') {
        await dataService.returnForRectification(lsh, feedbackNote, markedIssueIds)
        push('已退回医生整改')
      } else if (confirm === 'approve' && round) {
        await dataService.reviewRectification(
          round.id,
          '复核通过',
          feedbackNote,
          markedIssueIds,
        )
        push('复核通过，病历已进入待归档')
      } else if (confirm === 'reject' && round) {
        await dataService.reviewRectification(round.id, '退回整改', feedbackNote, markedIssueIds)
        push('已退回整改并生成新一轮次')
      }
      setConfirm(null)
      const backPath =
        returnTo ||
        `/qc/${patient?.visitType === 'outpatient' ? 'outpatient' : 'inpatient'}`
      if (confirm === 'approve') {
        const target = new URL(backPath, window.location.origin)
        target.searchParams.set('tab', 'pending')
        target.searchParams.set('sub', 'pending')
        target.searchParams.set('process', 'archive')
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

  const backToList = () =>
    navigate(
      returnTo ||
        `/qc/${patient?.visitType === 'outpatient' ? 'outpatient' : 'inpatient'}`,
    )
  const returnTab = new URL(returnTo, window.location.origin).searchParams.get('tab')
  const backLabel =
    returnTo.startsWith('/qc/scheduled-runs')
      ? '返回批次详情'
      : returnTo.startsWith('/qc/tasks')
      ? '返回质控任务'
      : returnTab === 'rectify'
      ? '返回整改与复核'
      : returnTab === 'issues'
        ? '返回问题明细'
        : returnTab === 'archived'
          ? '返回已归档'
          : '返回质控与归档'

  if (loading) return <LoadingState label="正在加载病历质控详情" />
  if (error || !patient) return <ErrorState description={error} onRetry={load} />

  return (
    <div className="page-stack">
      <PageHeading
        title="病历质控详情"
        actions={
          <button
            className="btn"
            type="button"
            onClick={() =>
              navigate(
                returnTo ||
                  `/qc/${patient.visitType === 'outpatient' ? 'outpatient' : 'inpatient'}`,
              )
            }
          >
            <ArrowLeft size={14} />
            {backLabel}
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
              <span>{patient.sex} · {patient.age}岁</span>
              {patient.bedNo ? <span>{patient.bedNo}</span> : null}
            </div>
          </div>
          <div className="record-main" style={{ display: 'block' }}>
            <QcDocumentTree
              documents={documents}
              selectedDocId={selectedDocId}
              onSelect={setSelectedDocId}
            />
          </div>
        </section>

        <section className="record-panel">
          <div className="record-context">
            <div className="record-context-main">
              <div className="patient-title">
                <h2>{selectedDoc?.name ?? '文书'}</h2>
              </div>
            </div>
          </div>
          <div className="doc-body">
            <div className="field-group">
              <h4>文书内容</h4>
              <div className="field-grid" style={{ gridTemplateColumns: '1fr' }}>
                {selectedDoc?.fields.map((field) => (
                  <div
                    className={`field-row ${
                      highlight?.docId === selectedDoc.id && highlight.fieldKey === field.key
                        ? `field-highlight ${highlight.severity}`
                        : ''
                    }`}
                    data-field-key={field.key}
                    key={field.key}
                  >
                    <label>{field.label}</label>
                    <div className="field-value">{field.value}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <aside className="record-panel assist-panel">
          <div className="assist-tabs" style={{ gridTemplateColumns: '1fr' }}>
            <button type="button" className="active">AI质控</button>
          </div>
          <div className="assist-body">
            <div
              className="quality-metrics"
              style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}
            >
              <div className="quality-metric red">
                <strong>{highCount}</strong>
                <span>高危</span>
              </div>
              <div className="quality-metric orange">
                <strong>{reviewCount}</strong>
                <span>需复核</span>
              </div>
            </div>

            {roundHistory.length > 0 ? (
              <div className="rectification-history">
                {roundHistory.map((item) => {
                  const intro = rectificationRoundIntro(item, rounds)
                  const isLatestRound = item.roundNo === roundHistory[0]?.roundNo
                  return (
                    <section className="rectification-history-card" key={item.id}>
                      <header>
                        <strong>第 {item.roundNo} 轮</strong>
                        {isLatestRound ? (
                          <StatusTag value={roundStatusLabel(item.status)} />
                        ) : null}
                      </header>
                      <div className="rectification-history-row">
                        <span>{intro.label}</span>
                        <p>{intro.text}</p>
                        <time>{intro.time}</time>
                      </div>
                      {item.doctorNote ? (
                        <div className="rectification-history-row">
                          <span>医生整改说明</span>
                          <p>{item.doctorNote}</p>
                          <time>{item.doctorSubmitTime ?? '-'}</time>
                        </div>
                      ) : null}
                      {item.reviewNote || item.reviewTime ? (
                        <div className="rectification-history-row">
                          <span>本轮复核意见</span>
                          <p>{item.reviewNote || '-'}</p>
                          <time>
                            {item.reviewer ?? '-'} · {item.reviewTime ?? '-'}
                          </time>
                        </div>
                      ) : null}
                    </section>
                  )
                })}
              </div>
            ) : null}

            {roundIssues.map((issue) => {
              const marked = markedIssueIds.includes(issue.id) || Boolean(issue.marked)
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
                  <div className="issue-title">
                    {canMark ? (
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
                    ) : marked ? (
                      <AlertCircle size={13} color="var(--warning)" />
                    ) : null}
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
                    <button className="btn sm" type="button" onClick={() => setEvidenceIssue(issue)}>
                      <BookOpen size={12} />
                      查看依据
                    </button>
                  </div>
                  <div className="issue-copy">
                    <div className="issue-dimension">
                      质控维度：
                      {rules.find((item) => item.ruleCode === issue.ruleCode)?.dimension ??
                        issue.issueType}
                    </div>
                    {rules.find((item) => item.ruleCode === issue.ruleCode)?.executor !== 'R' &&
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
                  {issue.status === 'appealed' ? (
                    <div className="issue-copy">
                      <strong style={{ color: 'var(--text)' }}>医生申诉：</strong>
                      {issue.falsePositiveReason ?? '医生已提交申诉'}
                    </div>
                  ) : null}
                  <div className="issue-actions">
                    <button className="btn sm" type="button" onClick={() => locateIssueOriginal(issue)}>
                      <LocateFixed size={12} />
                      定位原文
                    </button>
                    <span
                      className={`tag ${
                        issue.status === 'fixed'
                          ? 'green'
                          : issue.status === 'appealed'
                            ? 'orange'
                            : ''
                      }`}
                    >
                      {issueStatusLabel[issue.status]}
                    </span>
                  </div>
                </article>
              )
            })}

            {canEditNote ? (
              <>
                <label className="form-field" style={{ marginTop: 10 }}>
                  <span>
                    {context === 'rectification' ? '整改反馈说明' : '复核意见'}{' '}
                    <span style={{ color: 'var(--danger)' }}>*</span>
                  </span>
                  <textarea
                    className="input"
                    style={{ minHeight: 84, padding: 9 }}
                    value={feedbackNote}
                    placeholder={
                      context === 'rectification'
                        ? '请填写本轮退回整改要求'
                        : '通过时可填写复核意见；退回时请填写继续整改要求'
                    }
                    onChange={(event) => setFeedbackNote(event.target.value)}
                  />
                </label>
              </>
            ) : null}

            <div className="voice-action-row sticky-actions">
              {context === 'rectification' ? (
                <button
                  className="btn danger"
                  type="button"
                  disabled={feedbackNote.trim().length < 4}
                  onClick={() => setConfirm('return')}
                >
                  退回整改
                </button>
              ) : null}
              {context === 'review' ? (
                <>
                  <button
                    className="btn primary"
                    type="button"
                    disabled={feedbackNote.trim().length < 4}
                    onClick={() => setConfirm('approve')}
                  >
                    <CheckCircle2 size={13} />
                    复核通过
                  </button>
                  <button
                    className="btn danger"
                    type="button"
                    disabled={feedbackNote.trim().length < 4}
                    onClick={() => setConfirm('reject')}
                  >
                    <XCircle size={13} />
                    退回整改
                  </button>
                </>
              ) : null}
              {context === 'view' ? (
                <span className="muted-text">当前为只读视图，仅可查看。</span>
              ) : null}
            </div>
          </div>
        </aside>
      </div>

      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm === 'approve' ? '确认复核通过' : '确认退回整改'}
        confirmText={submitting ? '提交中' : '确认'}
        danger={confirm !== 'approve'}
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
                ? '复核通过后病历进入“质控与归档 → 待归档”，可继续电子签名归档。'
                : '生成本轮整改要求，历史轮次保留。'}
            </strong>
          </div>
          <div>
            <span>重点标注</span>
            <strong>{markedIssueIds.length} 个问题</strong>
          </div>
        </div>
      </ConfirmDialog>

      <QcEvidencePanel
        issue={evidenceIssue}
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
