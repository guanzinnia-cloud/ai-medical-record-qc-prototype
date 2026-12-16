type LeaveGuard = () => Promise<boolean>

let activeLeaveGuard: LeaveGuard | null = null

export function registerLeaveGuard(guard: LeaveGuard | null) {
  activeLeaveGuard = guard
}

export async function runLeaveGuard(): Promise<boolean> {
  if (!activeLeaveGuard) return true
  try {
    return await activeLeaveGuard()
  } catch {
    return false
  }
}
