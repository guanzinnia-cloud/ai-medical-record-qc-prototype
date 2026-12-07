import {
  BookOpen,
  KeyRound,
  LayoutPanelLeft,
  ListChecks,
  Search,
  ShieldCheck,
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
} from '../components/ui'
import { dataService } from '../services/dataService'
import type {
  AuditLogRow,
  DictionaryItem,
  FieldControlRow,
  LoginLogRow,
  MenuPermissionRow,
  RoleCode,
  RoleRow,
  SystemUserRow,
} from '../types'

const sections = [
  { key: 'users', label: '用户管理', icon: Users },
  { key: 'roles', label: '角色管理', icon: UserCog },
  { key: 'menus', label: '菜单权限', icon: ShieldCheck },
  { key: 'fields', label: '字段控制', icon: LayoutPanelLeft },
  { key: 'dictionaries', label: '字典管理', icon: BookOpen },
  { key: 'audit', label: '操作日志', icon: ListChecks },
  { key: 'login', label: '登录日志', icon: KeyRound },
] as const

type SectionKey = (typeof sections)[number]['key']

const roleOrder: RoleCode[] = [
  'doctor_inpatient',
  'doctor_outpatient',
  'qc_director',
  'medical_record_qc',
  'system_admin',
]
const roleShort: Record<RoleCode, string> = {
  doctor_inpatient: '科室·住院医师',
  doctor_outpatient: '科室·门诊接诊医师',
  qc_director: '质控办·主任',
  medical_record_qc: '病案室·病历质检员',
  system_admin: '信息科·系统管理员',
}

const rolePermissionCopy: Record<RoleCode, string[]> = {
  doctor_inpatient: ['患者列表', '病历查看与编辑', '主动AI质控', '整改消息', '质控任务'],
  doctor_outpatient: ['患者列表', '病历查看与编辑', '主动AI质控', '整改消息', '质控任务'],
  qc_director: ['质控总览', '门诊/住院质控', '批量质控', '规则管理', '系统管理', '统计报表'],
  medical_record_qc: ['门诊/住院质控', '批量质控', '问题复核', '整改复核', '定时任务'],
  system_admin: ['业务只读', '用户与角色', '菜单权限', '字典与字段控制', '日志查询'],
}

function PageHeading({ title, description }: { title: string; description?: string }) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        {description ? <p>{description}</p> : null}
      </div>
    </div>
  )
}

function Switch({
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
    <label className={`switch ${disabled ? 'disabled' : ''}`} title={disabled ? '当前角色仅可查看' : label}>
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

export function SystemPage() {
  const { session, can } = useAuth()
  const { push } = useToast()
  const navigate = useNavigate()
  const { section: rawSection } = useParams()
  const section = (sections.find((item) => item.key === rawSection)?.key ?? 'users') as SectionKey
  const canEdit = can('system.edit')

  const [users, setUsers] = useState<SystemUserRow[]>([])
  const [roles, setRoles] = useState<RoleRow[]>([])
  const [menus, setMenus] = useState<MenuPermissionRow[]>([])
  const [fields, setFields] = useState<FieldControlRow[]>([])
  const [dictionary, setDictionary] = useState<DictionaryItem[]>([])
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([])
  const [loginLogs, setLoginLogs] = useState<LoginLogRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [bindTarget, setBindTarget] = useState<SystemUserRow | null>(null)
  const [bindRole, setBindRole] = useState('')
  const [roleTarget, setRoleTarget] = useState<RoleRow | null>(null)
  const [dictTarget, setDictTarget] = useState<DictionaryItem | null>(null)
  const [dictCategory, setDictCategory] = useState('all')
  const [newDictOpen, setNewDictOpen] = useState(false)
  const [newDict, setNewDict] = useState({ category: '文书模块', code: '', label: '', sort: '10' })

  const load = () => {
    setLoading(true)
    setError('')
    setSearch('')
    setStatusFilter('all')
    const run = (() => {
      if (section === 'users') return dataService.listSystemUsers().then(setUsers)
      if (section === 'roles') return dataService.listRoles().then(setRoles)
      if (section === 'menus') return dataService.listMenuPermissions().then(setMenus)
      if (section === 'fields') return dataService.listFieldControls().then(setFields)
      if (section === 'dictionaries') return dataService.listDictionaryItems().then(setDictionary)
      if (section === 'audit') return dataService.listAuditLogs().then(setAuditLogs)
      return dataService.listLoginLogs().then(setLoginLogs)
    })()
    run
      .catch((reason) => setError(reason instanceof Error ? reason.message : '加载失败'))
      .finally(() => setLoading(false))
  }

  useEffect(load, [section])

  const filteredUsers = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    return users.filter(
      (user) =>
        (!keyword ||
          user.name.toLowerCase().includes(keyword) ||
          user.userNo.toLowerCase().includes(keyword) ||
          user.dept.toLowerCase().includes(keyword)) &&
        (statusFilter === 'all' || user.status === statusFilter),
    )
  }, [search, statusFilter, users])

  const filteredDictionary = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    return dictionary.filter(
      (item) =>
        (!keyword ||
          item.label.toLowerCase().includes(keyword) ||
          item.code.toLowerCase().includes(keyword)) &&
        (dictCategory === 'all' || item.category === dictCategory),
    )
  }, [dictCategory, dictionary, search])

  const filteredAudit = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    return auditLogs.filter(
      (log) =>
        !keyword ||
        log.operator.toLowerCase().includes(keyword) ||
        log.action.toLowerCase().includes(keyword) ||
        log.object.toLowerCase().includes(keyword) ||
        log.module.toLowerCase().includes(keyword),
    )
  }, [auditLogs, search])

  const filteredLogin = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    return loginLogs.filter(
      (log) =>
        (!keyword ||
          log.name.toLowerCase().includes(keyword) ||
          log.account.toLowerCase().includes(keyword) ||
          log.ip.includes(keyword)) &&
        (statusFilter === 'all' || log.result === statusFilter),
    )
  }, [loginLogs, search, statusFilter])

  const switchSection = (key: SectionKey) => {
    navigate(`/qc/system/${key}`)
  }

  return (
    <div className="page-stack">
      <PageHeading title="系统管理" />

      <section className="panel">
        <div className="sub-tabs system-tabs">
          {sections.map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.key}
                className={`sub-tab ${section === item.key ? 'active' : ''}`}
                type="button"
                onClick={() => switchSection(item.key)}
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
          <>
            {section === 'users' ? (
              <>
                <div className="filter-row">
                  <div className="search-field">
                    <Search size={15} />
                    <input
                      className="input"
                      placeholder="姓名 / 工号 / 科室"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                    />
                  </div>
                  <select
                    className="select"
                    value={statusFilter}
                    onChange={(event) => setStatusFilter(event.target.value)}
                  >
                    <option value="all">全部状态</option>
                    <option value="启用">启用</option>
                    <option value="停用">停用</option>
                  </select>
                  <span className="muted-text" style={{ marginLeft: 'auto' }}>
                    共 {filteredUsers.length} 个用户
                  </span>
                </div>
                {filteredUsers.length === 0 ? (
                  <EmptyState title="暂无用户" />
                ) : (
                  <div className="data-table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>工号</th>
                          <th>姓名</th>
                          <th>科室</th>
                          <th>角色</th>
                          <th>状态</th>
                          <th>最近登录</th>
                          <th>操作</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredUsers.map((user) => (
                          <tr key={user.id}>
                            <td className="strong">{user.userNo}</td>
                            <td>{user.name}</td>
                            <td>{user.dept}</td>
                            <td>{user.roles}</td>
                            <td>
                              <StatusTag value={user.status} />
                            </td>
                            <td>{user.lastLogin}</td>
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
                                绑定角色
                              </button>
                              <button
                                className="btn sm"
                                type="button"
                                disabled={!canEdit}
                                onClick={() => {
                                  setUsers((current) =>
                                    current.map((item) =>
                                      item.id === user.id
                                        ? { ...item, status: item.status === '启用' ? '停用' : '启用' }
                                        : item,
                                    ),
                                  )
                                  push(user.status === '启用' ? '用户已停用' : '用户已启用')
                                }}
                              >
                                {user.status === '启用' ? '停用' : '启用'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            ) : null}

            {section === 'roles' ? (
              <div className="panel-body">
                <div className="role-grid">
                  {roles.map((role) => (
                    <article className="role-card" key={role.code}>
                      <div className="toolbar">
                        <h3>{role.name}</h3>
                        <span className="toolbar-right">
                          <StatusTag value={role.status} />
                        </span>
                      </div>
                      <p>{role.description}</p>
                      <div className="role-meta">
                        <span>{role.scope}</span>
                        <span>{role.userCount} 人</span>
                      </div>
                      <div className="role-actions">
                        <button className="btn sm" type="button" onClick={() => setRoleTarget(role)}>
                          查看权限
                        </button>
                        <button
                          className="btn sm"
                          type="button"
                          disabled={!canEdit}
                          onClick={() => push('角色状态已更新')}
                        >
                          编辑角色
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            ) : null}

            {section === 'menus' ? (
              <>
                <div className="filter-row">
                  <div className="notice" style={{ padding: '6px 9px' }}>
                    <ShieldCheck size={14} />
                    <span>角色菜单权限由本系统配置，不随登录入口参数变化。</span>
                  </div>
                  <button
                    className="btn primary"
                    type="button"
                    style={{ marginLeft: 'auto' }}
                    disabled={!canEdit}
                    onClick={() => push('菜单权限已保存')}
                  >
                    保存权限
                  </button>
                </div>
                <div className="data-table-wrap">
                  <table className="data-table permission-table">
                    <thead>
                      <tr>
                        <th>模块</th>
                        <th>菜单</th>
                        <th>路由</th>
                        {roleOrder.map((role) => (
                          <th key={role}>{roleShort[role]}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {menus.map((row) => (
                        <tr key={row.id}>
                          <td>{row.module}</td>
                          <td className="strong">{row.menu}</td>
                          <td>{row.path}</td>
                          {roleOrder.map((role) => {
                            const value = row.roles[role] ?? 'none'
                            return (
                              <td key={role}>
                                <button
                                  className={`permission-cell ${value}`}
                                  type="button"
                                  disabled={!canEdit}
                                  onClick={() => {
                                    setMenus((current) =>
                                      current.map((item) =>
                                        item.id === row.id
                                          ? {
                                              ...item,
                                              roles: {
                                                ...item.roles,
                                                [role]:
                                                  value === 'none'
                                                    ? 'view'
                                                    : value === 'view'
                                                      ? 'operate'
                                                      : 'none',
                                              },
                                            }
                                          : item,
                                      ),
                                    )
                                  }}
                                >
                                  {value === 'none' ? '无' : value === 'view' ? '查看' : '操作'}
                                </button>
                              </td>
                            )
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : null}

            {section === 'fields' ? (
              <>
                <div className="filter-row">
                  <div className="notice" style={{ padding: '6px 9px' }}>
                    <LayoutPanelLeft size={14} />
                    <span>字段可见、可编辑与必填规则由服务端能力控制。</span>
                  </div>
                  <button
                    className="btn primary"
                    type="button"
                    style={{ marginLeft: 'auto' }}
                    disabled={!canEdit}
                    onClick={() => push('字段控制已保存')}
                  >
                    保存配置
                  </button>
                </div>
                <div className="data-table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>文书模块</th>
                        <th>字段</th>
                        <th>数据来源</th>
                        <th>可见</th>
                        <th>可编辑</th>
                        <th>必填</th>
                      </tr>
                    </thead>
                    <tbody>
                      {fields.map((field) => (
                        <tr key={field.id}>
                          <td>{field.module}</td>
                          <td className="strong">{field.field}</td>
                          <td>
                            <span className="tag blue">{field.source}</span>
                          </td>
                          <td>
                            <Switch
                              checked={field.visible}
                              disabled={!canEdit}
                              label={`${field.field}可见`}
                              onChange={() =>
                                setFields((current) =>
                                  current.map((item) =>
                                    item.id === field.id ? { ...item, visible: !item.visible } : item,
                                  ),
                                )
                              }
                            />
                          </td>
                          <td>
                            <Switch
                              checked={field.editable}
                              disabled={!canEdit}
                              label={`${field.field}可编辑`}
                              onChange={() =>
                                setFields((current) =>
                                  current.map((item) =>
                                    item.id === field.id ? { ...item, editable: !item.editable } : item,
                                  ),
                                )
                              }
                            />
                          </td>
                          <td>
                            <Switch
                              checked={field.required}
                              disabled={!canEdit}
                              label={`${field.field}必填`}
                              onChange={() =>
                                setFields((current) =>
                                  current.map((item) =>
                                    item.id === field.id ? { ...item, required: !item.required } : item,
                                  ),
                                )
                              }
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : null}

            {section === 'dictionaries' ? (
              <>
                <div className="filter-row">
                  <div className="search-field">
                    <Search size={15} />
                    <input
                      className="input"
                      placeholder="字典名称 / 编码"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                    />
                  </div>
                  <select
                    className="select"
                    value={dictCategory}
                    onChange={(event) => setDictCategory(event.target.value)}
                  >
                    <option value="all">全部字典分类</option>
                    {Array.from(new Set(dictionary.map((item) => item.category))).map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                  <button
                    className="btn primary"
                    type="button"
                    style={{ marginLeft: 'auto' }}
                    disabled={!canEdit}
                    onClick={() => {
                      setNewDict({ category: '文书模块', code: '', label: '', sort: '10' })
                      setNewDictOpen(true)
                    }}
                  >
                    新增字典项
                  </button>
                </div>
                {filteredDictionary.length === 0 ? (
                  <EmptyState title="暂无字典项" />
                ) : (
                  <div className="data-table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>分类</th>
                          <th>编码</th>
                          <th>名称</th>
                          <th>排序</th>
                          <th>状态</th>
                          <th>操作</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredDictionary.map((item) => (
                          <tr key={item.id}>
                            <td>{item.category}</td>
                            <td className="strong">{item.code}</td>
                            <td>{item.label}</td>
                            <td>{item.sort}</td>
                            <td>
                              <Switch
                                checked={item.enabled}
                                disabled={!canEdit}
                                label={`${item.label}启用状态`}
                                onChange={() =>
                                  setDictionary((current) =>
                                    current.map((row) =>
                                      row.id === item.id ? { ...row, enabled: !row.enabled } : row,
                                    ),
                                  )
                                }
                              />
                            </td>
                            <td className="actions">
                              <button
                                className="btn sm"
                                type="button"
                                disabled={!canEdit}
                                onClick={() => setDictTarget(item)}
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
              </>
            ) : null}

            {section === 'audit' ? (
              <>
                <div className="filter-row">
                  <div className="search-field">
                    <Search size={15} />
                    <input
                      className="input"
                      placeholder="操作人 / 动作 / 对象 / 模块"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                    />
                  </div>
                  <span className="muted-text" style={{ marginLeft: 'auto' }}>
                    共 {filteredAudit.length} 条记录
                  </span>
                </div>
                {filteredAudit.length === 0 ? (
                  <EmptyState title="暂无操作日志" />
                ) : (
                  <div className="data-table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>操作时间</th>
                          <th>操作人</th>
                          <th>角色</th>
                          <th>模块</th>
                          <th>动作</th>
                          <th>对象</th>
                          <th>结果</th>
                          <th>IP</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredAudit.map((log) => (
                          <tr key={log.id}>
                            <td>{log.time}</td>
                            <td className="strong">{log.operator}</td>
                            <td>{log.role}</td>
                            <td>{log.module}</td>
                            <td>{log.action}</td>
                            <td>{log.object}</td>
                            <td>
                              <StatusTag value={log.result} />
                            </td>
                            <td>{log.ip}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            ) : null}

            {section === 'login' ? (
              <>
                <div className="filter-row">
                  <div className="search-field">
                    <Search size={15} />
                    <input
                      className="input"
                      placeholder="姓名 / 账号 / IP"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                    />
                  </div>
                  <select
                    className="select"
                    value={statusFilter}
                    onChange={(event) => setStatusFilter(event.target.value)}
                  >
                    <option value="all">全部结果</option>
                    <option value="成功">成功</option>
                    <option value="拒绝">拒绝</option>
                  </select>
                </div>
                {filteredLogin.length === 0 ? (
                  <EmptyState title="暂无登录日志" />
                ) : (
                  <div className="data-table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>登录时间</th>
                          <th>账号</th>
                          <th>姓名</th>
                          <th>入口</th>
                          <th>结果</th>
                          <th>IP</th>
                          <th>退出时间</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredLogin.map((log) => (
                          <tr key={log.id}>
                            <td>{log.time}</td>
                            <td className="strong">{log.account}</td>
                            <td>{log.name}</td>
                            <td>{log.channel}</td>
                            <td>
                              <StatusTag value={log.result} />
                            </td>
                            <td>{log.ip}</td>
                            <td>{log.logoutTime ?? '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            ) : null}
          </>
        )}
      </section>

      <Modal
        open={Boolean(bindTarget)}
        title="绑定角色"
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
                setUsers((current) =>
                  current.map((user) =>
                    user.id === bindTarget.id ? { ...user, roles: bindRole } : user,
                  ),
                )
                push('用户角色已更新')
                setBindTarget(null)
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
              <span>业务角色</span>
              <select className="select" value={bindRole} onChange={(event) => setBindRole(event.target.value)}>
                {roles.length ? (
                  roles.map((role) => (
                    <option key={role.code} value={role.name}>
                      {role.name}
                    </option>
                  ))
                ) : (
                  <>
                    <option value="科室·住院医师">科室·住院医师</option>
                    <option value="科室·门诊接诊医师">科室·门诊接诊医师</option>
                    <option value="质控办·主任">质控办·主任</option>
                    <option value="病案室·病历质检员">病案室·病历质检员</option>
                    <option value="信息科·系统管理员">信息科·系统管理员</option>
                  </>
                )}
              </select>
            </label>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(roleTarget)}
        title="角色权限"
        onClose={() => setRoleTarget(null)}
        footer={
          <button className="btn" type="button" onClick={() => setRoleTarget(null)}>
            关闭
          </button>
        }
      >
        {roleTarget ? (
          <div className="detail-stack">
            <div className="detail-summary">
              <div>
                <span>角色</span>
                <strong>{roleTarget.name}</strong>
              </div>
              <div>
                <span>工作台</span>
                <strong>{roleTarget.scope}</strong>
              </div>
            </div>
            <div className="permission-list">
              {rolePermissionCopy[roleTarget.code].map((item) => (
                <span key={item} className="tag blue">
                  {item}
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(dictTarget) || newDictOpen}
        title={dictTarget ? '编辑字典项' : '新增字典项'}
        onClose={() => {
          setDictTarget(null)
          setNewDictOpen(false)
        }}
        footer={
          <>
            <button
              className="btn"
              type="button"
              onClick={() => {
                setDictTarget(null)
                setNewDictOpen(false)
              }}
            >
              取消
            </button>
            <button
              className="btn primary"
              type="button"
              onClick={() => {
                if (dictTarget) {
                  push('字典项已保存')
                  setDictTarget(null)
                  return
                }
                if (!newDict.code.trim() || !newDict.label.trim()) {
                  push('请填写编码和名称')
                  return
                }
                setDictionary((current) => [
                  ...current,
                  {
                    id: `dict-${Date.now()}`,
                    category: newDict.category,
                    code: newDict.code.trim(),
                    label: newDict.label.trim(),
                    sort: Number(newDict.sort) || 10,
                    enabled: true,
                  },
                ])
                push('字典项已新增')
                setNewDictOpen(false)
              }}
            >
              保存
            </button>
          </>
        }
      >
        <div className="form-grid">
          <label className="form-field">
            <span>分类</span>
            <input
              className="input"
              value={dictTarget?.category ?? newDict.category}
              onChange={(event) => setNewDict({ ...newDict, category: event.target.value })}
            />
          </label>
          <label className="form-field">
            <span>编码</span>
            <input
              className="input"
              value={dictTarget?.code ?? newDict.code}
              onChange={(event) => setNewDict({ ...newDict, code: event.target.value })}
            />
          </label>
          <label className="form-field full">
            <span>名称</span>
            <input
              className="input"
              value={dictTarget?.label ?? newDict.label}
              onChange={(event) => setNewDict({ ...newDict, label: event.target.value })}
            />
          </label>
          <label className="form-field">
            <span>排序</span>
            <input
              className="input"
              value={dictTarget?.sort ?? newDict.sort}
              onChange={(event) => setNewDict({ ...newDict, sort: event.target.value })}
            />
          </label>
        </div>
      </Modal>
    </div>
  )
}
