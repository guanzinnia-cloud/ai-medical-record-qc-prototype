import { Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, ToastProvider } from './app/AppProviders'
import { RequireAuth, RequirePermission, RoleLanding } from './app/guards'
import { Shell } from './app/Shell'
import {
  EmbedEntryPage,
  LoginPage,
  NoPermissionPage,
  ScenarioPage,
  SsoCallbackPage,
} from './pages/AuthPages'
import {
  DoctorMessagesPage,
  DoctorPatientsPage,
  DoctorRecordPage,
  DoctorTasksPage,
  DoctorTemplatesPage,
} from './pages/DoctorPages'
import {
  QcRecordPage,
  QcRecordsPage,
  QcRulesPage,
  QcScheduledPage,
  QcScheduledRunPage,
  QcTasksPage,
} from './pages/QcPages'
import { QcOverviewPage } from './pages/QcOverviewPage'
import { SystemPage } from './pages/SystemPage'
import { isFeatureEnabled } from './features/featureFlags'
import { P1ReservedPage } from './features/p1/P1ReservedPage'

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <Routes>
          <Route path="/" element={<RoleLanding />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/auth/sso/callback" element={<SsoCallbackPage />} />
          <Route path="/embed" element={<EmbedEntryPage />} />
          <Route path="/no-permission" element={<NoPermissionPage />} />
          <Route path="/__scenario" element={<ScenarioPage />} />

          <Route element={<RequireAuth workbench="doctor" />}>
            <Route path="/doctor" element={<Shell />}>
              <Route index element={<Navigate to="/doctor/patients" replace />} />
              <Route
                path="patients"
                element={
                  <RequirePermission permission="doctor.patients.view">
                    <DoctorPatientsPage />
                  </RequirePermission>
                }
              />
              <Route
                path="records/:lsh"
                element={
                  <RequirePermission permission="doctor.record.view">
                    <DoctorRecordPage />
                  </RequirePermission>
                }
              />
              <Route
                path="messages"
                element={
                  <RequirePermission permission="doctor.messages.view">
                    <DoctorMessagesPage />
                  </RequirePermission>
                }
              />
              <Route
                path="tasks"
                element={
                  <RequirePermission permission="doctor.tasks.view">
                    <DoctorTasksPage />
                  </RequirePermission>
                }
              />
              <Route
                path="templates"
                element={
                  <RequirePermission permission="doctor.templates.view">
                    <DoctorTemplatesPage />
                  </RequirePermission>
                }
              />
            </Route>
          </Route>

          <Route element={<RequireAuth workbench="management" />}>
            <Route path="/qc" element={<Shell />}>
              <Route index element={<Navigate to="/qc/overview" replace />} />
              <Route
                path="overview"
                element={
                  <RequirePermission permission="qc.overview.view">
                    <QcOverviewPage />
                  </RequirePermission>
                }
              />
              <Route
                path="outpatient"
                element={
                  <RequirePermission permission="qc.outpatient.view">
                    <QcRecordsPage type="outpatient" />
                  </RequirePermission>
                }
              />
              <Route
                path="inpatient"
                element={
                  <RequirePermission permission="qc.inpatient.view">
                    <QcRecordsPage type="inpatient" />
                  </RequirePermission>
                }
              />
              <Route
                path="records/:lsh"
                element={
                  <RequirePermission
                    permission={['qc.outpatient.view', 'qc.inpatient.view']}
                  >
                    <QcRecordPage />
                  </RequirePermission>
                }
              />
              <Route
                path="tasks"
                element={
                  <RequirePermission permission="qc.tasks.view">
                    <QcTasksPage />
                  </RequirePermission>
                }
              />
              <Route
                path="scheduled-tasks"
                element={
                  <RequirePermission permission="qc.scheduled.view">
                    <QcScheduledPage />
                  </RequirePermission>
                }
              />
              <Route
                path="scheduled-runs/:runId"
                element={
                  <RequirePermission permission="qc.scheduled.view">
                    <QcScheduledRunPage />
                  </RequirePermission>
                }
              />
              <Route
                path="rules"
                element={
                  <RequirePermission permission="qc.rules.view">
                    <QcRulesPage />
                  </RequirePermission>
                }
              />
              <Route
                path="system/:section"
                element={
                  <RequirePermission permission="system.view">
                    <SystemPage />
                  </RequirePermission>
                }
              />
              {isFeatureEnabled('p1ReportDrilldown') ? (
                <Route
                  path="p1/report-drilldown"
                  element={<P1ReservedPage title="报表下钻" />}
                />
              ) : null}
              {isFeatureEnabled('p1RuleSimulation') ? (
                <Route
                  path="p1/rule-simulation"
                  element={<P1ReservedPage title="规则模拟" />}
                />
              ) : null}
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ToastProvider>
    </AuthProvider>
  )
}
