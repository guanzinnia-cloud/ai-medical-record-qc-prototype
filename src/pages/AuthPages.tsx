import {
  Activity,
  AlertTriangle,
  ArrowRight,
  IdCard,
  KeyRound,
  ShieldCheck,
  UserRound,
} from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../app/AppProviders'
import { dataService } from '../services/dataService'
import {
  getLoginPath,
  isDemoEnvironment,
  rememberDemoMode,
} from '../services/authService'
import { scenarioService } from '../services/scenarioService'
import type { ScenarioState } from '../mocks/scenarios'

function roleSuffix(roleName: string) {
  return roleName.split('·').pop() ?? roleName
}

export function LoginPage() {
  const { session, loading, error, loginWithIdToken, clearError } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const queryError = searchParams.get('error')
  const demoMode = searchParams.get('demo') === '1' || isDemoEnvironment()
  const [identity, setIdentity] = useState('')
  const [etoken, setEtoken] = useState('')
  const [formError, setFormError] = useState('')
  const identities = demoMode ? scenarioService.listIdentities() : []

  useEffect(() => {
    if (demoMode) rememberDemoMode(true)
  }, [demoMode])

  if (session) return <Navigate to="/" replace />

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setFormError('')
    if (!identity.trim()) {
      setFormError('请输入账号ID')
      return
    }
    if (!etoken.trim()) {
      setFormError('请输入密码')
      return
    }
    try {
      const next = await loginWithIdToken(identity, etoken)
      navigate(next.workbench === 'doctor' ? '/doctor/patients' : '/', { replace: true })
    } catch {
      // The auth provider exposes the server message through `error`.
    }
  }

  return (
    <div className="auth-page">
      <section className="auth-visual">
        <div className="auth-brand">
          <span className="brand-mark" aria-hidden="true">
            <Activity size={18} />
          </span>
          病历智能质控系统
        </div>
        <div className="auth-visual-mark" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      </section>

      <section className="auth-form-side">
        <div className="auth-card">
          <h2 data-ann="login-title">身份验证</h2>
          {queryError || formError || error ? (
            <div className="notice danger" style={{ marginTop: 18 }}>
              <AlertTriangle size={15} />
              <span>{formError || error || '认证已过期，请重新登录。'}</span>
            </div>
          ) : null}
          <form className="auth-form" data-ann="login-form" onSubmit={submit}>
            <label className="form-field">
              <span>账号ID</span>
              <div className="auth-input">
                <IdCard size={15} />
                <input
                  data-ann="login-account"
                  value={identity}
                  autoComplete="username"
                  placeholder="请输入医院账号ID"
                  onChange={(event) => {
                    setIdentity(event.target.value)
                    setFormError('')
                    clearError()
                  }}
                />
              </div>
            </label>
            <label className="form-field">
              <span>密码</span>
              <div className="auth-input">
                <KeyRound size={15} />
                <input
                  data-ann="login-password"
                  value={etoken}
                  type="password"
                  autoComplete="current-password"
                  placeholder="请输入密码"
                  onChange={(event) => {
                    setEtoken(event.target.value)
                    setFormError('')
                    clearError()
                  }}
                />
              </div>
            </label>
            <button
              className="btn primary auth-submit"
              data-ann="login-submit"
              type="submit"
              disabled={loading}
            >
              {loading ? '正在校验' : '进入工作台'}
              {!loading ? <ArrowRight size={15} /> : null}
            </button>
          </form>
          {demoMode ? (
            <div className="auth-demo" data-ann="login-demo-identities">
              <div className="auth-demo-head">
                <span>快捷填入</span>
                <span>{identities.length} 个身份</span>
              </div>
              <div className="auth-demo-grid">
                {identities.map((user) => (
                  <button
                    key={user.id}
                    type="button"
                    className="auth-demo-item"
                    onClick={() => {
                      setIdentity(user.account)
                      setEtoken('valid')
                      setFormError('')
                      clearError()
                    }}
                  >
                    <strong>{user.name}</strong>
                    <span>
                      {user.deptName} {roleSuffix(user.roleName)}
                    </span>
                    <small>{user.account}</small>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  )
}

export function SsoCallbackPage() {
  const { completeSso, error } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    completeSso(searchParams.get('ticket'))
      .then(() => {
        if (alive) navigate('/', { replace: true })
      })
      .catch(() => {
        if (alive) setFailed(true)
      })
    return () => {
      alive = false
    }
  }, [completeSso, navigate, searchParams])

  if (failed) {
    return (
      <div className="state-page">
        <div className="state-card">
          <div className="state-icon" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}>
            <AlertTriangle size={24} />
          </div>
          <h1>认证未通过</h1>
          <p>{error ?? '医院统一认证票据无效，请重新认证。'}</p>
          <div className="state-actions">
            <button className="btn" type="button" onClick={() => navigate(getLoginPath())}>
              返回登录
            </button>
            <button
              className="btn primary"
              type="button"
              onClick={() => navigate('/auth/sso/callback?ticket=demo', { replace: true })}
            >
              重新认证
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="state-page">
      <div className="state-card">
        <div className="state-icon">
          <div className="spinner" />
        </div>
        <h1>正在完成医院认证</h1>
        <p>正在校验认证票据并建立会话，请稍候。</p>
      </div>
    </div>
  )
}

export function EmbedEntryPage() {
  const { embedLogin, error } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [failed, setFailed] = useState(false)
  const params = useMemo(
    () => ({
      id: searchParams.get('id') ?? undefined,
      name: searchParams.get('name') ?? undefined,
      etoken: searchParams.get('etoken') ?? undefined,
      lsh: searchParams.get('lsh') ?? undefined,
      qcType: searchParams.get('qcType') ?? undefined,
      recordDocCode: searchParams.get('recordDocCode') ?? undefined,
      main: searchParams.get('main') ?? undefined,
      ots: searchParams.get('ots') ?? undefined,
    }),
    [searchParams],
  )

  useEffect(() => {
    let alive = true
    embedLogin(params)
      .then(async () => {
        await dataService.autoRunDoctorQcOnEntry().catch(() => undefined)
        if (!alive) return
        navigate(params.lsh ? `/doctor/records/${params.lsh}` : '/doctor/patients', {
          replace: true,
        })
      })
      .catch(() => {
        if (alive) setFailed(true)
      })
    return () => {
      alive = false
    }
  }, [embedLogin, navigate, params])

  if (failed) {
    return (
      <div className="state-page">
        <div className="state-card">
          <div className="state-icon" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}>
            <AlertTriangle size={24} />
          </div>
          <h1>入口校验失败</h1>
          <p>{error ?? '身份或入口参数无效，请从医院系统重新进入。'}</p>
          <div className="state-actions">
            <button className="btn" type="button" onClick={() => navigate(getLoginPath())}>
              返回登录
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="state-page">
      <div className="state-card">
        <div className="state-icon">
          <div className="spinner" />
        </div>
        <h1>正在校验嵌入入口</h1>
        <p>正在校验账号与就诊信息，请稍候。</p>
      </div>
    </div>
  )
}

export function NoPermissionPage() {
  const { session, logout } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const reason = searchParams.get('reason')
  const title =
    reason === 'entry'
      ? '当前账号与入口不匹配'
      : reason === 'permission'
        ? '当前账号无此操作权限'
        : '当前账号无有效业务角色'
  const description =
    reason === 'entry'
      ? '请从对应的工作台入口进入，或联系系统管理员核对角色配置。'
      : '角色权限已变更或当前会话无权访问该页面，请重新认证后重试。'

  return (
    <div className="state-page">
      <div className="state-card">
        <div className="state-icon" style={{ background: 'var(--warning-soft)', color: 'var(--warning-ink)' }}>
          <ShieldCheck size={24} />
        </div>
        <h1>{title}</h1>
        <p>{description}</p>
        <div className="state-actions">
          {session ? (
            <button className="btn" type="button" onClick={() => navigate('/')}>
              返回工作台
            </button>
          ) : null}
          <button
            className="btn primary"
            type="button"
            onClick={() => {
              logout()
              navigate(getLoginPath())
            }}
          >
            重新认证
          </button>
        </div>
      </div>
    </div>
  )
}

export function ScenarioPage() {
  const navigate = useNavigate()
  const identities = scenarioService.listIdentities()
  const [scenario, setScenario] = useState<ScenarioState>(() => scenarioService.get())

  const update = (next: Partial<ScenarioState>) => {
    const merged = { ...scenario, ...next }
    setScenario(merged)
    scenarioService.set(merged)
  }

  return (
    <div className="scenario-wrap">
      <div className="scenario-head">
        <div>
          <h1>联调场景控制</h1>
          <p>用于本地联调状态切换，不进入工作台导航。</p>
        </div>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
          <button className="btn" type="button" onClick={() => navigate(getLoginPath())}>
            返回登录
          </button>
        </div>
      </div>

      <section className="panel" data-ann="scenario-runtime" style={{ marginBottom: 12 }}>
        <div className="panel-header">
          <div className="panel-title">运行参数</div>
        </div>
        <div className="panel-body" style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
          <label style={{ display: 'grid', gap: 6, fontSize: 12 }}>
            请求延迟
            <input
              className="input"
              data-ann="scenario-latency"
              type="number"
              min={0}
              max={5000}
              value={scenario.latencyMs}
              onChange={(event) => update({ latencyMs: Number(event.target.value) })}
            />
          </label>
          <label style={{ display: 'grid', gap: 6, fontSize: 12 }}>
            质控排队时长（毫秒）
            <input
              className="input"
              data-ann="scenario-qc-queued"
              type="number"
              min={0}
              max={10000}
              value={scenario.qcQueuedMs}
              onChange={(event) => update({ qcQueuedMs: Number(event.target.value) })}
            />
          </label>
          <label style={{ display: 'grid', gap: 6, fontSize: 12 }}>
            质控运行时长（毫秒）
            <input
              className="input"
              data-ann="scenario-qc-running"
              type="number"
              min={0}
              max={30000}
              value={scenario.qcRunningMs}
              onChange={(event) => update({ qcRunningMs: Number(event.target.value) })}
            />
          </label>
          <label style={{ display: 'grid', gap: 6, fontSize: 12 }}>
            异常场景
            <select
              className="select"
              data-ann="scenario-failure-mode"
              value={scenario.failureMode}
              onChange={(event) =>
                update({ failureMode: event.target.value as ScenarioState['failureMode'] })
              }
            >
              <option value="none">正常</option>
              <option value="auth">认证失败</option>
              <option value="timeout">请求超时</option>
              <option value="empty">空数据</option>
              <option value="forbidden">权限不足</option>
              <option value="conflict">版本冲突</option>
            </select>
          </label>
        </div>
      </section>

      <div className="scenario-grid" data-ann="scenario-identities">
        {identities.map((identity) => (
          <article
            key={identity.id}
            className={`identity-card ${scenario.identityId === identity.id ? 'selected' : ''}`}
          >
            <h3>
              {identity.name} · {roleSuffix(identity.roleName)}
            </h3>
            <p>
              {identity.account} · {identity.deptName}
            </p>
            <p>
              状态：{identity.status === 'active' ? '启用' : '停用'} · 工作台：
              {identity.workbench === 'doctor'
                ? '医生工作台'
                : identity.workbench === 'management'
                  ? '质控管理工作台'
                  : '无'}
            </p>
            <div className="actions">
              <button
                className="btn sm"
                type="button"
                onClick={() => update({ identityId: identity.id })}
              >
                <UserRound size={13} />
                设为当前身份
              </button>
              <button
                className="btn sm primary"
                type="button"
                onClick={() => {
                  update({ identityId: identity.id })
                  navigate('/auth/sso/callback?ticket=demo')
                }}
              >
                SSO登录
              </button>
            </div>
            <div className="actions">
              <button
                className="btn sm"
                type="button"
                onClick={() => {
                  update({ identityId: identity.id })
                  navigate('/embed?id=D100238&etoken=valid&lsh=ZY20261206001&qcType=1')
                }}
              >
                嵌入入口
              </button>
              <button
                className="btn sm"
                type="button"
                onClick={() => navigate('/embed?id=D100238&etoken=invalid&lsh=ZY20261206001')}
              >
                无效令牌
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}
