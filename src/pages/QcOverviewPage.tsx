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
type OverviewVisitType = 'all' | 'outpatient' | 'inpatient'
type ExportReportType = 'analysis' | 'issues'

interface ExportFilterState {
  dateFrom: string
  dateTo: string
  visitType: OverviewVisitType
  dept: string
  doctor: string
}

function formatDateInput(value: Date) {
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`
}

function shiftDate(value: string, days: number) {
  const date = new Date(`${value}T00:00:00`)
  date.setDate(date.getDate() + days)
  return formatDateInput(date)
}

function escapeHtml(value: string | number) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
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
  const [exportReportType, setExportReportType] =
    useState<ExportReportType>('analysis')
  const [exportRangePreset, setExportRangePreset] =
    useState<OverviewRangePreset>('7d')
  const [exportFilters, setExportFilters] = useState<ExportFilterState>({
    dateFrom: shiftDate(today, -6),
    dateTo: today,
    visitType: 'all',
    dept: 'all',
    doctor: 'all',
  })
  const [exportData, setExportData] = useState<OverviewDashboardData | null>(null)
  const [exportLoading, setExportLoading] = useState(false)
  const [exportError, setExportError] = useState('')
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

  useEffect(() => {
    if (!exportOpen) return
    let alive = true
    setExportLoading(true)
    setExportError('')
    dataService
      .getOverviewDashboard({
        ...exportFilters,
        granularity,
      })
      .then((next) => {
        if (alive) setExportData(next)
      })
      .catch((reason) => {
        if (alive) {
          setExportData(null)
          setExportError(reason instanceof Error ? reason.message : '导出数据加载失败')
        }
      })
      .finally(() => {
        if (alive) setExportLoading(false)
      })
    return () => {
      alive = false
    }
  }, [exportOpen, exportFilters, granularity])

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

  const openExport = () => {
    setExportFilters({ dateFrom, dateTo, visitType, dept, doctor })
    setExportRangePreset(rangePreset)
    setExportReportType('analysis')
    setExportFormat('html')
    setExportData(null)
    setExportError('')
    setExportOpen(true)
  }

  const applyExportPreset = (preset: OverviewRangePreset) => {
    setExportRangePreset(preset)
    if (preset === 'today') {
      setExportFilters((current) => ({
        ...current,
        dateFrom: today,
        dateTo: today,
      }))
    } else if (preset === '7d') {
      setExportFilters((current) => ({
        ...current,
        dateFrom: shiftDate(today, -6),
        dateTo: today,
      }))
    } else if (preset === '30d') {
      setExportFilters((current) => ({
        ...current,
        dateFrom: shiftDate(today, -29),
        dateTo: today,
      }))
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

  const exportRangeLabel =
    exportRangePreset === 'today'
      ? '今日'
      : exportRangePreset === '7d'
        ? '近7日'
        : exportRangePreset === '30d'
          ? '近30日'
          : `${exportFilters.dateFrom} 至 ${exportFilters.dateTo}`
  const exportDeptLabel =
    exportFilters.dept === 'all' ? '全部科室' : exportFilters.dept
  const exportDoctorLabel =
    exportFilters.doctor === 'all' ? '全部医师' : exportFilters.doctor
  const exportVisitTypeLabel =
    exportFilters.visitType === 'all'
      ? '全部门诊/住院'
      : exportFilters.visitType === 'outpatient'
        ? '门诊病历'
        : '住院病历'
  const exportGranularityLabel =
    granularity === 'day' ? '按日' : granularity === 'week' ? '按周' : '按月'
  const exportDoctorOptions = (exportData?.options.doctors ?? []).filter(
    (item) => exportFilters.dept === 'all' || item.dept === exportFilters.dept,
  )
  const exportDoctorGroups = (() => {
    const groups = new Map<string, typeof exportDoctorOptions>()
    exportDoctorOptions.forEach((item) => {
      const current = groups.get(item.dept) ?? []
      current.push(item)
      groups.set(item.dept, current)
    })
    return Array.from(groups.entries()).sort(([a], [b]) =>
      a.localeCompare(b, 'zh-CN'),
    )
  })()

  const exportScopeRows: Array<Array<string | number>> = [
    ['统计范围', exportRangeLabel],
    ['就诊类型', exportVisitTypeLabel],
    ['科室', exportDeptLabel],
    ['医师', exportDoctorLabel],
  ]

  const buildExportCsvRows = (
    source: OverviewDashboardData,
    reportType: ExportReportType,
  ): Array<Array<string | number>> => {
    if (reportType === 'issues') {
      return [
        ['报表类型', '质控问题明细'],
        ...exportScopeRows,
        [],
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
        ...source.issueRows.map((issue) => [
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
      ]
    }
    return [
      ['报表类型', '质控分析报告'],
      ...exportScopeRows,
      [],
      ['指标', '数值'],
      ['质控完成量', source.metrics.reviewed],
      ['高危问题数', source.metrics.high],
      ['平均质控得分', source.metrics.avgScore?.toFixed(1) ?? '-'],
      [
        '整改完成率',
        source.metrics.rectifyRate == null
          ? '-'
          : `${source.metrics.rectifyRate}%`,
      ],
      ['归档完成量', source.metrics.archived],
      [],
      ['趋势粒度', exportGranularityLabel],
      ['时间', '问题总数', '高危问题数'],
      ...source.trend.map((item) => [item.label, item.issues, item.high]),
      [],
      ['排名', '规则ID', '问题名称', '所属模块', '适用病历类型', '命中次数'],
      ...source.topRules.map((rule, index) => [
        index + 1,
        rule.ruleId,
        rule.issueName,
        rule.module,
        rule.recordType,
        rule.count,
      ]),
    ]
  }

  const buildExportHtml = (
    source: OverviewDashboardData,
    reportType: ExportReportType,
  ) => {
    const scopeHtml = exportScopeRows
      .map(
        ([label, value]) =>
          `<span>${escapeHtml(label)}：<strong>${escapeHtml(value)}</strong></span>`,
      )
      .join('')
    const metricsHtml = [
      ['质控完成量', source.metrics.reviewed],
      ['高危问题数', source.metrics.high],
      ['平均质控得分', source.metrics.avgScore?.toFixed(1) ?? '-'],
      [
        '整改完成率',
        source.metrics.rectifyRate == null
          ? '-'
          : `${source.metrics.rectifyRate}%`,
      ],
      ['归档完成量', source.metrics.archived],
    ]
      .map(
        ([label, value]) =>
          `<div class="metric"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`,
      )
      .join('')
    const trendRowsHtml = source.trend
      .map(
        (item) =>
          `<tr><td>${escapeHtml(item.label)}</td><td>${item.issues}</td><td>${item.high}</td></tr>`,
      )
      .join('')
    const topRuleRowsHtml = source.topRules
      .map(
        (rule, index) =>
          `<tr><td>${index + 1}</td><td>${escapeHtml(rule.ruleId)}</td><td>${escapeHtml(rule.issueName)}</td><td>${escapeHtml(rule.module)}</td><td>${escapeHtml(rule.recordType)}</td><td>${rule.count}</td></tr>`,
      )
      .join('')
    const issueRowsHtml = source.issueRows
      .map(
        (issue) =>
          `<tr><td>${escapeHtml(issue.lsh)}</td><td>${escapeHtml(issue.patientName)}</td><td>${escapeHtml(issue.dept)}</td><td>${escapeHtml(issue.doctorName)}</td><td>${escapeHtml(issue.qcTime)}</td><td>${escapeHtml(issue.ruleId)}</td><td>${escapeHtml(issue.issueName)}</td><td>${escapeHtml(issue.module)}</td><td>${escapeHtml(issue.recordType)}</td></tr>`,
      )
      .join('')
    const reportTitle =
      reportType === 'analysis' ? '质控分析报告' : '质控问题明细报表'
    const reportBody =
      reportType === 'analysis'
        ? `<h2>质控指标</h2><div class="metrics">${metricsHtml}</div><h2>质控问题趋势（${escapeHtml(exportGranularityLabel)}）</h2><table><thead><tr><th>时间</th><th>问题总数</th><th>高危问题数</th></tr></thead><tbody>${trendRowsHtml}</tbody></table><h2>高频问题 TOP50</h2><table><thead><tr><th>排名</th><th>规则ID</th><th>问题名称</th><th>所属模块</th><th>适用病历类型</th><th>命中次数</th></tr></thead><tbody>${topRuleRowsHtml}</tbody></table>`
        : `<h2>问题明细</h2><table><thead><tr><th>流水号</th><th>患者</th><th>科室</th><th>医师</th><th>质控完成时间</th><th>规则ID</th><th>问题名称</th><th>所属模块</th><th>适用病历类型</th></tr></thead><tbody>${issueRowsHtml}</tbody></table>`
    return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${reportTitle}</title><style>body{font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;padding:32px;color:#1f2329}h1{font-size:22px;margin:0 0 6px}h2{font-size:15px;margin:24px 0 8px}p{color:#666;font-size:12px}.scope{display:flex;gap:16px;flex-wrap:wrap;color:#666;font-size:12px}.scope strong{color:#1f2329}table{width:100%;border-collapse:collapse;margin-top:8px;font-size:12px}th,td{padding:8px 10px;border-bottom:1px solid #e9edf3;text-align:left}th{background:#f5f7fa}.metrics{display:flex;gap:10px;margin-top:10px;flex-wrap:wrap}.metric{border:1px solid #e9edf3;border-radius:8px;padding:10px 14px;min-width:120px}.metric span{display:block;color:#888;font-size:11px}.metric strong{display:block;font-size:20px;margin-top:4px}</style></head><body><h1>AI病历质控系统 · ${reportTitle}</h1><div class="scope">${scopeHtml}<span>导出时间：<strong>${formatDateTime()}</strong></span></div>${reportBody}</body></html>`
  }

  const runExport = () => {
    if (!exportData) return
    const reportName =
      exportReportType === 'analysis' ? '质控分析报告' : '质控问题明细'
    const filename = `${reportName}_${exportFilters.dateFrom}_${exportFilters.dateTo}`
    if (exportFormat === 'csv') {
      downloadCsv(
        `${filename}.csv`,
        buildExportCsvRows(exportData, exportReportType),
      )
    } else {
      const html = buildExportHtml(exportData, exportReportType)
      const blob = new Blob([html], {
        type: 'text/html;charset=utf-8',
      })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `${filename}.html`
      anchor.click()
      URL.revokeObjectURL(url)
    }
    push(`${reportName}已导出`)
    setExportOpen(false)
  }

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
            onClick={openExport}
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
        className="overview-export-modal"
        open={exportOpen}
        title="导出质控报表"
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
              disabled={exportLoading || !exportData}
              onClick={runExport}
            >
              {exportLoading ? '正在加载...' : '导出'}
            </button>
          </>
        }
      >
        <div className="detail-stack">
          <div className="form-field full">
            <span>报表类型</span>
            <div className="segmented">
              {[
                { key: 'analysis' as const, label: '质控分析报告' },
                { key: 'issues' as const, label: '问题明细报表' },
              ].map((item) => (
                <button
                  key={item.key}
                  className={exportReportType === item.key ? 'active' : ''}
                  type="button"
                  onClick={() => setExportReportType(item.key)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
          <div className="form-field full">
            <span>就诊类型</span>
            <div className="segmented">
              {[
                { key: 'all' as const, label: '全部' },
                { key: 'outpatient' as const, label: '门诊' },
                { key: 'inpatient' as const, label: '住院' },
              ].map((item) => (
                <button
                  key={item.key}
                  className={exportFilters.visitType === item.key ? 'active' : ''}
                  type="button"
                  onClick={() =>
                    setExportFilters((current) => ({
                      ...current,
                      visitType: item.key,
                      doctor: 'all',
                    }))
                  }
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
          <div className="form-field full">
            <span>统计周期</span>
            <div className="segmented">
              {[
                { key: 'today' as const, label: '今日' },
                { key: '7d' as const, label: '近7日' },
                { key: '30d' as const, label: '近30日' },
                { key: 'custom' as const, label: '自定义' },
              ].map((item) => (
                <button
                  key={item.key}
                  className={exportRangePreset === item.key ? 'active' : ''}
                  type="button"
                  onClick={() => applyExportPreset(item.key)}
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
                value={exportFilters.dateFrom}
                onChange={(event) => {
                  setExportRangePreset('custom')
                  setExportFilters((current) => ({
                    ...current,
                    dateFrom: event.target.value,
                  }))
                }}
                aria-label="导出开始日期"
              />
              <span>至</span>
              <input
                className="input"
                type="date"
                value={exportFilters.dateTo}
                onChange={(event) => {
                  setExportRangePreset('custom')
                  setExportFilters((current) => ({
                    ...current,
                    dateTo: event.target.value,
                  }))
                }}
                aria-label="导出结束日期"
              />
            </div>
          </div>
          <div className="form-grid">
            <label className="form-field">
              <span>科室</span>
              <select
                className="select"
                value={exportFilters.dept}
                onChange={(event) =>
                  setExportFilters((current) => ({
                    ...current,
                    dept: event.target.value,
                    doctor: 'all',
                  }))
                }
              >
                <option value="all">全部科室</option>
                {(exportData?.options.departments ?? data.options.departments).map(
                  (item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ),
                )}
              </select>
            </label>
            <label className="form-field">
              <span>医师</span>
              <select
                className="select"
                value={exportFilters.doctor}
                onChange={(event) =>
                  setExportFilters((current) => ({
                    ...current,
                    doctor: event.target.value,
                  }))
                }
              >
                <option value="all">全部医师</option>
                {exportDoctorGroups.map(([groupDept, items]) => (
                  <optgroup key={groupDept} label={groupDept}>
                    {items.map((item) => (
                      <option key={`${item.name}-${item.dept}`} value={item.name}>
                        {item.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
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
                <option value="csv">Excel 数据（CSV）</option>
              </select>
            </label>
          </div>
          <div className="confirm-summary">
            <div>
              <span>导出范围</span>
              <strong>
                {exportRangeLabel} · {exportVisitTypeLabel} · {exportDeptLabel} ·{' '}
                {exportDoctorLabel}
              </strong>
            </div>
          </div>
          {exportLoading ? (
            <p className="overview-export-note">正在按所选范围加载导出数据...</p>
          ) : null}
          {exportError ? (
            <div className="notice danger" style={{ marginTop: 0 }}>
              {exportError}
            </div>
          ) : null}
          <p className="overview-export-note">
            质控分析报告包含五项指标、趋势和高频问题 TOP50；问题明细报表导出所选范围内的全部问题。CSV 可直接用 Excel 打开。
          </p>
        </div>
      </Modal>
    </div>
  )
}
