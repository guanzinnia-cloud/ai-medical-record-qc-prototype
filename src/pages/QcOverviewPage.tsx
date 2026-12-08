import { ChevronLeft, ChevronRight, Download } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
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
import { useToast } from '../app/AppProviders'
import { ErrorState, LoadingState, Modal } from '../components/ui'
import { dataService } from '../services/dataService'
import { formatDateTime } from '../services/dateTime'
import type {
  OverviewDashboardData,
  OverviewGranularity,
} from '../types'

type OverviewRangePreset = 'today' | '7d' | '30d' | 'custom'

function formatDateInput(value: Date) {
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`
}

function shiftDate(value: string, days: number) {
  const date = new Date(`${value}T00:00:00`)
  date.setDate(date.getDate() + days)
  return formatDateInput(date)
}

function downloadCsv(filename: string, rows: Array<Array<string | number>>) {
  const body = rows
    .map((row) =>
      row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','),
    )
    .join('\n')
  const blob = new Blob([`\uFEFF${body}`], {
    type: 'text/csv;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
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

export function QcOverviewPage() {
  const { push } = useToast()
  const today = formatDateInput(new Date())
  const [rangePreset, setRangePreset] = useState<OverviewRangePreset>('7d')
  const [dateFrom, setDateFrom] = useState(() => shiftDate(today, -6))
  const [dateTo, setDateTo] = useState(today)
  const [visitType, setVisitType] = useState<'all' | 'outpatient' | 'inpatient'>('all')
  const [dept, setDept] = useState('all')
  const [doctor, setDoctor] = useState('all')
  const [granularity, setGranularity] = useState<OverviewGranularity>('day')
  const [data, setData] = useState<OverviewDashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [exportOpen, setExportOpen] = useState(false)
  const [exportFormat, setExportFormat] = useState<'html' | 'csv'>('html')
  const [rulePage, setRulePage] = useState(1)
  const [rulePageSize, setRulePageSize] = useState(10)
  const ruleTableWrapRef = useRef<HTMLDivElement>(null)

  const load = () => {
    setLoading(true)
    setError('')
    dataService
      .getOverviewDashboard({
        from: dateFrom,
        to: dateTo,
        visitType,
        dept,
        doctor,
        granularity,
      })
      .then(setData)
      .catch((reason) =>
        setError(reason instanceof Error ? reason.message : '加载失败'),
      )
      .finally(() => setLoading(false))
  }

  useEffect(load, [dateFrom, dateTo, visitType, dept, doctor, granularity])

  useEffect(() => {
    setRulePage(1)
  }, [dateFrom, dateTo, visitType, dept, doctor, granularity])

  useEffect(() => {
    const wrap = ruleTableWrapRef.current
    if (!wrap) return

    const updatePageSize = () => {
      const header = wrap.querySelector('thead')?.getBoundingClientRect().height ?? 32
      const row = wrap.querySelector('tbody tr')?.getBoundingClientRect().height ?? 31
      const available = wrap.clientHeight - header
      const nextSize = Math.max(1, Math.floor(available / Math.max(row, 1)))
      setRulePageSize((current) => (current === nextSize ? current : nextSize))
    }

    updatePageSize()
    const observer = new ResizeObserver(updatePageSize)
    observer.observe(wrap)
    return () => observer.disconnect()
  }, [data])

  const doctorOptions = useMemo(
    () =>
      (data?.options.doctors ?? []).filter(
        (item) => dept === 'all' || item.dept === dept,
      ),
    [data, dept],
  )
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

  const applyPreset = (preset: OverviewRangePreset) => {
    setRangePreset(preset)
    if (preset === 'today') {
      setDateFrom(today)
      setDateTo(today)
    } else if (preset === '7d') {
      setDateFrom(shiftDate(today, -6))
      setDateTo(today)
    } else if (preset === '30d') {
      setDateFrom(shiftDate(today, -29))
      setDateTo(today)
    }
  }

  if (loading) return <LoadingState label="正在加载质控总览" />
  if (error || !data) return <ErrorState description={error} onRetry={load} />

  const rulePageCount = Math.max(1, Math.ceil(data.topRules.length / rulePageSize))
  const currentRulePage = Math.min(rulePage, rulePageCount)
  const pagedRules = data.topRules.slice(
    (currentRulePage - 1) * rulePageSize,
    currentRulePage * rulePageSize,
  )

  const rangeLabel =
    rangePreset === 'today'
      ? '今日'
      : rangePreset === '7d'
        ? '近7日'
        : rangePreset === '30d'
          ? '近30日'
          : `${dateFrom} 至 ${dateTo}`
  const deptLabel = dept === 'all' ? '全部科室' : dept
  const doctorLabel = doctor === 'all' ? '全部医师' : doctor
  const visitTypeLabel =
    visitType === 'all' ? '全部门诊/住院' : visitType === 'outpatient' ? '门诊病历' : '住院病历'

  const exportSummaryRows: Array<Array<string | number>> = [
    ['统计范围', rangeLabel],
    ['就诊类型', visitTypeLabel],
    ['科室', deptLabel],
    ['医师', doctorLabel],
    [],
    ['指标', '数值'],
    ['质控完成量', data.metrics.reviewed],
    ['高危问题数', data.metrics.high],
    ['平均质控得分', data.metrics.avgScore?.toFixed(1) ?? '-'],
    [
      '整改完成率',
      data.metrics.rectifyRate == null ? '-' : `${data.metrics.rectifyRate}%`,
    ],
    ['归档完成量', data.metrics.archived],
    [],
    ['排名', '规则ID', '问题名称', '所属模块', '适用病历类型', '命中次数'],
    ...data.topRules.map((rule, index) => [
      index + 1,
      rule.ruleId,
      rule.issueName,
      rule.module,
      rule.recordType,
      rule.count,
    ]),
  ]

  const topRuleRowsHtml = data.topRules
    .map(
      (rule, index) =>
        `<tr><td>${index + 1}</td><td>${rule.ruleId}</td><td>${rule.issueName}</td><td>${rule.module}</td><td>${rule.recordType}</td><td>${rule.count}</td></tr>`,
    )
    .join('')

  const downloadAllIssues = () => {
    downloadCsv(`质控问题明细_${dateFrom}_${dateTo}.csv`, [
      [
        '流水号',
        '患者',
        '科室',
        '医师',
        '质控完成时间',
        '规则ID',
        '问题名称',
        '所属模块',
        '适用病历类型',
      ],
      ...data.issueRows.map((issue) => [
        issue.lsh,
        issue.patientName,
        issue.dept,
        issue.doctorName,
        issue.qcTime,
        issue.ruleId,
        issue.issueName,
        issue.module,
        issue.recordType,
      ]),
    ])
    push(`已导出 ${data.issueRows.length} 条问题明细`)
  }

  return (
    <div className="page-stack overview-page">
      <PageHeading
        title="质控总览"
        actions={
          <button
            className="btn"
            type="button"
            onClick={() => setExportOpen(true)}
          >
            <Download size={14} />
            导出报表
          </button>
        }
      />

      <div className="overview-filterbar">
        <div className="segmented overview-visit-tabs" aria-label="就诊类型">
          {[
            { key: 'all' as const, label: '全部' },
            { key: 'outpatient' as const, label: '门诊' },
            { key: 'inpatient' as const, label: '住院' },
          ].map((item) => (
            <button
              key={item.key}
              className={visitType === item.key ? 'active' : ''}
              type="button"
              onClick={() => {
                setVisitType(item.key)
                setDoctor('all')
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="segmented overview-range-tabs" aria-label="统计周期">
          {[
            { key: 'today' as const, label: '今日' },
            { key: '7d' as const, label: '近7日' },
            { key: '30d' as const, label: '近30日' },
            { key: 'custom' as const, label: '自定义' },
          ].map((item) => (
            <button
              key={item.key}
              className={rangePreset === item.key ? 'active' : ''}
              type="button"
              onClick={() => applyPreset(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="filter-date-range">
          <span>日期</span>
          <input
            className="input"
            type="date"
            value={dateFrom}
            onChange={(event) => {
              setRangePreset('custom')
              setDateFrom(event.target.value)
            }}
            aria-label="统计开始日期"
          />
          <span>至</span>
          <input
            className="input"
            type="date"
            value={dateTo}
            onChange={(event) => {
              setRangePreset('custom')
              setDateTo(event.target.value)
            }}
            aria-label="统计结束日期"
          />
        </div>
        <select
          className="select"
          value={dept}
          onChange={(event) => {
            setDept(event.target.value)
            setDoctor('all')
          }}
          aria-label="筛选科室"
        >
          <option value="all">全部科室</option>
          {data.options.departments.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
        <select
          className="select"
          value={doctor}
          onChange={(event) => setDoctor(event.target.value)}
          aria-label="筛选医师"
        >
          <option value="all">全部医师</option>
          {doctorGroups.map(([groupDept, items]) => (
            <optgroup key={groupDept} label={groupDept}>
              {items.map((item) => (
                <option key={`${item.name}-${item.dept}`} value={item.name}>
                  {item.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>

      <div className="metric-grid overview-kpi-grid">
        <div className="metric-card">
          <span>质控完成量</span>
          <strong>{data.metrics.reviewed}</strong>
          <small>周期内完成质控</small>
        </div>
        <div className="metric-card danger">
          <span>高危问题数</span>
          <strong>{data.metrics.high}</strong>
          <small>周期内新发现</small>
        </div>
        <div className="metric-card success">
          <span>平均质控得分</span>
          <strong>{data.metrics.avgScore?.toFixed(1) ?? '-'}</strong>
          <small>周期内完成病历</small>
        </div>
        <div className="metric-card warning">
          <span>整改完成率</span>
          <strong>
            {data.metrics.rectifyRate == null
              ? '-'
              : `${data.metrics.rectifyRate}%`}
          </strong>
          <small>复核通过 / 进入整改</small>
        </div>
        <div className="metric-card">
          <span>归档完成量</span>
          <strong>{data.metrics.archived}</strong>
          <small>周期内完成归档</small>
        </div>
      </div>

      <div className="overview-main-grid">
        <section className="panel overview-chart-panel">
          <div className="panel-header">
            <div>
              <div className="panel-title">质控问题趋势</div>
              <div className="panel-subtitle">
                按当前筛选条件聚合问题总数与高危问题数
              </div>
            </div>
            <div className="segmented small">
              {[
                { key: 'day' as const, label: '按日' },
                { key: 'week' as const, label: '按周' },
                { key: 'month' as const, label: '按月' },
              ].map((item) => (
                <button
                  key={item.key}
                  className={granularity === item.key ? 'active' : ''}
                  type="button"
                  onClick={() => setGranularity(item.key)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
          <div className="panel-body overview-chart-body">
            <div className="chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={data.trend}
                  margin={{ top: 8, right: 12, left: -18, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="issueFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#1677ff" stopOpacity={0.22} />
                      <stop offset="100%" stopColor="#1677ff" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#eef1f5" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#8a94a6' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#8a94a6' }}
                    axisLine={false}
                    tickLine={false}
                  />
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

        <section className="panel overview-rules-panel">
          <div className="panel-header">
            <div>
              <div className="panel-title">高频问题 TOP50</div>
              <div className="panel-subtitle">
                按最新一轮质控结果统计；同一病历同一规则同一文书同一问题仅计 1 次
              </div>
            </div>
            <button
              className="btn sm overview-panel-action"
              type="button"
              onClick={downloadAllIssues}
              disabled={data.issueRows.length === 0}
            >
              <Download size={12} />
              下载全部问题统计
            </button>
          </div>
          <div className="overview-rule-table-wrap" ref={ruleTableWrapRef}>
            <table className="data-table overview-rule-table">
              <thead>
                <tr>
                  <th>排名</th>
                  <th>规则ID</th>
                  <th>问题名称</th>
                  <th>所属模块</th>
                  <th>适用病历类型</th>
                  <th>命中次数</th>
                </tr>
              </thead>
              <tbody>
                {pagedRules.map((rule, index) => (
                  <tr key={`${rule.ruleId}-${rule.issueName}`}>
                    <td>
                      <span className="rank-index">
                        {(currentRulePage - 1) * rulePageSize + index + 1}
                      </span>
                    </td>
                    <td>{rule.ruleId}</td>
                    <td className="strong overview-rule-name" title={rule.issueName}>
                      {rule.issueName}
                    </td>
                    <td>{rule.module}</td>
                    <td>{rule.recordType}</td>
                    <td className="strong">{rule.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="overview-rule-pagination">
            <span>
              共 {data.topRules.length} 条 · 每页 {rulePageSize} 条 · 第 {currentRulePage} /{' '}
              {rulePageCount} 页
            </span>
            <div className="overview-rule-page-actions">
              <button
                className="icon-btn"
                type="button"
                aria-label="上一页"
                disabled={currentRulePage <= 1}
                onClick={() => setRulePage((page) => Math.max(1, page - 1))}
              >
                <ChevronLeft size={14} />
              </button>
              <button
                className="icon-btn"
                type="button"
                aria-label="下一页"
                disabled={currentRulePage >= rulePageCount}
                onClick={() => setRulePage((page) => Math.min(rulePageCount, page + 1))}
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </section>
      </div>

      <Modal
        open={exportOpen}
        title="导出统计报表"
        onClose={() => setExportOpen(false)}
        footer={
          <>
            <button
              className="btn"
              type="button"
              onClick={() => setExportOpen(false)}
            >
              取消
            </button>
            <button
              className="btn primary"
              type="button"
              onClick={() => {
                if (exportFormat === 'csv') {
                  downloadCsv(
                    `质控总览_${dateFrom}_${dateTo}.csv`,
                    exportSummaryRows,
                  )
                } else {
                  const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>质控统计报表</title><style>body{font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;padding:32px;color:#1f2329}h1{font-size:22px;margin:0 0 6px}p{color:#666;font-size:12px}table{width:100%;border-collapse:collapse;margin-top:18px;font-size:12px}th,td{padding:8px 10px;border-bottom:1px solid #e9edf3;text-align:left}th{background:#f5f7fa}.metrics{display:flex;gap:10px;margin-top:18px}.metric{border:1px solid #e9edf3;border-radius:8px;padding:10px 14px;min-width:120px}.metric span{display:block;color:#888;font-size:11px}.metric strong{display:block;font-size:20px;margin-top:4px}</style></head><body><h1>AI病历质控系统 · 质控总览报表</h1><p>统计范围：${rangeLabel} · ${visitTypeLabel} · ${deptLabel} · ${doctorLabel} · 导出时间：${formatDateTime()}</p><div class="metrics"><div class="metric"><span>质控完成量</span><strong>${data.metrics.reviewed}</strong></div><div class="metric"><span>高危问题数</span><strong>${data.metrics.high}</strong></div><div class="metric"><span>平均质控得分</span><strong>${data.metrics.avgScore?.toFixed(1) ?? '-'}</strong></div><div class="metric"><span>整改完成率</span><strong>${data.metrics.rectifyRate == null ? '-' : `${data.metrics.rectifyRate}%`}</strong></div><div class="metric"><span>归档完成量</span><strong>${data.metrics.archived}</strong></div></div><table><thead><tr><th>排名</th><th>规则ID</th><th>问题名称</th><th>所属模块</th><th>适用病历类型</th><th>命中次数</th></tr></thead><tbody>${topRuleRowsHtml}</tbody></table></body></html>`
                  const blob = new Blob([html], {
                    type: 'text/html;charset=utf-8',
                  })
                  const url = URL.createObjectURL(blob)
                  const anchor = document.createElement('a')
                  anchor.href = url
                  anchor.download = `质控总览报表_${dateFrom}_${dateTo}.html`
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
              <strong>
                {rangeLabel} · {visitTypeLabel} · {deptLabel} · {doctorLabel}
              </strong>
            </div>
          </div>
          <label className="form-field">
            <span>导出格式</span>
            <select
              className="select"
              value={exportFormat}
              onChange={(event) =>
                setExportFormat(event.target.value as 'html' | 'csv')
              }
            >
              <option value="html">HTML 报表</option>
              <option value="csv">Excel 统计数据（CSV）</option>
            </select>
          </label>
          <p className="overview-export-note">
            Excel 导出使用 CSV 格式，可直接用 Excel 打开；导出内容与当前日期、科室、医师筛选一致。
          </p>
        </div>
      </Modal>
    </div>
  )
}
