import {
  Activity,
  BarChart3,
  BedDouble,
  ChevronRight,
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
import { useAuth } from './AppProviders'

const iconMap = {
  users: Users,
  message: MessageSquareText,
  activity: Activity,
  file: FileText,
  chart: BarChart3,
  stethoscope: Stethoscope,
  bed: BedDouble,
  clock: Clock3,
  shield: ShieldCheck,
  settings: Settings,
}

interface WorkspaceTab {
  key: string
  label: string
  path: string
  closable: boolean
}

function homeFor(session: AuthSession) {
  if (session.workbench === 'doctor') return '/doctor/patients'
  return session.menus.find((menu) => menu.key === 'qc-overview')?.path ?? session.menus[0]?.path
}

function resolveMenu(session: AuthSession, pathname: string): MenuItem | undefined {
  const systemMenu = session.menus.find((menu) => menu.key === 'system')
  if (systemMenu && pathname.startsWith('/qc/system/')) return systemMenu
  return [...session.menus]
    .sort((a, b) => b.path.length - a.path.length)
    .find((menu) => pathname === menu.path || pathname.startsWith(`${menu.path}/`))
}

function resolveTab(session: AuthSession, pathname: string): WorkspaceTab {
  const recordMatch = pathname.match(/^\/doctor\/records\/([^/]+)/)
  if (recordMatch) {
    return {
      key: `record:${recordMatch[1]}`,
      label: `病历 ${recordMatch[1]}`,
      path: pathname,
      closable: true,
    }
  }
  const menu = resolveMenu(session, pathname)
  if (menu) {
    return {
      key: menu.key,
      label: menu.label,
      path: menu.path,
      closable: session.workbench !== 'doctor' || menu.key !== 'doctor-patients',
    }
  }
  return {
    key: `route:${pathname}`,
    label: '工作区',
    path: pathname,
    closable: true,
  }
}

export function Shell() {
  const { session, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [tabs, setTabs] = useState<WorkspaceTab[]>([])

  const currentTab = useMemo(
    () => (session ? resolveTab(session, location.pathname) : null),
    [session, location.pathname],
  )

  useEffect(() => {
    if (!session || !currentTab) return
    setTabs((current) => {
      const fixed = homeFor(session)
      const base =
        current.length > 0
          ? current
          : [
              {
                key: session.workbench === 'doctor' ? 'doctor-patients' : 'home',
                label: session.workbench === 'doctor' ? '患者列表' : '工作台',
                path: fixed ?? currentTab.path,
                closable: false,
              },
            ]
      const exists = base.some((tab) => tab.key === currentTab.key)
      return exists
        ? base.map((tab) =>
            tab.key === currentTab.key ? { ...tab, path: currentTab.path } : tab,
          )
        : [...base, currentTab]
    })
  }, [session, currentTab])

  if (!session || !currentTab) return null

  const closeTab = (tab: WorkspaceTab) => {
    if (!tab.closable) return
    const index = tabs.findIndex((item) => item.key === tab.key)
    const next = tabs.filter((item) => item.key !== tab.key)
    setTabs(next)
    if (location.pathname === tab.path) {
      const fallback = next[Math.max(0, index - 1)] ?? next[0]
      navigate(fallback?.path ?? homeFor(session) ?? '/')
    }
  }

  const activeMenu = resolveMenu(session, location.pathname)
  const isEmbed = session.channel === 'embed'

  return (
    <div className="workbench">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <Activity size={18} />
          </span>
          AI病历质控系统
        </div>
        <div className="workspace-switch">
          <span>{session.workbench === 'doctor' ? '医生工作台' : '质控管理工作台'}</span>
        </div>
        <div className="topbar-meta">
          <span className="dept">{session.user.deptName}</span>
          <div className="user-chip">
            <span className="avatar">{session.user.name.slice(0, 1)}</span>
            <span>
              {session.user.name} · {session.user.roleName}
            </span>
          </div>
          <button
            className="btn sm"
            type="button"
            onClick={() => {
              logout()
              navigate('/login')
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
              return (
                <button
                  key={menu.key}
                  type="button"
                  className={`menu-item ${active ? 'active' : ''}`}
                  onClick={() => navigate(menu.path)}
                >
                  <Icon size={16} />
                  <span>{menu.label}</span>
                  {menu.badge ? <span className="menu-badge">{menu.badge}</span> : null}
                  {active && !menu.badge ? (
                    <ChevronRight size={13} style={{ marginLeft: 'auto' }} />
                  ) : null}
                </button>
              )
            })}
          </nav>
          <div className="sidebar-footer">
            {session.user.deptName} · {session.user.account}
          </div>
        </aside>

        <main className="workspace">
          <div className="tabbar" role="tablist" aria-label="工作区页签">
            {tabs.map((tab) => (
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
