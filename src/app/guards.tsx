import { Navigate, Outlet, useLocation } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useAuth } from './AppProviders'
import { getLoginPath } from '../services/authService'
import type { PermissionCode, Workbench } from '../types'

export function RequireAuth({ workbench }: { workbench?: Workbench }) {
  const { session } = useAuth()
  const location = useLocation()

  if (!session) {
    return <Navigate to={getLoginPath()} replace state={{ from: location.pathname }} />
  }

  if (workbench && session.workbench !== workbench) {
    return <Navigate to="/no-permission?reason=entry" replace />
  }

  return <Outlet />
}

export function RequirePermission({
  permission,
  children,
}: {
  permission: PermissionCode | PermissionCode[]
  children?: ReactNode
}) {
  const { can } = useAuth()
  const allowed = Array.isArray(permission)
    ? permission.some((item) => can(item))
    : can(permission)
  if (!allowed) {
    return <Navigate to="/no-permission?reason=permission" replace />
  }
  return children ? <>{children}</> : <Outlet />
}

export function RoleLanding() {
  const { session } = useAuth()
  if (!session) return <Navigate to={getLoginPath()} replace />
  if (session.workbench === 'doctor') return <Navigate to="/doctor/patients" replace />
  const preferred =
    session.menus.find((menu) => menu.key === 'qc-overview')?.path ??
    session.menus[0]?.path ??
    '/no-permission?reason=permission'
  return <Navigate to={preferred} replace />
}
