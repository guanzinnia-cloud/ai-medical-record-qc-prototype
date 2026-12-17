import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Download,
  FileText,
  Import,
  LoaderCircle,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth, useToast } from '../app/AppProviders'
import {
  ConfirmDialog,
  ErrorState,
  LoadingState,
  Modal,
  StatusTag,
  TablePagination,
} from '../components/ui'
import {
  dataService,
  RULE_CATALOG_STORAGE_KEY,
} from '../services/dataService'
import { formatDateTime } from '../services/dateTime'
import {
  isRuleScoreConfigured,
  resolveRuleScore,
} from '../services/ruleScoring'
import { inferRuleModifyMode } from '../services/ruleModifyMode'
import { matchRule } from '../services/ruleMatching'
import { inferRuleSeverity } from '../services/ruleSeverity'
import type {
  CreateRuleInput,
  IssueSeverity,
  QcRule,
  RuleFeedbackRecord,
  RuleImportDecision,
  RuleImportResolution,
  RuleMatchResult,
  RuleSourceCategory,
  RuleScoreMode,
  UpdateRuleInput,
} from '../types'

type ImportPhase =
  | 'select'
  | 'uploading'
  | 'uploaded'
  | 'preview'
type ImportUploadStatus = 'pending' | 'uploading' | 'uploaded' | 'failed'
type ImportRecognitionStatus = 'idle' | 'recognizing' | 'recognized' | 'failed'

interface ImportFileItem {
  id: string
  file: File
  sourceCategory: RuleSourceCategory
  uploadProgress: number
  uploadStatus: ImportUploadStatus
  uploadAttempts: number
  recognitionStatus: ImportRecognitionStatus
  recognitionAttempts: number
  error?: string
  candidates: QcRule[]
}

type FeedbackRangePreset = 'today' | '7d' | '30d' | 'custom'
type FeedbackVisitType = 'all' | 'outpatient' | 'inpatient'
type FeedbackProcessFilter = 'all' | 'processed' | 'unprocessed'
type RuleSort = 'imported_desc' | 'score_desc' | 'score_asc'

interface FeedbackExportFilters {
  dateFrom: string
  dateTo: string
  visitType: FeedbackVisitType
  dept: string
  doctor: string
  severity: 'all' | RuleFeedbackRecord['severity']
  processed: FeedbackProcessFilter
}

interface RuleScoreDraft {
  ruleId: string
  mode: Exclude<RuleScoreMode, 'unset'>
  value?: number
  enabled: boolean
}

const MAX_IMPORT_FILE_BYTES = 50 * 1024 * 1024
const MAX_PDF_WORD_PAGES = 200
const MAX_DISPLAY_FILE_NAME_CHARS = 30
const RECOGNITION_FIRST_FILE_DELAY_MS = 4500
const RECOGNITION_FILE_STAGGER_MS = 700

const scoreModeOptions: Array<{ value: RuleScoreMode; label: string }> = [
  { value: 'fixed', label: '固定扣分' },
  { value: 'per_unit', label: '按出现次数扣分' },
  { value: 'none', label: '不计分' },
]
const editScoreModeOptions: Array<{ value: RuleScoreMode; label: string }> = [
  ...scoreModeOptions,
  { value: 'unset', label: '待设置' },
]
const ruleRecordTypes = ['住院病历', '门急诊病历'] as const
const ruleModulesByRecordType: Record<string, string[]> = {
  住院病历: [
    '病案首页',
    '入院记录',
    '首次病程记录',
    '日常病程记录',
    '上级医师查房记录',
    '术前讨论',
    '手术相关记录',
    '有创操作记录',
    '麻醉记录',
    '会诊记录',
    '抢救记录',
    '死亡记录',
    '出院记录',
    '转科记录',
    '阶段小结',
    '交接班记录',
    '疑难病例讨论',
    '病重（危）记录',
    '医嘱',
    '辅助检查',
    '知情同意书',
    '输血记录',
    '死亡讨论记录',
    '24小时出入院记录',
    '告知委托',
  ],
  门急诊病历: [
    '门急诊病历首页',
    '门急诊记录',
    '主诉',
    '现病史',
    '既往史',
    '体格检查',
    '初步诊断',
    '处置意见',
    '门急诊医嘱',
    '门急诊手术记录',
    '急诊留观记录',
    '抢救记录',
    '知情同意书',
  ],
}
const allRuleModules = Array.from(
  new Set(Object.values(ruleModulesByRecordType).flat()),
)
const DEFAULT_SOURCE_CATEGORY_OPTIONS: RuleSourceCategory[] = [
  '国家政策文件',
  '行业规范/指南',
  '院内制度',
  '科室质控细则',
  '专家共识',
  '其他',
]
const SOURCE_CATEGORY_STORAGE_KEY = 'qc_rule_source_categories_v1'
const LEGACY_SOURCE_CATEGORY_MAP: Record<string, RuleSourceCategory> = {
  政策文件: '国家政策文件',
  质控标准: '行业规范/指南',
  术语与映射: '院内制度',
  未识别: '',
  手工创建: '',
}

function readSourceCategoryOptions(): RuleSourceCategory[] {
  try {
    const stored = JSON.parse(
      window.localStorage.getItem(SOURCE_CATEGORY_STORAGE_KEY) ?? '[]',
    ) as unknown
    if (Array.isArray(stored)) {
      return Array.from(
        new Set([
          ...DEFAULT_SOURCE_CATEGORY_OPTIONS,
          ...stored.filter((item): item is string => typeof item === 'string'),
        ]),
      )
    }
  } catch {
    // Fall back to the built-in labels.
  }
  return DEFAULT_SOURCE_CATEGORY_OPTIONS
}

function normalizeSourceCategory(value?: string): RuleSourceCategory {
  const normalized = value?.trim() ?? ''
  return LEGACY_SOURCE_CATEGORY_MAP[normalized] ?? normalized
}

function emptyCreateRuleForm(): CreateRuleInput {
  return {
    ruleContent: '',
    severity: undefined,
    module: '',
    recordType: '',
    sourceCategory: '',
    scoreMode: 'fixed',
    scoreValue: undefined,
    scoreUnit: '次',
    enabled: true,
  }
}

function ruleToEditForm(rule: QcRule): UpdateRuleInput {
  const resolved = resolveRuleScore(rule)
  return {
    ruleContent: rule.dimension,
    severity: rule.severity,
    module: rule.module,
    recordType: rule.recordType,
    sourceCategory: rule.sourceCategory ?? '',
    scoreMode: resolved.mode,
    scoreValue: resolved.value,
    scoreUnit: resolved.mode === 'per_unit' ? '次' : undefined,
    enabled: rule.enabled,
  }
}

function modulesForRecordType(rules: QcRule[], recordType: string) {
  if (recordType) return ruleModulesByRecordType[recordType] ?? []
  return allRuleModules
}

function recordTypesForModule(rules: QcRule[], module: string): string[] {
  if (!module) return [...ruleRecordTypes]
  return ruleRecordTypes.filter((recordType) =>
    (ruleModulesByRecordType[recordType] ?? []).includes(module),
  )
}

const RULE_SOURCE_IMPORT_TIME: Record<string, string> = {
  XLS标准细则: '2026-11-28 09:12:36',
  DOCX质控维度: '2026-12-02 15:40:18',
  '409修订': '2026-12-06 10:25:44',
  '409新增': '2026-12-06 10:26:12',
}

function resolveSourceFileName(
  fileName: string,
  source: string,
  ruleCode = '',
) {
  if (source === '手工创建') return '手工创建'
  if (/\.[a-z0-9]{2,5}$/i.test(fileName)) return fileName
  if (/docx?|word|维度/i.test(source)) return `${fileName}.docx`
  if (/xls|excel|细则/i.test(source)) return `${fileName}.pdf`
  if (source === '409新增') {
    const numeric = Number(ruleCode.match(/(\d+)$/)?.[1] ?? 0)
    return `${fileName}${numeric % 5 === 0 ? '.docx' : '.pdf'}`
  }
  return `${fileName}.pdf`
}

function normalizeRule(rule: QcRule, baseRules: QcRule[] = []): QcRule {
  const sourceCategory = normalizeSourceCategory(rule.sourceCategory)
  const sourceFile = resolveSourceFileName(
    rule.sourceFile ?? rule.source,
    rule.source,
    rule.ruleCode,
  )
  const baseRule = baseRules.find((item) => item.id === rule.id)
  return {
    ...rule,
    dimension: rule.dimension.replace(/（新增）$/g, ''),
    severity:
      rule.severity ??
      baseRule?.severity ??
      inferRuleSeverity(rule.dimension) ??
      'review',
    sourceCategory,
    sourceFile,
    modifyMode: rule.modifyMode ?? baseRule?.modifyMode ?? 'suggest',
    score: formatRuleScore(rule),
    enabled: isRuleScoreConfigured(rule) ? rule.enabled : false,
    importedAt:
      rule.importedAt ??
      RULE_SOURCE_IMPORT_TIME[rule.source] ??
      '2026-12-06 10:26:12',
  }
}

function readSavedRules(fallback: QcRule[]) {
  try {
    const stored = window.localStorage.getItem(RULE_CATALOG_STORAGE_KEY)
    if (!stored) return fallback.map((rule) => normalizeRule(rule, fallback))
    const parsed = JSON.parse(stored) as QcRule[]
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed.map((rule) => normalizeRule(rule, fallback))
      : fallback.map((rule) => normalizeRule(rule, fallback))
  } catch {
    return fallback.map((rule) => normalizeRule(rule, fallback))
  }
}

function persistRules(nextRules: QcRule[]) {
  window.localStorage.setItem(RULE_CATALOG_STORAGE_KEY, JSON.stringify(nextRules))
}

function RuleSwitch({
  checked,
  disabled,
  disabledTitle,
  label,
  onChange,
}: {
  checked: boolean
  disabled?: boolean
  disabledTitle?: string
  label: string
  onChange: () => void
}) {
  return (
    <label
      className={`switch ${disabled ? 'disabled' : ''}`}
      title={disabled ? disabledTitle ?? '当前角色仅可查看' : label}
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

function ImportMatchBlock({
  match,
  resolution,
  onResolutionChange,
  showStatusTag = false,
}: {
  match: RuleMatchResult
  resolution: RuleImportResolution
  onResolutionChange: (resolution: RuleImportResolution) => void
  showStatusTag?: boolean
}) {
  if (match.status === 'new') return null
  if (match.rules.length === 0) return null
  return (
    <div className={`rule-conflict ${match.status}`}>
      <div className="rule-conflict-title">
        {showStatusTag ? (
          <span className={`rule-status-tag ${match.status}`}>
            {match.status === 'duplicate' ? '重复' : '冲突'}
          </span>
        ) : null}
        <strong>已有规则（{match.rules.length}）</strong>
        {match.status === 'duplicate' && match.rules.length === 1 ? (
          <span className="rule-match-dimension">
            {match.rules[0].dimension}
          </span>
        ) : null}
        {match.status === 'duplicate' ? (
          <span className="rule-match-resolution">
            保存时更新已有规则 {match.rules[0].ruleCode}
          </span>
        ) : null}
      </div>
      {match.status === 'conflict' ? (
        <div className="rule-resolution-row">
          <span>处理方式</span>
          <div className="segmented rule-resolution-segmented">
            <button
              className={resolution === 'replace' ? 'active' : ''}
              type="button"
              onClick={() => onResolutionChange('replace')}
            >
              保留新规则
            </button>
            <button
              className={resolution === 'keep_existing' ? 'active' : ''}
              type="button"
              onClick={() => onResolutionChange('keep_existing')}
            >
              保留已有规则
            </button>
          </div>
        </div>
      ) : null}
      <div className="rule-conflict-list">
        {match.rules.map((rule) => (
          <div className="rule-conflict-existing readonly" key={rule.id}>
            {match.status === 'conflict' ? (
              <div className="rule-conflict-existing-head">
                <span>{rule.dimension}</span>
              </div>
            ) : null}
            <div className="rule-conflict-existing-fields">
              <div>
                <em>规则ID</em>
                <span>{rule.ruleCode}</span>
              </div>
              <div>
                <em>所属模块</em>
                <span>{rule.module}</span>
              </div>
              <div>
                <em>适用病历类型</em>
                <span>{rule.recordType}</span>
              </div>
              <div>
                <em>分值/扣分</em>
                <span>{formatRuleScore(rule)}</span>
              </div>
              <div>
                <em>来源类型</em>
                <span>{rule.sourceCategory?.trim() || '-'}</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function RulePagination({
  total,
  enabledCount,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
}: {
  total: number
  enabledCount?: number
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
      leftContent={enabledCount != null ? (
        <span className="rule-count-stats">
          <span>共 {total} 条规则</span>
          <span className="rule-count-enabled">已启用 {enabledCount}</span>
          <span className="rule-count-disabled">停用 {total - enabledCount}</span>
        </span>
      ) : undefined}
      onPageChange={onPageChange}
      onPageSizeChange={onPageSizeChange}
    />
  )
}

function SourceCategoryField({
  value,
  options,
  onChange,
  onCreate,
}: {
  value: string
  options: string[]
  onChange: (value: string) => void
  onCreate?: (value: string) => void
}) {
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')
  const visibleOptions = Array.from(
    new Set([...options, ...(value ? [value] : [])]),
  ).filter(Boolean)
  const commit = () => {
    const next = draft.trim()
    if (!next) return
    onCreate?.(next)
    onChange(next)
    setAdding(false)
    setDraft('')
  }

  return (
    <div className="source-category-field">
      <select
        className="select"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">请选择</option>
        {visibleOptions.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
      <button
        className="icon-btn source-category-add"
        type="button"
        title="新增来源类型"
        aria-label="新增来源类型"
        onClick={() => setAdding((current) => !current)}
      >
        <Plus size={14} />
      </button>
      {adding ? (
        <div className="source-category-popover">
          <input
            className="input"
            autoFocus
            value={draft}
            placeholder="输入来源类型"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') commit()
              if (event.key === 'Escape') {
                setAdding(false)
                setDraft('')
              }
            }}
          />
          <button
            className="icon-btn"
            type="button"
            title="确定"
            aria-label="确定新增来源类型"
            disabled={!draft.trim()}
            onClick={commit}
          >
            <Check size={14} />
          </button>
          <button
            className="icon-btn"
            type="button"
            title="取消"
            aria-label="取消新增来源类型"
            onClick={() => {
              setAdding(false)
              setDraft('')
            }}
          >
            <X size={14} />
          </button>
        </div>
      ) : null}
    </div>
  )
}

function buildPreviewRules(fileName: string, sourceRules: QcRule[]): QcRule[] {
  const source = fileName.replace(/\.(pdf|docx)$/i, '')
  const seed = Array.from(fileName).reduce((sum, char) => sum + char.charCodeAt(0), 0)
  const fallbackRule =
    sourceRules.find((rule) => rule.recordType === '住院病历') ?? sourceRules[0]
  const baseRule = (ruleCode: string) =>
    sourceRules.find((rule) => rule.ruleCode === ruleCode) ?? fallbackRule
  const candidate = (
    kind: 'duplicate' | 'conflict' | 'new',
    index: number,
    ruleCode: string,
    patch: Partial<QcRule>,
  ): QcRule => {
    const template = baseRule(ruleCode)
    const nextRule = {
      ...template,
      id: `import-${kind}-${Date.now()}-${index + 1}`,
      ruleCode: `IMP-${String((seed % 9000) + 1000)}-${index + 1}`,
      severity: inferRuleSeverity(patch.dimension ?? template.dimension),
      businessEvent: '',
      source,
      sourceCategory: '',
      sourceFile: fileName,
      importedAt: undefined,
      updatedAt: undefined,
      enabled: true,
      ...patch,
    }
    return {
      ...nextRule,
      modifyMode: inferRuleModifyMode(nextRule.dimension),
    }
  }

  return [
    candidate('duplicate', 0, 'XLS-0008', {
      dimension: '基本信息--联系人地址未填或错误',
      module: '病案首页',
      recordType: '住院病历',
      scoreMode: 'fixed',
      scoreValue: 0.5,
      scoreUnit: undefined,
      score: '0.5',
    }),
    candidate('duplicate', 1, 'XLS-0110', {
      dimension: '入院记录未在24小时内完成',
      module: '入院记录',
      recordType: '住院病历',
      scoreMode: 'fixed',
      scoreValue: 2,
      scoreUnit: undefined,
      score: '2',
    }),
    candidate('conflict', 2, 'MOCK-CONFLICT-0001', {
      dimension: '入院记录应于患者入院后8小时内完成',
      module: '入院记录',
      recordType: '住院病历',
      scoreMode: 'fixed',
      scoreValue: 1,
      scoreUnit: undefined,
      score: '1',
    }),
    candidate('conflict', 3, 'MOCK-CONFLICT-0002', {
      dimension: '一级手术患者无需进行术前讨论',
      module: '手术相关记录',
      recordType: '住院病历',
      scoreMode: 'fixed',
      scoreValue: 1,
      scoreUnit: undefined,
      score: '1',
    }),
    candidate('conflict', 4, 'MOCK-CONFLICT-0003', {
      dimension: '术前讨论应由科主任主持',
      module: '术前讨论',
      recordType: '住院病历',
      scoreMode: 'fixed',
      scoreValue: 1,
      scoreUnit: undefined,
      score: '1',
    }),
    candidate('conflict', 5, 'MOCK-CONFLICT-0004', {
      dimension: '患者体温≥39℃时须记录处理措施',
      module: '日常病程记录',
      recordType: '住院病历',
      scoreMode: 'fixed',
      scoreValue: 1,
      scoreUnit: undefined,
      score: '1',
    }),
    candidate('new', 6, 'XLS-0110', {
      dimension: '出院记录未记录出院后复诊安排',
      module: '出院记录',
      recordType: '住院病历',
      scoreMode: 'fixed',
      scoreValue: 1,
      scoreUnit: undefined,
      score: '1',
    }),
    candidate('new', 7, 'XLS-0110', {
      dimension: '日常病程记录未记录异常检验结果复查计划',
      module: '日常病程记录',
      recordType: '住院病历',
      scoreMode: 'fixed',
      scoreValue: 1,
      scoreUnit: undefined,
      score: '1',
    }),
    candidate('new', 8, 'XLS-0110', {
      dimension: '会诊记录未记录会诊医师职称',
      severity: undefined,
      module: '会诊记录',
      recordType: '住院病历',
      scoreMode: 'unset',
      scoreValue: undefined,
      scoreUnit: undefined,
      score: '待设置',
      enabled: false,
    }),
    candidate('new', 9, 'XLS-0110', {
      dimension: '门急诊记录未记录患者离开时的去向',
      module: '门急诊记录',
      recordType: '门急诊病历',
      scoreMode: 'fixed',
      scoreValue: 1,
      scoreUnit: undefined,
      score: '1',
    }),
  ]
}

function previewRequiredComplete(rule: QcRule) {
  return Boolean(
    rule.ruleCode.trim() &&
      rule.dimension.trim() &&
      (rule.severity === 'high' || rule.severity === 'review') &&
      rule.module.trim() &&
      rule.recordType.trim() &&
      rule.score.trim() &&
      rule.executor.trim(),
  )
}

function formatImportFileName(fileName: string) {
  if (fileName.length <= MAX_DISPLAY_FILE_NAME_CHARS) return fileName
  const extension = fileName.match(/(\.[^.]+)$/)?.[1] ?? ''
  const base = extension
    ? fileName.slice(0, -extension.length)
    : fileName
  const available = MAX_DISPLAY_FILE_NAME_CHARS - extension.length - 3
  return `${base.slice(0, Math.max(8, available))}...${extension}`
}

function defaultImportResolution(
  status: RuleMatchResult['status'],
): RuleImportResolution {
  if (status === 'duplicate') return 'merge'
  if (status === 'conflict') return 'replace'
  return 'create'
}

function formatRuleScore(rule: QcRule) {
  const resolved = resolveRuleScore(rule)
  if (resolved.mode === 'none') return '不计分'
  if (resolved.mode === 'unset') return '待设置'
  if (resolved.mode === 'per_unit') {
    return `${resolved.value ?? '-'} 分/${resolved.unit ?? '次'}`
  }
  return `${resolved.value ?? '-'} 分`
}

function formatRuleSourceName(
  fileName: string,
  source: string,
  ruleCode = '',
) {
  if (source === '手工创建') return '-'
  const resolvedFileName = resolveSourceFileName(fileName, source, ruleCode)
  const match = resolvedFileName.match(/^(.*?)(\.[a-z0-9]{2,5})$/i)
  return match ? `《${match[1]}》${match[2]}` : `《${resolvedFileName}》`
}

function formatFileSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))}KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`
}

function validateImportFile(file: File) {
  if (!/\.(pdf|docx)$/i.test(file.name)) {
    return '仅支持 PDF、DOCX 文件，其他格式请先转换后重试'
  }
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    return '文件超过 50MB，请压缩后重试'
  }
  const pages = Number(file.name.match(/(\d+)\s*页/)?.[1] ?? 0)
  if (pages > MAX_PDF_WORD_PAGES) {
    return `PDF/Word 最多 ${MAX_PDF_WORD_PAGES} 页，当前文件为 ${pages} 页`
  }
  return ''
}

function applyRuleScore(
  rule: QcRule,
  mode: RuleScoreMode,
  value?: number,
): QcRule {
  return {
    ...rule,
    scoreMode: mode,
    scoreValue: mode === 'fixed' || mode === 'per_unit' ? value : undefined,
    scoreUnit: mode === 'per_unit' ? '次' : undefined,
    score:
      mode === 'none'
        ? '不计分'
        : mode === 'per_unit'
          ? `${value ?? ''}/次`
          : String(value ?? ''),
  }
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

function ruleScoreSortRank(rule: QcRule, ascending: boolean) {
  const mode = resolveRuleScore(rule).mode
  if (mode === 'unset') return ascending ? 0 : 2
  if (mode === 'none') return 1
  return ascending ? 2 : 0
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
  const [searchParams] = useSearchParams()
  const canOperate = can('qc.rules.operate')
  const today = formatDateInput(new Date())
  const [activeTab, setActiveTab] = useState<'rules' | 'feedback'>('rules')
  const [rules, setRules] = useState<QcRule[]>([])
  const [feedback, setFeedback] = useState<RuleFeedbackRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [sourceFilter, setSourceFilter] = useState('all')
  const [recordTypeFilter, setRecordTypeFilter] = useState('all')
  const [moduleFilter, setModuleFilter] = useState('all')
  const [severityFilter, setSeverityFilter] = useState<
    'all' | IssueSeverity
  >('all')
  const [enabledFilter, setEnabledFilter] = useState('all')
  const [sortBy, setSortBy] = useState<RuleSort>('imported_desc')
  const [sourceCategoryOptions, setSourceCategoryOptions] = useState<
    RuleSourceCategory[]
  >(readSourceCategoryOptions)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [feedbackSearch, setFeedbackSearch] = useState('')
  const [feedbackRuleFilter, setFeedbackRuleFilter] = useState('all')
  const [feedbackVisitTypeFilter, setFeedbackVisitTypeFilter] =
    useState<FeedbackVisitType>('all')
  const [feedbackDeptFilter, setFeedbackDeptFilter] = useState('all')
  const [feedbackDateFrom, setFeedbackDateFrom] = useState('')
  const [feedbackDateTo, setFeedbackDateTo] = useState('')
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
      visitType: 'all',
      dept: 'all',
      doctor: 'all',
      severity: 'all',
      processed: 'all',
    }))
  const [importOpen, setImportOpen] = useState(false)
  const [importFiles, setImportFiles] = useState<ImportFileItem[]>([])
  const [importPhase, setImportPhase] = useState<ImportPhase>('select')
  const [parseError, setParseError] = useState('')
  const [parsedRules, setParsedRules] = useState<QcRule[]>([])
  const [importResolutions, setImportResolutions] = useState<
    Record<string, RuleImportResolution>
  >({})
  const [batchScoreOpen, setBatchScoreOpen] = useState(false)
  const [batchScoreDrafts, setBatchScoreDrafts] = useState<RuleScoreDraft[]>([])
  const [batchScoreInitial, setBatchScoreInitial] = useState('')
  const [batchScoreCancelOpen, setBatchScoreCancelOpen] = useState(false)
  const [editingIndex, setEditingIndex] = useState<number | null>(null)
  const [deleteIndex, setDeleteIndex] = useState<number | null>(null)
  const [importCancelConfirmOpen, setImportCancelConfirmOpen] =
    useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [createError, setCreateError] = useState('')
  const [createForm, setCreateForm] = useState<CreateRuleInput>(emptyCreateRuleForm)
  const [createMatchResult, setCreateMatchResult] =
    useState<RuleMatchResult | null>(null)
  const [createResolution, setCreateResolution] =
    useState<RuleImportResolution>('create')
  const [createCancelConfirmOpen, setCreateCancelConfirmOpen] = useState(false)
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null)
  const [editRuleForm, setEditRuleForm] = useState<UpdateRuleInput>(
    emptyCreateRuleForm,
  )
  const [editRuleError, setEditRuleError] = useState('')
  const [deletingRule, setDeletingRule] = useState<QcRule | null>(null)
  const uploadTimer = useRef<number | null>(null)
  const recognizeTimers = useRef<number[]>([])

  const load = (silent = false) => {
    if (!silent) setLoading(true)
    Promise.all([dataService.listRules(), dataService.listRuleFeedback()])
      .then(([nextRules, nextFeedback]) => {
        setRules(readSavedRules(nextRules))
        setFeedback(nextFeedback)
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : '加载失败'))
      .finally(() => {
        if (!silent) setLoading(false)
      })
  }

  useEffect(load, [])

  useEffect(() => {
    const tab = searchParams.get('tab')
    const ruleCode = searchParams.get('rule')
    const from = searchParams.get('from')
    const to = searchParams.get('to')
    if (tab === 'feedback') setActiveTab('feedback')
    if (ruleCode) setFeedbackRuleFilter(ruleCode)
    if (from) setFeedbackDateFrom(from)
    if (to) setFeedbackDateTo(to)
    if (tab === 'feedback' || ruleCode || from || to) setFeedbackPage(1)
  }, [searchParams])

  useEffect(() => {
    setCreateMatchResult(null)
    setCreateResolution('create')
    setCreateError('')
  }, [
    createForm.ruleContent,
    createForm.recordType,
    createForm.module,
  ])

  useEffect(() => {
    const refresh = () => load(true)
    window.addEventListener('qc:rules-changed', refresh)
    return () => window.removeEventListener('qc:rules-changed', refresh)
  }, [])

  useEffect(
    () => () => {
      if (uploadTimer.current != null) window.clearInterval(uploadTimer.current)
      recognizeTimers.current.forEach((timer) => window.clearTimeout(timer))
    },
    [],
  )

  const updateRules = (nextRules: QcRule[]) => {
    setRules(nextRules)
    persistRules(nextRules)
  }

  const addSourceCategoryOption = (value: string) => {
    const next = value.trim()
    if (!next) return
    setSourceCategoryOptions((current) => {
      if (current.includes(next)) return current
      const updated = [...current, next]
      window.localStorage.setItem(
        SOURCE_CATEGORY_STORAGE_KEY,
        JSON.stringify(updated),
      )
      return updated
    })
  }

  const createScoreValid =
    createForm.scoreMode === 'none' ||
    (createForm.scoreValue != null &&
      createForm.scoreValue > 0)
  const createValid =
    Boolean(createForm.ruleContent.trim()) &&
    (createForm.severity === 'high' || createForm.severity === 'review') &&
    Boolean(createForm.module) &&
    Boolean(createForm.recordType) &&
    createScoreValid

  const openCreateRule = () => {
    setCreateForm(emptyCreateRuleForm())
    setCreateMatchResult(null)
    setCreateResolution('create')
    setCreateCancelConfirmOpen(false)
    setCreateError('')
    setCreateOpen(true)
  }

  const closeCreateRule = () => {
    setCreateOpen(false)
    setCreateError('')
    setCreateMatchResult(null)
    setCreateResolution('create')
    setCreateCancelConfirmOpen(false)
    setCreateForm(emptyCreateRuleForm())
  }

  const requestCloseCreateRule = () => {
    if (Boolean(createForm.ruleContent.trim())) {
      setCreateCancelConfirmOpen(true)
      return
    }
    closeCreateRule()
  }

  const submitCreateRule = () => {
    if (!createValid) return
    setCreateError('')
    const save = (decision: RuleImportDecision) =>
      dataService.createRule(createForm, decision)
    const pending = createMatchResult
      ? save({
          resolution: createResolution,
          targetRuleIds: createMatchResult.rules.map((rule) => rule.id),
        })
      : dataService.checkCreateRule(createForm).then((match) => {
          if (match.status !== 'new') {
            setCreateMatchResult(match)
            setCreateResolution(defaultImportResolution(match.status))
            return null
          }
          return save({ resolution: 'create', targetRuleIds: [] })
        })

    void pending
      .then((rule) => {
        if (!rule) {
          if (createMatchResult && createResolution === 'keep_existing') {
            push('已保留已有规则')
            closeCreateRule()
          }
          return
        }
        load(true)
        push(
          createResolution === 'replace'
            ? '已保留新规则'
            : createResolution === 'merge'
              ? '已更新重复规则'
              : '规则已新增',
        )
        closeCreateRule()
      })
      .catch((reason) => {
        setCreateError(reason instanceof Error ? reason.message : '新增失败')
      })
  }

  const editScoreValid =
    editRuleForm.scoreMode === 'unset' ||
    editRuleForm.scoreMode === 'none' ||
    (editRuleForm.scoreValue != null &&
      editRuleForm.scoreValue > 0)
  const editValid =
    Boolean(editRuleForm.ruleContent.trim()) &&
    (editRuleForm.severity === 'high' ||
      editRuleForm.severity === 'review') &&
    Boolean(editRuleForm.module) &&
    Boolean(editRuleForm.recordType) &&
    editScoreValid

  const startEditRule = (rule: QcRule) => {
    setEditingRuleId(rule.id)
    setEditRuleForm(ruleToEditForm(rule))
    setEditRuleError('')
  }

  const cancelEditRule = () => {
    setEditingRuleId(null)
    setEditRuleForm(emptyCreateRuleForm())
    setEditRuleError('')
  }

  const submitEditRule = () => {
    if (!editingRuleId || !editValid) return
    setEditRuleError('')
    void dataService
      .updateRule(editingRuleId, editRuleForm)
      .then((updated) => {
        setRules((current) =>
          current.map((rule) => (rule.id === updated.id ? updated : rule)),
        )
        push('规则已更新')
        cancelEditRule()
      })
      .catch((reason) => {
        setEditRuleError(reason instanceof Error ? reason.message : '更新失败')
      })
  }

  const submitDeleteRule = () => {
    if (!deletingRule) return
    void dataService
      .deleteRule(deletingRule.id)
      .then((deleted) => {
        setRules((current) =>
          current.map((rule) => (rule.id === deleted.id ? deleted : rule)),
        )
        if (editingRuleId === deleted.id) cancelEditRule()
        setDeletingRule(null)
        push('规则已删除')
      })
      .catch((reason) =>
        push(reason instanceof Error ? reason.message : '删除失败'),
      )
  }

  const activeRules = useMemo(
    () => rules.filter((rule) => !rule.deletedAt),
    [rules],
  )
  const modules = useMemo(
    () => Array.from(new Set(activeRules.map((rule) => rule.module))),
    [activeRules],
  )
  const recordTypes = useMemo(
    () => Array.from(new Set(activeRules.map((rule) => rule.recordType))),
    [activeRules],
  )
  const createModuleOptions = useMemo(
    () => modulesForRecordType(activeRules, createForm.recordType),
    [activeRules, createForm.recordType],
  )
  const createRecordTypeOptions = useMemo(
    () => recordTypesForModule(activeRules, createForm.module),
    [activeRules, createForm.module],
  )
  const editModuleOptions = useMemo(
    () => modulesForRecordType(activeRules, editRuleForm.recordType),
    [activeRules, editRuleForm.recordType],
  )
  const editRecordTypeOptions = useMemo(
    () => recordTypesForModule(activeRules, editRuleForm.module),
    [activeRules, editRuleForm.module],
  )
  const filterModuleOptions = useMemo(
    () =>
      modulesForRecordType(
        activeRules,
        recordTypeFilter === 'all' ? '' : recordTypeFilter,
      ),
    [activeRules, recordTypeFilter],
  )
  const sourceCategories = useMemo(
    () =>
      Array.from(
        new Set(
          activeRules
            .map((rule) => rule.sourceCategory)
            .filter(Boolean),
        ),
      ) as RuleSourceCategory[],
    [activeRules],
  )
  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    return activeRules
      .filter(
        (rule) =>
          (!keyword ||
            rule.dimension.toLowerCase().includes(keyword) ||
            rule.ruleCode.toLowerCase().includes(keyword) ||
            (rule.sourceFile ?? '').toLowerCase().includes(keyword)) &&
          (sourceFilter === 'all' ||
            (sourceFilter === '__unset__'
              ? !rule.sourceCategory?.trim()
              : rule.sourceCategory === sourceFilter)) &&
          (recordTypeFilter === 'all' ||
            rule.recordType === recordTypeFilter) &&
          (moduleFilter === 'all' || rule.module === moduleFilter) &&
          (severityFilter === 'all' ||
            rule.severity === severityFilter) &&
          (enabledFilter === 'all' ||
            rule.enabled === (enabledFilter === 'enabled')),
      )
      .sort((a, b) => {
        if (sortBy === 'score_desc') {
          const rankDiff =
            ruleScoreSortRank(a, false) - ruleScoreSortRank(b, false)
          if (rankDiff !== 0) return rankDiff
          return (
            ruleScoreValue(b) - ruleScoreValue(a) ||
            a.ruleCode.localeCompare(b.ruleCode)
          )
        }
        if (sortBy === 'score_asc') {
          const rankDiff =
            ruleScoreSortRank(a, true) - ruleScoreSortRank(b, true)
          if (rankDiff !== 0) return rankDiff
          return (
            ruleScoreValue(a) - ruleScoreValue(b) ||
            a.ruleCode.localeCompare(b.ruleCode)
          )
        }
        const aPending = !isRuleScoreConfigured(a)
        const bPending = !isRuleScoreConfigured(b)
        if (aPending !== bPending) return aPending ? -1 : 1
        return (
          (b.updatedAt ?? b.importedAt ?? '').localeCompare(
            a.updatedAt ?? a.importedAt ?? '',
          ) ||
          a.ruleCode.localeCompare(b.ruleCode)
        )
      })
  }, [
    activeRules,
    enabledFilter,
    moduleFilter,
    recordTypeFilter,
    search,
    severityFilter,
    sourceFilter,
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
        (feedbackRuleFilter === 'all' ||
          record.ruleCode === feedbackRuleFilter) &&
        (feedbackVisitTypeFilter === 'all' ||
          feedbackVisitType(record.lsh) === feedbackVisitTypeFilter) &&
        (feedbackDeptFilter === 'all' || record.dept === feedbackDeptFilter) &&
        (!feedbackDateFrom || record.time.slice(0, 10) >= feedbackDateFrom) &&
        (!feedbackDateTo || record.time.slice(0, 10) <= feedbackDateTo) &&
        (feedbackProcessFilter === 'all' ||
          (feedbackProcessFilter === 'processed'
            ? Boolean(record.processed)
            : !record.processed)),
    )
  }, [
    feedback,
    feedbackDeptFilter,
    feedbackDateFrom,
    feedbackDateTo,
    feedbackProcessFilter,
    feedbackRuleFilter,
    feedbackSearch,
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
  const feedbackRuleOptions = useMemo(() => {
    const byCode = new Map<string, string>()
    feedback.forEach((record) => {
      if (!byCode.has(record.ruleCode)) {
        byCode.set(record.ruleCode, record.title)
      }
    })
    return Array.from(byCode, ([ruleCode, title]) => ({
      ruleCode,
      title,
      label: `${ruleCode} ${title.slice(0, 4)}${title.length > 4 ? '…' : ''}`,
    }))
  }, [feedback])
  const feedbackCountByRule = useMemo(() => {
    const counts = new Map<string, number>()
    feedback.forEach((record) => {
      counts.set(record.ruleCode, (counts.get(record.ruleCode) ?? 0) + 1)
    })
    return counts
  }, [feedback])
  const feedbackExportRows = useMemo(
    () =>
      feedback.filter((record) => {
        const day = record.time.slice(0, 10)
        return (
          day >= feedbackExportFilters.dateFrom &&
          day <= feedbackExportFilters.dateTo &&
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
  const resetImport = () => {
    if (uploadTimer.current != null) window.clearInterval(uploadTimer.current)
    uploadTimer.current = null
    recognizeTimers.current.forEach((timer) => window.clearTimeout(timer))
    recognizeTimers.current = []
    setImportFiles([])
    setImportPhase('select')
    setParseError('')
    setParsedRules([])
    setImportResolutions({})
    setEditingIndex(null)
    setDeleteIndex(null)
    setImportCancelConfirmOpen(false)
  }

  const closeImport = () => {
    setImportOpen(false)
    resetImport()
  }

  const requestCloseImport = () => {
    if (importFiles.length > 0 || parsedRules.length > 0) {
      setImportCancelConfirmOpen(true)
      return
    }
    closeImport()
  }

  const importCancelHint = () => {
    if (isImportRecognizing) {
      return '确认取消本次导入？正在进行的识别将中止，已上传文件和识别结果不会保存。'
    }
    if (importPhase === 'uploading') {
      return '确认取消本次导入？正在进行的上传将中止，已上传文件不会保存。'
    }
    return '确认取消本次导入？已上传文件和识别结果不会保存。'
  }

  const addImportFiles = (fileList: FileList | null) => {
    const selected = Array.from(fileList ?? [])
    if (selected.length === 0) return
    if (importFiles.length > 0) {
      setParseError('一次只能导入一个文件，请取消本次导入后重新选择')
      return
    }
    const file = selected[0]
    const fileError = validateImportFile(file)
    if (fileError) {
      setParseError(fileError)
      return
    }
    setParseError('')
    const nextItem: ImportFileItem = {
      id: `import-file-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      sourceCategory: '',
      uploadProgress: 0,
      uploadStatus: 'pending',
      uploadAttempts: 0,
      recognitionStatus: 'idle',
      recognitionAttempts: 0,
      candidates: [],
    }
    setImportFiles([nextItem])
    setImportPhase('uploading')
    setParsedRules([])
    setImportResolutions({})
    setEditingIndex(null)
    setDeleteIndex(null)
  }

  useEffect(() => {
    if (importPhase !== 'uploading') return
    const timer = window.setInterval(() => {
      setImportFiles((current) => {
        let activeUploads = current.filter(
          (item) => item.uploadStatus === 'uploading',
        ).length
        return current.map((item) => {
          if (item.uploadStatus === 'pending') {
            if (activeUploads >= 2) return item
            activeUploads += 1
            return {
              ...item,
              uploadStatus: 'uploading' as const,
              uploadProgress: Math.max(item.uploadProgress, 4),
            }
          }
          if (item.uploadStatus !== 'uploading') return item
          if (
            item.uploadAttempts === 0 &&
            /timeout|超时/i.test(item.file.name)
          ) {
            return {
              ...item,
              uploadStatus: 'failed' as const,
              uploadAttempts: item.uploadAttempts + 1,
              error: '上传超时，请检查网络后重试',
            }
          }
          if (item.uploadAttempts === 0 && /fail|失败/i.test(item.file.name)) {
            return {
              ...item,
              uploadStatus: 'failed' as const,
              uploadAttempts: item.uploadAttempts + 1,
              error: '网络连接中断，请重试',
            }
          }
          const progress = Math.min(100, item.uploadProgress + 12)
          return progress >= 100
            ? {
                ...item,
                uploadProgress: 100,
                uploadStatus: 'uploaded' as const,
              }
            : { ...item, uploadProgress: progress }
        })
      })
    }, 180)
    uploadTimer.current = timer
    return () => {
      window.clearInterval(timer)
      if (uploadTimer.current === timer) uploadTimer.current = null
    }
  }, [importPhase])

  useEffect(() => {
    if (importPhase !== 'uploading') return
    if (importFiles.length === 0) {
      setImportPhase('select')
      return
    }
    if (
      importFiles.every(
        (item) =>
          item.uploadStatus === 'uploaded' || item.uploadStatus === 'failed',
      )
    ) {
      setImportPhase('uploaded')
    }
  }, [importFiles, importPhase])

  const retryUploadFile = (fileId: string) => {
    setParseError('')
    setImportFiles((current) =>
      current.map((item) =>
        item.id === fileId
          ? {
              ...item,
              uploadProgress: 0,
              uploadStatus: 'pending',
              error: undefined,
            }
          : item,
      ),
    )
    setImportPhase('uploading')
  }

  const updateImportFileSourceCategory = (
    fileId: string,
    sourceCategory: RuleSourceCategory,
  ) => {
    const target = importFiles.find((item) => item.id === fileId)
    if (!target) return
    setImportFiles((current) =>
      current.map((item) =>
        item.id === fileId ? { ...item, sourceCategory } : item,
      ),
    )
    setParsedRules((current) =>
      current.map((rule) =>
        rule.sourceFile === target.file.name
          ? { ...rule, sourceCategory }
          : rule,
      ),
    )
  }

  const cancelUpload = () => {
    setImportFiles((current) =>
      current.map((item) =>
        item.uploadStatus === 'uploading' || item.uploadStatus === 'pending'
          ? {
              ...item,
              uploadStatus: 'failed',
              error: '已取消上传，可重试',
            }
          : item,
      ),
    )
    setImportPhase('uploaded')
  }

  const scheduleRecognition = (
    targets: ImportFileItem[],
  ) => {
    recognizeTimers.current.forEach((timer) => window.clearTimeout(timer))
    recognizeTimers.current = []
    let completed = 0
    targets.forEach((item, index) => {
      const timer = window.setTimeout(() => {
        const failed =
          item.recognitionAttempts === 0 &&
          /fail|失败/i.test(item.file.name)
        if (failed) {
          setImportFiles((current) =>
            current.map((entry) =>
              entry.id === item.id
                ? {
                    ...entry,
                    recognitionStatus: 'failed',
                    recognitionAttempts: entry.recognitionAttempts + 1,
                    error: '未识别到有效规则',
                  }
                : entry,
            ),
          )
        } else {
          const nextRules = buildPreviewRules(
            item.file.name,
            rules,
          ).map((rule) => ({
            ...rule,
            sourceFile: item.file.name,
            sourceCategory: item.sourceCategory,
          }))
          setImportFiles((current) =>
            current.map((entry) =>
              entry.id === item.id
                ? {
                    ...entry,
                    recognitionStatus: 'recognized',
                    candidates: nextRules,
                    error: undefined,
                  }
                : entry,
            ),
          )
          setParsedRules((current) => [...current, ...nextRules])
        }
        completed += 1
        if (completed === targets.length) setImportPhase('preview')
      }, RECOGNITION_FIRST_FILE_DELAY_MS + index * RECOGNITION_FILE_STAGGER_MS)
      recognizeTimers.current.push(timer)
    })
  }

  const startRecognition = () => {
    const targets = importFiles.filter(
      (item) =>
        item.uploadStatus === 'uploaded' &&
        item.recognitionStatus !== 'recognized',
    )
    if (targets.length === 0) return
    setParseError('')
    setParsedRules([])
    setImportResolutions({})
    setEditingIndex(null)
    setDeleteIndex(null)
    setImportFiles((current) =>
      current.map((item) =>
        targets.some((target) => target.id === item.id)
          ? {
              ...item,
              recognitionStatus: 'recognizing',
              candidates: [],
              error: undefined,
            }
          : item,
      ),
    )
    setImportPhase('preview')
    scheduleRecognition(targets)
  }

  const cancelRecognition = () => {
    recognizeTimers.current.forEach((timer) => window.clearTimeout(timer))
    recognizeTimers.current = []
    setImportFiles((current) =>
      current.map((item) =>
        item.uploadStatus === 'uploaded'
          ? {
              ...item,
              recognitionStatus: 'idle',
              candidates: [],
              error: undefined,
            }
          : item,
      ),
    )
    setParsedRules([])
    setImportPhase('uploaded')
  }

  const retryRecognitionFile = (fileId: string) => {
    const target = importFiles.find((item) => item.id === fileId)
    if (!target) return
    setParseError('')
    setImportFiles((current) =>
      current.map((item) =>
        item.id === fileId
          ? {
              ...item,
              recognitionStatus: 'recognizing',
              candidates: [],
              error: undefined,
            }
          : item,
      ),
    )
    setImportPhase('preview')
    scheduleRecognition([target])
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
    const targetRule = parsedRules[index]
    if (targetRule) {
      setImportResolutions((current) => {
        const next = { ...current }
        delete next[targetRule.id]
        return next
      })
    }
    setParsedRules((current) =>
      current.map((rule, ruleIndex) =>
        ruleIndex === index ? { ...rule, [key]: value } : rule,
      ),
    )
  }

  const updateParsedRuleScore = (
    index: number,
    mode: Exclude<RuleScoreMode, 'unset'>,
    value?: number,
  ) => {
    const targetRule = parsedRules[index]
    if (targetRule) {
      setImportResolutions((current) => {
        const next = { ...current }
        delete next[targetRule.id]
        return next
      })
    }
    setParsedRules((current) =>
      current.map((rule, ruleIndex) =>
        ruleIndex === index ? applyRuleScore(rule, mode, value) : rule,
      ),
    )
  }

  const updateParsedRuleSeverity = (
    index: number,
    severity: IssueSeverity,
  ) => {
    const targetRule = parsedRules[index]
    if (targetRule) {
      setImportResolutions((current) => {
        const next = { ...current }
        delete next[targetRule.id]
        return next
      })
    }
    setParsedRules((current) =>
      current.map((rule, ruleIndex) =>
        ruleIndex === index ? { ...rule, severity } : rule,
      ),
    )
  }

  const updateParsedRuleEnabled = (index: number, enabled: boolean) => {
    setParsedRules((current) =>
      current.map((rule, ruleIndex) =>
        ruleIndex === index ? { ...rule, enabled } : rule,
      ),
    )
  }

  const removeParsedRule = (index: number) => {
    const removed = parsedRules[index]
    if (!removed) return
    const remaining = parsedRules.filter((_, ruleIndex) => ruleIndex !== index)
    setParsedRules(remaining)
    setImportResolutions((current) => {
      const next = { ...current }
      delete next[removed.id]
      return next
    })
  }

  const ruleListPendingScoreRules = activeRules.filter(
    (rule) => !isRuleScoreConfigured(rule),
  )
  const batchScoreValid =
    batchScoreDrafts.length > 0 &&
    batchScoreDrafts.every(
      (draft) =>
        draft.mode === 'none' ||
        (draft.value != null && draft.value > 0),
    )
  const batchEnabledCount = batchScoreDrafts.filter(
    (draft) => draft.enabled,
  ).length
  const batchScoreDirty =
    batchScoreOpen &&
    JSON.stringify(batchScoreDrafts) !== batchScoreInitial

  const openBatchScore = () => {
    if (ruleListPendingScoreRules.length === 0) {
      push('当前没有待设置分值的规则')
      return
    }
    const drafts = ruleListPendingScoreRules.map((rule) => {
      return {
        ruleId: rule.id,
        mode: 'fixed' as const,
        value: 1,
        enabled: true,
      }
    })
    setBatchScoreDrafts(drafts)
    setBatchScoreInitial(JSON.stringify(drafts))
    setBatchScoreOpen(true)
  }

  const updateBatchScoreDraft = (
    ruleId: string,
    patch: Partial<RuleScoreDraft>,
  ) => {
    setBatchScoreDrafts((current) =>
      current.map((draft) =>
        draft.ruleId === ruleId ? { ...draft, ...patch } : draft,
      ),
    )
  }

  const requestCloseBatchScore = () => {
    if (batchScoreDirty) {
      setBatchScoreCancelOpen(true)
      return
    }
    setBatchScoreOpen(false)
  }

  const discardBatchScore = () => {
    setBatchScoreCancelOpen(false)
    setBatchScoreOpen(false)
    setBatchScoreDrafts([])
    setBatchScoreInitial('')
  }

  const applyBatchScore = () => {
    if (!batchScoreValid || batchEnabledCount === 0) return
    const draftById = new Map(
      batchScoreDrafts.map((draft) => [draft.ruleId, draft]),
    )
    const nextRules = rules.map((rule) => {
      const draft = draftById.get(rule.id)
      return draft
        ? applyRuleScore(
            { ...rule, enabled: draft.enabled },
            draft.mode,
            draft.value,
          )
        : rule
    })
    updateRules(nextRules)
    push(
      `已设置 ${batchScoreDrafts.length} 条分值，启用 ${batchEnabledCount} 条`,
    )
    setBatchScoreDrafts([])
    setBatchScoreInitial('')
    setBatchScoreOpen(false)
  }

  const confirmImport = () => {
    if (importFiles.length === 0) return
    const decisions: Record<string, RuleImportDecision> = Object.fromEntries(
      parsedRules.map((rule) => {
        const match = matchRule(rule, activeRules)
        const resolution =
          importResolutions[rule.id] ?? defaultImportResolution(match.status)
        return [
          rule.id,
          {
            resolution,
            targetRuleIds: match.rules.map((matched) => matched.id),
          },
        ]
      }),
    )
    const effectiveRules = parsedRules.filter(
      (rule) => decisions[rule.id].resolution !== 'keep_existing',
    )
    if (effectiveRules.length === 0) return
    if (
      effectiveRules.some(
        (rule) => rule.severity !== 'high' && rule.severity !== 'review',
      )
    ) {
      return
    }
    const batches = importFiles
      .map((item) => ({
        sourceCategory: item.sourceCategory,
        sourceFile: item.file.name,
        candidates: effectiveRules.filter(
          (rule) => rule.sourceFile === item.file.name,
        ),
      }))
      .filter((batch) => batch.candidates.length > 0)
    void dataService
      .commitRuleImport(batches, decisions)
      .then((result) => {
        load(true)
        const handled =
          result.created.length + result.merged.length + result.replaced.length
        push(
          handled > 0
            ? `已处理 ${handled} 条规则`
            : '本次未写入规则',
        )
        closeImport()
      })
      .catch((reason) => {
        setParseError(reason instanceof Error ? reason.message : '导入失败')
      })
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
      '就诊类型',
      '医生',
      '科室',
      '规则内容',
      '等级',
      '规则反馈',
      '规则ID',
      '处理状态',
    ]
    const rows = feedbackExportRows.map((record) => {
      const rule = rules.find((item) => item.ruleCode === record.ruleCode)
      return [
        record.time,
        record.lsh,
        feedbackVisitType(record.lsh) === 'outpatient' ? '门诊' : '住院',
        record.doctorName,
        record.dept,
        rule?.dimension ?? record.title,
        record.severity === 'high' ? '高危' : '需复核',
        record.reason,
        record.ruleCode,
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

  const parsedRuleRows = parsedRules
    .map((rule, index) => {
      const match = matchRule(rule, activeRules)
      return { rule, index, match, status: match.status }
    })
    .sort((a, b) => {
      const rank: Record<string, number> = {
        duplicate: 0,
        conflict: 1,
        new: 2,
      }
      return rank[a.status] - rank[b.status]
    })
  const isImportRecognizing = importFiles.some(
    (item) => item.recognitionStatus === 'recognizing',
  )
  const canStartRecognition =
    importFiles.some((item) => item.uploadStatus === 'uploaded') &&
    importPhase === 'uploaded'
  const importMissingSeverityNumbers = parsedRuleRows
    .filter(({ rule, status }) => {
      const resolution =
        importResolutions[rule.id] ?? defaultImportResolution(status)
      return !(
        (status === 'conflict' && resolution === 'keep_existing') ||
        rule.severity === 'high' ||
        rule.severity === 'review'
      )
    })
    .map(({ index }) => index + 1)
    .sort((left, right) => left - right)
  const importCandidateCount = parsedRuleRows.filter(({ rule, status }) => {
    const resolution =
      importResolutions[rule.id] ?? defaultImportResolution(status)
    return !(status === 'conflict' && resolution === 'keep_existing')
  }).length
  const canCommitImport =
    importPhase === 'preview' &&
    !isImportRecognizing &&
    importFiles.length > 0 &&
    importCandidateCount > 0 &&
    importMissingSeverityNumbers.length === 0
  const filteredEnabledCount = filtered.filter((rule) => rule.enabled).length
  const editingRule = editingRuleId
    ? activeRules.find((rule) => rule.id === editingRuleId)
    : undefined

  if (activeTab === 'feedback') {
    return (
      <div className="page-stack rule-management-page">
        <div className="page-toolbar">
          <div className="sub-tabs" data-ann="qc-rules-tabs">
            <button
              className="sub-tab"
              type="button"
              onClick={() => setActiveTab('rules')}
            >
              规则库
            </button>
            <button
              className="sub-tab active"
              type="button"
              onClick={() => {
                setFeedbackRuleFilter('all')
                setFeedbackPage(1)
                setActiveTab('feedback')
              }}
            >
              规则反馈
            </button>
          </div>
        </div>
        <section className="panel rule-feedback-panel">
          <div className="filter-row" data-ann="qc-rules-feedback-filters">
            <div className="search-field">
              <Search size={15} />
              <input
                className="input"
                data-ann="qc-rules-feedback-search"
                placeholder="流水号 / 医生 / 规则内容 / 规则ID"
                value={feedbackSearch}
                onChange={(event) => {
                  setFeedbackSearch(event.target.value)
                  setFeedbackPage(1)
                }}
              />
            </div>
            <select
              className="select"
              data-ann="qc-rules-feedback-rule-filter"
              value={feedbackRuleFilter}
              onChange={(event) => {
                setFeedbackRuleFilter(event.target.value)
                setFeedbackPage(1)
              }}
              aria-label="规则"
            >
              <option value="all">全部规则</option>
              {feedbackRuleOptions.map((option) => (
                <option key={option.ruleCode} value={option.ruleCode}>
                  {option.label}
                </option>
              ))}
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
            <input
              className="input"
              type="date"
              aria-label="反馈开始日期"
              value={feedbackDateFrom}
              onChange={(event) => {
                setFeedbackDateFrom(event.target.value)
                setFeedbackPage(1)
              }}
            />
            <span className="muted-text">至</span>
            <input
              className="input"
              type="date"
              aria-label="反馈结束日期"
              value={feedbackDateTo}
              onChange={(event) => {
                setFeedbackDateTo(event.target.value)
                setFeedbackPage(1)
              }}
            />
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
            <div className="rule-feedback-actions">
              <button
                className={`btn primary sm ${feedbackBatchMode ? 'is-active' : ''}`}
                type="button"
                disabled={!canOperate}
                onClick={() => {
                  setFeedbackBatchMode((current) => !current)
                  setFeedbackSelected([])
                }}
              >
                批量处理
              </button>
              <button
                className="btn"
                data-ann="qc-rules-feedback-export"
                type="button"
                onClick={openFeedbackExport}
              >
                <Download size={14} />
                导出规则反馈报表
              </button>
            </div>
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
              </div>
              <span className="selection-hint">仅可勾选未处理反馈</span>
            </div>
          ) : null}
          <div className="data-table-wrap">
              <table className="data-table" data-ann="qc-rules-feedback-table">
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
                    <th>就诊类型</th>
                    <th>医生</th>
                    <th>科室</th>
                    <th>规则内容</th>
                    <th>等级</th>
                    <th>规则反馈</th>
                    <th>规则ID</th>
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
                        {feedbackVisitType(record.lsh) === 'outpatient'
                          ? '门诊'
                          : '住院'}
                      </td>
                      <td>{record.doctorName}</td>
                      <td>{record.dept}</td>
                      <td
                        className="strong"
                        title={feedbackRule?.dimension ?? record.title}
                        style={{
                          maxWidth: 240,
                          whiteSpace: 'normal',
                          wordBreak: 'break-word',
                        }}
                      >
                        {feedbackRule?.dimension ?? record.title}
                      </td>
                      <td>
                        <span
                          className={`tag ${
                            record.severity === 'high' ? 'red' : 'orange'
                          }`}
                        >
                          {record.severity === 'high' ? '高危' : '需复核'}
                        </span>
                      </td>
                      <td
                        style={{
                          maxWidth: 240,
                          whiteSpace: 'normal',
                          wordBreak: 'break-word',
                        }}
                      >
                        {record.reason}
                      </td>
                      <td>{record.ruleCode}</td>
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
            <label className="form-field full">
              <span>导出格式</span>
              <select className="select" value="csv" onChange={() => undefined}>
                <option value="csv">Excel 数据（CSV）</option>
              </select>
            </label>
            <div
              className={`notice ${
                feedbackExportRows.length === 0 ? 'warning' : ''
              }`}
              style={{ marginTop: 0 }}
            >
              {feedbackExportRows.length === 0
                ? '该筛选条件下无规则反馈，不可导出'
                : `该筛选条件下有 ${feedbackExportRows.length} 条规则反馈`}
            </div>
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
      <div className="page-toolbar">
        <div className="sub-tabs" data-ann="qc-rules-tabs">
          <button
            className="sub-tab active"
            type="button"
            onClick={() => setActiveTab('rules')}
          >
            规则库
          </button>
          <button
            className="sub-tab"
            type="button"
            onClick={() => {
              setFeedbackRuleFilter('all')
              setFeedbackPage(1)
              setActiveTab('feedback')
            }}
          >
            规则反馈
          </button>
        </div>
        <div className="page-toolbar-actions">
          <button
            className="btn"
            data-ann="qc-rules-create"
            type="button"
            disabled={!canOperate}
            title={!canOperate ? '当前角色仅可查看' : undefined}
            onClick={openCreateRule}
          >
            <Plus size={14} />
            新增规则
          </button>
          <button
            className="btn"
            data-ann="qc-rules-import"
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
      <section className="panel rule-library-panel">
        <div className="filter-row" data-ann="qc-rules-filters">
          <div className="search-field">
            <Search size={15} />
            <input
              className="input"
              data-ann="qc-rules-search"
              placeholder="规则ID / 规则内容 / 来源名称"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                setPage(1)
              }}
            />
          </div>
          <select
            className="select"
            value={sourceFilter}
            onChange={(event) => {
              setSourceFilter(event.target.value)
              setPage(1)
            }}
          >
            <option value="all">全部来源类型</option>
            <option value="__unset__">未设置来源</option>
            {Array.from(
              new Set([...sourceCategoryOptions, ...sourceCategories]),
            ).map((sourceCategory) => (
              <option key={sourceCategory} value={sourceCategory}>
                {sourceCategory}
              </option>
            ))}
          </select>
          <select
            className="select"
            value={recordTypeFilter}
            onChange={(event) => {
              const nextRecordType = event.target.value
              setRecordTypeFilter(nextRecordType)
              if (
                moduleFilter !== 'all' &&
                !modulesForRecordType(
                  activeRules,
                  nextRecordType === 'all' ? '' : nextRecordType,
                ).includes(moduleFilter)
              ) {
                setModuleFilter('all')
              }
              setPage(1)
            }}
          >
            <option value="all">全部适用病历类型</option>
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
            <option value="all">全部所属模块</option>
            {filterModuleOptions.map((module) => (
              <option key={module} value={module}>
                {module}
              </option>
            ))}
          </select>
          <select
            className="select"
            value={severityFilter}
            onChange={(event) => {
              setSeverityFilter(
                event.target.value as 'all' | IssueSeverity,
              )
              setPage(1)
            }}
            aria-label="规则等级"
          >
            <option value="all">全部等级</option>
            <option value="high">高危</option>
            <option value="review">需复核</option>
          </select>
          <select
            className="select"
            value={enabledFilter}
            onChange={(event) => {
              setEnabledFilter(event.target.value)
              setPage(1)
            }}
          >
            <option value="all">全部启用状态</option>
            <option value="enabled">已启用</option>
            <option value="disabled">停用</option>
          </select>
          <select
            className="select"
            value={sortBy}
            onChange={(event) => {
              setSortBy(event.target.value as RuleSort)
              setPage(1)
            }}
          >
            <option value="imported_desc">更新时间倒序</option>
            <option value="score_desc">分值从高到低</option>
            <option value="score_asc">分值从低到高</option>
          </select>
          <button
            className="btn sm"
            type="button"
            onClick={() => {
              setSearch('')
              setSourceFilter('all')
              setRecordTypeFilter('all')
              setModuleFilter('all')
              setSeverityFilter('all')
              setEnabledFilter('all')
              setSortBy('imported_desc')
              setPage(1)
            }}
          >
            重置
          </button>
          <div className="rule-list-summary">
            {ruleListPendingScoreRules.length > 0 ? (
              <div className="rule-pending-hint">
                <span>
                  {ruleListPendingScoreRules.length} 条规则待设置分值
                </span>
                <span
                  className="rule-help"
                  tabIndex={0}
                  title="统一设置规则库中所有待设置分值的规则"
                  aria-label="统一设置规则库中所有待设置分值的规则"
                >
                  <CircleHelp size={14} />
                </span>
                <button
                  className="btn sm"
                  data-ann="qc-rules-batch-score"
                  type="button"
                  onClick={openBatchScore}
                >
                  批量设置
                </button>
              </div>
            ) : null}
          </div>
        </div>

        <div className="data-table-wrap">
            <table className="data-table rule-library-table" data-ann="qc-rules-table">
              <thead>
                <tr>
                  <th>规则ID</th>
                  <th>规则内容</th>
                  <th>等级</th>
                  <th>来源类型</th>
                  <th>来源名称</th>
                  <th>所属模块</th>
                  <th>适用病历类型</th>
                  <th>分值/扣分</th>
                  <th>更新时间</th>
                  <th>启用</th>
                  <th>反馈数</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {pagedRules.map((rule) => (
                  <tr key={rule.id}>
                      <td className="strong">{rule.ruleCode}</td>
                      <td className="rule-dimension-cell">
                        <span title={rule.dimension}>{rule.dimension}</span>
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
                      <td>
                        {rule.sourceCategory?.trim() ? (
                          <span className="tag blue">
                            {rule.sourceCategory}
                          </span>
                        ) : (
                          <span className="muted-text">-</span>
                        )}
                      </td>
                      <td
                        className="rule-source-name"
                        title={rule.sourceFile ?? rule.source}
                      >
                        {formatRuleSourceName(
                          rule.sourceFile ?? rule.source,
                          rule.source,
                          rule.ruleCode,
                        )}
                      </td>
                      <td>{rule.module}</td>
                      <td>{rule.recordType}</td>
                      <td>{formatRuleScore(rule)}</td>
                      <td>{rule.updatedAt ?? rule.importedAt ?? '—'}</td>
                      <td>
                        <div className="rule-switch-cell">
                          <RuleSwitch
                            checked={rule.enabled}
                            disabled={
                              !canOperate || !isRuleScoreConfigured(rule)
                            }
                            disabledTitle={
                              !canOperate
                                ? '当前角色仅可查看'
                                : '请先设置分值后再启用'
                            }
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
                          {canOperate && !isRuleScoreConfigured(rule) ? (
                            <span
                              className="rule-help"
                              tabIndex={0}
                              title="请先设置分值后再启用"
                              aria-label="请先设置分值后再启用"
                            >
                              <CircleHelp size={14} />
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td>
                        {(feedbackCountByRule.get(rule.ruleCode) ?? 0) > 0 ? (
                          <button
                            className="link-btn"
                            type="button"
                            onClick={() => {
                              setFeedbackRuleFilter(rule.ruleCode)
                              setFeedbackSearch('')
                              setFeedbackPage(1)
                              setActiveTab('feedback')
                            }}
                          >
                            {feedbackCountByRule.get(rule.ruleCode) ?? 0}
                          </button>
                        ) : (
                          <span
                            aria-disabled="true"
                            style={{ color: 'var(--text-weak)' }}
                          >
                            0
                          </span>
                        )}
                      </td>
                      <td>
                        <div className="rule-row-actions" data-ann="qc-rules-row-actions">
                          <button
                            className="icon-btn"
                            type="button"
                            title="编辑"
                            disabled={!canOperate}
                            onClick={() => startEditRule(rule)}
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            className="icon-btn rule-delete-btn"
                            type="button"
                            title="删除"
                            disabled={!canOperate}
                            onClick={() => setDeletingRule(rule)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                  </tr>
                ))}
              </tbody>
            </table>
        </div>
        <RulePagination
          total={filtered.length}
          enabledCount={filteredEnabledCount}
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
        open={createOpen}
        title="新增规则"
        className="rule-import-modal rule-import-wide"
        onClose={requestCloseCreateRule}
        footer={
          <>
            <button
              className="btn"
              type="button"
              onClick={requestCloseCreateRule}
            >
              取消
            </button>
            <button
              className="btn primary"
              type="button"
              disabled={!createValid}
              onClick={submitCreateRule}
            >
              保存
            </button>
          </>
        }
      >
        <div className="detail-stack">
          <div className="form-grid">
            <label className="form-field full">
              <span>
                规则内容<span className="required-mark">*</span>
              </span>
              <textarea
                className="input"
                rows={4}
                value={createForm.ruleContent}
                onChange={(event) =>
                  setCreateForm((current) => ({
                    ...current,
                    ruleContent: event.target.value,
                    severity:
                      current.severity ??
                      inferRuleSeverity(event.target.value),
                  }))
                }
              />
            </label>
            <label className="form-field">
              <span>
                等级<span className="required-mark">*</span>
              </span>
              <select
                className="select"
                value={createForm.severity ?? ''}
                onChange={(event) =>
                  setCreateForm((current) => ({
                    ...current,
                    severity: event.target.value as IssueSeverity,
                  }))
                }
              >
                <option value="">请选择</option>
                <option value="high">高危</option>
                <option value="review">需复核</option>
              </select>
            </label>
            <div className="form-field full">
              <span>来源类型</span>
              <SourceCategoryField
                value={createForm.sourceCategory}
                options={Array.from(
                  new Set([...sourceCategoryOptions, ...sourceCategories]),
                )}
                onCreate={addSourceCategoryOption}
                onChange={(sourceCategory) =>
                  setCreateForm((current) => ({
                    ...current,
                    sourceCategory,
                  }))
                }
              />
            </div>
            <div className="form-field full">
              <span>规则状态</span>
              <div className="rule-form-status">
                <span className="rule-form-status-label">
                  {createForm.enabled ? '启用' : '停用'}
                </span>
                <RuleSwitch
                  checked={createForm.enabled}
                  label={createForm.enabled ? '停用新规则' : '启用新规则'}
                  onChange={() =>
                    setCreateForm((current) => ({
                      ...current,
                      enabled: !current.enabled,
                    }))
                  }
                />
              </div>
            </div>
            <label className="form-field">
              <span>
                适用病历类型<span className="required-mark">*</span>
              </span>
              <select
                className="select"
                value={createForm.recordType}
                onChange={(event) => {
                  const nextRecordType = event.target.value
                  const allowedModules = nextRecordType
                    ? activeRules
                        .filter((rule) => rule.recordType === nextRecordType)
                        .map((rule) => rule.module)
                    : activeRules.map((rule) => rule.module)
                  setCreateForm((current) => ({
                    ...current,
                    recordType: nextRecordType,
                    module: allowedModules.includes(current.module)
                      ? current.module
                      : '',
                  }))
                }}
              >
                <option value="">请选择</option>
                {createRecordTypeOptions.map((recordType) => (
                  <option key={recordType} value={recordType}>
                    {recordType}
                  </option>
                ))}
              </select>
            </label>
            <label className="form-field">
              <span>
                所属模块<span className="required-mark">*</span>
              </span>
              <select
                className="select"
                value={createForm.module}
                onChange={(event) => {
                  const nextModule = event.target.value
                  const allowedRecordTypes = nextModule
                    ? Array.from(
                        new Set(
                          activeRules
                            .filter((rule) => rule.module === nextModule)
                            .map((rule) => rule.recordType),
                        ),
                      )
                    : recordTypes
                  setCreateForm((current) => ({
                    ...current,
                    module: nextModule,
                    recordType: allowedRecordTypes.includes(current.recordType)
                      ? current.recordType
                      : allowedRecordTypes.length === 1
                        ? allowedRecordTypes[0]
                        : '',
                  }))
                }}
              >
                <option value="">请选择</option>
                {createModuleOptions.map((module) => (
                  <option key={module} value={module}>
                    {module}
                  </option>
                ))}
              </select>
            </label>
            <div className="form-field full">
              <span>
                计分方式
                {createForm.scoreMode === 'unset' ? (
                  <span className="rule-pending-tag">待设置</span>
                ) : null}
              </span>
              <div className="segmented">
                {scoreModeOptions.map((item) => (
                  <button
                    key={item.value}
                    className={
                      createForm.scoreMode === item.value ? 'active' : ''
                    }
                    type="button"
                    onClick={() =>
                      setCreateForm((current) => ({
                        ...current,
                        scoreMode: item.value,
                        scoreValue:
                          item.value === 'fixed' || item.value === 'per_unit'
                            ? current.scoreValue
                            : undefined,
                        scoreUnit:
                          item.value === 'per_unit' ? '次' : undefined,
                      }))
                    }
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
            {createForm.scoreMode === 'fixed' ||
            createForm.scoreMode === 'per_unit' ? (
              <label className="form-field">
                <span>
                  {createForm.scoreMode === 'per_unit'
                    ? '每次扣分（次）'
                    : '扣分值'}
                  <span className="required-mark">*</span>
                </span>
                <input
                  className="input"
                  type="number"
                  min="0.1"
                  step="0.1"
                  value={createForm.scoreValue ?? ''}
                  onChange={(event) =>
                    setCreateForm((current) => ({
                      ...current,
                      scoreValue:
                        event.target.value === ''
                          ? undefined
                          : Number(event.target.value),
                    }))
                  }
                />
              </label>
            ) : null}
          </div>
          {createMatchResult ? (
            <div className="rule-related-existing">
              <ImportMatchBlock
                match={createMatchResult}
                resolution={createResolution}
                onResolutionChange={setCreateResolution}
                showStatusTag
              />
            </div>
          ) : null}
          {createError ? <div className="form-error">{createError}</div> : null}
        </div>
      </Modal>

      <ConfirmDialog
        open={createCancelConfirmOpen}
        title="放弃本次新增"
        confirmText="放弃"
        onCancel={() => setCreateCancelConfirmOpen(false)}
        onConfirm={closeCreateRule}
      >
        本次填写内容和对已有规则的调整尚未保存，放弃后不会生效。
      </ConfirmDialog>

      <Modal
        open={Boolean(editingRule)}
        title="编辑规则"
        className="rule-import-modal rule-import-wide"
        onClose={cancelEditRule}
        footer={
          <>
            <button className="btn" type="button" onClick={cancelEditRule}>
              取消
            </button>
            <button
              className="btn primary"
              type="button"
              disabled={!editValid}
              onClick={submitEditRule}
            >
              保存
            </button>
          </>
        }
      >
        <div className="detail-stack">
          <div className="form-grid">
            <label className="form-field full">
              <span>
                规则内容<span className="required-mark">*</span>
              </span>
              <textarea
                className="input"
                rows={4}
                value={editRuleForm.ruleContent}
                onChange={(event) =>
                  setEditRuleForm((current) => ({
                    ...current,
                    ruleContent: event.target.value,
                  }))
                }
              />
            </label>
            <label className="form-field">
              <span>
                等级<span className="required-mark">*</span>
              </span>
              <select
                className="select"
                value={editRuleForm.severity ?? ''}
                onChange={(event) =>
                  setEditRuleForm((current) => ({
                    ...current,
                    severity: event.target.value as IssueSeverity,
                  }))
                }
              >
                <option value="">请选择</option>
                <option value="high">高危</option>
                <option value="review">需复核</option>
              </select>
            </label>
            <div className="form-field full">
              <span>来源类型</span>
              <SourceCategoryField
                value={editRuleForm.sourceCategory}
                options={Array.from(
                  new Set([...sourceCategoryOptions, ...sourceCategories]),
                )}
                onCreate={addSourceCategoryOption}
                onChange={(sourceCategory) =>
                  setEditRuleForm((current) => ({
                    ...current,
                    sourceCategory,
                  }))
                }
              />
            </div>
            <div className="form-field full">
              <span>规则状态</span>
              <div className="rule-form-status">
                <span className="rule-form-status-label">
                  {editRuleForm.enabled ? '启用' : '停用'}
                </span>
                <RuleSwitch
                  checked={editRuleForm.enabled}
                  disabled={editRuleForm.scoreMode === 'unset'}
                  disabledTitle="请先设置分值后再启用"
                  label={editRuleForm.enabled ? '停用规则' : '启用规则'}
                  onChange={() =>
                    setEditRuleForm((current) => ({
                      ...current,
                      enabled: !current.enabled,
                    }))
                  }
                />
              </div>
            </div>
            <label className="form-field">
              <span>
                适用病历类型<span className="required-mark">*</span>
              </span>
              <select
                className="select"
                value={editRuleForm.recordType}
                onChange={(event) => {
                  const nextRecordType = event.target.value
                  const allowedModules = modulesForRecordType(
                    activeRules,
                    nextRecordType,
                  )
                  setEditRuleForm((current) => ({
                    ...current,
                    recordType: nextRecordType,
                    module: allowedModules.includes(current.module)
                      ? current.module
                      : '',
                  }))
                }}
              >
                <option value="">请选择</option>
                {editRecordTypeOptions.map((recordType) => (
                  <option key={recordType} value={recordType}>
                    {recordType}
                  </option>
                ))}
              </select>
            </label>
            <label className="form-field">
              <span>
                所属模块<span className="required-mark">*</span>
              </span>
              <select
                className="select"
                value={editRuleForm.module}
                onChange={(event) => {
                  const nextModule = event.target.value
                  const allowedRecordTypes = recordTypesForModule(
                    activeRules,
                    nextModule,
                  )
                  setEditRuleForm((current) => ({
                    ...current,
                    module: nextModule,
                    recordType: allowedRecordTypes.includes(
                      current.recordType,
                    )
                      ? current.recordType
                      : allowedRecordTypes.length === 1
                        ? allowedRecordTypes[0]
                        : '',
                  }))
                }}
              >
                <option value="">请选择</option>
                {editModuleOptions.map((module) => (
                  <option key={module} value={module}>
                    {module}
                  </option>
                ))}
              </select>
            </label>
            <div className="form-field full">
              <span>计分方式</span>
              <div className="segmented">
                {editScoreModeOptions.map((item) => (
                  <button
                    key={item.value}
                    className={
                      editRuleForm.scoreMode === item.value ? 'active' : ''
                    }
                    type="button"
                    onClick={() =>
                      setEditRuleForm((current) => ({
                        ...current,
                        scoreMode: item.value,
                        scoreValue:
                          item.value === 'fixed' ||
                          item.value === 'per_unit'
                            ? current.scoreValue
                            : undefined,
                        scoreUnit:
                          item.value === 'per_unit'
                            ? '次'
                            : undefined,
                        enabled:
                          item.value === 'unset' ? false : current.enabled,
                      }))
                    }
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
            {editRuleForm.scoreMode === 'fixed' ||
            editRuleForm.scoreMode === 'per_unit' ? (
              <label className="form-field">
                <span>
                  {editRuleForm.scoreMode === 'per_unit'
                    ? '每次扣分（次）'
                    : '扣分值'}
                </span>
                <input
                  className="input"
                  type="number"
                  min="0.1"
                  step="0.1"
                  value={editRuleForm.scoreValue ?? ''}
                  onChange={(event) =>
                    setEditRuleForm((current) => ({
                      ...current,
                      scoreValue:
                        event.target.value === ''
                          ? undefined
                          : Number(event.target.value),
                    }))
                  }
                />
              </label>
            ) : null}
          </div>
          {editRuleError ? (
            <div className="form-error">{editRuleError}</div>
          ) : null}
        </div>
      </Modal>

      <Modal
        open={batchScoreOpen}
        title="批量设置分值"
        className="rule-score-batch-modal"
        onClose={requestCloseBatchScore}
        footer={
          <>
            <button
              className="btn"
              type="button"
              onClick={requestCloseBatchScore}
            >
              取消
            </button>
            <button
              className="btn primary"
              type="button"
              disabled={!batchScoreValid || batchEnabledCount === 0}
              onClick={applyBatchScore}
            >
              启用（{batchEnabledCount}）
            </button>
          </>
        }
      >
        <div className="detail-stack">
          <div className="rule-batch-scope">
            共 {batchScoreDrafts.length} 条规则待设置分值
          </div>
          <div className="rule-score-batch-list">
            <div className="rule-score-batch-head">
              <span>启用</span>
              <span>规则ID</span>
              <span>规则内容</span>
              <span>所属模块</span>
              <span>适用病历类型</span>
              <span>计分方式</span>
              <span>分值</span>
              <span>单位</span>
            </div>
            {batchScoreDrafts.map((draft) => {
              const rule = activeRules.find(
                (item) => item.id === draft.ruleId,
              )
              if (!rule) return null
              return (
                <div className="rule-score-batch-row" key={draft.ruleId}>
                  <RuleSwitch
                    checked={draft.enabled}
                    label={`${draft.enabled ? '停用' : '启用'}${rule.ruleCode}`}
                    onChange={() =>
                      updateBatchScoreDraft(draft.ruleId, {
                        enabled: !draft.enabled,
                      })
                    }
                  />
                  <span className="rule-score-batch-code">
                    {rule.ruleCode}
                  </span>
                  <span
                    className="rule-score-batch-content"
                    title={rule.dimension}
                  >
                    {rule.dimension}
                  </span>
                  <span>{rule.module}</span>
                  <span>{rule.recordType}</span>
                  <select
                    className="select"
                    value={draft.mode}
                    onChange={(event) => {
                      const mode = event.target.value as Exclude<
                        RuleScoreMode,
                        'unset'
                      >
                      updateBatchScoreDraft(draft.ruleId, {
                        mode,
                        value:
                          mode === 'none'
                            ? undefined
                            : draft.value ?? 1,
                      })
                    }}
                  >
                    {scoreModeOptions.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                  {draft.mode === 'none' ? (
                    <span className="muted-text">—</span>
                  ) : (
                    <input
                      className="input"
                      type="number"
                      min="0.1"
                      step="0.1"
                      value={draft.value ?? ''}
                      onChange={(event) =>
                        updateBatchScoreDraft(draft.ruleId, {
                          value:
                            event.target.value === ''
                              ? undefined
                              : Number(event.target.value),
                        })
                      }
                    />
                  )}
                  {draft.mode === 'per_unit' ? (
                    <span className="muted-text">次</span>
                  ) : (
                    <span className="muted-text">—</span>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={batchScoreCancelOpen}
        title="放弃本次分值设置"
        confirmText="放弃"
        danger
        onCancel={() => setBatchScoreCancelOpen(false)}
        onConfirm={discardBatchScore}
      >
        已修改的分值设置不会保存。
      </ConfirmDialog>

      <ConfirmDialog
        open={deletingRule !== null}
        title="删除规则"
        confirmText="删除"
        danger
        onCancel={() => setDeletingRule(null)}
        onConfirm={submitDeleteRule}
      >
        确定删除“{deletingRule?.dimension ?? ''}”吗？删除后该规则不再参与后续质控，历史质控结果和规则反馈不受影响。
      </ConfirmDialog>

      <Modal
        open={importOpen}
        title="导入规则文件"
        className="rule-import-modal rule-import-wide"
        onClose={requestCloseImport}
        footer={
          <>
            {importPhase === 'preview' &&
            importMissingSeverityNumbers.length > 0 ? (
              <span className="rule-import-missing-hint">
                {importMissingSeverityNumbers
                  .map((number) => `第${number}条需选择等级`)
                  .join('、')}
              </span>
            ) : null}
            <button
              className="btn"
              type="button"
              onClick={
                importPhase === 'uploading'
                  ? cancelUpload
                  : importPhase === 'preview' && isImportRecognizing
                    ? cancelRecognition
                    : requestCloseImport
              }
            >
              {importPhase === 'uploading'
                ? '取消上传'
                : importPhase === 'preview' && isImportRecognizing
                  ? '取消识别'
                  : '取消'}
            </button>
            {importPhase === 'preview' ? (
              <button
                className="btn primary"
                type="button"
                disabled={!canCommitImport}
                onClick={confirmImport}
              >
                {isImportRecognizing
                  ? '识别中'
                  : `确认导入（${importCandidateCount}）`}
              </button>
            ) : (
              <button
                className="btn primary"
                type="button"
                disabled={!canStartRecognition}
                onClick={startRecognition}
              >
                开始识别
              </button>
            )}
          </>
        }
      >
        <div className="detail-stack rule-import">
          {importPhase !== 'preview' ? (
            <>
              {importFiles.length === 0 ? (
                <label className="upload-box rule-pdf-upload">
                  <FileText size={22} />
                  <span>选择或拖入 PDF、DOCX 文件</span>
                  <em>单个文件不超过 50MB；PDF/Word 不超过 200 页</em>
                  <input
                    type="file"
                    accept=".pdf,.docx"
                    onChange={(event) => {
                      addImportFiles(event.target.files)
                      event.target.value = ''
                    }}
                  />
                </label>
              ) : null}
              {importFiles.length > 0 ? (
                <div className="rule-upload-stage">
                  <div className="rule-upload-file-list">
                    {importFiles.map((item) => {
                      const progress =
                        item.uploadStatus === 'uploaded'
                          ? 100
                          : item.uploadProgress
                      const statusLabel =
                        item.uploadStatus === 'failed'
                          ? '上传失败'
                          : item.uploadStatus === 'uploaded'
                            ? '已上传'
                            : item.uploadStatus === 'uploading'
                              ? `上传中 ${progress}%`
                              : '等待上传'
                      return (
                        <div className="rule-upload-file" key={item.id}>
                          <FileText size={15} />
                          <div className="rule-upload-file-meta">
                            <strong title={item.file.name}>
                              {item.file.name}
                            </strong>
                            <span>
                              {formatFileSize(item.file.size)}
                            </span>
                          </div>
                          <div className="rule-upload-file-progress">
                            <div className="rule-upload-file-state">
                              <span
                                className={`rule-file-status ${item.uploadStatus}`}
                              >
                                {statusLabel}
                              </span>
                              {item.uploadStatus === 'failed' ? (
                                <span className="rule-file-reason">
                                  {item.error ?? '上传失败'}
                                </span>
                              ) : null}
                            </div>
                          </div>
                          {item.uploadStatus === 'failed' ? (
                            <button
                              className="btn sm"
                              type="button"
                              onClick={() => retryUploadFile(item.id)}
                            >
                              重试
                            </button>
                          ) : null}
                          {item.recognitionStatus === 'failed' ? (
                            <button
                              className="btn sm"
                              type="button"
                              onClick={() => retryRecognitionFile(item.id)}
                            >
                              重试识别
                            </button>
                          ) : null}
                        </div>
                      )
                    })}
                  </div>
                </div>
              ) : null}
            </>
          ) : null}

          {importPhase === 'preview' ? (
            <>
              <div className="rule-recognition-file-list">
                {importFiles.map((item) => {
                  const failedUpload = item.uploadStatus === 'failed'
                  const failedRecognition =
                    item.recognitionStatus === 'failed'
                  const status = failedUpload
                    ? 'failed'
                    : failedRecognition
                      ? 'failed'
                      : item.recognitionStatus === 'recognized'
                        ? 'recognized'
                        : item.recognitionStatus === 'recognizing'
                          ? 'recognizing'
                          : 'pending'
                  const statusLabel = failedUpload
                    ? '上传失败'
                    : failedRecognition
                      ? '识别失败'
                      : item.recognitionStatus === 'recognized'
                        ? '识别完成'
                        : item.recognitionStatus === 'recognizing'
                          ? '识别中'
                          : '未识别'
                  return (
                    <div className="rule-recognition-file" key={item.id}>
                      <div className="rule-recognition-file-main">
                        <FileText size={16} />
                        <strong title={item.file.name}>
                          {formatImportFileName(item.file.name)}
                        </strong>
                        <span className="rule-recognition-file-size">
                          {formatFileSize(item.file.size)}
                        </span>
                        <span className={`rule-file-status ${status}`}>
                          {isImportRecognizing && status === 'recognizing' ? (
                            <LoaderCircle className="spin-icon" size={12} />
                          ) : status === 'recognized' ? (
                            <CheckCircle2 size={12} />
                          ) : null}
                          {statusLabel}
                        </span>
                        {failedUpload || failedRecognition ? (
                          <span className="rule-file-reason">
                            {item.error ??
                              (failedUpload ? '上传失败' : '未识别到有效规则')}
                          </span>
                        ) : null}
                        {failedRecognition ? (
                          <button
                            className="btn sm"
                            type="button"
                            onClick={() => retryRecognitionFile(item.id)}
                          >
                            重新识别
                          </button>
                        ) : null}
                      </div>
                      <div className="rule-recognition-file-meta">
                        <div className="rule-recognition-file-source">
                          <span>来源类型</span>
                          <SourceCategoryField
                            value={item.sourceCategory}
                            options={Array.from(
                              new Set([
                                ...sourceCategoryOptions,
                                ...sourceCategories,
                              ]),
                            )}
                            onCreate={addSourceCategoryOption}
                            onChange={(sourceCategory) =>
                              updateImportFileSourceCategory(
                                item.id,
                                sourceCategory,
                              )
                            }
                          />
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
              <div className="rule-preview-header">
                <strong>规则核对</strong>
                <em>{`${parsedRules.length} 条规则`}</em>
              </div>
              {parsedRules.length === 0 ? (
                <div className="notice">
                  {isImportRecognizing
                    ? '正在识别，识别成功的规则会显示在这里。'
                    : '没有可导入的识别结果；可重新识别失败文件或直接取消。'}
                </div>
              ) : null}
              <div className="rule-preview-list">
                {parsedRuleRows.map(({ rule, index, match, status }) => {
                  const scoreResolution = resolveRuleScore(rule)
                  const editScoreMode =
                    scoreResolution.mode === 'unset'
                      ? 'fixed'
                      : scoreResolution.mode
                  const resolution =
                    importResolutions[rule.id] ??
                    defaultImportResolution(status)
                  const isSkippedByResolution =
                    status === 'conflict' && resolution === 'keep_existing'
                  return (
                    <div
                      className={`rule-preview-item ${status}${isSkippedByResolution ? ' is-skipped' : ''}`}
                      key={rule.id}
                    >
                      <div className="rule-preview-original">
                        <div className="rule-preview-title">
                          <span className="rule-preview-index">
                            {index + 1}
                          </span>
                          <span className={`rule-status-tag ${status}`}>
                            {status === 'duplicate'
                              ? '重复'
                              : status === 'conflict'
                                ? '冲突'
                                : '新增'}
                          </span>
                          <strong>
                            {rule.dimension || '未识别规则内容'}
                          </strong>
                        </div>
                        <div className="rule-preview-actions">
                          <span className="rule-switch-state">
                            {rule.enabled ? '启用' : '停用'}
                          </span>
                          <RuleSwitch
                            checked={rule.enabled}
                            disabled={
                              isSkippedByResolution ||
                              !previewRequiredComplete(rule) ||
                              !isRuleScoreConfigured(rule)
                            }
                            disabledTitle={
                              isSkippedByResolution
                                ? '已选择保留已有规则，本条不导入'
                                : !previewRequiredComplete(rule)
                                ? '请先补全规则信息'
                                : '请先设置分值后再启用'
                            }
                            label={`${rule.enabled ? '停用' : '启用'}第 ${index + 1} 条规则`}
                            onChange={() =>
                              updateParsedRuleEnabled(index, !rule.enabled)
                            }
                          />
                          {editingIndex === index ? (
                            <>
                              <button
                                className="btn sm"
                                type="button"
                                onClick={() => setEditingIndex(null)}
                              >
                                取消
                              </button>
                              <button
                                className="btn primary sm"
                                type="button"
                                onClick={() => setEditingIndex(null)}
                              >
                                保存
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                className="btn sm"
                                type="button"
                                disabled={isSkippedByResolution}
                                onClick={() => setEditingIndex(index)}
                              >
                                <Pencil size={12} />
                                编辑
                              </button>
                              {status !== 'conflict' ? (
                                <button
                                  className="btn sm rule-preview-delete"
                                  type="button"
                                  onClick={() => setDeleteIndex(index)}
                                >
                                  <Trash2 size={12} />
                                  删除
                                </button>
                              ) : null}
                            </>
                          )}
                        </div>
                      </div>
                      {editingIndex === index ? (
                        <div className="rule-preview-edit-grid">
                          <label className="full">
                            <span>规则内容</span>
                            <textarea
                              className="input"
                              rows={2}
                              value={rule.dimension}
                              onChange={(event) =>
                                updateParsedRule(
                                  index,
                                  'dimension',
                                  event.target.value,
                                )
                              }
                            />
                          </label>
                          <label>
                            <span>等级</span>
                            <select
                              className="select"
                              value={rule.severity ?? ''}
                              onChange={(event) =>
                                updateParsedRuleSeverity(
                                  index,
                                  event.target.value as IssueSeverity,
                                )
                              }
                            >
                              <option value="">未识别</option>
                              <option value="high">高危</option>
                              <option value="review">需复核</option>
                            </select>
                            {rule.severity !== 'high' &&
                            rule.severity !== 'review' ? (
                              <small className="rule-preview-field-error">
                                需选择等级
                              </small>
                            ) : null}
                          </label>
                          <label>
                            <span>规则ID</span>
                            <input
                              className="input"
                              value={rule.ruleCode}
                              onChange={(event) =>
                                updateParsedRule(
                                  index,
                                  'ruleCode',
                                  event.target.value,
                                )
                              }
                            />
                          </label>
                          <label>
                            <span>所属模块</span>
                            <select
                              className="select"
                              value={rule.module}
                              onChange={(event) =>
                                updateParsedRule(
                                  index,
                                  'module',
                                  event.target.value,
                                )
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
                          <label>
                            <span>适用病历类型</span>
                            <select
                              className="select"
                              value={rule.recordType}
                              onChange={(event) =>
                                updateParsedRule(
                                  index,
                                  'recordType',
                                  event.target.value,
                                )
                              }
                            >
                              {withCurrentValue(
                                recordTypes,
                                rule.recordType,
                              ).map((recordType) => (
                                <option key={recordType} value={recordType}>
                                  {recordType}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label>
                            <span>计分方式</span>
                            <select
                              className="select"
                              value={editScoreMode}
                              onChange={(event) =>
                                updateParsedRuleScore(
                                  index,
                                  event.target.value as Exclude<
                                    RuleScoreMode,
                                    'unset'
                                  >,
                                  rule.scoreValue ?? 1,
                                )
                              }
                            >
                              <option value="fixed">固定扣分</option>
                              <option value="per_unit">按出现次数扣分</option>
                              <option value="none">不计分</option>
                            </select>
                          </label>
                          {editScoreMode !== 'none' ? (
                            <label>
                              <span>
                                {editScoreMode === 'per_unit'
                                  ? '每次扣分（次）'
                                  : '扣分值'}
                              </span>
                              <input
                                className="input"
                                type="number"
                                min="0.1"
                                step="0.1"
                                value={rule.scoreValue ?? ''}
                                onChange={(event) =>
                                  updateParsedRuleScore(
                                    index,
                                    editScoreMode,
                                    event.target.value === ''
                                      ? undefined
                                      : Number(event.target.value),
                                  )
                                }
                              />
                            </label>
                          ) : null}
                        </div>
                      ) : (
                        <div className="rule-preview-fields">
                          <div>
                            <em>规则ID</em>
                            <span>{rule.ruleCode || '未识别'}</span>
                          </div>
                          <div>
                            <em>等级</em>
                            <span>
                              {rule.severity === 'high'
                                ? '高危'
                                : rule.severity === 'review'
                                  ? '需复核'
                                  : '未识别'}
                            </span>
                            {rule.severity !== 'high' &&
                            rule.severity !== 'review' ? (
                              <small className="rule-preview-field-error">
                                需选择等级
                              </small>
                            ) : null}
                          </div>
                          <div>
                            <em>所属模块</em>
                            <span>{rule.module || '未识别'}</span>
                          </div>
                          <div>
                            <em>适用病历类型</em>
                            <span>{rule.recordType || '未识别'}</span>
                          </div>
                          <div>
                            <em>分值/扣分</em>
                            <span>{formatRuleScore(rule)}</span>
                          </div>
                        </div>
                      )}
                      {match.status !== 'new' && match.rules.length > 0 ? (
                        <div className="rule-related-existing">
                          <ImportMatchBlock
                            match={match}
                            resolution={resolution}
                            onResolutionChange={(nextResolution) => {
                              if (nextResolution === 'keep_existing') {
                                setEditingIndex(null)
                              }
                              setImportResolutions((current) => ({
                                ...current,
                                [rule.id]: nextResolution,
                              }))
                            }}
                          />
                        </div>
                      ) : null}
                    </div>
                  )
                })}
              </div>
            </>
          ) : null}

          {parseError ? (
            <div className="form-error">{parseError}</div>
          ) : null}
        </div>
      </Modal>

      <ConfirmDialog
        open={importCancelConfirmOpen}
        title="取消本次导入"
        confirmText="取消导入"
        danger
        onCancel={() => setImportCancelConfirmOpen(false)}
        onConfirm={closeImport}
      >
        {importCancelHint()}
      </ConfirmDialog>

      <ConfirmDialog
        open={deleteIndex !== null}
        title="删除该条识别结果"
        confirmText="删除"
        danger
        onCancel={() => setDeleteIndex(null)}
        onConfirm={() => {
          if (deleteIndex != null) removeParsedRule(deleteIndex)
          setDeleteIndex(null)
        }}
      >
        确定删除该条识别结果吗？规则库中的已有规则不受影响。
      </ConfirmDialog>
    </div>
  )
}

