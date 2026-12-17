export type LeaveGuardMode = 'internal' | 'his'
type LeaveGuard = (mode?: LeaveGuardMode) => Promise<boolean>

let activeLeaveGuard: LeaveGuard | null = null

export function registerLeaveGuard(guard: LeaveGuard | null) {
  activeLeaveGuard = guard
}

export async function runLeaveGuard(mode: LeaveGuardMode = 'his'): Promise<boolean> {
  if (!activeLeaveGuard) return true
  try {
    return await activeLeaveGuard(mode)
  } catch {
    return false
  }
}
