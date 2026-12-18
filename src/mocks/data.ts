import type {
  AuditLogRow,
  AuthSession,
  DictionaryItem,
  DocumentField,
  DocumentNode,
  FieldControlRow,
  LoginLogRow,
  MenuItem,
  MenuPermissionRow,
  OverviewData,
  PatientVisit,
  PermissionCode,
  QcEvidence,
  QcIssue,
  QcRule,
  QcTask,
  RectificationMessage,
  RoleCode,
  RoleRow,
  RuleFeedbackRecord,
  ScheduledRun,
  ScheduledTask,
  SystemUserRow,
  TemplateItem,
  User,
} from '../types'
import {
  calculateQcScore,
  decorateIssueDeductions,
  isRuleScoreConfigured,
} from '../services/ruleScoring'
import {
  getDocumentDisplayName,
  getDefinitionsForVisitType,
  getStandardDocumentDefinition,
  getStandardDocumentDefinitionByName,
  sortDocumentNodesByCatalog,
} from '../services/documentCatalog'
import type { StandardDocumentDefinition } from '../services/documentCatalog'
import { inferRuleSeverity } from '../services/ruleSeverity'
import ruleCatalog from './ruleCatalog.json'

const scoringRules: QcRule[] = (ruleCatalog as QcRule[]).map((rule) => ({
  ...rule,
  modifyMode: rule.modifyMode ?? 'suggest',
  severity: rule.severity ?? inferRuleSeverity(rule.dimension) ?? 'review',
  enabled: rule.enabled && isRuleScoreConfigured(rule),
}))
const ruleSeverityByCode = new Map(
  scoringRules.map((rule) => [rule.ruleCode, rule.severity]),
)

export const users: User[] = [
  {
    id: 'doctor_li',
    name: '李舒然',
    account: 'D100238',
    roleCode: 'doctor_inpatient',
    roleName: '住院医师',
    deptCode: 'D-CARD',
    deptName: '心病科',
    status: 'active',
    workbench: 'doctor',
    visitScope: 'inpatient',
  },
  {
    id: 'doctor_sun',
    name: '孙嘉',
    account: 'D100315',
    roleCode: 'doctor_outpatient',
    roleName: '门诊接诊医师',
    deptCode: 'D-NEU',
    deptName: '脑病科',
    status: 'active',
    workbench: 'doctor',
    visitScope: 'outpatient',
  },
  {
    id: 'qc_wang',
    name: '王敏',
    account: 'Q200117',
    roleCode: 'qc_director',
    roleName: '质控主任',
    deptCode: 'D-QC',
    deptName: '质控办',
    status: 'active',
    workbench: 'management',
    visitScope: null,
  },
  {
    id: 'mgmt_zhou',
    name: '周远',
    account: 'M300021',
    roleCode: 'medical_record_qc',
    roleName: '病历质检员',
    deptCode: 'D-MRR',
    deptName: '病案室',
    status: 'active',
    workbench: 'management',
    visitScope: null,
  },
  {
    id: 'admin_chen',
    name: '陈立',
    account: 'A900016',
    roleCode: 'system_admin',
    roleName: '系统管理员',
    deptCode: 'D-IT',
    deptName: '信息科',
    status: 'active',
    workbench: 'management',
    visitScope: null,
  },
  {
    id: 'no_role',
    name: '赵宁',
    account: 'N000001',
    roleCode: null,
    roleName: '未分配角色',
    deptCode: 'D-OUT',
    deptName: '门诊部',
    status: 'active',
    workbench: null,
    visitScope: null,
  },
  {
    id: 'disabled_user',
    name: '刘洋',
    account: 'D100422',
    roleCode: 'doctor_inpatient',
    roleName: '住院医师',
    deptCode: 'D-RESP',
    deptName: '肺病科',
    status: 'disabled',
    workbench: null,
    visitScope: null,
  },
]

export const rolePermissions: Record<RoleCode, PermissionCode[]> = {
  doctor_inpatient: [
    'doctor.patients.view',
    'doctor.record.view',
    'doctor.record.edit',
    'doctor.qc.run',
    'doctor.messages.view',
    'doctor.messages.operate',
    'doctor.tasks.view',
    'doctor.tasks.operate',
  ],
  doctor_outpatient: [
    'doctor.patients.view',
    'doctor.record.view',
    'doctor.record.edit',
    'doctor.qc.run',
    'doctor.messages.view',
    'doctor.messages.operate',
    'doctor.tasks.view',
    'doctor.tasks.operate',
  ],
  qc_director: [
    'qc.overview.view',
    'qc.overview.operate',
    'qc.outpatient.view',
    'qc.outpatient.operate',
    'qc.inpatient.view',
    'qc.inpatient.operate',
    'qc.scheduled.view',
    'qc.scheduled.operate',
    'qc.tasks.view',
    'qc.tasks.operate',
    'qc.rules.view',
    'qc.rules.operate',
    'system.view',
    'system.edit',
  ],
  medical_record_qc: [
    'qc.outpatient.view',
    'qc.outpatient.operate',
    'qc.inpatient.view',
    'qc.inpatient.operate',
    'qc.scheduled.view',
    'qc.scheduled.operate',
    'qc.tasks.view',
    'qc.tasks.operate',
  ],
  system_admin: [
    'qc.overview.view',
    'qc.outpatient.view',
    'qc.inpatient.view',
    'qc.scheduled.view',
    'qc.tasks.view',
    'qc.rules.view',
    'system.view',
    'system.edit',
  ],
}

export const ROLE_PERMISSION_OVERRIDE_KEY = 'qc_mock_role_permissions_v3'

export function getRolePermissions(roleCode: RoleCode): PermissionCode[] {
  try {
    const overrides = JSON.parse(
      localStorage.getItem(ROLE_PERMISSION_OVERRIDE_KEY) ?? '{}',
    ) as Partial<Record<RoleCode, PermissionCode[]>>
    return Array.isArray(overrides[roleCode])
      ? overrides[roleCode]
      : (rolePermissions[roleCode] ?? [])
  } catch {
    return rolePermissions[roleCode] ?? []
  }
}

export const doctorMenus: MenuItem[] = [
  {
    key: 'doctor-patients',
    label: '环节质控',
    path: '/doctor/patients',
    permission: 'doctor.patients.view',
    icon: 'users',
  },
]

export const managementMenus: MenuItem[] = [
  {
    key: 'qc-overview',
    label: '质控总览',
    path: '/qc/overview',
    permission: 'qc.overview.view',
    icon: 'chart',
  },
  {
    key: 'qc-scheduled',
    label: '定时批量质控',
    path: '/qc/scheduled-tasks',
    permission: 'qc.scheduled.view',
    icon: 'clock',
  },
  {
    key: 'qc-outpatient',
    label: '门诊质控处理',
    path: '/qc/outpatient',
    permission: 'qc.outpatient.view',
    icon: 'stethoscope',
  },
  {
    key: 'qc-inpatient',
    label: '住院质控处理',
    path: '/qc/inpatient',
    permission: 'qc.inpatient.view',
    icon: 'bed',
  },
  {
    key: 'qc-rules',
    label: '质控规则管理',
    path: '/qc/rules',
    permission: 'qc.rules.view',
    icon: 'shield',
  },
  {
    key: 'system',
    label: '系统管理',
    path: '/qc/system/users',
    permission: 'system.view',
    icon: 'settings',
  },
]

const seededPatientVisits: PatientVisit[] = [
  {
    lsh: 'ZY20261206001',
    hospitalCode: 'H001',
    mrId: 'MR-880011',
    name: '周明远',
    sex: '男',
    age: 62,
    idCard: '310***********2418',
    birthPlace: '江苏省苏州市',
    occupation: '退休人员',
    marital: '已婚',
    ethnicity: '汉族',
    bloodType: 'A 型 Rh 阳性',
    drugAllergy: '否认药物及食物过敏史。',
    visitType: 'inpatient',
    visitTime: '2026-12-02 08:42',
    admissionNo: 'ZY20261206001',
    admissionCount: 2,
    isDischarged: false,
    dept: '心病科',
    bedNo: '12床',
    doctorId: 'doctor_li',
    doctorName: '李舒然',
    submitStatus: 'submitted',
    archiveStatus: 'pending',
    qcStatus: 'done',
    processStatus: '待处理',
    score: 93.5,
    highCount: 2,
    reviewCount: 9,
    latestQcTime: '2026-12-06 10:28:16',
    historyAvailable: true,
  },
  {
    lsh: 'MZ20261206002',
    hospitalCode: 'H001',
    mrId: 'MR-880012',
    name: '徐慧',
    sex: '女',
    age: 45,
    idCard: '320***********1266',
    visitType: 'outpatient',
    visitTime: '2026-12-06 09:10',
    dept: '脾胃病科',
    doctorId: 'doctor_sun',
    doctorName: '孙嘉',
    submitStatus: 'unsubmitted',
    archiveStatus: 'pending',
    qcStatus: 'done',
    processStatus: '编辑中/未提交',
    score: 90,
    highCount: 1,
    reviewCount: 1,
    latestQcTime: '2026-12-06 09:36:24',
    historyAvailable: true,
  },
  {
    lsh: 'ZY20261205003',
    hospitalCode: 'H001',
    mrId: 'MR-880013',
    name: '顾建国',
    sex: '男',
    age: 71,
    idCard: '310***********3075',
    visitType: 'inpatient',
    visitTime: '2026-12-01 14:20',
    admissionNo: 'ZY20261205003',
    admissionCount: 1,
    isDischarged: true,
    dept: '脑病科',
    bedNo: '08床',
    doctorId: 'doctor_li',
    doctorName: '李舒然',
    submitStatus: 'submitted',
    archiveStatus: 'pending',
    qcStatus: 'done',
    processStatus: '待处理',
    score: 95,
    highCount: 1,
    reviewCount: 0,
    latestQcTime: '2026-12-05 16:40:11',
    historyAvailable: true,
  },
  {
    lsh: 'MZ20261205004',
    hospitalCode: 'H001',
    mrId: 'MR-880014',
    name: '林晓',
    sex: '女',
    age: 33,
    idCard: '330***********4821',
    visitType: 'outpatient',
    visitTime: '2026-12-05 10:12',
    dept: '心病科',
    doctorId: 'doctor_sun',
    doctorName: '孙嘉',
    submitStatus: 'submitted',
    archiveStatus: 'pending',
    qcStatus: 'running',
    processStatus: '已提交待质控',
    latestQcTime: '2026-12-06 09:22:10',
    highCount: 0,
    reviewCount: 0,
    historyAvailable: false,
  },
  {
    lsh: 'ZY20261204005',
    hospitalCode: 'H001',
    mrId: 'MR-880015',
    name: '陈志强',
    sex: '男',
    age: 58,
    idCard: '310***********5112',
    visitType: 'inpatient',
    visitTime: '2026-11-29 09:35',
    admissionNo: 'ZY20261204005',
    admissionCount: 1,
    isDischarged: true,
    dept: '肺病科',
    bedNo: '16床',
    doctorId: 'doctor_li',
    doctorName: '李舒然',
    submitStatus: 'submitted',
    archiveStatus: 'pending',
    qcStatus: 'done',
    processStatus: '待处理',
    score: 88,
    highCount: 3,
    reviewCount: 1,
    latestQcTime: '2026-12-04 15:20:33',
    historyAvailable: true,
  },
  {
    lsh: 'MZ20261204006',
    hospitalCode: 'H001',
    mrId: 'MR-880016',
    name: '吴佳宁',
    sex: '女',
    age: 27,
    idCard: '320***********2649',
    visitType: 'outpatient',
    visitTime: '2026-12-04 11:02',
    dept: '脾胃病科',
    doctorId: 'doctor_sun',
    doctorName: '孙嘉',
    submitStatus: 'submitted',
    archiveStatus: 'archived',
    qcStatus: 'done',
    processStatus: '已归档',
    score: 98,
    highCount: 0,
    reviewCount: 0,
    latestQcTime: '2026-12-04 12:12:08',
    archiveTime: '2026-12-04 17:30:22',
    archiveOperator: '王敏',
    historyAvailable: false,
  },
  {
    lsh: 'ZY20261203007',
    hospitalCode: 'H001',
    mrId: 'MR-880017',
    name: '赵海生',
    sex: '男',
    age: 66,
    idCard: '310***********6158',
    visitType: 'inpatient',
    visitTime: '2026-11-27 08:15',
    admissionNo: 'ZY20261203007',
    admissionCount: 3,
    isDischarged: true,
    dept: '内分泌科',
    bedNo: '21床',
    doctorId: 'doctor_li',
    doctorName: '李舒然',
    submitStatus: 'submitted',
    archiveStatus: 'archived',
    qcStatus: 'done',
    processStatus: '已通过',
    score: 82,
    highCount: 1,
    reviewCount: 2,
    latestQcTime: '2026-12-03 09:45:12',
    archiveSource: 'review_passed',
    archiveTime: '2026-12-04 10:06:18',
    archiveOperator: '王敏',
    historyAvailable: true,
  },
  {
    lsh: 'MZ20261203008',
    hospitalCode: 'H001',
    mrId: 'MR-880018',
    name: '沈丽华',
    sex: '女',
    age: 52,
    idCard: '330***********1810',
    visitType: 'outpatient',
    visitTime: '2026-12-03 14:50',
    dept: '心病科',
    doctorId: 'doctor_sun',
    doctorName: '孙嘉',
    submitStatus: 'submitted',
    archiveStatus: 'pending',
    qcStatus: 'failed',
    processStatus: '已提交待质控',
    highCount: 0,
    reviewCount: 0,
    latestQcTime: '2026-12-03 15:06:36',
    historyAvailable: false,
  },
  {
    lsh: 'ZY20261202009',
    hospitalCode: 'H001',
    mrId: 'MR-880019',
    name: '陆文博',
    sex: '男',
    age: 49,
    idCard: '310***********7724',
    visitType: 'inpatient',
    visitTime: '2026-11-25 10:05',
    admissionNo: 'ZY20261202009',
    admissionCount: 1,
    isDischarged: false,
    dept: '脾胃病科',
    bedNo: '05床',
    doctorId: 'doctor_li',
    doctorName: '李舒然',
    submitStatus: 'unsubmitted',
    archiveStatus: 'pending',
    qcStatus: 'not_run',
    processStatus: '编辑中/未提交',
    highCount: 0,
    reviewCount: 0,
    historyAvailable: true,
  },
  {
    lsh: 'MZ20261202010',
    hospitalCode: 'H001',
    mrId: 'MR-880020',
    name: '唐雨桐',
    sex: '女',
    age: 38,
    idCard: '320***********3941',
    visitType: 'outpatient',
    visitTime: '2026-12-02 08:55',
    dept: '脑病科',
    doctorId: 'doctor_sun',
    doctorName: '孙嘉',
    submitStatus: 'submitted',
    archiveStatus: 'pending',
    qcStatus: 'done',
    processStatus: '待处理',
    score: 88,
    highCount: 1,
    reviewCount: 1,
    latestQcTime: '2026-12-02 10:20:00',
    historyAvailable: false,
  },
  {
    lsh: 'ZY20261201011',
    hospitalCode: 'H001',
    mrId: 'MR-880021',
    name: '韩立新',
    sex: '男',
    age: 74,
    idCard: '310***********1027',
    visitType: 'inpatient',
    visitTime: '2026-11-23 11:20',
    admissionNo: 'ZY20261201011',
    admissionCount: 2,
    isDischarged: true,
    dept: '肺病科',
    bedNo: '11床',
    doctorId: 'doctor_li',
    doctorName: '李舒然',
    submitStatus: 'submitted',
    archiveStatus: 'pending',
    qcStatus: 'done',
    processStatus: '待处理',
    score: 89,
    highCount: 2,
    reviewCount: 2,
    latestQcTime: '2026-12-01 15:40:00',
    historyAvailable: true,
  },
  {
    lsh: 'MZ20261130012',
    hospitalCode: 'H001',
    mrId: 'MR-880022',
    name: '许安然',
    sex: '女',
    age: 29,
    idCard: '330***********5680',
    visitType: 'outpatient',
    visitTime: '2026-11-30 16:10',
    dept: '心病科',
    doctorId: 'doctor_sun',
    doctorName: '孙嘉',
    submitStatus: 'submitted',
    archiveStatus: 'archived',
    qcStatus: 'done',
    processStatus: '已归档',
    score: 96,
    highCount: 0,
    reviewCount: 1,
    latestQcTime: '2026-11-30 16:38:42',
    archiveTime: '2026-12-01 09:10:08',
    archiveOperator: '王敏',
    historyAvailable: false,
  },
  {
    lsh: 'MZ20261206021',
    hospitalCode: 'H001',
    mrId: 'MR-880121',
    name: '王芳',
    sex: '女',
    age: 41,
    idCard: '320***********2181',
    visitType: 'outpatient',
    visitTime: '2026-12-06 08:36',
    dept: '脾胃病科',
    doctorId: 'doctor_sun',
    doctorName: '孙嘉',
    submitStatus: 'submitted',
    archiveStatus: 'archived',
    qcStatus: 'done',
    processStatus: '已通过',
    score: 88,
    highCount: 1,
    reviewCount: 1,
    latestQcTime: '2026-12-06 09:18:22',
    archiveSource: 'review_passed',
    archiveTime: '2026-12-06 10:32:06',
    archiveOperator: '王敏',
    historyAvailable: true,
  },
  {
    lsh: 'MZ20261206022',
    hospitalCode: 'H001',
    mrId: 'MR-880122',
    name: '李娜',
    sex: '女',
    age: 36,
    idCard: '330***********7245',
    visitType: 'outpatient',
    visitTime: '2026-12-06 09:24',
    dept: '脾胃病科',
    doctorId: 'doctor_sun',
    doctorName: '孙嘉',
    submitStatus: 'submitted',
    archiveStatus: 'pending',
    qcStatus: 'done',
    processStatus: '待处理',
    score: 84,
    highCount: 1,
    reviewCount: 0,
    latestQcTime: '2026-12-06 10:02:14',
    historyAvailable: true,
  },
  {
    lsh: 'MZ20261206023',
    hospitalCode: 'H001',
    mrId: 'MR-880123',
    name: '张伟',
    sex: '男',
    age: 55,
    idCard: '310***********5338',
    visitType: 'outpatient',
    visitTime: '2026-12-06 10:08',
    dept: '心病科',
    doctorId: 'doctor_sun',
    doctorName: '孙嘉',
    submitStatus: 'submitted',
    archiveStatus: 'pending',
    qcStatus: 'done',
    processStatus: '待处理',
    score: 92,
    highCount: 0,
    reviewCount: 1,
    latestQcTime: '2026-12-06 10:44:36',
    historyAvailable: false,
  },
  {
    lsh: 'MZ20261206024',
    hospitalCode: 'H001',
    mrId: 'MR-880124',
    name: '刘洋',
    sex: '男',
    age: 47,
    idCard: '320***********8840',
    visitType: 'outpatient',
    visitTime: '2026-12-06 11:14',
    dept: '脑病科',
    doctorId: 'doctor_sun',
    doctorName: '孙嘉',
    submitStatus: 'submitted',
    archiveStatus: 'pending',
    qcStatus: 'done',
    processStatus: '待处理',
    score: 91,
    highCount: 1,
    reviewCount: 0,
    latestQcTime: '2026-12-06 12:06:08',
    historyAvailable: true,
  },
  {
    lsh: 'MZ20261206025',
    hospitalCode: 'H001',
    mrId: 'MR-880125',
    name: '陈晨',
    sex: '女',
    age: 31,
    idCard: '330***********3152',
    visitType: 'outpatient',
    visitTime: '2026-12-06 13:22',
    dept: '肺病科',
    doctorId: 'doctor_sun',
    doctorName: '孙嘉',
    submitStatus: 'submitted',
    archiveStatus: 'pending',
    qcStatus: 'done',
    processStatus: '待处理',
    score: 97,
    highCount: 0,
    reviewCount: 0,
    latestQcTime: '2026-12-06 14:10:26',
    historyAvailable: false,
  },
  {
    lsh: 'MZ20261206026',
    hospitalCode: 'H001',
    mrId: 'MR-880126',
    name: '周杰',
    sex: '男',
    age: 63,
    idCard: '310***********4927',
    visitType: 'outpatient',
    visitTime: '2026-12-06 14:18',
    dept: '内分泌科',
    doctorId: 'doctor_sun',
    doctorName: '孙嘉',
    submitStatus: 'submitted',
    archiveStatus: 'archived',
    qcStatus: 'done',
    processStatus: '已归档',
    score: 94,
    highCount: 1,
    reviewCount: 1,
    latestQcTime: '2026-12-06 15:02:10',
    archiveTime: '2026-12-06 17:20:32',
    archiveOperator: '王敏',
    historyAvailable: true,
  },
  {
    lsh: 'ZY20261206031',
    hospitalCode: 'H001',
    mrId: 'MR-880131',
    name: '郑国',
    sex: '男',
    age: 69,
    idCard: '310***********6204',
    visitType: 'inpatient',
    visitTime: '2026-12-06 07:42',
    admissionNo: 'ZY20261206031',
    admissionCount: 1,
    isDischarged: false,
    dept: '心病科',
    bedNo: '09床',
    doctorId: 'doctor_li',
    doctorName: '李舒然',
    submitStatus: 'submitted',
    archiveStatus: 'archived',
    qcStatus: 'done',
    processStatus: '已通过',
    score: 86,
    highCount: 1,
    reviewCount: 1,
    latestQcTime: '2026-12-06 09:10:18',
    archiveSource: 'review_passed',
    archiveTime: '2026-12-06 11:20:16',
    archiveOperator: '王敏',
    historyAvailable: true,
  },
  {
    lsh: 'ZY20261206032',
    hospitalCode: 'H001',
    mrId: 'MR-880132',
    name: '王强',
    sex: '男',
    age: 57,
    idCard: '320***********7731',
    visitType: 'inpatient',
    visitTime: '2026-12-06 08:16',
    admissionNo: 'ZY20261206032',
    admissionCount: 2,
    isDischarged: true,
    dept: '脑病科',
    bedNo: '15床',
    doctorId: 'doctor_li',
    doctorName: '李舒然',
    submitStatus: 'submitted',
    archiveStatus: 'pending',
    qcStatus: 'done',
    processStatus: '待处理',
    score: 82,
    highCount: 3,
    reviewCount: 3,
    latestQcTime: '2026-12-06 09:48:44',
    historyAvailable: true,
  },
  {
    lsh: 'ZY20261206033',
    hospitalCode: 'H001',
    mrId: 'MR-880133',
    name: '孙丽',
    sex: '女',
    age: 45,
    idCard: '330***********2146',
    visitType: 'inpatient',
    visitTime: '2026-12-06 09:30',
    admissionNo: 'ZY20261206033',
    admissionCount: 1,
    isDischarged: true,
    dept: '脾胃病科',
    bedNo: '06床',
    doctorId: 'doctor_li',
    doctorName: '李舒然',
    submitStatus: 'submitted',
    archiveStatus: 'pending',
    qcStatus: 'done',
    processStatus: '待处理',
    score: 89,
    highCount: 1,
    reviewCount: 1,
    latestQcTime: '2026-12-06 10:26:30',
    historyAvailable: true,
  },
  {
    lsh: 'ZY20261206034',
    hospitalCode: 'H001',
    mrId: 'MR-880134',
    name: '赵敏',
    sex: '女',
    age: 52,
    idCard: '310***********6859',
    visitType: 'inpatient',
    visitTime: '2026-12-06 10:12',
    admissionNo: 'ZY20261206034',
    admissionCount: 3,
    isDischarged: true,
    dept: '肺病科',
    bedNo: '18床',
    doctorId: 'doctor_li',
    doctorName: '李舒然',
    submitStatus: 'submitted',
    archiveStatus: 'pending',
    qcStatus: 'done',
    processStatus: '待处理',
    score: 89,
    highCount: 1,
    reviewCount: 1,
    latestQcTime: '2026-12-06 11:18:52',
    historyAvailable: true,
  },
  {
    lsh: 'ZY20261206035',
    hospitalCode: 'H001',
    mrId: 'MR-880135',
    name: '吴磊',
    sex: '男',
    age: 60,
    idCard: '320***********9412',
    visitType: 'inpatient',
    visitTime: '2026-12-06 11:50',
    admissionNo: 'ZY20261206035',
    admissionCount: 1,
    isDischarged: true,
    dept: '内分泌科',
    bedNo: '22床',
    doctorId: 'doctor_li',
    doctorName: '李舒然',
    submitStatus: 'submitted',
    archiveStatus: 'archived',
    qcStatus: 'done',
    processStatus: '已归档',
    score: 93,
    highCount: 1,
    reviewCount: 1,
    latestQcTime: '2026-12-06 12:30:18',
    archiveTime: '2026-12-06 18:02:44',
    archiveOperator: '李质检',
    historyAvailable: true,
  },
  {
    lsh: 'ZY20261206036',
    hospitalCode: 'H001',
    mrId: 'MR-880136',
    name: '周岚',
    sex: '女',
    age: 46,
    idCard: '320***********3628',
    visitType: 'inpatient',
    visitTime: '2026-12-06 12:10',
    admissionNo: 'ZY20261206036',
    admissionCount: 1,
    isDischarged: false,
    dept: '心病科',
    bedNo: '23床',
    doctorId: 'doctor_li',
    doctorName: '李舒然',
    submitStatus: 'submitted',
    archiveStatus: 'pending',
    qcStatus: 'queued',
    processStatus: '已提交待质控',
    latestQcTime: '2026-12-06 13:05:20',
    highCount: 0,
    reviewCount: 0,
    historyAvailable: true,
  },
]

const demoPatientSurnames = [
  '张',
  '王',
  '李',
  '赵',
  '陈',
  '刘',
  '杨',
  '黄',
  '周',
  '吴',
  '徐',
  '孙',
  '胡',
  '朱',
  '高',
  '林',
]
const demoPatientGivenNames = ['建华', '淑芬', '志明', '雅琴']
const demoDoctorRoster: Record<
  PatientVisit['visitType'],
  Array<{ id: string; name: string; dept: string }>
> = {
  outpatient: [
    { id: 'doctor_sun', name: '孙嘉', dept: '脑病科' },
    { id: 'doctor_zhou', name: '周敏', dept: '脾胃病科' },
    { id: 'doctor_gao', name: '高远', dept: '心病科' },
    { id: 'doctor_lin', name: '林晓雯', dept: '肺病科' },
    { id: 'doctor_chen', name: '陈思', dept: '内分泌科' },
  ],
  inpatient: [
    { id: 'doctor_li', name: '李舒然', dept: '心病科' },
    { id: 'doctor_gu', name: '顾海', dept: '脑病科' },
    { id: 'doctor_xu', name: '徐静', dept: '肺病科' },
    { id: 'doctor_wen', name: '周文', dept: '脾胃病科' },
    { id: 'doctor_zhao', name: '赵敏', dept: '内分泌科' },
  ],
}

function demoPatientName(index: number) {
  return `${demoPatientSurnames[index % demoPatientSurnames.length]}${
    demoPatientGivenNames[Math.floor(index / demoPatientSurnames.length)]
  }`
}

function demoLsh(visitType: PatientVisit['visitType'], index: number) {
  return `${visitType === 'outpatient' ? 'MZ' : 'ZY'}202611${String(
    (visitType === 'outpatient' ? 10800 : 10700) + index,
  ).padStart(5, '0')}`
}

function createDemoPatients(
  visitType: PatientVisit['visitType'],
  startSequence: number,
): PatientVisit[] {
  const doctors = demoDoctorRoster[visitType]
  return Array.from({ length: 64 }, (_, index) => {
    const sequence = startSequence + index
    const isOutpatient = visitType === 'outpatient'
    const doctor = doctors[index % doctors.length]
    const day = 22 - Math.floor(index / 4)
    const hour = 8 + (index % 8)
    const minute = (index * 7) % 60
    const submitted = index % 5 !== 0
    const unsubmittedQcStates: PatientVisit['qcStatus'][] = [
      'not_run',
      'done',
      'failed',
      'not_run',
      'cancelled',
      'done',
      'queued',
      'running',
    ]
    let qcStatus: PatientVisit['qcStatus'] = !submitted
      ? unsubmittedQcStates[index % unsubmittedQcStates.length]
      : index % 17 === 0
        ? 'not_run'
        : index % 23 === 0
          ? 'queued'
          : index % 9 === 0
            ? 'running'
            : index % 13 === 0
              ? 'failed'
              : 'done'
    if (visitType === 'inpatient' && doctor.id === 'doctor_li') {
      if (index === 20) qcStatus = 'queued'
      if (index === 25) qcStatus = 'running'
      if (index === 30) qcStatus = 'failed'
    }
    const archiveStatus: PatientVisit['archiveStatus'] =
      submitted && qcStatus === 'done' && index % 11 === 0 ? 'archived' : 'pending'
    const processStatus: PatientVisit['processStatus'] = !submitted
      ? '编辑中/未提交'
      : archiveStatus === 'archived'
        ? '已归档'
        : qcStatus === 'done'
          ? '待处理'
          : '已提交待质控'
    const hasScore = qcStatus === 'done'

    return {
      lsh: `${isOutpatient ? 'MZ' : 'ZY'}202611${String(sequence).padStart(5, '0')}`,
      hospitalCode: 'H001',
      mrId: `MR-${String(sequence).padStart(6, '0')}`,
      name: demoPatientName(index),
      sex: index % 2 === 0 ? '男' : '女',
      age: 24 + ((index * 7) % 63),
      idCard: `310***********${String(1000 + index).slice(-4)}`,
      visitType,
      visitTime: `2026-11-${String(day).padStart(2, '0')} ${String(hour).padStart(2, '0')}:${String(
        minute,
      ).padStart(2, '0')}`,
      admissionNo: isOutpatient ? undefined : `ZY202611${String(sequence).padStart(5, '0')}`,
      admissionCount: isOutpatient ? undefined : 1 + (index % 3),
      isDischarged: isOutpatient ? undefined : index % 3 !== 0,
      dept: doctor.dept,
      bedNo: isOutpatient ? undefined : `${String((index % 30) + 1).padStart(2, '0')}床`,
      doctorId: doctor.id,
      doctorName: doctor.name,
      submitStatus: submitted ? 'submitted' : 'unsubmitted',
      submitTime: submitted
        ? `2026-11-${String(day).padStart(2, '0')} ${String(hour).padStart(2, '0')}:${String(
            minute,
          ).padStart(2, '0')}`
        : undefined,
      archiveStatus,
      archiveSource: archiveStatus === 'archived' ? 'direct' : undefined,
      qcStatus,
      processStatus,
      score: hasScore ? 72 + ((index * 11) % 25) : undefined,
      highCount: hasScore ? index % 4 : 0,
      reviewCount: hasScore ? index % 3 : 0,
      latestQcTime:
        ['done', 'queued', 'running', 'failed'].includes(qcStatus)
          ? `2026-12-${String(6 - Math.floor(index / 16)).padStart(2, '0')} ${String(
              9 + (index % 8),
            ).padStart(2, '0')}:${String((index * 3) % 60).padStart(2, '0')}:16`
          : undefined,
      archiveTime:
        archiveStatus === 'archived'
          ? `2026-12-${String(6 - Math.floor(index / 16)).padStart(2, '0')} 18:20:08`
          : undefined,
      archiveOperator: archiveStatus === 'archived' ? '王敏' : undefined,
      historyAvailable: index % 3 !== 0,
    }
  })
}

const rawPatientVisits: PatientVisit[] = [
  ...seededPatientVisits,
  ...createDemoPatients('inpatient', 10700),
  ...createDemoPatients('outpatient', 10800),
]

const demoIssueTemplates: Array<
  Pick<
    QcIssue,
    | 'severity'
    | 'issueType'
    | 'title'
    | 'location'
    | 'original'
    | 'suggestion'
    | 'aiExplanation'
    | 'ruleBasis'
    | 'targetFieldKey'
    | 'targetFieldLabel'
    | 'proposedValue'
  >
> = [
  {
    severity: 'high',
    issueType: '关键错误',
    title: '现病史缺少明确起病时间',
    location: '本次记录—病历文书—现病史',
    original: '患者 1 月前出现腹胀、纳差。',
    suggestion: '补充首次症状出现的年月。',
    aiExplanation: '现病史只描述“1 月前”，缺少可核对的起病年月。',
    ruleBasis: '现病史应记录症状出现时间、诱因、经过和变化。',
    targetFieldKey: 'present_illness',
    targetFieldLabel: '现病史',
    proposedValue:
      '患者 1 月前出现腹胀、纳差，近 3 天加重，进食后明显，伴反酸嗳气。',
  },
  {
    severity: 'review',
    issueType: '逻辑一致性',
    title: '主诉与现病史病程时间不一致',
    location: '本次记录—病历文书—主诉',
    original: '主诉记录反复 1 周，现病史记录 1 月。',
    suggestion: '核对主诉和现病史的病程时间。',
    aiExplanation: '主诉与现病史对症状持续时间的描述不一致。',
    ruleBasis: '主诉与现病史中的病程时间应保持一致。',
    targetFieldKey: 'chief_complaint',
    targetFieldLabel: '主诉',
    proposedValue: '腹胀纳差反复 1 月，加重 3 天。',
  },
  {
    severity: 'review',
    issueType: '中医辨证与用药核查',
    title: '中医证型与治则需进一步核对',
    location: '本次记录—病历文书—治则治法',
    original: '证型与治则描述缺少对应关系说明。',
    suggestion: '核对证型、治则和方药是否对应。',
    aiExplanation: '中医诊断、证型和治则之间存在对应关系，需要人工确认。',
    ruleBasis: '中医诊断、证型、治则治法与方药应相互对应。',
    targetFieldKey: 'treatment_principle',
    targetFieldLabel: '治则治法',
    proposedValue: '益气养阴，宁心安神。',
  },
  {
    severity: 'high',
    issueType: '诊断与检查关联',
    title: '检查结果未在病历中引用',
    location: '本次记录—病历文书—现病史',
    original: '已完成相关检查，未记录检查结果。',
    suggestion: '补充检查结果及对诊疗方案的影响。',
    aiExplanation: '本次存在检查记录，但病历未引用关键结果。',
    ruleBasis: '完成检查后应在病历中记录结果及处理依据。',
    targetFieldKey: 'present_illness',
    targetFieldLabel: '现病史',
    proposedValue:
      '患者 1 月前出现腹胀、纳差，进食后明显，伴反酸嗳气。今日腹部超声提示肝内胆管轻度扩张，胆囊壁毛糙。',
  },
  {
    severity: 'high',
    issueType: '前后不一致',
    title: '既往史混入本次现病史内容',
    location: '本次记录—病历文书—既往史',
    original: '既往史记录“近 1 月出现腹胀纳差”，该内容与本次现病史重复。',
    suggestion: '将近期症状从既往史移至现病史，仅保留既往疾病及治疗情况。',
    aiExplanation: '既往史中出现本次病程相关描述，现病史与既往史内容边界不清。',
    ruleBasis: '既往史应记录既往疾病及治疗情况，不应混入本次现病史。',
    targetFieldKey: 'past_history',
    targetFieldLabel: '既往史',
    proposedValue: '高血压病史 8 年，规律服用氨氯地平；否认糖尿病、脑卒中病史。',
  },
  {
    severity: 'high',
    issueType: '中医辨证与用药核查',
    title: '中医四诊与证型对应依据不足',
    location: '本次记录—病历文书—中医四诊',
    original: '舌淡暗、苔薄白，脉沉细，证型记录为气阴两虚证。',
    suggestion: '补充四诊表现与气阴两虚证的对应说明。',
    aiExplanation: '四诊表现与气阴两虚证之间缺少明确的辨证依据说明。',
    ruleBasis: '中医证型应由四诊信息支撑，并保持证型与治则一致。',
    targetFieldKey: 'tcm_four_diagnosis',
    targetFieldLabel: '中医四诊',
    proposedValue: '面色少华，语声低微，舌淡暗、苔薄白，脉沉细，符合气阴两虚证。',
  },
  {
    severity: 'high',
    issueType: '中医辨证与用药核查',
    title: '治则治法与中医证型不符',
    location: '本次记录—病历文书—治则治法',
    original: '证型记录为气阴两虚证，治则记录为温阳利水。',
    suggestion: '将治则治法调整为益气养阴、宁心安神。',
    aiExplanation: '中医证型为气阴两虚证，但治则治法为温阳利水，二者不一致。',
    ruleBasis: '治则治法应与中医证型保持一致。',
    targetFieldKey: 'treatment_principle',
    targetFieldLabel: '治则治法',
    proposedValue: '益气养阴，宁心安神。',
  },
  {
    severity: 'review',
    issueType: '已做检查未记录',
    title: '已完成检查结果未在病程记录中引用',
    location: '本次记录—病历文书—病情变化',
    original: '今日患者腹胀较前减轻，继续当前治疗。',
    suggestion: '补充腹部超声结果及对后续治疗的影响。',
    aiExplanation: '腹部超声已完成并回报，但本次病程记录未引用关键结论。',
    ruleBasis: '已完成检查的关键结果应在病程记录中体现。',
    targetFieldKey: 'present_illness',
    targetFieldLabel: '现病史',
    proposedValue:
      '患者 1 月前出现腹胀、纳差，进食后明显，伴反酸嗳气。今日腹部超声提示肝内胆管轻度扩张，胆囊壁毛糙。',
  },
  {
    severity: 'review',
    issueType: '中医辨证与用药核查',
    title: '中药方药与治则治法需核对',
    location: '本次记录—病历文书—方药',
    original: '治则治法为益气养阴，方药记录炙甘草汤加减。',
    suggestion: '核对治则治法与方药组成是否一致，并补充随证加减说明。',
    aiExplanation: '方药组成与当前治则治法需要医生核对，避免证治不符。',
    ruleBasis: '中药方药应与中医证型、治则治法保持一致。',
    targetFieldKey: 'prescription',
    targetFieldLabel: '方药',
    proposedValue:
      '炙甘草汤加减：炙甘草 10g，党参 12g，生地黄 15g，麦冬 12g，桂枝 6g，阿胶 6g。',
  },
  {
    severity: 'review',
    issueType: '诊断与检查关联',
    title: '出院诊断与诊疗经过关联需复核',
    location: '本次记录—病历文书—中医诊断',
    original: '出院诊断为心悸（气阴两虚证），诊疗经过未引用关键检查结果。',
    suggestion: '补充支持出院诊断的关键检查结果及诊疗依据。',
    aiExplanation: '诊疗经过未引用支持出院诊断的关键检查结果，关联关系需人工确认。',
    ruleBasis: '出院诊断应与诊疗经过和关键检查结果相互对应。',
    targetFieldKey: 'tcm_diagnosis',
    targetFieldLabel: '中医诊断',
    proposedValue: '心悸（气阴两虚证）',
  },
]

const demoIssueRuleCodes: Record<string, string> = {
  现病史缺少明确起病时间: 'XLS-0054',
  主诉与现病史病程时间不一致: 'XLS-0049',
  中医证型与治则需进一步核对: 'DOCX-0009-1',
  检查结果未在病历中引用: 'XLS-0148',
  既往史混入本次现病史内容: 'XLS-0056',
  中医四诊与证型对应依据不足: 'XLS-0119',
  治则治法与中医证型不符: 'DOCX-0009-1',
  已完成检查结果未在病程记录中引用: 'XLS-0148',
  中药方药与治则治法需核对: 'DOCX-0010-1',
  出院诊断与诊疗经过关联需复核: 'XLS-0338',
}

function resolveDemoIssueRuleCode(
  title: string,
  isOutpatient: boolean,
  fallback: string,
) {
  if (isOutpatient) return 'DOCX-0035-1'
  return demoIssueRuleCodes[title] ?? fallback
}

const demoIssueExtraEvidence: Record<
  string,
  Omit<QcEvidence, 'id' | 'status'>
> = {
  现病史缺少明确起病时间: {
    directory: '本次记录',
    category: '病历文书',
    relation: '同次其他文书',
    type: '主诉',
    sourceName: '主诉',
    text: '腹胀纳差反复 1 月，加重 3 天。',
  },
  主诉与现病史病程时间不一致: {
    directory: '本次记录',
    category: '病历文书',
    relation: '同次其他文书',
    type: '现病史',
    sourceName: '现病史',
    text: '患者 1 月前出现胃脘胀满，近 3 天症状加重。',
  },
  中医证型与治则需进一步核对: {
    directory: '本次记录',
    category: '病历文书',
    relation: '医嘱',
    type: '中药医嘱',
    sourceName: '中药医嘱',
    text: '炙甘草汤加减，水煎服，每日一剂。',
  },
  检查结果未在病历中引用: {
    directory: '本次记录',
    category: '检验',
    relation: '检验报告',
    type: '住院检验报告',
    sourceName: '血常规',
    text: '白细胞 11.2×10^9/L，中性粒细胞比例 82%。',
  },
  既往史混入本次现病史内容: {
    directory: '本次记录',
    category: '病历文书',
    relation: '同次其他文书',
    type: '现病史',
    sourceName: '现病史',
    text: '患者 1 月前出现腹胀、纳差，进食后明显，伴反酸嗳气。',
  },
  中医四诊与证型对应依据不足: {
    directory: '本次记录',
    category: '病历文书',
    relation: '同次其他文书',
    type: '证型',
    sourceName: '证型',
    text: '气阴两虚证。',
  },
  治则治法与中医证型不符: {
    directory: '本次记录',
    category: '病历文书',
    relation: '同次其他文书',
    type: '证型',
    sourceName: '证型',
    text: '气阴两虚证。',
  },
  已完成检查结果未在病程记录中引用: {
    directory: '本次记录',
    category: '检查',
    relation: '检查报告',
    type: '腹部超声报告',
    sourceName: '腹部超声',
    text: '肝内胆管轻度扩张，胆囊壁毛糙，建议结合临床复查。',
  },
  中药方药与治则治法需核对: {
    directory: '本次记录',
    category: '病历文书',
    relation: '同次其他文书',
    type: '治则治法',
    sourceName: '治则治法',
    text: '益气养阴，宁心安神。',
  },
  出院诊断与诊疗经过关联需复核: {
    directory: '本次记录',
    category: '检查',
    relation: '检查报告',
    type: '心电图报告',
    sourceName: '心电图',
    text: '窦性心律，偶发室性早搏，ST-T 改变。',
  },
}

function createDemoIssueEvidence(
  template: (typeof demoIssueTemplates)[number],
  issueId: string,
  docName: string,
): QcEvidence[] {
  const base: QcEvidence = {
    id: `${issueId}-evidence`,
    directory: '本次记录',
    category: '病历文书',
    relation: '当前文书',
    type: docName,
    sourceName: template.targetFieldLabel ?? '病历内容',
    text: template.original,
    status: 'available',
  }
  const extra = demoIssueExtraEvidence[template.title]
  return extra
    ? [
        base,
        {
          ...extra,
          id: `${issueId}-evidence-2`,
          status: 'available',
        },
      ]
    : [base]
}

function demoEligibleIssueIndices() {
  return Array.from({ length: 64 }, (_, index) => index)
    .filter(
      (index) =>
        index % 5 !== 0 &&
        index % 9 !== 0 &&
        index % 11 !== 0 &&
        index % 13 !== 0,
    )
}

function demoIssueIds(visitType: PatientVisit['visitType'], index: number) {
  const count = (index % 3) + 3
  return Array.from(
    { length: count },
    (_, issueIndex) => `demo-issue-${visitType}-${index}-${issueIndex + 1}`,
  )
}

function createDemoIssues(
  visitType: PatientVisit['visitType'],
  limit: number,
): QcIssue[] {
  return demoEligibleIssueIndices()
    .slice(0, limit)
    .flatMap((index, issueIndex) => {
      const lsh = demoLsh(visitType, index)
      const isOutpatient = visitType === 'outpatient'
      const docId = `${lsh}-doc-${isOutpatient ? 'outpatient-first' : 'admission'}`
      return demoIssueIds(visitType, index).map((issueId, issueOffset) => {
        const template =
          demoIssueTemplates[(issueIndex + issueOffset) % demoIssueTemplates.length]
        return {
          id: issueId,
          lsh,
          docId,
          docName: isOutpatient ? '门诊初诊记录' : '入院记录',
          ...template,
          evidenceStatus: 'available',
          evidence: createDemoIssueEvidence(
            template,
            issueId,
            isOutpatient ? '门诊初诊记录' : '入院记录',
          ),
          modifiable: false,
          fixMode: 'none',
          proposedValue: undefined,
          ruleCode: resolveDemoIssueRuleCode(
            template.title,
            isOutpatient,
            `${isOutpatient ? 'MZ' : 'ZY'}-DEMO-${String(
              issueIndex + 1,
            ).padStart(3, '0')}-${issueOffset + 1}`,
          ),
          status: 'open',
        } satisfies QcIssue
      })
    })
}

const baseDocFields = (lsh: string): DocumentField[] => [
  {
    key: 'chief_complaint',
    label: '主诉',
    value: lsh === 'ZY20261206001' ? '胸闷心悸反复 3 年，加重 1 周。' : '腹胀纳差反复 1 月。',
    multiline: true,
    required: true,
  },
  {
    key: 'present_illness',
    label: '现病史',
    value:
      lsh === 'ZY20261206001'
        ? '患者 2 年前无明显诱因出现胸闷、心悸，活动后明显，休息后可缓解。近 1 周症状加重，伴乏力、夜间憋醒。'
        : '患者 1 月前出现腹胀、纳差，进食后明显，伴反酸嗳气。',
    multiline: true,
    required: true,
  },
  {
    key: 'past_history',
    label: '既往史',
    value: '高血压病史 8 年，规律服用氨氯地平；否认糖尿病、脑卒中病史。',
    multiline: true,
  },
  {
    key: 'allergy_history',
    label: '过敏史',
    value: '否认药物及食物过敏史。',
  },
  {
    key: 'ethnicity',
    label: '民族',
    value: lsh === 'ZY20261206001' ? '满族' : '汉族',
  },
  {
    key: 'tcm_four_diagnosis',
    label: '中医四诊',
    value: '面色少华，语声低微，舌淡暗、苔薄白，脉沉细。',
    multiline: true,
  },
  {
    key: 'tcm_diagnosis',
    label: '中医诊断',
    value: '心悸（气阴两虚证）',
  },
  {
    key: 'tcm_syndrome',
    label: '证型',
    value: '气阴两虚证',
  },
  {
    key: 'treatment_principle',
    label: '治则治法',
    value: '益气养阴，宁心安神。',
    multiline: true,
  },
  {
    key: 'prescription',
    label: '方药',
    value: '炙甘草汤加减：炙甘草 10g，党参 12g，生地黄 15g，麦冬 12g，桂枝 6g，阿胶 6g。',
    multiline: true,
  },
]

const homeDocFields = (lsh: string): DocumentField[] => {
  const patient = rawPatientVisits.find((item) => item.lsh === lsh)
  const isDemoMismatch = lsh === 'ZY20261206001'
  return [
    { key: 'main_diagnosis', label: '主要诊断', value: '冠状动脉粥样硬化性心脏病' },
    { key: 'tcm_diagnosis', label: '中医诊断', value: '心悸（气阴两虚证）' },
    { key: 'operation', label: '手术操作', value: '无' },
    { key: 'outcome', label: '离院方式', value: '医嘱离院' },
    {
      key: 'birth_place',
      label: '出生地',
      value: isDemoMismatch ? '浙江省杭州市' : patient?.birthPlace ?? '本地',
    },
    {
      key: 'occupation',
      label: '职业',
      value: isDemoMismatch ? '职员' : patient?.occupation ?? '职员',
    },
    {
      key: 'marital',
      label: '婚姻状况',
      value: isDemoMismatch ? '未婚' : patient?.marital ?? '已婚',
    },
    {
      key: 'blood_type',
      label: '血型',
      value: isDemoMismatch ? '未填写' : patient?.bloodType ?? 'A 型 Rh 阳性',
    },
    {
      key: 'drug_allergy',
      label: '药物过敏',
      value: isDemoMismatch ? '未填写' : patient?.drugAllergy ?? '否认药物及食物过敏史。',
    },
    {
      key: 'pathology_diagnosis',
      label: '病理诊断',
      value: isDemoMismatch ? '未填写' : '黏膜慢性炎，未见明确肿瘤性病变。',
      multiline: true,
    },
  ]
}

type OneClickFixturePlan = {
  ruleCode: string
  docId: string
  docName: string
  fieldKey: string
  fieldLabel: string
  currentValue: string
  proposedValue: string
  title: string
  issueType: QcIssue['issueType']
  suggestion: string
  aiExplanation: string
  ruleBasis: string
  sourceEvidence: {
    directory: QcEvidence['directory']
    category: QcEvidence['category']
    relation: QcEvidence['relation']
    type: string
    sourceName: string
    text: string
  }
}

const inpatientOneClickRulePool = [
  'XLS-0001',
  'XLS-0002',
  'XLS-0003',
  'XLS-0016',
  'XLS-0018',
  'XLS-0019',
  'XLS-0037',
  'XLS-0038',
] as const

function oneClickFixtureSeed(lsh: string) {
  return Array.from(lsh).reduce((sum, char) => sum + char.charCodeAt(0), 0)
}

function wrongAdmissionDateTime(value: string) {
  if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(value)) {
    return '2026-11-01 08:00'
  }
  return value.replace(/(\d{2}):(\d{2})$/, (_, hour: string, minute: string) => {
    const nextHour = (Number(hour) + 1) % 24
    return `${String(nextHour).padStart(2, '0')}:${minute}`
  })
}

function buildInpatientOneClickPlans(
  patient: Pick<
    PatientVisit,
    | 'lsh'
    | 'visitTime'
    | 'visitType'
    | 'birthPlace'
    | 'occupation'
    | 'marital'
    | 'ethnicity'
    | 'bloodType'
    | 'drugAllergy'
  >,
): OneClickFixturePlan[] {
  if (patient.visitType !== 'inpatient' || patient.lsh === 'ZY20261206001') {
    return []
  }
  const seed = oneClickFixtureSeed(patient.lsh)
  const selectedCodes = [0, 3, 6].map(
    (offset) =>
      inpatientOneClickRulePool[
        (seed + offset) % inpatientOneClickRulePool.length
      ],
  )
  const docId = (suffix: 'home' | 'doc-admission') => `${patient.lsh}-${suffix}`
  const rule = (code: string) => scoringRules.find((item) => item.ruleCode === code)
  const plan = (input: Omit<OneClickFixturePlan, 'ruleBasis'>) => ({
    ...input,
    ruleBasis: `规则 ${input.ruleCode}：${
      rule(input.ruleCode)?.dimension ?? input.title
    }`,
  })

  return selectedCodes.map((ruleCode): OneClickFixturePlan => {
    const base = {
      ruleCode,
      docId: docId('home'),
      docName: '病案首页',
    }
    switch (ruleCode) {
      case 'XLS-0001': {
        const proposedValue =
          patient.birthPlace ??
          ['江苏省苏州市', '浙江省杭州市', '安徽省合肥市', '上海市'][seed % 4]
        const currentValue = proposedValue === '本地' ? '浙江省杭州市' : '本地'
        return plan({
          ...base,
          fieldKey: 'birth_place',
          fieldLabel: '出生地',
          currentValue,
          proposedValue,
          title: '出生地与 HIS 患者主索引不一致',
          issueType: '前后不一致',
          suggestion: `按 HIS 患者主索引将出生地更正为${proposedValue}。`,
          aiExplanation: `病案首页出生地填写为“${currentValue}”，HIS 患者主索引登记为“${proposedValue}”。`,
          sourceEvidence: {
            directory: '本次记录',
            category: '病案首页',
            relation: '同次其他文书',
            type: 'HIS 患者主索引',
            sourceName: 'HIS 患者主索引',
            text: `患者出生地登记为${proposedValue}。`,
          },
        })
      }
      case 'XLS-0002': {
        const proposedValue =
          patient.occupation ??
          ['职员', '退休人员', '教师', '个体经营者'][seed % 4]
        const currentValue = proposedValue === '职员' ? '其他' : '职员'
        return plan({
          ...base,
          fieldKey: 'occupation',
          fieldLabel: '职业',
          currentValue,
          proposedValue,
          title: '职业与 HIS 患者主索引不一致',
          issueType: '前后不一致',
          suggestion: `按 HIS 患者主索引将职业更正为${proposedValue}。`,
          aiExplanation: `病案首页职业填写为“${currentValue}”，HIS 患者主索引登记为“${proposedValue}”。`,
          sourceEvidence: {
            directory: '本次记录',
            category: '病案首页',
            relation: '同次其他文书',
            type: 'HIS 患者主索引',
            sourceName: 'HIS 患者主索引',
            text: `患者职业登记为${proposedValue}。`,
          },
        })
      }
      case 'XLS-0003': {
        const proposedValue =
          patient.marital ?? (seed % 2 === 0 ? '已婚' : '未婚')
        const currentValue = proposedValue === '已婚' ? '未婚' : '已婚'
        return plan({
          ...base,
          fieldKey: 'marital',
          fieldLabel: '婚姻状况',
          currentValue,
          proposedValue,
          title: '婚姻状况与 HIS 患者主索引不一致',
          issueType: '前后不一致',
          suggestion: `按 HIS 患者主索引将婚姻状况更正为${proposedValue}。`,
          aiExplanation: `病案首页婚姻状况填写为“${currentValue}”，HIS 患者主索引登记为“${proposedValue}”。`,
          sourceEvidence: {
            directory: '本次记录',
            category: '病案首页',
            relation: '同次其他文书',
            type: 'HIS 患者主索引',
            sourceName: 'HIS 患者主索引',
            text: `患者婚姻状况登记为${proposedValue}。`,
          },
        })
      }
      case 'XLS-0016': {
        const proposedValue = '黏膜慢性炎，未见明确肿瘤性病变。'
        const currentValue = '未填写'
        return plan({
          ...base,
          fieldKey: 'pathology_diagnosis',
          fieldLabel: '病理诊断',
          currentValue,
          proposedValue,
          title: '有病理报告但病案首页病理诊断未填写',
          issueType: '关键错误',
          suggestion: `按住院病理报告将病理诊断补填为“${proposedValue}”。`,
          aiExplanation: '本次已有住院病理报告，但病案首页病理诊断仍为“未填写”。',
          sourceEvidence: {
            directory: '本次记录',
            category: '病理',
            relation: '病理报告',
            type: '住院病理报告',
            sourceName: '病理诊断',
            text: `病理诊断：${proposedValue}`,
          },
        })
      }
      case 'XLS-0018': {
        const proposedValue =
          patient.drugAllergy && patient.drugAllergy !== '未填写'
            ? patient.drugAllergy
            : '否认药物及食物过敏史。'
        const currentValue = '未填写'
        return plan({
          ...base,
          fieldKey: 'drug_allergy',
          fieldLabel: '药物过敏',
          currentValue,
          proposedValue,
          title: '病案首页药物过敏未填写',
          issueType: '关键错误',
          suggestion: `按入院记录过敏史将药物过敏补填为“${proposedValue}”。`,
          aiExplanation:
            '病案首页药物过敏为“未填写”，入院记录过敏史已记录“否认药物及食物过敏史。”。',
          sourceEvidence: {
            directory: '本次记录',
            category: '病历文书',
            relation: '同次其他文书',
            type: '入院记录',
            sourceName: '过敏史',
            text: proposedValue,
          },
        })
      }
      case 'XLS-0019': {
        const proposedValue =
          patient.bloodType && patient.bloodType !== '未填写'
            ? patient.bloodType
            : ['A 型 Rh 阳性', 'B 型 Rh 阳性', 'O 型 Rh 阳性', 'AB 型 Rh 阳性'][
                seed % 4
              ]
        const currentValue = '未填写'
        return plan({
          ...base,
          fieldKey: 'blood_type',
          fieldLabel: '血型',
          currentValue,
          proposedValue,
          title: '病案首页血型未填写',
          issueType: '关键错误',
          suggestion: `按 LIS 血型检验报告将血型补填为 ${proposedValue}。`,
          aiExplanation: `病案首页血型为空，LIS 血型检验报告显示 ${proposedValue}。`,
          sourceEvidence: {
            directory: '本次记录',
            category: '检验',
            relation: '检验报告',
            type: '血型检验报告',
            sourceName: 'LIS 血型检验',
            text: `血型：${proposedValue}`,
          },
        })
      }
      case 'XLS-0037': {
        const proposedValue = patient.ethnicity ?? '汉族'
        const currentValue =
          proposedValue === '汉族'
            ? ['满族', '回族', '苗族', '壮族'][seed % 4]
            : '汉族'
        return plan({
          ...base,
          docId: docId('doc-admission'),
          docName: '入院记录',
          fieldKey: 'ethnicity',
          fieldLabel: '民族',
          currentValue,
          proposedValue,
          title: '民族填写与患者主索引不一致',
          issueType: '前后不一致',
          suggestion: `按 HIS 患者主索引将民族更正为${proposedValue}。`,
          aiExplanation: `入院记录民族填写为“${currentValue}”，HIS 患者主索引登记为“${proposedValue}”。`,
          sourceEvidence: {
            directory: '本次记录',
            category: '病案首页',
            relation: '同次其他文书',
            type: 'HIS 患者主索引',
            sourceName: 'HIS 患者主索引',
            text: `患者民族登记为${proposedValue}。`,
          },
        })
      }
      case 'XLS-0038': {
        const proposedValue = patient.visitTime
        const currentValue = wrongAdmissionDateTime(proposedValue)
        return plan({
          ...base,
          docId: docId('doc-admission'),
          docName: '入院记录',
          fieldKey: 'admission_date',
          fieldLabel: '入院日期',
          currentValue,
          proposedValue,
          title: '入院日期与住院登记信息不一致',
          issueType: '前后不一致',
          suggestion: `按住院登记信息将入院日期更正为 ${proposedValue}。`,
          aiExplanation: `入院记录填写入院日期为 ${currentValue}，住院登记信息为 ${proposedValue}。`,
          sourceEvidence: {
            directory: '本次记录',
            category: '病案首页',
            relation: '同次其他文书',
            type: '住院登记信息',
            sourceName: 'HIS 住院登记',
            text: `患者入院登记时间为 ${proposedValue}。`,
          },
        })
      }
    }
  })
}

function buildOutpatientOneClickPlans(
  patient: Pick<PatientVisit, 'lsh' | 'visitType'>,
): OneClickFixturePlan[] {
  if (patient.visitType !== 'outpatient') return []
  const fields = outpatientDocFields(patient.lsh)
  const fieldValue = (key: string) =>
    fields.find((field) => field.key === key)?.value ?? ''
  const docId = `${patient.lsh}-doc-outpatient-first`
  const docName = '门诊初诊记录'
  const chiefComplaint = fieldValue('chief_complaint')
  const pastHistory = fieldValue('past_history')
  const chiefComplaintProposed = `${chiefComplaint.replace(/[。.]$/, '')}，${
    chiefComplaint.includes('胃脘') ? '伴嗳气' : '伴气短'
  }。`
  const pastHistoryProposed = pastHistory.includes('手术外伤史')
    ? pastHistory
    : `${pastHistory}否认手术外伤史。`
  const ruleBasis =
    '规则 DOCX-0035-1：初诊病历记录应完整记录主诉、现病史、既往史及诊疗信息。'

  return [
    {
      ruleCode: 'DOCX-0035-1',
      docId,
      docName,
      fieldKey: 'chief_complaint',
      fieldLabel: '主诉',
      currentValue: chiefComplaint,
      proposedValue: chiefComplaintProposed,
      title: '主诉缺少伴随症状',
      issueType: '关键错误',
      suggestion: '结合现病史补全主诉中的伴随症状。',
      aiExplanation: `主诉记录为“${chiefComplaint}”，未体现本次主要伴随症状。`,
      ruleBasis,
      sourceEvidence: {
        directory: '本次记录',
        category: '病历文书',
        relation: '同次其他文书',
        type: '门诊病历经治医师书写要求',
        sourceName: '门诊病历质控要求',
        text: '初诊病历主诉应简明、完整地记录主要症状及伴随表现。',
      },
    },
    {
      ruleCode: 'DOCX-0035-1',
      docId,
      docName,
      fieldKey: 'past_history',
      fieldLabel: '既往史',
      currentValue: pastHistory,
      proposedValue: pastHistoryProposed,
      title: '既往史未记录手术外伤史',
      issueType: '逻辑一致性',
      suggestion: '补充手术及外伤史；如无相关病史，应明确记录“否认”。',
      aiExplanation: `既往史记录为“${pastHistory}”，未说明手术外伤史。`,
      ruleBasis,
      sourceEvidence: {
        directory: '本次记录',
        category: '病历文书',
        relation: '同次其他文书',
        type: '门诊病历经治医师书写要求',
        sourceName: '门诊病历质控要求',
        text: '初诊病历既往史应记录既往疾病、手术外伤及过敏等情况。',
      },
    },
  ]
}

export function createOneClickFixtureIssues(patient: PatientVisit): QcIssue[] {
  const plans =
    patient.visitType === 'outpatient'
      ? buildOutpatientOneClickPlans(patient)
      : buildInpatientOneClickPlans(patient)
  return plans.map((item) => {
    const id =
      patient.visitType === 'outpatient'
        ? `oneclick-${patient.lsh}-${item.ruleCode}-${item.fieldKey}`
        : `oneclick-${patient.lsh}-${item.ruleCode}`
    return {
      id,
      lsh: patient.lsh,
      docId: item.docId,
      docName: item.docName,
      severity: item.issueType === '关键错误' ? 'high' : 'review',
      issueType: item.issueType,
      title: item.title,
      location: `本次记录—${item.docName}—${item.fieldLabel}`,
      original: item.currentValue,
      suggestion: item.suggestion,
      aiExplanation: item.aiExplanation,
      ruleBasis: item.ruleBasis,
      targetFieldKey: item.fieldKey,
      targetFieldLabel: item.fieldLabel,
      fixMode: 'replace_field',
      proposedValue: item.proposedValue,
      sourceFieldValue: item.currentValue,
      sourceFieldVersion: 'v1',
      evidenceStatus: 'available',
      evidence: [
        {
          id: `${id}-current`,
          directory: '本次记录',
          category: item.docName === '病案首页' ? '病案首页' : '病历文书',
          relation: '当前文书',
          type: item.docName,
          sourceName: item.fieldLabel,
          text: item.currentValue,
          status: 'available',
        },
        {
          ...item.sourceEvidence,
          id: `${id}-source`,
          status: 'available',
        },
      ],
      modifiable: true,
      marked: false,
      ruleCode: item.ruleCode,
      status: 'open',
    } satisfies QcIssue
  })
}

function hasOneClickFixCandidate(issues: QcIssue[]) {
  return issues.some(
    (issue) =>
      issue.modifiable &&
      issue.fixMode === 'replace_field' &&
      Boolean(issue.proposedValue?.trim()) &&
      scoringRules.some(
        (rule) => rule.ruleCode === issue.ruleCode && rule.modifyMode === 'one_click',
      ),
  )
}

export function ensureOneClickFixtureIssues(
  patient: PatientVisit,
  issues: QcIssue[],
): QcIssue[] {
  if (hasOneClickFixCandidate(issues)) {
    return issues
  }
  return [...issues, ...createOneClickFixtureIssues(patient)]
}

const outpatientDocFields = (lsh: string): DocumentField[] => [
  {
    key: 'chief_complaint',
    label: '主诉',
    value:
      lsh === 'MZ20261206002'
        ? '胃脘胀满反复 1 月。'
        : '胸闷心悸反复 6 月，加重 2 天。',
    multiline: true,
    required: true,
  },
  {
    key: 'present_illness',
    label: '现病史',
    value:
      lsh === 'MZ20261206002'
        ? '患者 1 月前无明显诱因出现胃脘胀满，进食后加重，伴嗳气、反酸，无恶心呕吐。近 3 天症状加重，纳差，睡眠一般，二便尚调。'
        : '患者 6 月前活动后出现胸闷、心悸，休息后可缓解。近 2 天症状较前频繁，无明显胸痛及放射痛。',
    multiline: true,
    required: true,
  },
  {
    key: 'past_history',
    label: '既往史',
    value:
      lsh === 'MZ20261206002'
        ? '慢性胃炎病史 3 年，间断服药；否认高血压、糖尿病病史。'
        : '高血压病史 5 年，规律服药，血压控制尚可。',
    multiline: true,
  },
  {
    key: 'allergy_history',
    label: '过敏史',
    value: '否认药物及食物过敏史。',
  },
  {
    key: 'tcm_four_diagnosis',
    label: '中医四诊',
    value:
      lsh === 'MZ20261206002'
        ? '面色少华，舌淡红、苔薄白，脉弦细。'
        : '舌淡暗、苔薄白，脉沉细。',
    multiline: true,
  },
  {
    key: 'tcm_diagnosis',
    label: '中医诊断',
    value: lsh === 'MZ20261206002' ? '胃痞（脾胃虚弱证）' : '心悸（气阴两虚证）',
  },
  {
    key: 'treatment_plan',
    label: '处理意见',
    value:
      lsh === 'MZ20261206002'
        ? '健脾和胃、理气消痞；予中药汤剂口服，注意饮食规律，1 周后复诊。'
        : '益气养阴、宁心安神；完善心电图检查，1 周后复诊。',
    multiline: true,
  },
]

type DocumentSeed = Omit<
  DocumentNode,
  | 'category'
  | 'contextKind'
  | 'visitKey'
  | 'visitTime'
  | 'dept'
  | 'sourceSystem'
  | 'editMode'
  | 'writeSupported'
> &
  Partial<
    Pick<
      DocumentNode,
      | 'category'
      | 'contextKind'
      | 'visitKey'
      | 'visitTime'
      | 'dept'
      | 'sourceSystem'
      | 'editMode'
      | 'writeSupported'
    >
  >

const documentFieldOverrides: Record<string, Record<string, string>> = {
  'ZY20261206001-report-lab': {
    result: '血型 A 型 Rh 阳性；白细胞 6.2×10^9/L，血红蛋白 132 g/L，血小板 218×10^9/L。',
  },
  'ZY20261205003-doc-daily-course': {
    condition_change: '患者今日诉头晕较前缓解，血压 150/88 mmHg。',
  },
  'ZY20261203007-doc-discharge': {
    course_summary: '住院期间予降糖、改善循环治疗，血糖较前稳定。',
  },
  'MZ20261206002-doc-outpatient-followup': {
    followup_plan: '胃脘胀满较前缓解，仍纳差；继续原方治疗，2 周后复诊。',
  },
  'MZ20261206022-doc-outpatient-first': {
    present_illness: '胃脘胀满 1 月，进食后加重。',
  },
  'MZ20261206023-doc-outpatient-followup': {
    followup_plan: '继续原方案治疗，2 周后复诊。',
  },
  'MZ20261206024-doc-outpatient-first': {
    tcm_diagnosis: '肝阳上亢证，予天麻钩藤饮加减。',
  },
  'ZY20261206032-doc-daily-course': {
    condition_change: '患者今日诉头晕较前缓解，继续前次住院治疗方案。',
  },
  'ZY20261206034-doc-first-course': {
    initial_diagnosis: '社区获得性肺炎。',
  },
  'MZ20261206021-doc-outpatient-first': {
    chief_complaint: '胃脘胀满 2 周。',
  },
  'ZY20261206031-doc-daily-course': {
    condition_change: '患者一般情况可，继续当前治疗。',
  },
  'ZY20261206035-doc-discharge': {
    course_summary: '患者住院期间予降糖治疗，血糖较前改善，准予出院。',
  },
}

function applyDocumentFieldOverrides(docs: DocumentSeed[]): DocumentSeed[] {
  return docs.map((doc) => {
    const overrides = documentFieldOverrides[doc.id]
    if (!overrides) return doc
    return {
      ...doc,
      fields: doc.fields.map((field) =>
        overrides[field.key] === undefined
          ? field
          : { ...field, value: overrides[field.key] },
      ),
    }
  })
}

function applyOneClickFixtureFieldValues(
  docs: DocumentSeed[],
  lsh: string,
): DocumentSeed[] {
  const patient = rawPatientVisits.find((item) => item.lsh === lsh)
  if (!patient) return docs
  const plans = buildInpatientOneClickPlans(patient)
  if (plans.length === 0) return docs
  const plansByDoc = new Map<string, Map<string, string>>()
  plans.forEach((plan) => {
    const fieldValues = plansByDoc.get(plan.docId) ?? new Map<string, string>()
    fieldValues.set(plan.fieldKey, plan.currentValue)
    plansByDoc.set(plan.docId, fieldValues)
  })
  return docs.map((doc) => {
    const fieldValues = plansByDoc.get(doc.id)
    if (!fieldValues) return doc
    return {
      ...doc,
      fields: doc.fields.map((field) =>
        fieldValues.has(field.key)
          ? { ...field, value: fieldValues.get(field.key)! }
          : field,
      ),
    }
  })
}

function inferDocumentCategory(seed: DocumentSeed): DocumentNode['category'] {
  if (seed.nodeType === 'medical_record_home' || seed.module.includes('病案首页')) {
    return '病案首页'
  }
  if (seed.module.includes('病理') || seed.name.includes('病理')) return '病理'
  if (seed.module.includes('检验') || seed.name.includes('检验') || seed.name.includes('血常规')) {
    return '检验'
  }
  if (
    seed.module.includes('检查') ||
    seed.name.includes('检查') ||
    seed.name.includes('CT') ||
    seed.name.includes('超声') ||
    seed.name.includes('心电图')
  ) {
    return '检查'
  }
  return '病历文书'
}

function finalizeDocument(seed: DocumentSeed): DocumentNode {
  const definition =
    getStandardDocumentDefinition(seed.docTypeCode) ??
    getStandardDocumentDefinitionByName(seed.name)
  const category = seed.category ?? definition?.category ?? inferDocumentCategory(seed)
  const contextKind = seed.contextKind ?? (seed.group === '历史资料' ? 'history' : 'current')
  const sourceSystem =
    seed.sourceSystem ??
    (category === '检验'
      ? 'LIS'
      : category === '检查'
        ? 'PACS'
        : category === '病理'
          ? '病理系统'
          : 'EMR')
  const timeField = seed.fields.find((field) =>
    ['report_time', 'admission_date', 'surgery_time', 'anesthesia_time'].includes(
      field.key,
    ),
  )?.value
  const recordTime =
    seed.recordTime ??
    (timeField && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(timeField)
      ? timeField.slice(0, 16)
      : undefined)
  return {
    ...seed,
    docTypeCode: seed.docTypeCode ?? definition?.code,
    name: definition?.name ?? seed.name,
    module: definition?.group ?? seed.module,
    category,
    contextKind,
    visitKey: seed.visitKey ?? seed.lsh,
    recordTime,
    sourceSystem,
    editMode: seed.editMode ?? (seed.editable ? 'embedded_edit' : 'readonly'),
    writeSupported: seed.writeSupported ?? seed.requiresWriteback,
  }
}

function sortDocumentNodes(docs: DocumentNode[]): DocumentNode[] {
  return sortDocumentNodesByCatalog(docs)
}

function historyVisitDocuments(args: {
  lsh: string
  visitTime: string
  dept: string
  diagnosis: string
  visitType: 'outpatient' | 'inpatient'
}): DocumentSeed[] {
  const { lsh, visitTime, dept, diagnosis, visitType } = args
  const historyBase = (
    id: string,
    name: string,
    module: string,
    docTypeCode: DocumentNode['docTypeCode'],
    fields: DocumentField[],
  ): DocumentSeed => ({
    id,
    lsh,
    group: '历史资料',
    contextKind: 'history',
    visitKey: lsh,
    visitTime,
    recordTime: visitTime,
    dept,
    module,
    name,
    docTypeCode,
    nodeType:
      docTypeCode === 'inpatient-medical-record-home'
        ? 'medical_record_home'
        : docTypeCode?.includes('report')
          ? 'report'
          : 'history_document',
    editable: false,
    addable: false,
    requiresWriteback: false,
    displayMode: 'readonly',
    fields,
  })
  const home: DocumentSeed[] =
    visitType === 'inpatient'
      ? [
          {
            id: `${lsh}-home`,
            lsh,
            group: '历史资料',
            contextKind: 'history',
            visitKey: lsh,
            visitTime,
            recordTime: visitTime,
            dept,
            module: '病案首页',
            name: '病案首页',
            docTypeCode: 'inpatient-medical-record-home',
            nodeType: 'medical_record_home',
            editable: false,
            addable: false,
            requiresWriteback: false,
            displayMode: 'readonly',
            fields: [
              { key: 'main_diagnosis', label: '主要诊断', value: diagnosis },
              { key: 'outcome', label: '离院方式', value: '医嘱离院' },
            ],
          },
        ]
      : []
  const clinicalDocuments: DocumentSeed[] =
    visitType === 'outpatient'
      ? [
          historyBase(
            `${lsh}-doc-outpatient-visit`,
            '门急诊记录',
            '门诊文书',
            'outpatient-emergency-record',
            [
            { key: 'history_chief', label: '主诉', value: '胃脘胀满反复，进食后加重。', multiline: true },
            {
              key: 'history_present',
              label: '现病史',
              value: '患者既往因胃脘胀满多次门诊就诊，间断服药治疗。',
              multiline: true,
            },
            { key: 'history_diagnosis', label: '诊断', value: diagnosis, multiline: true },
            ],
          ),
          historyBase(
            `${lsh}-doc-outpatient-first`,
            '门诊初诊记录',
            '门诊文书',
            'outpatient-first-record',
            [
            { key: 'history_chief', label: '主诉', value: '胃脘胀满反复 1 月。', multiline: true },
            { key: 'history_diagnosis', label: '初步诊断', value: diagnosis, multiline: true },
            ],
          ),
          historyBase(
            `${lsh}-doc-outpatient-followup`,
            '门诊复诊记录',
            '门诊文书',
            'outpatient-followup-record',
            [
            { key: 'history_course', label: '复诊情况', value: '服药后症状较前缓解，继续门诊随访。', multiline: true },
            { key: 'history_plan', label: '处理意见', value: '继续健脾和胃中药治疗，2 周后复诊。', multiline: true },
            ],
          ),
          historyBase(
            `${lsh}-doc-outpatient-surgery`,
            '门诊手术记录',
            '门诊手术',
            'outpatient-surgery-record',
            [
            { key: 'surgery_name', label: '手术名称', value: '本次就诊未进行门诊手术。' },
            { key: 'surgery_note', label: '手术经过', value: '无。', multiline: true },
            ],
          ),
          historyBase(
            `${lsh}-doc-outpatient-anesthesia`,
            '门诊麻醉记录',
            '门诊麻醉',
            'outpatient-anesthesia-record',
            [
            { key: 'anesthesia_type', label: '麻醉方式', value: '本次就诊未进行门诊麻醉。' },
            { key: 'anesthesia_note', label: '麻醉经过', value: '无。', multiline: true },
            ],
          ),
        ]
      : [
          historyBase(
            `${lsh}-doc-admission`,
            '入院记录',
            '入院文书',
            'inpatient-admission-record',
            [
            { key: 'history_chief', label: '主诉', value: '胸闷心悸反复 1 年余。', multiline: true },
            {
              key: 'history_present',
              label: '现病史',
              value: '患者既往因胸闷心悸多次就诊，本次入院前症状反复。',
              multiline: true,
            },
            { key: 'history_diagnosis', label: '出院诊断', value: diagnosis, multiline: true },
            ],
          ),
          historyBase(
            `${lsh}-doc-daily-course`,
            '日常病程记录',
            '病程记录',
            'inpatient-daily-course',
            [
            {
              key: 'history_course',
              label: '病程记录',
              value: '住院期间予中西医结合治疗，症状较前缓解。',
              multiline: true,
            },
            ],
          ),
        ]
  return [
    ...home,
    ...clinicalDocuments,
    historyBase(
      `${lsh}-report-lab`,
      visitType === 'outpatient' ? '门诊检验报告' : '住院检验报告',
      '检验',
      visitType === 'outpatient'
        ? 'outpatient-lab-report'
        : 'inpatient-lab-report',
      [
        { key: 'item', label: '报告项目', value: '血常规、肝肾功能' },
        { key: 'report_time', label: '报告时间', value: visitTime },
        { key: 'result', label: '检验结果', value: '未见明显异常。', multiline: true },
      ],
    ),
    historyBase(
      `${lsh}-report-exam`,
      visitType === 'outpatient' ? '门诊检查报告' : '住院检查报告',
      '检查',
      visitType === 'outpatient'
        ? 'outpatient-exam-report'
        : 'inpatient-exam-report',
      [
        { key: 'item', label: '检查项目', value: '心脏超声' },
        { key: 'report_time', label: '报告时间', value: visitTime },
        {
          key: 'conclusion',
          label: '检查结论',
          value: '左室舒张功能减低，建议结合临床。',
          multiline: true,
        },
      ],
    ),
    historyBase(
      `${lsh}-report-pathology`,
      visitType === 'outpatient' ? '门诊病理报告' : '住院病理报告',
      '病理',
      visitType === 'outpatient'
        ? 'outpatient-pathology-report'
        : 'inpatient-pathology-report',
      [
        { key: 'item', label: '标本部位', value: '胃黏膜组织' },
        { key: 'report_time', label: '报告时间', value: visitTime },
        { key: 'diagnosis', label: '病理诊断', value: '慢性炎症，未见肿瘤性病变。', multiline: true },
      ],
    ),
  ]
}

function getLegacyDocumentNodes(
  lsh: string,
  historyAvailable: boolean,
  visitType: 'outpatient' | 'inpatient' = 'inpatient',
): DocumentNode[] {
  if (visitType === 'outpatient') {
    const docs: DocumentSeed[] = [
      {
        id: `${lsh}-doc-outpatient-visit`,
        lsh,
        group: '本次记录',
        module: '门诊文书',
        name: '门急诊记录',
        nodeType: 'clinical_document',
        editable: true,
        addable: false,
        requiresWriteback: true,
        displayMode: 'editable',
        fields: outpatientDocFields(lsh),
      },
      {
        id: `${lsh}-doc-outpatient-first`,
        lsh,
        group: '本次记录',
        module: '门诊文书',
        name: '门诊初诊记录',
        nodeType: 'clinical_document',
        editable: true,
        addable: false,
        requiresWriteback: true,
        displayMode: 'editable',
        fields: outpatientDocFields(lsh),
      },
      {
        id: `${lsh}-doc-outpatient-followup`,
        lsh,
        group: '本次记录',
        module: '门诊文书',
        name: '门诊复诊记录',
        nodeType: 'clinical_document',
        editable: true,
        addable: false,
        requiresWriteback: true,
        displayMode: 'editable',
        fields: [
          {
            key: 'followup_complaint',
            label: '复诊主诉',
            value: '服药后胃脘胀满较前减轻，仍有嗳气。',
            multiline: true,
          },
          {
            key: 'followup_change',
            label: '病情变化',
            value: '食欲较前改善，无反酸，睡眠可，大便成形。',
            multiline: true,
          },
          {
            key: 'followup_plan',
            label: '处理意见',
            value: '继续健脾和胃中药治疗，2 周后复诊。',
            multiline: true,
          },
        ],
      },
      {
        id: `${lsh}-doc-outpatient-surgery`,
        lsh,
        group: '本次记录',
        module: '门诊手术',
        name: '门诊手术记录',
        nodeType: 'clinical_document',
        editable: true,
        addable: false,
        requiresWriteback: true,
        displayMode: 'editable',
        fields: [
          { key: 'surgery_name', label: '手术名称', value: '暂无门诊手术记录' },
          { key: 'surgery_time', label: '手术时间', value: '-' },
          {
            key: 'surgery_note',
            label: '手术经过',
            value: '本次就诊未进行门诊手术。',
            multiline: true,
          },
        ],
      },
      {
        id: `${lsh}-doc-outpatient-anesthesia`,
        lsh,
        group: '本次记录',
        module: '门诊麻醉',
        name: '门诊麻醉记录',
        nodeType: 'clinical_document',
        editable: true,
        addable: false,
        requiresWriteback: true,
        displayMode: 'editable',
        fields: [
          { key: 'anesthesia_type', label: '麻醉方式', value: '暂无门诊麻醉记录' },
          { key: 'anesthesia_time', label: '麻醉时间', value: '-' },
          {
            key: 'anesthesia_note',
            label: '麻醉经过',
            value: '本次就诊未进行门诊麻醉。',
            multiline: true,
          },
        ],
      },
      {
        id: `${lsh}-report-lab`,
        lsh,
        group: '本次记录',
        module: '门诊检验',
        name: '门诊检验报告',
        nodeType: 'report',
        editable: false,
        addable: false,
        requiresWriteback: false,
        displayMode: 'readonly',
        fields: [
          { key: 'item', label: '报告项目', value: '血常规、幽门螺杆菌检测' },
          { key: 'report_time', label: '报告时间', value: '2026-12-06 09:42' },
          {
            key: 'result',
            label: '检验结果',
            value: '幽门螺杆菌快速尿素酶试验阳性，余未见明显异常。',
            multiline: true,
          },
        ],
      },
      {
        id: `${lsh}-report-exam`,
        lsh,
        group: '本次记录',
        module: '门诊检查',
        name: '门诊检查报告',
        nodeType: 'report',
        editable: false,
        addable: false,
        requiresWriteback: false,
        displayMode: 'readonly',
        fields: [
          { key: 'item', label: '检查项目', value: '胃镜检查' },
          { key: 'report_time', label: '报告时间', value: '2026-12-06 10:05' },
          {
            key: 'conclusion',
            label: '检查结论',
            value: '慢性非萎缩性胃炎；建议结合幽门螺杆菌检测结果治疗。',
            multiline: true,
          },
        ],
      },
      {
        id: `${lsh}-report-pathology`,
        lsh,
        group: '本次记录',
        module: '门诊病理',
        name: '门诊病理报告',
        nodeType: 'report',
        editable: false,
        addable: false,
        requiresWriteback: false,
        displayMode: 'readonly',
        fields: [
          { key: 'item', label: '标本部位', value: '胃窦黏膜组织' },
          { key: 'report_time', label: '报告时间', value: '2026-12-06 15:12' },
          {
            key: 'diagnosis',
            label: '病理诊断',
            value: '慢性轻度萎缩性胃炎，活动性；建议结合幽门螺杆菌检测。',
            multiline: true,
          },
        ],
      },
    ]
    if (historyAvailable) {
      docs.push(
        ...historyVisitDocuments({
          lsh: 'MZH20250816001',
          visitTime: '2025-08-16 10:20',
          dept: '脾胃病科',
          diagnosis: '胃痞（脾胃虚弱证）；慢性胃炎。',
          visitType: 'outpatient',
        }),
        ...historyVisitDocuments({
          lsh: 'MZH20240308002',
          visitTime: '2024-03-08 15:40',
          dept: '脾胃病科',
          diagnosis: '胃痞（脾胃虚弱证）；反流性食管炎。',
          visitType: 'outpatient',
        }),
      )
    }
    return sortDocumentNodes(applyDocumentFieldOverrides(docs).map(finalizeDocument))
  }

  const docs: DocumentSeed[] = [
    {
      id: `${lsh}-home`,
      lsh,
      group: '本次记录',
      module: '病案首页',
      name: '病案首页',
      nodeType: 'medical_record_home',
      editable: true,
      addable: false,
      requiresWriteback: true,
      displayMode: 'editable',
      fields: homeDocFields(lsh),
    },
    {
      id: `${lsh}-doc-admission`,
      lsh,
      group: '本次记录',
      module: '入院文书',
      name: '入院记录',
      nodeType: 'clinical_document',
      editable: true,
      addable: false,
      requiresWriteback: true,
      displayMode: 'editable',
      fields: [
        {
          key: 'admission_date',
          label: '入院日期',
          value:
            lsh === 'ZY20261206001'
              ? '2026-12-01 08:42'
              : rawPatientVisits.find((patient) => patient.lsh === lsh)?.visitTime ?? '',
        },
        ...baseDocFields(lsh),
      ],
    },
    {
      id: `${lsh}-doc-first-course`,
      lsh,
      group: '本次记录',
      module: '病程记录',
      name: '首次病程记录',
      nodeType: 'clinical_document',
      editable: true,
      addable: false,
      requiresWriteback: true,
      displayMode: 'editable',
      fields: [
        {
          key: 'case_summary',
          label: '病例特点',
          value: '老年男性，慢性病程急性加重，以胸闷心悸为主要表现，结合舌脉考虑气阴两虚。',
          multiline: true,
        },
        {
          key: 'initial_diagnosis',
          label: '初步诊断',
          value: '中医：心悸（气阴两虚证）；西医：冠状动脉粥样硬化性心脏病。',
          multiline: true,
        },
        {
          key: 'treatment_plan',
          label: '诊疗计划',
          value: '完善心电图、心脏超声及心肌损伤标志物检查；予益气养阴中药及规范西药治疗。',
          multiline: true,
        },
      ],
    },
    {
      id: `${lsh}-doc-daily-course`,
      lsh,
      group: '本次记录',
      module: '病程记录',
      name: '日常病程记录',
      nodeType: 'clinical_document',
      editable: true,
      addable: false,
      requiresWriteback: true,
      displayMode: 'editable',
      fields: [
        {
          key: 'condition_change',
          label: '病情变化',
          value: '患者诉胸闷较前缓解，仍有活动后气短，夜间可平卧。查体：血压 138/82 mmHg，心率 76 次/分。',
          multiline: true,
        },
        {
          key: 'lab_review',
          label: '检查结果',
          value: '血常规未见明显异常；胸部 CT 提示双肺纹理增粗。',
          multiline: true,
        },
        {
          key: 'plan',
          label: '处理计划',
          value: '继续当前治疗，监测血压及心率变化。',
          multiline: true,
        },
      ],
    },
    {
      id: `${lsh}-doc-senior-round`,
      lsh,
      group: '本次记录',
      module: '病程记录',
      name: '上级医师查房记录',
      nodeType: 'clinical_document',
      editable: true,
      addable: false,
      requiresWriteback: true,
      displayMode: 'editable',
      fields: [
        {
          key: 'round_record',
          label: '查房记录',
          value: '上级医师查房：患者胸闷较前缓解，继续目前治疗方案，注意监测心率和血压。',
          multiline: true,
        },
        {
          key: 'round_plan',
          label: '查房意见',
          value: '完善心脏超声检查，根据结果调整用药。',
          multiline: true,
        },
      ],
    },
    {
      id: `${lsh}-doc-consult`,
      lsh,
      group: '本次记录',
      module: '病程记录',
      name: '会诊记录',
      nodeType: 'clinical_document',
      editable: true,
      addable: false,
      requiresWriteback: true,
      displayMode: 'editable',
      fields: [
        {
          key: 'consult_reason',
          label: '会诊原因',
          value: '胸闷心悸伴心电图异常，请心内科会诊协助诊治。',
          multiline: true,
        },
        {
          key: 'consult_opinion',
          label: '会诊意见',
          value: '完善心脏超声及心肌损伤标志物检查，继续冠心病二级预防治疗。',
          multiline: true,
        },
      ],
    },
    {
      id: `${lsh}-doc-preop-discussion`,
      lsh,
      group: '本次记录',
      module: '病程记录',
      name: '术前讨论',
      nodeType: 'clinical_document',
      editable: true,
      addable: false,
      requiresWriteback: true,
      displayMode: 'editable',
      fields: [
        {
          key: 'preop_diagnosis',
          label: '术前诊断',
          value: '心悸（气阴两虚证）；冠状动脉粥样硬化性心脏病。',
          multiline: true,
        },
        {
          key: 'preop_plan',
          label: '拟行手术',
          value: '冠状动脉造影及必要时支架植入术。',
          multiline: true,
        },
        {
          key: 'preop_risk',
          label: '手术风险与讨论意见',
          value: '存在出血、造影剂过敏及血管并发症风险，已向患者及家属说明。',
          multiline: true,
        },
      ],
    },
    {
      id: `${lsh}-doc-preop-summary`,
      lsh,
      group: '本次记录',
      module: '病程记录',
      name: '术前小结',
      nodeType: 'clinical_document',
      editable: true,
      addable: false,
      requiresWriteback: true,
      displayMode: 'editable',
      fields: [
        {
          key: 'preop_summary',
          label: '术前小结',
          value: '患者拟行冠状动脉造影及必要时支架植入术，术前已完成相关检查及评估。',
          multiline: true,
        },
        {
          key: 'preop_summary_plan',
          label: '手术计划',
          value: '冠状动脉造影及必要时支架植入术。',
          multiline: true,
        },
        {
          key: 'preop_summary_risk',
          label: '风险告知',
          value: '已向患者及家属说明出血、造影剂过敏及血管并发症风险。',
          multiline: true,
        },
      ],
    },
    {
      id: `${lsh}-doc-surgery`,
      lsh,
      group: '本次记录',
      module: '病程记录',
      name: '手术记录',
      nodeType: 'clinical_document',
      editable: true,
      addable: false,
      requiresWriteback: true,
      displayMode: 'editable',
      fields: [
        { key: 'surgery_name', label: '手术名称', value: '冠状动脉造影术' },
        { key: 'surgery_time', label: '手术时间', value: '2026-12-04 09:10' },
        {
          key: 'surgery_procedure',
          label: '手术经过',
          value: '经桡动脉穿刺，置入造影导管，完成左右冠状动脉造影，术中生命体征平稳。',
          multiline: true,
        },
        {
          key: 'surgery_finding',
          label: '术中所见',
          value: '前降支中段狭窄约 50%，余血管未见明显狭窄。',
          multiline: true,
        },
      ],
    },
    {
      id: `${lsh}-doc-transfer-out`,
      lsh,
      group: '本次记录',
      module: '病程记录',
      name: '转出记录',
      nodeType: 'clinical_document',
      editable: true,
      addable: false,
      requiresWriteback: true,
      displayMode: 'editable',
      fields: [
        {
          key: 'transfer_reason',
          label: '转出原因',
          value: '患者冠心病诊断明确，转入心病科进一步专科治疗。',
          multiline: true,
        },
        {
          key: 'transfer_summary',
          label: '转出小结',
          value: '患者胸闷心悸较前缓解，生命体征平稳，转入心病科继续治疗。',
          multiline: true,
        },
      ],
    },
    {
      id: `${lsh}-doc-transfer-in`,
      lsh,
      group: '本次记录',
      module: '病程记录',
      name: '转入记录',
      nodeType: 'clinical_document',
      editable: true,
      addable: false,
      requiresWriteback: true,
      displayMode: 'editable',
      fields: [
        {
          key: 'receive_reason',
          label: '转入原因',
          value: '患者因冠心病转入心病科进一步专科治疗。',
          multiline: true,
        },
        {
          key: 'receive_plan',
          label: '转入诊疗计划',
          value: '完善冠状动脉造影评估，继续冠心病二级预防治疗。',
          multiline: true,
        },
      ],
    },
    {
      id: `${lsh}-doc-discharge`,
      lsh,
      group: '本次记录',
      module: '出院文书',
      name: '出院记录',
      nodeType: 'clinical_document',
      editable: true,
      addable: false,
      requiresWriteback: true,
      displayMode: 'editable',
      fields: [
        {
          key: 'admission_diagnosis',
          label: '入院诊断',
          value: '心悸（气阴两虚证）；冠状动脉粥样硬化性心脏病。',
          multiline: true,
        },
        {
          key: 'course_summary',
          label: '诊疗经过',
          value: '入院后完善相关检查，予益气养阴、宁心安神中药及冠心病二级预防治疗，症状较前改善。',
          multiline: true,
        },
        {
          key: 'discharge_advice',
          label: '出院医嘱',
          value: '规律服药，低盐低脂饮食，1 周后门诊复诊。',
          multiline: true,
        },
      ],
    },
    {
      id: `${lsh}-report-lab`,
      lsh,
      group: '本次记录',
      module: '检验',
      name: '住院检验报告',
      nodeType: 'report',
      editable: false,
      addable: false,
      requiresWriteback: false,
      displayMode: 'readonly',
      fields: [
        { key: 'item', label: '报告项目', value: '血常规（五分类）' },
        { key: 'report_time', label: '报告时间', value: '2026-12-03 06:42' },
        {
          key: 'result',
          label: '检验结果',
          value: '白细胞 6.2×10^9/L，血红蛋白 132 g/L，血小板 218×10^9/L。',
          multiline: true,
        },
      ],
    },
    {
      id: `${lsh}-report-exam`,
      lsh,
      group: '本次记录',
      module: '检查',
      name: '住院检查报告',
      nodeType: 'report',
      editable: false,
      addable: false,
      requiresWriteback: false,
      displayMode: 'readonly',
      fields: [
        { key: 'item', label: '检查项目', value: '胸部 CT 平扫' },
        { key: 'report_time', label: '报告时间', value: '2026-12-03 15:18' },
        {
          key: 'finding',
          label: '检查所见',
          value: '双肺纹理增粗，未见明显实变影；心影稍大。',
          multiline: true,
        },
        {
          key: 'conclusion',
          label: '检查结论',
          value: '双肺纹理增粗；心影稍大，建议结合临床。',
          multiline: true,
        },
      ],
    },
    {
      id: `${lsh}-report-pathology`,
      lsh,
      group: '本次记录',
      module: '病理',
      name: '住院病理报告',
      nodeType: 'report',
      editable: false,
      addable: false,
      requiresWriteback: false,
      displayMode: 'readonly',
      fields: [
        { key: 'item', label: '标本部位', value: '支气管黏膜组织' },
        { key: 'report_time', label: '报告时间', value: '2026-12-04 10:02' },
        {
          key: 'diagnosis',
          label: '病理诊断',
          value: '黏膜慢性炎，未见明确肿瘤性病变。',
          multiline: true,
        },
      ],
    },
  ]

  if (historyAvailable) {
    docs.push(
      ...historyVisitDocuments({
        lsh: 'ZY20251108002',
        visitTime: '2025-11-08 09:20',
        dept: '心病科',
        diagnosis: '心悸（气阴两虚证）；冠状动脉粥样硬化性心脏病。',
        visitType: 'inpatient',
      }),
      ...historyVisitDocuments({
        lsh: 'ZY20240612007',
        visitTime: '2024-06-12 14:40',
        dept: '脾胃病科',
        diagnosis: '胃痞（脾胃虚弱证）；慢性胃炎。',
        visitType: 'inpatient',
      }),
    )
  }

  return sortDocumentNodes(
    applyOneClickFixtureFieldValues(applyDocumentFieldOverrides(docs), lsh).map(
      finalizeDocument,
    ),
  )
}

function fieldValueForDocument(
  definition: StandardDocumentDefinition,
  label: string,
  patient: PatientVisit,
  visitTime: string,
  isOutpatient: boolean,
) {
  const normalized = label.replace(/\s+/g, '')
  const common: Record<string, string> = {
    姓名: patient.name,
    性别: patient.sex,
    年龄: `${patient.age}岁`,
    出生地: patient.birthPlace ?? '',
    民族: patient.ethnicity ?? '',
    婚姻: patient.marital ?? '',
    婚况: patient.marital ?? '',
    职业: patient.occupation ?? '',
    药物过敏: patient.drugAllergy ?? '',
    药物过敏史: patient.drugAllergy ?? '',
    血型: patient.bloodType ?? '',
    病案号: patient.admissionNo ?? patient.mrId,
    门诊病案号: patient.mrId,
    科别: patient.dept,
    科室: patient.dept,
    入院时间: visitTime,
    入院日期: visitTime.slice(0, 10),
    就诊时间: visitTime,
    记录时间: visitTime,
    申请时间: visitTime,
    报告时间: visitTime,
    检查日期: visitTime.slice(0, 10),
    发血时间: visitTime,
    配血时间: visitTime,
    日期: visitTime.slice(0, 10),
    送检标本科别: patient.dept,
    病房: patient.bedNo ?? '',
  }
  if (common[label] !== undefined) return common[label]
  if (common[normalized] !== undefined) return common[normalized]

  if (definition.category === '检验') {
    const labValues: Record<string, string> = {
      检验项目: isOutpatient ? '血常规、幽门螺杆菌检测' : '血常规（五分类）',
      项目名称: '白细胞',
      检验结果及单位: isOutpatient
        ? '幽门螺杆菌快速尿素酶试验阳性，余未见明显异常。'
        : '白细胞 6.2×10^9/L，血红蛋白 132 g/L，血小板 218×10^9/L。',
      异常结果提示: '未见明显异常',
      参考范围: '白细胞 3.5-9.5×10^9/L；血红蛋白 115-150 g/L；血小板 125-350×10^9/L',
      标本类型: '静脉血',
      检验结果: isOutpatient
        ? '幽门螺杆菌快速尿素酶试验阳性，余未见明显异常。'
        : '白细胞 6.2×10^9/L，血红蛋白 132 g/L，血小板 218×10^9/L。',
      'ABO血型': patient.bloodType?.split(' ')[0] ?? 'A 型',
      'Rh（D）': '阳性',
      输血性质: '同型输注',
      血液种类: '悬浮红细胞',
      血量: '2U',
      交叉配血检测: '主侧、次侧均相合',
      不规则抗体筛选: '阴性',
      其他检查: '无',
    }
    return labValues[label] ?? ''
  }

  if (definition.category === '检查') {
    const examValues: Record<string, string> = {
      检查项目: isOutpatient ? '胃镜检查' : '胸部 CT 平扫',
      '检查方法/技术': isOutpatient ? '胃镜检查' : 'CT 平扫',
      检查部位: isOutpatient ? '上消化道' : '胸部',
      检查目的: isOutpatient ? '明确胃脘胀满原因' : '排查心肺病变',
      影像学表现: isOutpatient
        ? '胃黏膜充血水肿，未见明显溃疡及占位。'
        : '双肺纹理增粗，未见明显实变影；心影稍大。',
      影像学诊断: isOutpatient
        ? '慢性非萎缩性胃炎；建议结合幽门螺杆菌检测结果治疗。'
        : '双肺纹理增粗；心影稍大，建议结合临床。',
      检查结论: isOutpatient
        ? '慢性非萎缩性胃炎；建议结合幽门螺杆菌检测结果治疗。'
        : '双肺纹理增粗；心影稍大，建议结合临床。',
    }
    return examValues[label] ?? ''
  }

  if (definition.category === '病理') {
    const pathologyValues: Record<string, string> = {
      标本部位: isOutpatient ? '胃窦黏膜组织' : '支气管黏膜组织',
      病理诊断: isOutpatient
        ? '慢性轻度萎缩性胃炎，活动性；建议结合幽门螺杆菌检测。'
        : '黏膜慢性炎，未见明确肿瘤性病变。',
      标本大体描述: '灰白组织 2 块，直径约 0.3cm。',
      镜下描述: '慢性炎细胞浸润，未见明确肿瘤性病变。',
      其他需要报告或建议的内容: '建议结合临床及影像学资料。',
    }
    return pathologyValues[label] ?? ''
  }

  if (isOutpatient) {
    const outpatientValues: Record<string, string> = {
      主诉:
        patient.lsh === 'MZ20261206002'
          ? '胃脘胀满反复 1 月。'
          : '胸闷心悸反复 6 月，加重 2 天。',
      现病史:
        patient.lsh === 'MZ20261206002'
          ? '患者 1 月前无明显诱因出现胃脘胀满，进食后加重，伴嗳气、反酸，无恶心呕吐。近 3 天症状加重，纳差，睡眠一般，二便尚调。'
          : '患者 6 月前活动后出现胸闷、心悸，休息后可缓解。近 2 天症状较前频繁，无明显胸痛及放射痛。',
      病史:
        patient.lsh === 'MZ20261206002'
          ? '患者 1 月前无明显诱因出现胃脘胀满，进食后加重，伴嗳气、反酸。'
          : '患者 6 月前活动后出现胸闷、心悸，休息后可缓解。',
      既往史:
        patient.lsh === 'MZ20261206002'
          ? '慢性胃炎病史 3 年，间断服药；否认高血压、糖尿病病史。'
          : '高血压病史 5 年，规律服药，血压控制尚可。',
      中医望闻切诊:
        patient.lsh === 'MZ20261206002'
          ? '面色少华，舌淡红、苔薄白，脉弦细。'
          : '舌淡暗、苔薄白，脉沉细。',
      中医四诊:
        patient.lsh === 'MZ20261206002'
          ? '面色少华，舌淡红、苔薄白，脉弦细。'
          : '舌淡暗、苔薄白，脉沉细。',
      体格检查:
        'T 36.5℃，P 78 次/分，R 18 次/分，BP 126/80 mmHg；心肺腹未见明显异常。',
      辅助检查结果:
        '胃镜：慢性非萎缩性胃炎；幽门螺杆菌检测阳性。',
      诊断:
        '中医诊断：胃痞（脾胃虚弱证）；西医诊断：慢性胃炎。',
      初步诊断:
        '中医诊断：胃痞（脾胃虚弱证）；西医诊断：慢性胃炎。',
      中医诊断: '胃痞（脾胃虚弱证）',
      证候诊断: '脾胃虚弱证',
      西医诊断: '慢性胃炎',
      诊疗意见: '健脾和胃、理气消痞；予中药汤剂口服，注意饮食规律，1 周后复诊。',
      处理意见: '健脾和胃、理气消痞；予中药汤剂口服，注意饮食规律，1 周后复诊。',
      诊疗计划: '健脾和胃、理气消痞；予中药汤剂口服，1 周后复诊。',
      药物过敏史: patient.drugAllergy ?? '否认药物及食物过敏史。',
      工作单位或住址: patient.occupation ?? '',
      住址: patient.birthPlace ?? '',
    }
    return outpatientValues[label] ?? ''
  }

  const inpatientValues: Record<string, string> = {
    主诉:
      patient.lsh === 'ZY20261206001'
        ? '胸闷心悸反复 3 年，加重 1 周。'
        : '腹胀纳差反复 1 月。',
    现病史:
      patient.lsh === 'ZY20261206001'
        ? '患者 2 年前无明显诱因出现胸闷、心悸，活动后明显，休息后可缓解。近 1 周症状加重，伴乏力、夜间憋醒。'
        : '患者 1 月前出现腹胀、纳差，进食后明显，伴反酸嗳气。',
    既往史:
      '高血压病史 8 年，规律服用氨氯地平；否认糖尿病、脑卒中病史。',
    个人史: '生于原籍，无长期外地居住史；否认烟酒嗜好。',
    '婚育史、经产史': `${patient.marital ?? '已婚'}，育有 1 子；配偶体健。`,
    家族史: '否认家族遗传病及传染病史。',
    中医望闻切诊:
      '面色少华，语声低微，舌淡暗、苔薄白，脉沉细。',
    体格检查:
      'T 36.5℃，P 76 次/分，R 18 次/分，BP 138/82 mmHg；心肺腹查体未见明显异常。',
    'T　℃　P　次/分　R　次/分　BP　/　mmHg':
      'T 36.5℃　P 76 次/分　R 18 次/分　BP 138/82 mmHg',
    专科检查: '专科查体未见明显异常。',
    辅助检查: '血常规未见明显异常；胸部 CT 提示双肺纹理增粗。',
    初步诊断:
      '中医诊断：心悸（气阴两虚证）；西医诊断：冠状动脉粥样硬化性心脏病。',
    入院诊断:
      '中医诊断：心悸（气阴两虚证）；西医诊断：冠状动脉粥样硬化性心脏病。',
    中医诊断: '心悸（气阴两虚证）',
    证候诊断: '气阴两虚证',
    西医诊断: '冠状动脉粥样硬化性心脏病',
    诊断: '中医诊断：心悸（气阴两虚证）；西医诊断：冠状动脉粥样硬化性心脏病。',
    病例特点:
      '老年男性，慢性病程急性加重，以胸闷心悸为主要表现，结合舌脉考虑气阴两虚。',
    诊疗计划:
      '完善心电图、心脏超声及心肌损伤标志物检查；予益气养阴中药及规范西药治疗。',
    日常病程记录的内容:
      '患者诉胸闷较前缓解，仍有活动后气短，夜间可平卧。查体：血压 138/82 mmHg，心率 76 次/分。继续当前治疗，监测血压及心率变化。',
    诊疗经过:
      '入院后完善相关检查，予益气养阴、宁心安神中药及冠心病二级预防治疗，症状较前改善。',
    出院医嘱: '规律服药，低盐低脂饮食，1 周后门诊复诊。',
    离院方式: '医嘱离院',
    病理诊断: '黏膜慢性炎，未见明确肿瘤性病变。',
    药物过敏: patient.drugAllergy ?? '否认药物及食物过敏史。',
    药物过敏史: patient.drugAllergy ?? '否认药物及食物过敏史。',
    职业: patient.occupation ?? '',
    出生地: patient.birthPlace ?? '',
    民族: patient.ethnicity ?? '',
    婚姻: patient.marital ?? '',
  }
  return inpatientValues[label] ?? ''
}

function isNarrativeField(
  definition: StandardDocumentDefinition,
  label: string,
  itemType: string,
) {
  if (itemType === '正文内容块') return true
  if (definition.category !== '病历文书') return false
  return /主诉|现病史|病史|既往史|个人史|婚育史|家族史|望闻切诊|四诊|体格检查|专科检查|辅助检查|诊断|诊疗|处理意见|病例特点|病程记录|诊疗经过|出院医嘱|手术经过|讨论|会诊意见|抢救记录/.test(
    label,
  )
}

function buildDocumentFields(
  definition: StandardDocumentDefinition,
  patient: PatientVisit,
  visitTime: string,
  readonly: boolean,
): DocumentField[] {
  return definition.sections.flatMap((section) =>
    section.fields.map((field) => {
      const value = field.signature
        ? ''
        : fieldValueForDocument(
            definition,
            field.label,
            patient,
            visitTime,
            definition.visitType === 'outpatient',
          )
      return {
        key: field.id,
        label: field.label,
        value,
        multiline: isNarrativeField(definition, field.label, field.itemType),
        order: field.order,
        sectionName: section.name,
        sectionOrder: section.order,
        itemType: field.itemType,
        signature: field.signature,
        readonly: readonly || field.signature,
      }
    }),
  )
}

function buildCatalogDocument(
  definition: StandardDocumentDefinition,
  patient: PatientVisit,
  args: {
    lsh: string
    group: '本次记录' | '历史资料'
    contextKind: 'current' | 'history'
    visitKey: string
    visitTime: string
    dept: string
  },
): DocumentNode {
  const readonly = args.contextKind === 'history' || !definition.editable
  return {
    id: `${args.lsh}-${definition.code}`,
    lsh: args.lsh,
    group: args.group,
    category: definition.category,
    contextKind: args.contextKind,
    visitKey: args.visitKey,
    visitTime: args.visitTime,
    dept: args.dept,
    module: definition.group,
    docTypeCode: definition.code,
    recordTime: args.visitTime,
    name: getDocumentDisplayName(definition.name),
    nodeType:
      args.contextKind === 'history' && definition.nodeType !== 'report'
        ? 'history_document'
        : definition.nodeType,
    editable: !readonly,
    addable: false,
    requiresWriteback: args.contextKind === 'current' && definition.writeback,
    displayMode: readonly ? 'readonly' : 'editable',
    sourceSystem: definition.sourceSystem,
    editMode: readonly ? 'readonly' : 'embedded_edit',
    writeSupported: args.contextKind === 'current' && definition.writeback,
    pageMode: definition.pageMode,
    parseMode: definition.parseMode,
    primaryDisplay: definition.primaryDisplay,
    signatureQc: definition.signatureQc,
    qcContext: definition.qcContext,
    issueTarget: args.contextKind === 'current' && definition.issueTarget,
    oneClickFix: args.contextKind === 'current' && definition.oneClickFix,
    historyReadonly: definition.historyReadonly,
    signMode: definition.signMode,
    fields: buildDocumentFields(
      definition,
      patient,
      args.visitTime,
      readonly,
    ),
  }
}

const latestHistoryVisitByType: Record<
  'outpatient' | 'inpatient',
  { lsh: string; visitTime: string; dept: string }
> = {
  outpatient: {
    lsh: 'MZH20250816001',
    visitTime: '2025-08-16 10:20',
    dept: '脾胃病科',
  },
  inpatient: {
    lsh: 'ZY20251108002',
    visitTime: '2025-11-08 09:20',
    dept: '心病科',
  },
}

export function getDocumentNodes(
  lsh: string,
  historyAvailable: boolean,
  visitType: 'outpatient' | 'inpatient' = 'inpatient',
): DocumentNode[] {
  const patient = rawPatientVisits.find((item) => item.lsh === lsh)
  if (!patient) return []
  const definitions = getDefinitionsForVisitType(visitType)
  const current = definitions.map((definition) =>
    buildCatalogDocument(definition, patient, {
      lsh,
      group: '本次记录',
      contextKind: 'current',
      visitKey: lsh,
      visitTime: patient.visitTime,
      dept: patient.dept,
    }),
  )
  if (!historyAvailable) return sortDocumentNodesByCatalog(current)
  const latestHistory = latestHistoryVisitByType[visitType]
  const history = definitions.map((definition) =>
    buildCatalogDocument(definition, patient, {
      lsh: latestHistory.lsh,
      group: '历史资料',
      contextKind: 'history',
      visitKey: latestHistory.lsh,
      visitTime: latestHistory.visitTime,
      dept: latestHistory.dept,
    }),
  )
  return sortDocumentNodesByCatalog([...current, ...history])
}

const baseQcIssues: QcIssue[] = [
  {
    id: 'issue-001',
    lsh: 'ZY20261206001',
    roundId: 'round-001',
    docId: 'ZY20261206001-doc-admission',
    docName: '入院记录',
    severity: 'high',
    issueType: '关键错误',
    title: '现病史缺少明确起病时间',
    location: '本次记录—入院记录—现病史',
    original: '患者 2 年前无明显诱因出现胸闷、心悸，活动后明显。',
    suggestion: '补充首次症状出现的准确年月，并与现病史及既往资料保持一致。',
    aiExplanation: '现病史仅描述“2 年前”，缺少明确的起病年月，无法判断本次病程起点。',
    ruleBasis: '现病史应记录症状出现时间、诱因、经过和变化。',
    targetFieldKey: 'present_illness',
    targetFieldLabel: '现病史',
    proposedValue:
      '患者 2024 年 10 月无明显诱因出现胸闷、心悸，活动后明显，休息后可缓解。近 1 周症状加重，伴乏力、夜间憋醒。',
    sourceFieldValue:
      '患者 2 年前无明显诱因出现胸闷、心悸，活动后明显，休息后可缓解。近 1 周症状加重，伴乏力、夜间憋醒。',
    sourceFieldVersion: 'v1',
    evidenceStatus: 'available',
    evidence: [
      {
        id: 'ev-001',
        directory: '本次记录',
        category: '病历文书',
        relation: '当前文书',
        type: '入院记录',
        sourceName: '现病史',
        text: '患者 2 年前无明显诱因出现胸闷、心悸。',
        status: 'available',
      },
      {
        id: 'ev-001-history',
        directory: '历史资料',
        category: '病历文书',
        relation: '历史文书',
        type: '既往入院记录',
        sourceName: '既往入院记录（2024-10-12）',
        text: '首次胸闷、心悸起病时间为 2024 年 10 月。',
        status: 'available',
      },
    ],
    modifiable: true,
    fixMode: 'replace_field',
    marked: true,
    ruleCode: 'XLS-0054',
    status: 'open',
  },
  {
    id: 'issue-002',
    lsh: 'ZY20261206001',
    roundId: 'round-001',
    docId: 'ZY20261206001-doc-admission',
    docName: '入院记录',
    severity: 'high',
    issueType: '中医辨证与用药核查',
    title: '中医证型与治则表述需核对',
    location: '本次记录—入院记录—治则治法',
    original: '益气养阴，宁心安神。',
    suggestion: '请核对证型“气阴两虚证”与治则是否一致，并确认方药配伍。',
    aiExplanation: '证型、治则与中药医嘱之间存在对应关系，需要医生核对三者是否一致。',
    ruleBasis: '中医诊断、证型、治则治法与方药应相互对应。',
    targetFieldKey: 'treatment_principle',
    targetFieldLabel: '治则治法',
    evidenceStatus: 'available',
    evidence: [
      {
        id: 'ev-002',
        directory: '本次记录',
        category: '病历文书',
        relation: '当前文书',
        type: '入院记录',
        sourceName: '中医四诊',
        text: '舌淡暗、苔薄白，脉沉细。',
        status: 'available',
      },
      {
        id: 'ev-003',
        directory: '本次记录',
        category: '病历文书',
        relation: '同次其他文书',
        type: '中药医嘱',
        sourceName: '中药医嘱',
        text: '炙甘草汤加减，水煎服，每日一剂。',
        status: 'available',
      },
    ],
    modifiable: false,
    fixMode: 'none',
    marked: true,
    ruleCode: 'DOCX-0010-1',
    status: 'open',
  },
  {
    id: 'issue-003',
    lsh: 'ZY20261206001',
    roundId: 'round-001',
    docId: 'ZY20261206001-doc-admission',
    docName: '入院记录',
    severity: 'review',
    issueType: '前后不一致',
    title: '主诉与现病史病程时间不一致',
    location: '本次记录—入院记录—主诉',
    original: '胸闷心悸反复 3 年，加重 1 周。',
    suggestion: '按现病史将主诉病程统一为 2 年。',
    aiExplanation: '主诉记录“反复 3 年”，现病史记录“2 年前”起病，主诉病程时间与现病史不一致。',
    ruleBasis: '主诉应写明主要症状及持续时间，并与现病史病程保持一致。',
    targetFieldKey: 'chief_complaint',
    targetFieldLabel: '主诉',
    proposedValue: '胸闷心悸反复 2 年，加重 1 周。',
    sourceFieldValue: '胸闷心悸反复 3 年，加重 1 周。',
    sourceFieldVersion: 'v1',
    evidenceStatus: 'available',
    evidence: [
      {
        id: 'ev-045-current',
        directory: '本次记录',
        category: '病历文书',
        relation: '当前文书',
        type: '入院记录',
        sourceName: '主诉',
        text: '胸闷心悸反复 3 年，加重 1 周。',
        status: 'available',
      },
      {
        id: 'ev-045-present',
        directory: '本次记录',
        category: '病历文书',
        relation: '当前文书',
        type: '入院记录',
        sourceName: '现病史',
        text: '患者 2 年前无明显诱因出现胸闷、心悸，活动后明显，休息后可缓解。',
        status: 'available',
      },
    ],
    modifiable: true,
    fixMode: 'replace_field',
    ruleCode: 'XLS-0045',
    status: 'open',
  },
  {
    id: 'issue-004',
    lsh: 'ZY20261206001',
    roundId: 'round-001',
    docId: 'ZY20261206001-doc-admission',
    docName: '入院记录',
    severity: 'review',
    issueType: '前后不一致',
    title: '入院日期与住院登记信息不一致',
    location: '本次记录—入院记录—入院日期',
    original: '2026-12-01 08:42',
    suggestion: '按住院登记信息将入院日期更正为 2026-12-02 08:42。',
    aiExplanation: '入院记录填写入院日期为 2026-12-01 08:42，住院登记信息为 2026-12-02 08:42，二者不一致。',
    ruleBasis: '入院日期应与住院登记信息一致，并精确到分钟。',
    targetFieldKey: 'admission_date',
    targetFieldLabel: '入院日期',
    proposedValue: '2026-12-02 08:42',
    sourceFieldValue: '2026-12-01 08:42',
    sourceFieldVersion: 'v1',
    evidenceStatus: 'available',
    evidence: [
      {
        id: 'ev-038-current',
        directory: '本次记录',
        category: '病历文书',
        relation: '当前文书',
        type: '入院记录',
        sourceName: '入院日期',
        text: '2026-12-01 08:42',
        status: 'available',
      },
      {
        id: 'ev-038-his',
        directory: '本次记录',
        category: '病历文书',
        relation: '同次其他文书',
        type: '住院登记信息',
        sourceName: 'HIS 住院登记',
        text: '患者入院登记时间为 2026-12-02 08:42。',
        status: 'available',
      },
    ],
    modifiable: true,
    fixMode: 'replace_field',
    ruleCode: 'XLS-0038',
    status: 'open',
  },
  {
    id: 'issue-005',
    lsh: 'ZY20261206001',
    roundId: 'round-001',
    docId: 'ZY20261206001-home',
    docName: '病案首页',
    severity: 'review',
    issueType: '前后不一致',
    title: '出生地与 HIS 患者主索引不一致',
    location: '本次记录—病案首页—出生地',
    original: '浙江省杭州市',
    suggestion: '按 HIS 患者主索引将出生地更正为江苏省苏州市。',
    aiExplanation: '病案首页出生地填写为“浙江省杭州市”，HIS 患者主索引登记为“江苏省苏州市”，二者不一致。',
    ruleBasis: '出生地应与 HIS 患者主索引登记信息一致。',
    targetFieldKey: 'birth_place',
    targetFieldLabel: '出生地',
    proposedValue: '江苏省苏州市',
    sourceFieldValue: '浙江省杭州市',
    sourceFieldVersion: 'v1',
    evidenceStatus: 'available',
    evidence: [
      {
        id: 'ev-0001-current',
        directory: '本次记录',
        category: '病案首页',
        relation: '当前文书',
        type: '病案首页',
        sourceName: '出生地',
        text: '浙江省杭州市',
        status: 'available',
      },
      {
        id: 'ev-0001-his',
        directory: '本次记录',
        category: '病案首页',
        relation: '同次其他文书',
        type: '患者主索引',
        sourceName: 'HIS 患者主索引',
        text: '患者出生地登记为江苏省苏州市。',
        status: 'available',
      },
    ],
    modifiable: true,
    fixMode: 'replace_field',
    ruleCode: 'XLS-0001',
    status: 'open',
  },
  {
    id: 'issue-009',
    lsh: 'ZY20261206001',
    roundId: 'round-001',
    docId: 'ZY20261206001-home',
    docName: '病案首页',
    severity: 'review',
    issueType: '前后不一致',
    title: '职业与 HIS 患者主索引不一致',
    location: '本次记录—病案首页—职业',
    original: '职员',
    suggestion: '按 HIS 患者主索引将职业更正为退休人员。',
    aiExplanation: '病案首页职业填写为“职员”，HIS 患者主索引登记为“退休人员”，二者不一致。',
    ruleBasis: '职业应与 HIS 患者主索引登记信息一致。',
    targetFieldKey: 'occupation',
    targetFieldLabel: '职业',
    proposedValue: '退休人员',
    sourceFieldValue: '职员',
    sourceFieldVersion: 'v1',
    evidenceStatus: 'available',
    evidence: [
      {
        id: 'ev-0002-current',
        directory: '本次记录',
        category: '病案首页',
        relation: '当前文书',
        type: '病案首页',
        sourceName: '职业',
        text: '职员',
        status: 'available',
      },
      {
        id: 'ev-0002-his',
        directory: '本次记录',
        category: '病案首页',
        relation: '同次其他文书',
        type: '患者主索引',
        sourceName: 'HIS 患者主索引',
        text: '患者职业登记为退休人员。',
        status: 'available',
      },
    ],
    modifiable: true,
    fixMode: 'replace_field',
    ruleCode: 'XLS-0002',
    status: 'open',
  },
  {
    id: 'issue-011',
    lsh: 'ZY20261206001',
    roundId: 'round-001',
    docId: 'ZY20261206001-home',
    docName: '病案首页',
    severity: 'review',
    issueType: '前后不一致',
    title: '婚姻状况与 HIS 患者主索引不一致',
    location: '本次记录—病案首页—婚姻状况',
    original: '未婚',
    suggestion: '按 HIS 患者主索引将婚姻状况更正为已婚。',
    aiExplanation: '病案首页婚姻状况填写为“未婚”，HIS 患者主索引登记为“已婚”，二者不一致。',
    ruleBasis: '婚姻状况应与 HIS 患者主索引登记信息一致。',
    targetFieldKey: 'marital',
    targetFieldLabel: '婚姻状况',
    proposedValue: '已婚',
    sourceFieldValue: '未婚',
    sourceFieldVersion: 'v1',
    evidenceStatus: 'available',
    evidence: [
      {
        id: 'ev-0003-current',
        directory: '本次记录',
        category: '病案首页',
        relation: '当前文书',
        type: '病案首页',
        sourceName: '婚姻状况',
        text: '未婚',
        status: 'available',
      },
      {
        id: 'ev-0003-his',
        directory: '本次记录',
        category: '病案首页',
        relation: '同次其他文书',
        type: '患者主索引',
        sourceName: 'HIS 患者主索引',
        text: '患者婚姻状况登记为已婚。',
        status: 'available',
      },
    ],
    modifiable: true,
    fixMode: 'replace_field',
    ruleCode: 'XLS-0003',
    status: 'open',
  },
  {
    id: 'issue-012',
    lsh: 'ZY20261206001',
    roundId: 'round-001',
    docId: 'ZY20261206001-doc-admission',
    docName: '入院记录',
    severity: 'review',
    issueType: '前后不一致',
    title: '民族填写与患者主索引不一致',
    location: '本次记录—入院记录—民族',
    original: '满族',
    suggestion: '按 HIS 患者主索引将民族更正为汉族。',
    aiExplanation: '入院记录民族填写为“满族”，HIS 患者主索引登记为“汉族”，二者不一致。',
    ruleBasis: '民族填写应与患者主索引登记信息一致。',
    targetFieldKey: 'ethnicity',
    targetFieldLabel: '民族',
    proposedValue: '汉族',
    sourceFieldValue: '满族',
    sourceFieldVersion: 'v1',
    evidenceStatus: 'available',
    evidence: [
      {
        id: 'ev-0037-current',
        directory: '本次记录',
        category: '病历文书',
        relation: '当前文书',
        type: '入院记录',
        sourceName: '民族',
        text: '满族',
        status: 'available',
      },
      {
        id: 'ev-0037-his',
        directory: '本次记录',
        category: '病案首页',
        relation: '同次其他文书',
        type: '患者主索引',
        sourceName: 'HIS 患者主索引',
        text: '患者民族登记为汉族。',
        status: 'available',
      },
    ],
    modifiable: true,
    fixMode: 'replace_field',
    ruleCode: 'XLS-0037',
    status: 'open',
  },
  {
    id: 'issue-013',
    lsh: 'ZY20261206001',
    roundId: 'round-001',
    docId: 'ZY20261206001-home',
    docName: '病案首页',
    severity: 'review',
    issueType: '关键错误',
    title: '病案首页血型未填写',
    location: '本次记录—病案首页—血型',
    original: '未填写',
    suggestion: '按检验报告将血型补填为 A 型 Rh 阳性。',
    aiExplanation: '病案首页血型为空，LIS 血型检验报告显示 A 型 Rh 阳性。',
    ruleBasis: '病案首页血型应依据检验结果完整填写。',
    targetFieldKey: 'blood_type',
    targetFieldLabel: '血型',
    proposedValue: 'A 型 Rh 阳性',
    sourceFieldValue: '未填写',
    sourceFieldVersion: 'v1',
    evidenceStatus: 'available',
    evidence: [
      {
        id: 'ev-0019-current',
        directory: '本次记录',
        category: '病案首页',
        relation: '当前文书',
        type: '病案首页',
        sourceName: '血型',
        text: '未填写',
        status: 'available',
      },
      {
        id: 'ev-0019-lis',
        directory: '本次记录',
        category: '检验',
        relation: '检验报告',
        type: '血型检验报告',
        sourceName: 'LIS 血型检验',
        text: '血型 A 型 Rh 阳性。',
        status: 'available',
      },
    ],
    modifiable: true,
    fixMode: 'replace_field',
    ruleCode: 'XLS-0019',
    status: 'open',
  },
  {
    id: 'issue-014',
    lsh: 'ZY20261206001',
    roundId: 'round-001',
    docId: 'ZY20261206001-home',
    docName: '病案首页',
    severity: 'review',
    issueType: '关键错误',
    title: '病案首页药物过敏未填写',
    location: '本次记录—病案首页—药物过敏',
    original: '未填写',
    suggestion: '按入院记录过敏史将药物过敏补填为“否认药物及食物过敏史”。',
    aiExplanation: '病案首页药物过敏为空，入院记录过敏史已记录“否认药物及食物过敏史”。',
    ruleBasis: '病案首页药物过敏应与入院记录过敏史一致并完整填写。',
    targetFieldKey: 'drug_allergy',
    targetFieldLabel: '药物过敏',
    proposedValue: '否认药物及食物过敏史。',
    sourceFieldValue: '未填写',
    sourceFieldVersion: 'v1',
    evidenceStatus: 'available',
    evidence: [
      {
        id: 'ev-0018-current',
        directory: '本次记录',
        category: '病案首页',
        relation: '当前文书',
        type: '病案首页',
        sourceName: '药物过敏',
        text: '未填写',
        status: 'available',
      },
      {
        id: 'ev-0018-allergy',
        directory: '本次记录',
        category: '病历文书',
        relation: '同次其他文书',
        type: '入院记录',
        sourceName: '过敏史',
        text: '否认药物及食物过敏史。',
        status: 'available',
      },
    ],
    modifiable: true,
    fixMode: 'replace_field',
    ruleCode: 'XLS-0018',
    status: 'open',
  },
  {
    id: 'issue-015',
    lsh: 'ZY20261206001',
    roundId: 'round-001',
    docId: 'ZY20261206001-home',
    docName: '病案首页',
    severity: 'review',
    issueType: '关键错误',
    title: '有病理报告但病案首页病理诊断未填写',
    location: '本次记录—病案首页—病理诊断',
    original: '未填写',
    suggestion: '按住院病理报告将病理诊断补填为“黏膜慢性炎，未见明确肿瘤性病变”。',
    aiExplanation: '本次已有住院病理报告，但病案首页病理诊断仍为空白。',
    ruleBasis: '存在病理报告时，病案首页应完整填写对应的病理诊断。',
    targetFieldKey: 'pathology_diagnosis',
    targetFieldLabel: '病理诊断',
    proposedValue: '黏膜慢性炎，未见明确肿瘤性病变。',
    sourceFieldValue: '未填写',
    sourceFieldVersion: 'v1',
    evidenceStatus: 'available',
    evidence: [
      {
        id: 'ev-0016-current',
        directory: '本次记录',
        category: '病案首页',
        relation: '当前文书',
        type: '病案首页',
        sourceName: '病理诊断',
        text: '未填写',
        status: 'available',
      },
      {
        id: 'ev-0016-pathology',
        directory: '本次记录',
        category: '病理',
        relation: '病理报告',
        type: '住院病理报告',
        sourceName: '病理诊断',
        text: '黏膜慢性炎，未见明确肿瘤性病变。',
        status: 'available',
      },
    ],
    modifiable: true,
    fixMode: 'replace_field',
    ruleCode: 'XLS-0016',
    status: 'open',
  },
  {
    id: 'issue-006',
    lsh: 'ZY20261205003',
    roundId: 'round-002',
    docId: 'ZY20261205003-doc-daily-course',
    docName: '日常病程记录',
    severity: 'high',
    issueType: '复制异常',
    title: '病程记录疑似复制上日内容且日期未更新',
    location: '本次记录—日常病程记录—病情变化',
    original: '患者今日诉头晕较前缓解，血压 150/88 mmHg。',
    suggestion: '请核对记录日期及血压来源，删除与本次就诊不一致的复制内容。',
    aiExplanation: '病程内容与本次护理记录不一致，且日期表述疑似沿用前次记录。',
    ruleBasis: '病程记录应反映本次诊疗实际，不得复制既往记录。',
    targetFieldKey: 'condition_change',
    targetFieldLabel: '病情变化',
    evidenceStatus: 'available',
    evidence: [
      {
        id: 'ev-010',
        directory: '本次记录',
        category: '病历文书',
        relation: '当前记录',
        type: '日常病程记录',
        sourceName: '病情变化',
        text: '患者今日诉头晕较前缓解，血压 150/88 mmHg。',
        status: 'available',
      },
      {
        id: 'ev-011',
        directory: '本次记录',
        category: '病历文书',
        relation: '同次其他文书',
        type: '生命体征记录',
        sourceName: '护理记录',
        text: '本次测量血压 142/84 mmHg，记录时间 2026-12-05 08:10。',
        status: 'available',
      },
    ],
    modifiable: false,
    fixMode: 'none',
    ruleCode: 'NEW-0045',
    status: 'open',
  },
  {
    id: 'issue-007',
    lsh: 'ZY20261203007',
    roundId: 'round-003',
    docId: 'ZY20261203007-doc-discharge',
    docName: '出院记录',
    severity: 'review',
    issueType: '逻辑一致性',
    title: '出院诊断与诊疗经过关联需复核',
    location: '本次记录—出院记录—诊疗经过',
    original: '住院期间予降糖、改善循环治疗，血糖较前稳定。',
    suggestion: '请核对诊疗经过是否完整覆盖出院诊断及关键检查结果。',
    aiExplanation: '诊疗经过提到血糖稳定，但未引用糖化血红蛋白等关键检查结果。',
    ruleBasis: '出院记录的诊疗经过应与出院诊断和关键检查结果相互对应。',
    targetFieldKey: 'course_summary',
    targetFieldLabel: '诊疗经过',
    evidenceStatus: 'insufficient',
    evidence: [
      {
        id: 'ev-012',
        directory: '本次记录',
        category: '病历文书',
        relation: '当前文书',
        type: '出院记录',
        sourceName: '诊疗经过',
        text: '住院期间予降糖、改善循环治疗，血糖较前稳定。',
        status: 'insufficient',
      },
      {
        id: 'ev-013',
        directory: '本次记录',
        category: '检验',
        relation: '检验报告',
        type: '检验报告',
        sourceName: '糖化血红蛋白',
        text: '糖化血红蛋白 8.6%，结果已回报。',
        status: 'available',
      },
    ],
    modifiable: false,
    fixMode: 'none',
    ruleCode: 'XLS-0338',
    status: 'open',
  },
  {
    id: 'issue-008',
    lsh: 'MZ20261206002',
    roundId: 'round-004',
    docId: 'MZ20261206002-doc-outpatient-first',
    docName: '门诊初诊记录',
    severity: 'high',
    issueType: '关键错误',
    title: '主诉缺少加重时间',
    location: '本次记录—门诊初诊记录—主诉',
    original: '胃脘胀满反复 1 月。',
    suggestion: '补充本次症状加重时间，与现病史保持一致。',
    aiExplanation: '现病史描述近 3 天症状加重，但主诉仅记录“反复 1 月”，缺少本次加重时间。',
    ruleBasis: '门诊病历主诉应简明记录主要症状及持续时间。',
    targetFieldKey: 'chief_complaint',
    targetFieldLabel: '主诉',
    evidenceStatus: 'available',
    evidence: [
      {
        id: 'ev-014',
        directory: '本次记录',
        category: '病历文书',
        relation: '当前文书',
        type: '门诊初诊记录',
        sourceName: '现病史',
        text: '患者 1 月前无明显诱因出现胃脘胀满，近 3 天症状加重。',
        status: 'available',
      },
    ],
    modifiable: false,
    fixMode: 'none',
    marked: true,
    ruleCode: 'DOCX-0035-1',
    status: 'open',
  },
  {
    id: 'issue-010',
    lsh: 'MZ20261206002',
    roundId: 'round-004',
    docId: 'MZ20261206002-doc-outpatient-followup',
    docName: '门诊复诊记录',
    severity: 'review',
    issueType: '逻辑一致性',
    title: '复诊症状变化与处理依据描述不一致',
    location: '本次记录—门诊复诊记录—处理意见',
    original: '胃脘胀满较前缓解，仍纳差；继续原方治疗，2 周后复诊。',
    suggestion: '请核对复诊症状变化与处理意见是否一致，并补充继续原方的诊疗依据。',
    aiExplanation: '复诊记录描述症状较前缓解但仍纳差，处理意见直接沿用原方，未说明调整或沿用依据。',
    ruleBasis: '复诊记录的本次症状变化、诊断与处理意见应保持逻辑一致。',
    targetFieldKey: 'followup_plan',
    targetFieldLabel: '处理意见',
    evidenceStatus: 'available',
    evidence: [
      {
        id: 'ev-016',
        directory: '本次记录',
        category: '病历文书',
        relation: '当前文书',
        type: '门诊复诊记录',
        sourceName: '本次症状变化',
        text: '胃脘胀满较前缓解，仍纳差。',
        status: 'available',
      },
    ],
    modifiable: false,
    fixMode: 'none',
    ruleCode: 'DOCX-0036-1',
    status: 'open',
  },
  {
    id: 'issue-021',
    lsh: 'MZ20261206022',
    roundId: 'round-021',
    docId: 'MZ20261206022-doc-outpatient-first',
    docName: '门诊初诊记录',
    severity: 'high',
    issueType: '关键错误',
    title: '门诊现病史缺少伴随症状',
    location: '本次记录—门诊初诊记录—现病史',
    original: '胃脘胀满 1 月，进食后加重。',
    suggestion: '补充嗳气、反酸、纳差等伴随症状。',
    aiExplanation: '现病史对主要症状描述不完整，缺少与鉴别诊断相关的伴随症状。',
    ruleBasis: '门诊现病史应完整记录主要症状及伴随表现。',
    targetFieldKey: 'present_illness',
    targetFieldLabel: '现病史',
    evidenceStatus: 'available',
    evidence: [
      {
        id: 'ev-021',
        directory: '本次记录',
        category: '病历文书',
        relation: '当前文书',
        type: '门诊初诊记录',
        sourceName: '现病史',
        text: '胃脘胀满 1 月，进食后加重。',
        status: 'available',
      },
    ],
    modifiable: false,
    fixMode: 'none',
    marked: true,
    ruleCode: 'DOCX-0035-1',
    status: 'open',
  },
  {
    id: 'issue-022',
    lsh: 'MZ20261206023',
    roundId: 'round-022',
    docId: 'MZ20261206023-doc-outpatient-followup',
    docName: '门诊复诊记录',
    severity: 'review',
    issueType: '逻辑一致性',
    title: '复诊处理意见未引用本次检查结果',
    location: '本次记录—门诊复诊记录—处理意见',
    original: '继续原方案治疗，2 周后复诊。',
    suggestion: '补充本次心电图检查结果对处理意见的支持依据。',
    aiExplanation: '本次新增心电图检查，但处理意见未说明检查结果及是否需要调整方案。',
    ruleBasis: '复诊处理意见应与本次检查结果相互对应。',
    targetFieldKey: 'followup_plan',
    targetFieldLabel: '处理意见',
    evidenceStatus: 'available',
    evidence: [
      {
        id: 'ev-022',
        directory: '本次记录',
        category: '检查',
        relation: '检查报告',
        type: '心电图报告',
        sourceName: '心电图',
        text: '窦性心律，部分导联 ST 段轻度改变。',
        status: 'available',
      },
    ],
    modifiable: false,
    fixMode: 'none',
    ruleCode: 'DOCX-0036-1',
    status: 'open',
  },
  {
    id: 'issue-023',
    lsh: 'MZ20261206024',
    roundId: 'round-023',
    docId: 'MZ20261206024-doc-outpatient-first',
    docName: '门诊初诊记录',
    severity: 'high',
    issueType: '中医辨证与用药核查',
    title: '中医证型与方药需核对',
    location: '本次记录—门诊初诊记录—中医诊断',
    original: '肝阳上亢证，予天麻钩藤饮加减。',
    suggestion: '请核对舌脉与证型是否一致。',
    aiExplanation: '记录舌淡苔白、脉细弱，与肝阳上亢证表现不完全一致。',
    ruleBasis: '中医证型应结合四诊信息综合判断，并与方药相符。',
    targetFieldKey: 'tcm_diagnosis',
    targetFieldLabel: '中医诊断',
    evidenceStatus: 'available',
    evidence: [
      {
        id: 'ev-023',
        directory: '本次记录',
        category: '病历文书',
        relation: '当前文书',
        type: '门诊初诊记录',
        sourceName: '中医四诊',
        text: '舌淡、苔薄白，脉细弱。',
        status: 'available',
      },
    ],
    modifiable: false,
    fixMode: 'none',
    marked: true,
    ruleCode: 'DOCX-0003-1',
    status: 'open',
  },
  {
    id: 'issue-024',
    lsh: 'ZY20261206032',
    roundId: 'round-024',
    docId: 'ZY20261206032-doc-daily-course',
    docName: '日常病程记录',
    severity: 'high',
    issueType: '复制异常',
    title: '病程记录存在既往住院内容',
    location: '本次记录—日常病程记录—病情变化',
    original: '患者今日诉头晕较前缓解，继续前次住院治疗方案。',
    suggestion: '删除既往住院描述，按本次病情重新记录。',
    aiExplanation: '记录中出现“前次住院治疗方案”，与本次入院病程不符。',
    ruleBasis: '病程记录应反映本次住院实际诊疗过程。',
    targetFieldKey: 'condition_change',
    targetFieldLabel: '病情变化',
    evidenceStatus: 'available',
    evidence: [
      {
        id: 'ev-024',
        directory: '本次记录',
        category: '病历文书',
        relation: '当前文书',
        type: '日常病程记录',
        sourceName: '病情变化',
        text: '患者今日诉头晕较前缓解，继续前次住院治疗方案。',
        status: 'available',
      },
    ],
    modifiable: false,
    fixMode: 'none',
    marked: true,
    ruleCode: 'NEW-0045',
    status: 'open',
  },
  {
    id: 'issue-032-1',
    lsh: 'ZY20261206032',
    roundId: 'round-024',
    docId: 'ZY20261206032-doc-daily-course',
    docName: '日常病程记录',
    severity: 'review',
    issueType: '已做检查未记录',
    title: '异常检查结果未分析处理',
    location: '本次记录—日常病程记录—检查结果',
    original: '血常规未见明显异常；胸部 CT 提示双肺纹理增粗。',
    suggestion: '补充胸部 CT 结果的分析及处理意见。',
    aiExplanation: '病程记录已引用胸部 CT，但未说明该结果对本次诊疗的影响。',
    ruleBasis: '日常病程记录应记录异常检查结果的分析和处理意见。',
    targetFieldKey: 'lab_review',
    targetFieldLabel: '检查结果',
    evidenceStatus: 'available',
    evidence: [
      {
        id: 'ev-032-1',
        directory: '本次记录',
        category: '病历文书',
        relation: '当前文书',
        type: '日常病程记录',
        sourceName: '检查结果',
        text: '血常规未见明显异常；胸部 CT 提示双肺纹理增粗。',
        status: 'available',
      },
    ],
    modifiable: false,
    fixMode: 'none',
    marked: false,
    ruleCode: 'XLS-0148',
    status: 'open',
  },
  {
    id: 'issue-032-2',
    lsh: 'ZY20261206032',
    roundId: 'round-024',
    docId: 'ZY20261206032-doc-discharge',
    docName: '出院记录',
    severity: 'high',
    issueType: '逻辑一致性',
    title: '出院记录诊疗经过过于简单',
    location: '本次记录—出院记录—诊疗经过',
    original: '入院后完善相关检查，予益气养阴、宁心安神中药及冠心病二级预防治疗，症状较前改善。',
    suggestion: '补充关键检查结果、治疗调整及出院时病情。',
    aiExplanation: '诊疗经过未体现主要检查结果和治疗调整，无法完整反映住院过程。',
    ruleBasis: '出院记录应反映主要诊疗经过、检查结果及出院时情况。',
    targetFieldKey: 'course_summary',
    targetFieldLabel: '诊疗经过',
    evidenceStatus: 'available',
    evidence: [
      {
        id: 'ev-032-2',
        directory: '本次记录',
        category: '病历文书',
        relation: '当前文书',
        type: '出院记录',
        sourceName: '诊疗经过',
        text: '入院后完善相关检查，予益气养阴、宁心安神中药及冠心病二级预防治疗，症状较前改善。',
        status: 'available',
      },
    ],
    modifiable: false,
    fixMode: 'none',
    marked: true,
    ruleCode: 'XLS-0339',
    status: 'open',
  },
  {
    id: 'issue-032-3',
    lsh: 'ZY20261206032',
    roundId: 'round-024',
    docId: 'ZY20261206032-doc-discharge',
    docName: '出院记录',
    severity: 'review',
    issueType: '逻辑一致性',
    title: '出院医嘱过于简单',
    location: '本次记录—出院记录—出院医嘱',
    original: '规律服药，低盐低脂饮食，1 周后门诊复诊。',
    suggestion: '补充出院带药名称、剂量、用法及复诊科室。',
    aiExplanation: '出院医嘱未列明出院带药的具体用法和复诊科室，患者执行依据不足。',
    ruleBasis: '出院医嘱应明确出院带药用法及复诊安排。',
    targetFieldKey: 'discharge_advice',
    targetFieldLabel: '出院医嘱',
    evidenceStatus: 'available',
    evidence: [
      {
        id: 'ev-032-3',
        directory: '本次记录',
        category: '病历文书',
        relation: '当前文书',
        type: '出院记录',
        sourceName: '出院医嘱',
        text: '规律服药，低盐低脂饮食，1 周后门诊复诊。',
        status: 'available',
      },
    ],
    modifiable: false,
    fixMode: 'none',
    marked: false,
    ruleCode: 'XLS-0341',
    status: 'open',
  },
  {
    id: 'issue-032-4',
    lsh: 'ZY20261206032',
    roundId: 'round-024',
    docId: 'ZY20261206032-doc-admission',
    docName: '入院记录',
    severity: 'high',
    issueType: '中医辨证与用药核查',
    title: '中医四诊与证型对应依据不足',
    location: '本次记录—入院记录—中医四诊',
    original: '面色少华，语声低微，舌淡暗、苔薄白，脉沉细。',
    suggestion: '补充四诊表现与气阴两虚证的对应说明。',
    aiExplanation: '中医四诊已记录，但未说明其与气阴两虚证的辨证对应关系。',
    ruleBasis: '中医证型应由四诊信息支撑，并保持证型与治则一致。',
    targetFieldKey: 'tcm_four_diagnosis',
    targetFieldLabel: '中医四诊',
    evidenceStatus: 'available',
    evidence: [
      {
        id: 'ev-032-4',
        directory: '本次记录',
        category: '病历文书',
        relation: '当前文书',
        type: '入院记录',
        sourceName: '中医四诊',
        text: '面色少华，语声低微，舌淡暗、苔薄白，脉沉细。',
        status: 'available',
      },
    ],
    modifiable: false,
    fixMode: 'none',
    marked: false,
    ruleCode: 'DOCX-0009-1',
    status: 'open',
  },
  {
    id: 'issue-032-5',
    lsh: 'ZY20261206032',
    roundId: 'round-024',
    docId: 'ZY20261206032-doc-admission',
    docName: '入院记录',
    severity: 'review',
    issueType: '中医辨证与用药核查',
    title: '中药方药与治则治法需核对',
    location: '本次记录—入院记录—方药',
    original: '炙甘草汤加减：炙甘草 10g，党参 12g，生地黄 15g，麦冬 12g，桂枝 6g，阿胶 6g。',
    suggestion: '核对治则治法与方药组成是否一致。',
    aiExplanation: '方药组成与当前益气养阴、宁心安神的治则需进一步核对。',
    ruleBasis: '中药方药应与中医证型、治则治法保持一致。',
    targetFieldKey: 'prescription',
    targetFieldLabel: '方药',
    evidenceStatus: 'available',
    evidence: [
      {
        id: 'ev-032-5',
        directory: '本次记录',
        category: '病历文书',
        relation: '当前文书',
        type: '入院记录',
        sourceName: '方药',
        text: '炙甘草汤加减：炙甘草 10g，党参 12g，生地黄 15g，麦冬 12g，桂枝 6g，阿胶 6g。',
        status: 'available',
      },
    ],
    modifiable: false,
    fixMode: 'none',
    marked: false,
    ruleCode: 'DOCX-0010-1',
    status: 'open',
  },
  {
    id: 'issue-025',
    lsh: 'ZY20261206033',
    roundId: 'round-025',
    docId: 'ZY20261206033-doc-discharge',
    docName: '出院记录',
    severity: 'review',
    issueType: '逻辑一致性',
    title: '出院医嘱与出院诊断不一致',
    location: '本次记录—出院记录—出院医嘱',
    original: '低盐低脂饮食，1 周后门诊复诊。',
    suggestion: '补充脾胃病相关饮食及复诊要求。',
    aiExplanation: '出院诊断以脾胃病为主，出院医嘱未体现相应饮食与随访要求。',
    ruleBasis: '出院医嘱应与出院诊断和治疗结果对应。',
    targetFieldKey: 'discharge_advice',
    targetFieldLabel: '出院医嘱',
    evidenceStatus: 'available',
    evidence: [
      {
        id: 'ev-025',
        directory: '本次记录',
        category: '病历文书',
        relation: '当前文书',
        type: '出院记录',
        sourceName: '出院诊断',
        text: '胃痞（脾胃虚弱证）；慢性胃炎。',
        status: 'available',
      },
    ],
    modifiable: false,
    fixMode: 'none',
    marked: true,
    ruleCode: 'XLS-0341',
    status: 'open',
  },
  {
    id: 'issue-026',
    lsh: 'ZY20261206034',
    roundId: 'round-026',
    docId: 'ZY20261206034-doc-first-course',
    docName: '首次病程记录',
    severity: 'high',
    issueType: '诊断与检查关联',
    title: '肺部诊断缺少影像依据',
    location: '本次记录—首次病程记录—初步诊断',
    original: '社区获得性肺炎。',
    suggestion: '补充胸部 CT 影像依据与炎症指标。',
    aiExplanation: '入院诊断包含肺炎，但当前记录未引用支持诊断的胸部影像和炎症指标。',
    ruleBasis: '诊断应具有相应检查结果支持。',
    targetFieldKey: 'initial_diagnosis',
    targetFieldLabel: '初步诊断',
    evidenceStatus: 'available',
    evidence: [
      {
        id: 'ev-026',
        directory: '本次记录',
        category: '检查',
        relation: '检查报告',
        type: '住院检查报告',
        sourceName: '胸部 CT',
        text: '右下肺斑片影，考虑感染性病变。',
        status: 'available',
      },
    ],
    modifiable: false,
    fixMode: 'none',
    marked: true,
    ruleCode: 'DOCX-0008-1',
    status: 'open',
  },
  {
    id: 'issue-027',
    lsh: 'MZ20261206021',
    docId: 'MZ20261206021-doc-outpatient-first',
    docName: '门诊初诊记录',
    severity: 'high',
    issueType: '关键错误',
    title: '门诊主诉与现病史时间不一致',
    location: '本次记录—门诊初诊记录—主诉',
    original: '胃脘胀满 2 周。',
    suggestion: '请核对主诉与现病史的病程时间。',
    aiExplanation: '主诉记录为 2 周，现病史记录为 1 月，二者时间不一致。',
    ruleBasis: '主诉与现病史对症状持续时间的描述应一致。',
    targetFieldKey: 'chief_complaint',
    targetFieldLabel: '主诉',
    evidenceStatus: 'available',
    evidence: [
      {
        id: 'ev-027',
        directory: '本次记录',
        category: '病历文书',
        relation: '当前文书',
        type: '门诊初诊记录',
        sourceName: '现病史',
        text: '患者 1 月前出现胃脘胀满。',
        status: 'available',
      },
    ],
    modifiable: false,
    fixMode: 'none',
    ruleCode: 'DOCX-0035-1',
    status: 'open',
  },
  {
    id: 'issue-028',
    lsh: 'ZY20261206031',
    docId: 'ZY20261206031-doc-daily-course',
    docName: '日常病程记录',
    severity: 'review',
    issueType: '逻辑一致性',
    title: '病程记录未反映最新生命体征',
    location: '本次记录—日常病程记录—病情变化',
    original: '患者一般情况可，继续当前治疗。',
    suggestion: '补充本次血压、心率及症状变化。',
    aiExplanation: '本次护理记录存在异常血压，但病程记录未反映。',
    ruleBasis: '病程记录应反映本次生命体征及病情变化。',
    targetFieldKey: 'condition_change',
    targetFieldLabel: '病情变化',
    evidenceStatus: 'available',
    evidence: [
      {
        id: 'ev-028',
        directory: '本次记录',
        category: '病历文书',
        relation: '同次其他文书',
        type: '生命体征记录',
        sourceName: '护理记录',
        text: '血压 158/96 mmHg，心率 88 次/分。',
        status: 'available',
      },
    ],
    modifiable: false,
    fixMode: 'none',
    ruleCode: 'NEW-0020',
    status: 'open',
  },
  {
    id: 'issue-029',
    lsh: 'ZY20261206035',
    docId: 'ZY20261206035-doc-discharge',
    docName: '出院记录',
    severity: 'review',
    issueType: '逻辑一致性',
    title: '出院记录未记录住院期间血糖监测结果',
    location: '本次记录—出院记录—诊疗经过',
    original: '患者住院期间予降糖治疗，血糖较前改善，准予出院。',
    suggestion: '补充住院期间关键血糖监测结果及出院时血糖水平。',
    aiExplanation: '诊疗经过提到血糖改善，但未引用住院期间的具体监测结果。',
    ruleBasis: '出院记录应反映主要诊疗经过及关键检查结果。',
    targetFieldKey: 'course_summary',
    targetFieldLabel: '诊疗经过',
    evidenceStatus: 'available',
    evidence: [
      {
        id: 'ev-029',
        directory: '本次记录',
        category: '检查',
        relation: '检查报告',
        type: '检验报告',
        sourceName: '血糖监测',
        text: '空腹血糖 7.8 mmol/L，餐后 2 小时血糖 10.2 mmol/L。',
        status: 'available',
      },
    ],
    modifiable: false,
    fixMode: 'none',
    marked: false,
    ruleCode: 'XLS-0339',
    status: 'open',
  },
  ...createDemoIssues('outpatient', 28),
  ...createDemoIssues('inpatient', 28),
]

export function createFallbackIssue(
  patient: PatientVisit,
  severity: QcIssue['severity'],
  index: number,
): QcIssue {
  const templates = demoIssueTemplates.filter((template) => template.severity === severity)
  const template = templates[index % templates.length]
  const isOutpatient = patient.visitType === 'outpatient'
  const docId = `${patient.lsh}-doc-${isOutpatient ? 'outpatient-first' : 'admission'}`
  const docName = isOutpatient ? '门诊初诊记录' : '入院记录'
  const issueId = `fallback-${patient.lsh}-${severity}-${index + 1}`
  return {
    id: issueId,
    lsh: patient.lsh,
    docId,
    docName,
    ...template,
    evidenceStatus: 'available',
    evidence: createDemoIssueEvidence(template, issueId, docName),
    modifiable: false,
    fixMode: 'none',
    proposedValue: undefined,
    marked: false,
    ruleCode: resolveDemoIssueRuleCode(
      template.title,
      isOutpatient,
      `DEMO-${String(index + 1).padStart(3, '0')}`,
    ),
    status: 'open',
  }
}

function normalizeQcData(
  patients: PatientVisit[],
  existingIssues: QcIssue[],
): { patients: PatientVisit[]; issues: QcIssue[] } {
  const issuesByLsh = new Map<string, QcIssue[]>()
  existingIssues.forEach((issue) => {
    const issues = issuesByLsh.get(issue.lsh) ?? []
    issues.push(issue)
    issuesByLsh.set(issue.lsh, issues)
  })
  const issues = [...existingIssues]
  const normalizedPatients = patients.map((patient) => {
    const normalizedPatient = {
      ...patient,
      ...(patient.submitStatus === 'submitted' && !patient.submitTime
        ? { submitTime: patient.visitTime }
        : {}),
      ...(patient.archiveStatus === 'archived' && !patient.archiveSource
        ? { archiveSource: 'direct' as const }
        : {}),
    }
    if (normalizedPatient.qcStatus !== 'done' || normalizedPatient.score === undefined) {
      return normalizedPatient
    }
    const existing = issuesByLsh.get(normalizedPatient.lsh) ?? []
    let addedIssues: QcIssue[] = []
    let patientIssues: QcIssue[]
    if (existing.length > 0) {
      const existingHigh = existing.filter(
        (issue) => issue.severity === 'high',
      ).length
      const existingReview = existing.filter(
        (issue) => issue.severity === 'review',
      ).length
      const missingHigh = Math.max(0, normalizedPatient.highCount - existingHigh)
      const missingReview = Math.max(0, normalizedPatient.reviewCount - existingReview)
      const supplemental = [
        ...Array.from({ length: missingHigh }, (_, index) =>
          createFallbackIssue(normalizedPatient, 'high', existing.length + index),
        ),
        ...Array.from({ length: missingReview }, (_, index) =>
          createFallbackIssue(normalizedPatient, 'review', existing.length + missingHigh + index),
        ),
      ]
      addedIssues = supplemental
      patientIssues = [...existing, ...supplemental]
    } else {
      let generated = [
        ...Array.from({ length: normalizedPatient.highCount }, (_, index) =>
          createFallbackIssue(normalizedPatient, 'high', index),
        ),
        ...Array.from({ length: normalizedPatient.reviewCount }, (_, index) =>
          createFallbackIssue(normalizedPatient, 'review', index),
        ),
      ]
      if (generated.length === 0) {
        const seed = Array.from(normalizedPatient.lsh).reduce(
          (sum, char) => sum + char.charCodeAt(0),
          0,
        )
        const severity: QcIssue['severity'] = seed % 2 === 0 ? 'high' : 'review'
        generated = Array.from({ length: (seed % 3) + 1 }, (_, index) =>
          createFallbackIssue(normalizedPatient, severity, index),
        )
      }
      addedIssues = generated
      patientIssues = generated
    }
    const finalIssues = ensureOneClickFixtureIssues(normalizedPatient, patientIssues)
    addedIssues = [...addedIssues, ...finalIssues.slice(patientIssues.length)]
    issues.push(...addedIssues)
    return {
      ...normalizedPatient,
      highCount: finalIssues.filter(
        (issue) => issue.severity === 'high',
      ).length,
      reviewCount: finalIssues.filter(
        (issue) => issue.severity === 'review',
      ).length,
    }
  })
  const ruleModifyModes = new Map(
    scoringRules.map((rule) => [rule.ruleCode, rule.modifyMode ?? 'suggest']),
  )
  // 只保留规则明确授权的一键修改元数据，尚未完成映射的演示问题先按仅建议处理。
  const decoratedIssues = decorateIssueDeductions(issues, scoringRules).map(
    (issue) => {
      const normalizedIssue = {
        ...issue,
        severity: ruleSeverityByCode.get(issue.ruleCode) ?? issue.severity,
      }
      return ruleModifyModes.get(issue.ruleCode) === 'one_click'
        ? normalizedIssue
        : {
            ...normalizedIssue,
            modifiable: false,
            fixMode: 'none' as const,
            proposedValue: undefined,
          }
    },
  )
  const finalIssuesByLsh = new Map<string, QcIssue[]>()
  decoratedIssues.forEach((issue) => {
    const patientIssues = finalIssuesByLsh.get(issue.lsh) ?? []
    patientIssues.push(issue)
    finalIssuesByLsh.set(issue.lsh, patientIssues)
  })
  return {
    patients: normalizedPatients.map((patient) => {
      if (patient.qcStatus !== 'done') return patient
      return {
        ...patient,
        score: calculateQcScore(
          finalIssuesByLsh.get(patient.lsh) ?? [],
          scoringRules,
        ),
      }
    }),
    issues: decoratedIssues,
  }
}

const normalizedQcData = normalizeQcData(rawPatientVisits, baseQcIssues)
export const patientVisits = normalizedQcData.patients
export const qcIssues = normalizedQcData.issues

function createDemoMessages(
  visitType: PatientVisit['visitType'],
  limit: number,
): RectificationMessage[] {
  const doctors = demoDoctorRoster[visitType]
  const statuses: RectificationMessage['status'][] = [
    '待整改',
    '已整改待确认',
  ]
  return demoEligibleIssueIndices()
    .slice(0, limit)
    .flatMap((index, messageIndex) => {
      const doctor = doctors[index % doctors.length]
      const status = statuses[messageIndex % statuses.length]
      const issueIds = demoIssueIds(visitType, index)
      const roundCount = 1 + ((index + 1) % 3)
      const submittedAt =
        status === '待整改'
          ? undefined
          : `2026-12-${String(6 - Math.floor(messageIndex / 8)).padStart(
              2,
              '0',
            )} ${String(13 + (messageIndex % 5)).padStart(2, '0')}:${String(
              (messageIndex * 11) % 60,
            ).padStart(2, '0')}:36`
      const markedIssueIds = issueIds.slice(
        0,
        Math.min(issueIds.length, 1 + (messageIndex % 3)),
      )
      return Array.from({ length: roundCount }, (_, roundIndex) => {
        const roundNo = roundIndex + 1
        const isLatest = roundNo === roundCount
        const roundDay = Math.max(
          1,
          6 - Math.floor(messageIndex / 8) - (roundCount - roundNo),
        )
        const roundSubmittedAt = isLatest
          ? submittedAt
          : `2026-12-${String(roundDay).padStart(2, '0')} ${String(
              14 + (roundNo % 4),
            ).padStart(2, '0')}:${String(
              (messageIndex * 11 + roundNo) % 60,
            ).padStart(2, '0')}:36`
        const roundSubmitted = !(isLatest && status === '待整改')
        const doctorSubmitTime = roundSubmitted
          ? roundSubmittedAt
          : undefined
        const issueStates: RectificationMessage['issueStates'] =
          doctorSubmitTime
            ? Object.fromEntries(
                issueIds.flatMap((issueId, issueIndex) =>
                  issueIndex % 3 === 0
                    ? [
                        [
                          issueId,
                          {
                            status: 'fixed' as const,
                            at: doctorSubmitTime,
                          },
                        ],
                      ]
                    : [],
                ),
              )
            : undefined
        const feedbackTime =
          roundNo === 1
            ? `2026-12-${String(roundDay).padStart(2, '0')} ${String(
                9 + (messageIndex % 8),
              ).padStart(2, '0')}:${String(
                (messageIndex * 7 + roundNo) % 60,
              ).padStart(2, '0')}:12`
            : `2026-12-${String(roundDay - 1).padStart(2, '0')} 18:20:16`
        return {
          id: `demo-msg-${visitType}-${messageIndex + 1}-${roundNo}`,
          roundId: `demo-round-${visitType}-${messageIndex + 1}-${roundNo}`,
          roundNo,
          lsh: demoLsh(visitType, index),
          patientName: demoPatientName(index),
          note:
            roundNo === 1
              ? messageIndex % 2 === 0
                ? '请核对现病史时间、检查结果引用及诊疗依据。'
                : '请补充本次病情变化及处理意见的对应依据。'
              : '',
          feedbackTime,
          doctorId: doctor.id,
          doctorNo: `D${String(200300 + messageIndex).padStart(6, '0')}`,
          doctorName: doctor.name,
          status: isLatest ? status : '已退回',
          sourceRoundId:
            roundNo > 1
              ? `demo-round-${visitType}-${messageIndex + 1}-${roundNo - 1}`
              : undefined,
          doctorSubmitTime,
          doctorNote: doctorSubmitTime
            ? '已补充相关记录并完成本轮整改。'
            : undefined,
          reviewResult: isLatest ? undefined : '退回整改',
          reviewTime: isLatest
            ? undefined
            : `2026-12-${String(roundDay).padStart(2, '0')} 18:20:16`,
          reviewer: isLatest ? undefined : '王敏',
          reviewNote: isLatest
            ? undefined
            : '本轮整改未完全通过，请继续补充依据后提交。',
          closedAt: isLatest
            ? undefined
            : `2026-12-${String(roundDay).padStart(2, '0')} 18:20:16`,
          issueIds,
          markedIssueIds,
          issueStates,
        } satisfies RectificationMessage
      })
    })
}

const seededQcTasks: QcTask[] = [
  {
    id: 'task-001',
    name: '周明远-20261206-102816',
    lsh: 'ZY20261206001',
    patientName: '周明远',
    dept: '心病科',
    doctorName: '李舒然',
    status: 'done',
    triggerType: 'doctor',
    triggerTime: '2026-12-06 10:28:16',
    score: 93.5,
    highCount: 2,
    issueCount: 11,
    roundId: 'round-001',
  },
  {
    id: 'task-002',
    name: '林晓-20261206-092210',
    lsh: 'MZ20261205004',
    patientName: '林晓',
    dept: '心病科',
    doctorName: '孙嘉',
    status: 'running',
    triggerType: 'doctor',
    triggerTime: '2026-12-06 09:22:10',
    highCount: 0,
    issueCount: 0,
  },
  {
    id: 'task-003',
    name: '林晓-20261205171004',
    lsh: 'MZ20261205004',
    patientName: '林晓',
    dept: '心病科',
    doctorName: '孙嘉',
    status: 'queued',
    triggerType: 'realtime_batch',
    triggerTime: '2026-12-05 17:10:04',
    highCount: 0,
    issueCount: 0,
  },
  {
    id: 'task-004',
    name: '沈丽华-20261203-150636',
    lsh: 'MZ20261203008',
    patientName: '沈丽华',
    dept: '心病科',
    doctorName: '孙嘉',
    status: 'failed',
    triggerType: 'doctor',
    triggerTime: '2026-12-03 15:06:36',
    highCount: 0,
    issueCount: 0,
    cancelReason: '病历版本已变化：医生在质控期间保存了新版本',
    failureReasonCode: 'version_changed',
  },
  {
    id: 'task-005',
    name: '顾建国-20261205-164011',
    lsh: 'ZY20261205003',
    patientName: '顾建国',
    dept: '脑病科',
    doctorName: '李舒然',
    status: 'done',
    triggerType: 'doctor',
    triggerTime: '2026-12-05 16:40:11',
    score: 95,
    highCount: 1,
    issueCount: 1,
    roundId: 'round-002',
  },
  {
    id: 'task-006',
    name: '门诊夜间批量质控',
    lsh: 'MZ20261204006',
    patientName: '吴佳宁',
    dept: '脾胃病科',
    doctorName: '孙嘉',
    status: 'cancelled',
    triggerType: 'scheduled',
    triggerTime: '2026-12-04 22:00:00',
    highCount: 0,
    issueCount: 0,
    cancelReason: '管理端手动取消',
    cancelReasonCode: 'manual_cancel',
    cancelledAt: '2026-12-04 22:06:18',
  },
  {
    id: 'task-007',
    name: '顾建国-20261206110512',
    lsh: 'ZY20261205003',
    patientName: '顾建国',
    dept: '脑病科',
    doctorName: '李舒然',
    status: 'done',
    triggerType: 'realtime_batch',
    triggerTime: '2026-12-06 11:05:12',
    score: 95,
    highCount: 1,
    issueCount: 1,
  },
  {
    id: 'task-008',
    name: '周明远-20261206105631',
    lsh: 'ZY20261206001',
    patientName: '周明远',
    dept: '心病科',
    doctorName: '李舒然',
    status: 'running',
    triggerType: 'realtime_batch',
    triggerTime: '2026-12-06 10:56:31',
    highCount: 0,
    issueCount: 0,
  },
  {
    id: 'task-009',
    name: '沈丽华-20261206083000',
    lsh: 'MZ20261203008',
    patientName: '沈丽华',
    dept: '心病科',
    doctorName: '孙嘉',
    status: 'failed',
    triggerType: 'realtime_batch',
    triggerTime: '2026-12-06 08:30:00',
    highCount: 0,
    issueCount: 0,
    cancelReason: '模型调用失败：上游服务返回异常',
    failureReasonCode: 'model_error',
  },
  {
    id: 'task-010',
    name: '陈晨-20261205201508',
    lsh: 'MZ20261206025',
    patientName: '陈晨',
    dept: '肺病科',
    doctorName: '孙嘉',
    status: 'cancelled',
    triggerType: 'realtime_batch',
    triggerTime: '2026-12-05 20:15:08',
    highCount: 0,
    issueCount: 0,
    cancelReason: '管理端手动取消',
    cancelReasonCode: 'manual_cancel',
    cancelledAt: '2026-12-05 20:16:02',
  },
  {
    id: 'task-011',
    name: '陈淑芬-20261208-091205',
    lsh: 'ZY20261110720',
    patientName: '陈淑芬',
    dept: '心病科',
    doctorName: '李舒然',
    status: 'queued',
    triggerType: 'doctor',
    triggerTime: '2026-12-08 09:12:05',
    highCount: 0,
    issueCount: 0,
  },
  {
    id: 'task-012',
    name: '吴淑芬-20261208-085830',
    lsh: 'ZY20261110725',
    patientName: '吴淑芬',
    dept: '心病科',
    doctorName: '李舒然',
    status: 'running',
    triggerType: 'doctor',
    triggerTime: '2026-12-08 08:58:30',
    highCount: 0,
    issueCount: 0,
  },
  {
    id: 'task-013',
    name: '高淑芬-20261207-164248',
    lsh: 'ZY20261110730',
    patientName: '高淑芬',
    dept: '心病科',
    doctorName: '李舒然',
    status: 'failed',
    triggerType: 'doctor',
    triggerTime: '2026-12-07 16:42:48',
    highCount: 0,
    issueCount: 0,
    cancelReason: '服务超时：智能质控服务响应超过 10 秒',
    failureReasonCode: 'timeout',
  },
  {
    id: 'task-014',
    name: '赵志明-20261207-143010',
    lsh: 'ZY20261110735',
    patientName: '赵志明',
    dept: '心病科',
    doctorName: '李舒然',
    status: 'cancelled',
    triggerType: 'doctor',
    triggerTime: '2026-12-07 14:30:10',
    highCount: 0,
    issueCount: 0,
    cancelReason: '医生取消质控任务',
    cancelReasonCode: 'manual_cancel',
  },
  {
    id: 'task-015',
    name: '徐慧-20261206-110512',
    lsh: 'MZ20261206002',
    patientName: '徐慧',
    dept: '脾胃病科',
    doctorName: '孙嘉',
    status: 'cancelled',
    triggerType: 'doctor',
    triggerTime: '2026-12-06 11:05:12',
    highCount: 0,
    issueCount: 0,
    cancelReason: '医生取消质控任务',
    cancelReasonCode: 'manual_cancel',
    cancelledAt: '2026-12-06 11:12:40',
  },
]

const seededDoctorTaskLsh = new Set(
  seededQcTasks
    .filter((task) => task.triggerType === 'doctor')
    .map((task) => task.lsh),
)

const demoPendingQcTasks: QcTask[] = rawPatientVisits
  .filter(
    (patient) =>
      !seededDoctorTaskLsh.has(patient.lsh) &&
      (patient.qcStatus === 'failed' ||
        patient.qcStatus === 'queued' ||
        patient.qcStatus === 'running'),
  )
  .map((patient) => {
    const status = patient.qcStatus as 'failed' | 'queued' | 'running'
    const triggerTime = patient.latestQcTime ?? `${patient.visitTime}:00`
    return {
      id: `demo-task-${patient.lsh}`,
      name: `${patient.name}-${triggerTime.replace(/[-: ]/g, '')}`,
      lsh: patient.lsh,
      patientName: patient.name,
      dept: patient.dept,
      doctorName: patient.doctorName,
      status,
      triggerType: 'doctor',
      triggerTime,
      highCount: 0,
      issueCount: 0,
      ...(status === 'failed'
        ? {
            cancelReason: '模型调用失败：上游服务返回异常',
            failureReasonCode: 'model_error' as const,
          }
        : {}),
    } satisfies QcTask
  })

export const qcTasks: QcTask[] = [...seededQcTasks, ...demoPendingQcTasks]

export const rectificationMessages: RectificationMessage[] = [
  {
    id: 'msg-001',
    roundId: 'round-001',
    roundNo: 1,
    lsh: 'ZY20261206001',
    patientName: '周明远',
    note: '请核对现病史起病时间、主诉病程、入院日期、病案首页基本信息、病理诊断及中医证型与治则的一致性。',
    feedbackTime: '2026-12-06 10:42:18',
    sourceTaskId: 'task-001',
    doctorId: 'doctor_li',
    doctorNo: 'D100238',
    doctorName: '李舒然',
    status: '待整改',
    issueIds: [
      'issue-001',
      'issue-002',
      'issue-003',
      'issue-004',
      'issue-005',
      'issue-009',
      'issue-011',
      'issue-012',
      'issue-013',
      'issue-014',
      'issue-015',
    ],
    markedIssueIds: ['issue-001', 'issue-002'],
  },
  {
    id: 'msg-002',
    roundId: 'round-002',
    roundNo: 1,
    lsh: 'ZY20261205003',
    patientName: '顾建国',
    note: '请核对病程记录中检查结果引用及血压记录。',
    feedbackTime: '2026-12-05 16:55:02',
    sourceTaskId: 'task-005',
    doctorId: 'doctor_li',
    doctorNo: 'D100238',
    doctorName: '李舒然',
    status: '已整改待确认',
    doctorSubmitTime: '2026-12-05 18:20:10',
    doctorNote: '已核对检查结果引用，并补充血压变化说明。',
    issueIds: ['issue-006'],
    markedIssueIds: ['issue-006'],
    issueStates: {
      'issue-006': { status: 'fixed', at: '2026-12-05 18:20:10' },
    },
  },
  {
    id: 'msg-003',
    roundId: 'round-003',
    roundNo: 1,
    lsh: 'ZY20261203007',
    patientName: '赵海生',
    note: '已提交整改，等待质控复核。',
    feedbackTime: '2026-12-04 09:12:20',
    doctorId: 'doctor_li',
    doctorNo: 'D100238',
    doctorName: '李舒然',
    status: '确认通过',
    reviewTime: '2026-12-04 10:06:18',
    reviewer: '王敏',
    reviewNote: '整改内容已核对，本轮通过。',
    doctorSubmitTime: '2026-12-04 09:42:16',
    doctorNote: '已补充检查结果引用并核对血压记录。',
    issueIds: ['issue-007'],
    markedIssueIds: ['issue-007'],
    issueStates: {
      'issue-007': { status: 'fixed', at: '2026-12-04 09:42:16' },
    },
  },
  {
    id: 'msg-021',
    roundId: 'round-021',
    roundNo: 1,
    lsh: 'MZ20261206022',
    patientName: '李娜',
    note: '请补充现病史伴随症状，并核对本次处理依据。',
    feedbackTime: '2026-12-06 10:12:08',
    doctorId: 'doctor_sun',
    doctorNo: 'D100315',
    doctorName: '孙嘉',
    status: '待整改',
    issueIds: ['issue-021'],
    markedIssueIds: ['issue-021'],
  },
  {
    id: 'msg-022',
    roundId: 'round-022',
    roundNo: 1,
    lsh: 'MZ20261206023',
    patientName: '张伟',
    note: '请结合本次心电图结果补充复诊处理依据。',
    feedbackTime: '2026-12-06 10:52:14',
    doctorId: 'doctor_sun',
    doctorNo: 'D100315',
    doctorName: '孙嘉',
    status: '已整改待确认',
    doctorSubmitTime: '2026-12-06 12:10:28',
    doctorNote: '已补充心电图结果及处理依据。',
    issueIds: ['issue-022'],
    markedIssueIds: ['issue-022'],
    issueStates: {
      'issue-022': { status: 'fixed', at: '2026-12-06 12:10:28' },
    },
  },
  {
    id: 'msg-023',
    roundId: 'round-023',
    roundNo: 1,
    lsh: 'MZ20261206024',
    patientName: '刘洋',
    note: '请核对中医证型与方药的一致性。',
    feedbackTime: '2026-12-06 12:18:42',
    doctorId: 'doctor_sun',
    doctorNo: 'D100315',
    doctorName: '孙嘉',
    status: '已退回',
    doctorSubmitTime: '2026-12-06 13:02:16',
    doctorNote: '已补充四诊信息及证型判断依据。',
    reviewResult: '退回整改',
    reviewTime: '2026-12-06 14:36:40',
    reviewer: '王敏',
    reviewNote: '四诊信息已补充，但证型与方药的对应关系仍需说明。',
    closedAt: '2026-12-06 14:36:40',
    issueIds: ['issue-023'],
    markedIssueIds: ['issue-023'],
    issueStates: {
      'issue-023': {
        status: 'fixed',
        at: '2026-12-06 13:02:16',
      },
    },
  },
  {
    id: 'msg-024',
    roundId: 'round-024',
    roundNo: 1,
    lsh: 'ZY20261206032',
    patientName: '王强',
    note: '请删除既往住院描述，按本次病情重写病程记录。',
    feedbackTime: '2026-12-06 10:02:36',
    doctorId: 'doctor_li',
    doctorNo: 'D100238',
    doctorName: '李舒然',
    status: '已退回',
    doctorSubmitTime: '2026-12-06 11:18:42',
    doctorNote: '已删除既往住院描述，按本次病情重写病程记录。',
    reviewResult: '退回整改',
    reviewTime: '2026-12-06 13:26:08',
    reviewer: '王敏',
    reviewNote: '病程记录已调整，但现病史仍需补充本次起病时间。',
    issueIds: [
      'issue-024',
      'issue-032-1',
      'issue-032-2',
      'issue-032-3',
      'issue-032-4',
      'issue-032-5',
    ],
    markedIssueIds: ['issue-024', 'issue-032-2'],
    issueStates: {
      'issue-024': { status: 'fixed', at: '2026-12-06 11:18:42' },
    },
  },
  {
    id: 'msg-025',
    roundId: 'round-025',
    roundNo: 1,
    lsh: 'ZY20261206033',
    patientName: '孙丽',
    note: '请核对出院诊断与出院医嘱的对应关系。',
    feedbackTime: '2026-12-06 10:38:20',
    doctorId: 'doctor_li',
    doctorNo: 'D100238',
    doctorName: '李舒然',
    status: '已退回',
    doctorSubmitTime: '2026-12-06 11:42:08',
    doctorNote: '已补充脾胃病饮食和复诊要求。',
    reviewResult: '退回整改',
    reviewTime: '2026-12-06 12:08:32',
    reviewer: '王敏',
    reviewNote: '饮食和复诊要求已补充，请同时核对出院诊断与出院医嘱的对应关系。',
    issueIds: ['issue-025'],
    markedIssueIds: ['issue-025'],
    issueStates: {
      'issue-025': { status: 'fixed', at: '2026-12-06 11:42:08' },
    },
  },
  {
    id: 'msg-026',
    roundId: 'round-026',
    roundNo: 1,
    lsh: 'ZY20261206034',
    patientName: '赵敏',
    note: '请补充肺部感染诊断的影像与炎症指标依据。',
    feedbackTime: '2026-12-06 11:28:52',
    doctorId: 'doctor_li',
    doctorNo: 'D100238',
    doctorName: '李舒然',
    status: '已退回',
    doctorSubmitTime: '2026-12-06 12:46:18',
    doctorNote: '已在检查结果中补充胸部 CT 引用及炎症指标说明。',
    reviewResult: '退回整改',
    reviewTime: '2026-12-06 13:40:12',
    reviewer: '王敏',
    reviewNote: '影像及炎症指标依据仍不完整，请补充并完善抗感染治疗记录。',
    closedAt: '2026-12-06 13:40:12',
    issueIds: ['issue-026'],
    markedIssueIds: ['issue-026'],
    issueStates: {
      'issue-026': {
        status: 'fixed',
        at: '2026-12-06 12:46:18',
      },
    },
  },
  {
    id: 'msg-027',
    roundId: 'round-027',
    roundNo: 1,
    lsh: 'MZ20261206021',
    patientName: '王芳',
    note: '请核对门诊主诉与现病史的病程时间。',
    feedbackTime: '2026-12-06 09:26:18',
    doctorId: 'doctor_sun',
    doctorNo: 'D100315',
    doctorName: '孙嘉',
    status: '确认通过',
    doctorSubmitTime: '2026-12-06 10:08:42',
    doctorNote: '已核对主诉与现病史时间，并统一为 1 月。',
    reviewTime: '2026-12-06 10:32:06',
    reviewer: '王敏',
    reviewNote: '整改内容已核对，本轮通过。',
    issueIds: ['issue-027'],
    markedIssueIds: ['issue-027'],
    issueStates: {
      'issue-027': { status: 'fixed', at: '2026-12-06 10:08:42' },
    },
  },
  {
    id: 'msg-028',
    roundId: 'round-028',
    roundNo: 2,
    lsh: 'ZY20261206032',
    patientName: '王强',
    note: '',
    feedbackTime: '2026-12-06 13:26:08',
    doctorId: 'doctor_li',
    doctorNo: 'D100238',
    doctorName: '李舒然',
    status: '待整改',
    sourceRoundId: 'round-024',
    issueIds: [
      'issue-024',
      'issue-032-1',
      'issue-032-2',
      'issue-032-3',
      'issue-032-4',
      'issue-032-5',
    ],
    markedIssueIds: ['issue-024', 'issue-032-2'],
  },
  {
    id: 'msg-029',
    roundId: 'round-029',
    roundNo: 2,
    lsh: 'ZY20261206033',
    patientName: '孙丽',
    note: '',
    feedbackTime: '2026-12-06 12:08:32',
    doctorId: 'doctor_li',
    doctorNo: 'D100238',
    doctorName: '李舒然',
    status: '已整改待确认',
    doctorSubmitTime: '2026-12-06 14:05:16',
    doctorNote: '已补充脾胃病饮食和复诊要求，并核对出院诊断。',
    sourceRoundId: 'round-025',
    issueIds: ['issue-025'],
    markedIssueIds: ['issue-025'],
    issueStates: {
      'issue-025': { status: 'fixed', at: '2026-12-06 14:05:16' },
    },
  },
  {
    id: 'msg-030',
    roundId: 'round-030',
    roundNo: 2,
    lsh: 'MZ20261206024',
    patientName: '刘洋',
    note: '',
    feedbackTime: '2026-12-06 14:36:40',
    doctorId: 'doctor_sun',
    doctorNo: 'D100315',
    doctorName: '孙嘉',
    status: '已退回',
    doctorSubmitTime: '2026-12-06 15:12:08',
    doctorNote: '已补充四诊信息，并完善证型判断依据。',
    reviewResult: '退回整改',
    reviewTime: '2026-12-06 16:02:30',
    reviewer: '王敏',
    reviewNote: '证型依据已补充，但方药与治则的对应关系仍需说明。',
    sourceRoundId: 'round-023',
    issueIds: ['issue-023'],
    markedIssueIds: ['issue-023'],
    issueStates: {
      'issue-023': { status: 'fixed', at: '2026-12-06 15:12:08' },
    },
  },
  {
    id: 'msg-031',
    roundId: 'round-031',
    roundNo: 3,
    lsh: 'MZ20261206024',
    patientName: '刘洋',
    note: '',
    feedbackTime: '2026-12-06 16:02:30',
    doctorId: 'doctor_sun',
    doctorNo: 'D100315',
    doctorName: '孙嘉',
    status: '待整改',
    sourceRoundId: 'round-030',
    issueIds: ['issue-023'],
    markedIssueIds: ['issue-023'],
  },
  {
    id: 'msg-032',
    roundId: 'round-032',
    roundNo: 2,
    lsh: 'ZY20261206034',
    patientName: '赵敏',
    note: '',
    feedbackTime: '2026-12-06 13:40:12',
    doctorId: 'doctor_li',
    doctorNo: 'D100238',
    doctorName: '李舒然',
    status: '已退回',
    doctorSubmitTime: '2026-12-06 14:22:36',
    doctorNote: '已补充胸部 CT 及炎症指标依据，并完善抗感染治疗记录。',
    reviewResult: '退回整改',
    reviewTime: '2026-12-06 15:18:20',
    reviewer: '王敏',
    reviewNote: '感染依据已补充，但抗感染疗程与复查安排仍需说明。',
    sourceRoundId: 'round-026',
    issueIds: ['issue-026'],
    markedIssueIds: ['issue-026'],
    issueStates: {
      'issue-026': { status: 'fixed', at: '2026-12-06 14:22:36' },
    },
  },
  {
    id: 'msg-033',
    roundId: 'round-033',
    roundNo: 3,
    lsh: 'ZY20261206034',
    patientName: '赵敏',
    note: '',
    feedbackTime: '2026-12-06 15:18:20',
    doctorId: 'doctor_li',
    doctorNo: 'D100238',
    doctorName: '李舒然',
    status: '已整改待确认',
    doctorSubmitTime: '2026-12-06 16:05:48',
    doctorNote: '已补充抗感染疗程及复查安排。',
    sourceRoundId: 'round-032',
    issueIds: ['issue-026'],
    markedIssueIds: ['issue-026'],
    issueStates: {
      'issue-026': { status: 'fixed', at: '2026-12-06 16:05:48' },
    },
  },
  {
    id: 'msg-034',
    roundId: 'round-034',
    roundNo: 1,
    lsh: 'ZY20261206031',
    patientName: '郑国',
    note: '请补充病程记录中最新生命体征及病情变化。',
    feedbackTime: '2026-12-06 09:10:18',
    doctorId: 'doctor_li',
    doctorNo: 'D100238',
    doctorName: '李舒然',
    status: '已退回',
    doctorSubmitTime: '2026-12-06 09:35:12',
    doctorNote: '已补充血压、心率及症状变化记录。',
    reviewResult: '退回整改',
    reviewTime: '2026-12-06 10:12:08',
    reviewer: '王敏',
    reviewNote: '生命体征已补充，但病情变化与处理意见仍需对应说明。',
    closedAt: '2026-12-06 10:12:08',
    issueIds: ['issue-028'],
    markedIssueIds: ['issue-028'],
    issueStates: {
      'issue-028': { status: 'fixed', at: '2026-12-06 09:35:12' },
    },
  },
  {
    id: 'msg-035',
    roundId: 'round-035',
    roundNo: 2,
    lsh: 'ZY20261206031',
    patientName: '郑国',
    note: '',
    feedbackTime: '2026-12-06 10:12:08',
    doctorId: 'doctor_li',
    doctorNo: 'D100238',
    doctorName: '李舒然',
    status: '确认通过',
    doctorSubmitTime: '2026-12-06 10:48:36',
    doctorNote: '已补充病情变化与处理意见的对应说明。',
    reviewTime: '2026-12-06 11:20:16',
    reviewer: '王敏',
    reviewNote: '整改内容已核对，本轮通过。',
    sourceRoundId: 'round-034',
    issueIds: ['issue-028'],
    markedIssueIds: ['issue-028'],
    issueStates: {
      'issue-028': { status: 'fixed', at: '2026-12-06 10:48:36' },
    },
  },
  {
    id: 'msg-036',
    roundId: 'round-036',
    roundNo: 1,
    lsh: 'ZY20261206035',
    patientName: '吴磊',
    note: '请补充住院期间血糖监测结果及出院时血糖水平。',
    feedbackTime: '2026-12-06 12:40:12',
    doctorId: 'doctor_li',
    doctorNo: 'D100238',
    doctorName: '李舒然',
    status: '确认通过',
    doctorSubmitTime: '2026-12-06 13:18:36',
    doctorNote: '已补充空腹及餐后血糖监测结果和出院时血糖水平。',
    reviewTime: '2026-12-06 14:26:08',
    reviewer: '王敏',
    reviewNote: '整改内容已核对，本轮通过。',
    issueIds: ['issue-029'],
    markedIssueIds: ['issue-029'],
    issueStates: {
      'issue-029': { status: 'fixed', at: '2026-12-06 13:18:36' },
    },
  },
  ...createDemoMessages('outpatient', 9),
  ...createDemoMessages('inpatient', 9),
]

function buildRuleFeedbackRecord(spec: {
  id: string
  time: string
  source: RuleFeedbackRecord['source']
  issueId: string
  doctorId: string
  reason: string
  roundNo?: number
  reviewNote?: string
  reviewerId?: string
  reviewedAt?: string
}): RuleFeedbackRecord {
  const issue = qcIssues.find((item) => item.id === spec.issueId)
  const patient = patientVisits.find((item) => item.lsh === issue?.lsh)
  const doctor = users.find((item) => item.id === spec.doctorId)
  const reviewer = users.find((item) => item.id === spec.reviewerId)
  const round =
    spec.roundNo != null
      ? rectificationMessages.find(
          (item) => item.lsh === issue?.lsh && item.roundNo === spec.roundNo,
        )
      : undefined
  return {
    id: spec.id,
    appealId: `appeal-${spec.id}`,
    time: spec.time,
    source: spec.source,
    doctorId: spec.doctorId,
    doctorName: doctor?.name ?? patient?.doctorName ?? '-',
    dept: patient?.dept ?? doctor?.deptName ?? '-',
    lsh: issue?.lsh ?? '-',
    issueId: spec.issueId,
    ruleCode: issue?.ruleCode ?? '-',
    title: issue?.title ?? '-',
    severity:
      ruleSeverityByCode.get(issue?.ruleCode ?? '') ??
      issue?.severity ??
      'review',
    original: issue?.original ?? '-',
    aiExplanation: issue?.aiExplanation ?? '-',
    reason: spec.reason,
    roundId: round?.roundId,
    roundNo: spec.roundNo,
    reviewNote: spec.reviewNote,
    reviewerId: spec.reviewerId,
    reviewer: reviewer?.name,
    reviewedAt: spec.reviewedAt,
    processed: Boolean(spec.reviewNote),
  }
}

const feedbackReasonTemplates = [
  (issue: QcIssue) =>
    `已核对“${issue.title}”对应的原文与病历上下文，认为当前记录已能说明该情况，请复核规则判定。`,
  (issue: QcIssue) =>
    `本条命中涉及“${issue.title}”，医生已在自主质控中补充说明实际记录情况，申请核对规则适用条件。`,
  (issue: QcIssue) =>
    `已对照规则依据和当前文书，认为“${issue.title}”存在上下文差异，建议规则管理人员复核是否误报。`,
]

const feedbackIssueGroups = (() => {
  const groups = new Map<string, QcIssue[]>()
  qcIssues.forEach((issue) => {
    if (!issue.ruleCode || issue.ruleCode === '-') return
    const current = groups.get(issue.ruleCode) ?? []
    current.push(issue)
    groups.set(issue.ruleCode, current)
  })
  return Array.from(groups.values()).sort((a, b) =>
    a[0].lsh.localeCompare(b[0].lsh),
  )
})()

const feedbackSeedIssues = [
  ...feedbackIssueGroups.map((group) => group[0]),
  ...feedbackIssueGroups
    .slice(0, 8)
    .map((group) => group[1])
    .filter((issue): issue is QcIssue => Boolean(issue)),
].slice(0, 30)

const seedRuleFeedbackRecords: RuleFeedbackRecord[] = feedbackSeedIssues.map(
  (issue, index) => {
    const patient = patientVisits.find((item) => item.lsh === issue.lsh)
    const hour = 9 + Math.floor(index / 4)
    const minute = (index * 7) % 60
    const second = (index * 13) % 60
    const processed = index % 4 === 0
    return buildRuleFeedbackRecord({
      id: `rule-feedback-mock-${String(index + 1).padStart(3, '0')}`,
      time: `2026-12-06 ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`,
      source: '自主质控',
      issueId: issue.id,
      doctorId: patient?.doctorId ?? 'doctor_li',
      reason: feedbackReasonTemplates[index % feedbackReasonTemplates.length](issue),
      reviewNote: processed
        ? '已核对病历原文与规则适用条件，纳入规则优化评估。'
        : undefined,
      reviewerId: processed ? 'qc_wang' : undefined,
      reviewedAt: processed
        ? `2026-12-07 09:${String((index * 3) % 60).padStart(2, '0')}:00`
        : undefined,
    })
  },
)

const supplementalFeedbackRules = scoringRules.filter((rule) =>
  /^NEW-(000[1-9]|001[0-6])$/.test(rule.ruleCode),
)
const supplementalRuleFeedbackRecords: RuleFeedbackRecord[] =
  supplementalFeedbackRules.flatMap((rule, ruleIndex) => {
    const sameTypePatients = patientVisits.filter(
      (patient) =>
        patient.archiveStatus !== 'archived' &&
        patient.visitType ===
          (rule.recordType === '住院病历' ? 'inpatient' : 'outpatient'),
    )
    if (sameTypePatients.length === 0) return []
    const count = 1 + (ruleIndex % 2)
    return Array.from({ length: count }, (_, copyIndex) => {
      const patient =
        sameTypePatients[
          (ruleIndex * 3 + copyIndex * 7) % sameTypePatients.length
        ]
      const processed = copyIndex === 1 && ruleIndex % 4 === 0
      return {
        id: `rule-feedback-mock-top-${rule.ruleCode}-${copyIndex + 1}`,
        appealId: `appeal-top-${rule.ruleCode}-${copyIndex + 1}`,
        time: `2026-12-14 ${String(9 + Math.floor(ruleIndex / 4)).padStart(
          2,
          '0',
        )}:${String((ruleIndex * 11 + copyIndex * 17) % 60).padStart(
          2,
          '0',
        )}:00`,
        source: '自主质控' as const,
        doctorId: patient.doctorId,
        doctorName: patient.doctorName,
        dept: patient.dept,
        lsh: patient.lsh,
        issueId: `rule-feedback-history-${rule.ruleCode}-${copyIndex + 1}`,
        ruleCode: rule.ruleCode,
        title: rule.dimension,
        severity:
          ruleSeverityByCode.get(rule.ruleCode) ??
          inferRuleSeverity(rule.dimension) ??
          'review',
        original: `质控时原文已由医生核对，反馈规则“${rule.dimension}”的判定口径。`,
        aiExplanation: `系统按规则“${rule.dimension}”命中当前病历，医生对规则适用条件提出反馈。`,
        reason:
          '已核对当前病历原文与规则适用条件，认为本条判定与实际情况存在差异，请复核规则口径。',
        processed,
      }
    })
  })

export const ruleFeedbackRecords: RuleFeedbackRecord[] = [
  ...seedRuleFeedbackRecords,
  ...supplementalRuleFeedbackRecords,
]

export const templates: TemplateItem[] = [
  {
    id: 'tpl-001',
    name: '住院入院记录模板',
    module: '入院文书',
    scope: '全院',
    createdAt: '2026-11-12 09:00',
    fields: [
      { key: 'chief_complaint', label: '主诉', value: '', multiline: true, required: true },
      { key: 'present_illness', label: '现病史', value: '', multiline: true, required: true },
      { key: 'past_history', label: '既往史', value: '', multiline: true },
      { key: 'allergy_history', label: '过敏史', value: '', multiline: false },
      { key: 'tcm_four_diagnosis', label: '中医四诊', value: '', multiline: true },
      { key: 'tcm_diagnosis', label: '中医诊断', value: '', multiline: false },
      { key: 'tcm_syndrome', label: '证型', value: '', multiline: false },
      { key: 'treatment_principle', label: '治则治法', value: '', multiline: true },
    ],
  },
  {
    id: 'tpl-002',
    name: '首次病程记录模板',
    module: '病程记录',
    scope: '全院',
    createdAt: '2026-11-12 09:00',
    fields: [
      { key: 'case_summary', label: '病例特点', value: '', multiline: true, required: true },
      { key: 'initial_diagnosis', label: '初步诊断', value: '', multiline: true, required: true },
      { key: 'treatment_plan', label: '诊疗计划', value: '', multiline: true, required: true },
    ],
  },
  {
    id: 'tpl-003',
    name: '日常病程记录模板',
    module: '病程记录',
    scope: '科室',
    createdAt: '2026-11-20 14:30',
    fields: [
      { key: 'condition_change', label: '病情变化', value: '', multiline: true, required: true },
      { key: 'lab_review', label: '检查结果', value: '', multiline: true },
      { key: 'plan', label: '处理计划', value: '', multiline: true, required: true },
    ],
  },
  {
    id: 'tpl-004',
    name: '出院记录模板',
    module: '出院文书',
    scope: '全院',
    createdAt: '2026-11-25 10:10',
    fields: [
      { key: 'admission_diagnosis', label: '入院诊断', value: '', multiline: true, required: true },
      { key: 'course_summary', label: '诊疗经过', value: '', multiline: true, required: true },
      { key: 'discharge_advice', label: '出院医嘱', value: '', multiline: true, required: true },
    ],
  },
]

export const rules: QcRule[] = scoringRules.map((rule) => ({
  ...rule,
  severity:
    rule.severity ??
    inferRuleSeverity(rule.dimension) ??
    'review',
}))

export const scheduledTasks: ScheduledTask[] = [
  {
    id: 'schedule-001',
    name: '住院病历每日智能质控',
    type: '住院质控',
    repeat: 'daily',
    time: '09:00',
    validityMode: 'long_term',
    scope: {
      deptNames: [],
      doctorNames: [],
      qcRange: 'unqc',
    },
    enabled: true,
    createdAt: '2026-11-20 09:00:00',
    updatedAt: '2026-12-06 09:00:00',
  },
  {
    id: 'schedule-002',
    name: '门诊病历每周智能质控',
    type: '门诊质控',
    repeat: 'weekly',
    weekDays: [3, 7],
    time: '18:00',
    validityMode: 'long_term',
    scope: {
      deptNames: ['脾胃病科', '心病科'],
      doctorNames: [],
      qcRange: 'unqc',
    },
    enabled: true,
    createdAt: '2026-11-22 18:00:00',
    updatedAt: '2026-12-06 18:00:00',
  },
  {
    id: 'schedule-003',
    name: '住院病历月度智能质控',
    type: '住院质控',
    repeat: 'monthly',
    monthDay: 1,
    monthDays: [1, 15],
    time: '08:30',
    validityMode: 'date_range',
    startDate: '2026-11-01',
    endDate: '2027-12-31',
    scope: {
      deptNames: ['心病科', '肺病科', '内分泌科'],
      doctorNames: [],
      qcRange: 'unqc',
    },
    enabled: false,
    createdAt: '2026-10-28 10:20:00',
    updatedAt: '2026-12-01 08:30:00',
  },
]

export const scheduledRuns: ScheduledRun[] = [
  {
    id: 'scheduled-run-001',
    scheduleId: 'schedule-001',
    scheduleName: '住院病历每日智能质控',
    runName: '住院质控批次 · 2026-12-09 09:00',
    qcType: '住院质控',
    scheduledAt: '2026-12-09 09:00',
    startedAt: '2026-12-09 09:00:02',
    finishedAt: '2026-12-09 09:01:14',
    status: 'partial_failed',
    totalCount: 4,
    successCount: 3,
    failedCount: 1,
    scopeSummary:
      '自动质控范围：仅纳入医生已在 HIS 提交、尚未确认通过、未进入整改或待确认状态、当前未质控，且没有排队中或质控中任务的病历。',
    records: [
      {
        id: 'scheduled-record-001',
        lsh: 'ZY20261206001',
        patientName: '周明远',
        dept: '心病科',
        doctorName: '李舒然',
        status: 'done',
        score: 93.5,
        highCount: 2,
        issueCount: 11,
      },
      {
        id: 'scheduled-record-002',
        lsh: 'ZY20261205003',
        patientName: '顾建国',
        dept: '脑病科',
        doctorName: '李舒然',
        status: 'done',
        score: 95,
        highCount: 1,
        issueCount: 1,
      },
      {
        id: 'scheduled-record-003',
        lsh: 'ZY20261204005',
        patientName: '陈志强',
        dept: '肺病科',
        doctorName: '李舒然',
        status: 'done',
        score: 94,
        highCount: 0,
        issueCount: 1,
      },
      {
        id: 'scheduled-record-004',
        lsh: 'ZY20261203007',
        patientName: '赵海生',
        dept: '内分泌科',
        doctorName: '李舒然',
        status: 'failed',
        highCount: 0,
        issueCount: 0,
        cancelReason: '模型调用失败：上游服务返回异常',
        failureReasonCode: 'model_error',
      },
    ],
  },
  {
    id: 'scheduled-run-002',
    scheduleId: 'schedule-002',
    scheduleName: '门诊病历每周智能质控',
    runName: '门诊质控批次 · 2026-12-06 18:00',
    qcType: '门诊质控',
    scheduledAt: '2026-12-06 18:00',
    startedAt: '2026-12-06 18:00:01',
    finishedAt: '2026-12-06 18:00:43',
    status: 'success',
    totalCount: 3,
    successCount: 3,
    failedCount: 0,
    scopeSummary:
      '自动质控范围：仅纳入医生已在 HIS 提交、尚未确认通过、未进入整改或待确认状态、当前未质控，且没有排队中或质控中任务的病历。',
    records: [
      {
        id: 'scheduled-record-005',
        lsh: 'MZ20261206022',
        patientName: '李娜',
        dept: '脾胃病科',
        doctorName: '孙嘉',
        status: 'done',
        score: 84,
        highCount: 1,
        issueCount: 1,
      },
      {
        id: 'scheduled-record-006',
        lsh: 'MZ20261206021',
        patientName: '王芳',
        dept: '脾胃病科',
        doctorName: '孙嘉',
        status: 'done',
        score: 97,
        highCount: 0,
        issueCount: 1,
      },
      {
        id: 'scheduled-record-007',
        lsh: 'MZ20261205004',
        patientName: '林晓',
        dept: '心病科',
        doctorName: '孙嘉',
        status: 'done',
        score: 92,
        highCount: 1,
        issueCount: 2,
      },
    ],
  },
  {
    id: 'scheduled-run-003',
    scheduleId: 'schedule-001',
    scheduleName: '住院病历每日智能质控',
    runName: '住院质控批次 · 2026-12-07 09:00',
    qcType: '住院质控',
    scheduledAt: '2026-12-07 09:00',
    startedAt: '2026-12-07 09:00:01',
    finishedAt: '2026-12-07 09:00:52',
    status: 'running',
    totalCount: 2,
    successCount: 1,
    failedCount: 0,
    scopeSummary:
      '自动质控范围：仅纳入医生已在 HIS 提交、尚未确认通过、未进入整改或待确认状态、当前未质控，且没有排队中或质控中任务的病历。',
    records: [
      {
        id: 'scheduled-record-008',
        lsh: 'ZY20261206031',
        patientName: '郑国',
        dept: '心病科',
        doctorName: '李舒然',
        status: 'done',
        score: 86,
        highCount: 1,
        issueCount: 1,
      },
      {
        id: 'scheduled-record-009',
        lsh: 'ZY20261206032',
        patientName: '王强',
        dept: '脑病科',
        doctorName: '李舒然',
        status: 'running',
        highCount: 0,
        issueCount: 0,
      },
    ],
  },
  {
    id: 'scheduled-run-004',
    scheduleId: 'schedule-002',
    scheduleName: '门诊病历每周智能质控',
    runName: '门诊质控批次 · 2026-12-02 18:00',
    qcType: '门诊质控',
    scheduledAt: '2026-12-02 18:00',
    startedAt: '2026-12-02 18:00:02',
    finishedAt: '2026-12-02 18:00:11',
    status: 'failed',
    totalCount: 3,
    successCount: 0,
    failedCount: 3,
    scopeSummary:
      '自动质控范围：仅纳入医生已在 HIS 提交、尚未确认通过、未进入整改或待确认状态、当前未质控，且没有排队中或质控中任务的病历。',
    records: [
      {
        id: 'scheduled-record-010',
        lsh: 'MZ20261206021',
        patientName: '王芳',
        dept: '脾胃病科',
        doctorName: '孙嘉',
        status: 'failed',
        highCount: 0,
        issueCount: 0,
        cancelReason: '病历数据未同步：院方视图返回为空',
        failureReasonCode: 'data_unsynced',
      },
      {
        id: 'scheduled-record-011',
        lsh: 'MZ20261206022',
        patientName: '李娜',
        dept: '脾胃病科',
        doctorName: '孙嘉',
        status: 'failed',
        highCount: 0,
        issueCount: 0,
        cancelReason: '病历数据未同步：院方视图返回为空',
        failureReasonCode: 'data_unsynced',
      },
      {
        id: 'scheduled-record-012',
        lsh: 'MZ20261206023',
        patientName: '张伟',
        dept: '心病科',
        doctorName: '孙嘉',
        status: 'failed',
        highCount: 0,
        issueCount: 0,
        cancelReason: '病历数据未同步：院方视图返回为空',
        failureReasonCode: 'data_unsynced',
      },
    ],
  },
  {
    id: 'scheduled-run-005',
    scheduleId: 'schedule-001',
    scheduleName: '住院病历每日智能质控',
    runName: '住院质控批次 · 2026-12-08 09:00',
    qcType: '住院质控',
    scheduledAt: '2026-12-08 09:00',
    startedAt: '',
    status: 'queued',
    totalCount: 5,
    successCount: 0,
    failedCount: 0,
    scopeSummary:
      '自动质控范围：仅纳入医生已在 HIS 提交、尚未确认通过、未进入整改或待确认状态、当前未质控，且没有排队中或质控中任务的病历。',
    records: [
      {
        id: 'scheduled-record-013',
        lsh: 'ZY20261206036',
        patientName: '周岚',
        dept: '心病科',
        doctorName: '李舒然',
        status: 'queued',
        highCount: 0,
        issueCount: 0,
      },
      {
        id: 'scheduled-record-014',
        lsh: 'ZY20261201011',
        patientName: '韩立新',
        dept: '肺病科',
        doctorName: '李舒然',
        status: 'queued',
        highCount: 0,
        issueCount: 0,
      },
      {
        id: 'scheduled-record-015',
        lsh: 'ZY20261206033',
        patientName: '孙丽',
        dept: '脾胃病科',
        doctorName: '李舒然',
        status: 'queued',
        highCount: 0,
        issueCount: 0,
      },
      {
        id: 'scheduled-record-016',
        lsh: 'ZY20261206032',
        patientName: '王强',
        dept: '脑病科',
        doctorName: '李舒然',
        status: 'queued',
        highCount: 0,
        issueCount: 0,
      },
      {
        id: 'scheduled-record-017',
        lsh: 'ZY20261203007',
        patientName: '赵海生',
        dept: '内分泌科',
        doctorName: '李舒然',
        status: 'queued',
        highCount: 0,
        issueCount: 0,
      },
    ],
  },
  {
    id: 'scheduled-run-006',
    scheduleId: 'schedule-003',
    scheduleName: '住院病历月度智能质控',
    runName: '住院质控批次 · 2026-12-01 08:30',
    qcType: '住院质控',
    scheduledAt: '2026-12-01 08:30',
    startedAt: '2026-12-01 08:30:01',
    finishedAt: '2026-12-01 08:30:08',
    status: 'cancelled',
    totalCount: 3,
    successCount: 2,
    failedCount: 0,
    scopeSummary:
      '自动质控范围：仅纳入医生已在 HIS 提交、尚未确认通过、未进入整改或待确认状态、当前未质控，且没有排队中或质控中任务的病历。',
    records: [
      {
        id: 'scheduled-record-018',
        lsh: 'ZY20261203007',
        patientName: '赵海生',
        dept: '内分泌科',
        doctorName: '李舒然',
        status: 'done',
        score: 82,
        highCount: 1,
        issueCount: 3,
      },
      {
        id: 'scheduled-record-019',
        lsh: 'ZY20261204005',
        patientName: '陈志强',
        dept: '肺病科',
        doctorName: '李舒然',
        status: 'done',
        score: 88,
        highCount: 3,
        issueCount: 4,
      },
      {
        id: 'scheduled-record-020',
        lsh: 'ZY20261205003',
        patientName: '顾建国',
        dept: '脑病科',
        doctorName: '李舒然',
        status: 'cancelled',
        highCount: 0,
        issueCount: 0,
        cancelReason: '管理员手动取消',
        cancelReasonCode: 'manual_cancel',
        cancelledAt: '2026-12-01 08:30:08',
      },
    ],
  },
]

export const overviewData: OverviewData = {
  outpatient: { reviewed: 128, high: 9, avgScore: 91.4, rectifying: 7, archived: 96 },
  inpatient: { reviewed: 86, high: 14, avgScore: 88.7, rectifying: 11, archived: 52 },
  trend: [
    { date: '12-01', issues: 28, high: 4 },
    { date: '12-02', issues: 33, high: 6 },
    { date: '12-03', issues: 26, high: 3 },
    { date: '12-04', issues: 41, high: 8 },
    { date: '12-05', issues: 35, high: 5 },
    { date: '12-06', issues: 22, high: 4 },
  ],
  topRules: [
    { name: '现病史缺起病时间', count: 18 },
    { name: '中医证型与治则不一致', count: 15 },
    { name: '主诉与现病史不一致', count: 12 },
    { name: '病程复制内容日期未更新', count: 9 },
    { name: '出院诊断与诊疗经过不一致', count: 8 },
    { name: '中医方药与治则不一致', count: 7 },
    { name: '中医四诊与证型不一致', count: 6 },
    { name: '出院记录诊疗经过不完整', count: 5 },
    { name: '过敏史记录缺失', count: 4 },
    { name: '签名时间异常', count: 3 },
  ],
  issueTypes: [
    { name: '关键错误', count: 21 },
    { name: '复制异常', count: 14 },
    { name: '逻辑一致性', count: 18 },
    { name: '中医辨证与用药核查', count: 12 },
  ],
  departments: [
    { dept: '心病科', reviewed: 32, issues: 18, high: 4, score: 91.2 },
    { dept: '脑病科', reviewed: 24, issues: 15, high: 3, score: 89.6 },
    { dept: '脾胃病科', reviewed: 21, issues: 12, high: 2, score: 92.1 },
    { dept: '肺病科', reviewed: 19, issues: 11, high: 2, score: 88.4 },
    { dept: '内分泌科', reviewed: 18, issues: 9, high: 1, score: 93.0 },
  ],
}

const defaultDepartmentSeeds = [
  { deptCode: 'D-CARD', name: '心病科' },
  { deptCode: 'D-NEU', name: '脑病科' },
  { deptCode: 'D-GI', name: '脾胃病科' },
  { deptCode: 'D-RESP', name: '肺病科' },
  { deptCode: 'D-ENDO', name: '内分泌科' },
  { deptCode: 'D-OUT', name: '门诊部' },
  { deptCode: 'D-QC', name: '质控办' },
  { deptCode: 'D-MRR', name: '病案室' },
  { deptCode: 'D-IT', name: '信息科' },
] as const

const departmentSeedByCode = new Map<string, (typeof defaultDepartmentSeeds)[number]>(
  defaultDepartmentSeeds.map((department) => [department.deptCode, department]),
)
const departmentSeedByName = new Map<string, (typeof defaultDepartmentSeeds)[number]>(
  defaultDepartmentSeeds.map((department) => [department.name, department]),
)

const extraSystemUserSeeds: Array<
  [string, string, string, SystemUserRow['roles'], SystemUserRow['status']]
> = [
  ['D100512', '韩梅', '心病科', '住院医师', '启用'],
  ['D100518', '陈思', '内分泌科', '门诊接诊医师', '启用'],
  ['D100526', '高远', '心病科', '住院医师', '启用'],
  ['D100531', '顾海', '脑病科', '住院医师', '启用'],
  ['D100537', '林晓雯', '肺病科', '住院医师', '启用'],
  ['D100542', '赵敏', '内分泌科', '门诊接诊医师', '启用'],
  ['D100548', '周敏', '脾胃病科', '住院医师', '启用'],
  ['D100553', '周文', '脾胃病科', '门诊接诊医师', '启用'],
  ['D100559', '孙嘉', '肺病科', '住院医师', '启用'],
  ['D100564', '徐静', '肺病科', '门诊接诊医师', '启用'],
  ['Q200121', '许倩', '质控办', '质控主任', '启用'],
  ['M300027', '郑洁', '病案室', '病历质检员', '启用'],
  ['M300033', '何平', '病案室', '病历质检员', '启用'],
  ['A900023', '罗静', '信息科', '系统管理员', '启用'],
  ['D100571', '曹颖', '心病科', '住院医师', '停用'],
  ['D100578', '唐宇', '脑病科', '住院医师', '启用'],
  ['D100584', '马宁', '内分泌科', '门诊接诊医师', '启用'],
  ['D100591', '沈佳', '脾胃病科', '门诊接诊医师', '启用'],
]

export const systemUsers: SystemUserRow[] = [
  ...users.map((user) => {
    const department = departmentSeedByCode.get(user.deptCode)
    return {
      id: user.id,
      userNo: user.account,
      name: user.name,
      deptCode: user.deptCode,
      dept: department?.name ?? user.deptName,
      roles: user.roleName,
      status: (user.status === 'active' ? '启用' : '停用') as SystemUserRow['status'],
    }
  }),
  ...extraSystemUserSeeds.map(([userNo, name, dept, roles, status], index) => {
    const department = departmentSeedByName.get(dept)
    return {
      id: `system-user-${index + 1}`,
      userNo,
      name,
      deptCode: department?.deptCode ?? '',
      dept: department?.name ?? '未匹配组织',
      roles,
      status,
    }
  }),
]

export const auditLogs: AuditLogRow[] = [
  {
    id: 'log-001',
    time: '2026-12-06 10:28:16',
    operator: '李舒然',
    role: '住院医师',
    module: '智能质控',
    action: '发起质控',
    object: 'ZY20261206001',
    result: '成功',
    ip: '10.12.8.31',
  },
  {
    id: 'log-002',
    time: '2026-12-06 10:42:18',
    operator: '王敏',
    role: '质控主任',
    module: '整改',
    action: '打回整改',
    object: 'round-001',
    result: '成功',
    ip: '10.12.8.19',
  },
  {
    id: 'log-003',
    time: '2026-12-06 09:14:07',
    operator: '周远',
    role: '病历质检员',
    module: '住院质控',
    action: '发起批量质控',
    object: '2026-12-06 住院批次',
    result: '成功',
    ip: '10.12.8.12',
  },
  {
    id: 'log-004',
    time: '2026-12-06 08:55:20',
    operator: '陈立',
    role: '系统管理员',
    module: '用户管理',
    action: '绑定角色',
    object: 'doctor_li',
    result: '成功',
    ip: '10.12.8.7',
  },
]

export const loginLogs: LoginLogRow[] = [
  {
    id: 'login-001',
    time: '2026-12-06 08:01:12',
    account: 'D100238',
    name: '李舒然',
    channel: '医院SSO',
    result: '成功',
    ip: '10.12.8.31',
  },
  {
    id: 'login-002',
    time: '2026-12-06 08:10:35',
    account: 'Q200117',
    name: '王敏',
    channel: '医院SSO',
    result: '成功',
    ip: '10.12.8.19',
  },
  {
    id: 'login-003',
    time: '2026-12-06 08:22:41',
    account: 'M300021',
    name: '周远',
    channel: '医院SSO',
    result: '成功',
    ip: '10.12.8.12',
  },
  {
    id: 'login-004',
    time: '2026-12-06 07:58:03',
    account: 'N000001',
    name: '赵宁',
    channel: 'HIS嵌入',
    result: '拒绝',
    ip: '10.12.8.44',
  },
]

export const roleRows: RoleRow[] = [
  {
    code: 'doctor_inpatient',
    roleNo: 'R01',
    name: '住院医师',
    scope: '医生工作台',
    description: '查看本人住院患者，负责病历书写、主动质控、整改与提交签名。',
    userCount: 196,
    status: '启用',
  },
  {
    code: 'doctor_outpatient',
    roleNo: 'R02',
    name: '门诊接诊医师',
    scope: '医生工作台',
    description: '查看本人门诊患者，负责病历书写、主动质控、整改与提交签名。',
    userCount: 72,
    status: '启用',
  },
  {
    code: 'qc_director',
    roleNo: 'R03',
    name: '质控主任',
    scope: '质控管理工作台',
    description: '负责质控总览、门诊/住院质控、定时批量质控、规则配置和系统管理。',
    userCount: 12,
    status: '启用',
  },
  {
    code: 'medical_record_qc',
    roleNo: 'R04',
    name: '病历质检员',
    scope: '质控管理工作台',
    description: '负责门诊/住院质控处理和定时批量质控任务，不访问总览、规则与系统管理。',
    userCount: 6,
    status: '启用',
  },
  {
    code: 'system_admin',
    roleNo: 'R05',
    name: '系统管理员',
    scope: '质控管理工作台',
    description: '维护院方同步用户的角色分配、启停状态和角色菜单/操作权限。',
    userCount: 3,
    status: '启用',
  },
]

export const ROLE_OVERRIDE_KEY = 'qc_mock_roles_v1'
export const SYSTEM_USER_OVERRIDE_KEY = 'qc_mock_system_user_overrides_v1'

export type SystemUserOverride = Partial<Pick<SystemUserRow, 'roles' | 'status'>>

const LEGACY_ROLE_NAME_MIGRATION: Record<string, string> = {
  '科室·住院医师': '住院医师',
  '科室·门诊接诊医师': '门诊接诊医师',
  '质控办·主任': '质控主任',
  '病案室·病历质检员': '病历质检员',
  '信息科·系统管理员': '系统管理员',
}

function normalizeLegacyRoleName(name: string) {
  return LEGACY_ROLE_NAME_MIGRATION[name] ?? name
}

export function getConfiguredRoleRows(): RoleRow[] {
  try {
    const stored = JSON.parse(
      localStorage.getItem(ROLE_OVERRIDE_KEY) ?? 'null',
    ) as RoleRow[] | null
    if (Array.isArray(stored) && stored.length > 0) {
      return stored.map((role) => ({
        ...role,
        name: normalizeLegacyRoleName(role.name),
      }))
    }
  } catch {
    // Fall through to the seeded role list.
  }
  return roleRows
}

export function readSystemUserOverrides(): Record<string, SystemUserOverride> {
  try {
    const stored = JSON.parse(
      localStorage.getItem(SYSTEM_USER_OVERRIDE_KEY) ?? '{}',
    ) as Record<string, SystemUserOverride>
    return Object.fromEntries(
      Object.entries(stored).map(([userId, override]) => [
        userId,
        override.roles
          ? { ...override, roles: normalizeLegacyRoleName(override.roles) }
          : override,
      ]),
    )
  } catch {
    return {}
  }
}

export function resolveAuthUser(user: User): User {
  const override = readSystemUserOverrides()[user.id]
  if (!override) return user
  const roleName = override.roles ?? user.roleName
  const role = getConfiguredRoleRows().find((item) => item.name === roleName)
  return {
    ...user,
    roleName,
    roleCode: role?.code ?? user.roleCode,
    status: override.status === '停用' ? 'disabled' : user.status,
  }
}

export function getRoleStatus(roleCode: RoleCode): RoleRow['status'] {
  try {
    const stored = JSON.parse(
      localStorage.getItem(ROLE_OVERRIDE_KEY) ?? 'null',
    ) as RoleRow[] | null
    const savedRole = Array.isArray(stored)
      ? stored.find((role) => role.code === roleCode)
      : undefined
    if (savedRole?.status) return savedRole.status
  } catch {
    // Fall back to the seeded role list when local overrides are unavailable.
  }
  return roleRows.find((role) => role.code === roleCode)?.status ?? '停用'
}

export const menuPermissionRows: MenuPermissionRow[] = [
  {
    id: 'perm-doctor',
    workbench: 'doctor',
    module: '医生工作台',
    menu: '环节质控',
    path: '/doctor/patients',
    viewKey: 'doctor.patients.view',
    operateKey: 'doctor.record.edit',
    operateKeys: [
      'doctor.record.view',
      'doctor.record.edit',
      'doctor.qc.run',
      'doctor.messages.view',
      'doctor.messages.operate',
    ],
    roles: { doctor_inpatient: 'operate', doctor_outpatient: 'operate' },
  },
  {
    id: 'perm-overview',
    workbench: 'management',
    module: '质控管理工作台',
    menu: '质控总览',
    path: '/qc/overview',
    viewKey: 'qc.overview.view',
    operateKey: 'qc.overview.operate',
    roles: { qc_director: 'operate', system_admin: 'view' },
  },
  {
    id: 'perm-outpatient',
    workbench: 'management',
    module: '质控管理工作台',
    menu: '门诊质控处理',
    path: '/qc/outpatient',
    viewKey: 'qc.outpatient.view',
    operateKey: 'qc.outpatient.operate',
    roles: { qc_director: 'operate', medical_record_qc: 'operate', system_admin: 'view' },
  },
  {
    id: 'perm-inpatient',
    workbench: 'management',
    module: '质控管理工作台',
    menu: '住院质控处理',
    path: '/qc/inpatient',
    viewKey: 'qc.inpatient.view',
    operateKey: 'qc.inpatient.operate',
    roles: { qc_director: 'operate', medical_record_qc: 'operate', system_admin: 'view' },
  },
  {
    id: 'perm-scheduled',
    workbench: 'management',
    module: '质控管理工作台',
    menu: '定时批量质控',
    path: '/qc/scheduled-tasks',
    viewKey: 'qc.scheduled.view',
    operateKey: 'qc.scheduled.operate',
    roles: { qc_director: 'operate', medical_record_qc: 'operate', system_admin: 'view' },
  },
  {
    id: 'perm-rules',
    workbench: 'management',
    module: '质控管理工作台',
    menu: '质控规则管理',
    path: '/qc/rules',
    viewKey: 'qc.rules.view',
    operateKey: 'qc.rules.operate',
    roles: { qc_director: 'operate', system_admin: 'view' },
  },
  {
    id: 'perm-system',
    workbench: 'management',
    module: '质控管理工作台',
    menu: '系统管理',
    path: '/qc/system/users',
    viewKey: 'system.view',
    operateKey: 'system.edit',
    roles: { qc_director: 'operate', system_admin: 'operate' },
  },
]

export const dictionaryItems: DictionaryItem[] = [
  { id: 'dict-001', category: '文书模块', code: 'admission', label: '入院记录', sort: 10, enabled: true },
  { id: 'dict-002', category: '文书模块', code: 'first_course', label: '首次病程记录', sort: 20, enabled: true },
  { id: 'dict-003', category: '文书模块', code: 'daily_course', label: '日常病程记录', sort: 30, enabled: true },
  { id: 'dict-004', category: '文书模块', code: 'discharge', label: '出院记录', sort: 40, enabled: true },
  { id: 'dict-005', category: '问题等级', code: 'high', label: '高危', sort: 10, enabled: true },
  { id: 'dict-006', category: '问题等级', code: 'review', label: '需复核', sort: 20, enabled: true },
  { id: 'dict-007', category: '修改方式', code: 'one_click', label: '可一键修改', sort: 10, enabled: true },
  { id: 'dict-008', category: '修改方式', code: 'suggest', label: '仅建议', sort: 20, enabled: true },
  { id: 'dict-009', category: '修改方式', code: 'readonly', label: '不可修改', sort: 30, enabled: true },
  { id: 'dict-010', category: '整改状态', code: 'todo', label: '待整改', sort: 10, enabled: true },
  { id: 'dict-011', category: '整改状态', code: 'review', label: '已整改待确认', sort: 20, enabled: true },
  { id: 'dict-012', category: '整改状态', code: 'pass', label: '确认通过', sort: 30, enabled: true },
]

export const fieldControls: FieldControlRow[] = [
  {
    id: 'field-001',
    module: '入院记录',
    field: '主诉',
    source: '医生书写',
    visible: true,
    editable: true,
    required: true,
  },
  {
    id: 'field-002',
    module: '入院记录',
    field: '现病史',
    source: '医生书写',
    visible: true,
    editable: true,
    required: true,
  },
  {
    id: 'field-003',
    module: '入院记录',
    field: '既往史',
    source: '历史资料',
    visible: true,
    editable: true,
    required: false,
  },
  {
    id: 'field-004',
    module: '入院记录',
    field: '中医四诊',
    source: '医生书写',
    visible: true,
    editable: true,
    required: true,
  },
  {
    id: 'field-005',
    module: '入院记录',
    field: '中医诊断',
    source: '医生书写',
    visible: true,
    editable: true,
    required: true,
  },
  {
    id: 'field-006',
    module: '日常病程记录',
    field: '检查结果',
    source: '检查',
    visible: true,
    editable: true,
    required: false,
  },
  {
    id: 'field-007',
    module: '病案首页',
    field: '主要诊断',
    source: '病案首页',
    visible: true,
    editable: false,
    required: true,
  },
  {
    id: 'field-008',
    module: '住院检验',
    field: '检验结果',
    source: '检验',
    visible: true,
    editable: false,
    required: false,
  },
]

export function buildSession(user: User, channel: AuthSession['channel']): AuthSession {
  const roleCode = user.roleCode
  if (!roleCode || user.status !== 'active') {
    throw new Error('NO_ROLE')
  }
  if (getRoleStatus(roleCode) === '停用') {
    throw new Error('ROLE_DISABLED')
  }
  const permissions = getRolePermissions(roleCode)
  const menus =
    roleCode === 'doctor_inpatient' || roleCode === 'doctor_outpatient'
      ? doctorMenus
      : managementMenus.filter((menu) => permissions.includes(menu.permission))
  const now = new Date()
  const expiresAt = new Date(now.getTime() + 8 * 60 * 60 * 1000)
  return {
    sessionId: `sess-${user.id}-${now.getTime()}`,
    token: `mock-token-${user.id}-${now.getTime()}`,
    user,
    permissions,
    menus,
    workbench: user.workbench!,
    channel,
    issuedAt: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
    lastActiveAt: now.toISOString(),
  }
}
