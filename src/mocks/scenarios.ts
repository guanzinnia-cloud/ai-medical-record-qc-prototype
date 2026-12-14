export interface ScenarioState {
  identityId: string
  latencyMs: number
  qcQueuedMs: number
  qcRunningMs: number
  failureMode: 'none' | 'auth' | 'timeout' | 'empty' | 'forbidden' | 'conflict'
}

export const defaultScenario: ScenarioState = {
  identityId: 'doctor_li',
  latencyMs: 260,
  qcQueuedMs: 900,
  qcRunningMs: 2600,
  failureMode: 'none',
}

const key = 'qc_mock_scenario_v1'

export function readScenario(): ScenarioState {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return defaultScenario
    return { ...defaultScenario, ...JSON.parse(raw) }
  } catch {
    return defaultScenario
  }
}

export function writeScenario(next: ScenarioState) {
  localStorage.setItem(key, JSON.stringify(next))
}
