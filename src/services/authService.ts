import { buildSession, resolveAuthUser, users } from '../mocks/data'
import { readScenario } from '../mocks/scenarios'
import type { AuthSession, EmbedParams } from '../types'
import { ApiError, simulate } from './apiClient'

const SESSION_KEY = 'qc_auth_session_v2'
const DEMO_MODE_KEY = 'qc_demo_mode_v1'

export function isDemoEnvironment() {
  const { protocol, hostname } = window.location
  return (
    protocol === 'file:' ||
    hostname === '127.0.0.1' ||
    hostname === 'localhost'
  )
}

export function rememberDemoMode(enabled: boolean) {
  if (enabled || isDemoEnvironment()) {
    sessionStorage.setItem(DEMO_MODE_KEY, '1')
  } else {
    sessionStorage.removeItem(DEMO_MODE_KEY)
  }
}

export function getLoginPath() {
  return isDemoEnvironment() ||
    sessionStorage.getItem(DEMO_MODE_KEY) === '1'
    ? '/login?demo=1'
    : '/login'
}

function persistSession(session: AuthSession) {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session))
}

function createSession(user: (typeof users)[number], channel: AuthSession['channel']) {
  try {
    return buildSession(user, channel)
  } catch (reason) {
    if (reason instanceof Error && reason.message === 'ROLE_DISABLED') {
      throw new ApiError('ROLE_DISABLED', '该角色已停用，请联系系统管理员')
    }
    throw reason
  }
}

function parseSession(raw: string | null): AuthSession | null {
  if (!raw) return null
  try {
    const session = JSON.parse(raw) as AuthSession
    if (!session?.expiresAt || new Date(session.expiresAt).getTime() <= Date.now()) {
      sessionStorage.removeItem(SESSION_KEY)
      return null
    }
    const user = users
      .map(resolveAuthUser)
      .find((item) => item.id === session.user?.id)
    if (!user || user.status !== 'active' || !user.roleCode || !user.workbench) {
      return session
    }
    const refreshed = createSession(user, session.channel)
    return {
      ...session,
      user: refreshed.user,
      permissions: refreshed.permissions,
      menus: refreshed.menus,
    }
  } catch {
    sessionStorage.removeItem(SESSION_KEY)
    return null
  }
}

export const authService = {
  getSession(): AuthSession | null {
    return parseSession(sessionStorage.getItem(SESSION_KEY))
  },

  async loginWithIdToken(identity: string, etoken: string): Promise<AuthSession> {
    return simulate(
      () => {
        const normalized = identity.trim()
        const user = users
          .map(resolveAuthUser)
          .find(
            (item) => item.id === normalized || item.account === normalized,
          )
        if (!user) {
          throw new ApiError('IDENTITY_NOT_FOUND', '账号ID不存在，请核对后重试')
        }
        if (!etoken.trim() || etoken === 'invalid') {
          throw new ApiError('ETOKEN_INVALID', '密码错误，请重新输入')
        }
        if (user.status !== 'active') {
          throw new ApiError('ACCOUNT_DISABLED', '账号已停用，请联系系统管理员')
        }
        if (!user.roleCode || !user.workbench) {
          throw new ApiError('NO_ROLE', '当前账号无有效业务角色，请联系系统管理员')
        }
        const session = createSession(user, 'sso')
        persistSession(session)
        return session
      },
      { failMode: 'auth' },
    )
  },

  async completeSso(ticket: string | null): Promise<AuthSession> {
    if (!ticket || ticket === 'invalid') {
      throw new ApiError('SSO_TICKET_INVALID', '认证票据无效，请重新登录')
    }
    const scenario = readScenario()
    const user =
      users.map(resolveAuthUser).find((item) => item.id === scenario.identityId) ??
      resolveAuthUser(users[0])
    const session = createSession(user, 'sso')
    persistSession(session)
    return session
  },

  async embedLogin(params: EmbedParams): Promise<AuthSession> {
    return simulate(
      () => {
        const identity = params.id || params.name
        if (!identity || !params.etoken || params.etoken === 'invalid') {
          throw new ApiError('EMBED_INVALID', '入口参数校验失败，请从医院系统重新进入')
        }
        const user = users
          .map(resolveAuthUser)
          .find(
            (item) =>
              item.id === identity ||
              item.account === identity ||
              item.name === identity,
          )
        if (!user) {
          throw new ApiError('EMBED_INVALID', '账号信息不存在，请从医院系统重新进入')
        }
        if (user.workbench !== 'doctor') {
          throw new ApiError('ROLE_MISMATCH', '当前账号与嵌入入口不匹配')
        }
        const session = createSession(user, 'embed')
        persistSession(session)
        return session
      },
      { failMode: 'auth' },
    )
  },

  touchSession(session: AuthSession) {
    const next = { ...session, lastActiveAt: new Date().toISOString() }
    persistSession(next)
    return next
  },

  logout() {
    sessionStorage.removeItem(SESSION_KEY)
  },

  clearSession() {
    sessionStorage.removeItem(SESSION_KEY)
  },
}
