import {
  Building2,
  ChevronDown,
  ChevronRight,
  Pencil,
  Plus,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  UserCog,
  Users,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAuth, useToast } from '../app/AppProviders'
import {
  EmptyState,
  ErrorState,
  LoadingState,
  Modal,
  StatusTag,
  TablePagination,
} from '../components/ui'
import { dataService } from '../services/dataService'
import type {
  MenuPermissionRow,
  OrgCampusRow,
  OrgDepartmentRow,
  OrganizationSourceMode,
  PermissionCode,
  RoleCode,
  RoleDataScope,
  RoleRow,
  RoleScope,
  SystemUserRow,
} from '../types'

const sections = [
  { key: 'users', label: '用户管理', icon: Users },
  { key: 'roles', label: '角色管理', icon: UserCog },
  { key: 'org', label: '组织管理', icon: Building2 },
] as const

const dataScopeLabels: Record<RoleDataScope, string> = {
  all: '全院',
  campus: '本院区',
  dept: '本科室',
  self: '仅本人',
}

type SectionKey = (typeof sections)[number]['key']

function PageHeading() {
  return (
    <div className="page-heading">
      <div>
        <h1>系统管理</h1>
      </div>
    </div>
  )
}

function Switch({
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
      title={disabled ? (disabledTitle ?? '当前角色仅可查看') : label}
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

function menuOperateKeys(menu: MenuPermissionRow) {
  if (menu.operateKeys?.length) return menu.operateKeys
  return menu.operateKey ? [menu.operateKey as PermissionCode] : []
}

export function SystemPage() {
  const { can, session } = useAuth()
  const { push } = useToast()
  const navigate = useNavigate()
  const { section: rawSection } = useParams()
  const canEdit = can('system.edit')

  const [orgSourceMode, setOrgSourceMode] = useState<OrganizationSourceMode>(() =>
    window.localStorage.getItem('qc_mock_org_source_mode_v1') === 'local_config'
      ? 'local_config'
      : 'hospital_sync',
  )
  const visibleSections = useMemo(
    () => sections.filter((item) => item.key !== 'org' || orgSourceMode === 'local_config'),
    [orgSourceMode],
  )
  const section = (visibleSections.find((item) => item.key === rawSection)?.key ??
    'users') as SectionKey

  const [users, setUsers] = useState<SystemUserRow[]>([])
  const [roles, setRoles] = useState<RoleRow[]>([])
  const [menus, setMenus] = useState<MenuPermissionRow[]>([])
  const [orgCampuses, setOrgCampuses] = useState<OrgCampusRow[]>([])
  const [orgDepartments, setOrgDepartments] = useState<OrgDepartmentRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [roleFilter, setRoleFilter] = useState('all')
  const [campusFilter, setCampusFilter] = useState('')
  const [deptFilter, setDeptFilter] = useState('')
  const [expandedCampuses, setExpandedCampuses] = useState<Set<string>>(new Set())
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  const [bindTarget, setBindTarget] = useState<SystemUserRow | null>(null)
  const [bindRole, setBindRole] = useState('')

  const [selectedRoleCode, setSelectedRoleCode] = useState<RoleCode>('qc_director')
  const [rolePermissionKeys, setRolePermissionKeys] = useState<Set<string>>(new Set())
  const [savedRolePermissionKeys, setSavedRolePermissionKeys] = useState<Set<string>>(
    new Set(),
  )
  const [roleDataScope, setRoleDataScope] = useState<RoleDataScope>('self')
  const [savedRoleDataScope, setSavedRoleDataScope] = useState<RoleDataScope>('self')
  const [roleEditing, setRoleEditing] = useState(false)
  const [rolePermissionLoading, setRolePermissionLoading] = useState(false)
  const [roleEditor, setRoleEditor] = useState<{
    scope: RoleScope
    dataScope: RoleDataScope
    name: string
    description: string
    status: RoleRow['status']
  } | null>(null)

  const [orgCampusFilter, setOrgCampusFilter] = useState('all')
  const [orgPage, setOrgPage] = useState(1)
  const [orgPageSize, setOrgPageSize] = useState(20)
  const [deptEditor, setDeptEditor] = useState<{
    mode: 'new' | 'edit'
    id?: string
    deptCode?: string
    campusCode: string
    name: string
    enabled: boolean
  } | null>(null)
  const [campusEditor, setCampusEditor] = useState<{
    mode: 'new' | 'edit'
    id?: string
    campusCode?: string
    name: string
    enabled: boolean
  } | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'campus' | 'dept'
    id: string
    name: string
    blockedReason?: string
  } | null>(null)

  const load = () => {
    setLoading(true)
    setError('')
    Promise.all([
      dataService.listSystemUsers(),
      dataService.listRoles(),
      dataService.listMenuPermissions(),
      dataService.listOrgCampuses(),
      dataService.listOrgDepartments(),
      dataService.getOrganizationSourceMode(),
    ])
      .then(
        ([
          nextUsers,
          nextRoles,
          nextMenus,
          nextCampuses,
          nextDepartments,
          nextOrgSourceMode,
        ]) => {
        setUsers(nextUsers)
        setRoles(nextRoles)
        setMenus(nextMenus)
        setOrgCampuses(nextCampuses)
        setOrgDepartments(nextDepartments)
        setOrgSourceMode(nextOrgSourceMode)
        setExpandedCampuses(new Set(nextCampuses.map((campus) => campus.campusCode)))
      },
      )
      .catch((reason) => setError(reason instanceof Error ? reason.message : '加载失败'))
      .finally(() => setLoading(false))
  }

  useEffect(load, [])

  useEffect(() => {
    if (rawSection === 'org' && orgSourceMode === 'hospital_sync') {
      navigate('/qc/system/users', { replace: true })
    }
  }, [navigate, orgSourceMode, rawSection])

  useEffect(() => {
    if (section !== 'roles') return
    let active = true
    setRolePermissionLoading(true)
    dataService
      .getRolePermissions(selectedRoleCode)
      .then((permissions) => {
        if (!active) return
        const next = new Set(permissions)
        setRolePermissionKeys(next)
        setSavedRolePermissionKeys(new Set(next))
        setRoleEditing(false)
      })
      .finally(() => {
        if (active) setRolePermissionLoading(false)
      })
    return () => {
      active = false
    }
  }, [section, selectedRoleCode])

  useEffect(() => {
    setPage(1)
  }, [search, statusFilter, roleFilter, campusFilter, deptFilter])

  useEffect(() => {
    setOrgPage(1)
  }, [orgCampusFilter])

  const deptUserCounts = useMemo(() => {
    const counts = new Map<string, number>()
    users.forEach((user) =>
      counts.set(user.deptCode, (counts.get(user.deptCode) ?? 0) + 1),
    )
    return counts
  }, [users])

  const campusUserCounts = useMemo(() => {
    const counts = new Map<string, number>()
    users.forEach((user) =>
      counts.set(user.campusCode, (counts.get(user.campusCode) ?? 0) + 1),
    )
    return counts
  }, [users])

  const filteredUsers = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    return users.filter((user) => {
      const matchesKeyword =
        !keyword ||
        user.name.toLowerCase().includes(keyword) ||
        user.userNo.toLowerCase().includes(keyword) ||
        user.dept.toLowerCase().includes(keyword) ||
        user.roles.toLowerCase().includes(keyword)
      return (
        matchesKeyword &&
        (statusFilter === 'all' || user.status === statusFilter) &&
        (roleFilter === 'all' || user.roles === roleFilter) &&
        (!campusFilter || user.campusCode === campusFilter) &&
        (!deptFilter || user.deptCode === deptFilter)
      )
    })
  }, [campusFilter, deptFilter, roleFilter, search, statusFilter, users])

  const pagedUsers = useMemo(
    () => filteredUsers.slice((page - 1) * pageSize, page * pageSize),
    [filteredUsers, page, pageSize],
  )

  const filteredOrgDepartments = useMemo(
    () =>
      orgDepartments.filter(
        (department) =>
          orgCampusFilter === 'all' || department.campusCode === orgCampusFilter,
      ),
    [orgCampusFilter, orgDepartments],
  )

  const pagedOrgDepartments = useMemo(
    () => filteredOrgDepartments.slice((orgPage - 1) * orgPageSize, orgPage * orgPageSize),
    [filteredOrgDepartments, orgPage, orgPageSize],
  )

  const selectedRole = roles.find((role) => role.code === selectedRoleCode)
  const selectedCampus = orgCampuses.find(
    (campus) => campus.campusCode === orgCampusFilter,
  )

  useEffect(() => {
    const scope = selectedRole?.dataScope ?? 'self'
    setRoleDataScope(scope)
    setSavedRoleDataScope(scope)
  }, [selectedRole?.dataScope, selectedRoleCode])

  const selectedRoleWorkbench =
    selectedRole?.scope === '医生工作台' ? 'doctor' : 'management'

  const visibleMenus = useMemo(
    () => menus.filter((menu) => menu.workbench === selectedRoleWorkbench),
    [menus, selectedRoleWorkbench],
  )

  const menuGroups = useMemo(() => {
    const groups = new Map<string, MenuPermissionRow[]>()
    visibleMenus.forEach((menu) => {
      const current = groups.get(menu.module) ?? []
      current.push(menu)
      groups.set(menu.module, current)
    })
    return Array.from(groups.entries())
  }, [visibleMenus])

  const roleGroups = useMemo(
    () => [
      {
        label: '医生工作台' as RoleScope,
        roles: roles.filter((role) => role.scope === '医生工作台'),
      },
      {
        label: '质控管理工作台' as RoleScope,
        roles: roles.filter((role) => role.scope === '质控管理工作台'),
      },
    ],
    [roles],
  )

  const roleNoByName = useMemo(
    () => new Map(roles.map((role) => [role.name, role.roleNo])),
    [roles],
  )

  const roleScopeByName = useMemo(
    () => new Map(roles.map((role) => [role.name, role.dataScope])),
    [roles],
  )

  const selectedMenuCount = visibleMenus.filter((menu) =>
    rolePermissionKeys.has(menu.viewKey),
  ).length
  const selectedOperateCount = visibleMenus.filter(
    (menu) => {
      const keys = menuOperateKeys(menu)
      return keys.length > 0 && keys.every((key) => rolePermissionKeys.has(key))
    },
  ).length

  const rolePermissionDirty = useMemo(() => {
    if (rolePermissionKeys.size !== savedRolePermissionKeys.size) return true
    return Array.from(rolePermissionKeys).some(
      (permission) => !savedRolePermissionKeys.has(permission),
    )
  }, [rolePermissionKeys, savedRolePermissionKeys])

  const toggleCampus = (campusCode: string) => {
    setExpandedCampuses((current) => {
      const next = new Set(current)
      if (next.has(campusCode)) next.delete(campusCode)
      else next.add(campusCode)
      return next
    })
  }

  const selectAllUsers = () => {
    setCampusFilter('')
    setDeptFilter('')
  }

  const selectCampus = (campusCode: string) => {
    setCampusFilter(campusCode)
    setDeptFilter('')
  }

  const selectDept = (campusCode: string, deptCode: string) => {
    setCampusFilter(campusCode)
    setDeptFilter(deptCode)
  }

  const toggleRoleView = (menu: MenuPermissionRow) => {
    setRolePermissionKeys((current) => {
      const next = new Set(current)
      if (next.has(menu.viewKey)) {
        next.delete(menu.viewKey)
        menuOperateKeys(menu).forEach((key) => next.delete(key))
      } else {
        next.add(menu.viewKey)
      }
      return next
    })
  }

  const toggleRoleOperate = (menu: MenuPermissionRow) => {
    const operateKeys = menuOperateKeys(menu)
    if (operateKeys.length === 0) return
    setRolePermissionKeys((current) => {
      const next = new Set(current)
      const allChecked = operateKeys.every((key) => next.has(key))
      if (allChecked) {
        operateKeys.forEach((key) => next.delete(key))
      } else {
        next.add(menu.viewKey)
        operateKeys.forEach((key) => next.add(key))
      }
      return next
    })
  }

  const saveRolePermissions = () => {
    const permissions = new Set<string>()
    visibleMenus.forEach((menu) => {
      if (!rolePermissionKeys.has(menu.viewKey)) return
      permissions.add(menu.viewKey)
      menuOperateKeys(menu).forEach((key) => {
        if (rolePermissionKeys.has(key)) permissions.add(key)
      })
    })
    if (
      session?.user.roleCode === selectedRoleCode &&
      !permissions.has('system.view')
    ) {
      push('不能移除当前角色自身的系统管理查看权限')
      return
    }
    const scopeChanged = roleDataScope !== savedRoleDataScope
    Promise.resolve()
      .then(() =>
        scopeChanged
          ? dataService.saveRoleDataScope(selectedRoleCode, roleDataScope)
          : undefined,
      )
      .then((nextRoles) => {
        if (nextRoles) setRoles(nextRoles)
        return dataService.saveRolePermissions(
          selectedRoleCode,
          Array.from(permissions) as PermissionCode[],
        )
      })
      .then(() => {
        setSavedRolePermissionKeys(new Set(permissions))
        setSavedRoleDataScope(roleDataScope)
        setRoleEditing(false)
        push('角色权限与数据范围已保存，重新登录后生效')
      })
      .catch((reason) => push(reason instanceof Error ? reason.message : '保存失败'))
  }

  const cancelRolePermissionEdit = () => {
    setRolePermissionKeys(new Set(savedRolePermissionKeys))
    setRoleDataScope(savedRoleDataScope)
    setRoleEditing(false)
  }

  const saveRole = () => {
    if (!roleEditor) return
    if (!roleEditor.name.trim()) {
      push('请填写角色名称')
      return
    }
    dataService
      .createRole(roleEditor)
      .then((role) => {
        setRoles((current) => [...current, role])
        setSelectedRoleCode(role.code)
        setRoleEditor(null)
        push('角色已新增，请继续配置权限')
      })
      .catch((reason) => push(reason instanceof Error ? reason.message : '新增失败'))
  }

  const setRoleStatus = (role: RoleRow) => {
    if (session?.user.roleCode === role.code) {
      push('不能停用当前登录角色')
      return
    }
    const status = role.status === '启用' ? '停用' : '启用'
    dataService
      .setRoleStatus(role.code, status)
      .then((nextRoles) => {
        setRoles(nextRoles)
        push(status === '启用' ? '角色已启用' : '角色已停用')
      })
      .catch((reason) => push(reason instanceof Error ? reason.message : '操作失败'))
  }

  const saveDepartment = () => {
    if (!deptEditor) return
    const campusCode = deptEditor.campusCode
    const name = deptEditor.name.trim()
    if (!campusCode || !name) {
      push('请填写院区和科室名称')
      return
    }
    if (!orgCampuses.some((item) => item.campusCode === campusCode)) {
      push('请选择已有院区，或先新增院区')
      return
    }
    const duplicated = orgDepartments.some(
      (department) =>
        department.id !== deptEditor.id &&
        department.campusCode === campusCode &&
        department.name === name,
    )
    if (duplicated) {
      push('该院区下已存在同名科室')
      return
    }
    const department: OrgDepartmentRow = {
      id: deptEditor.id ?? `org-dept-${Date.now()}`,
      deptCode: deptEditor.deptCode ?? `D-LOCAL-${Date.now()}`,
      campusCode,
      name,
      enabled: deptEditor.enabled,
    }
    dataService
      .saveOrgDepartment(department)
      .then((nextDepartments) => {
        setOrgDepartments(nextDepartments)
        setExpandedCampuses((current) => new Set([...current, campusCode]))
        setDeptEditor(null)
        push(deptEditor.mode === 'new' ? '科室已新增' : '科室已保存')
        return dataService.listSystemUsers()
      })
      .then((nextUsers) => setUsers(nextUsers))
      .catch((reason) => push(reason instanceof Error ? reason.message : '保存失败'))
  }

  const saveCampus = () => {
    if (!campusEditor) return
    const name = campusEditor.name.trim()
    if (!name) {
      push('请填写院区名称')
      return
    }
    const duplicated = orgCampuses.some(
      (campus) => campus.id !== campusEditor.id && campus.name === name,
    )
    if (duplicated) {
      push('已存在同名院区')
      return
    }
    const campus: OrgCampusRow = {
      id: campusEditor.id ?? `org-campus-${Date.now()}`,
      campusCode: campusEditor.campusCode ?? `C-LOCAL-${Date.now()}`,
      name,
      enabled: campusEditor.enabled,
    }
    dataService
      .saveOrgCampus(campus)
      .then((nextCampuses) => {
        setOrgCampuses(nextCampuses)
        setExpandedCampuses(
          (current) => new Set([...current, campus.campusCode]),
        )
        setCampusEditor(null)
        push(campusEditor.mode === 'new' ? '院区已新增' : '院区已保存')
        return dataService.listOrgDepartments()
      })
      .then((nextDepartments) => {
        setOrgDepartments(nextDepartments)
        return dataService.listSystemUsers()
      })
      .then(setUsers)
      .catch((reason) => push(reason instanceof Error ? reason.message : '保存失败'))
  }

  const confirmDelete = () => {
    if (!deleteTarget || deleteTarget.blockedReason) return
    const request =
      deleteTarget.kind === 'campus'
        ? dataService.deleteOrgCampus(deleteTarget.id).then((nextCampuses) => {
            setOrgCampuses(nextCampuses)
            if (orgCampusFilter === deleteTarget.name) setOrgCampusFilter('all')
          })
        : dataService.deleteOrgDepartment(deleteTarget.id).then((nextDepartments) => {
            setOrgDepartments(nextDepartments)
          })
    request
      .then(() => {
        setDeleteTarget(null)
        push(deleteTarget.kind === 'campus' ? '院区已删除' : '科室已删除')
      })
      .catch((reason) => push(reason instanceof Error ? reason.message : '删除失败'))
  }

  const setUserStatus = (user: SystemUserRow) => {
    const status = user.status === '启用' ? '停用' : '启用'
    dataService
      .setSystemUserStatus(user.id, status)
      .then(() => {
        setUsers((current) =>
          current.map((item) => (item.id === user.id ? { ...item, status } : item)),
        )
        push(status === '启用' ? '用户已启用' : '用户已停用')
      })
      .catch((reason) => push(reason instanceof Error ? reason.message : '操作失败'))
  }

  return (
    <div className="page-stack system-page">
      <PageHeading />

      <section className="panel system-shell">
        <div className="sub-tabs system-tabs">
          {visibleSections.map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.key}
                className={`sub-tab ${section === item.key ? 'active' : ''}`}
                type="button"
                onClick={() => navigate(`/qc/system/${item.key}`)}
              >
                <Icon size={13} />
                {item.label}
              </button>
            )
          })}
          <div className="system-org-mode">
            <span>组织来源</span>
            <div className="segmented small">
              <button
                className={orgSourceMode === 'hospital_sync' ? 'active' : ''}
                type="button"
                disabled={!canEdit}
                onClick={() => {
                  if (orgSourceMode === 'hospital_sync') return
                  dataService
                    .saveOrganizationSourceMode('hospital_sync')
                    .then(() => {
                      setOrgSourceMode('hospital_sync')
                      navigate('/qc/system/users')
                    })
                    .catch((reason) =>
                      push(reason instanceof Error ? reason.message : '保存失败'),
                    )
                }}
              >
                院方同步
              </button>
              <button
                className={orgSourceMode === 'local_config' ? 'active' : ''}
                type="button"
                disabled={!canEdit}
                onClick={() => {
                  if (orgSourceMode === 'local_config') return
                  dataService
                    .saveOrganizationSourceMode('local_config')
                    .then(() => setOrgSourceMode('local_config'))
                    .catch((reason) =>
                      push(reason instanceof Error ? reason.message : '保存失败'),
                    )
                }}
              >
                本地配置
              </button>
            </div>
          </div>
        </div>

        {loading ? (
          <LoadingState />
        ) : error ? (
          <ErrorState description={error} onRetry={load} />
        ) : (
          <div className="system-body">
            {section === 'users' ? (
              <div className="system-user-layout">
                <aside className="system-dept-panel">
                  <div className="system-panel-head">
                    <span>组织架构</span>
                    <span className="system-tree-total">{users.length} 人</span>
                  </div>
                  <div className="system-tree">
                    <button
                      className={`system-tree-all ${
                        !campusFilter && !deptFilter ? 'active' : ''
                      }`}
                      type="button"
                      onClick={selectAllUsers}
                    >
                      <Users size={14} />
                      <span>全部用户</span>
                      <span className="system-tree-count">{users.length}</span>
                    </button>

                    {orgCampuses.map((campus) => {
                      const campusDepartments = orgDepartments.filter(
                        (department) => department.campusCode === campus.campusCode,
                      )
                      const expanded = expandedCampuses.has(campus.campusCode)
                      return (
                        <div className="system-tree-group" key={campus.id}>
                          <div className="system-tree-campus-row">
                            <button
                              className="system-tree-toggle"
                              type="button"
                              aria-label={`${expanded ? '收起' : '展开'}${campus.name}`}
                              onClick={() => toggleCampus(campus.campusCode)}
                            >
                              {expanded ? (
                                <ChevronDown size={13} />
                              ) : (
                                <ChevronRight size={13} />
                              )}
                            </button>
                            <button
                              className={`system-tree-campus ${
                                campusFilter === campus.campusCode && !deptFilter
                                  ? 'active'
                                  : ''
                              }`}
                              type="button"
                              onClick={() => selectCampus(campus.campusCode)}
                            >
                              <Building2 size={13} />
                              <span>{campus.name}</span>
                              <span className="system-tree-count">
                                {campusUserCounts.get(campus.campusCode) ?? 0}
                              </span>
                            </button>
                          </div>
                          {expanded ? (
                            <div className="system-tree-depts">
                              {campusDepartments.map((department) => (
                                <button
                                  key={department.id}
                                  className={`system-tree-dept ${
                                    deptFilter === department.deptCode ? 'active' : ''
                                  }`}
                                  type="button"
                                  onClick={() =>
                                    selectDept(
                                      department.campusCode,
                                      department.deptCode,
                                    )
                                  }
                                >
                                  <span className="system-tree-dot" />
                                  <span>{department.name}</span>
                                  {!department.enabled ? (
                                    <span className="system-tree-disabled">停用</span>
                                  ) : null}
                                  <span className="system-tree-count">
                                    {deptUserCounts.get(department.deptCode) ?? 0}
                                  </span>
                                </button>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      )
                    })}
                  </div>
                </aside>

                <div className="system-user-main">
                  <div className="system-user-toolbar">
                    <div className="search-field">
                      <Search size={15} />
                      <input
                        className="input"
                        placeholder="姓名 / 用户编号 / 科室 / 角色"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                      />
                    </div>
                    <select
                      className="select"
                      value={roleFilter}
                      onChange={(event) => setRoleFilter(event.target.value)}
                    >
                      <option value="all">全部角色类型</option>
                      {roles.map((role) => (
                        <option key={role.code} value={role.name}>
                          {role.roleNo} {role.name}
                          {role.status === '停用' ? '（已停用）' : ''}
                        </option>
                      ))}
                    </select>
                    <select
                      className="select"
                      value={statusFilter}
                      onChange={(event) => setStatusFilter(event.target.value)}
                    >
                      <option value="all">全部状态</option>
                      <option value="启用">启用</option>
                      <option value="停用">停用</option>
                    </select>
                    <span className="system-user-count">
                      共 {filteredUsers.length} 个用户
                    </span>
                  </div>

                  {filteredUsers.length === 0 ? (
                    <EmptyState title="暂无用户" />
                  ) : (
                    <div className="data-table-wrap system-user-table-wrap">
                      <table className="data-table system-user-table">
                        <thead>
                          <tr>
                            <th>用户编号</th>
                            <th>姓名</th>
                            <th>科室</th>
                            <th>角色类型</th>
                            <th>数据范围</th>
                            <th>最近登录</th>
                            <th>状态</th>
                            <th>操作</th>
                          </tr>
                        </thead>
                        <tbody>
                          {pagedUsers.map((user) => (
                            <tr key={user.id}>
                              <td className="strong">{user.userNo}</td>
                              <td>{user.name}</td>
                              <td>
                                <span className="system-dept-cell">
                                  <span>{user.dept}</span>
                                  <small>{user.campus}</small>
                                </span>
                              </td>
                              <td>
                                {roleNoByName.get(user.roles)
                                  ? `${roleNoByName.get(user.roles)} ${user.roles}`
                                  : user.roles}
                              </td>
                              <td>
                                {dataScopeLabels[roleScopeByName.get(user.roles) ?? 'self']}
                              </td>
                              <td>{user.lastLogin}</td>
                              <td>
                                <StatusTag value={user.status} />
                              </td>
                              <td className="actions">
                                <button
                                  className="btn sm"
                                  type="button"
                                  disabled={!canEdit}
                                  title={!canEdit ? '当前角色仅可查看' : undefined}
                                  onClick={() => {
                                    setBindTarget(user)
                                    setBindRole(user.roles)
                                  }}
                                >
                                  分配角色
                                </button>
                                <Switch
                                  checked={user.status === '启用'}
                                  disabled={!canEdit}
                                  label={`${user.name}启用状态`}
                                  onChange={() => setUserStatus(user)}
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <TablePagination
                    total={filteredUsers.length}
                    page={page}
                    pageSize={pageSize}
                    onPageChange={setPage}
                    onPageSizeChange={(nextPageSize) => {
                      setPageSize(nextPageSize)
                      setPage(1)
                    }}
                  />
                </div>
              </div>
            ) : null}

            {section === 'roles' ? (
              <div className="system-role-layout">
                <aside className="system-role-list">
                  {roleGroups.map((group) => (
                    <div className="system-role-group" key={group.label}>
                      <div className="system-role-group-head">
                        <span>{group.label}</span>
                        <button
                          className="icon-btn system-role-group-add"
                          type="button"
                          title={`新增${group.label}角色`}
                          disabled={!canEdit}
                          onClick={() =>
                            setRoleEditor({
                              scope: group.label,
                              dataScope:
                                group.label === '医生工作台' ? 'self' : 'all',
                              name: '',
                              description: '',
                              status: '启用',
                            })
                          }
                        >
                          <Plus size={13} />
                        </button>
                      </div>
                      {group.roles.map((role) => (
                        <button
                          key={role.code}
                          className={`system-role-item ${
                            role.code === selectedRoleCode ? 'active' : ''
                          }`}
                          type="button"
                          onClick={() => setSelectedRoleCode(role.code)}
                        >
                          <span className="system-role-item-name">
                            <span>
                              {role.roleNo} {role.name}
                            </span>
                            <span className="system-role-count">
                              {users.filter((user) => user.roles === role.name).length} 人
                            </span>
                          </span>
                        </button>
                      ))}
                    </div>
                  ))}
                </aside>

                <div className="system-role-main">
                  <div className="system-role-head">
                    <div>
                      <div className="system-role-title">
                        <span className="system-role-name">
                          {selectedRole?.roleNo} {selectedRole?.name}
                        </span>
                        {selectedRole ? (
                          <span className="system-role-status">
                            <Switch
                              checked={selectedRole.status === '启用'}
                              disabled={!canEdit || session?.user.roleCode === selectedRole.code}
                              disabledTitle="不能停用当前登录角色"
                              label={`${selectedRole.name}启用状态`}
                              onChange={() => setRoleStatus(selectedRole)}
                            />
                            <span>{selectedRole.status}</span>
                          </span>
                        ) : null}
                        {selectedRole?.description ? (
                          <span
                            className="system-role-description"
                            title={selectedRole.description}
                          >
                            {selectedRole.description}
                          </span>
                        ) : null}
                      </div>
                      <div className="system-role-meta">
                        <span>{selectedRole?.scope}</span>
                        {roleEditing ? (
                          <label className="system-role-scope-editor">
                            <span>数据范围</span>
                            <select
                              className="select"
                              value={roleDataScope}
                              onChange={(event) =>
                                setRoleDataScope(event.target.value as RoleDataScope)
                              }
                            >
                              {(Object.keys(dataScopeLabels) as RoleDataScope[]).map(
                                (scope) => (
                                  <option key={scope} value={scope}>
                                    {dataScopeLabels[scope]}
                                  </option>
                                ),
                              )}
                            </select>
                          </label>
                        ) : (
                          <span>
                            数据范围：
                            {dataScopeLabels[selectedRole?.dataScope ?? 'all']}
                          </span>
                        )}
                        <span>
                          {users.filter((user) => user.roles === selectedRole?.name).length} 人
                        </span>
                        <span>
                          已选 {selectedMenuCount} 个菜单 · {selectedOperateCount} 项操作
                        </span>
                      </div>
                    </div>
                    <div className="system-role-actions">
                      {roleEditing ? (
                        <>
                          <button
                            className="btn"
                            type="button"
                            onClick={cancelRolePermissionEdit}
                          >
                            取消
                          </button>
                          <button
                            className="btn primary"
                            type="button"
                            disabled={!canEdit || rolePermissionLoading || !rolePermissionDirty}
                            onClick={saveRolePermissions}
                          >
                            <Save size={14} />
                            保存
                          </button>
                        </>
                      ) : (
                        <button
                          className="btn primary"
                          type="button"
                          disabled={!canEdit || rolePermissionLoading}
                          onClick={() => setRoleEditing(true)}
                        >
                          <Pencil size={14} />
                          编辑权限
                        </button>
                      )}
                    </div>
                  </div>

                  {rolePermissionLoading ? (
                    <LoadingState />
                  ) : (
                    <div className="system-permission-list">
                      {menuGroups.map(([module, rows]) => (
                        <section className="system-permission-group" key={module}>
                          <div className="system-permission-group-head">
                            <ShieldCheck size={13} />
                            <span>{module}</span>
                          </div>
                          {rows.map((menu) => {
                            const viewChecked = rolePermissionKeys.has(menu.viewKey)
                            const operateKeys = menuOperateKeys(menu)
                            const operateChecked =
                              operateKeys.length > 0 &&
                              operateKeys.every((key) => rolePermissionKeys.has(key))
                            return (
                              <div className="system-permission-row" key={menu.id}>
                                <div className="system-permission-name">
                                  <span>{menu.menu}</span>
                                  <small>{menu.path}</small>
                                </div>
                                <label className="system-permission-check">
                                  <input
                                    type="checkbox"
                                    checked={viewChecked}
                                    disabled={!canEdit || !roleEditing}
                                    onChange={() => toggleRoleView(menu)}
                                  />
                                  <span>查看</span>
                                </label>
                                <label
                                  className={`system-permission-check ${
                                    operateKeys.length === 0 || !viewChecked
                                      ? 'disabled'
                                      : ''
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={operateChecked}
                                    disabled={
                                      !canEdit ||
                                      !roleEditing ||
                                      operateKeys.length === 0 ||
                                      !viewChecked
                                    }
                                    onChange={() => toggleRoleOperate(menu)}
                                  />
                                  <span>操作</span>
                                </label>
                              </div>
                            )
                          })}
                        </section>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : null}

            {section === 'org' ? (
              <div className="system-org-layout">
                <aside className="system-org-side">
                  <div className="system-panel-head">
                    <span>院区</span>
                    <span className="system-tree-total">{orgCampuses.length} 个</span>
                    <button
                      className="icon-btn system-panel-add"
                      type="button"
                      title="新增院区"
                      disabled={!canEdit}
                      onClick={() =>
                        setCampusEditor({ mode: 'new', name: '', enabled: true })
                      }
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                  <div className="system-org-campus-list">
                    <button
                      className={`system-tree-all ${
                        orgCampusFilter === 'all' ? 'active' : ''
                      }`}
                      type="button"
                      onClick={() => setOrgCampusFilter('all')}
                    >
                      <Building2 size={14} />
                      <span>全部院区</span>
                      <span className="system-tree-count">{orgDepartments.length}</span>
                    </button>
                    {orgCampuses.map((campus) => (
                      <button
                        key={campus.id}
                        className={`system-tree-campus ${
                          orgCampusFilter === campus.campusCode ? 'active' : ''
                        }`}
                        type="button"
                        onClick={() => setOrgCampusFilter(campus.campusCode)}
                      >
                        <Building2 size={13} />
                        <span>{campus.name}</span>
                        {!campus.enabled ? (
                          <span className="system-tree-disabled">停用</span>
                        ) : null}
                        <span className="system-tree-count">
                          {
                            orgDepartments.filter(
                              (department) =>
                                department.campusCode === campus.campusCode,
                            ).length
                          }
                        </span>
                      </button>
                    ))}
                  </div>
                </aside>

                <div className="system-user-main">
                  <div className="system-user-toolbar">
                    <div>
                      <div className="system-org-title">
                        {orgCampusFilter === 'all'
                          ? '全部科室'
                          : orgCampuses.find(
                              (campus) => campus.campusCode === orgCampusFilter,
                            )?.name ?? '全部科室'}
                      </div>
                      <div className="system-org-subtitle">
                        {filteredOrgDepartments.length} 个科室
                      </div>
                    </div>
                    {selectedCampus ? (
                      <span className="system-org-actions">
                        <button
                          className="icon-btn"
                          type="button"
                          title="编辑院区"
                          disabled={!canEdit}
                          onClick={() =>
                            setCampusEditor({
                              mode: 'edit',
                              id: selectedCampus.id,
                              campusCode: selectedCampus.campusCode,
                              name: selectedCampus.name,
                              enabled: selectedCampus.enabled,
                            })
                          }
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          className="icon-btn danger"
                          type="button"
                          title="删除院区"
                          disabled={!canEdit}
                          onClick={() => {
                            const count = orgDepartments.filter(
                              (department) =>
                                department.campusCode === selectedCampus.campusCode,
                            ).length
                            setDeleteTarget({
                              kind: 'campus',
                              id: selectedCampus.id,
                              name: selectedCampus.name,
                              blockedReason:
                                count > 0
                                  ? `该院区下仍有 ${count} 个科室，需先删除或迁移科室。`
                                  : undefined,
                            })
                          }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </span>
                    ) : null}
                    <button
                      className="btn primary"
                      type="button"
                      style={{ marginLeft: 'auto' }}
                      disabled={!canEdit}
                      onClick={() =>
                        setDeptEditor({
                          mode: 'new',
                          campusCode:
                            orgCampusFilter === 'all'
                              ? orgCampuses[0]?.campusCode ?? ''
                              : orgCampusFilter,
                          name: '',
                          enabled: true,
                        })
                      }
                    >
                      <Plus size={14} />
                      新增科室
                    </button>
                  </div>

                  {filteredOrgDepartments.length === 0 ? (
                    <EmptyState title="暂无科室" />
                  ) : (
                    <div className="data-table-wrap system-user-table-wrap">
                      <table className="data-table system-user-table">
                        <thead>
                          <tr>
                            <th>科室名称</th>
                            <th>所属院区</th>
                            <th>用户数</th>
                            <th>状态</th>
                            <th>操作</th>
                          </tr>
                        </thead>
                        <tbody>
                          {pagedOrgDepartments.map((department) => (
                            <tr key={department.id}>
                              <td className="strong">{department.name}</td>
                              <td>
                                {orgCampuses.find(
                                  (campus) =>
                                    campus.campusCode === department.campusCode,
                                )?.name ?? '未匹配组织'}
                              </td>
                              <td>{deptUserCounts.get(department.deptCode) ?? 0}</td>
                              <td>
                                <StatusTag value={department.enabled ? '启用' : '停用'} />
                              </td>
                              <td className="actions">
                                <button
                                  className="icon-btn"
                                  type="button"
                                  title="编辑科室"
                                  disabled={!canEdit}
                                  onClick={() =>
                                    setDeptEditor({
                                      mode: 'edit',
                                      id: department.id,
                                      deptCode: department.deptCode,
                                      campusCode: department.campusCode,
                                      name: department.name,
                                      enabled: department.enabled,
                                    })
                                  }
                                >
                                  <Pencil size={12} />
                                </button>
                                <button
                                  className="icon-btn danger"
                                  type="button"
                                  title={
                                    (deptUserCounts.get(department.deptCode) ?? 0) > 0
                                      ? '查看删除限制'
                                      : '删除科室'
                                  }
                                  disabled={!canEdit}
                                  onClick={() =>
                                    setDeleteTarget({
                                      kind: 'dept',
                                      id: department.id,
                                      name: department.name,
                                      blockedReason:
                                        (deptUserCounts.get(department.deptCode) ?? 0) > 0
                                          ? '该科室下仍有用户，需先调整用户科室。'
                                          : undefined,
                                    })
                                  }
                                >
                                  <Trash2 size={13} />
                                </button>
                                <Switch
                                  checked={department.enabled}
                                  disabled={!canEdit}
                                  label={`${department.name}启用状态`}
                                  onChange={() => {
                                    dataService
                                      .saveOrgDepartment({
                                        ...department,
                                        enabled: !department.enabled,
                                      })
                                      .then(setOrgDepartments)
                                      .then(() =>
                                        push(
                                          department.enabled
                                            ? '科室已停用'
                                            : '科室已启用',
                                        ),
                                      )
                                      .catch((reason) =>
                                        push(
                                          reason instanceof Error ? reason.message : '操作失败',
                                        ),
                                      )
                                  }}
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <TablePagination
                    total={filteredOrgDepartments.length}
                    page={orgPage}
                    pageSize={orgPageSize}
                    onPageChange={setOrgPage}
                    onPageSizeChange={(nextPageSize) => {
                      setOrgPageSize(nextPageSize)
                      setOrgPage(1)
                    }}
                  />
                </div>
              </div>
            ) : null}
          </div>
        )}
      </section>

      <Modal
        open={Boolean(bindTarget)}
        title="分配角色"
        onClose={() => setBindTarget(null)}
        footer={
          <>
            <button className="btn" type="button" onClick={() => setBindTarget(null)}>
              取消
            </button>
            <button
              className="btn primary"
              type="button"
              onClick={() => {
                if (!bindTarget) return
                const role = roles.find((item) => item.name === bindRole)
                if (!role || role.status === '停用') {
                  push('请选择已启用角色')
                  return
                }
                dataService
                  .assignSystemUserRole(bindTarget.id, bindRole)
                  .then(() => {
                    setUsers((current) =>
                      current.map((user) =>
                        user.id === bindTarget.id ? { ...user, roles: bindRole } : user,
                      ),
                    )
                    push('用户角色已更新')
                    setBindTarget(null)
                  })
                  .catch((reason) =>
                    push(reason instanceof Error ? reason.message : '保存失败'),
                  )
              }}
            >
              保存
            </button>
          </>
        }
      >
        {bindTarget ? (
          <div className="detail-stack">
            <div className="confirm-summary">
              <div>
                <span>用户</span>
                <strong>
                  {bindTarget.name} · {bindTarget.userNo}
                </strong>
              </div>
              <div>
                <span>科室</span>
                <strong>
                  {bindTarget.campus} / {bindTarget.dept}
                </strong>
              </div>
            </div>
            <label className="form-field">
              <span>角色</span>
              <select
                className="select"
                value={bindRole}
                onChange={(event) => setBindRole(event.target.value)}
              >
                {roles.map((role) => (
                  <option
                    key={role.code}
                    value={role.name}
                    disabled={role.status === '停用'}
                  >
                    {role.roleNo} {role.name}
                    {role.status === '停用' ? '（已停用）' : ''}
                  </option>
                ))}
              </select>
            </label>
            <div className="form-field">
              <span>数据范围</span>
              <div className="system-readonly-value">
                {dataScopeLabels[
                  roles.find((role) => role.name === bindRole)?.dataScope ?? 'self'
                ]}
              </div>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(roleEditor)}
        title={roleEditor ? `新增角色 · ${roleEditor.scope}` : '新增角色'}
        onClose={() => setRoleEditor(null)}
        footer={
          <>
            <button className="btn" type="button" onClick={() => setRoleEditor(null)}>
              取消
            </button>
            <button className="btn primary" type="button" onClick={saveRole}>
              保存
            </button>
          </>
        }
      >
        {roleEditor ? (
          <div className="form-grid">
            <div className="form-field full">
              <span>所属工作台</span>
              <div className="system-readonly-value">{roleEditor.scope}</div>
            </div>
            <label className="form-field full">
              <span>数据范围</span>
              <select
                className="select"
                value={roleEditor.dataScope}
                onChange={(event) =>
                  setRoleEditor({
                    ...roleEditor,
                    dataScope: event.target.value as RoleDataScope,
                  })
                }
              >
                {(Object.keys(dataScopeLabels) as RoleDataScope[]).map((scope) => (
                  <option key={scope} value={scope}>
                    {dataScopeLabels[scope]}
                  </option>
                ))}
              </select>
            </label>
            <label className="form-field full">
              <span>角色名称</span>
              <input
                className="input"
                value={roleEditor.name}
                placeholder="例如：质控办·副主任"
                onChange={(event) =>
                  setRoleEditor({ ...roleEditor, name: event.target.value })
                }
              />
            </label>
            <label className="form-field full">
              <span>角色说明</span>
              <textarea
                className="input"
                rows={3}
                value={roleEditor.description}
                placeholder="说明该角色的业务职责"
                onChange={(event) =>
                  setRoleEditor({ ...roleEditor, description: event.target.value })
                }
              />
            </label>
            <div className="form-field full">
              <span>状态</span>
              <span className="system-inline-switch">
                <Switch
                  checked={roleEditor.status === '启用'}
                  label="角色启用状态"
                  onChange={() =>
                    setRoleEditor({
                      ...roleEditor,
                      status: roleEditor.status === '启用' ? '停用' : '启用',
                    })
                  }
                />
                <span>{roleEditor.status}</span>
              </span>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(deptEditor)}
        title={deptEditor?.mode === 'new' ? '新增科室' : '编辑科室'}
        onClose={() => setDeptEditor(null)}
        footer={
          <>
            <button className="btn" type="button" onClick={() => setDeptEditor(null)}>
              取消
            </button>
            <button className="btn primary" type="button" onClick={saveDepartment}>
              保存
            </button>
          </>
        }
      >
        {deptEditor ? (
          <div className="form-grid">
            <label className="form-field">
              <span>所属院区</span>
              <select
                className="select"
                value={deptEditor.campusCode}
                onChange={(event) =>
                  setDeptEditor({ ...deptEditor, campusCode: event.target.value })
                }
              >
                {orgCampuses.map((campus) => (
                  <option key={campus.id} value={campus.campusCode}>
                    {campus.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="form-field">
              <span>科室名称</span>
              <input
                className="input"
                value={deptEditor.name}
                onChange={(event) =>
                  setDeptEditor({ ...deptEditor, name: event.target.value })
                }
              />
            </label>
            <div className="form-field full">
              <span>状态</span>
              <span className="system-inline-switch">
                <Switch
                  checked={deptEditor.enabled}
                  label="科室启用状态"
                  onChange={() =>
                    setDeptEditor({ ...deptEditor, enabled: !deptEditor.enabled })
                  }
                />
                <span>{deptEditor.enabled ? '启用' : '停用'}</span>
              </span>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(campusEditor)}
        title={campusEditor?.mode === 'new' ? '新增院区' : '编辑院区'}
        onClose={() => setCampusEditor(null)}
        footer={
          <>
            <button className="btn" type="button" onClick={() => setCampusEditor(null)}>
              取消
            </button>
            <button className="btn primary" type="button" onClick={saveCampus}>
              保存
            </button>
          </>
        }
      >
        {campusEditor ? (
          <div className="form-grid">
            <label className="form-field full">
              <span>院区名称</span>
              <input
                className="input"
                value={campusEditor.name}
                onChange={(event) =>
                  setCampusEditor({ ...campusEditor, name: event.target.value })
                }
              />
            </label>
            <div className="form-field full">
              <span>状态</span>
              <span className="system-inline-switch">
                <Switch
                  checked={campusEditor.enabled}
                  label="院区启用状态"
                  onChange={() =>
                    setCampusEditor({
                      ...campusEditor,
                      enabled: !campusEditor.enabled,
                    })
                  }
                />
                <span>{campusEditor.enabled ? '启用' : '停用'}</span>
              </span>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        title={deleteTarget?.kind === 'campus' ? '删除院区' : '删除科室'}
        onClose={() => setDeleteTarget(null)}
        footer={
          <>
            <button className="btn" type="button" onClick={() => setDeleteTarget(null)}>
              取消
            </button>
            <button
              className="btn danger"
              type="button"
              disabled={Boolean(deleteTarget?.blockedReason)}
              onClick={confirmDelete}
            >
              删除
            </button>
          </>
        }
      >
        {deleteTarget ? (
          <div className="system-delete-confirm">
            <p>
              确认删除{deleteTarget.kind === 'campus' ? '院区' : '科室'}
              <strong>「{deleteTarget.name}」</strong>？
            </p>
            {deleteTarget.blockedReason ? <p>{deleteTarget.blockedReason}</p> : null}
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
