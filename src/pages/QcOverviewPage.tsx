import { Download } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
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
import { ErrorState, LoadingState, Modal, TablePagination } from '../components/ui'
import { dataService } from '../services/dataService'
import { formatDateTime } from '../services/dateTime'
import type {
  OverviewDashboardData,
  OverviewGranularity,
} from '../types'

type OverviewRangePreset = 'today' | '7d' | '30d' | 'custom'
type ExportMode = 'report' | 'issues'
type ExportFormat = 'pdf' | 'word'

interface ExportFilterState {
  dateFrom: string
  dateTo: string
  visitType: 'all' | 'outpatient' | 'inpatient'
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

function downloadWord(filename: string, html: string) {
  const wordHtml = html.replace(
    '<html lang="zh-CN">',
    '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" lang="zh-CN">',
  )
  const blob = new Blob(['\uFEFF', wordHtml], {
    type: 'application/msword;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `${filename}.doc`
  anchor.click()
  URL.revokeObjectURL(url)
}

function printPdf(html: string) {
  const frame = document.createElement('iframe')
  frame.setAttribute('aria-hidden', 'true')
  frame.style.position = 'fixed'
  frame.style.left = '-10000px'
  frame.style.top = '0'
  frame.style.width = '1024px'
  frame.style.height = '768px'
  frame.style.border = '0'
  document.body.appendChild(frame)
  const frameDocument = frame.contentDocument
  if (!frameDocument || !frame.contentWindow) {
    frame.remove()
    return
  }
  frameDocument.open()
  frameDocument.write(html)
  frameDocument.close()
  frame.contentWindow.focus()
  frame.contentWindow.print()
  window.setTimeout(() => frame.remove(), 1000)
}

export function QcOverviewPage() {
  const { can } = useAuth()
  const { push } = useToast()
  const navigate = useNavigate()
  const canOperate = can('qc.overview.operate')
  const today = formatDateInput(new Date())
  const [rangePreset, setRangePreset] = useState<OverviewRangePreset>('30d')
  const [dateFrom, setDateFrom] = useState(() => shiftDate(today, -29))
  const [dateTo, setDateTo] = useState(today)
  const [visitType, setVisitType] = useState<'all' | 'outpatient' | 'inpatient'>('all')
  const [dept, setDept] = useState('all')
  const [doctor, setDoctor] = useState('all')
  const [granularity, setGranularity] = useState<OverviewGranularity>('day')
  const [data, setData] = useState<OverviewDashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [exportOpen, setExportOpen] = useState(false)
  const [exportMode, setExportMode] = useState<ExportMode>('report')
  const [exportFormat, setExportFormat] = useState<ExportFormat>('pdf')
  const [exportRangePreset, setExportRangePreset] =
    useState<OverviewRangePreset>('30d')
  const [exportFilters, setExportFilters] = useState<ExportFilterState>({
    dateFrom: shiftDate(today, -29),
    dateTo: today,
    visitType: 'all',
    dept: 'all',
    doctor: 'all',
  })
  const [exportData, setExportData] = useState<OverviewDashboardData | null>(null)
  const [exportLoading, setExportLoading] = useState(false)
  const [exportError, setExportError] = useState('')
  const [rulePage, setRulePage] = useState(1)
  const [rulePageSize, setRulePageSize] = useState(20)
  const ruleTableWrapRef = useRef<HTMLDivElement>(null)

  const load = (silent = false) => {
    if (!silent) {
      setLoading(true)
      setError('')
    }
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
        {
          if (!silent) {
            setError(reason instanceof Error ? reason.message : '加载失败')
          }
        },
      )
      .finally(() => {
        if (!silent) setLoading(false)
      })
  }

  useEffect(() => {
    load()
  }, [dateFrom, dateTo, visitType, dept, doctor, granularity])

  useEffect(() => {
    const refresh = () => load(true)
    window.addEventListener('qc:patients-changed', refresh)
    window.addEventListener('qc:tasks-changed', refresh)
    return () => {
      window.removeEventListener('qc:patients-changed', refresh)
      window.removeEventListener('qc:tasks-changed', refresh)
    }
  }, [dateFrom, dateTo, visitType, dept, doctor, granularity])

  useEffect(() => {
    setRulePage(1)
  }, [dateFrom, dateTo, visitType, dept, doctor, granularity])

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

  const openExport = (mode: ExportMode) => {
    if (!canOperate) return
    setExportMode(mode)
    setExportFilters({ dateFrom, dateTo, visitType, dept, doctor })
    setExportRangePreset(rangePreset)
    setExportFormat('pdf')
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
  ): Array<Array<string | number>> => {
    return [
      ['报表类型', '质控分析报表'],
      ...exportScopeRows,
      [],
      ['指标', '数值'],
      ['质控完成量', source.metrics.reviewed],
      ['高危问题数', source.metrics.high],
      ['平均质控得分', source.metrics.avgScore?.toFixed(1) ?? '-'],
      ['整改中病历数', source.metrics.rectifying],
      ['确认通过量', source.metrics.confirmedPassed],
      [
        '整改完成率',
        source.metrics.rectifyRate == null
          ? '-'
          : `${source.metrics.rectifyRate}%`,
      ],
      [
        '整改拦截率',
        source.metrics.interceptRate == null
          ? '-'
          : `${source.metrics.interceptRate}%`,
      ],
      [
        '已通过病历平均分',
        source.metrics.passedAvgScore?.toFixed(1) ?? '-',
      ],
      [],
      ['趋势粒度', exportGranularityLabel],
      ['时间', '问题总数', '高危问题数'],
      ...source.trend.map((item) => [item.label, item.issues, item.high]),
      [],
      [
        '排名',
        '规则ID',
        '问题名称',
        '等级',
        '所属模块',
        '适用病历类型',
        '命中次数',
        '反馈数',
      ],
      ...source.topRules.map((rule, index) => [
        index + 1,
        rule.ruleId,
        rule.issueName,
        rule.severity === 'high' ? '高危' : '需复核',
        rule.module,
        rule.recordType,
        rule.count,
        rule.feedbackCount,
      ]),
    ]
  }

  const buildExportHtml = (
    source: OverviewDashboardData,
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
      ['整改中病历数', source.metrics.rectifying],
      ['确认通过量', source.metrics.confirmedPassed],
      [
        '整改完成率',
        source.metrics.rectifyRate == null
          ? '-'
          : `${source.metrics.rectifyRate}%`,
      ],
      [
        '整改拦截率',
        source.metrics.interceptRate == null
          ? '-'
          : `${source.metrics.interceptRate}%`,
      ],
      [
        '已通过病历平均分',
        source.metrics.passedAvgScore?.toFixed(1) ?? '-',
      ],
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
          `<tr><td>${index + 1}</td><td>${escapeHtml(rule.ruleId)}</td><td>${escapeHtml(rule.issueName)}</td><td>${rule.severity === 'high' ? '高危' : '需复核'}</td><td>${escapeHtml(rule.module)}</td><td>${escapeHtml(rule.recordType)}</td><td>${rule.count}</td><td>${rule.feedbackCount}</td></tr>`,
      )
      .join('')
    const reportTitle = '质控分析报表'
    const reportBody = `<h2>质控指标</h2><div class="metrics">${metricsHtml}</div><h2>质控问题趋势（${escapeHtml(exportGranularityLabel)}）</h2><table><thead><tr><th>时间</th><th>问题总数</th><th>高危问题数</th></tr></thead><tbody>${trendRowsHtml}</tbody></table><h2>高频问题 TOP50</h2><table><thead><tr><th>排名</th><th>规则ID</th><th>问题名称</th><th>等级</th><th>所属模块</th><th>适用病历类型</th><th>命中次数</th><th>反馈数</th></tr></thead><tbody>${topRuleRowsHtml}</tbody></table>`
    return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${reportTitle}</title><style>@page{size:A4;margin:12mm}body{font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;padding:32px;color:#1f2329}h1{font-size:22px;margin:0 0 6px}h2{font-size:15px;margin:24px 0 8px}p{color:#666;font-size:12px}.scope{display:flex;gap:16px;flex-wrap:wrap;color:#666;font-size:12px}.scope strong{color:#1f2329}table{width:100%;border-collapse:collapse;margin-top:8px;font-size:12px}th,td{padding:8px 10px;border-bottom:1px solid #e9edf3;text-align:left}th{background:#f5f7fa}.metrics{display:flex;gap:10px;margin-top:10px;flex-wrap:wrap}.metric{border:1px solid #e9edf3;border-radius:8px;padding:10px 14px;min-width:120px}.metric span{display:block;color:#888;font-size:11px}.metric strong{display:block;font-size:20px;margin-top:4px}@media print{body{padding:0}}</style></head><body><h1>病历智能质控系统 · ${reportTitle}</h1><div class="scope">${scopeHtml}<span>导出时间：<strong>${formatDateTime()}</strong></span></div>${reportBody}</body></html>`
  }

  const buildAllIssueCsvRows = (
    source: OverviewDashboardData,
  ): Array<Array<string | number>> => {
    return [
      [
        '流水号',
        '患者姓名',
        '科室',
        '医师',
        '质控时间',
        '就诊类型',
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
        issue.visitType === 'outpatient' ? '门诊病历' : '住院病历',
        issue.ruleId,
        issue.issueName,
        issue.module,
        issue.recordType,
      ]),
    ]
  }

  const runExport = () => {
    if (!canOperate || !exportData) return
    if (exportMode === 'issues') {
      downloadCsv(
        `全部问题统计_${exportFilters.dateFrom}_${exportFilters.dateTo}.csv`,
        buildAllIssueCsvRows(exportData),
      )
      push('全部问题统计已导出')
      setExportOpen(false)
      return
    }
    const reportName = '质控分析报表'
    const filename = `${reportName}_${exportFilters.dateFrom}_${exportFilters.dateTo}`
    const html = buildExportHtml(exportData)
    if (exportFormat === 'word') {
      downloadWord(filename, html)
    } else {
      printPdf(html)
    }
    push(`${reportName}已导出`)
    setExportOpen(false)
  }

  return (
    <div className="page-stack overview-page">
      <div className="overview-filterbar" data-ann="qc-overview-filters">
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
        <button
          className="btn overview-export-btn"
          data-ann="qc-overview-export-report"
          type="button"
          disabled={!canOperate}
          onClick={() => openExport('report')}
        >
          <Download size={14} />
          导出质控分析报表
        </button>
      </div>

      <div className="metric-grid overview-kpi-grid" data-ann="qc-overview-kpis">
        <div
          className="metric-card"
          title="统计周期内至少完成 1 次管理端质控的去重病历数，同一病历多次质控只计 1 次。"
        >
          <span>质控完成量</span>
          <strong>{data.metrics.reviewed}</strong>
          <small>周期内至少完成1次管理端质控的去重病历数，同一病历多次质控只计1次</small>
        </div>
        <div
          className="metric-card danger"
          title="纳入质控完成量的病历，每份只取最新一次管理端质控结果的高危问题数求和。"
        >
          <span>高危问题数</span>
          <strong>{data.metrics.high}</strong>
          <small>质控完成量内各病历最新一次管理端质控结果的高危问题数合计</small>
        </div>
        <div
          className="metric-card success"
          title="纳入质控完成量的病历，每份取最新一次管理端质控得分求平均；无得分不计入分母。"
        >
          <span>平均质控得分</span>
          <strong>{data.metrics.avgScore?.toFixed(1) ?? '-'}</strong>
          <small>质控完成量内各病历最新一次管理端质控得分的平均值，无得分不计入分母</small>
        </div>
        <div
          className="metric-card warning"
          title="当前处于待整改或待整改确认状态、且未确认通过的去重病历数；不随日期范围变化，仍受就诊类型、科室、医师筛选影响。"
        >
          <span>整改中病历数</span>
          <strong>{data.metrics.rectifying}</strong>
          <small>当前待整改或待整改确认且未确认通过的去重病历数，不随日期范围变化</small>
        </div>
        <div
          className="metric-card"
          title="确认通过时间位于统计周期内的去重病历数，包含直接通过和整改后通过。"
        >
          <span>确认通过量</span>
          <strong>{data.metrics.confirmedPassed}</strong>
          <small>周期内确认通过的去重病历数，含直接通过和整改后通过</small>
        </div>
        <div
          className="metric-card warning"
          title="分母为统计周期内进入整改的去重病历数；分子为上述病历中截至所选统计结束日期已确认通过的去重病历数；同一病历只计 1 次。"
        >
          <span>整改完成率</span>
          <strong>
            {data.metrics.rectifyRate == null
              ? '-'
              : `${data.metrics.rectifyRate}%`}
          </strong>
          <small>周期内进入整改且截至所选统计结束日期已确认通过 ÷ 周期内进入整改</small>
        </div>
        <div
          className="metric-card danger"
          title="统计周期内确认通过病历中，确认通过前至少被退回整改 1 次的去重病历数 ÷ 统计周期内确认通过病历数。"
        >
          <span>整改拦截率</span>
          <strong>
            {data.metrics.interceptRate == null
              ? '-'
              : `${data.metrics.interceptRate}%`}
          </strong>
          <small>周期内确认通过病历中，确认通过前至少退回整改1次 ÷ 周期内确认通过病历数</small>
        </div>
        <div
          className="metric-card success"
          title="统计周期内确认通过病历的最终冻结质控得分平均值；无得分不计入分母。"
        >
          <span>已通过病历平均分</span>
          <strong>{data.metrics.passedAvgScore?.toFixed(1) ?? '-'}</strong>
          <small>周期内确认通过病历最终冻结质控得分的平均值，无得分不计入分母</small>
        </div>
      </div>

      <div className="overview-main-grid">
        <section className="panel overview-chart-panel" data-ann="qc-overview-trend">
          <div className="panel-header">
            <div>
              <div className="panel-title">质控问题趋势</div>
              <div className="panel-subtitle">
                质控完成量内每份病历最新结果，按质控完成时间聚合问题总数与高危问题数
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

        <section className="panel overview-rules-panel" data-ann="qc-overview-top-rules">
          <div className="panel-header">
            <div>
              <div className="panel-title">高频问题 TOP50</div>
              <div className="panel-subtitle">
                质控完成量内每份病历最新结果的规则命中实例数，反馈数按统计周期统计
              </div>
            </div>
            <button
              className="btn sm overview-panel-action"
              data-ann="qc-overview-export-issues"
              type="button"
              onClick={() => openExport('issues')}
              disabled={!canOperate || data.issueRows.length === 0}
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
                  <th>等级</th>
                  <th>所属模块</th>
                  <th>适用病历类型</th>
                  <th>命中次数</th>
                  <th>反馈数</th>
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
                    <td>
                      <span
                        className={`tag ${
                          rule.severity === 'high' ? 'red' : 'orange'
                        }`}
                      >
                        {rule.severity === 'high' ? '高危' : '需复核'}
                      </span>
                    </td>
                    <td>{rule.module}</td>
                    <td>{rule.recordType}</td>
                    <td className="strong">{rule.count}</td>
                    <td>
                      {rule.feedbackCount > 0 ? (
                        <button
                          className="link-btn"
                          type="button"
                          onClick={() =>
                            navigate(
                              `/qc/rules?tab=feedback&rule=${encodeURIComponent(
                                rule.ruleId,
                              )}&from=${encodeURIComponent(
                                dateFrom,
                              )}&to=${encodeURIComponent(dateTo)}`,
                            )
                          }
                        >
                          {rule.feedbackCount}
                        </button>
                      ) : (
                        <span className="muted-text">0</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <TablePagination
            total={data.topRules.length}
            page={currentRulePage}
            pageSize={rulePageSize}
            onPageChange={(nextPage) => {
              setRulePage(nextPage)
              ruleTableWrapRef.current?.scrollTo({ top: 0 })
            }}
            onPageSizeChange={(nextPageSize) => {
              setRulePageSize(nextPageSize)
              setRulePage(1)
            }}
          />
        </section>
      </div>

      <Modal
        className="overview-export-modal"
        open={exportOpen}
        title={exportMode === 'issues' ? '下载全部问题统计' : '导出质控分析报表'}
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
              disabled={!canOperate || exportLoading || !exportData}
              onClick={runExport}
            >
              {exportMode === 'issues' ? '下载' : '导出'}
            </button>
          </>
        }
      >
        <div className="detail-stack">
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
                value={exportMode === 'issues' ? 'csv' : exportFormat}
                onChange={(event) => {
                  if (exportMode === 'report') {
                    setExportFormat(event.target.value as ExportFormat)
                  }
                }}
              >
                {exportMode === 'report' ? (
                  <>
                    <option value="pdf">PDF</option>
                    <option value="word">Word</option>
                  </>
                ) : (
                  <option value="csv">Excel 数据（CSV）</option>
                )}
              </select>
            </label>
          </div>
          {exportError ? (
            <div className="notice danger" style={{ marginTop: 0 }}>
              {exportError}
            </div>
          ) : null}
        </div>
      </Modal>
    </div>
  )
}
