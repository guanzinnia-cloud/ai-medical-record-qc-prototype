import {
  Archive,
  BedDouble,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  FileSearch,
  Import,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  TriangleAlert,
  XCircle,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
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
  EmptyState,
  ErrorState,
  LoadingState,
  Modal,
  StatusTag,
} from '../components/ui'
import { dataService } from '../services/dataService'
import type {
  OverviewData,
  PatientVisit,
  QcEvidence,
  QcIssue,
  QcRule,
  RectificationMessage,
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

type EvidenceCategory =
  | '本次病历'
  | '检查结果'
  | '检验结果'
  | '历史资料'
  | '医嘱'
  | '病案首页'
  | '规则依据'

const evidenceCategoryOrder: EvidenceCategory[] = [
  '本次病历',
  '检查结果',
  '检验结果',
  '历史资料',
  '医嘱',
  '病案首页',
  '规则依据',
]

function evidenceCategory(source: QcEvidence): EvidenceCategory {
  if (source.relation === '检验报告' || source.type.includes('检验')) return '检验结果'
  if (
    source.relation === '检查报告' ||
    source.relation === '病理报告' ||
    source.type.includes('检查') ||
    source.type.includes('病理')
  ) {
    return '检查结果'
  }
  if (source.directory === '历史病历') return '历史资料'
  if (source.directory === '医嘱' || source.relation === '医嘱') return '医嘱'
  if (source.directory === '病案首页') return '病案首页'
  if (source.directory === '规则依据') return '规则依据'
  return '本次病历'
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
        description="全院门诊与住院病历质控运行情况"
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

export function QcRecordsPage({ type }: { type: 'outpatient' | 'inpatient' }) {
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
        reviewDecision === 'approve' ? '审核通过' : '待整改',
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
              <span>解锁只改变提交状态：退回编辑中/未提交；质控得分和问题结果保持不变，本次操作留痕。</span>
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
              {evidenceCategoryOrder.map((category) => {
                const items =
                  category === '规则依据'
                    ? []
                    : evidenceIssue.evidence.filter((item) => evidenceCategory(item) === category)
                if (category === '规则依据') {
                  return (
                    <div key={category} className="notice" style={{ display: 'block' }}>
                      <div style={{ fontWeight: 600, color: 'var(--text)' }}>{category}</div>
                      <div style={{ marginTop: 4 }}>{evidenceIssue.ruleBasis}</div>
                    </div>
                  )
                }
                if (items.length === 0) return null
                return (
                  <div key={category} className="notice" style={{ display: 'block' }}>
                    <div style={{ fontWeight: 600, color: 'var(--text)' }}>{category}</div>
                    {items.map((item) => (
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
                )
              })}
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

export function QcScheduledPage() {
  const { can } = useAuth()
  const { push } = useToast()
  const canOperate = can('qc.scheduled.operate')
  const [tasks, setTasks] = useState<ScheduledTask[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<ScheduledTask | null>(null)
  const [creating, setCreating] = useState(false)
  const [runTarget, setRunTarget] = useState<ScheduledTask | null>(null)
  const [recordsTarget, setRecordsTarget] = useState<ScheduledTask | null>(null)
  const [formName, setFormName] = useState('')
  const [formType, setFormType] = useState<'门诊质控' | '住院质控'>('住院质控')
  const [formPlan, setFormPlan] = useState('')

  const load = () => {
    setLoading(true)
    dataService
      .listScheduledTasks()
      .then(setTasks)
      .catch((reason) => setError(reason instanceof Error ? reason.message : '加载失败'))
      .finally(() => setLoading(false))
  }

  useEffect(load, [])

  const openCreate = () => {
    setFormName('')
    setFormType('住院质控')
    setFormPlan('每天 09:00（长期有效）')
    setCreating(true)
    setEditing(null)
  }

  const openEdit = (task: ScheduledTask) => {
    setFormName(task.name)
    setFormType(task.type)
    setFormPlan(task.plan)
    setEditing(task)
    setCreating(false)
  }

  const saveTask = () => {
    if (!formName.trim() || !formPlan.trim()) {
      push('请填写任务名称和执行计划')
      return
    }
    if (editing) {
      setTasks((current) =>
        current.map((task) =>
          task.id === editing.id
            ? { ...task, name: formName.trim(), type: formType, plan: formPlan.trim() }
            : task,
        ),
      )
      push('定时任务已更新')
      setEditing(null)
      return
    }
    setTasks((current) => [
      ...current,
      {
        id: `schedule-${Date.now()}`,
        name: formName.trim(),
        type: formType,
        plan: formPlan.trim(),
        enabled: true,
        successCount: 0,
        failedCount: 0,
      },
    ])
    push('定时任务已创建')
    setCreating(false)
  }

  if (loading) return <LoadingState label="正在加载定时任务" />
  if (error) return <ErrorState description={error} onRetry={load} />

  const runRecords = [
    { time: '2026-12-06 09:00:02', total: 24, success: 24, failed: 0, duration: '1分12秒' },
    { time: '2026-12-05 09:00:03', total: 21, success: 20, failed: 1, duration: '1分06秒' },
    { time: '2026-12-04 09:00:01', total: 18, success: 18, failed: 0, duration: '58秒' },
    { time: '2026-12-03 09:00:04', total: 23, success: 23, failed: 0, duration: '1分18秒' },
  ]

  return (
    <div className="page-stack">
      <PageHeading
        title="定时批量质控"
        description="按计划自动拉取病历并创建质控任务"
        actions={
          <button
            className="btn primary"
            type="button"
            disabled={!canOperate}
            title={!canOperate ? '当前角色仅可查看' : undefined}
            onClick={openCreate}
          >
            <Plus size={14} />
            新建任务
          </button>
        }
      />

      <div className="card-grid">
        {tasks.map((task) => (
          <article className="schedule-card" key={task.id}>
            <div className="toolbar">
              <h3>{task.name}</h3>
              <span className="toolbar-right">
                <StatusTag value={task.enabled ? '启用' : '停用'} />
              </span>
            </div>
            <div className="schedule-meta">
              <span className="tag blue">{task.type}</span>
              <span>{task.plan}</span>
            </div>
            <div className="schedule-meta">
              <span>成功 {task.successCount}</span>
              <span>失败 {task.failedCount}</span>
            </div>
            <div className="schedule-actions">
              <button
                className="btn sm"
                type="button"
                disabled={!canOperate}
                onClick={() => setRunTarget(task)}
              >
                <Play size={12} />
                立即运行
              </button>
              <button className="btn sm" type="button" onClick={() => setRecordsTarget(task)}>
                运行记录
              </button>
              <button
                className="btn sm"
                type="button"
                disabled={!canOperate}
                onClick={() => openEdit(task)}
              >
                编辑
              </button>
              <button
                className="btn sm"
                type="button"
                disabled={!canOperate}
                onClick={() => {
                  setTasks((current) =>
                    current.map((item) =>
                      item.id === task.id ? { ...item, enabled: !item.enabled } : item,
                    ),
                  )
                  push(task.enabled ? '定时任务已停用' : '定时任务已启用')
                }}
              >
                {task.enabled ? '停用' : '启用'}
              </button>
            </div>
          </article>
        ))}
      </div>

      <section className="panel">
        <div className="panel-header">
          <div>
            <div className="panel-title">任务运行概览</div>
            <div className="panel-subtitle">最近一次执行结果与累计运行情况</div>
          </div>
        </div>
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>任务名称</th>
                <th>类型</th>
                <th>执行计划</th>
                <th>状态</th>
                <th>成功</th>
                <th>失败</th>
                <th>最近运行</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((task, index) => (
                <tr key={task.id}>
                  <td className="strong">{task.name}</td>
                  <td>{task.type}</td>
                  <td>{task.plan}</td>
                  <td>
                    <StatusTag value={task.enabled ? '启用' : '停用'} />
                  </td>
                  <td>{task.successCount}</td>
                  <td>{task.failedCount}</td>
                  <td>{index === 0 ? '2026-12-06 09:00' : index === 1 ? '2026-12-06 18:00' : '2026-11-01 08:30'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(runTarget)}
        title="立即运行定时任务"
        confirmText="开始运行"
        onCancel={() => setRunTarget(null)}
        onConfirm={() => {
          if (!runTarget) return
          setTasks((current) =>
            current.map((task) =>
              task.id === runTarget.id
                ? { ...task, successCount: task.successCount + 1 }
                : task,
            ),
          )
          push('任务已开始运行')
          setRunTarget(null)
        }}
      >
        {runTarget ? (
          <div className="confirm-summary">
            <div>
              <span>任务</span>
              <strong>{runTarget.name}</strong>
            </div>
            <div>
              <span>影响范围</span>
              <strong>按任务范围拉取待质控病历并创建质控任务。</strong>
            </div>
          </div>
        ) : null}
      </ConfirmDialog>

      <Modal
        open={Boolean(recordsTarget)}
        title="任务运行记录"
        onClose={() => setRecordsTarget(null)}
        footer={
          <button className="btn" type="button" onClick={() => setRecordsTarget(null)}>
            关闭
          </button>
        }
      >
        <div className="detail-stack">
          <div className="notice">
            <CalendarClock size={15} />
            <span>{recordsTarget?.name}</span>
          </div>
          <div className="data-table-wrap">
            <table className="data-table" style={{ minWidth: 520 }}>
              <thead>
                <tr>
                  <th>运行时间</th>
                  <th>病历数</th>
                  <th>成功</th>
                  <th>失败</th>
                  <th>耗时</th>
                </tr>
              </thead>
              <tbody>
                {runRecords.map((record) => (
                  <tr key={record.time}>
                    <td>{record.time}</td>
                    <td>{record.total}</td>
                    <td>{record.success}</td>
                    <td>{record.failed}</td>
                    <td>{record.duration}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Modal>

      <Modal
        open={creating || Boolean(editing)}
        title={editing ? '编辑定时任务' : '新建定时任务'}
        onClose={() => {
          setCreating(false)
          setEditing(null)
        }}
        footer={
          <>
            <button
              className="btn"
              type="button"
              onClick={() => {
                setCreating(false)
                setEditing(null)
              }}
            >
              取消
            </button>
            <button className="btn primary" type="button" onClick={saveTask}>
              保存
            </button>
          </>
        }
      >
        <div className="form-grid">
          <label className="form-field">
            <span>任务名称</span>
            <input className="input" value={formName} onChange={(event) => setFormName(event.target.value)} />
          </label>
          <label className="form-field">
            <span>质控类型</span>
            <select
              className="select"
              value={formType}
              onChange={(event) => setFormType(event.target.value as '门诊质控' | '住院质控')}
            >
              <option value="住院质控">住院质控</option>
              <option value="门诊质控">门诊质控</option>
            </select>
          </label>
          <label className="form-field full">
            <span>执行计划</span>
            <input className="input" value={formPlan} onChange={(event) => setFormPlan(event.target.value)} />
          </label>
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
}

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
            ? { ...rule, ...form, ruleCode: form.ruleCode.trim(), dimension: form.dimension.trim() }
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
        enabled: true,
      },
    ])
    push('规则已新增')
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
        description="规则启停、问题等级、修改方式与文书映射"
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
                  <th>质控维度</th>
                  <th>来源</th>
                  <th>文书模块</th>
                  <th>记录类型</th>
                  <th>分值</th>
                  <th>等级</th>
                  <th>修改方式</th>
                  <th>映射状态</th>
                  <th>启用</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((rule) => (
                  <tr key={rule.id}>
                    <td className="strong">{rule.ruleCode}</td>
                    <td>{rule.dimension}</td>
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
                    <td>
                      <StatusTag value={rule.mappingStatus} />
                    </td>
                    <td>
                      <Switch
                        checked={rule.enabled}
                        disabled={!canOperate}
                        label={`${rule.enabled ? '停用' : '启用'}${rule.ruleCode}`}
                        onChange={() => {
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
                <strong>本次文书、检查检验报告、医嘱记录</strong>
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
            </div>
            <div className="notice warning">
              <TriangleAlert size={15} />
              <span>未完成字段映射或修改方式确认的规则不会参与质控。</span>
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
          <label className="form-field full">
            <span>质控维度</span>
            <input
              className="input"
              value={form.dimension}
              onChange={(event) => setForm({ ...form, dimension: event.target.value })}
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
