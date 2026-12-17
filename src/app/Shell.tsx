import {
  Activity,
  BarChart3,
  BedDouble,
  ClipboardList,
  Clock3,
  FileText,
  LogOut,
  MessageSquareText,
  Settings,
  ShieldCheck,
  Stethoscope,
  Users,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import type {
  AuthSession,
  MenuItem,
  PatientVisit,
  RectificationMessage,
} from '../types'
import { dataService } from '../services/dataService'
import { getLoginPath } from '../services/authService'
import { runLeaveGuard } from '../services/leaveGuard'
import { doctorStatusLabel } from '../services/patientStatus'
import {
  CLOSE_WORKSPACE_DETAIL_EVENT,
  DOCTOR_QUEUES,
  QC_QUEUES,
  doctorQueueLabels,
  doctorQueuePath,
  inferQcVisitType,
  normalizeDoctorQueue,
  normalizeQcQueue,
  qcQueueLabels,
  qcQueuePath,
  type DoctorQueueKey,
  type QcQueueKey,
  type QcVisitType,
} from '../services/workspaceState'
import { useAuth } from './AppProviders'

const iconMap = {
  users: Users,
  message: MessageSquareText,
  activity: Activity,
  file: FileText,
  chart: BarChart3,
  stethoscope: Stethoscope,
  bed: BedDouble,
  tasks: ClipboardList,
  clock: Clock3,
  shield: ShieldCheck,
  settings: Settings,
}

interface WorkspaceTab {
  key: string
  label: string
  path: string
  menuKey: string
  scopeKey?: string
  closable: boolean
}

interface QueueMenuTab {
  key: string
  queue: string
  label: string
  path: string
  count?: number
  alert?: number
  alertLabel?: string
}

interface QueueContext {
  workbench: 'doctor' | 'management'
  scopeKey: string
  menuKey: string
  queue: DoctorQueueKey | QcQueueKey
  type?: QcVisitType
  listKey: string
  listLabel: string
  listPath: string
}

interface CountSnapshot {
  count: number
  alert?: number
  alertLabel?: string
}

function homeFor(session: AuthSession) {
  if (session.workbench === 'doctor') return '/doctor/patients'
  return session.menus.find((menu) => menu.key === 'qc-overview')?.path ?? session.menus[0]?.path
}

function localDateKey(value: Date = new Date()) {
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`
}

function parseUrlSearch(value: string) {
  if (!value) return new URLSearchParams()
  try {
    return new URL(value, window.location.origin).searchParams
  } catch {
    return new URLSearchParams()
  }
}

function resolveMenu(session: AuthSession, pathname: string): MenuItem | undefined {
  const path = pathname.split(/[?#]/, 1)[0]
  const systemMenu = session.menus.find((menu) => menu.key === 'system')
  if (systemMenu && path.startsWith('/qc/system/')) return systemMenu
  const scheduledMenu = session.menus.find((menu) => menu.key === 'qc-scheduled')
  if (scheduledMenu && path.startsWith('/qc/scheduled-runs/')) return scheduledMenu
  return [...session.menus]
    .sort((a, b) => b.path.length - a.path.length)
    .find((menu) => path === menu.path || path.startsWith(`${menu.path}/`))
}

function buildQueueContext(
  session: AuthSession,
  pathname: string,
  search: string,
): QueueContext | null {
  const searchParams = new URLSearchParams(search)
  const doctorRecordMatch = pathname.match(/^\/doctor\/records\/([^/]+)/)
  if (pathname === '/doctor/patients' || doctorRecordMatch) {
    let queue: DoctorQueueKey = 'pendingSubmit'
    if (doctorRecordMatch) {
      const returnTo = searchParams.get('returnTo') ?? ''
      const returnSearch = parseUrlSearch(returnTo)
      queue = normalizeDoctorQueue(
        returnSearch.get('tab') ??
          (returnTo.includes('/doctor/messages') ? 'rectification' : null),
      )
      if (searchParams.get('panel') === 'rectification') queue = 'rectification'
    } else {
      queue = normalizeDoctorQueue(searchParams.get('tab'))
    }
    const scopeKey = 'doctor'
    const menuKey = `doctor:${queue}`
    return {
      workbench: 'doctor',
      scopeKey,
      menuKey,
      queue,
      listKey: `list:${menuKey}`,
      listLabel: `${doctorQueueLabels[queue]}列表`,
      listPath: doctorQueuePath(queue),
    }
  }

  if (session.workbench !== 'management') return null
  const typeMatch = pathname.match(/^\/qc\/(outpatient|inpatient)(?:\/|$)/)
  if (typeMatch) {
    const type = typeMatch[1] as QcVisitType
    const rawTab = searchParams.get('tab')
    const isIssueView =
      searchParams.get('view') === 'issues' || rawTab === 'issues'
    const queue = isIssueView
      ? 'archiveReady'
      : normalizeQcQueue(rawTab)
    const scopeKey = `qc:${type}`
    const menuKey = `${scopeKey}:${queue}`
    return {
      workbench: 'management',
      scopeKey,
      menuKey,
      queue,
      type,
      listKey: `list:${menuKey}`,
      listLabel: `${qcQueueLabels[queue]}列表`,
      listPath: qcQueuePath(type, queue),
    }
  }

  const qcRecordMatch = pathname.match(/^\/qc\/records\/([^/]+)/)
  if (!qcRecordMatch) return null
  const returnTo = searchParams.get('returnTo') ?? ''
  if (returnTo.startsWith('/qc/scheduled-runs')) return null
  const returnType = returnTo.match(/^\/qc\/(outpatient|inpatient)/)?.[1] as
    | QcVisitType
    | undefined
  const type = returnType ?? inferQcVisitType(qcRecordMatch[1])
  const returnSearch = parseUrlSearch(returnTo)
  const returnTab = returnSearch.get('tab')
  let queue =
    returnTab === 'issues'
      ? 'archiveReady'
      : returnTab
        ? normalizeQcQueue(returnTab)
        : 'pending'
  const recordContext = searchParams.get('context')
  if (
    !returnTo &&
    (recordContext === 'rectification' || recordContext === 'review')
  ) {
    queue = 'rectify'
  }
  const scopeKey = `qc:${type}`
  const menuKey = `${scopeKey}:${queue}`
  return {
    workbench: 'management',
    scopeKey,
    menuKey,
    queue,
    type,
    listKey: `list:${menuKey}`,
    listLabel: `${qcQueueLabels[queue]}列表`,
    listPath: qcQueuePath(type, queue),
  }
}

function latestRoundsByLsh(messages: RectificationMessage[]) {
  const byLsh = new Map<string, RectificationMessage>()
  messages
    .slice()
    .sort(
      (a, b) =>
        b.roundNo - a.roundNo || b.feedbackTime.localeCompare(a.feedbackTime),
    )
    .forEach((message) => {
      if (!byLsh.has(message.lsh)) byLsh.set(message.lsh, message)
    })
  return byLsh
}

function calculateDoctorCounts(
  patients: PatientVisit[],
  messages: RectificationMessage[],
): Record<string, CountSnapshot> {
  const latestByLsh = latestRoundsByLsh(messages)
  const pendingSubmit = patients.filter(
    (patient) =>
      patient.archiveStatus !== 'archived' &&
      doctorStatusLabel(patient, latestByLsh.get(patient.lsh)) === '未提交',
  ).length
  const pendingRectification = Array.from(latestByLsh.values()).filter((message) => {
    const patient = patients.find((item) => item.lsh === message.lsh)
    return Boolean(
      patient &&
        patient.archiveStatus !== 'archived' &&
        message.status === '待整改',
    )
  }).length
  return {
    pendingSubmit: { count: pendingSubmit },
    rectification: {
      count: pendingRectification,
      alert: pendingRectification,
      alertLabel: '待整改',
    },
  }
}

function calculateQcCounts(
  records: PatientVisit[],
  messages: RectificationMessage[],
  issues: Awaited<ReturnType<typeof dataService.listAllIssues>>,
): Record<string, CountSnapshot> {
  const scopedLsh = new Set(records.map((record) => record.lsh))
  const scopedMessages = messages.filter((message) => scopedLsh.has(message.lsh))
  const latestByLsh = latestRoundsByLsh(scopedMessages)
  const activeLsh = new Set(
    Array.from(latestByLsh.values())
      .filter((message) => ['待整改', '已整改待确认'].includes(message.status))
      .map((message) => message.lsh),
  )
  const archiveReadyLsh = new Set(
    Array.from(latestByLsh.values())
      .filter((message) => message.status === '确认通过')
      .map((message) => message.lsh),
  )
  const workbenchRecords = records.filter(
    (record) =>
      record.archiveStatus !== 'archived' && !activeLsh.has(record.lsh),
  )
  const pending = workbenchRecords.filter(
    (record) => record.qcStatus !== 'done',
  ).length
  const archiveReady = workbenchRecords.filter(
    (record) => record.qcStatus === 'done',
  ).length
  const issueCount = issues.filter((issue) => {
    const record = records.find((item) => item.lsh === issue.lsh)
    return Boolean(
      record &&
        record.qcStatus === 'done' &&
        record.archiveStatus !== 'archived' &&
        !activeLsh.has(record.lsh) &&
        !archiveReadyLsh.has(record.lsh) &&
        issue.status === 'open',
    )
  }).length
  const latestScoped = Array.from(latestByLsh.values())
  const activeRounds = latestScoped.filter((message) =>
    ['待整改', '已整改待确认'].includes(message.status),
  )
  const confirmCount = activeRounds.filter(
    (message) => message.status === '已整改待确认',
  ).length
  return {
    pending: { count: pending },
    issues: { count: issueCount },
    rectify: {
      count: activeRounds.length,
      alert: confirmCount,
      alertLabel: '待确认',
    },
    archiveReady: { count: archiveReady },
    archived: {
      count: records.filter((record) => record.archiveStatus === 'archived')
        .length,
    },
  }
}

function resolveNonQueueTab(
  session: AuthSession,
  pathname: string,
  search: string,
): WorkspaceTab {
  const rootMenu = session.menus[0]
  const qcRecordMatch = pathname.match(/^\/qc\/records\/([^/]+)/)
  if (qcRecordMatch) {
    const lsh = qcRecordMatch[1]
    const returnTo = new URLSearchParams(search).get('returnTo') ?? ''
    const contextMenu = returnTo ? resolveMenu(session, returnTo) : undefined
    return {
      key: `qc-record:${lsh}`,
      label: `${lsh}${dataService.patientName(lsh)}`,
      path: `${pathname}${search}`,
      menuKey: contextMenu?.key ?? rootMenu?.key ?? 'home',
      closable: true,
    }
  }
  const scheduledRunMatch = pathname.match(/^\/qc\/scheduled-runs\/([^/]+)/)
  if (scheduledRunMatch) {
    const scheduledMenu = session.menus.find((menu) => menu.key === 'qc-scheduled')
    if (scheduledMenu) {
      const runId = decodeURIComponent(scheduledRunMatch[1])
      return {
        key: `qc-scheduled-run:${runId}`,
        label: dataService.scheduledRunName(runId),
        path: `${pathname}${search}`,
        menuKey: scheduledMenu.key,
        closable: true,
      }
    }
  }
  const menu = resolveMenu(session, pathname)
  if (menu) {
    return {
      key: menu.key,
      label: menu.label,
      path: menu.path,
      menuKey: menu.key,
      closable: false,
    }
  }
  return {
    key: `route:${pathname}`,
    label: '工作区',
    path: pathname,
    menuKey: rootMenu?.key ?? 'home',
    closable: true,
  }
}

export function Shell() {
  const { session, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [tabs, setTabs] = useState<WorkspaceTab[]>([])
  const [queueCounts, setQueueCounts] = useState<Record<string, CountSnapshot>>({})
  const [scheduledBadge, setScheduledBadge] = useState(0)
  const [rectifyReviewBadge, setRectifyReviewBadge] = useState({
    outpatient: 0,
    inpatient: 0,
  })

  const queueContext = useMemo(
    () =>
      session
        ? buildQueueContext(session, location.pathname, location.search)
        : null,
    [session, location.pathname, location.search],
  )

  const currentTab = useMemo<WorkspaceTab | null>(() => {
    if (!session) return null
    if (queueContext) {
      const searchParams = new URLSearchParams(location.search)
      const isIssueView =
        searchParams.get('view') === 'issues' ||
        searchParams.get('tab') === 'issues'
      const recordMatch = location.pathname.match(
        /^\/(?:doctor|qc)\/records\/([^/]+)/,
      )
      if (recordMatch) {
        const lsh = recordMatch[1]
        return {
          key: `${queueContext.workbench === 'doctor' ? 'record' : 'qc-record'}:${lsh}`,
          label: `${lsh}${dataService.patientName(lsh)}`,
          path: `${location.pathname}${location.search}`,
          menuKey: queueContext.menuKey,
          scopeKey: queueContext.scopeKey,
          closable: true,
        }
      }
      if (
        queueContext.workbench === 'management' &&
        queueContext.type &&
        isIssueView
      ) {
        return {
          key: `qc-issues:${queueContext.scopeKey}`,
          label: '问题明细',
          path: `${location.pathname}${location.search}`,
          menuKey: queueContext.menuKey,
          scopeKey: queueContext.scopeKey,
          closable: true,
        }
      }
      return {
        key: queueContext.listKey,
        label: queueContext.listLabel,
        path: `${location.pathname}${location.search}`,
        menuKey: queueContext.menuKey,
        scopeKey: queueContext.scopeKey,
        closable: false,
      }
    }
    return resolveNonQueueTab(session, location.pathname, location.search)
  }, [session, queueContext, location.pathname, location.search])

  const queueMenus = useMemo<QueueMenuTab[]>(() => {
    if (!queueContext) return []
    if (queueContext.workbench === 'doctor') {
      return DOCTOR_QUEUES.map((queue) => {
        const count = queueCounts[`${queueContext.scopeKey}:${queue}`]
        return {
          key: `doctor:${queue}`,
          queue,
          label: doctorQueueLabels[queue],
          path: doctorQueuePath(queue),
          count: count?.count,
          alert: count?.alert,
          alertLabel: count?.alertLabel,
        }
      })
    }
    if (!queueContext.type) return []
    return QC_QUEUES.map((queue) => {
      const count = queueCounts[`${queueContext.scopeKey}:${queue}`]
      return {
        key: `${queueContext.scopeKey}:${queue}`,
        queue,
        label: qcQueueLabels[queue],
        path: qcQueuePath(queueContext.type!, queue),
        count: count?.count,
        alert: count?.alert,
        alertLabel: count?.alertLabel,
      }
    })
  }, [queueContext, queueCounts])

  const visiblePageTabs = useMemo<WorkspaceTab[]>(() => {
    if (!queueContext || !currentTab) return []
    const listTab: WorkspaceTab = {
      key: queueContext.listKey,
      label: queueContext.listLabel,
      path: queueContext.listPath,
      menuKey: queueContext.menuKey,
      scopeKey: queueContext.scopeKey,
      closable: false,
    }
    const detailTabs = tabs.filter(
      (tab) =>
        tab.closable &&
        tab.menuKey === queueContext.menuKey &&
        tab.scopeKey === queueContext.scopeKey,
    )
    if (
      currentTab.closable &&
      !detailTabs.some((tab) => tab.key === currentTab.key)
    ) {
      detailTabs.unshift(currentTab)
    }
    return [
      listTab,
      ...detailTabs,
    ]
  }, [queueContext, currentTab, tabs])

  const fallbackVisibleTabs = useMemo(
    () =>
      currentTab
        ? tabs.filter(
            (tab) => tab.menuKey === currentTab.menuKey && tab.closable,
          )
        : [],
    [currentTab, tabs],
  )
  const visibleScheduledTabs = useMemo<WorkspaceTab[]>(() => {
    if (!currentTab || currentTab.menuKey !== 'qc-scheduled') return []
    const fixedTab: WorkspaceTab = {
      key: 'qc-scheduled',
      label: '定时质控任务',
      path: '/qc/scheduled-tasks',
      menuKey: 'qc-scheduled',
      closable: false,
    }
    const details = tabs.filter(
      (tab) => tab.closable && tab.menuKey === 'qc-scheduled',
    )
    if (
      currentTab.closable &&
      !details.some((tab) => tab.key === currentTab.key)
    ) {
      details.unshift(currentTab)
    }
    return [fixedTab, ...details]
  }, [currentTab, tabs])

  useEffect(() => {
    if (!session || !currentTab || !currentTab.closable) return
    setTabs((current) => {
      const exists = current.some((tab) => tab.key === currentTab.key)
      return exists
        ? current.map((tab) =>
            tab.key === currentTab.key ? { ...tab, ...currentTab } : tab,
          )
        : [...current, currentTab]
    })
  }, [session, currentTab])

  useEffect(() => {
    const closeDetail = (event: Event) => {
      const key = (event as CustomEvent<{ key?: string }>).detail?.key
      if (!key) return
      setTabs((current) => current.filter((tab) => tab.key !== key))
    }
    window.addEventListener(CLOSE_WORKSPACE_DETAIL_EVENT, closeDetail)
    return () =>
      window.removeEventListener(CLOSE_WORKSPACE_DETAIL_EVENT, closeDetail)
  }, [])

  useEffect(() => {
    if (session?.workbench !== 'management') return
    const refreshScheduled = () => {
      dataService
        .listScheduledRuns()
        .then((runs) => {
          const today = localDateKey()
          setScheduledBadge(
            runs.filter((run) => run.scheduledAt.slice(0, 10) === today).length,
          )
        })
        .catch(() => undefined)
    }
    const refreshRectifyReview = () => {
      dataService
        .getRectificationReviewCounts()
        .then(setRectifyReviewBadge)
        .catch(() => undefined)
    }
    refreshScheduled()
    refreshRectifyReview()
    window.addEventListener('qc:scheduled-runs-changed', refreshScheduled)
    window.addEventListener('qc:messages-changed', refreshRectifyReview)
    window.addEventListener('qc:patients-changed', refreshRectifyReview)
    return () => {
      window.removeEventListener('qc:scheduled-runs-changed', refreshScheduled)
      window.removeEventListener('qc:messages-changed', refreshRectifyReview)
      window.removeEventListener('qc:patients-changed', refreshRectifyReview)
    }
  }, [session])

  useEffect(() => {
    if (!session || !queueContext) return
    let disposed = false
    const refresh = async () => {
      try {
        if (queueContext.workbench === 'doctor') {
          const [patients, messages] = await Promise.all([
            dataService.listPatients(),
            dataService.listMessages(),
          ])
          if (disposed) return
          const counts = calculateDoctorCounts(patients, messages)
          setQueueCounts((current) => {
            const next = { ...current }
            for (const [queue, value] of Object.entries(counts)) {
              next[`${queueContext.scopeKey}:${queue}`] = value
            }
            return next
          })
        } else if (queueContext.type) {
          const [records, messages, issues] = await Promise.all([
            dataService.listQcRecords(queueContext.type),
            dataService.listMessages(),
            dataService.listAllIssues(),
          ])
          if (disposed) return
          const counts = calculateQcCounts(records, messages, issues)
          setQueueCounts((current) => {
            const next = { ...current }
            for (const [queue, value] of Object.entries(counts)) {
              next[`${queueContext.scopeKey}:${queue}`] = value
            }
            return next
          })
        }
      } catch {
        // Page-level states handle loading failures; tab counts are secondary chrome.
      }
    }
    void refresh()
    const onChange = () => void refresh()
    window.addEventListener('qc:patients-changed', onChange)
    window.addEventListener('qc:messages-changed', onChange)
    window.addEventListener('qc:tasks-changed', onChange)
    return () => {
      disposed = true
      window.removeEventListener('qc:patients-changed', onChange)
      window.removeEventListener('qc:messages-changed', onChange)
      window.removeEventListener('qc:tasks-changed', onChange)
    }
  }, [
    session,
    queueContext?.scopeKey,
    queueContext?.workbench,
    queueContext?.type,
  ])

  if (!session || !currentTab) return null

  const guardedNavigate = async (path: string) => {
    if (path === `${location.pathname}${location.search}`) return
    if (!(await runLeaveGuard('internal'))) return
    navigate(path)
  }

  const openTab = (tab: WorkspaceTab) => {
    if (tab.key === currentTab.key) return
    void guardedNavigate(tab.path)
  }

  const closeTab = async (tab: WorkspaceTab) => {
    if (!tab.closable) return
    if (tab.key === currentTab.key && !(await runLeaveGuard('internal'))) return
    const siblingsBefore = tabs.filter(
      (item) =>
        item.menuKey === tab.menuKey &&
        item.closable &&
        (item.scopeKey ?? '') === (tab.scopeKey ?? ''),
    )
    const index = siblingsBefore.findIndex((item) => item.key === tab.key)
    const next = tabs.filter((item) => item.key !== tab.key)
    setTabs(next)
    if (tab.key !== currentTab.key) return
    if (tab.key.startsWith('qc-issues:')) {
      if (queueContext && queueContext.menuKey === tab.menuKey) {
        navigate(queueContext.listPath)
        return
      }
    }
    const remaining = siblingsBefore.filter((item) => item.key !== tab.key)
    const fallbackDetail =
      remaining[Math.max(0, index - 1)]?.path ?? remaining[0]?.path
    if (fallbackDetail) {
      navigate(fallbackDetail)
      return
    }
    if (queueContext && queueContext.menuKey === tab.menuKey) {
      navigate(queueContext.listPath)
      return
    }
    const menu = session.menus.find((item) => item.key === tab.menuKey)
    navigate(menu?.path ?? homeFor(session))
  }

  const activeMenu = queueContext
    ? session.menus.find((menu) =>
        queueContext.type
          ? menu.key === `qc-${queueContext.type}`
          : menu.key === 'doctor-patients',
      )
    : session.menus.find((menu) => menu.key === currentTab.menuKey) ??
      resolveMenu(session, location.pathname)
  const isEmbed = session.channel === 'embed'
  const roleSuffix = session.user.roleName.split('·').pop() ?? session.user.roleName

  return (
    <div className="workbench">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <Activity size={18} />
          </span>
          {session.workbench === 'doctor' ? '环节质控' : '终末质控'}
        </div>
        <nav className="topbar-nav" aria-label="工作菜单">
          {session.menus
            .filter(
              (menu) =>
                !(
                  session.workbench === 'doctor' &&
                  menu.key === 'doctor-patients'
                ),
            )
            .map((menu) => {
            const Icon = iconMap[menu.icon as keyof typeof iconMap] ?? FileText
            const active = activeMenu?.key === menu.key
            const badge =
              menu.key === 'qc-scheduled'
                ? scheduledBadge
                : menu.key === 'qc-outpatient'
                  ? rectifyReviewBadge.outpatient
                  : menu.key === 'qc-inpatient'
                    ? rectifyReviewBadge.inpatient
                    : menu.badge
            return (
              <button
                key={menu.key}
                type="button"
                className={`menu-item ${active ? 'active' : ''}`}
                onClick={() => void guardedNavigate(menu.path)}
              >
                <Icon size={15} />
                <span>{menu.label}</span>
                {badge ? <span className="menu-badge">{badge}</span> : null}
              </button>
            )
          })}
        </nav>
        <div className="topbar-meta">
          <div className="user-chip">
            <span className="avatar">{session.user.name.slice(0, 1)}</span>
            <span>
              {session.user.name} · {session.user.deptName} · {roleSuffix}
            </span>
          </div>
          <button
            className="btn sm"
            type="button"
            onClick={async () => {
              if (!(await runLeaveGuard('his'))) return
              logout()
              navigate(getLoginPath())
            }}
          >
            <LogOut size={13} />
            {isEmbed ? '返回HIS' : '退出登录'}
          </button>
        </div>
      </header>

      <div className="shell-body">
        <main className="workspace">
          {queueContext ? (
            <div
              className="tabbar queue-tabbar"
              role="tablist"
              aria-label="工作队列"
              data-ann={
                queueContext.workbench === 'doctor'
                  ? 'doctor-patient-tabs'
                  : 'qc-record-tabs'
              }
            >
              {queueMenus.map((menu) => (
                <button
                  key={menu.key}
                  type="button"
                  role="tab"
                  aria-selected={queueContext.menuKey === menu.key}
                  className={`workspace-tab queue-tab ${
                    queueContext.menuKey === menu.key ? 'active' : ''
                  }`}
                  onClick={() => void guardedNavigate(menu.path)}
                >
                  <span>{menu.label}</span>
                  {menu.queue === 'rectification' ||
                  menu.queue === 'rectify' ? (
                    menu.alert != null ? (
                      <em
                        className="queue-tab-alert"
                        title={`${menu.alertLabel ?? '待处理'} ${menu.alert} 条`}
                      >
                        {menu.alert}
                      </em>
                    ) : null
                  ) : (
                    <>
                      {menu.count != null ? (
                        <em className="queue-tab-count">{menu.count}</em>
                      ) : null}
                      {menu.alert ? (
                        <em
                          className="queue-tab-alert"
                          title={`${menu.alertLabel ?? '待处理'} ${menu.alert} 条`}
                        >
                          ({menu.alert})
                        </em>
                      ) : null}
                    </>
                  )}
                </button>
              ))}
            </div>
          ) : null}
          {queueContext ? (
            <div
              className="tabbar page-tabbar"
              role="tablist"
              aria-label="工作区页签"
            >
              {visiblePageTabs.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={tab.key === currentTab.key}
                  className={`workspace-tab page-tab ${
                    tab.key === currentTab.key ? 'active' : ''
                  }`}
                  onClick={() => openTab(tab)}
                >
                  {tab.label}
                  {tab.closable ? (
                    <span
                      className="tab-close"
                      role="button"
                      tabIndex={0}
                      aria-label={`关闭 ${tab.label}`}
                      onClick={(event) => {
                        event.stopPropagation()
                        void closeTab(tab)
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.stopPropagation()
                          void closeTab(tab)
                        }
                      }}
                    >
                      <X size={12} />
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          ) : visibleScheduledTabs.length > 0 ? (
            <div
              className="tabbar page-tabbar"
              role="tablist"
              aria-label="工作区页签"
            >
              {visibleScheduledTabs.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={tab.key === currentTab.key}
                  className={`workspace-tab page-tab ${
                    tab.key === currentTab.key ? 'active' : ''
                  }`}
                  onClick={() => openTab(tab)}
                >
                  {tab.label}
                  {tab.closable ? (
                    <span
                      className="tab-close"
                      role="button"
                      tabIndex={0}
                      aria-label={`关闭 ${tab.label}`}
                      onClick={(event) => {
                        event.stopPropagation()
                        void closeTab(tab)
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.stopPropagation()
                          void closeTab(tab)
                        }
                      }}
                    >
                      <X size={12} />
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          ) : fallbackVisibleTabs.length > 0 ? (
            <div className="tabbar" role="tablist" aria-label="工作区页签">
              {fallbackVisibleTabs.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={tab.key === currentTab.key}
                  className={`workspace-tab ${
                    tab.key === currentTab.key ? 'active' : ''
                  }`}
                  onClick={() => openTab(tab)}
                >
                  {tab.label}
                  {tab.closable ? (
                    <span
                      className="tab-close"
                      role="button"
                      tabIndex={0}
                      aria-label={`关闭 ${tab.label}`}
                      onClick={(event) => {
                        event.stopPropagation()
                        void closeTab(tab)
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.stopPropagation()
                          void closeTab(tab)
                        }
                      }}
                    >
                      <X size={12} />
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          ) : null}
          <div className="content-area">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
