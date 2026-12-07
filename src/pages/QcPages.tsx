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
import { useEffect, useMemo, useState } from 'react'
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
  open: '待处理',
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
                  const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>质控统计报表</title><style>body{font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;padding:32px;color:#1f2329}h1{font-size:22px;margin:0 0 6px}p{color:#666;font-size:12px}table{width:100%;border-collapse:collapse;margin-top:18px;font-size:12px}th,td{padding:8px 10px;border-bottom:1px solid #e9edf3;text-align:left}th{background:#f5f7fa}.metrics{display:flex;gap:10px;margin-top:18px}.metric{border:1px solid #e9edf3;border-radius:8px;padding:10px 14px;min-width:120px}.metric span{display:block;color:#888;font-size:11px}.metric strong{display:block;font-size:20px;margin-top:4px}</style></head><body><h1>AI病历质控系统 · 统计报表</h1><p>统计周期：${period === '7d' ? '近7日' : '近30日'} · 导出时间：${new Date().toLocaleString('zh-CN', { hour12: false })}</p><div class="metrics"><div class="metric"><span>质控完成</span><strong>${reviewed}</strong></div><div class="metric"><span>高危问题</span><strong>${high}</strong></div><div class="metric"><span>平均得分</span><strong>${avgScore}</strong></div><div class="metric"><span>整改中</span><strong>${rectifying}</strong></div><div class="metric"><span>已归档</span><strong>${archived}</strong></div></div><table><thead><tr><th>科室</th><th>质控量</th><th>问题数</th><th>高危问题</th><th>平均得分</th></tr></thead><tbody>${data.departments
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

const recordStatusTabs = [
  { key: 'all', label: '全部' },
  { key: 'pending_qc', label: '待质控' },
  { key: 'rectifying', label: '整改中' },
  { key: 'pending_archive', label: '待归档' },
  { key: 'archived', label: '已归档' },
] as const

type RecordStatusKey = (typeof recordStatusTabs)[number]['key']

function matchesRecordStatus(patient: PatientVisit, key: RecordStatusKey) {
  if (key === 'all') return true
  if (key === 'pending_qc') return patient.processStatus === '已提交待质控'
  if (key === 'rectifying') {
    return ['待处理', '已处理待整改', '已申诉待复核', '已整改待复核'].includes(patient.processStatus)
  }
  if (key === 'pending_archive') return patient.processStatus === '待归档'
  return patient.processStatus === '已归档'
}

function LegacyQcRecordsPage({ type }: { type: 'outpatient' | 'inpatient' }) {
  const { can } = useAuth()
  const { push } = useToast()
  const canOperate = can('qc.records.operate')
  const [records, setRecords] = useState<PatientVisit[]>([])
  const [issues, setIssues] = useState<QcIssue[]>([])
  const [messages, setMessages] = useState<RectificationMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activeTab, setActiveTab] = useState<'records' | 'issues' | 'rectify'>('records')
  const [statusTab, setStatusTab] = useState<RecordStatusKey>('all')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [batchOpen, setBatchOpen] = useState(false)
  const [detailRecord, setDetailRecord] = useState<PatientVisit | null>(null)
  const [evidenceIssue, setEvidenceIssue] = useState<QcIssue | null>(null)
  const [archiveTarget, setArchiveTarget] = useState<PatientVisit | null>(null)
  const [unlockTarget, setUnlockTarget] = useState<PatientVisit | null>(null)
  const [unlockReason, setUnlockReason] = useState('')
  const [reviewTarget, setReviewTarget] = useState<RectificationMessage | null>(null)
  const [reviewDecision, setReviewDecision] = useState<'approve' | 'reject'>('approve')
  const [reviewNote, setReviewNote] = useState('')
  const [issueSeverity, setIssueSeverity] = useState('all')
  const [issueType, setIssueType] = useState('all')
  const [issueSearch, setIssueSearch] = useState('')
  const [recordPage, setRecordPage] = useState(1)
  const [issuePage, setIssuePage] = useState(1)
  const pageSize = 10

  const load = () => {
    setLoading(true)
    setError('')
    Promise.all([dataService.listQcRecords(type), dataService.listAllIssues(), dataService.listMessages()])
      .then(([nextRecords, nextIssues, nextMessages]) => {
        setRecords(nextRecords)
        setIssues(nextIssues)
        setMessages(nextMessages)
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : '加载失败'))
      .finally(() => setLoading(false))
  }

  useEffect(load, [type])

  const recordLshSet = useMemo(() => new Set(records.map((record) => record.lsh)), [records])
  const scopedIssues = useMemo(
    () => issues.filter((issue) => recordLshSet.has(issue.lsh)),
    [issues, recordLshSet],
  )
  const scopedMessages = useMemo(
    () => messages.filter((message) => recordLshSet.has(message.lsh)),
    [messages, recordLshSet],
  )

  const filteredRecords = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    return records.filter(
      (record) =>
        matchesRecordStatus(record, statusTab) &&
        (!keyword ||
          record.name.toLowerCase().includes(keyword) ||
          record.lsh.toLowerCase().includes(keyword) ||
          record.doctorName.toLowerCase().includes(keyword) ||
          record.dept.toLowerCase().includes(keyword)),
    )
  }, [records, search, statusTab])

  const issueTypes = useMemo(
    () => Array.from(new Set(scopedIssues.map((issue) => issue.issueType))),
    [scopedIssues],
  )

  const filteredIssues = useMemo(() => {
    const keyword = issueSearch.trim().toLowerCase()
    return scopedIssues.filter(
      (issue) =>
        (issueSeverity === 'all' || issue.severity === issueSeverity) &&
        (issueType === 'all' || issue.issueType === issueType) &&
        (!keyword ||
          issue.title.toLowerCase().includes(keyword) ||
          issue.ruleCode.toLowerCase().includes(keyword) ||
          issue.lsh.toLowerCase().includes(keyword)),
    )
  }, [issueSearch, issueSeverity, issueType, scopedIssues])

  useEffect(() => {
    setRecordPage(1)
  }, [search, statusTab, type])

  useEffect(() => {
    setIssuePage(1)
  }, [issueSearch, issueSeverity, issueType, type])

  const recordPageCount = Math.max(1, Math.ceil(filteredRecords.length / pageSize))
  const pagedRecords = filteredRecords.slice(
    (recordPage - 1) * pageSize,
    recordPage * pageSize,
  )
  const issuePageCount = Math.max(1, Math.ceil(filteredIssues.length / pageSize))
  const pagedIssues = filteredIssues.slice((issuePage - 1) * pageSize, issuePage * pageSize)

  const toggleSelected = (lsh: string) => {
    setSelected((current) =>
      current.includes(lsh) ? current.filter((item) => item !== lsh) : [...current, lsh],
    )
  }

  const runBatchQc = () => {
    const now = new Date().toLocaleString('zh-CN', { hour12: false })
    setRecords((current) =>
      current.map((record) =>
        selected.includes(record.lsh)
          ? {
              ...record,
              qcStatus: 'done',
              score: record.score ?? 90,
              latestQcTime: now,
              processStatus:
                record.processStatus === '已提交待质控' ? '待处理' : record.processStatus,
            }
          : record,
      ),
    )
    push(`已为 ${selected.length} 份病历完成AI质控`)
    setSelected([])
    setBatchOpen(false)
  }

  const openReview = (message: RectificationMessage, decision: 'approve' | 'reject') => {
    setReviewTarget(message)
    setReviewDecision(decision)
    setReviewNote('')
  }

  const submitReview = async () => {
    if (!reviewTarget) return
    try {
      const next = await dataService.reviewRectification(
        reviewTarget.id,
        reviewDecision === 'approve' ? '审核通过' : '复核退回',
        reviewNote,
      )
      setMessages((current) =>
        current.map((message) => (message.id === next.id ? next : message)),
      )
      push(reviewDecision === 'approve' ? '整改复核已通过' : '已退回医生整改')
      setReviewTarget(null)
    } catch (reason) {
      push(reason instanceof Error ? reason.message : '复核提交失败')
    }
  }

  if (loading) return <LoadingState label="正在加载质控病历" />
  if (error) return <ErrorState description={error} onRetry={load} />

  const title = type === 'outpatient' ? '门诊病历质控' : '住院病历质控'
  const doctorColumnLabel = type === 'outpatient' ? '接诊医师' : '经治医师'
  const resolvedHighByLsh = scopedIssues
    .filter((issue) => issue.severity === 'high' && issue.status !== 'open')
    .reduce<Record<string, number>>((counts, issue) => {
      counts[issue.lsh] = (counts[issue.lsh] ?? 0) + 1
      return counts
    }, {})
  const metrics = {
    total: records.length,
    pending: records.filter((record) => record.processStatus === '已提交待质控').length,
    high: records.reduce(
      (sum, record) => sum + Math.max(0, record.highCount - (resolvedHighByLsh[record.lsh] ?? 0)),
      0,
    ),
    archived: records.filter((record) => record.archiveStatus === 'archived').length,
  }

  return (
    <div className="page-stack">
      <PageHeading
        title={title}
        description={type === 'outpatient' ? '门诊已提交病历质控、整改与归档' : '住院已提交病历质控、整改与归档'}
        actions={
          <button
            className="btn"
            type="button"
            onClick={load}
          >
            <RefreshCw size={14} />
            刷新
          </button>
        }
      />

      <div className="metric-grid compact-metrics">
        <div className="metric-card">
          <span>已提交病历</span>
          <strong>{metrics.total}</strong>
        </div>
        <div className="metric-card warning">
          <span>待质控</span>
          <strong>{metrics.pending}</strong>
        </div>
        <div className="metric-card danger">
          <span>高危问题</span>
          <strong>{metrics.high}</strong>
        </div>
        <div className="metric-card success">
          <span>已归档</span>
          <strong>{metrics.archived}</strong>
        </div>
      </div>

      <section className="panel">
        <div className="sub-tabs">
          <button
            className={`sub-tab ${activeTab === 'records' ? 'active' : ''}`}
            type="button"
            onClick={() => setActiveTab('records')}
          >
            病历质控
          </button>
          <button
            className={`sub-tab ${activeTab === 'issues' ? 'active' : ''}`}
            type="button"
            onClick={() => setActiveTab('issues')}
          >
            问题明细
          </button>
          <button
            className={`sub-tab ${activeTab === 'rectify' ? 'active' : ''}`}
            type="button"
            onClick={() => setActiveTab('rectify')}
          >
            整改复核
          </button>
        </div>

        {activeTab === 'records' ? (
          <>
            <div className="filter-row">
              <div className="search-field">
                <Search size={15} />
                <input
                  className="input"
                  placeholder={`患者姓名 / 流水号 / ${doctorColumnLabel} / 科室`}
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
              <div className="sub-tabs" style={{ padding: 0, border: 0 }}>
                {recordStatusTabs.map((tab) => (
                  <button
                    key={tab.key}
                    className={`sub-tab ${statusTab === tab.key ? 'active' : ''}`}
                    type="button"
                    onClick={() => setStatusTab(tab.key)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <button
                className="btn primary"
                type="button"
                style={{ marginLeft: 'auto' }}
                disabled={selected.length === 0 || !canOperate}
                title={!canOperate ? '当前角色仅可查看' : undefined}
                onClick={() => setBatchOpen(true)}
              >
                <Sparkles size={14} />
                批量AI质控{selected.length ? `（${selected.length}）` : ''}
              </button>
            </div>

            {filteredRecords.length === 0 ? (
              <EmptyState title="暂无符合条件的病历" description="调整筛选条件后重试。" />
            ) : (
              <>
                <div className="data-table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>
                          <input
                            type="checkbox"
                            aria-label="选择当前页全部病历"
                            checked={
                              pagedRecords.length > 0 &&
                              pagedRecords.every((record) => selected.includes(record.lsh))
                            }
                            onChange={(event) =>
                              setSelected(
                                event.target.checked
                                  ? pagedRecords
                                      .filter((record) => record.archiveStatus !== 'archived')
                                      .map((record) => record.lsh)
                                  : selected.filter(
                                      (lsh) => !pagedRecords.some((record) => record.lsh === lsh),
                                    ),
                              )
                            }
                          />
                        </th>
                        <th>流水号</th>
                        <th>患者姓名</th>
                        <th>科室</th>
                        <th>{doctorColumnLabel}</th>
                        <th>提交时间</th>
                        <th>质控状态</th>
                        <th>得分</th>
                        <th>高危</th>
                        <th>流程状态</th>
                        <th>操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedRecords.map((record) => (
                        <tr key={record.lsh}>
                          <td>
                            <input
                              type="checkbox"
                              aria-label={`选择${record.name}`}
                              checked={selected.includes(record.lsh)}
                              disabled={record.archiveStatus === 'archived'}
                              onChange={() => toggleSelected(record.lsh)}
                            />
                          </td>
                          <td className="strong">{record.lsh}</td>
                          <td>{record.name}</td>
                          <td>{record.dept}</td>
                          <td>{record.doctorName}</td>
                          <td>{record.visitTime}</td>
                          <td>
                            <StatusTag
                              value={
                                record.qcStatus === 'done'
                                  ? '已质控'
                                  : record.qcStatus === 'running'
                                    ? '质控中'
                                    : record.qcStatus === 'failed'
                                      ? '质控失败'
                                      : record.qcStatus === 'cancelled'
                                        ? '已取消'
                                        : '未质控'
                              }
                            />
                          </td>
                          <td>{record.score ?? '-'}</td>
                          <td>{record.highCount ? <span className="tag red">{record.highCount}</span> : '-'}</td>
                          <td>
                            <StatusTag value={record.processStatus} />
                          </td>
                          <td className="actions">
                            <button className="btn sm" type="button" onClick={() => setDetailRecord(record)}>
                              <Eye size={12} />
                              查看
                            </button>
                            {['已提交待质控', '待处理', '待归档'].includes(record.processStatus) ? (
                              <button
                                className="btn sm"
                                type="button"
                                disabled={!canOperate}
                                title={!canOperate ? '当前角色仅可查看' : undefined}
                                onClick={() => {
                                  setUnlockReason('')
                                  setUnlockTarget(record)
                                }}
                              >
                                解锁退回
                              </button>
                            ) : null}
                            {record.processStatus === '待归档' ? (
                              <button
                                className="btn sm"
                                type="button"
                                disabled={!canOperate}
                                title={!canOperate ? '当前角色仅可查看' : undefined}
                                onClick={() => setArchiveTarget(record)}
                              >
                                <Archive size={12} />
                                签名归档
                              </button>
                            ) : null}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="pagination">
                  <span>共 {filteredRecords.length} 条</span>
                  <span>已选 {selected.length} 条</span>
                  <span className="right">
                    <span className="muted-text">
                      第 {recordPage} / {recordPageCount} 页
                    </span>
                    <button
                      className="btn sm"
                      type="button"
                      disabled={recordPage <= 1}
                      title={recordPage <= 1 ? '已是第一页' : '上一页'}
                      onClick={() => setRecordPage((page) => Math.max(1, page - 1))}
                    >
                      上一页
                    </button>
                    <button
                      className="btn sm"
                      type="button"
                      disabled={recordPage >= recordPageCount}
                      title={recordPage >= recordPageCount ? '已是最后一页' : '下一页'}
                      onClick={() =>
                        setRecordPage((page) => Math.min(recordPageCount, page + 1))
                      }
                    >
                      下一页
                    </button>
                  </span>
                </div>
              </>
            )}
          </>
        ) : null}

        {activeTab === 'issues' ? (
          <>
            <div className="filter-row">
              <div className="search-field">
                <Search size={15} />
                <input
                  className="input"
                  placeholder="问题标题 / 规则编号 / 流水号"
                  value={issueSearch}
                  onChange={(event) => setIssueSearch(event.target.value)}
                />
              </div>
              <select
                className="select"
                value={issueSeverity}
                onChange={(event) => setIssueSeverity(event.target.value)}
              >
                <option value="all">全部问题等级</option>
                <option value="high">高危</option>
                <option value="review">需复核</option>
              </select>
              <select
                className="select"
                value={issueType}
                onChange={(event) => setIssueType(event.target.value)}
              >
                <option value="all">全部问题类型</option>
                {issueTypes.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
            {filteredIssues.length === 0 ? (
              <EmptyState title="暂无问题明细" />
            ) : (
              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>问题等级</th>
                      <th>问题类型</th>
                      <th>问题标题</th>
                      <th>病历</th>
                      <th>文书定位</th>
                      <th>规则编号</th>
                      <th>证据</th>
                      <th>状态</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedIssues.map((issue) => (
                      <tr key={issue.id}>
                        <td>
                          <span className={`tag ${issue.severity === 'high' ? 'red' : 'orange'}`}>
                            {issue.severity === 'high' ? '高危' : '需复核'}
                          </span>
                        </td>
                        <td>{issue.issueType}</td>
                        <td className="strong">{issue.title}</td>
                        <td>
                          {issue.lsh}
                        </td>
                        <td>{issue.location}</td>
                        <td>{issue.ruleCode}</td>
                        <td>
                          <span
                            className="link-text"
                            onClick={() => setEvidenceIssue(issue)}
                          >
                            查看依据
                          </span>
                        </td>
                        <td>
                          <StatusTag value={issueStatusLabel[issue.status]} />
                        </td>
                        <td className="actions">
                          <button className="btn sm" type="button" onClick={() => setEvidenceIssue(issue)}>
                            查看证据
                          </button>
                          <button
                            className="btn sm"
                            type="button"
                            onClick={() =>
                              setDetailRecord(records.find((record) => record.lsh === issue.lsh) ?? null)
                            }
                          >
                            病历详情
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="pagination">
                  <span>共 {filteredIssues.length} 条</span>
                  <span className="right">
                    <span className="muted-text">
                      第 {issuePage} / {issuePageCount} 页
                    </span>
                    <button
                      className="btn sm"
                      type="button"
                      disabled={issuePage <= 1}
                      title={issuePage <= 1 ? '已是第一页' : '上一页'}
                      onClick={() => setIssuePage((page) => Math.max(1, page - 1))}
                    >
                      上一页
                    </button>
                    <button
                      className="btn sm"
                      type="button"
                      disabled={issuePage >= issuePageCount}
                      title={issuePage >= issuePageCount ? '已是最后一页' : '下一页'}
                      onClick={() =>
                        setIssuePage((page) => Math.min(issuePageCount, page + 1))
                      }
                    >
                      下一页
                    </button>
                  </span>
                </div>
              </div>
            )}
          </>
        ) : null}

        {activeTab === 'rectify' ? (
          scopedMessages.length === 0 ? (
            <EmptyState title="暂无整改消息" />
          ) : (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>流水号</th>
                    <th>患者姓名</th>
                    <th>质控反馈说明</th>
                    <th>反馈时间</th>
                    <th>医师</th>
                    <th>整改状态</th>
                    <th>审核人</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {scopedMessages.map((message) => (
                    <tr key={message.id}>
                      <td className="strong">{message.lsh}</td>
                      <td>{message.patientName}</td>
                      <td>{message.note}</td>
                      <td>{message.feedbackTime}</td>
                      <td>
                        {message.doctorNo} · {message.doctorName}
                      </td>
                      <td>
                        <StatusTag value={message.status} />
                      </td>
                      <td>{message.reviewer ?? '-'}</td>
                      <td className="actions">
                        {message.status === '已整改待复核' || message.status === '已申诉待复核' ? (
                          <>
                            <button
                              className="btn sm"
                              type="button"
                              disabled={!canOperate}
                              onClick={() => openReview(message, 'approve')}
                            >
                              <CheckCircle2 size={12} />
                              审核通过
                            </button>
                            <button
                              className="btn sm"
                              type="button"
                              disabled={!canOperate}
                              onClick={() => openReview(message, 'reject')}
                            >
                              <XCircle size={12} />
                              退回整改
                            </button>
                          </>
                        ) : null}
                        {message.status === '待整改' ? (
                          <button
                            className="btn sm"
                            type="button"
                            onClick={() => {
                              const record = records.find((item) => item.lsh === message.lsh)
                              if (record) setDetailRecord(record)
                            }}
                          >
                            查看病历
                          </button>
                        ) : null}
                        {message.status === '审核通过' ? (
                          <span className="muted-text">已复核</span>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : null}
      </section>

      <ConfirmDialog
        open={batchOpen}
        title="发起批量AI质控"
        confirmText="开始质控"
        onCancel={() => setBatchOpen(false)}
        onConfirm={runBatchQc}
      >
        已选择 {selected.length} 份未归档病历，将逐份刷新本次就诊数据并创建质控任务。
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title="签名归档"
        confirmText="确认归档"
        onCancel={() => setArchiveTarget(null)}
        onConfirm={async () => {
          if (!archiveTarget) return
          try {
            const next = await dataService.archivePatient(archiveTarget.lsh)
            setRecords((current) =>
              current.map((record) => (record.lsh === next.lsh ? next : record)),
            )
            push('已完成电子签名并归档')
            setArchiveTarget(null)
          } catch (reason) {
            push(reason instanceof Error ? reason.message : '归档失败')
          }
        }}
      >
        {archiveTarget ? (
          <div className="confirm-summary">
            <div>
              <span>归档对象</span>
              <strong>
                {archiveTarget.name} · {archiveTarget.lsh}
              </strong>
            </div>
            <div>
              <span>影响范围</span>
              <strong>病历进入已归档状态，不再允许编辑与重新质控。</strong>
            </div>
          </div>
        ) : null}
      </ConfirmDialog>

      <Modal
        open={Boolean(unlockTarget)}
        title="解锁退回"
        onClose={() => setUnlockTarget(null)}
        footer={
          <>
            <button className="btn" type="button" onClick={() => setUnlockTarget(null)}>
              取消
            </button>
            <button
              className="btn danger"
              type="button"
              disabled={unlockReason.trim().length < 4}
              onClick={async () => {
                if (!unlockTarget) return
                try {
                  const next = await dataService.unlockPatient(unlockTarget.lsh, unlockReason)
                  setRecords((current) => current.filter((record) => record.lsh !== next.lsh))
                  push('病历已解锁并退回未提交')
                  setUnlockTarget(null)
                } catch (reason) {
                  push(reason instanceof Error ? reason.message : '解锁失败')
                }
              }}
            >
              确认解锁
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
                <StatusTag value={unlockTarget.processStatus} />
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
                placeholder="请填写退回原因"
                onChange={(event) => setUnlockReason(event.target.value)}
              />
            </label>
            <div className="notice warning">
              <TriangleAlert size={15} />
              <span>解锁只改变提交状态：退回编辑中/未提交；已完成质控结果保留，排队中或运行中的质控任务取消，原因记为“医生已解锁退回”。</span>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(detailRecord)}
        title="病历质控详情"
        onClose={() => setDetailRecord(null)}
        footer={
          <button className="btn" type="button" onClick={() => setDetailRecord(null)}>
            关闭
          </button>
        }
      >
        {detailRecord ? (
          <div className="detail-stack">
            <div className="detail-summary">
              <div>
                <span>患者</span>
                <strong>{detailRecord.name}</strong>
              </div>
              <div>
                <span>流水号</span>
                <strong>{detailRecord.lsh}</strong>
              </div>
              <div>
                <span>科室</span>
                <strong>{detailRecord.dept}</strong>
              </div>
              <div>
                <span>流程状态</span>
                <StatusTag value={detailRecord.processStatus} />
              </div>
              <div>
                <span>质控得分</span>
                <strong>{detailRecord.score ?? '-'}</strong>
              </div>
              <div>
                <span>高危 / 需复核</span>
                <strong>
                  {detailRecord.highCount} / {detailRecord.reviewCount}
                </strong>
              </div>
            </div>
            <div className="detail-section-title">问题清单</div>
            {scopedIssues.filter((issue) => issue.lsh === detailRecord.lsh).length === 0 ? (
              <EmptyState title="本次质控无问题" description="病历质控合规。" />
            ) : (
              <div className="detail-issue-list">
                {scopedIssues
                  .filter((issue) => issue.lsh === detailRecord.lsh)
                  .map((issue) => (
                    <div className="detail-issue" key={issue.id}>
                      <div>
                        <span className={`tag ${issue.severity === 'high' ? 'red' : 'orange'}`}>
                          {issue.severity === 'high' ? '高危' : '需复核'}
                        </span>
                        <strong>{issue.title}</strong>
                      </div>
                      <p>{issue.location}</p>
                      <p>{issue.suggestion}</p>
                      {issue.falsePositiveReason ? (
                        <p>误报说明：{issue.falsePositiveReason}</p>
                      ) : null}
                      <button className="btn sm" type="button" onClick={() => setEvidenceIssue(issue)}>
                        查看证据
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </div>
        ) : null}
      </Modal>

      <Modal open={Boolean(evidenceIssue)} title="来源证据" onClose={() => setEvidenceIssue(null)}>
        <div className="detail-stack">
          {evidenceIssue ? (
            <>
              <div className="notice" style={{ display: 'block' }}>
                <strong style={{ color: 'var(--text)' }}>{evidenceIssue.title}</strong>
                <div style={{ marginTop: 4 }}>
                  {evidenceIssue.ruleCode} · {evidenceIssue.issueType} · {evidenceIssue.location}
                </div>
              </div>
              {(['本次记录', '历史资料'] as const).map((section) => {
                const sectionItems = evidenceIssue.evidence.filter(
                  (item) => item.directory === section,
                )
                if (sectionItems.length === 0) return null
                return (
                  <div key={section} className="notice" style={{ display: 'block' }}>
                    <div style={{ fontWeight: 600, color: 'var(--text)' }}>{section}</div>
                    {evidenceCategoryOrder
                      .filter((category) => category !== '规则依据')
                      .map((category) => {
                        const items = sectionItems.filter(
                          (item) => evidenceCategory(item) === category,
                        )
                        if (items.length === 0) return null
                        return (
                          <div key={category} style={{ marginTop: 8 }}>
                            <div style={{ fontWeight: 600 }}>{category}</div>
                            {items.map((item) => (
                              <div key={item.id} style={{ marginTop: 6 }}>
                                <strong>{item.sourceName}</strong>
                                <div>{item.text}</div>
                                <div className="muted-text" style={{ marginTop: 4 }}>
                                  {item.type}
                                  {item.sourcePath ? ` · ${item.sourcePath}` : ''}
                                </div>
                              </div>
                            ))}
                          </div>
                        )
                      })}
                  </div>
                )
              })}
              <div className="notice" style={{ display: 'block' }}>
                <div style={{ fontWeight: 600, color: 'var(--text)' }}>规则依据</div>
                <div style={{ marginTop: 4 }}>{evidenceIssue.ruleBasis}</div>
                {evidenceIssue.evidence
                  .filter((item) => item.directory === '规则依据')
                  .map((item) => (
                    <div key={item.id} style={{ marginTop: 8 }}>
                      <strong>{item.sourceName}</strong>
                      <div>{item.text}</div>
                      <div className="muted-text" style={{ marginTop: 4 }}>
                        {item.type}
                        {item.sourcePath ? ` · ${item.sourcePath}` : ''}
                      </div>
                    </div>
                  ))}
              </div>
            </>
          ) : null}
        </div>
      </Modal>

      <Modal
        open={Boolean(reviewTarget)}
        title={reviewDecision === 'approve' ? '审核通过' : '退回整改'}
        onClose={() => setReviewTarget(null)}
        footer={
          <>
            <button className="btn" type="button" onClick={() => setReviewTarget(null)}>
              取消
            </button>
            <button className={`btn ${reviewDecision === 'reject' ? 'danger' : 'primary'}`} type="button" onClick={submitReview}>
              确认
            </button>
          </>
        }
      >
        {reviewTarget ? (
          <div className="detail-stack">
            <div className="confirm-summary">
              <div>
                <span>复核对象</span>
                <strong>
                  {reviewTarget.patientName} · {reviewTarget.lsh}
                </strong>
              </div>
              <div>
                <span>当前状态</span>
                <StatusTag value={reviewTarget.status} />
              </div>
            </div>
            <label className="form-field">
              <span>{reviewDecision === 'approve' ? '复核意见' : '退回原因'}</span>
              <textarea
                className="input"
                style={{ minHeight: 88, padding: 9 }}
                value={reviewNote}
                placeholder={reviewDecision === 'approve' ? '可填写复核意见' : '请填写需继续修改的问题'}
                onChange={(event) => setReviewNote(event.target.value)}
              />
            </label>
          </div>
        ) : null}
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

const weekDayOptions = [
  { value: 1, label: '周一' },
  { value: 2, label: '周二' },
  { value: 3, label: '周三' },
  { value: 4, label: '周四' },
  { value: 5, label: '周五' },
  { value: 6, label: '周六' },
  { value: 7, label: '周日' },
]

function schedulePlanText(task: Pick<ScheduledTask, 'repeat' | 'weekDays' | 'monthDay' | 'time'>) {
  if (task.repeat === 'daily') return `每天 · ${task.time}`
  if (task.repeat === 'weekly') {
    const days = (task.weekDays ?? [])
      .map((value) => weekDayOptions.find((item) => item.value === value)?.label)
      .filter(Boolean)
      .join('、')
    return `每周${days || '一'} · ${task.time}`
  }
  return `每月 ${task.monthDay ?? 1} 日 · ${task.time}`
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
  const range = task.scope.qcRange === 'unqc' ? '仅未质控' : '全部已提交未归档'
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

function formatRunDuration(run: ScheduledRun) {
  if (!run.finishedAt) return '—'
  const start = new Date(run.startedAt.replace(' ', 'T')).getTime()
  const end = new Date(run.finishedAt.replace(' ', 'T')).getTime()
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
  monthDay: number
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
      monthDay: task.monthDay ?? 1,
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
    monthDay: 1,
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
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab = searchParams.get('tab') === 'scheduled' ? 'scheduled' : 'auto'
  const scheduleId = searchParams.get('schedule') ?? 'all'
  const [tasks, setTasks] = useState<QcTask[]>([])
  const [runs, setRuns] = useState<ScheduledRun[]>([])
  const [schedules, setSchedules] = useState<ScheduledTask[]>([])
  const [autoStatus, setAutoStatus] = useState('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [cancelTarget, setCancelTarget] = useState<QcTask | null>(null)
  const [taskTarget, setTaskTarget] = useState<QcTask | null>(null)
  const [runTarget, setRunTarget] = useState<ScheduledRun | null>(null)

  const load = () => {
    setLoading(true)
    setError('')
    Promise.all([
      dataService.listManagementTasks(),
      dataService.listScheduledRuns(),
      dataService.listScheduledTasks(),
    ])
      .then(([taskData, runData, scheduleData]) => {
        setTasks(taskData)
        setRuns(runData)
        setSchedules(scheduleData)
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : '加载失败'))
      .finally(() => setLoading(false))
  }

  useEffect(load, [])

  const scheduleOptions = useMemo(() => {
    const options = new Map(schedules.map((schedule) => [schedule.id, schedule.name]))
    runs.forEach((run) => {
      if (!options.has(run.scheduleId)) options.set(run.scheduleId, run.scheduleName)
    })
    return Array.from(options.entries()).map(([id, name]) => ({ id, name }))
  }, [runs, schedules])

  const filteredTasks = tasks.filter(
    (task) => autoStatus === 'all' || task.status === autoStatus,
  )
  const filteredRuns = runs.filter(
    (run) => scheduleId === 'all' || run.scheduleId === scheduleId,
  )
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

  const switchTaskTab = (tab: 'auto' | 'scheduled') => {
    const next = new URLSearchParams(searchParams)
    if (tab === 'auto') {
      next.delete('tab')
      next.delete('schedule')
    } else {
      next.set('tab', 'scheduled')
    }
    setSearchParams(next, { replace: true })
  }

  const updateScheduleFilter = (value: string) => {
    const next = new URLSearchParams(searchParams)
    next.set('tab', 'scheduled')
    if (value === 'all') next.delete('schedule')
    else next.set('schedule', value)
    setSearchParams(next, { replace: true })
  }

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
    <div className="page-stack">
      <PageHeading title="质控任务" />

      <div className="task-tabs" role="tablist" aria-label="质控任务类型">
        <button
          className={`task-tab ${activeTab === 'auto' ? 'active' : ''}`}
          type="button"
          role="tab"
          aria-selected={activeTab === 'auto'}
          onClick={() => switchTaskTab('auto')}
        >
          <span>自主AI质控</span>
          <em>{tasks.length}</em>
        </button>
        <button
          className={`task-tab ${activeTab === 'scheduled' ? 'active' : ''}`}
          type="button"
          role="tab"
          aria-selected={activeTab === 'scheduled'}
          onClick={() => switchTaskTab('scheduled')}
        >
          <span>定时AI质控</span>
          <em>{runs.length}</em>
        </button>
      </div>

      {activeTab === 'auto' ? (
        <section className="panel">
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
                    <th>患者 / 流水号</th>
                    <th>科室 / 医师</th>
                    <th>质控状态</th>
                    <th>触发时间</th>
                    <th>得分</th>
                    <th>高危 / 问题</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTasks.map((task) => (
                    <tr key={task.id}>
                      <td className="strong">{task.name}</td>
                      <td>
                        <div>{task.patientName}</div>
                        <div className="muted-text">{task.lsh}</div>
                      </td>
                      <td>
                        <div>{task.dept ?? '-'}</div>
                        <div className="muted-text">{task.doctorName ?? '-'}</div>
                      </td>
                      <td>
                        <StatusTag value={qcTaskStatusLabel[task.status]} />
                      </td>
                      <td>{task.triggerTime}</td>
                      <td>{task.score ?? '-'}</td>
                      <td>
                        {task.highCount} / {task.issueCount}
                      </td>
                      <td className="actions">
                        <button
                          className="btn sm"
                          type="button"
                          onClick={() => setTaskTarget(task)}
                        >
                          任务详情
                        </button>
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
        </section>
      ) : (
        <section className="panel">
          <div className="filter-row">
            <select
              className="select"
              value={scheduleId}
              onChange={(event) => updateScheduleFilter(event.target.value)}
              aria-label="筛选定时任务"
            >
              <option value="all">全部定时任务</option>
              {scheduleOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </select>
          </div>
          {filteredRuns.length === 0 ? (
            <EmptyState title="暂无定时质控批次" />
          ) : (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>批次名称</th>
                    <th>质控类型</th>
                    <th>计划时间</th>
                    <th>状态</th>
                    <th>病历数</th>
                    <th>成功</th>
                    <th>失败</th>
                    <th>耗时</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRuns.map((run) => (
                    <tr key={run.id}>
                      <td className="strong">{run.runName}</td>
                      <td>{run.qcType}</td>
                      <td>{run.scheduledAt}</td>
                      <td>
                        <StatusTag value={scheduledRunStatusLabel[run.status]} />
                      </td>
                      <td>{run.totalCount}</td>
                      <td>{run.successCount}</td>
                      <td>{run.failedCount}</td>
                      <td>{formatRunDuration(run)}</td>
                      <td className="actions">
                        <button
                          className="btn sm"
                          type="button"
                          onClick={() => setRunTarget(run)}
                        >
                          批次详情
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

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

      <Drawer
        open={Boolean(taskTarget)}
        title="自主质控任务详情"
        onClose={() => setTaskTarget(null)}
      >
        {taskTarget ? (
          <div className="detail-stack">
            <div className="confirm-summary">
              <div>
                <span>任务</span>
                <strong>{taskTarget.name}</strong>
              </div>
              <div>
                <span>质控状态</span>
                <StatusTag value={qcTaskStatusLabel[taskTarget.status]} />
              </div>
              <div>
                <span>患者</span>
                <strong>{taskTarget.patientName}</strong>
              </div>
              <div>
                <span>流水号</span>
                <strong>{taskTarget.lsh}</strong>
              </div>
              <div>
                <span>科室 / 医师</span>
                <strong>
                  {taskTarget.dept ?? '-'} / {taskTarget.doctorName ?? '-'}
                </strong>
              </div>
              <div>
                <span>得分</span>
                <strong>{taskTarget.score ?? '-'}</strong>
              </div>
              <div>
                <span>高危 / 问题</span>
                <strong>
                  {taskTarget.highCount} / {taskTarget.issueCount}
                </strong>
              </div>
            </div>
            {taskTarget.cancelReason ? (
              <div className="notice">
                <AlertCircle size={14} />
                <span>{taskTarget.cancelReason}</span>
              </div>
            ) : null}
            <div className="drawer-action-row">
              <button
                className="btn primary"
                type="button"
                onClick={() => navigate(`/qc/records/${taskTarget.lsh}`)}
              >
                查看病历
              </button>
            </div>
          </div>
        ) : null}
      </Drawer>

      <Drawer
        open={Boolean(runTarget)}
        title="定时质控批次详情"
        onClose={() => setRunTarget(null)}
      >
        {runTarget ? (
          <div className="detail-stack">
            <div className="confirm-summary">
              <div>
                <span>批次</span>
                <strong>{runTarget.runName}</strong>
              </div>
              <div>
                <span>状态</span>
                <StatusTag value={scheduledRunStatusLabel[runTarget.status]} />
              </div>
              <div>
                <span>定时任务</span>
                <strong>{runTarget.scheduleName}</strong>
              </div>
              <div>
                <span>质控类型</span>
                <strong>{runTarget.qcType}</strong>
              </div>
              <div>
                <span>计划时间</span>
                <strong>{runTarget.scheduledAt}</strong>
              </div>
              <div>
                <span>执行结果</span>
                <strong>
                  {runTarget.successCount} / {runTarget.totalCount} 成功
                </strong>
              </div>
            </div>
            <div className="notice">
              <ListChecks size={14} />
              <span>{runTarget.scopeSummary}</span>
            </div>
            <div className="batch-record-list">
              {runTarget.records.map((record) => (
                <article className="batch-record-row" key={record.id}>
                  <div className="batch-record-main">
                    <strong>{record.patientName}</strong>
                    <span>{record.lsh}</span>
                    <span>
                      {record.dept} · {record.doctorName}
                    </span>
                  </div>
                  <div className="batch-record-metrics">
                    <StatusTag value={qcTaskStatusLabel[record.status]} />
                    <span>得分 {record.score ?? '-'}</span>
                    <span>
                      高危 {record.highCount} / 问题 {record.issueCount}
                    </span>
                  </div>
                </article>
              ))}
            </div>
            <div className="drawer-action-row">
              <button
                className="btn"
                type="button"
                onClick={() => setRunTarget(null)}
              >
                关闭
              </button>
            </div>
          </div>
        ) : null}
      </Drawer>
    </div>
  )
}

export function QcScheduledPage() {
  const navigate = useNavigate()
  const { can } = useAuth()
  const { push } = useToast()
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

    const now = new Date().toLocaleString('zh-CN', { hour12: false }).replace(/\//g, '-')
    const task: ScheduledTask = {
      id: editing?.id ?? `schedule-${Date.now()}`,
      name: form.name.trim(),
      type: form.type,
      repeat: form.repeat,
      weekDays: form.repeat === 'weekly' ? form.weekDays : undefined,
      monthDay: form.repeat === 'monthly' ? form.monthDay : undefined,
      time: form.time,
      validityMode: form.validityMode,
      startDate: form.validityMode === 'date_range' ? form.startDate : undefined,
      endDate: form.validityMode === 'date_range' ? form.endDate : undefined,
      scope: {
        deptNames: form.deptMode === 'custom' ? form.deptNames : [],
        doctorNames: form.doctorMode === 'custom' ? form.doctorNames : [],
        qcRange: form.qcRange,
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

  if (loading) return <LoadingState label="正在加载定时质控设置" />
  if (error) return <ErrorState description={error} onRetry={load} />

  return (
    <div className="page-stack">
      <PageHeading
        title="定时质控设置"
        actions={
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
        }
      />

      {tasks.length === 0 ? (
        <section className="panel">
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
        </section>
      ) : (
        <div className="card-grid">
          {tasks.map((task) => {
            const scope = scheduleScopeSummary(task)
            const hasRuns = runs.some((run) => run.scheduleId === task.id)
            return (
              <article
                className={`schedule-card ${task.enabled ? '' : 'disabled'}`}
                key={task.id}
              >
                <div className="schedule-card-head">
                  <h3>{task.name}</h3>
                  <span className="tag blue">{task.type}</span>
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
                      <span>质控范围</span>
                      <strong>{scope.range}</strong>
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
                            `/qc/tasks?tab=scheduled&schedule=${encodeURIComponent(task.id)}`,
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
                <label className="inline-field">
                  <span>每月</span>
                  <input
                    className="input"
                    type="number"
                    min={1}
                    max={28}
                    value={form.monthDay}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        monthDay: Math.min(28, Math.max(1, Number(event.target.value) || 1)),
                      }))
                    }
                  />
                  <span>日</span>
                </label>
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
                      setForm((current) => ({
                        ...current,
                        deptNames: toggleStringValue(current.deptNames, dept),
                      }))
                      event.currentTarget.value = ''
                    }}
                  >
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
              <div className="scope-editor-row">
                <span>范围</span>
                <div className="segmented small">
                  <button
                    className={form.qcRange === 'unqc' ? 'active' : ''}
                    type="button"
                    onClick={() =>
                      setForm((current) => ({ ...current, qcRange: 'unqc' }))
                    }
                  >
                    仅未质控
                  </button>
                  <button
                    className={form.qcRange === 'all' ? 'active' : ''}
                    type="button"
                    onClick={() =>
                      setForm((current) => ({ ...current, qcRange: 'all' }))
                    }
                  >
                    全部已提交未归档
                  </button>
                </div>
              </div>
            </div>
            <div className="notice">
              <ListChecks size={14} />
              <span>
                固定范围：已提交且未归档。质控范围按上方选择“仅未质控”或“全部已提交未归档”；整改 / 复核中的病历不纳入本轮质控。
              </span>
            </div>
          </div>
        </div>
      </Modal>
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
type RectifySubTab = 'pending' | 'review'
type QcRecordSort = 'latestQc' | 'visitTime' | 'scoreAsc' | 'highDesc'

function qcStatusLabel(status: PatientVisit['qcStatus']) {
  return status === 'done'
    ? '已质控'
    : status === 'running'
      ? '质控中'
      : status === 'failed'
        ? '质控失败'
        : status === 'cancelled'
          ? '已取消'
          : '未质控'
}

function roundStatusLabel(status: RectificationMessage['status']) {
  return status === '已申诉待复核' || status === '已整改待复核'
    ? status
    : status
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
  onClose,
}: {
  issue: QcIssue | null
  onClose: () => void
}) {
  return (
    <Drawer open={Boolean(issue)} title="问题依据" onClose={onClose}>
      {issue ? (
        <div className="evidence-drawer">
          <div className="evidence-head">
            <span className={`tag ${issue.severity === 'high' ? 'red' : 'orange'}`}>
              {issue.severity === 'high' ? '高危' : '需复核'}
            </span>
            <strong>{issue.title}</strong>
            <span>{issue.location}</span>
          </div>
          {(['本次记录', '历史资料'] as const).map((section) => {
            const sectionItems = issue.evidence.filter((item) => item.directory === section)
            if (sectionItems.length === 0) return null
            return (
              <section className="evidence-group" key={section}>
                <h4>{section}</h4>
                {evidenceCategoryOrder
                  .filter((category) => category !== '规则依据')
                  .map((category) => {
                    const items = sectionItems.filter(
                      (item) => evidenceCategory(item) === category,
                    )
                    if (items.length === 0) return null
                    return (
                      <div className="evidence-subgroup" key={category}>
                        <h5>{category}</h5>
                        {items.map((item) => (
                          <div className="evidence-item" key={item.id}>
                            <div className="evidence-source">
                              <strong>{item.sourceName}</strong>
                            </div>
                            <p>{item.text}</p>
                            <span className="evidence-meta">
                              {item.type}
                              {item.sourcePath ? ` · ${item.sourcePath}` : ''}
                            </span>
                          </div>
                        ))}
                      </div>
                    )
                  })}
              </section>
            )
          })}
          <section className="evidence-group">
            <h4>规则依据</h4>
            <div className="evidence-item">
              <div className="evidence-source">
                <strong>{issue.ruleCode}</strong>
                <span className="tag blue">规则</span>
              </div>
              <p>{issue.ruleBasis}</p>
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
  const canOperate = can('qc.records.operate')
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
  const [search, setSearch] = useState(searchParams.get('q') ?? '')
  const [deptFilter, setDeptFilter] = useState(searchParams.get('dept') ?? 'all')
  const [doctorFilter, setDoctorFilter] = useState(searchParams.get('doctor') ?? 'all')
  const [qcFilter, setQcFilter] = useState(searchParams.get('qc') ?? 'all')
  const [qcDateFrom, setQcDateFrom] = useState(searchParams.get('from') ?? '')
  const [qcDateTo, setQcDateTo] = useState(searchParams.get('to') ?? '')
  const initialSort = searchParams.get('sort')
  const [recordSort, setRecordSort] = useState<QcRecordSort>(
    initialSort === 'visitTime' ||
      initialSort === 'scoreAsc' ||
      initialSort === 'highDesc'
      ? initialSort
      : 'latestQc',
  )
  const [selected, setSelected] = useState<string[]>([])
  const [qcConfirmOpen, setQcConfirmOpen] = useState(false)
  const [archiveTargets, setArchiveTargets] = useState<PatientVisit[]>([])
  const [archiveSkipped, setArchiveSkipped] = useState(0)
  const [archiveSignature, setArchiveSignature] = useState(false)
  const [archiveRunning, setArchiveRunning] = useState(false)
  const [evidenceIssue, setEvidenceIssue] = useState<QcIssue | null>(null)
  const [recordPage, setRecordPage] = useState(Number(searchParams.get('page')) || 1)
  const [issuePage, setIssuePage] = useState(Number(searchParams.get('issuePage')) || 1)
  const [rectifyPage, setRectifyPage] = useState(Number(searchParams.get('rectifyPage')) || 1)
  const [archivedPage, setArchivedPage] = useState(Number(searchParams.get('archivedPage')) || 1)
  const [pageSize, setPageSize] = useState(Number(searchParams.get('pageSize')) || 10)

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
  const doctors = useMemo(
    () => Array.from(new Set(records.map((record) => record.doctorName))).sort(),
    [records],
  )
  const keyword = search.trim().toLowerCase()
  const matchesQcDate = (record: PatientVisit) => {
    if (!qcDateFrom && !qcDateTo) return true
    if (!record.latestQcTime) return false
    const date = record.latestQcTime.slice(0, 10)
    return (!qcDateFrom || date >= qcDateFrom) && (!qcDateTo || date <= qcDateTo)
  }
  const matchesBase = (record: PatientVisit) =>
    (!keyword ||
      record.name.toLowerCase().includes(keyword) ||
      record.lsh.toLowerCase().includes(keyword)) &&
    (deptFilter === 'all' || record.dept === deptFilter) &&
    (doctorFilter === 'all' || record.doctorName === doctorFilter) &&
    matchesQcDate(record)
  const sortRecords = (items: PatientVisit[]) =>
    items.slice().sort((a, b) => {
      if (recordSort === 'visitTime') {
        return b.visitTime.localeCompare(a.visitTime)
      }
      if (recordSort === 'scoreAsc') {
        return (a.score ?? 101) - (b.score ?? 101)
      }
      if (recordSort === 'highDesc') {
        return b.highCount - a.highCount || (b.score ?? 0) - (a.score ?? 0)
      }
      return (
        (b.latestQcTime ?? '').localeCompare(a.latestQcTime ?? '') ||
        b.visitTime.localeCompare(a.visitTime)
      )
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
  const pendingRecords = useMemo(
    () =>
      sortRecords(
        records
        .filter(
          (record) =>
            matchesBase(record) &&
            record.archiveStatus !== 'archived' &&
            !activeLsh.has(record.lsh) &&
            (qcFilter === 'all' || record.qcStatus === qcFilter),
        ),
      ),
    [
      records,
      search,
      deptFilter,
      doctorFilter,
      qcFilter,
      qcDateFrom,
      qcDateTo,
      recordSort,
      activeLsh,
    ],
  )
  const issueRows = useMemo(
    () =>
      scopedIssues
        .filter((issue) => {
          const record = records.find((item) => item.lsh === issue.lsh)
          return Boolean(
            record &&
              matchesBase(record) &&
              record.qcStatus === 'done' &&
              record.archiveStatus !== 'archived' &&
              !activeLsh.has(record.lsh) &&
              issue.status === 'open',
          )
        })
        .sort((a, b) => {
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
      doctorFilter,
      qcDateFrom,
      qcDateTo,
      activeLsh,
    ],
  )
  const rectifyRows = useMemo(
    () =>
      Array.from(latestByLsh.values())
        .filter((message) => {
          const record = records.find((item) => item.lsh === message.lsh)
          return Boolean(record && matchesBase(record))
        })
        .filter((message) =>
          rectifySub === 'pending'
            ? message.status === '待整改'
            : message.status === '已整改待复核' || message.status === '已申诉待复核',
        )
        .sort((a, b) =>
          rectifySub === 'pending'
            ? a.feedbackTime.localeCompare(b.feedbackTime)
            : (a.doctorSubmitTime ?? a.feedbackTime).localeCompare(
                b.doctorSubmitTime ?? b.feedbackTime,
              ),
        ),
    [
      latestByLsh,
      records,
      search,
      deptFilter,
      doctorFilter,
      qcDateFrom,
      qcDateTo,
      rectifySub,
    ],
  )
  const archivedRecords = useMemo(
    () =>
      sortRecords(
        records.filter(
          (record) =>
            matchesBase(record) && record.archiveStatus === 'archived',
        ),
      ),
    [
      records,
      search,
      deptFilter,
      doctorFilter,
      qcDateFrom,
      qcDateTo,
      recordSort,
    ],
  )

  useEffect(() => {
    setRecordPage(1)
    setIssuePage(1)
    setRectifyPage(1)
    setArchivedPage(1)
  }, [
    search,
    deptFilter,
    doctorFilter,
    qcFilter,
    qcDateFrom,
    qcDateTo,
    recordSort,
    activeTab,
    rectifySub,
    type,
    pageSize,
  ])

  const pagedPending = pendingRecords.slice((recordPage - 1) * pageSize, recordPage * pageSize)
  const pagedIssues = issueRows.slice((issuePage - 1) * pageSize, issuePage * pageSize)
  const pagedRectify = rectifyRows.slice((rectifyPage - 1) * pageSize, rectifyPage * pageSize)
  const pagedArchived = archivedRecords.slice(
    (archivedPage - 1) * pageSize,
    archivedPage * pageSize,
  )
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
      doctor: doctorFilter,
      qc: qcFilter,
      from: qcDateFrom,
      to: qcDateTo,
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
      await dataService.runQc(record.lsh)
      push(`已完成 ${record.name} 的AI质控`)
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
    const targets = records.filter((record) => selected.includes(record.lsh))
    setQcConfirmOpen(false)
    try {
      for (const record of targets) {
        await dataService.runQc(record.lsh)
      }
      push(`已完成 ${targets.length} 份病历的AI质控`)
      setSelected([])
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
      load()
    } catch (reason) {
      push(reason instanceof Error ? reason.message : '归档失败')
    } finally {
      setArchiveRunning(false)
    }
  }

  if (loading) return <LoadingState label="正在加载质控病历" />
  if (error) return <ErrorState description={error} onRetry={load} />

  const title = type === 'outpatient' ? '门诊病历质控' : '住院病历质控'
  const doctorLabel = type === 'outpatient' ? '接诊医师' : '经治医师'
  const selectedRecords = records.filter((record) => selected.includes(record.lsh))
  const selectedRerunCount = selectedRecords.filter((record) => record.qcStatus === 'done').length
  const archiveEligibleRecords = selectedRecords.filter(
    (record) =>
      record.qcStatus === 'done' &&
      record.archiveStatus !== 'archived' &&
      !activeLsh.has(record.lsh),
  )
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
            { key: 'pending' as const, label: `待处理病历（${pendingRecords.length}）` },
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
          <select className="select" value={doctorFilter} onChange={(event) => setDoctorFilter(event.target.value)}>
            <option value="all">全部医师</option>
            {doctors.map((doctor) => (
              <option key={doctor} value={doctor}>{doctor}</option>
            ))}
          </select>
          {activeTab === 'pending' ? (
            <select className="select" value={qcFilter} onChange={(event) => setQcFilter(event.target.value)}>
              <option value="all">全部质控状态</option>
              <option value="not_run">未质控</option>
              <option value="running">质控中</option>
              <option value="done">已质控</option>
              <option value="failed">质控失败</option>
              <option value="cancelled">已取消</option>
            </select>
          ) : null}
          <input
            className="input qc-filter-date"
            type="date"
            aria-label="质控时间起"
            title="按最新质控时间筛选"
            value={qcDateFrom}
            onChange={(event) => setQcDateFrom(event.target.value)}
          />
          <input
            className="input qc-filter-date"
            type="date"
            aria-label="质控时间止"
            title="按最新质控时间筛选"
            value={qcDateTo}
            onChange={(event) => setQcDateTo(event.target.value)}
          />
          <select
            className="select"
            value={recordSort}
            onChange={(event) => setRecordSort(event.target.value as QcRecordSort)}
            aria-label="排序方式"
          >
            <option value="latestQc">最新质控时间（默认）</option>
            <option value="visitTime">提交时间（新到旧）</option>
            <option value="scoreAsc">质控得分（低到高）</option>
            <option value="highDesc">高危问题数（多到少）</option>
          </select>
          {activeTab === 'pending' ? (
            <div className="toolbar-right">
              <button
                className="btn primary"
                type="button"
                disabled={!canOperate || selected.length === 0}
                onClick={() => setQcConfirmOpen(true)}
              >
                <Sparkles size={14} />
                发起AI质控{selected.length ? `（${selected.length}）` : ''}
              </button>
              <button
                className="btn"
                type="button"
                disabled={!canOperate || archiveEligibleRecords.length === 0}
                title={
                  archiveEligibleRecords.length === 0
                    ? '仅已质控且未在整改/复核中的病历可归档'
                    : undefined
                }
                onClick={() => {
                  setArchiveSignature(false)
                  setArchiveSkipped(selectedRecords.length - archiveEligibleRecords.length)
                  setArchiveTargets(archiveEligibleRecords)
                }}
              >
                <Archive size={14} />
                批量归档
                {archiveEligibleRecords.length
                  ? `（${archiveEligibleRecords.length}）`
                  : ''}
              </button>
            </div>
          ) : null}
        </div>

        {activeTab === 'pending' ? (
          pendingRecords.length === 0 ? (
            <EmptyState title="暂无待处理病历" />
          ) : (
            <>
              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>
                        <input
                          type="checkbox"
                          aria-label="选择当前页待处理病历"
                          checked={
                            pagedPending.length > 0 &&
                            pagedPending.every(
                              (record) =>
                                selected.includes(record.lsh) || record.qcStatus === 'running',
                            )
                          }
                          onChange={(event) =>
                            setSelected(
                              event.target.checked
                                ? Array.from(
                                    new Set([
                                      ...selected,
                                      ...pagedPending
                                        .filter((record) => record.qcStatus !== 'running')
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
                      <th>最新质控时间</th>
                      <th>得分</th>
                      <th>高危</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedPending.map((record) => (
                      <tr key={record.lsh}>
                        <td>
                          <input
                            type="checkbox"
                            aria-label={`选择${record.name}`}
                            checked={selected.includes(record.lsh)}
                            disabled={record.qcStatus === 'running'}
                            onChange={() => toggle(record.lsh)}
                          />
                        </td>
                        <td className="strong">{record.lsh}</td>
                        <td>{record.name}</td>
                        <td>{record.dept}</td>
                        <td>{record.doctorName}</td>
                        <td>{record.visitTime}</td>
                        <td><StatusTag value={qcStatusLabel(record.qcStatus)} /></td>
                        <td>{record.latestQcTime ?? '-'}</td>
                        <td>{record.qcStatus === 'done' ? record.score ?? '-' : '-'}</td>
                        <td>
                          {record.qcStatus === 'done' ? (
                            <span className="tag red">{record.highCount}</span>
                          ) : (
                            '-'
                          )}
                        </td>
                        <td className="actions">
                          {record.qcStatus === 'done' ? (
                            <>
                              <button
                                className="btn sm"
                                type="button"
                                onClick={() => openRecord(record.lsh, 'rectification')}
                              >
                                整改处理
                              </button>
                              <button
                                className="btn sm"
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
                            </>
                          ) : record.qcStatus === 'running' ? (
                            <button
                              className="btn sm"
                              type="button"
                              disabled={!canOperate}
                              onClick={() => void cancelSingleQc(record)}
                            >
                              取消质控
                            </button>
                          ) : (
                            <button
                              className="btn sm"
                              type="button"
                              disabled={!canOperate}
                              onClick={() => void runSingleQc(record)}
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
                          <td>{record?.latestQcTime ?? '-'}</td>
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
                            {record ? (
                              <button
                                className="btn sm"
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
                      <th>{doctorLabel}</th>
                      <th>整改轮次</th>
                      <th>标注问题数</th>
                      <th>{rectifySub === 'pending' ? '整改反馈说明' : '医生整改说明'}</th>
                      <th>{rectifySub === 'pending' ? '打回时间' : '医生提交时间'}</th>
                      <th>状态</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedRectify.map((message) => (
                      <tr key={message.id}>
                        <td className="strong">{message.lsh}</td>
                        <td>{message.patientName}</td>
                        <td>{message.doctorName}</td>
                        <td>第 {message.roundNo} 轮</td>
                        <td>{message.markedIssueIds?.length ?? 0}</td>
                        <td>{rectifySub === 'pending' ? message.note : message.doctorNote ?? '-'}</td>
                        <td>
                          {rectifySub === 'pending'
                            ? message.feedbackTime
                            : message.doctorSubmitTime ?? '-'}
                        </td>
                        <td><StatusTag value={roundStatusLabel(message.status)} /></td>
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
                    ))}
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
        title="发起AI质控"
        confirmText="确认发起"
        onCancel={() => setQcConfirmOpen(false)}
        onConfirm={runQc}
      >
        <div className="confirm-summary">
          <div>
            <span>本次质控</span>
            <strong>{selected.length} 份病历</strong>
          </div>
          <div>
            <span>其中重新质控</span>
            <strong>{selectedRerunCount} 份</strong>
          </div>
          <div>
            <span>执行结果</span>
            <strong>成功后更新最新质控结果，原结果保留为审计历史。</strong>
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
                  <th>得分</th>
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
          {archiveIssueSummary.total > 0 ? (
            <div className="notice warning">
              <TriangleAlert size={15} />
              <span>所选病历仍有未关闭问题，归档不会自动关闭问题，请确认已完成业务判断。</span>
            </div>
          ) : null}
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

  const renderDocs = (docs: DocumentNode[]) =>
    qcCategoryOrder.map((category) => {
      const categoryDocs = docs.filter((doc) => doc.category === category)
      if (categoryDocs.length === 0) return null
      return (
        <details className="tree-disclosure" key={category} open>
          <summary className="tree-disclosure-toggle">{category}</summary>
          <div className="tree-disclosure-children">
            {categoryDocs.map((doc) => (
              <button
                key={doc.id}
                type="button"
                className={`tree-node ${doc.id === selectedDocId ? 'active' : ''}`}
                onClick={() => onSelect(doc.id)}
              >
                {doc.name}
              </button>
            ))}
          </div>
        </details>
      )
    })

  return (
    <div className="doc-tree" style={{ borderRight: 0 }}>
      <details className="tree-disclosure" open>
        <summary className="tree-disclosure-toggle">本次记录</summary>
        <div className="tree-disclosure-children">{renderDocs(current)}</div>
      </details>
      {historyGroups.length > 0 ? (
        <details className="tree-disclosure">
          <summary className="tree-disclosure-toggle">历史资料</summary>
          <div className="tree-disclosure-children">
            {historyGroups.map(([visitKey, docs]) => (
              <details className="tree-disclosure" key={visitKey}>
                <summary className="tree-disclosure-toggle">
                  {docs[0]?.visitTime} · {docs[0]?.dept} · {visitKey}
                </summary>
                <div className="tree-disclosure-children">{renderDocs(docs)}</div>
              </details>
            ))}
          </div>
        </details>
      ) : null}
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
  const [selectedDocId, setSelectedDocId] = useState('')
  const [highlight, setHighlight] = useState<{
    docId: string
    fieldKey?: string
    severity: QcIssue['severity']
  } | null>(null)
  const [markedIssueIds, setMarkedIssueIds] = useState<string[]>([])
  const [feedbackNote, setFeedbackNote] = useState('')
  const [evidenceIssue, setEvidenceIssue] = useState<QcIssue | null>(null)
  const [confirm, setConfirm] = useState<'return' | 'approve' | 'reject' | null>(null)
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
    ])
      .then(([nextPatient, nextDocuments, nextIssues, nextRounds]) => {
        setPatient(nextPatient)
        setDocuments(nextDocuments)
        setIssues(nextIssues)
        setRounds(nextRounds)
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
    setSubmitting(true)
    try {
      if (confirm === 'return') {
        await dataService.returnForRectification(lsh, feedbackNote, markedIssueIds)
        push('已退回医生整改')
      } else if (confirm === 'approve' && round) {
        await dataService.reviewRectification(round.id, '审核通过', feedbackNote, markedIssueIds)
        push('本轮复核已通过，病历进入待归档')
      } else if (confirm === 'reject' && round) {
        await dataService.reviewRectification(round.id, '复核退回', feedbackNote, markedIssueIds)
        push('已退回整改并生成新一轮次')
      }
      setConfirm(null)
      navigate(
        returnTo ||
          `/qc/${patient?.visitType === 'outpatient' ? 'outpatient' : 'inpatient'}`,
      )
    } catch (reason) {
      push(reason instanceof Error ? reason.message : '提交失败')
    } finally {
      setSubmitting(false)
    }
  }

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
            返回列表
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
                <span className="tag blue">只读</span>
              </div>
            </div>
            <div className="patient-meta">
              <span>质控得分 {patient.score ?? '-'}</span>
              <span>最新质控 {patient.latestQcTime ?? '-'}</span>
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
            <div className="quality-metrics">
              <div className="quality-metric red">
                <strong>{highCount}</strong>
                <span>高危</span>
              </div>
              <div className="quality-metric orange">
                <strong>{reviewCount}</strong>
                <span>需复核</span>
              </div>
              <div className="quality-metric green">
                <strong>{patient.score ?? '-'}</strong>
                <span>质控得分</span>
              </div>
            </div>

            {round ? (
              <div className="notice" style={{ display: 'block', marginTop: 10 }}>
                <strong style={{ color: 'var(--text)' }}>
                  {context === 'view' ? '整改反馈说明' : '本轮质控反馈'}
                </strong>
                <div style={{ marginTop: 4 }}>{round.note}</div>
                {context === 'review' ? (
                  <>
                    <div style={{ marginTop: 10, fontWeight: 600, color: 'var(--text)' }}>医生整改说明</div>
                    <div style={{ marginTop: 4 }}>{round.doctorNote ?? '-'}</div>
                  </>
                ) : null}
                <div className="muted-text" style={{ marginTop: 8 }}>
                  第 {round.roundNo} 轮 · {round.feedbackTime}
                </div>
              </div>
            ) : null}

            {roundIssues.map((issue) => {
              const marked = markedIssueIds.includes(issue.id) || Boolean(issue.marked)
              const focused = issue.id === focusIssueId
              return (
                <article
                  key={issue.id}
                  data-issue-id={issue.id}
                  className={`issue-card ${issue.severity === 'review' ? 'review' : ''}`}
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
                    <span className="issue-location">{issue.location}</span>
                    <button className="btn sm" type="button" onClick={() => setEvidenceIssue(issue)}>
                      <BookOpen size={12} />
                      查看依据
                    </button>
                  </div>
                  <div className="issue-copy">
                    <strong style={{ color: 'var(--text)' }}>AI判断说明：</strong>
                    {issue.aiExplanation}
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
                  </div>
                </article>
              )
            })}

            {canEditNote ? (
              <>
                <label className="form-field" style={{ marginTop: 10 }}>
                  <span>
                    {context === 'rectification' ? '整改反馈说明' : '复核意见'}{' '}
                    {context === 'rectification' ? (
                      <span style={{ color: 'var(--danger)' }}>*</span>
                    ) : null}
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
                <div className="notice" style={{ marginTop: 8 }}>
                  <AlertCircle size={14} />
                  <span>已标注 {markedIssueIds.length} 个问题。未勾选不代表问题通过，勾选仅用于强调下一轮重点。</span>
                </div>
              </>
            ) : null}

            <div className="voice-action-row" style={{ marginTop: 12 }}>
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
                <span className="muted-text">当前为待整改冻结视图，仅可查看。</span>
              ) : null}
            </div>
          </div>
        </aside>
      </div>

      <ConfirmDialog
        open={Boolean(confirm)}
        title={
          confirm === 'approve'
            ? '确认复核通过'
            : confirm === 'reject'
              ? '确认退回整改'
              : '确认退回整改'
        }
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
                ? '整轮通过，病历进入待归档。'
                : '生成本轮整改要求，历史轮次保留。'}
            </strong>
          </div>
          <div>
            <span>重点标注</span>
            <strong>{markedIssueIds.length} 个问题</strong>
          </div>
        </div>
      </ConfirmDialog>

      <QcEvidencePanel issue={evidenceIssue} onClose={() => setEvidenceIssue(null)} />
    </div>
  )
}
