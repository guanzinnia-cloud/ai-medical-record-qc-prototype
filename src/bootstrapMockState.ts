declare const __APP_BUILD_ID__: string

const MOCK_BUILD_ID_KEY = 'qc_prototype_build_id'

function resetStaleMockState() {
  try {
    if (localStorage.getItem(MOCK_BUILD_ID_KEY) === __APP_BUILD_ID__) return
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith('qc_')) localStorage.removeItem(key)
    }
    localStorage.setItem(MOCK_BUILD_ID_KEY, __APP_BUILD_ID__)
  } catch {
    // Storage can be unavailable in restricted browser contexts.
  }
}

resetStaleMockState()
