import {
  CheckCircle2,
  Download,
  FileText,
  Import,
  LoaderCircle,
  Pencil,
  Search,
  TriangleAlert,
  XCircle,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useAuth, useToast } from '../app/AppProviders'
import {
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LoadingState,
  Modal,
  StatusTag,
  TablePagination,
} from '../components/ui'
import { dataService } from '../services/dataService'
import { formatDateTime } from '../services/dateTime'
import type { QcRule, RuleFeedbackRecord } from '../types'

const RULE_STORAGE_KEY = 'qc_rule_catalog_v2'

type ParseState = 'idle' | 'parsing' | 'preview'
type FeedbackRangePreset = 'today' | '7d' | '30d' | 'custom'
type FeedbackVisitType = 'all' | 'outpatient' | 'inpatient'
type FeedbackProcessFilter = 'all' | 'processed' | 'unprocessed'
type RuleSort = 'imported_desc' | 'score_desc' | 'score_asc'

interface FeedbackExportFilters {
  dateFrom: string
  dateTo: string
  source: 'all' | RuleFeedbackRecord['source']
  visitType: FeedbackVisitType
  dept: string
  doctor: string
  severity: 'all' | RuleFeedbackRecord['severity']
  processed: FeedbackProcessFilter
}

const buildSteps = [
  '解析',
  '提取原条款',
  '生成程序/LLM分类指令',
  'LLM分类',
  '子规则分组',
  '构建规则卡',
]

const RULE_SOURCE_IMPORT_TIME: Record<string, string> = {
  XLS标准细则: '2026-11-28 09:12:36',
  DOCX质控维度: '2026-12-02 15:40:18',
  '409修订': '2026-12-06 10:25:44',
  '409新增': '2026-12-06 10:26:12',
}

function normalizeRule(rule: QcRule): QcRule {
  return {
    ...rule,
    importedAt:
      rule.importedAt ??
      RULE_SOURCE_IMPORT_TIME[rule.source] ??
      '2026-12-06 10:26:12',
  }
}

function readSavedRules(fallback: QcRule[]) {
  try {
    const stored = window.localStorage.getItem(RULE_STORAGE_KEY)
    if (!stored) return fallback.map(normalizeRule)
    const parsed = JSON.parse(stored) as QcRule[]
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed.map(normalizeRule)
      : fallback.map(normalizeRule)
  } catch {
    return fallback.map(normalizeRule)
  }
}

function persistRules(nextRules: QcRule[]) {
  window.localStorage.setItem(RULE_STORAGE_KEY, JSON.stringify(nextRules))
}

function RuleSwitch({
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
    <label
      className={`switch ${disabled ? 'disabled' : ''}`}
      title={disabled ? '当前角色仅可查看' : label}
    >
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

function RulePagination({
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

function buildPreviewRules(fileName: string, sourceRules: QcRule[]): QcRule[] {
  const source = fileName.replace(/\.pdf$/i, '')
  const seed = Array.from(fileName).reduce((sum, char) => sum + char.charCodeAt(0), 0)
  const count = Math.min(8, sourceRules.length)
  const start = sourceRules.length > count ? seed % (sourceRules.length - count) : 0
  return sourceRules.slice(start, start + count).map((rule, index) => ({
    ...rule,
    id: `pdf-${Date.now()}-${index + 1}`,
    source,
    enabled: false,
  }))
}

function previewRequiredComplete(rule: QcRule) {
  return Boolean(
    rule.ruleCode.trim() &&
      rule.dimension.trim() &&
      rule.module.trim() &&
      rule.recordType.trim() &&
      rule.score.trim() &&
      rule.executor.trim(),
  )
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

function feedbackVisitType(lsh: string): FeedbackVisitType {
  if (lsh.startsWith('MZ')) return 'outpatient'
  if (lsh.startsWith('ZY')) return 'inpatient'
  return 'all'
}

function ruleScoreValue(rule: QcRule) {
  const value = Number.parseFloat(rule.score)
  return Number.isFinite(value) ? value : 0
}

function withCurrentValue(values: string[], current: string) {
  return current && !values.includes(current) ? [current, ...values] : values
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

export function RuleLibraryPage() {
  const { can } = useAuth()
  const { push } = useToast()
  const canOperate = can('qc.rules.operate')
  const today = formatDateInput(new Date())
  const [activeTab, setActiveTab] = useState<'rules' | 'feedback'>('rules')
  const [rules, setRules] = useState<QcRule[]>([])
  const [feedback, setFeedback] = useState<RuleFeedbackRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [recordTypeFilter, setRecordTypeFilter] = useState('all')
  const [moduleFilter, setModuleFilter] = useState('all')
  const [executorFilter, setExecutorFilter] = useState('all')
  const [sortBy, setSortBy] = useState<RuleSort>('imported_desc')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [feedbackSearch, setFeedbackSearch] = useState('')
  const [feedbackSource, setFeedbackSource] = useState('all')
  const [feedbackVisitTypeFilter, setFeedbackVisitTypeFilter] =
    useState<FeedbackVisitType>('all')
  const [feedbackDeptFilter, setFeedbackDeptFilter] = useState('all')
  const [feedbackProcessFilter, setFeedbackProcessFilter] =
    useState<FeedbackProcessFilter>('all')
  const [feedbackBatchMode, setFeedbackBatchMode] = useState(false)
  const [feedbackSelected, setFeedbackSelected] = useState<string[]>([])
  const [feedbackProcessConfirmOpen, setFeedbackProcessConfirmOpen] =
    useState(false)
  const [feedbackPage, setFeedbackPage] = useState(1)
  const [feedbackPageSize, setFeedbackPageSize] = useState(20)
  const [feedbackExportOpen, setFeedbackExportOpen] = useState(false)
  const [feedbackExportRangePreset, setFeedbackExportRangePreset] =
    useState<FeedbackRangePreset>('7d')
  const [feedbackExportFilters, setFeedbackExportFilters] =
    useState<FeedbackExportFilters>(() => ({
      dateFrom: shiftDate(today, -6),
      dateTo: today,
      source: 'all',
      visitType: 'all',
      dept: 'all',
      doctor: 'all',
      severity: 'all',
      processed: 'all',
    }))
  const [importOpen, setImportOpen] = useState(false)
  const [importFile, setImportFile] = useState<File | null>(null)
  const [parseState, setParseState] = useState<ParseState>('idle')
  const [parseError, setParseError] = useState('')
  const [parsedRules, setParsedRules] = useState<QcRule[]>([])
  const [editingIndex, setEditingIndex] = useState<number | null>(null)
  const [deleteIndex, setDeleteIndex] = useState<number | null>(null)
  const parseTimer = useRef<number | null>(null)

  const load = () => {
    setLoading(true)
    Promise.all([dataService.listRules(), dataService.listRuleFeedback()])
      .then(([nextRules, nextFeedback]) => {
        setRules(readSavedRules(nextRules))
        setFeedback(nextFeedback)
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : '加载失败'))
      .finally(() => setLoading(false))
  }

  useEffect(load, [])

  useEffect(() => {
    window.addEventListener('qc:rules-changed', load)
    return () => window.removeEventListener('qc:rules-changed', load)
  }, [])

  useEffect(
    () => () => {
      if (parseTimer.current != null) window.clearTimeout(parseTimer.current)
    },
    [],
  )

  const updateRules = (nextRules: QcRule[]) => {
    setRules(nextRules)
    persistRules(nextRules)
  }

  const modules = useMemo(
    () => Array.from(new Set(rules.map((rule) => rule.module))),
    [rules],
  )
  const recordTypes = useMemo(
    () => Array.from(new Set(rules.map((rule) => rule.recordType))),
    [rules],
  )
  const executors = useMemo(
    () => Array.from(new Set(rules.map((rule) => rule.executor))),
    [rules],
  )
  const businessEvents = useMemo(
    () =>
      Array.from(
        new Set(rules.map((rule) => rule.businessEvent).filter(Boolean)),
      ) as string[],
    [rules],
  )
  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    return rules
      .filter(
        (rule) =>
          (!keyword ||
            rule.dimension.toLowerCase().includes(keyword) ||
            rule.ruleCode.toLowerCase().includes(keyword)) &&
          (recordTypeFilter === 'all' ||
            rule.recordType === recordTypeFilter) &&
          (moduleFilter === 'all' || rule.module === moduleFilter) &&
          (executorFilter === 'all' || rule.executor === executorFilter),
      )
      .sort((a, b) => {
        if (sortBy === 'score_desc') {
          return (
            ruleScoreValue(b) - ruleScoreValue(a) ||
            a.ruleCode.localeCompare(b.ruleCode)
          )
        }
        if (sortBy === 'score_asc') {
          return (
            ruleScoreValue(a) - ruleScoreValue(b) ||
            a.ruleCode.localeCompare(b.ruleCode)
          )
        }
        return (
          (b.importedAt ?? '').localeCompare(a.importedAt ?? '') ||
          a.ruleCode.localeCompare(b.ruleCode)
        )
      })
  }, [
    executorFilter,
    moduleFilter,
    recordTypeFilter,
    rules,
    search,
    sortBy,
  ])
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const safePage = Math.min(page, pageCount)
  const pagedRules = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)
  const filteredFeedback = useMemo(() => {
    const keyword = feedbackSearch.trim().toLowerCase()
    return feedback.filter(
      (record) =>
        (!keyword ||
          record.title.toLowerCase().includes(keyword) ||
          record.doctorName.toLowerCase().includes(keyword) ||
          record.lsh.toLowerCase().includes(keyword) ||
          record.ruleCode.toLowerCase().includes(keyword)) &&
        (feedbackSource === 'all' || record.source === feedbackSource) &&
        (feedbackVisitTypeFilter === 'all' ||
          feedbackVisitType(record.lsh) === feedbackVisitTypeFilter) &&
        (feedbackDeptFilter === 'all' || record.dept === feedbackDeptFilter) &&
        (feedbackProcessFilter === 'all' ||
          (feedbackProcessFilter === 'processed'
            ? Boolean(record.processed)
            : !record.processed)),
    )
  }, [
    feedback,
    feedbackDeptFilter,
    feedbackProcessFilter,
    feedbackSearch,
    feedbackSource,
    feedbackVisitTypeFilter,
  ])
  const feedbackPageCount = Math.max(
    1,
    Math.ceil(filteredFeedback.length / feedbackPageSize),
  )
  const safeFeedbackPage = Math.min(feedbackPage, feedbackPageCount)
  const pagedFeedback = filteredFeedback.slice(
    (safeFeedbackPage - 1) * feedbackPageSize,
    safeFeedbackPage * feedbackPageSize,
  )
  const feedbackDepts = useMemo(
    () => Array.from(new Set(feedback.map((record) => record.dept))),
    [feedback],
  )
  const feedbackExportRows = useMemo(
    () =>
      feedback.filter((record) => {
        const day = record.time.slice(0, 10)
        return (
          day >= feedbackExportFilters.dateFrom &&
          day <= feedbackExportFilters.dateTo &&
          (feedbackExportFilters.source === 'all' ||
            record.source === feedbackExportFilters.source) &&
          (feedbackExportFilters.visitType === 'all' ||
            feedbackVisitType(record.lsh) === feedbackExportFilters.visitType) &&
          (feedbackExportFilters.dept === 'all' ||
            record.dept === feedbackExportFilters.dept) &&
          (feedbackExportFilters.doctor === 'all' ||
            record.doctorName === feedbackExportFilters.doctor) &&
          (feedbackExportFilters.severity === 'all' ||
            record.severity === feedbackExportFilters.severity) &&
          (feedbackExportFilters.processed === 'all' ||
            (feedbackExportFilters.processed === 'processed'
              ? Boolean(record.processed)
              : !record.processed))
        )
      }),
    [feedback, feedbackExportFilters],
  )
  const feedbackExportDepts = useMemo(
    () => Array.from(new Set(feedback.map((record) => record.dept))),
    [feedback],
  )
  const feedbackExportDoctors = useMemo(
    () =>
      Array.from(
        new Set(
          feedback
            .filter(
              (record) =>
                feedbackExportFilters.dept === 'all' ||
                record.dept === feedbackExportFilters.dept,
            )
            .map((record) => record.doctorName),
        ),
      ),
    [feedback, feedbackExportFilters.dept],
  )
  const feedbackExportRangeLabel =
    feedbackExportRangePreset === 'today'
      ? '今日'
      : feedbackExportRangePreset === '7d'
        ? '近 7 日'
        : feedbackExportRangePreset === '30d'
          ? '近 30 日'
          : `${feedbackExportFilters.dateFrom} 至 ${feedbackExportFilters.dateTo}`
  const feedbackExportSourceLabel =
    feedbackExportFilters.source === 'all' ? '全部来源' : feedbackExportFilters.source
  const feedbackExportVisitTypeLabel =
    feedbackExportFilters.visitType === 'all'
      ? '全部门诊/住院'
      : feedbackExportFilters.visitType === 'outpatient'
        ? '门诊'
        : '住院'
  const feedbackExportDeptLabel =
    feedbackExportFilters.dept === 'all' ? '全部科室' : feedbackExportFilters.dept
  const feedbackExportDoctorLabel =
    feedbackExportFilters.doctor === 'all'
      ? '全部医生'
      : feedbackExportFilters.doctor
  const feedbackExportSeverityLabel =
    feedbackExportFilters.severity === 'all'
      ? '全部等级'
      : feedbackExportFilters.severity === 'high'
        ? '高危'
        : '需复核'
  const feedbackExportProcessLabel =
    feedbackExportFilters.processed === 'all'
      ? '全部处理状态'
      : feedbackExportFilters.processed === 'processed'
        ? '已处理'
        : '未处理'

  const resetImport = () => {
    if (parseTimer.current != null) window.clearTimeout(parseTimer.current)
    parseTimer.current = null
    setImportFile(null)
    setParseState('idle')
    setParseError('')
    setParsedRules([])
    setEditingIndex(null)
    setDeleteIndex(null)
  }

  const closeImport = () => {
    setImportOpen(false)
    resetImport()
  }

  const handlePdf = (file: File | null) => {
    if (!file) return
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setParseError('请选择 PDF 文件')
      return
    }
    if (parseTimer.current != null) window.clearTimeout(parseTimer.current)
    setImportFile(file)
    setParseError('')
    setParsedRules([])
    setEditingIndex(null)
    setParseState('parsing')
    parseTimer.current = window.setTimeout(() => {
      const nextRules = buildPreviewRules(file.name, rules)
      if (nextRules.length === 0) {
        setParseState('idle')
        setParseError('未识别到有效规则，请更换文件')
        return
      }
      setParsedRules(nextRules)
      setParseState('preview')
    }, 900)
  }

  const updateParsedRule = (
    index: number,
    key: keyof Pick<
      QcRule,
      | 'ruleCode'
      | 'dimension'
      | 'module'
      | 'recordType'
      | 'businessEvent'
      | 'score'
      | 'executor'
    >,
    value: string,
  ) => {
    setParsedRules((current) =>
      current.map((rule, ruleIndex) =>
        ruleIndex === index ? { ...rule, [key]: value } : rule,
      ),
    )
  }

  const confirmImport = () => {
    if (!importFile || parsedRules.length === 0) return
    if (parsedRules.some((rule) => !previewRequiredComplete(rule))) return
    const source = importFile.name.replace(/\.pdf$/i, '')
    const importedAt = formatDateTime()
    const nextRules = [
      ...parsedRules.map((rule) => ({ ...rule, source, importedAt })),
      ...rules.filter((rule) => rule.source !== source),
    ]
    updateRules(nextRules)
    push(`已导入 ${parsedRules.length} 条规则`)
    closeImport()
  }

  const applyFeedbackExportPreset = (preset: FeedbackRangePreset) => {
    setFeedbackExportRangePreset(preset)
    if (preset === 'custom') return
    const start = preset === 'today' ? today : shiftDate(today, preset === '7d' ? -6 : -29)
    setFeedbackExportFilters((current) => ({
      ...current,
      dateFrom: start,
      dateTo: today,
    }))
  }

  const runFeedbackExport = () => {
    if (feedbackExportRows.length === 0) return
    const header = [
      '反馈时间',
      '流水号',
      '来源',
      '就诊类型',
      '医生',
      '科室',
      '质控维度',
      '等级',
      '申诉说明',
      '关联规则',
      '复核意见',
      '处理状态',
    ]
    const rows = feedbackExportRows.map((record) => {
      const rule = rules.find((item) => item.ruleCode === record.ruleCode)
      return [
        record.time,
        record.lsh,
        record.source,
        feedbackVisitType(record.lsh) === 'outpatient' ? '门诊' : '住院',
        record.doctorName,
        record.dept,
        rule?.dimension ?? record.title,
        record.severity === 'high' ? '高危' : '需复核',
        record.reason,
        record.ruleCode,
        record.reviewNote ?? '-',
        record.processed ? '已处理' : '未处理',
      ]
    })
    downloadCsv(`规则反馈_${today}.csv`, [header, ...rows])
    push(`已导出 ${feedbackExportRows.length} 条规则反馈`)
    setFeedbackExportOpen(false)
  }

  const markFeedbackProcessed = () => {
    if (feedbackSelected.length === 0) return
    const ids = [...feedbackSelected]
    void dataService
      .markRuleFeedbackProcessed(ids)
      .then((next) => {
        setFeedback(next)
        setFeedbackSelected([])
        setFeedbackProcessConfirmOpen(false)
        setFeedbackBatchMode(false)
        push(`已将 ${ids.length} 条规则反馈标记为已处理`)
      })
      .catch((reason) =>
        push(reason instanceof Error ? reason.message : '标记失败'),
      )
  }

  const openFeedbackExport = () => {
    setFeedbackExportFilters((current) => ({
      ...current,
      source: feedbackSource as FeedbackExportFilters['source'],
      visitType: feedbackVisitTypeFilter,
      dept: feedbackDeptFilter,
      doctor: 'all',
      severity: 'all',
      processed: feedbackProcessFilter,
    }))
    setFeedbackExportOpen(true)
  }

  if (loading) return <LoadingState label="正在加载质控规则" />
  if (error) return <ErrorState description={error} onRetry={load} />

  const enabledCount = rules.filter((rule) => rule.enabled).length
  const selfFeedbackCount = feedback.filter(
    (record) => record.source === '自主质控',
  ).length
  const rectifyFeedbackCount = feedback.filter(
    (record) => record.source === '整改申诉',
  ).length
  const incompleteCount = parsedRules.filter(
    (rule) => !previewRequiredComplete(rule),
  ).length

  if (activeTab === 'feedback') {
    return (
      <div className="page-stack rule-management-page">
        <div className="page-heading">
          <div>
            <h1>质控规则管理</h1>
          </div>
        </div>
        <div className="sub-tabs" style={{ margin: '4px 0 10px', padding: 0, border: 0 }}>
          <button className="sub-tab" type="button" onClick={() => setActiveTab('rules')}>
            规则库
          </button>
          <button
            className="sub-tab active"
            type="button"
            onClick={() => setActiveTab('feedback')}
          >
            规则反馈
          </button>
        </div>
        <div className="metric-grid">
          <div className="metric-card">
            <span>反馈总数</span>
            <strong>{feedback.length}</strong>
          </div>
          <div className="metric-card warning">
            <span>自主质控申诉</span>
            <strong>{selfFeedbackCount}</strong>
          </div>
          <div className="metric-card danger">
            <span>整改申诉</span>
            <strong>{rectifyFeedbackCount}</strong>
          </div>
        </div>
        <section className="panel rule-feedback-panel">
          <div className="filter-row">
            <div className="search-field">
              <Search size={15} />
              <input
                className="input"
                placeholder="流水号 / 医生 / 质控维度 / 规则编号"
                value={feedbackSearch}
                onChange={(event) => {
                  setFeedbackSearch(event.target.value)
                  setFeedbackPage(1)
                }}
              />
            </div>
            <select
              className="select"
              value={feedbackSource}
              onChange={(event) => {
                setFeedbackSource(event.target.value)
                setFeedbackPage(1)
              }}
            >
              <option value="all">全部来源</option>
              <option value="自主质控">自主质控</option>
              <option value="整改申诉">整改申诉</option>
            </select>
            <select
              className="select"
              value={feedbackVisitTypeFilter}
              onChange={(event) => {
                setFeedbackVisitTypeFilter(
                  event.target.value as FeedbackVisitType,
                )
                setFeedbackPage(1)
              }}
            >
              <option value="all">全部门诊/住院</option>
              <option value="outpatient">门诊</option>
              <option value="inpatient">住院</option>
            </select>
            <select
              className="select"
              value={feedbackDeptFilter}
              onChange={(event) => {
                setFeedbackDeptFilter(event.target.value)
                setFeedbackPage(1)
              }}
            >
              <option value="all">全部科室</option>
              {feedbackDepts.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
            <select
              className="select"
              value={feedbackProcessFilter}
              onChange={(event) => {
                setFeedbackProcessFilter(
                  event.target.value as FeedbackProcessFilter,
                )
                setFeedbackPage(1)
              }}
            >
              <option value="all">全部处理状态</option>
              <option value="unprocessed">未处理</option>
              <option value="processed">已处理</option>
            </select>
            <button
              className={`btn primary sm ${feedbackBatchMode ? 'is-active' : ''}`}
              type="button"
              style={{ marginLeft: 'auto' }}
              disabled={!canOperate}
              onClick={() => {
                setFeedbackBatchMode((current) => !current)
                setFeedbackSelected([])
              }}
            >
              批量处理
            </button>
            <span className="muted-text">
              共 {filteredFeedback.length} 条反馈
            </span>
            <button
              className="btn"
              type="button"
              onClick={openFeedbackExport}
            >
              <Download size={14} />
              导出规则反馈报表
            </button>
          </div>
          {feedbackBatchMode ? (
            <div className="patient-selection-bar is-active">
              <strong>已选 {feedbackSelected.length} 条反馈</strong>
              <div className="selection-actions">
                <button
                  className="btn sm"
                  type="button"
                  disabled={feedbackSelected.length === 0}
                  onClick={() => setFeedbackProcessConfirmOpen(true)}
                >
                  <CheckCircle2 size={14} />
                  标记为已处理
                </button>
                <button
                  className="btn sm"
                  type="button"
                  onClick={() => {
                    setFeedbackBatchMode(false)
                    setFeedbackSelected([])
                  }}
                >
                  退出批量处理
                </button>
              </div>
              <span className="selection-hint">仅可勾选未处理反馈</span>
            </div>
          ) : null}
          {filteredFeedback.length === 0 ? (
            <div className="rule-table-empty">
              <EmptyState title="暂无规则反馈" />
            </div>
          ) : (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>
                      <input
                        type="checkbox"
                        aria-label="选择当前页未处理反馈"
                        disabled={
                          !feedbackBatchMode ||
                          pagedFeedback.every((record) => record.processed)
                        }
                        checked={
                          feedbackBatchMode &&
                          pagedFeedback.some((record) => !record.processed) &&
                          pagedFeedback
                            .filter((record) => !record.processed)
                            .every((record) =>
                              feedbackSelected.includes(record.id),
                            )
                        }
                        onChange={(event) => {
                          const selectable = pagedFeedback
                            .filter((record) => !record.processed)
                            .map((record) => record.id)
                          setFeedbackSelected((current) =>
                            event.target.checked
                              ? Array.from(new Set([...current, ...selectable]))
                              : current.filter(
                                  (id) => !selectable.includes(id),
                                ),
                          )
                        }}
                      />
                    </th>
                    <th>流水号</th>
                    <th>反馈时间</th>
                    <th>来源</th>
                    <th>就诊类型</th>
                    <th>医生</th>
                    <th>科室</th>
                    <th>质控维度</th>
                    <th>等级</th>
                    <th>申诉说明</th>
                    <th>关联规则</th>
                    <th>复核意见</th>
                    <th>处理状态</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedFeedback.map((record) => {
                    const feedbackRule = rules.find(
                      (rule) => rule.ruleCode === record.ruleCode,
                    )
                    return (
                    <tr key={record.id}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`选择${record.lsh}`}
                          checked={feedbackSelected.includes(record.id)}
                          disabled={!feedbackBatchMode || record.processed}
                          onChange={() =>
                            setFeedbackSelected((current) =>
                              current.includes(record.id)
                                ? current.filter((id) => id !== record.id)
                                : [...current, record.id],
                            )
                          }
                        />
                      </td>
                      <td className="strong">{record.lsh}</td>
                      <td>{record.time}</td>
                      <td>
                        <span
                          className={`tag ${
                            record.source === '整改申诉' ? 'orange' : 'blue'
                          }`}
                        >
                          {record.source}
                        </span>
                      </td>
                      <td>
                        {feedbackVisitType(record.lsh) === 'outpatient'
                          ? '门诊'
                          : '住院'}
                      </td>
                      <td>{record.doctorName}</td>
                      <td>{record.dept}</td>
                      <td className="strong">{feedbackRule?.dimension ?? record.title}</td>
                      <td>
                        <span
                          className={`tag ${
                            record.severity === 'high' ? 'red' : 'orange'
                          }`}
                        >
                          {record.severity === 'high' ? '高危' : '需复核'}
                        </span>
                      </td>
                      <td>{record.reason}</td>
                      <td>{record.ruleCode}</td>
                      <td>{record.reviewNote ?? '-'}</td>
                      <td>
                        <span
                          className={`tag ${
                            record.processed ? 'green' : 'orange'
                          }`}
                        >
                          {record.processed ? '已处理' : '未处理'}
                        </span>
                      </td>
                    </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          <RulePagination
            total={filteredFeedback.length}
            page={safeFeedbackPage}
            pageSize={feedbackPageSize}
            onPageChange={setFeedbackPage}
            onPageSizeChange={(nextPageSize) => {
              setFeedbackPageSize(nextPageSize)
              setFeedbackPage(1)
            }}
          />
        </section>

        <Modal
          className="overview-export-modal"
          open={feedbackExportOpen}
          title="导出规则反馈"
          onClose={() => setFeedbackExportOpen(false)}
          footer={
            <>
              <button
                className="btn"
                type="button"
                onClick={() => setFeedbackExportOpen(false)}
              >
                取消
              </button>
              <button
                className="btn primary"
                type="button"
                disabled={feedbackExportRows.length === 0}
                onClick={runFeedbackExport}
              >
                导出
              </button>
            </>
          }
        >
          <div className="detail-stack">
            <div className="form-field full">
              <span>来源</span>
              <div className="segmented">
                {[
                  { key: 'all' as const, label: '全部' },
                  { key: '自主质控' as const, label: '自主质控' },
                  { key: '整改申诉' as const, label: '整改申诉' },
                ].map((item) => (
                  <button
                    key={item.key}
                    className={
                      feedbackExportFilters.source === item.key ? 'active' : ''
                    }
                    type="button"
                    onClick={() =>
                      setFeedbackExportFilters((current) => ({
                        ...current,
                        source: item.key,
                      }))
                    }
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
                    className={
                      feedbackExportFilters.visitType === item.key ? 'active' : ''
                    }
                    type="button"
                    onClick={() =>
                      setFeedbackExportFilters((current) => ({
                        ...current,
                        visitType: item.key,
                      }))
                    }
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="form-field full">
              <span>处理状态</span>
              <div className="segmented">
                {[
                  { key: 'all' as const, label: '全部' },
                  { key: 'unprocessed' as const, label: '未处理' },
                  { key: 'processed' as const, label: '已处理' },
                ].map((item) => (
                  <button
                    key={item.key}
                    className={
                      feedbackExportFilters.processed === item.key ? 'active' : ''
                    }
                    type="button"
                    onClick={() =>
                      setFeedbackExportFilters((current) => ({
                        ...current,
                        processed: item.key,
                      }))
                    }
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="form-field full">
              <span>反馈时间</span>
              <div className="segmented">
                {[
                  { key: 'today' as const, label: '今日' },
                  { key: '7d' as const, label: '近7日' },
                  { key: '30d' as const, label: '近30日' },
                  { key: 'custom' as const, label: '自定义' },
                ].map((item) => (
                  <button
                    key={item.key}
                    className={
                      feedbackExportRangePreset === item.key ? 'active' : ''
                    }
                    type="button"
                    onClick={() => applyFeedbackExportPreset(item.key)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <div className="filter-date-range">
                <input
                  className="input"
                  type="date"
                  value={feedbackExportFilters.dateFrom}
                  onChange={(event) => {
                    setFeedbackExportRangePreset('custom')
                    setFeedbackExportFilters((current) => ({
                      ...current,
                      dateFrom: event.target.value,
                    }))
                  }}
                  aria-label="反馈开始日期"
                />
                <span>至</span>
                <input
                  className="input"
                  type="date"
                  value={feedbackExportFilters.dateTo}
                  onChange={(event) => {
                    setFeedbackExportRangePreset('custom')
                    setFeedbackExportFilters((current) => ({
                      ...current,
                      dateTo: event.target.value,
                    }))
                  }}
                  aria-label="反馈结束日期"
                />
              </div>
            </div>
            <div className="form-grid">
              <label className="form-field">
                <span>科室</span>
                <select
                  className="select"
                  value={feedbackExportFilters.dept}
                  onChange={(event) =>
                    setFeedbackExportFilters((current) => ({
                      ...current,
                      dept: event.target.value,
                      doctor: 'all',
                    }))
                  }
                >
                  <option value="all">全部科室</option>
                  {feedbackExportDepts.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
              <label className="form-field">
                <span>医生</span>
                <select
                  className="select"
                  value={feedbackExportFilters.doctor}
                  onChange={(event) =>
                    setFeedbackExportFilters((current) => ({
                      ...current,
                      doctor: event.target.value,
                    }))
                  }
                >
                  <option value="all">全部医生</option>
                  {feedbackExportDoctors.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
              <label className="form-field">
                <span>等级</span>
                <select
                  className="select"
                  value={feedbackExportFilters.severity}
                  onChange={(event) =>
                    setFeedbackExportFilters((current) => ({
                      ...current,
                      severity: event.target.value as FeedbackExportFilters['severity'],
                    }))
                  }
                >
                  <option value="all">全部等级</option>
                  <option value="high">高危</option>
                  <option value="review">需复核</option>
                </select>
              </label>
            </div>
            <div className="confirm-summary">
              <div>
                <span>导出范围</span>
                <strong>
                  {feedbackExportRangeLabel} · {feedbackExportSourceLabel} ·{' '}
                  {feedbackExportVisitTypeLabel} · {feedbackExportDeptLabel} ·{' '}
                  {feedbackExportDoctorLabel} · {feedbackExportSeverityLabel} ·{' '}
                  {feedbackExportProcessLabel} · 共 {feedbackExportRows.length} 条
                </strong>
              </div>
            </div>
            {feedbackExportRows.length === 0 ? (
              <div className="notice warning" style={{ marginTop: 0 }}>
                当前筛选条件下暂无规则反馈
              </div>
            ) : null}
          </div>
        </Modal>
        <ConfirmDialog
          open={feedbackProcessConfirmOpen}
          title="批量标记为已处理"
          confirmText="确认标记"
          onCancel={() => setFeedbackProcessConfirmOpen(false)}
          onConfirm={markFeedbackProcessed}
        >
          <div className="confirm-summary">
            <div>
              <span>规则反馈</span>
              <strong>{feedbackSelected.length} 条</strong>
            </div>
            <div>
              <span>处理结果</span>
              <strong>标记后状态变为“已处理”，不会修改反馈内容。</strong>
            </div>
          </div>
        </ConfirmDialog>
      </div>
    )
  }

  return (
    <div className="page-stack rule-management-page">
      <div className="page-heading">
        <div>
          <h1>质控规则管理</h1>
        </div>
        <div className="page-heading-actions">
          <button
            className="btn"
            type="button"
            disabled={!canOperate}
            title={!canOperate ? '当前角色仅可查看' : undefined}
            onClick={() => {
              resetImport()
              setImportOpen(true)
            }}
          >
            <Import size={14} />
            导入规则文件
          </button>
        </div>
      </div>
      <div className="sub-tabs" style={{ margin: '4px 0 10px', padding: 0, border: 0 }}>
        <button className="sub-tab active" type="button" onClick={() => setActiveTab('rules')}>
          规则库
        </button>
        <button className="sub-tab" type="button" onClick={() => setActiveTab('feedback')}>
          规则反馈
        </button>
      </div>
      <div className="metric-grid">
        <div className="metric-card">
          <span>规则总数</span>
          <strong>{rules.length}</strong>
        </div>
        <div className="metric-card success">
          <span>已启用</span>
          <strong>{enabledCount}</strong>
        </div>
        <div className="metric-card warning">
          <span>停用</span>
          <strong>{rules.length - enabledCount}</strong>
        </div>
      </div>

      <section className="panel rule-library-panel">
        <div className="filter-row">
          <div className="search-field">
            <Search size={15} />
            <input
              className="input"
              placeholder="规则编号 / 质控维度"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                setPage(1)
              }}
            />
          </div>
          <select
            className="select"
            value={recordTypeFilter}
            onChange={(event) => {
              setRecordTypeFilter(event.target.value)
              setPage(1)
            }}
          >
            <option value="all">全部病历类型</option>
            {recordTypes.map((recordType) => (
              <option key={recordType} value={recordType}>
                {recordType}
              </option>
            ))}
          </select>
          <select
            className="select"
            value={moduleFilter}
            onChange={(event) => {
              setModuleFilter(event.target.value)
              setPage(1)
            }}
          >
            <option value="all">全部文书模块</option>
            {modules.map((module) => (
              <option key={module} value={module}>
                {module}
              </option>
            ))}
          </select>
          <select
            className="select"
            value={executorFilter}
            onChange={(event) => {
              setExecutorFilter(event.target.value)
              setPage(1)
            }}
          >
            <option value="all">全部执行方式</option>
            {executors.map((executor) => (
              <option key={executor} value={executor}>
                {executor}
              </option>
            ))}
          </select>
          <select
            className="select"
            value={sortBy}
            onChange={(event) => {
              setSortBy(event.target.value as RuleSort)
              setPage(1)
            }}
          >
            <option value="imported_desc">导入时间倒序</option>
            <option value="score_desc">分值从高到低</option>
            <option value="score_asc">分值从低到高</option>
          </select>
          <button
            className="btn sm"
            type="button"
            onClick={() => {
              setSearch('')
              setRecordTypeFilter('all')
              setModuleFilter('all')
              setExecutorFilter('all')
              setSortBy('imported_desc')
              setPage(1)
            }}
          >
            重置
          </button>
          <span className="muted-text" style={{ marginLeft: 'auto' }}>
            共 {filtered.length} 条规则
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="rule-table-empty">
            <EmptyState title="暂无规则" />
          </div>
        ) : (
          <div className="data-table-wrap">
            <table className="data-table rule-library-table">
              <thead>
                <tr>
                  <th>规则ID</th>
                  <th>质控维度</th>
                  <th>所属模块</th>
                  <th>适用病历类型</th>
                  <th>业务事件前提</th>
                  <th>分值/扣分</th>
                  <th>执行方式</th>
                  <th>导入时间</th>
                  <th>启用</th>
                </tr>
              </thead>
              <tbody>
                {pagedRules.map((rule) => (
                  <tr key={rule.id}>
                    <td className="strong">{rule.ruleCode}</td>
                    <td className="rule-dimension-cell">{rule.dimension}</td>
                    <td>{rule.module}</td>
                    <td>{rule.recordType}</td>
                    <td>{rule.businessEvent || '—'}</td>
                    <td>{rule.score}</td>
                    <td>{rule.executor}</td>
                    <td>{rule.importedAt ?? '—'}</td>
                    <td>
                      <RuleSwitch
                        checked={rule.enabled}
                        disabled={!canOperate}
                        label={`${rule.enabled ? '停用' : '启用'}${rule.ruleCode}`}
                        onChange={() => {
                          const nextRules = rules.map((item) =>
                            item.id === rule.id
                              ? { ...item, enabled: !item.enabled }
                              : item,
                          )
                          updateRules(nextRules)
                          push(rule.enabled ? '规则已停用' : '规则已启用')
                        }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <RulePagination
          total={filtered.length}
          page={safePage}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={(nextPageSize) => {
            setPageSize(nextPageSize)
            setPage(1)
          }}
        />
      </section>

      <Modal
        open={importOpen}
        title="导入规则文件"
        className="rule-import-modal"
        onClose={closeImport}
        footer={
          <>
            <button className="btn" type="button" onClick={closeImport}>
              取消
            </button>
            <button
              className="btn primary"
              type="button"
              disabled={parseState !== 'preview' || parsedRules.length === 0 || incompleteCount > 0}
              onClick={confirmImport}
            >
              确认导入
            </button>
          </>
        }
      >
        <div className="detail-stack rule-import">
          {parseState === 'idle' ? (
            <label className="upload-box rule-pdf-upload">
              <FileText size={22} />
              <span>{importFile?.name || '选择或拖入 PDF 文件'}</span>
              <input
                type="file"
                accept=".pdf,application/pdf"
                onChange={(event) => handlePdf(event.target.files?.[0] ?? null)}
              />
            </label>
          ) : null}

          {parseState === 'parsing' ? (
            <>
              <div className="rule-build-progress">
                <strong>构建进度</strong>
                {buildSteps.map((step, index) => (
                  <div
                    className={`rule-build-step ${index === 0 ? 'active' : ''}`}
                    key={step}
                  >
                    {index === 0 ? (
                      <LoaderCircle className="spin-icon" size={16} />
                    ) : (
                      <span className="rule-build-dot" />
                    )}
                    <span>{step}</span>
                  </div>
                ))}
              </div>
              <div className="rule-parse-state">
                <LoaderCircle className="spin-icon" size={22} />
                <strong>正在解析规则</strong>
                <span>{importFile?.name}</span>
              </div>
            </>
          ) : null}

          {parseState === 'preview' && importFile ? (
            <>
              <div className="rule-build-progress">
                <strong>构建进度</strong>
                {buildSteps.map((step) => (
                  <div className="rule-build-step done" key={step}>
                    <CheckCircle2 size={16} />
                    <span>{step}</span>
                  </div>
                ))}
              </div>
              <div className="rule-parse-summary">
                <div>
                  <span>文件</span>
                  <strong>{importFile.name}</strong>
                </div>
                <div>
                  <span>识别规则</span>
                  <strong>{parsedRules.length} 条</strong>
                </div>
              </div>
              {incompleteCount > 0 ? (
                <div className="notice warning">
                  <TriangleAlert size={15} />
                  <span>{incompleteCount} 条规则字段不完整，修正后才能导入</span>
                </div>
              ) : null}
              <div className="rule-preview-header">
                <strong>规则核对</strong>
                <span>{parsedRules.length} 条</span>
                <em>核对并修正识别结果后确认导入</em>
              </div>
              <div className="rule-preview-list">
                {parsedRules.map((rule, index) => (
                  <div className="rule-preview-item" key={rule.id}>
                    <div className="rule-preview-original">
                      <div className="rule-preview-title">
                        <em>质控维度</em>
                        <strong>{rule.dimension || '未识别质控维度'}</strong>
                      </div>
                      <div className="rule-preview-actions">
                        <button
                          className="icon-btn"
                          type="button"
                          title="修正"
                          onClick={() =>
                            setEditingIndex((current) => (current === index ? null : index))
                          }
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          className="icon-btn"
                          type="button"
                          title="删除"
                          onClick={() => setDeleteIndex(index)}
                        >
                          <XCircle size={14} />
                        </button>
                      </div>
                    </div>
                    <div className="rule-preview-meta">
                      <em>规则卡</em>
                      <span className="tag blue">{rule.ruleCode || '未识别ID'}</span>
                      <span>{rule.module || '未识别模块'}</span>
                      <span>{rule.recordType || '未识别病历类型'}</span>
                      <span>{rule.score || '未识别分值'}</span>
                      <span>{rule.executor || '未识别执行方式'}</span>
                    </div>
                    {editingIndex === index ? (
                      <div className="form-grid rule-preview-editor">
                        <label className="form-field">
                          <span>规则ID</span>
                          <input
                            className="input"
                            value={rule.ruleCode}
                            onChange={(event) =>
                              updateParsedRule(index, 'ruleCode', event.target.value)
                            }
                          />
                        </label>
                        <label className="form-field">
                          <span>所属模块</span>
                          <select
                            className="select"
                            value={rule.module}
                            onChange={(event) =>
                              updateParsedRule(index, 'module', event.target.value)
                            }
                          >
                            {withCurrentValue(modules, rule.module).map(
                              (module) => (
                                <option key={module} value={module}>
                                  {module}
                                </option>
                              ),
                            )}
                          </select>
                        </label>
                        <label className="form-field full">
                          <span>质控维度</span>
                          <input
                            className="input"
                            value={rule.dimension}
                            onChange={(event) =>
                              updateParsedRule(index, 'dimension', event.target.value)
                            }
                          />
                        </label>
                        <label className="form-field">
                          <span>适用病历类型</span>
                          <select
                            className="select"
                            value={rule.recordType}
                            onChange={(event) =>
                              updateParsedRule(index, 'recordType', event.target.value)
                            }
                          >
                            {withCurrentValue(recordTypes, rule.recordType).map(
                              (recordType) => (
                                <option key={recordType} value={recordType}>
                                  {recordType}
                                </option>
                              ),
                            )}
                          </select>
                        </label>
                        <label className="form-field">
                          <span>业务事件前提</span>
                          <select
                            className="select"
                            value={rule.businessEvent ?? ''}
                            onChange={(event) =>
                              updateParsedRule(index, 'businessEvent', event.target.value)
                            }
                          >
                            <option value="">无</option>
                            {withCurrentValue(
                              businessEvents,
                              rule.businessEvent ?? '',
                            )
                              .filter(Boolean)
                              .map((businessEvent) => (
                                <option key={businessEvent} value={businessEvent}>
                                  {businessEvent}
                                </option>
                              ))}
                          </select>
                        </label>
                        <label className="form-field">
                          <span>分值/扣分</span>
                          <input
                            className="input"
                            value={rule.score}
                            onChange={(event) =>
                              updateParsedRule(index, 'score', event.target.value)
                            }
                          />
                        </label>
                        <label className="form-field">
                          <span>执行方式</span>
                          <select
                            className="select"
                            value={rule.executor}
                            onChange={(event) =>
                              updateParsedRule(index, 'executor', event.target.value)
                            }
                          >
                            {withCurrentValue(executors, rule.executor).map(
                              (executor) => (
                                <option key={executor} value={executor}>
                                  {executor}
                                </option>
                              ),
                            )}
                          </select>
                        </label>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </>
          ) : null}

          {parseError ? <div className="form-error">{parseError}</div> : null}
        </div>
      </Modal>

      <ConfirmDialog
        open={deleteIndex !== null}
        title="删除该条识别结果"
        confirmText="删除"
        danger
        onCancel={() => setDeleteIndex(null)}
        onConfirm={() => {
          setParsedRules((current) =>
            current.filter((_, ruleIndex) => ruleIndex !== deleteIndex),
          )
          setDeleteIndex(null)
        }}
      >
        删除后该条规则不会导入。
      </ConfirmDialog>
    </div>
  )
}

