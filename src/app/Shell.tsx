import {
  Activity,
  BarChart3,
  BedDouble,
  ChevronRight,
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
import type { AuthSession, MenuItem } from '../types'
import { dataService } from '../services/dataService'
import { getLoginPath } from '../services/authService'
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
  closable: boolean
}

function homeFor(session: AuthSession) {
  if (session.workbench === 'doctor') return '/doctor/patients'
  return session.menus.find((menu) => menu.key === 'qc-overview')?.path ?? session.menus[0]?.path
}

function rootMenuFor(session: AuthSession) {
  const home = homeFor(session)
  return session.menus.find((menu) => menu.path === home) ?? session.menus[0]
}

function localDateKey(value: Date = new Date()) {
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`
}

function resolveMenu(session: AuthSession, pathname: string): MenuItem | undefined {
  const path = pathname.split(/[?#]/, 1)[0]
  const systemMenu = session.menus.find((menu) => menu.key === 'system')
  if (systemMenu && path.startsWith('/qc/system/')) return systemMenu
  const scheduledMenu = session.menus.find((menu) => menu.key === 'qc-scheduled')
  if (scheduledMenu && path.startsWith('/qc/scheduled-runs/')) return scheduledMenu
  if (scheduledMenu && path.startsWith('/qc/tasks')) return scheduledMenu
  return [...session.menus]
    .sort((a, b) => b.path.length - a.path.length)
    .find((menu) => path === menu.path || path.startsWith(`${menu.path}/`))
}

function resolveTab(
  session: AuthSession,
  pathname: string,
  search: string,
): WorkspaceTab {
  const rootMenu = rootMenuFor(session)
  const recordMatch = pathname.match(/^\/doctor\/records\/([^/]+)/)
  if (recordMatch) {
    const returnTo = new URLSearchParams(search).get('returnTo') ?? ''
    const contextMenu = returnTo ? resolveMenu(session, returnTo) : undefined
    return {
      key: `record:${recordMatch[1]}`,
      label: `病历 ${recordMatch[1]}`,
      path: `${pathname}${search}`,
      menuKey: contextMenu?.key ?? rootMenu?.key ?? 'home',
      closable: true,
    }
  }
  const qcRecordMatch = pathname.match(/^\/qc\/records\/([^/]+)/)
  if (qcRecordMatch) {
    const returnTo = new URLSearchParams(search).get('returnTo') ?? ''
    const contextMenu = returnTo ? resolveMenu(session, returnTo) : undefined
    return {
      key: `qc-record:${qcRecordMatch[1]}`,
      label: `病历 ${qcRecordMatch[1]}`,
      path: `${pathname}${search}`,
      menuKey: contextMenu?.key ?? rootMenu?.key ?? 'home',
      closable: true,
    }
  }
  const scheduledRunMatch = pathname.match(/^\/qc\/scheduled-runs\/([^/]+)/)
  if (scheduledRunMatch) {
    const scheduledMenu = session.menus.find((menu) => menu.key === 'qc-scheduled')
    if (scheduledMenu) {
      return {
        key: 'qc-scheduled-detail',
        label: '批次详情',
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
  const [messageBadge, setMessageBadge] = useState(0)
  const [scheduledBadge, setScheduledBadge] = useState(0)
  const [rectifyReviewBadge, setRectifyReviewBadge] = useState({
    outpatient: 0,
    inpatient: 0,
  })

  const currentTab = useMemo(
    () => (session ? resolveTab(session, location.pathname, location.search) : null),
    [session, location.pathname, location.search],
  )

  useEffect(() => {
    if (!session || !currentTab) return
    setTabs((current) => {
      const fixedMenu = rootMenuFor(session)
      const fixed = fixedMenu?.path ?? homeFor(session)
      const base = [...current]
      if (base.length === 0) {
        base.push({
          key: fixedMenu?.key ?? (session.workbench === 'doctor' ? 'doctor-patients' : 'qc-overview'),
          label: fixedMenu?.label ?? (session.workbench === 'doctor' ? '患者列表' : '质控总览'),
          path: fixed ?? currentTab.path,
          menuKey: fixedMenu?.key ?? currentTab.menuKey,
          closable: false,
        })
      }
      const activeMenu = session.menus.find((menu) => menu.key === currentTab.menuKey)
      if (activeMenu && !base.some((tab) => tab.key === activeMenu.key)) {
        base.push({
          key: activeMenu.key,
          label: activeMenu.label,
          path: activeMenu.path,
          menuKey: activeMenu.key,
          closable: false,
        })
      }
      const exists = base.some((tab) => tab.key === currentTab.key)
      return exists
        ? base.map((tab) =>
            tab.key === currentTab.key ? { ...tab, path: currentTab.path } : tab,
          )
        : [...base, currentTab]
    })
  }, [session, currentTab])

  useEffect(() => {
    if (session?.workbench !== 'doctor') return
    const refresh = () => {
      dataService
        .listMessages()
        .then((messages) => {
          const latestByLsh = new Map<string, (typeof messages)[number]>()
          messages
            .slice()
            .sort((a, b) => b.roundNo - a.roundNo)
            .forEach((message) => {
              if (!latestByLsh.has(message.lsh)) latestByLsh.set(message.lsh, message)
            })
          setMessageBadge(
            Array.from(latestByLsh.values()).filter((message) => message.status === '待整改')
              .length,
          )
        })
        .catch(() => undefined)
    }
    refresh()
    window.addEventListener('qc:messages-changed', refresh)
    return () => window.removeEventListener('qc:messages-changed', refresh)
  }, [session])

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

  if (!session || !currentTab) return null

  const closeTab = (tab: WorkspaceTab) => {
    if (!tab.closable) return
    const siblings = tabs.filter((item) => item.menuKey === tab.menuKey)
    const index = siblings.findIndex((item) => item.key === tab.key)
    const next = tabs.filter((item) => item.key !== tab.key)
    setTabs(next)
    if (location.pathname === tab.path) {
      const nextSiblings = next.filter((item) => item.menuKey === tab.menuKey)
      const fallback =
        nextSiblings[Math.max(0, index - 1)] ??
        nextSiblings[0] ??
        session.menus.find((menu) => menu.key === tab.menuKey)?.path
      navigate(fallback?.path ?? homeFor(session) ?? '/')
    }
  }

  const activeMenu =
    session.menus.find((menu) => menu.key === currentTab.menuKey) ??
    resolveMenu(session, location.pathname)
  const visibleTabs = tabs.filter((tab) => tab.menuKey === currentTab.menuKey)
  const isEmbed = session.channel === 'embed'
  const roleSuffix = session.user.roleName.split('·').pop() ?? session.user.roleName

  return (
    <div className="workbench">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <Activity size={18} />
          </span>
          病历智能质控系统
        </div>
        <div className="workspace-switch">
          <span>{session.workbench === 'doctor' ? '医生工作台' : '质控管理工作台'}</span>
        </div>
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
            onClick={() => {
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
        <aside className="sidebar">
          <div className="sidebar-label">工作菜单</div>
          <nav className="menu-list" aria-label="工作菜单">
            {session.menus.map((menu) => {
              const Icon = iconMap[menu.icon as keyof typeof iconMap] ?? FileText
              const active = activeMenu?.key === menu.key
              const badge =
                menu.key === 'doctor-messages'
                  ? messageBadge
                  : menu.key === 'qc-scheduled'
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
                  onClick={() => navigate(menu.path)}
                >
                  <Icon size={16} />
                  <span>{menu.label}</span>
                  {badge ? <span className="menu-badge">{badge}</span> : null}
                  {active && !badge ? (
                    <ChevronRight size={13} style={{ marginLeft: 'auto' }} />
                  ) : null}
                </button>
              )
            })}
          </nav>
        </aside>

        <main className="workspace">
          <div className="tabbar" role="tablist" aria-label="工作区页签">
            {visibleTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={tab.key === currentTab.key}
                className={`workspace-tab ${tab.key === currentTab.key ? 'active' : ''}`}
                onClick={() => navigate(tab.path)}
              >
                {tab.label}
                {tab.closable ? (
                  <span
                    className="tab-close"
                    role="button"
                    tabIndex={0}
                    aria-label={`关闭${tab.label}`}
                    onClick={(event) => {
                      event.stopPropagation()
                      closeTab(tab)
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.stopPropagation()
                        closeTab(tab)
                      }
                    }}
                  >
                    <X size={12} />
                  </span>
                ) : null}
              </button>
            ))}
          </div>
          <div className="content-area">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
