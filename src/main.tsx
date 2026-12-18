import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, HashRouter, useLocation } from 'react-router-dom'
import App from './App'
import PrototypeAnnotatorProvider from './prototype-annotator/PrototypeAnnotatorProvider'
import './styles/tokens.css'
import './styles/base.css'
import './styles/layout.css'
import './styles/components.css'
import './styles/pages.css'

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

const standalone = window.location.protocol === 'file:'
if (standalone && !window.location.hash) {
  window.location.hash = '#/login?demo=1'
}
const Router = standalone ? HashRouter : BrowserRouter

function pageKeyForPath(pathname: string) {
  if (pathname === '/login') return 'A01'
  if (pathname === '/__scenario') return 'A06'
  if (pathname === '/doctor/patients') return 'D01'
  if (pathname.startsWith('/doctor/records/')) return 'D02'
  if (pathname === '/doctor/messages') return 'D03'
  if (pathname === '/qc/overview') return 'Q01'
  if (pathname === '/qc/outpatient') return 'Q02'
  if (pathname === '/qc/inpatient') return 'Q03'
  if (pathname.startsWith('/qc/records/')) return 'Q04'
  if (pathname === '/qc/scheduled-tasks') return 'Q06'
  if (pathname.startsWith('/qc/scheduled-runs/')) return 'Q07'
  if (pathname === '/qc/rules') return 'Q08'
  if (pathname === '/qc/system/users') return 'Q09'
  if (pathname === '/qc/system/roles') return 'Q10'
  return undefined
}

function AnnotatedApp() {
  const location = useLocation()
  return (
    <PrototypeAnnotatorProvider
      pageKey={pageKeyForPath(location.pathname)}
      annotationsUrl="/prototype-annotator/annotations.json"
      runtimeBase="/prototype-annotator/"
    >
      <App />
    </PrototypeAnnotatorProvider>
  )
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Router>
      <AnnotatedApp />
    </Router>
  </React.StrictMode>,
)
