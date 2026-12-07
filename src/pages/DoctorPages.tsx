import {
  AlertCircle,
  ArrowLeft,
  AudioLines,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileText,
  FilePlus2,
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
  Trash2,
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
import { useEffect, useMemo, useState } from 'react'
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
import { dataService } from '../services/dataService'
import type {
  DocumentField,
  DocumentNode,
  PatientVisit,
  QcEvidence,
  QcIssue,
  QcTask,
  RectificationMessage,
  TemplateItem,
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

function buildGeneratedDraft(doc: DocumentNode, patient: PatientVisit | null): DocumentField[] {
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
    const source =
      field.key === 'past_history' || field.key === 'allergy_history'
        ? '历史资料'
        : field.key === 'lab_review'
          ? '检查结果'
          : field.key === 'prescription'
            ? '医嘱'
            : '本次病历'
    return {
      ...field,
      value,
      source,
      sources: [
        {
          id: `ai-source-${doc.id}-${field.key}`,
          directory:
            source === '历史资料'
              ? '历史病历'
              : source === '检查结果'
                ? '检查检验'
                : source === '医嘱'
                  ? '医嘱'
                  : '本次病历',
          relation:
            source === '历史资料'
              ? '历史文书'
              : source === '检查结果'
                ? '检查报告'
                : source === '医嘱'
                  ? '医嘱'
                  : '当前文书',
          sourceName:
            source === '历史资料'
              ? '既往住院记录'
              : source === '检查结果'
                ? '胸部 CT 报告'
                : source === '医嘱'
                  ? '中药医嘱'
                  : doc.name,
          sourcePath: field.label,
          quoteText: value,
          status: 'available',
        },
      ],
    }
  })
}

function issueSourceLabel(issue: QcIssue): DocumentField['source'] {
  if (issue.evidence.some((item) => item.relation === '检验报告')) return '检验结果'
  if (issue.evidence.some((item) => item.relation === '检查报告')) return '检查结果'
  if (issue.evidence.some((item) => item.directory === '检查检验')) return '检查结果'
  if (issue.evidence.some((item) => item.directory === '历史病历')) return '历史资料'
  if (issue.evidence.some((item) => item.directory === '医嘱')) return '医嘱'
  if (issue.evidence.some((item) => item.directory === '病案首页')) return '病案首页'
  return '本次病历'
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

function evidenceCategory(source: {
  directory: string
  relation: string
  type?: string
}): EvidenceCategory {
  if (source.relation === '检验报告' || source.type?.includes('检验')) return '检验结果'
  if (
    source.relation === '检查报告' ||
    source.relation === '病理报告' ||
    source.type?.includes('检查') ||
    source.type?.includes('病理')
  ) {
    return '检查结果'
  }
  if (source.directory === '历史病历') return '历史资料'
  if (source.directory === '医嘱' || source.relation === '医嘱') return '医嘱'
  if (source.directory === '病案首页') return '病案首页'
  if (source.directory === '规则依据') return '规则依据'
  return '本次病历'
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

export function DoctorPatientsPage() {
  const { session } = useAuth()
  const { push } = useToast()
  const navigate = useNavigate()
  const [patients, setPatients] = useState<PatientVisit[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [submitStatus, setSubmitStatus] = useState('all')
  const [archiveStatus, setArchiveStatus] = useState('all')
  const [qcStatus, setQcStatus] = useState('all')
  const [rowSelection, setRowSelection] = useState({})
  const [pagination, setPagination] = useState(() => ({
    pageIndex: 0,
    pageSize: defaultPatientPageSize(),
  }))
  const [batchOpen, setBatchOpen] = useState(false)
  const [unlockTarget, setUnlockTarget] = useState<PatientVisit | null>(null)
  const [unlockReason, setUnlockReason] = useState('')
  const [unlockConfirm, setUnlockConfirm] = useState<PatientVisit | null>(null)
  const doctorColumnLabel = session?.user.visitScope === 'outpatient' ? '接诊医师' : '经治医师'
  const visitTimeLabel = session?.user.visitScope === 'outpatient' ? '就诊时间' : '入院时间'

  const load = () => {
    setLoading(true)
    setError('')
    dataService
      .listPatients()
      .then(setPatients)
      .catch((reason) => setError(reason instanceof Error ? reason.message : '加载失败'))
      .finally(() => setLoading(false))
  }

  useEffect(load, [])
  useEffect(() => {
    setPagination((current) =>
      current.pageIndex === 0 ? current : { ...current, pageIndex: 0 },
    )
  }, [search, submitStatus, archiveStatus, qcStatus])

  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    return patients.filter((patient) => {
      const matchesKeyword =
        !keyword ||
        patient.name.toLowerCase().includes(keyword) ||
        patient.lsh.toLowerCase().includes(keyword) ||
        patient.admissionNo?.toLowerCase().includes(keyword)
      return (
        matchesKeyword &&
        (submitStatus === 'all' || patient.submitStatus === submitStatus) &&
        (archiveStatus === 'all' || patient.archiveStatus === archiveStatus) &&
        (qcStatus === 'all' || patient.qcStatus === qcStatus)
      )
    })
  }, [patients, search, submitStatus, archiveStatus, qcStatus])

  const columnHelper = createColumnHelper<PatientVisit>()
  const columns = useMemo(
    () => [
      columnHelper.display({
        id: 'select',
        header: ({ table }) => (
          <input
            type="checkbox"
            aria-label="选择全部"
            checked={table.getIsAllPageRowsSelected()}
            disabled={filtered.length === 0}
            onChange={table.getToggleAllPageRowsSelectedHandler()}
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
      columnHelper.accessor('submitStatus', {
        header: '提交状态',
        cell: (info) => (
          <StatusTag value={info.getValue() === 'submitted' ? '已提交' : '未提交'} />
        ),
      }),
      columnHelper.accessor('archiveStatus', {
        header: '归档状态',
        cell: (info) => (
          <StatusTag value={info.getValue() === 'archived' ? '已归档' : '待归档'} />
        ),
      }),
      columnHelper.accessor('qcStatus', {
        header: '质控状态',
        cell: (info) => {
          const labels: Record<PatientVisit['qcStatus'], string> = {
            not_run: '未质控',
            running: '质控中',
            done: '已质控',
            failed: '质控失败',
            cancelled: '已取消',
          }
          return <StatusTag value={labels[info.getValue()]} />
        },
      }),
      columnHelper.accessor('score', {
        header: 'AI质控得分',
        cell: (info) => (info.getValue() ?? '-'),
      }),
      columnHelper.accessor('highCount', {
        header: '高危问题',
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
            row.original.archiveStatus !== 'archived' &&
            ['已提交待质控', '待处理', '待归档'].includes(row.original.processStatus)
          return (
            <div className="row-actions">
              <button
                className="btn sm"
                type="button"
                onClick={() => navigate(`/doctor/records/${row.original.lsh}`)}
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
    [columnHelper, doctorColumnLabel, navigate, visitTimeLabel],
  )

  const table = useReactTable({
    data: filtered,
    columns,
    state: { rowSelection, pagination },
    enableRowSelection: (row) => row.original.archiveStatus !== 'archived',
    onRowSelectionChange: setRowSelection,
    onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  })

  const selected = table.getSelectedRowModel().rows

  return (
    <div className="page-stack patient-list-page">
      <PageHeading
        title="患者列表"
        description={`${session?.user.deptName ?? ''} · 本人负责${
          session?.user.visitScope === 'outpatient' ? '门诊' : '住院'
        }患者`}
        actions={
          <button
            className="btn primary"
            type="button"
            disabled={selected.length === 0}
            onClick={() => setBatchOpen(true)}
          >
            <Sparkles size={14} />
            批量AI质控{selected.length > 0 ? `（${selected.length}）` : ''}
          </button>
        }
      />

      <section className="panel patient-list-panel">
        <div className="filter-row">
          <div className="search-field">
            <Search size={15} />
            <input
              className="input"
              placeholder="患者姓名 / 流水号 / 住院号"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <select
            className="select"
            value={submitStatus}
            onChange={(event) => setSubmitStatus(event.target.value)}
          >
            <option value="all">全部提交状态</option>
            <option value="unsubmitted">未提交</option>
            <option value="submitted">已提交</option>
          </select>
          <select
            className="select"
            value={archiveStatus}
            onChange={(event) => setArchiveStatus(event.target.value)}
          >
            <option value="all">全部归档状态</option>
            <option value="pending">待归档</option>
            <option value="archived">已归档</option>
          </select>
          <select
            className="select"
            value={qcStatus}
            onChange={(event) => setQcStatus(event.target.value)}
          >
            <option value="all">全部质控状态</option>
            <option value="not_run">未质控</option>
            <option value="running">质控中</option>
            <option value="done">已质控</option>
            <option value="cancelled">已取消</option>
            <option value="failed">质控失败</option>
          </select>
          <button
            className="btn"
            type="button"
            onClick={() => {
              setSearch('')
              setSubmitStatus('all')
              setArchiveStatus('all')
              setQcStatus('all')
            }}
          >
            重置
          </button>
        </div>

        {loading ? (
          <LoadingState label="正在加载患者列表" />
        ) : error ? (
          <ErrorState description={error} onRetry={load} />
        ) : filtered.length === 0 ? (
          <EmptyState title="暂无符合条件的患者" description="调整筛选条件后重试。" />
        ) : (
          <>
            <div className="data-table-wrap">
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
                  {Array.from({ length: table.getPageCount() }, (_, index) => (
                    <button
                      key={index}
                      className={`page-number ${
                        table.getState().pagination.pageIndex === index ? 'active' : ''
                      }`}
                      type="button"
                      aria-label={`第${index + 1}页`}
                      aria-current={
                        table.getState().pagination.pageIndex === index ? 'page' : undefined
                      }
                      onClick={() => table.setPageIndex(index)}
                    >
                      {index + 1}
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

      <ConfirmDialog
        open={batchOpen}
        title="发起批量AI质控"
        confirmText="开始质控"
        onCancel={() => setBatchOpen(false)}
        onConfirm={() => {
          setBatchOpen(false)
          push(`已为 ${selected.length} 份病历创建质控任务`)
          setRowSelection({})
        }}
      >
        已选择 {selected.length} 份未归档病历，将逐份刷新本次就诊数据并创建质控任务。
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
                placeholder="请填写需要继续修改的内容"
                onChange={(event) => setUnlockReason(event.target.value)}
              />
            </label>
            <div className="notice warning">
              <LockOpen size={15} />
              <span>解锁只改变提交状态：退回编辑中/未提交；已完成质控得分、问题结果和审计记录保持不变。</span>
            </div>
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
              <span>影响范围</span>
              <strong>退回编辑中/未提交，从管理端已提交列表移除；质控得分和问题结果保持不变，本次操作留痕。</strong>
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
  const sourceLabels = Array.from(
    new Set([
      ...(field.source ? [field.source] : []),
      ...(field.sources ?? []).map((source) => evidenceCategory(source)),
    ]),
  )
  return (
    <div
      className={`field-row ${highlight ? `field-highlight ${highlight}` : ''}`}
      data-field-key={field.key}
    >
      <label>
        {field.label}
        {sourceLabels.map((label) =>
          onSourceClick ? (
            <button
              key={label}
              type="button"
              className="tag blue field-source-tag"
              title="查看字段依据"
              onClick={onSourceClick}
            >
              {label}
            </button>
          ) : (
            <span key={label} className="tag blue" style={{ marginLeft: 6, height: 18 }}>
              {label}
            </span>
          ),
        )}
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
  const { push } = useToast()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [patient, setPatient] = useState<PatientVisit | null>(null)
  const [documents, setDocuments] = useState<DocumentNode[]>([])
  const [issues, setIssues] = useState<QcIssue[]>([])
  const [selectedDocId, setSelectedDocId] = useState('')
  const [assistTab, setAssistTab] = useState<'qc' | 'rectification' | 'voice'>(
    searchParams.get('panel') === 'rectification' ? 'rectification' : 'qc',
  )
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [qcRunState, setQcRunState] = useState<'idle' | 'running' | 'done' | 'failed'>(
    'idle',
  )
  const [qcScore, setQcScore] = useState<number | null>(null)
  const [latestQcAt, setLatestQcAt] = useState('')
  const [issueFilter, setIssueFilter] = useState<'all' | 'high' | 'review'>('all')
  const [evidenceIssue, setEvidenceIssue] = useState<QcIssue | null>(null)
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
  const [voiceSegments, setVoiceSegments] = useState<string[]>([])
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
  const [signConfirmed, setSignConfirmed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [conflictOpen, setConflictOpen] = useState(false)
  const [templates, setTemplates] = useState<TemplateItem[]>([])
  const [addDocOpen, setAddDocOpen] = useState(false)
  const [addDocTemplateId, setAddDocTemplateId] = useState('')
  const [addDocName, setAddDocName] = useState('')
  const [addDocModule, setAddDocModule] = useState('病程记录')
  const [issueAction, setIssueAction] = useState<{
    issue: QcIssue
    mode: 'modify' | 'appeal'
  } | null>(null)
  const [issueActionNote, setIssueActionNote] = useState('')
  const [rectificationActions, setRectificationActions] = useState<
    Record<string, 'fixed' | 'appealed'>
  >({})
  const [rectificationNote, setRectificationNote] = useState('')
  const [rectificationSignOpen, setRectificationSignOpen] = useState(false)
  const [rectificationSignConfirmed, setRectificationSignConfirmed] = useState(false)
  const [submittingRound, setSubmittingRound] = useState(false)
  const [deleteDocTarget, setDeleteDocTarget] = useState<DocumentNode | null>(null)

  const load = () => {
    setLoading(true)
    setError('')
    Promise.all([dataService.getPatient(lsh), dataService.getDocuments(lsh), dataService.getIssues(lsh)])
      .then(([nextPatient, nextDocuments, nextIssues]) => {
        setPatient(nextPatient)
        setDocuments(nextDocuments)
        setIssues(nextIssues)
        setQcRunState(
          nextPatient.qcStatus === 'done'
            ? 'done'
            : nextPatient.qcStatus === 'running'
              ? 'running'
              : nextPatient.qcStatus === 'failed'
                ? 'failed'
                : 'idle',
        )
        setQcScore(nextPatient.score ?? null)
        setLatestQcAt(clockText(nextPatient.latestQcTime))
        setSelectedDocId((current) => current || nextDocuments[0]?.id || '')
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : '加载失败'))
      .finally(() => setLoading(false))
    dataService.listMessages().then(setMessages).catch(() => undefined)
    dataService.listTemplates().then(setTemplates).catch(() => undefined)
  }

  useEffect(load, [lsh])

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
          ? [...current, segments[current.length]]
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
              transcript: voiceSegments.join(''),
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
  const processedCount = issues.filter(
    (issue) => issue.status === 'fixed' || issue.status === 'false_positive',
  ).length
  const patientRounds = messages
    .filter((message) => message.lsh === lsh)
    .sort((a, b) => b.feedbackTime.localeCompare(a.feedbackTime))
  const relatedRound = patientRounds[0]
  const roundIssues = relatedRound
    ? [...issues.filter((issue) => issue.roundId === relatedRound.roundId)].sort((a, b) => {
        const severityOrder = Number(b.severity === 'high') - Number(a.severity === 'high')
        if (severityOrder !== 0) return severityOrder
        return (documentOrder.get(a.docId) ?? 0) - (documentOrder.get(b.docId) ?? 0)
      })
    : []
  const canAiGenerate = Boolean(
    selectedDoc?.editable &&
      selectedDoc.nodeType === 'clinical_document' &&
      patient?.archiveStatus !== 'archived',
  )
  const editing = Boolean(
    selectedDoc?.editable &&
      patient?.archiveStatus !== 'archived' &&
      (patient?.submitStatus === 'unsubmitted' || relatedRound?.status === '待整改'),
  )
  const voiceSupported =
    patient?.visitType === 'outpatient' &&
    ['门诊初诊记录', '门诊复诊记录', '急诊记录', '门急诊记录'].includes(selectedDoc?.name ?? '')
  const qcRunning = qcRunState === 'running'

  const runQualityControl = async () => {
    setQcRunState('running')
    push('AI质控任务已开始')
    try {
      const result = await dataService.runQc(lsh)
      setIssues(result.issues)
      setQcScore(result.score)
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
      push(result.issues.length === 0 ? '本次质控无待处理问题' : 'AI质控已完成')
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
      setAiDraft(buildGeneratedDraft(selectedDoc, patient))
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

  const openAddDocument = () => {
    const first = templates[0]
    setAddDocTemplateId(first?.id ?? '')
    setAddDocName(first?.name ?? '新增文书')
    setAddDocModule(first?.module ?? selectedDoc?.module ?? '病程记录')
    setAddDocOpen(true)
  }

  const openFalsePositive = (issue: QcIssue) => {
    setFalsePositiveIssue(issue)
    setFalsePositiveReason('')
  }

  const openFieldSources = (field: DocumentField) => {
    if (!selectedDoc || !patient) return
    const sources = field.sources?.length
      ? field.sources
      : [
          {
            id: `field-source-${selectedDoc.id}-${field.key}`,
            directory: '本次病历' as const,
            relation: '当前文书' as const,
            sourceName: selectedDoc.name,
            sourcePath: field.label,
            quoteText: field.value,
            status: 'available' as const,
          },
        ]
    setEvidenceIssue({
      id: `field-evidence-${selectedDoc.id}-${field.key}`,
      lsh,
      docId: selectedDoc.id,
      docName: selectedDoc.name,
      severity: 'review',
      issueType: '逻辑一致性',
      title: `${field.label}来源`,
      location: `${selectedDoc.name}—${field.label}`,
      original: field.value,
      suggestion: '',
      aiExplanation: '展示该字段写入时引用的来源资料。',
      ruleBasis: 'AI生成或规则开放的一键修改内容保留来源引用。',
      evidenceStatus: 'available',
      evidence: sources.map((source) => ({
        id: source.id,
        directory: source.directory,
        relation: source.relation,
        type: source.sourceName,
        sourceName: source.sourceName,
        sourcePath: source.sourcePath,
        text: source.quoteText,
        status: source.status,
      })),
      modifiable: false,
      ruleCode: 'SOURCE-TRACE',
      status: 'open',
    })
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
                status: 'false_positive',
                falsePositiveReason: falsePositiveReason.trim(),
              }
            : item,
        ),
      )
      setFalsePositiveIssue(null)
      setFalsePositiveReason('')
      push('误报已反馈')
    } catch (reason) {
      push(reason instanceof Error ? reason.message : '误报反馈失败，请重试')
    }
  }

  const startVoiceRecording = () => {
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
    setVoiceState('recognizing')
    await new Promise((resolve) => window.setTimeout(resolve, 900))
    const transcript = voiceSegments.join('')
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
      selected: index < 3,
    }))
    setVoiceFields(next)
    setVoiceState('review')
  }

  const applyVoiceFields = () => {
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

  const deleteCustomDocument = () => {
    if (!deleteDocTarget) return
    setDocuments((current) => current.filter((doc) => doc.id !== deleteDocTarget.id))
    if (selectedDocId === deleteDocTarget.id) {
      const next = documents.find((doc) => doc.id !== deleteDocTarget.id)
      setSelectedDocId(next?.id ?? '')
    }
    setDeleteDocTarget(null)
    push('新增文书已删除')
  }

  const createDocument = () => {
    if (!addDocName.trim()) {
      push('请填写文书名称')
      return
    }
    const template = templates.find((item) => item.id === addDocTemplateId)
    const now = Date.now()
    const nextDoc: DocumentNode = {
      id: `${lsh}-doc-custom-${now}`,
      lsh,
      group: '本次病历',
      module: addDocModule,
      name: addDocName.trim(),
      nodeType: 'clinical_document',
      editable: true,
      addable: true,
      requiresWriteback: true,
      displayMode: 'editable',
      fields: (template?.fields ?? []).map((field) => ({ ...field })),
    }
    setDocuments((current) => [...current, nextDoc])
    setSelectedDocId(nextDoc.id)
    setDirty(true)
    setAddDocOpen(false)
    push('文书已新增，可继续编辑')
  }

  if (loading) return <LoadingState label="正在加载病历" />
  if (error || !patient) return <ErrorState description={error} onRetry={load} />

  return (
    <div className="page-stack">
      <PageHeading
        title="病历质控详情"
        actions={
          <button className="btn" type="button" onClick={() => navigate('/doctor/patients')}>
            <ArrowLeft size={14} />
            返回患者列表
          </button>
        }
      />

      <div className="record-layout">
        <section className="record-panel">
          <div className="record-context">
            <div className="patient-title">
              <h2>{patient.name}</h2>
              <StatusTag value={patient.processStatus} />
            </div>
            <div className="patient-meta">
              <span>{patient.lsh}</span>
              <span>
                {patient.sex} · {patient.age}岁
              </span>
              <span>{patient.dept}</span>
              {patient.bedNo ? <span>{patient.bedNo}</span> : null}
            </div>
          </div>
          <div className="record-main" style={{ display: 'block' }}>
            <div className="doc-tree" style={{ borderRight: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '2px 6px 8px' }}>
                <strong style={{ fontSize: 12 }}>文书目录</strong>
                <button
                  className="btn sm"
                  type="button"
                  style={{ marginLeft: 'auto' }}
                  disabled={!selectedDoc?.addable || !editing}
                  title={
                    !editing
                      ? '当前文书不可编辑'
                      : !selectedDoc?.addable
                        ? '当前文书不支持新增'
                        : undefined
                  }
                  onClick={openAddDocument}
                >
                  <FilePlus2 size={13} />
                  新增文书
                </button>
              </div>
              {(['本次病历', '检查检验', '历史病历', '病案首页'] as const).map((group) => {
                const groupDocs = documents.filter((doc) => doc.group === group)
                if (groupDocs.length === 0) return null
                return (
                  <div className="tree-group" key={group}>
                    <div className="tree-group-label">{group}</div>
                    {groupDocs.map((doc) => (
                      <div
                        key={doc.id}
                        className={`tree-node-row ${doc.id === selectedDocId ? 'active' : ''}`}
                      >
                        <button
                          type="button"
                          className={`tree-node ${doc.id === selectedDocId ? 'active' : ''}`}
                          onClick={() => {
                            setSelectedDocId(doc.id)
                            if (assistTab === 'voice') setAssistTab('qc')
                          }}
                        >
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
                        {doc.id.includes('doc-custom') ? (
                          <button
                            className="tree-delete"
                            type="button"
                            title={`删除${doc.name}`}
                            aria-label={`删除${doc.name}`}
                            onClick={() => setDeleteDocTarget(doc)}
                          >
                            <Trash2 size={12} />
                          </button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        <section className="record-panel">
          <div className="record-context">
            <div className="record-context-main">
              <div className="patient-title">
                <h2>{selectedDoc?.name ?? '文书'}</h2>
                <span className="tag blue">
                  {selectedDoc?.displayMode === 'readonly' ? '只读' : editing ? '编辑中' : '查看'}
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
                <button
                  className="btn sm"
                  type="button"
                  disabled={!editing || !canAiGenerate}
                  title={!editing ? '当前文书不可编辑' : undefined}
                  onClick={openAiGenerate}
                >
                  <Sparkles size={13} />
                  AI生成
                </button>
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
                  disabled={
                    patient.archiveStatus === 'archived' ||
                    patient.submitStatus === 'submitted' ||
                    relatedRound?.status === '待整改' ||
                    dirty
                  }
                  title={
                    dirty
                      ? '请先保存当前修改'
                      : relatedRound?.status === '待整改'
                        ? '请在整改消息中提交本轮整改'
                      : patient.submitStatus === 'submitted'
                        ? '病历已提交，需解锁后退回编辑中/未提交'
                        : undefined
                  }
                  onClick={() => {
                    setSignConfirmed(false)
                    setSignOpen(true)
                  }}
                >
                  <FileSignature size={13} />
                  提交签名
                </button>
              </div>
            </div>
            <div className="patient-meta">
              <span>最后保存 {lastSaved}</span>
              <span>{dirty ? '有未保存修改' : '已自动保存'}</span>
              {selectedDoc?.requiresWriteback ? <span>保存后写回EMR</span> : <span>只读资料</span>}
            </div>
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
                      field.source || field.sources?.length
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
          <div className="assist-tabs" role="tablist">
            <button
              type="button"
              className={assistTab === 'qc' ? 'active' : ''}
              onClick={() => setAssistTab('qc')}
            >
              AI质控
            </button>
            <button
              type="button"
              className={assistTab === 'rectification' ? 'active' : ''}
              onClick={() => setAssistTab('rectification')}
            >
              整改消息
            </button>
            {voiceSupported ? (
              <button
                type="button"
                className={assistTab === 'voice' ? 'active' : ''}
                onClick={() => setAssistTab('voice')}
              >
                语音录入
              </button>
            ) : null}
          </div>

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
                  <strong>{qcRunning ? '…' : qcScore ?? '-'}</strong>
                  <span>质控得分</span>
                </div>
              </div>
              <div className="toolbar" style={{ marginTop: 9 }}>
                <button
                  className="btn primary sm"
                  type="button"
                  disabled={qcRunning}
                  onClick={runQualityControl}
                >
                  <Sparkles size={13} />
                  {qcRunning
                    ? '质控运行中'
                    : qcRunState === 'done'
                      ? '重新运行AI质控'
                      : qcRunState === 'failed'
                        ? '重试AI质控'
                        : '开始AI质控'}
                </button>
                <span
                  className={`tag ${
                    qcRunning ? 'blue' : qcRunState === 'done' ? 'green' : qcRunState === 'failed' ? 'red' : ''
                  }`}
                >
                  {qcRunning
                    ? '运行中'
                    : qcRunState === 'done'
                      ? `已完成${latestQcAt ? ` · ${latestQcAt}` : ''}`
                      : qcRunState === 'failed'
                        ? '质控失败'
                        : '未运行'}
                </span>
              </div>
              {processedCount > 0 ? (
                <div className="processed-hint">
                  已处理 {processedCount} 项，重新质控后确认结果
                </div>
              ) : null}
              {qcRunning ? (
                <LoadingState label="正在分析病历，请稍候" />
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
                    qcRunState === 'done'
                      ? `质控得分 ${qcScore ?? '-'} 分。`
                      : qcRunState === 'failed'
                        ? '请重新运行AI质控。'
                        : '点击开始AI质控后查看问题清单。'
                  }
                />
              ) : (
                visibleIssues.map((issue) => (
                  <article
                    key={issue.id}
                    className={`issue-card ${issue.severity === 'review' ? 'review' : ''}`}
                  >
                    <div className="issue-title">
                      <span className={`tag ${issue.severity === 'high' ? 'red' : 'orange'}`}>
                        {issue.severity === 'high' ? '高危' : '需复核'}
                      </span>
                      <span>{issue.title}</span>
                    </div>
                    <div className="issue-location-row">
                      <span className="issue-location">{issue.location}</span>
                      {issue.evidence.length > 0 || issue.ruleBasis ? (
                        <button className="btn sm" type="button" onClick={() => setEvidenceIssue(issue)}>
                          <BookOpen size={12} />
                          查看依据
                        </button>
                      ) : null}
                    </div>
                    <div className="issue-copy">
                      <strong style={{ color: 'var(--text)' }}>AI判断说明：</strong>
                      {issue.aiExplanation}
                    </div>
                    <div className="issue-copy">
                      <strong style={{ color: 'var(--text)' }}>原文：</strong>
                      {issue.original}
                    </div>
                    <div className="issue-copy">
                      <strong style={{ color: 'var(--text)' }}>AI整改建议：</strong>
                      {issue.suggestion}
                    </div>
                    <div className="issue-actions">
                      <button className="btn sm" type="button" onClick={() => locateIssue(issue)}>
                        <LocateFixed size={12} />
                        定位原文
                      </button>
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
                        一键修改
                      </button>
                      <button
                        className="btn sm"
                        type="button"
                        disabled={issue.status !== 'open'}
                        title={issue.status !== 'open' ? '当前问题已处理' : undefined}
                        onClick={() => openFalsePositive(issue)}
                      >
                        反馈误报
                      </button>
                    </div>
                  </article>
                ))
              )}
            </div>
          ) : null}

          {assistTab === 'rectification' ? (
            <div className="assist-body">
              {relatedRound ? (
                <div className="rectify-panel">
                  <div className="rectify-summary">
                    <div>
                      <span>质控分数</span>
                      <strong>{patient.score ?? '-'}</strong>
                    </div>
                    <div>
                      <span>流水号</span>
                      <strong>{relatedRound.lsh}</strong>
                    </div>
                    <div>
                      <span>患者姓名</span>
                      <strong>{relatedRound.patientName}</strong>
                    </div>
                    <div>
                      <span>整改状态</span>
                      <StatusTag value={relatedRound.status} />
                    </div>
                    <div>
                      <span>科室</span>
                      <strong>{patient.dept}</strong>
                    </div>
                    <div>
                      <span>反馈时间</span>
                      <strong>{relatedRound.feedbackTime}</strong>
                    </div>
                    <div>
                      <span>整改轮次</span>
                      <strong>
                        第 {Number(relatedRound.roundId.replace(/\D/g, '')) || 1} 轮
                      </strong>
                    </div>
                  </div>
                  <div className="notice">
                    <ClipboardCheck size={15} />
                    <span>{relatedRound.note}</span>
                  </div>
                  {roundIssues.map((issue) => {
                    const marked =
                      issue.marked || Boolean(relatedRound.markedIssueIds?.includes(issue.id))
                    return (
                      <article
                        key={issue.id}
                        className={`rectify-issue ${marked ? 'marked' : ''}`}
                      >
                        <div className="issue-title">
                          {marked ? (
                            <span className="marked-check" title="质控人员标注的重点问题">
                              <AlertCircle size={13} />
                            </span>
                          ) : null}
                          <span
                            className={`tag ${issue.severity === 'high' ? 'red' : 'orange'}`}
                          >
                            {issue.severity === 'high' ? '高危' : '需复核'}
                          </span>
                          <span>{issue.title}</span>
                        </div>
                        <div className="issue-location-row">
                          <span className="issue-location">{issue.location}</span>
                          {issue.evidence.length > 0 || issue.ruleBasis ? (
                            <button
                              className="btn sm"
                              type="button"
                              onClick={() => setEvidenceIssue(issue)}
                            >
                              <BookOpen size={12} />
                              查看依据
                            </button>
                          ) : null}
                        </div>
                        <div className="issue-copy">
                          <strong style={{ color: 'var(--text)' }}>AI判断说明：</strong>
                          {issue.aiExplanation}
                        </div>
                        <div className="issue-copy">
                          <strong style={{ color: 'var(--text)' }}>原文：</strong>
                          {issue.original}
                        </div>
                        <div className="issue-copy">
                          <strong style={{ color: 'var(--text)' }}>AI整改建议：</strong>
                          {issue.suggestion}
                        </div>
                        {relatedRound.status === '待整改' ? (
                          <div className="issue-actions">
                            <button
                              className="btn sm"
                              type="button"
                              disabled={Boolean(rectificationActions[issue.id])}
                              onClick={() => locateIssue(issue)}
                            >
                              <LocateFixed size={12} />
                              定位原文
                            </button>
                            <button
                              className="btn sm"
                              type="button"
                              disabled={
                                Boolean(rectificationActions[issue.id]) ||
                                !issue.modifiable ||
                                !issue.targetFieldKey
                              }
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
                              disabled={Boolean(rectificationActions[issue.id])}
                              onClick={() => {
                                setIssueAction({ issue, mode: 'appeal' })
                                setIssueActionNote('')
                              }}
                            >
                              <XCircle size={12} />
                              申诉
                            </button>
                          </div>
                        ) : null}
                      </article>
                    )
                  })}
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
                  <button
                    className="btn primary sm"
                    type="button"
                    disabled={
                      relatedRound.status !== '待整改' ||
                      rectificationNote.trim().length < 4 ||
                      submittingRound
                    }
                    title={
                      relatedRound.status !== '待整改'
                        ? '当前整改轮次已提交'
                        : rectificationNote.trim().length < 4
                          ? '请填写整改说明'
                          : undefined
                    }
                    onClick={() => {
                      setRectificationSignConfirmed(false)
                      setRectificationSignOpen(true)
                    }}
                  >
                    {submittingRound ? '提交中' : '提交本轮整改'}
                  </button>
                </div>
              ) : (
                <EmptyState title="暂无整改消息" description="当前病历没有待处理的整改轮次。" />
              )}
            </div>
          ) : null}

          {assistTab === 'voice' ? (
            <div className="assist-body">
              <div className="voice-topline">
                <strong>语音录入</strong>
                <button className="btn sm" type="button" onClick={() => setVoiceDrawerOpen(true)}>
                  语音记录 {voiceRecords.length}
                </button>
              </div>
              <div className="voice-head">
                <button
                  className={`voice-mic ${voiceState === 'recording' ? 'recording' : ''}`}
                  type="button"
                  disabled={voiceState === 'recognizing'}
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
                    {voiceState === 'idle'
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
                        结束并提取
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
                    <p key={`${segment}-${index}`}>{segment}</p>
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
                <div className="voice-action-row">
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
              <span>{evidenceIssue.location}</span>
            </div>
            {evidenceCategoryOrder.map((directory) => {
              const items =
                directory === '规则依据'
                  ? []
                  : evidenceIssue.evidence.filter((item) => evidenceCategory(item) === directory)
              if (directory === '规则依据') {
                return (
                  <section className="evidence-group" key={directory}>
                    <h4>{directory}</h4>
                    <div className="evidence-item">
                      <div className="evidence-source">
                        <strong>{evidenceIssue.ruleCode}</strong>
                        <span className="tag blue">规则</span>
                      </div>
                      <p>{evidenceIssue.ruleBasis}</p>
                    </div>
                  </section>
                )
              }
              if (items.length === 0) return null
              return (
                <section className="evidence-group" key={directory}>
                  <h4>{directory}</h4>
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
          if (relatedRound?.roundId === issue.roundId) {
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
                <span>文书定位</span>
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
        title="反馈误报"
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
              提交反馈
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
                <span>文书定位</span>
                <strong>{falsePositiveIssue.location}</strong>
              </div>
            </div>
            <div className="notice" style={{ display: 'block' }}>
              <strong style={{ color: 'var(--text)' }}>AI判断说明</strong>
              <div style={{ marginTop: 4 }}>{falsePositiveIssue.aiExplanation}</div>
            </div>
            <label className="form-field">
              <span>
                误报说明 <span style={{ color: 'var(--danger)' }}>*</span>
              </span>
              <textarea
                className="input"
                style={{ minHeight: 96, padding: 9 }}
                value={falsePositiveReason}
                placeholder="请说明判断为误报的依据"
                onChange={(event) => setFalsePositiveReason(event.target.value)}
              />
            </label>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteDocTarget)}
        title="删除新增文书"
        confirmText="确认删除"
        danger
        onCancel={() => setDeleteDocTarget(null)}
        onConfirm={deleteCustomDocument}
      >
        {deleteDocTarget ? (
          <div className="confirm-summary">
            <div>
              <span>文书</span>
              <strong>{deleteDocTarget.name}</strong>
            </div>
            <div>
              <span>影响范围</span>
              <strong>删除后当前文书及未保存内容将不再保留。</strong>
            </div>
          </div>
        ) : null}
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(voiceConfirm)}
        title={voiceConfirm === 'discard' ? '放弃本次录音' : '结束录音'}
        confirmText={voiceConfirm === 'discard' ? '确认放弃' : '结束并保存'}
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
                : '保留当前转录文本，可继续提取结构化字段。'}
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
                  <button
                    className="voice-record-title"
                    type="button"
                    onClick={() =>
                      setExpandedVoiceId((current) => (current === record.id ? null : record.id))
                    }
                  >
                    <strong>
                      {record.patientName} {record.createdAt}
                    </strong>
                    <span>{expandedVoiceId === record.id ? '收起' : '展开'}</span>
                  </button>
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
              onClick={() => {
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
                  setIssues((current) =>
                    current.map((item) =>
                      item.id === issue.id ? { ...item, status: 'appealed' } : item,
                    ),
                  )
                  void dataService.updateIssueStatus(issue.id, 'appealed').catch(() => undefined)
                  setRectificationActions((current) => ({ ...current, [issue.id]: 'appealed' }))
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
                <strong>{issueAction.issue.title}</strong>
              </div>
              <div>
                <span>文书定位</span>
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
        open={addDocOpen}
        title="新增文书"
        onClose={() => setAddDocOpen(false)}
        footer={
          <>
            <button className="btn" type="button" onClick={() => setAddDocOpen(false)}>
              取消
            </button>
            <button className="btn primary" type="button" onClick={createDocument}>
              创建文书
            </button>
          </>
        }
      >
        <div className="form-grid">
          <label className="form-field full">
            <span>选择模板</span>
            <select
              className="select"
              value={addDocTemplateId}
              onChange={(event) => {
                const template = templates.find((item) => item.id === event.target.value)
                setAddDocTemplateId(event.target.value)
                setAddDocName(template?.name ?? '')
                setAddDocModule(template?.module ?? '病程记录')
              }}
            >
              {templates.map((template) => (
                <option key={template.id} value={template.id}>
                  {template.name} · {template.scope}
                </option>
              ))}
            </select>
          </label>
          <label className="form-field">
            <span>文书名称</span>
            <input
              className="input"
              value={addDocName}
              onChange={(event) => setAddDocName(event.target.value)}
            />
          </label>
          <label className="form-field">
            <span>文书类型</span>
            <select
              className="select"
              value={addDocModule}
              onChange={(event) => setAddDocModule(event.target.value)}
            >
              <option value="入院文书">入院文书</option>
              <option value="病程记录">病程记录</option>
              <option value="出院文书">出院文书</option>
            </select>
          </label>
        </div>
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
                : '基于本次文书、检查检验与既往资料生成，需逐项确认后写入当前文书。'}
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

      <Modal
        open={signOpen}
        title="电子签名并提交"
        onClose={() => setSignOpen(false)}
        footer={
          <>
            <button className="btn" type="button" onClick={() => setSignOpen(false)}>
              取消
            </button>
            <button
              className="btn primary"
              type="button"
              disabled={!signConfirmed}
              onClick={async () => {
                try {
                  const next = await dataService.submitPatient(lsh)
                  setPatient(next)
                  setDirty(false)
                  setSignOpen(false)
                  push('电子签名完成，病历已提交')
                } catch (reason) {
                  push(reason instanceof Error ? reason.message : '提交失败')
                }
              }}
            >
              确认签名并提交
            </button>
          </>
        }
      >
        <div className="detail-stack">
          <div className="confirm-summary">
            <div>
              <span>提交对象</span>
              <strong>
                {patient.name} · {patient.lsh}
              </strong>
            </div>
            <div>
              <span>签名医师</span>
              <strong>{patient.doctorName} · 医院个人数字证书</strong>
            </div>
            <div>
              <span>影响范围</span>
              <strong>提交后进入待质控，医生不可直接改写正式病历。</strong>
            </div>
          </div>
          <label className="check-line">
            <input
              type="checkbox"
              checked={signConfirmed}
              onChange={(event) => setSignConfirmed(event.target.checked)}
            />
            <span>确认文书内容真实完整，并使用本人电子签名提交。</span>
          </label>
        </div>
      </Modal>

      <Modal
        open={rectificationSignOpen}
        title="电子签名并提交整改"
        onClose={() => setRectificationSignOpen(false)}
        footer={
          <>
            <button
              className="btn"
              type="button"
              onClick={() => setRectificationSignOpen(false)}
            >
              取消
            </button>
            <button
              className="btn primary"
              type="button"
              disabled={!rectificationSignConfirmed || submittingRound}
              onClick={async () => {
                if (!relatedRound) return
                const hasAppealed = Object.values(rectificationActions).includes('appealed')
                const nextStatus = hasAppealed ? '已申诉待复核' : '已整改待复核'
                setSubmittingRound(true)
                try {
                  const next = await dataService.submitRectification(
                    relatedRound.id,
                    nextStatus,
                    rectificationNote,
                  )
                  setMessages((current) =>
                    current.map((message) => (message.id === next.id ? next : message)),
                  )
                  setRectificationActions({})
                  setRectificationNote('')
                  setRectificationSignOpen(false)
                  push('整改已提交，等待质控复核')
                } catch (reason) {
                  push(reason instanceof Error ? reason.message : '整改提交失败')
                } finally {
                  setSubmittingRound(false)
                }
              }}
            >
              {submittingRound ? '提交中' : '确认签名并提交'}
            </button>
          </>
        }
      >
        <div className="detail-stack">
          <div className="confirm-summary">
            <div>
              <span>提交对象</span>
              <strong>
                {patient.name} · {patient.lsh}
              </strong>
            </div>
            <div>
              <span>整改说明</span>
              <strong>{rectificationNote}</strong>
            </div>
            <div>
              <span>签名医师</span>
              <strong>{patient.doctorName} · 医院个人数字证书</strong>
            </div>
          </div>
          <label className="check-line">
            <input
              type="checkbox"
              checked={rectificationSignConfirmed}
              onChange={(event) => setRectificationSignConfirmed(event.target.checked)}
            />
            <span>确认本轮整改内容真实完整，并使用本人电子签名提交复核。</span>
          </label>
        </div>
      </Modal>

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
  const [messages, setMessages] = useState<RectificationMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const doctorColumnLabel = session?.user.visitScope === 'outpatient' ? '接诊医师' : '经治医师'

  useEffect(() => {
    dataService
      .listMessages()
      .then(setMessages)
      .catch((reason) => setError(reason instanceof Error ? reason.message : '加载失败'))
      .finally(() => setLoading(false))
  }, [])

  const latestByLsh = new Map<string, RectificationMessage>()
  messages
    .filter((message) => !session?.user.account || message.doctorNo === session.user.account)
    .sort((a, b) => b.feedbackTime.localeCompare(a.feedbackTime))
    .forEach((message) => {
      if (!latestByLsh.has(message.lsh)) latestByLsh.set(message.lsh, message)
    })
  const filtered = Array.from(latestByLsh.values()).filter(
    (message) =>
      (!search ||
        message.patientName.includes(search) ||
        message.lsh.toLowerCase().includes(search.toLowerCase())) &&
      (status === 'all' || message.status === status),
  )

  return (
    <div className="page-stack">
      <PageHeading title="质控反馈消息" description="待整改与复核状态" />
      <section className="panel">
        <div className="filter-row">
          <div className="search-field">
            <Search size={15} />
            <input
              className="input"
              placeholder="患者姓名 / 流水号 / 住院号"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <select className="select" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="all">全部整改状态</option>
            <option value="待整改">待整改</option>
            <option value="已申诉待复核">已申诉待复核</option>
            <option value="已整改待复核">已整改待复核</option>
            <option value="审核通过">审核通过</option>
          </select>
        </div>
        {loading ? (
          <LoadingState />
        ) : error ? (
          <ErrorState description={error} />
        ) : filtered.length === 0 ? (
          <EmptyState title="暂无整改消息" />
        ) : (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>流水号</th>
                  <th>患者姓名</th>
                  <th>质控反馈说明</th>
                  <th>最新反馈时间</th>
                  <th>整改轮次</th>
                  <th>{doctorColumnLabel}</th>
                  <th>整改状态</th>
                  <th>审核时间</th>
                  <th>审核人</th>
                  <th>审核反馈</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((message) => (
                  <tr key={message.id}>
                    <td className="strong">{message.lsh}</td>
                    <td>{message.patientName}</td>
                    <td>{message.note}</td>
                    <td>{message.feedbackTime}</td>
                    <td>第 {Number(message.roundId.replace(/\D/g, '')) || 1} 轮</td>
                    <td>
                      {message.doctorNo} · {message.doctorName}
                    </td>
                    <td>
                      <StatusTag value={message.status} />
                    </td>
                    <td>{message.reviewTime ?? '-'}</td>
                    <td>{message.reviewer ?? '-'}</td>
                    <td>{message.reviewNote ?? '-'}</td>
                    <td className="actions">
                      <button
                        className="btn sm"
                        type="button"
                        onClick={() =>
                          navigate(
                            `/doctor/records/${message.lsh}?panel=rectification&round=${message.roundId}`,
                          )
                        }
                      >
                        查看详情
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

export function DoctorTasksPage() {
  const navigate = useNavigate()
  const { push } = useToast()
  const [tasks, setTasks] = useState<QcTask[]>([])
  const [active, setActive] = useState('all')
  const [loading, setLoading] = useState(true)
  const [cancelTask, setCancelTask] = useState<QcTask | null>(null)

  useEffect(() => {
    dataService
      .listTasks()
      .then(setTasks)
      .finally(() => setLoading(false))
  }, [])

  const statusLabel: Record<QcTask['status'], string> = {
    queued: '排队中',
    running: '运行中',
    done: '已完成',
    failed: '失败',
    cancelled: '已取消',
  }
  const tabs = [
    { key: 'all', label: '全部' },
    { key: 'done', label: '已完成' },
    { key: 'queued', label: '排队中' },
    { key: 'running', label: '运行中' },
    { key: 'failed', label: '失败' },
    { key: 'cancelled', label: '已取消' },
  ]
  const filtered = tasks.filter((task) => active === 'all' || task.status === active)

  return (
    <div className="page-stack">
      <PageHeading title="质控任务" description="按患者查看质控任务状态" />
      <section className="panel">
        <div className="sub-tabs">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              className={`sub-tab ${active === tab.key ? 'active' : ''}`}
              type="button"
              onClick={() => setActive(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>
        {loading ? (
          <LoadingState />
        ) : filtered.length === 0 ? (
          <EmptyState title="暂无任务" />
        ) : (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>任务名称</th>
                  <th>患者</th>
                  <th>状态</th>
                  <th>触发时间</th>
                  <th>分数</th>
                  <th>高危问题</th>
                  <th>问题总数</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((task) => (
                  <tr key={task.id}>
                    <td className="strong">{task.name}</td>
                    <td>{task.patientName}</td>
                    <td>
                      <StatusTag value={statusLabel[task.status]} />
                    </td>
                    <td>{task.triggerTime}</td>
                    <td>{task.score ?? '-'}</td>
                    <td>{task.highCount || '-'}</td>
                    <td>{task.issueCount || '-'}</td>
                    <td className="actions">
                      {task.status === 'done' ? (
                        <button
                          className="btn sm"
                          type="button"
                          onClick={() => navigate(`/doctor/records/${task.lsh}`)}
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
                      {task.status === 'failed' || task.status === 'cancelled' ? (
                        <button
                          className="btn sm"
                          type="button"
                          onClick={() => {
                            setTasks((current) =>
                              current.map((item) =>
                                item.id === task.id ? { ...item, status: 'queued' } : item,
                              ),
                            )
                            push('任务已重新进入排队')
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
        )}
      </section>
      <ConfirmDialog
        open={Boolean(cancelTask)}
        title="取消质控任务"
        confirmText="确认取消"
        onCancel={() => setCancelTask(null)}
        onConfirm={() => {
          if (!cancelTask) return
          setTasks((current) =>
            current.map((item) =>
              item.id === cancelTask.id ? { ...item, status: 'cancelled' } : item,
            ),
          )
          setCancelTask(null)
          push('任务已取消')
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
      <PageHeading title="模板管理" description="查看和编辑系统预置文书模板" />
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
