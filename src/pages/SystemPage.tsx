import { Pencil, Plus, Save, Search, ShieldCheck, UserCog, Users } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAuth, useToast } from '../app/AppProviders'
import {
  ErrorState,
  LoadingState,
  Modal,
  StatusTag,
  TablePagination,
} from '../components/ui'
import { dataService } from '../services/dataService'
import type {
  MenuPermissionRow,
  PermissionCode,
  RoleCode,
  RoleRow,
  RoleScope,
  SystemUserRow,
} from '../types'

const sections = [
  { key: 'users', label: '用户管理', icon: Users },
  { key: 'roles', label: '角色管理', icon: UserCog },
] as const

type SectionKey = (typeof sections)[number]['key']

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

  const section = (sections.find((item) => item.key === rawSection)?.key ??
    'users') as SectionKey

  const [users, setUsers] = useState<SystemUserRow[]>([])
  const [roles, setRoles] = useState<RoleRow[]>([])
  const [menus, setMenus] = useState<MenuPermissionRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [roleFilter, setRoleFilter] = useState('all')
  const [deptFilter, setDeptFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  const [bindTarget, setBindTarget] = useState<SystemUserRow | null>(null)
  const [bindRole, setBindRole] = useState('')

  const [selectedRoleCode, setSelectedRoleCode] = useState<RoleCode>('qc_director')
  const [rolePermissionKeys, setRolePermissionKeys] = useState<Set<string>>(new Set())
  const [savedRolePermissionKeys, setSavedRolePermissionKeys] = useState<Set<string>>(
    new Set(),
  )
  const [roleEditing, setRoleEditing] = useState(false)
  const [rolePermissionLoading, setRolePermissionLoading] = useState(false)
  const [roleEditor, setRoleEditor] = useState<{
    scope: RoleScope
    name: string
    description: string
    status: RoleRow['status']
  } | null>(null)

  const load = () => {
    setLoading(true)
    setError('')
    Promise.all([
      dataService.listSystemUsers(),
      dataService.listRoles(),
      dataService.listMenuPermissions(),
    ])
      .then(([nextUsers, nextRoles, nextMenus]) => {
        setUsers(nextUsers)
        setRoles(nextRoles)
        setMenus(nextMenus)
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : '加载失败'))
      .finally(() => setLoading(false))
  }

  useEffect(load, [])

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
  }, [search, statusFilter, roleFilter, deptFilter])

  const deptOptions = useMemo(
    () =>
      Array.from(new Set(users.map((user) => user.dept))).sort((a, b) =>
        a.localeCompare(b, 'zh-CN'),
      ),
    [users],
  )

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
        (deptFilter === 'all' || user.dept === deptFilter)
      )
    })
  }, [deptFilter, roleFilter, search, statusFilter, users])

  const pagedUsers = useMemo(
    () => filteredUsers.slice((page - 1) * pageSize, page * pageSize),
    [filteredUsers, page, pageSize],
  )

  const selectedRole = roles.find((role) => role.code === selectedRoleCode)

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

  const rolePermissionDirty = useMemo(() => {
    if (rolePermissionKeys.size !== savedRolePermissionKeys.size) return true
    return Array.from(rolePermissionKeys).some(
      (permission) => !savedRolePermissionKeys.has(permission),
    )
  }, [rolePermissionKeys, savedRolePermissionKeys])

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
    dataService
      .saveRolePermissions(
        selectedRoleCode,
        Array.from(permissions) as PermissionCode[],
      )
      .then(() => {
        setSavedRolePermissionKeys(new Set(permissions))
        setRoleEditing(false)
        push('角色权限已保存，重新登录后按新权限展示菜单')
      })
      .catch((reason) => push(reason instanceof Error ? reason.message : '保存失败'))
  }

  const cancelRolePermissionEdit = () => {
    setRolePermissionKeys(new Set(savedRolePermissionKeys))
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
      <section className="panel system-shell">
        <div className="sub-tabs system-tabs" data-ann="system-tabs">
          {sections.map((item) => {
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
        </div>

        {loading ? (
          <LoadingState />
        ) : error ? (
          <ErrorState description={error} onRetry={load} />
        ) : (
          <div className="system-body">
            {section === 'users' ? (
              <div className="system-user-layout system-user-layout-single">
                <div className="system-user-main">
                  <div className="system-user-toolbar" data-ann="system-user-filters">
                    <div className="search-field">
                      <Search size={15} />
                      <input
                        className="input"
                        data-ann="system-user-search"
                        placeholder="姓名 / 用户编号 / 科室 / 角色"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                      />
                    </div>
                    <select
                      className="select"
                      value={deptFilter}
                      onChange={(event) => setDeptFilter(event.target.value)}
                    >
                      <option value="all">全部科室</option>
                      {deptOptions.map((dept) => (
                        <option key={dept} value={dept}>
                          {dept}
                        </option>
                      ))}
                    </select>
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

                  <div className="data-table-wrap system-user-table-wrap">
                      <table className="data-table system-user-table" data-ann="system-user-table">
                        <thead>
                          <tr>
                            <th>用户编号</th>
                            <th>姓名</th>
                            <th>科室</th>
                            <th>角色类型</th>
                            <th>状态</th>
                            <th>操作</th>
                          </tr>
                        </thead>
                        <tbody>
                          {pagedUsers.map((user) => (
                            <tr key={user.id}>
                              <td className="strong">{user.userNo}</td>
                              <td>{user.name}</td>
                              <td>{user.dept}</td>
                              <td>
                                {roleNoByName.get(user.roles)
                                  ? `${roleNoByName.get(user.roles)} ${user.roles}`
                                  : user.roles}
                              </td>
                              <td>
                                <StatusTag value={user.status} />
                              </td>
                              <td className="actions" data-ann="system-user-row-actions">
                                <button
                                  className="btn sm"
                                  data-ann="system-user-assign-role"
                                  type="button"
                                  disabled={!canEdit}
                                  title={!canEdit ? '当前角色仅可查看' : undefined}
                                  onClick={() => {
                                    setBindTarget(user)
                                    const currentRole = roles.find(
                                      (role) =>
                                        role.name === user.roles &&
                                        role.status === '启用',
                                    )
                                    setBindRole(
                                      currentRole?.name ??
                                        roles.find((role) => role.status === '启用')
                                          ?.name ??
                                        '',
                                    )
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
                <aside className="system-role-list" data-ann="system-role-list">
                  {roleGroups.map((group) => (
                    <div className="system-role-group" key={group.label}>
                      <div className="system-role-group-head">
                        <span>{group.label}</span>
                        <button
                          className="icon-btn system-role-group-add"
                          data-ann="system-role-add"
                          type="button"
                          title={`新增${group.label}角色`}
                          disabled={!canEdit}
                          onClick={() =>
                            setRoleEditor({
                              scope: group.label,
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

                <div className="system-role-main" data-ann="system-role-permission-panel">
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
                              disabled={
                                !canEdit || session?.user.roleCode === selectedRole.code
                              }
                              disabledTitle="不能停用当前登录角色"
                              label={`${selectedRole.name}启用状态`}
                              onChange={() => setRoleStatus(selectedRole)}
                            />
                            <span>{selectedRole.status}</span>
                            <span className="system-role-head-count">
                              {
                                users.filter(
                                  (user) => user.roles === selectedRole.name,
                                ).length
                              }{' '}
                              人
                            </span>
                          </span>
                        ) : null}
                      </div>
                      {selectedRole?.description ? (
                        <div
                          className="system-role-description"
                          title={selectedRole.description}
                        >
                          {selectedRole.description}
                        </div>
                      ) : null}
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
                            disabled={
                              !canEdit || rolePermissionLoading || !rolePermissionDirty
                            }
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
                <strong>{bindTarget.dept}</strong>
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
    </div>
  )
}
