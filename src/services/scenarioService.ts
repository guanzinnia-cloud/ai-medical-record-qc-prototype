import { users } from '../mocks/data'
import { readScenario, writeScenario, type ScenarioState } from '../mocks/scenarios'
import type { User } from '../types'

export const scenarioService = {
  get(): ScenarioState {
    return readScenario()
  },
  set(next: ScenarioState) {
    writeScenario(next)
  },
  listIdentities(): User[] {
    return users.filter((user) => user.status === 'active' && user.roleCode && user.workbench)
  },
}
