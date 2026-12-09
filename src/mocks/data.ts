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
  OrgCampusRow,
  OrgDepartmentRow,
  OrganizationSourceMode,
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
import ruleCatalog from './ruleCatalog.json'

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
    roleName: '无业务角色',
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
    label: '患者列表',
    path: '/doctor/patients',
    permission: 'doctor.patients.view',
    icon: 'users',
  },
  {
    key: 'doctor-messages',
    label: '整改与反馈',
    path: '/doctor/messages',
    permission: 'doctor.messages.view',
    icon: 'message',
  },
  {
    key: 'doctor-tasks',
    label: '质控任务',
    path: '/doctor/tasks',
    permission: 'doctor.tasks.view',
    icon: 'activity',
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
    key: 'qc-tasks',
    label: '自主质控任务',
    path: '/qc/tasks',
    permission: 'qc.tasks.view',
    icon: 'tasks',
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
    score: 90,
    highCount: 2,
    reviewCount: 0,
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
    processStatus: '已处理待整改',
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
    archiveStatus: 'pending',
    qcStatus: 'done',
    processStatus: '已整改待复核',
    score: 82,
    highCount: 1,
    reviewCount: 2,
    latestQcTime: '2026-12-03 09:45:12',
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
    archiveStatus: 'pending',
    qcStatus: 'done',
    processStatus: '待处理',
    score: 88,
    highCount: 1,
    reviewCount: 1,
    latestQcTime: '2026-12-06 09:18:22',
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
    processStatus: '已处理待整改',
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
    processStatus: '已整改待复核',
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
    processStatus: '已申诉待复核',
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
    archiveStatus: 'pending',
    qcStatus: 'done',
    processStatus: '待处理',
    score: 86,
    highCount: 1,
    reviewCount: 1,
    latestQcTime: '2026-12-06 09:10:18',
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
    processStatus: '已处理待整改',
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
    processStatus: '已整改待复核',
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
    processStatus: '已申诉待复核',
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
        : qcStatus === 'queued' ||
            qcStatus === 'running' ||
            qcStatus === 'failed' ||
            qcStatus === 'not_run'
          ? '已提交待质控'
          : index % 4 === 0
            ? '待处理'
            : index % 3 === 0
              ? '待处理'
              : '已处理待整改'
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
        ['done', 'running', 'failed'].includes(qcStatus)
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
    original: '患者近期出现腹胀纳差。',
    suggestion: '补充首次症状出现的年月。',
    aiExplanation: '现病史只描述“近期”，缺少可核对的病程起点。',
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
  主诉与现病史病程时间不一致: 'XLS-0045',
  中医证型与治则需进一步核对: 'DOCX-0009-1',
  检查结果未在病历中引用: 'DOCX-0008-1',
  既往史混入本次现病史内容: 'XLS-0056',
  中医四诊与证型对应依据不足: 'DOCX-0009-1',
  治则治法与中医证型不符: 'DOCX-0009-1',
  已完成检查结果未在病程记录中引用: 'XLS-0148',
  中药方药与治则治法需核对: 'DOCX-0010-1',
  出院诊断与诊疗经过关联需复核: 'XLS-0338',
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
    type: '血常规报告',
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
          modifiable:
            Boolean(template.targetFieldKey) &&
            template.targetFieldKey !== 'treatment_plan',
          ruleCode:
            demoIssueRuleCodes[template.title] ??
            `${isOutpatient ? 'MZ' : 'ZY'}-DEMO-${String(
              issueIndex + 1,
            ).padStart(3, '0')}-${issueOffset + 1}`,
          status: 'open',
        } satisfies QcIssue
      })
    })
}

const baseDocFields = (lsh: string): DocumentField[] => [
  {
    key: 'chief_complaint',
    label: '主诉',
    value: lsh === 'ZY20261206001' ? '胸闷心悸反复 2 年，加重 1 周。' : '腹胀纳差反复 1 月。',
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

const documentCategoryOrder = ['病案首页', '病历文书', '检验', '检查', '病理'] as const
const documentModuleOrder = [
  '入院文书',
  '病程记录',
  '出院文书',
  '门诊文书',
  '门诊手术',
  '门诊麻醉',
] as const
const documentNameOrder = [
  '入院病历（大病历）',
  '入院记录',
  '首次病程记录',
  '日常病程记录',
  '上级医师查房记录',
  '会诊记录',
  '术前讨论/术前小结',
  '手术记录',
  '阶段小结',
  '出院记录',
  '转科记录',
  '门急诊记录',
  '门诊初诊记录',
  '门诊复诊记录',
  '门诊手术记录',
  '门诊麻醉记录',
] as const

function documentOrderIndex(order: readonly string[], value: string, fallback: number) {
  const index = order.indexOf(value)
  return index === -1 ? fallback : index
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
  const category = seed.category ?? inferDocumentCategory(seed)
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
  return {
    ...seed,
    category,
    contextKind,
    visitKey: seed.visitKey ?? seed.lsh,
    sourceSystem,
    editMode: seed.editMode ?? (seed.editable ? 'embedded_edit' : 'readonly'),
    writeSupported: seed.writeSupported ?? seed.requiresWriteback,
  }
}

function sortDocumentNodes(docs: DocumentNode[]): DocumentNode[] {
  const order = new Map(documentCategoryOrder.map((category, index) => [category, index]))
  const sortWithinCategory = (a: DocumentNode, b: DocumentNode) =>
    (order.get(a.category) ?? 99) - (order.get(b.category) ?? 99) ||
    documentOrderIndex(documentModuleOrder, a.module, 99) -
      documentOrderIndex(documentModuleOrder, b.module, 99) ||
    documentOrderIndex(documentNameOrder, a.name, 99) -
      documentOrderIndex(documentNameOrder, b.name, 99) ||
    a.name.localeCompare(b.name, 'zh-CN')
  const current = docs
    .filter((doc) => doc.contextKind === 'current')
    .sort(sortWithinCategory)
  const history = docs
    .filter((doc) => doc.contextKind === 'history')
    .sort(
      (a, b) =>
        (b.visitTime ?? '').localeCompare(a.visitTime ?? '') ||
        sortWithinCategory(a, b),
    )
  return [...current, ...history]
}

function historyVisitDocuments(args: {
  lsh: string
  visitTime: string
  dept: string
  diagnosis: string
  visitType: 'outpatient' | 'inpatient'
}): DocumentSeed[] {
  const { lsh, visitTime, dept, diagnosis, visitType } = args
  const historyBase = (id: string, name: string, module: string, fields: DocumentField[]): DocumentSeed => ({
    id,
    lsh,
    group: '历史资料',
    visitKey: lsh,
    visitTime,
    dept,
    module,
    name,
    nodeType: 'history_document',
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
            visitKey: lsh,
            visitTime,
            dept,
            module: '病案首页',
            name: '病案首页',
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
          historyBase(`${lsh}-doc-outpatient-visit`, '门急诊记录', '门诊文书', [
            { key: 'history_chief', label: '主诉', value: '胃脘胀满反复，进食后加重。', multiline: true },
            {
              key: 'history_present',
              label: '现病史',
              value: '患者既往因胃脘胀满多次门诊就诊，间断服药治疗。',
              multiline: true,
            },
            { key: 'history_diagnosis', label: '诊断', value: diagnosis, multiline: true },
          ]),
          historyBase(`${lsh}-doc-outpatient-first`, '门诊初诊记录', '门诊文书', [
            { key: 'history_chief', label: '主诉', value: '胃脘胀满反复 1 月。', multiline: true },
            { key: 'history_diagnosis', label: '初步诊断', value: diagnosis, multiline: true },
          ]),
          historyBase(`${lsh}-doc-outpatient-followup`, '门诊复诊记录', '门诊文书', [
            { key: 'history_course', label: '复诊情况', value: '服药后症状较前缓解，继续门诊随访。', multiline: true },
            { key: 'history_plan', label: '处理意见', value: '继续健脾和胃中药治疗，2 周后复诊。', multiline: true },
          ]),
          historyBase(`${lsh}-doc-outpatient-surgery`, '门诊手术记录', '门诊手术', [
            { key: 'surgery_name', label: '手术名称', value: '本次就诊未进行门诊手术。' },
            { key: 'surgery_note', label: '手术经过', value: '无。', multiline: true },
          ]),
          historyBase(`${lsh}-doc-outpatient-anesthesia`, '门诊麻醉记录', '门诊麻醉', [
            { key: 'anesthesia_type', label: '麻醉方式', value: '本次就诊未进行门诊麻醉。' },
            { key: 'anesthesia_note', label: '麻醉经过', value: '无。', multiline: true },
          ]),
        ]
      : [
          historyBase(`${lsh}-doc-big-record`, '入院病历（大病历）', '入院文书', [
            { key: 'history_chief', label: '主诉', value: '胸闷心悸反复 1 年余。', multiline: true },
            {
              key: 'history_present',
              label: '现病史',
              value: '患者既往因胸闷心悸多次就诊，本次入院前症状反复。',
              multiline: true,
            },
            { key: 'history_diagnosis', label: '入院诊断', value: diagnosis, multiline: true },
          ]),
          historyBase(`${lsh}-doc-admission`, '入院记录', '入院文书', [
            { key: 'history_chief', label: '主诉', value: '胸闷心悸反复 1 年余。', multiline: true },
            { key: 'history_diagnosis', label: '出院诊断', value: diagnosis, multiline: true },
          ]),
          historyBase(`${lsh}-doc-daily-course`, '日常病程记录', '病程记录', [
            {
              key: 'history_course',
              label: '病程记录',
              value: '住院期间予中西医结合治疗，症状较前缓解。',
              multiline: true,
            },
          ]),
        ]
  return [
    ...home,
    ...clinicalDocuments,
    historyBase(`${lsh}-report-lab`, '历史检验报告', '检验报告', [
      { key: 'item', label: '报告项目', value: '血常规、肝肾功能' },
      { key: 'report_time', label: '报告时间', value: visitTime },
      { key: 'result', label: '检验结果', value: '未见明显异常。', multiline: true },
    ]),
    historyBase(`${lsh}-report-exam`, '历史检查报告', '检查报告', [
      { key: 'item', label: '检查项目', value: '心脏超声' },
      { key: 'report_time', label: '报告时间', value: visitTime },
      {
        key: 'conclusion',
        label: '检查结论',
        value: '左室舒张功能减低，建议结合临床。',
        multiline: true,
      },
    ]),
    historyBase(`${lsh}-report-pathology`, '历史病理报告', '病理报告', [
      { key: 'item', label: '标本部位', value: '胃黏膜组织' },
      { key: 'report_time', label: '报告时间', value: visitTime },
      { key: 'diagnosis', label: '病理诊断', value: '慢性炎症，未见肿瘤性病变。', multiline: true },
    ]),
  ]
}

export function getDocumentNodes(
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
    return sortDocumentNodes(docs.map(finalizeDocument))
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
      fields: [
        { key: 'main_diagnosis', label: '主要诊断', value: '冠状动脉粥样硬化性心脏病' },
        { key: 'tcm_diagnosis', label: '中医诊断', value: '心悸（气阴两虚证）' },
        { key: 'operation', label: '手术操作', value: '无' },
        { key: 'outcome', label: '离院方式', value: '医嘱离院' },
      ],
    },
    {
      id: `${lsh}-doc-big-record`,
      lsh,
      group: '本次记录',
      module: '入院文书',
      name: '入院病历（大病历）',
      nodeType: 'clinical_document',
      editable: true,
      addable: false,
      requiresWriteback: true,
      displayMode: 'editable',
      fields: [
        ...baseDocFields(lsh),
        {
          key: 'personal_history',
          label: '个人史',
          value: '生于原籍，久居本地，否认疫区接触史，否认吸烟饮酒史。',
          multiline: true,
        },
        {
          key: 'family_history',
          label: '家族史',
          value: '父亲有高血压病史，母亲体健。',
          multiline: true,
        },
      ],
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
      fields: baseDocFields(lsh),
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
      id: `${lsh}-doc-stage-summary`,
      lsh,
      group: '本次记录',
      module: '病程记录',
      name: '阶段小结',
      nodeType: 'clinical_document',
      editable: true,
      addable: false,
      requiresWriteback: true,
      displayMode: 'editable',
      fields: [
        {
          key: 'summary',
          label: '阶段小结',
          value: '入院以来予益气养阴中药及冠心病二级预防治疗，胸闷心悸较前改善。',
          multiline: true,
        },
        {
          key: 'next_plan',
          label: '下一步计划',
          value: '继续观察症状变化，复查心肌损伤标志物。',
          multiline: true,
        },
      ],
    },
    {
      id: `${lsh}-doc-preop-discussion`,
      lsh,
      group: '本次记录',
      module: '病程记录',
      name: '术前讨论/术前小结',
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
      id: `${lsh}-doc-transfer`,
      lsh,
      group: '本次记录',
      module: '病程记录',
      name: '转科记录',
      nodeType: 'clinical_document',
      editable: true,
      addable: false,
      requiresWriteback: true,
      displayMode: 'editable',
      fields: [
        {
          key: 'transfer_reason',
          label: '转科原因',
          value: '患者冠心病诊断明确，转入心病科进一步专科治疗。',
          multiline: true,
        },
        {
          key: 'transfer_summary',
          label: '转科小结',
          value: '患者胸闷心悸较前缓解，生命体征平稳，转入心病科继续治疗。',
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
      module: '住院检验',
      name: '血常规报告',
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
      module: '住院检查',
      name: '胸部 CT 报告',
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
      module: '住院病理',
      name: '病理检查报告',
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

  return sortDocumentNodes(docs.map(finalizeDocument))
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
    suggestion: '补充首次症状出现的年月，例如“2024 年 10 月”。',
    aiExplanation: '现病史仅描述“2 年前”，缺少明确的起病年月，无法判断本次病程起点。',
    ruleBasis: '现病史应记录症状出现时间、诱因、经过和变化。',
    targetFieldKey: 'present_illness',
    targetFieldLabel: '现病史',
    proposedValue:
      '患者 2024 年 10 月无明显诱因出现胸闷、心悸，活动后明显，休息后可缓解。近 1 周症状加重，伴乏力、夜间憋醒。',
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
    ],
    modifiable: true,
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
    marked: true,
    ruleCode: 'DOCX-0010-1',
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
    proposedValue: '胃脘胀满反复 1 月，加重 3 天。',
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
    modifiable: true,
    marked: true,
    ruleCode: 'XLS-0045',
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
    proposedValue:
      '胃脘胀满较前缓解，仍纳差；结合本次症状变化，继续健脾和胃中药治疗，酌情调整方药，2 周后复诊。',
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
    modifiable: true,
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
    proposedValue: '胃脘胀满 1 月，进食后加重，伴嗳气、反酸、纳差。',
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
    modifiable: true,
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
    proposedValue: '结合本次心电图结果，继续原方案治疗，2 周后复诊。',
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
    modifiable: true,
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
    proposedValue:
      '血常规未见明显异常；胸部 CT 提示双肺纹理增粗，考虑慢性支气管炎改变，继续观察咳嗽咳痰情况，暂不调整抗感染方案。',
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
    modifiable: true,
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
    proposedValue:
      '入院后完善血常规、胸部 CT 及心脏超声等检查，予益气养阴、宁心安神中药及冠心病二级预防治疗；治疗后胸闷心悸较前缓解，血压、心率平稳，准予出院。',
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
    modifiable: true,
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
    proposedValue:
      '阿司匹林肠溶片 100mg 每日一次口服，阿托伐他汀钙片 20mg 每晚一次口服；低盐低脂饮食，1 周后心病科门诊复诊。',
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
    modifiable: true,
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
    proposedValue:
      '面色少华，语声低微，舌淡暗、苔薄白，脉沉细，符合气阴两虚证。',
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
    modifiable: true,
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
    modifiable: true,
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
    proposedValue: '清淡易消化饮食，规律服药，1 周后脾胃病科门诊复诊。',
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
    modifiable: true,
    marked: true,
    ruleCode: 'XLS-0341',
    status: 'open',
  },
  {
    id: 'issue-026',
    lsh: 'ZY20261206034',
    roundId: 'round-026',
    docId: 'ZY20261206034-doc-admission',
    docName: '入院记录',
    severity: 'high',
    issueType: '诊断与检查关联',
    title: '肺部诊断缺少影像依据',
    location: '本次记录—入院记录—初步诊断',
    original: '社区获得性肺炎。',
    suggestion: '补充胸部 CT 影像依据与炎症指标。',
    aiExplanation: '入院诊断包含肺炎，但当前记录未引用支持诊断的胸部影像和炎症指标。',
    ruleBasis: '诊断应具有相应检查结果支持。',
    targetFieldKey: 'tcm_diagnosis',
    targetFieldLabel: '初步诊断',
    evidenceStatus: 'available',
    evidence: [
      {
        id: 'ev-026',
        directory: '本次记录',
        category: '检查',
        relation: '检查报告',
        type: '胸部 CT',
        sourceName: '胸部 CT 报告',
        text: '右下肺斑片影，考虑感染性病变。',
        status: 'available',
      },
    ],
    modifiable: false,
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
    proposedValue: '胃脘胀满 1 月。',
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
    modifiable: true,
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
    targetFieldKey: 'treatment_course',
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
    modifiable:
      Boolean(template.targetFieldKey) && template.targetFieldKey !== 'treatment_plan',
    marked: false,
    ruleCode:
      demoIssueRuleCodes[template.title] ??
      `DEMO-${String(index + 1).padStart(3, '0')}`,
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
    if (existing.length > 0) {
      const existingHigh = existing.filter((issue) => issue.severity === 'high').length
      const existingReview = existing.filter((issue) => issue.severity === 'review').length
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
      issues.push(...supplemental)
      return {
        ...normalizedPatient,
        highCount: existingHigh + missingHigh,
        reviewCount: existingReview + missingReview,
      }
    }
    const generated = [
      ...Array.from({ length: normalizedPatient.highCount }, (_, index) =>
        createFallbackIssue(normalizedPatient, 'high', index),
      ),
      ...Array.from({ length: normalizedPatient.reviewCount }, (_, index) =>
        createFallbackIssue(normalizedPatient, 'review', index),
      ),
    ]
    issues.push(...generated)
    if (generated.length === 0) {
      const seed = Array.from(normalizedPatient.lsh).reduce(
        (sum, char) => sum + char.charCodeAt(0),
        0,
      )
      const severity: QcIssue['severity'] = seed % 2 === 0 ? 'high' : 'review'
      const fallbackIssues = Array.from({ length: (seed % 3) + 1 }, (_, index) =>
        createFallbackIssue(normalizedPatient, severity, index),
      )
      issues.push(...fallbackIssues)
      const highCount = fallbackIssues.filter(
        (issue) => issue.severity === 'high',
      ).length
      const reviewCount = fallbackIssues.filter(
        (issue) => issue.severity === 'review',
      ).length
      return {
        ...normalizedPatient,
        score: Math.max(60, Math.min(99, 100 - highCount * 5 - reviewCount * 2)),
        highCount,
        reviewCount,
      }
    }
    return {
      ...normalizedPatient,
      highCount: generated.filter((issue) => issue.severity === 'high').length,
      reviewCount: generated.filter((issue) => issue.severity === 'review').length,
    }
  })
  return { patients: normalizedPatients, issues }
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
    '已整改待复核',
    '已申诉待复核',
  ]
  return demoEligibleIssueIndices()
    .slice(0, limit)
    .map((index, messageIndex) => {
      const doctor = doctors[index % doctors.length]
      const status = statuses[messageIndex % statuses.length]
      const issueIds = demoIssueIds(visitType, index)
      const submittedAt =
        status === '待整改'
          ? undefined
          : `2026-12-${String(6 - Math.floor(messageIndex / 8)).padStart(
              2,
              '0',
            )} ${String(13 + (messageIndex % 5)).padStart(2, '0')}:${String(
              (messageIndex * 11) % 60,
            ).padStart(2, '0')}:36`
      const appealIndex =
        status === '已申诉待复核' ? messageIndex % issueIds.length : -1
      const issueStateEntries: Array<
        [string, NonNullable<RectificationMessage['issueStates']>[string]]
      > = issueIds.flatMap(
        (
          issueId,
          issueIndex,
        ): Array<
          [string, NonNullable<RectificationMessage['issueStates']>[string]]
        > => {
                if (issueIndex === appealIndex) {
                  return [
                    [
                      issueId,
                      {
                        status: 'appealed',
                        reason:
                          '已核对病历原文，该问题与本次记录实际情况不符，申请复核。',
                        at: submittedAt!,
                      },
                    ],
                  ]
                }
                if (issueIndex % 3 === 0) {
                  return [
                    [
                      issueId,
                      {
                        status: 'fixed',
                        at: submittedAt!,
                      },
                    ],
                  ]
                }
                return []
        },
      )
      const issueStates: RectificationMessage['issueStates'] = submittedAt
        ? Object.fromEntries(issueStateEntries)
        : undefined
      const markedIssueIds = issueIds.slice(
        0,
        Math.min(issueIds.length, 1 + (messageIndex % 3)),
      )
      return {
        id: `demo-msg-${visitType}-${messageIndex + 1}`,
        roundId: `demo-round-${visitType}-${messageIndex + 1}`,
        roundNo: 1,
        lsh: demoLsh(visitType, index),
        patientName: demoPatientName(index),
        note:
          messageIndex % 2 === 0
            ? '请核对现病史时间、检查结果引用及诊疗依据。'
            : '请补充本次病情变化及处理意见的对应依据。',
        feedbackTime: `2026-12-${String(6 - Math.floor(messageIndex / 8)).padStart(
          2,
          '0',
        )} ${String(9 + (messageIndex % 8)).padStart(2, '0')}:${String(
          (messageIndex * 7) % 60,
        ).padStart(2, '0')}:12`,
        doctorId: doctor.id,
        doctorNo: `D${String(200300 + messageIndex).padStart(6, '0')}`,
        doctorName: doctor.name,
        status,
        doctorSubmitTime: submittedAt,
        doctorNote:
          status === '待整改'
            ? undefined
            : status === '已申诉待复核'
              ? '已核对相关记录，对该问题提出申诉。'
              : '已补充相关记录并完成本轮整改。',
        issueIds,
        markedIssueIds,
        issueStates,
      } satisfies RectificationMessage
    })
}

export const qcTasks: QcTask[] = [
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
    score: 90,
    highCount: 2,
    issueCount: 2,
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
    cancelReason: 'AI质控服务响应超时',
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
    triggerType: 'realtime_batch',
    triggerTime: '2026-12-06 11:05:12',
    highCount: 0,
    issueCount: 0,
    cancelReason: '医生解锁退回',
    cancelReasonCode: 'doctor_unlock',
    cancelledAt: '2026-12-06 11:12:40',
  },
]

export const rectificationMessages: RectificationMessage[] = [
  {
    id: 'msg-001',
    roundId: 'round-001',
    roundNo: 1,
    lsh: 'ZY20261206001',
    patientName: '周明远',
    note: '请核对现病史起病时间及中医证型与治则的一致性。',
    feedbackTime: '2026-12-06 10:42:18',
    doctorId: 'doctor_li',
    doctorNo: 'D100238',
    doctorName: '李舒然',
    status: '待整改',
    issueIds: ['issue-001', 'issue-002'],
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
    doctorId: 'doctor_li',
    doctorNo: 'D100238',
    doctorName: '李舒然',
    status: '已整改待复核',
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
    status: '复核通过',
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
    id: 'msg-004',
    roundId: 'round-004',
    roundNo: 1,
    lsh: 'MZ20261206002',
    patientName: '徐慧',
    note: '请核对门诊主诉及复诊记录中症状变化与处理依据。',
    feedbackTime: '2026-12-06 10:18:36',
    doctorId: 'doctor_sun',
    doctorNo: 'D100315',
    doctorName: '孙嘉',
    status: '待整改',
    issueIds: ['issue-008', 'issue-010'],
    markedIssueIds: ['issue-008', 'issue-010'],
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
    status: '已整改待复核',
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
    status: '已申诉待复核',
    doctorSubmitTime: '2026-12-06 13:02:16',
    doctorNote: '已核对四诊信息，对该证型判断提出申诉。',
    reviewResult: '退回整改',
    reviewTime: '2026-12-06 14:36:40',
    reviewer: '王敏',
    reviewNote: '申诉依据不足，请补充四诊信息及证型判断依据。',
    issueIds: ['issue-023'],
    markedIssueIds: ['issue-023'],
    issueStates: {
      'issue-023': {
        status: 'appealed',
        reason: '已核对四诊信息，对该证型判断提出申诉。',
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
    status: '已整改待复核',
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
    status: '已整改待复核',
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
    status: '已申诉待复核',
    doctorSubmitTime: '2026-12-06 12:46:18',
    doctorNote: '已在检查结果中引用胸部 CT，申诉误报。',
    reviewResult: '退回整改',
    reviewTime: '2026-12-06 13:40:12',
    reviewer: '王敏',
    reviewNote: '胸部 CT 已引用，但炎症指标与抗感染治疗依据仍需补充。',
    issueIds: ['issue-026'],
    markedIssueIds: ['issue-026'],
    issueStates: {
      'issue-026': {
        status: 'appealed',
        reason: '已在检查结果中引用胸部 CT，申诉误报。',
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
    status: '复核通过',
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
    status: '已整改待复核',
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
    status: '已整改待复核',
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
    status: '已整改待复核',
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
    status: '已整改待复核',
    doctorSubmitTime: '2026-12-06 16:05:48',
    doctorNote: '已补充抗感染疗程及复查安排。',
    sourceRoundId: 'round-032',
    issueIds: ['issue-026'],
    markedIssueIds: ['issue-026'],
    issueStates: {
      'issue-026': { status: 'fixed', at: '2026-12-06 16:05:48' },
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
}): RuleFeedbackRecord {
  const issue = qcIssues.find((item) => item.id === spec.issueId)
  const patient = patientVisits.find((item) => item.lsh === issue?.lsh)
  const doctor = users.find((item) => item.id === spec.doctorId)
  return {
    id: spec.id,
    time: spec.time,
    source: spec.source,
    doctorId: spec.doctorId,
    doctorName: doctor?.name ?? '-',
    dept: patient?.dept ?? doctor?.deptName ?? '-',
    lsh: issue?.lsh ?? '-',
    issueId: spec.issueId,
    ruleCode: issue?.ruleCode ?? '-',
    title: issue?.title ?? '-',
    severity: issue?.severity ?? 'review',
    original: issue?.original ?? '-',
    aiExplanation: issue?.aiExplanation ?? '-',
    reason: spec.reason,
    roundNo: spec.roundNo,
    reviewNote: spec.reviewNote,
    processed: Boolean(spec.reviewNote),
  }
}

export const ruleFeedbackRecords: RuleFeedbackRecord[] = [
  buildRuleFeedbackRecord({
    id: 'rule-feedback-mock-001',
    time: '2026-12-06 13:02:16',
    source: '自主质控',
    issueId: 'issue-023',
    doctorId: 'doctor_sun',
    reason: '已核对四诊信息，舌淡苔白、脉细弱与肝阳上亢证不符，对证型判断提出申诉。',
  }),
  buildRuleFeedbackRecord({
    id: 'rule-feedback-mock-002',
    time: '2026-12-06 11:18:42',
    source: '自主质控',
    issueId: 'issue-024',
    doctorId: 'doctor_li',
    reason: '病程记录已删除前次住院内容，当前文本反映本次病情，申请复核误报。',
  }),
  buildRuleFeedbackRecord({
    id: 'rule-feedback-mock-003',
    time: '2026-12-06 12:46:18',
    source: '自主质控',
    issueId: 'issue-026',
    doctorId: 'doctor_li',
    reason: '已在检查结果中引用胸部 CT，当前提示缺少影像依据不准确。',
    reviewNote: '已核对胸部 CT 引用，继续核查炎症指标。',
  }),
  buildRuleFeedbackRecord({
    id: 'rule-feedback-mock-004',
    time: '2026-12-06 10:36:24',
    source: '自主质控',
    issueId: 'issue-021',
    doctorId: 'doctor_sun',
    reason: '现病史已记录进食后加重，申请确认伴随症状是否属于该规则必填项。',
  }),
  buildRuleFeedbackRecord({
    id: 'rule-feedback-mock-005',
    time: '2026-12-06 11:06:32',
    source: '自主质控',
    issueId: 'issue-022',
    doctorId: 'doctor_sun',
    reason: '复诊处理意见已结合既往方案，申请复核本次心电图是否必须逐项引用。',
  }),
  buildRuleFeedbackRecord({
    id: 'rule-feedback-mock-006',
    time: '2026-12-06 13:04:20',
    source: '整改申诉',
    issueId: 'issue-023',
    doctorId: 'doctor_sun',
    roundNo: 1,
    reason: '已核对四诊信息，对该证型判断提出申诉。',
    reviewNote: '申诉依据不足，请补充四诊信息及证型判断依据。',
  }),
  buildRuleFeedbackRecord({
    id: 'rule-feedback-mock-007',
    time: '2026-12-06 11:20:06',
    source: '整改申诉',
    issueId: 'issue-024',
    doctorId: 'doctor_li',
    roundNo: 1,
    reason: '已删除既往住院描述，按本次病情重写病程记录，申请复核。',
    reviewNote: '病程记录已调整，但现病史仍需补充本次起病时间。',
  }),
  buildRuleFeedbackRecord({
    id: 'rule-feedback-mock-008',
    time: '2026-12-06 12:48:12',
    source: '整改申诉',
    issueId: 'issue-026',
    doctorId: 'doctor_li',
    roundNo: 1,
    reason: '已在检查结果中引用胸部 CT，申诉误报。',
    reviewNote: '胸部 CT 已引用，但炎症指标与抗感染治疗依据仍需补充。',
  }),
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

export const rules: QcRule[] = ruleCatalog as QcRule[]

export const scheduledTasks: ScheduledTask[] = [
  {
    id: 'schedule-001',
    name: '住院病历每日AI质控',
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
    name: '门诊病历每周AI质控',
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
    name: '住院病历月度AI质控',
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
    scheduleName: '住院病历每日AI质控',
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
      '自动质控范围：已提交、未归档、当前未质控，且不在整改/复核中、没有排队中/质控中任务的病历。',
    records: [
      {
        id: 'scheduled-record-001',
        lsh: 'ZY20261206001',
        patientName: '周明远',
        dept: '心病科',
        doctorName: '李舒然',
        status: 'done',
        score: 90,
        highCount: 2,
        issueCount: 2,
      },
      {
        id: 'scheduled-record-002',
        lsh: 'ZY20261205003',
        patientName: '顾建国',
        dept: '脾胃病科',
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
      },
    ],
  },
  {
    id: 'scheduled-run-002',
    scheduleId: 'schedule-002',
    scheduleName: '门诊病历每周AI质控',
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
      '自动质控范围：已提交、未归档、当前未质控，且不在整改/复核中、没有排队中/质控中任务的病历。',
    records: [
      {
        id: 'scheduled-record-005',
        lsh: 'MZ20261206002',
        patientName: '徐慧',
        dept: '脾胃病科',
        doctorName: '孙嘉',
        status: 'done',
        score: 93,
        highCount: 1,
        issueCount: 2,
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
    scheduleName: '住院病历每日AI质控',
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
      '自动质控范围：已提交、未归档、当前未质控，且不在整改/复核中、没有排队中/质控中任务的病历。',
    records: [
      {
        id: 'scheduled-record-008',
        lsh: 'ZY20261206031',
        patientName: '郑国',
        dept: '内分泌科',
        doctorName: '李舒然',
        status: 'done',
        score: 86,
        highCount: 1,
        issueCount: 1,
      },
      {
        id: 'scheduled-record-009',
        lsh: 'ZY20261206032',
        patientName: '周敏',
        dept: '肺病科',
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
    scheduleName: '门诊病历每周AI质控',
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
      '自动质控范围：已提交、未归档、当前未质控，且不在整改/复核中、没有排队中/质控中任务的病历。',
    records: [
      {
        id: 'scheduled-record-010',
        lsh: 'MZ20261202011',
        patientName: '钱伟',
        dept: '脾胃病科',
        doctorName: '孙嘉',
        status: 'failed',
        highCount: 0,
        issueCount: 0,
      },
      {
        id: 'scheduled-record-011',
        lsh: 'MZ20261202012',
        patientName: '许静',
        dept: '脾胃病科',
        doctorName: '孙嘉',
        status: 'failed',
        highCount: 0,
        issueCount: 0,
      },
      {
        id: 'scheduled-record-012',
        lsh: 'MZ20261202013',
        patientName: '何俊',
        dept: '心病科',
        doctorName: '孙嘉',
        status: 'failed',
        highCount: 0,
        issueCount: 0,
      },
    ],
  },
  {
    id: 'scheduled-run-005',
    scheduleId: 'schedule-001',
    scheduleName: '住院病历每日AI质控',
    runName: '住院质控批次 · 2026-12-08 09:00',
    qcType: '住院质控',
    scheduledAt: '2026-12-08 09:00',
    startedAt: '',
    status: 'queued',
    totalCount: 5,
    successCount: 0,
    failedCount: 0,
    scopeSummary:
      '自动质控范围：已提交、未归档、当前未质控，且不在整改/复核中、没有排队中/质控中任务的病历。',
    records: [
      {
        id: 'scheduled-record-013',
        lsh: 'ZY20261208001',
        patientName: '赵敏',
        dept: '心病科',
        doctorName: '李舒然',
        status: 'queued',
        highCount: 0,
        issueCount: 0,
      },
      {
        id: 'scheduled-record-014',
        lsh: 'ZY20261208002',
        patientName: '杨琴',
        dept: '肺病科',
        doctorName: '周敏',
        status: 'queued',
        highCount: 0,
        issueCount: 0,
      },
      {
        id: 'scheduled-record-015',
        lsh: 'ZY20261208003',
        patientName: '郭林',
        dept: '脾胃病科',
        doctorName: '孙嘉',
        status: 'queued',
        highCount: 0,
        issueCount: 0,
      },
      {
        id: 'scheduled-record-016',
        lsh: 'ZY20261208004',
        patientName: '罗晓',
        dept: '脑病科',
        doctorName: '高远',
        status: 'queued',
        highCount: 0,
        issueCount: 0,
      },
      {
        id: 'scheduled-record-017',
        lsh: 'ZY20261208005',
        patientName: '唐可',
        dept: '内分泌科',
        doctorName: '陈思',
        status: 'queued',
        highCount: 0,
        issueCount: 0,
      },
    ],
  },
  {
    id: 'scheduled-run-006',
    scheduleId: 'schedule-003',
    scheduleName: '住院病历月度AI质控',
    runName: '住院质控批次 · 2026-12-01 08:30',
    qcType: '住院质控',
    scheduledAt: '2026-12-01 08:30',
    startedAt: '2026-12-01 08:30:01',
    finishedAt: '2026-12-01 08:30:08',
    status: 'partial_cancelled',
    totalCount: 3,
    successCount: 2,
    failedCount: 0,
    scopeSummary:
      '自动质控范围：已提交、未归档、当前未质控，且不在整改/复核中、没有排队中/质控中任务的病历。',
    records: [
      {
        id: 'scheduled-record-018',
        lsh: 'ZY20261201021',
        patientName: '吴昊',
        dept: '心病科',
        doctorName: '李舒然',
        status: 'done',
        score: 91.2,
        highCount: 1,
        issueCount: 2,
      },
      {
        id: 'scheduled-record-019',
        lsh: 'ZY20261201022',
        patientName: '冯丽',
        dept: '肺病科',
        doctorName: '周敏',
        status: 'done',
        score: 88.6,
        highCount: 0,
        issueCount: 1,
      },
      {
        id: 'scheduled-record-020',
        lsh: 'ZY20261201023',
        patientName: '宋洁',
        dept: '脾胃病科',
        doctorName: '陈思',
        status: 'cancelled',
        highCount: 0,
        issueCount: 0,
        cancelReason: '医生解锁退回',
        cancelReasonCode: 'doctor_unlock',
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

const defaultCampusSeeds = [
  { campusCode: 'C-MAIN', name: '总院区' },
  { campusCode: 'C-EAST', name: '城东院区' },
  { campusCode: 'C-ADMIN', name: '行政院区' },
] as const

const defaultDepartmentSeeds = [
  { deptCode: 'D-CARD', name: '心病科', campusCode: 'C-MAIN' },
  { deptCode: 'D-NEU', name: '脑病科', campusCode: 'C-MAIN' },
  { deptCode: 'D-GI', name: '脾胃病科', campusCode: 'C-MAIN' },
  { deptCode: 'D-RESP', name: '肺病科', campusCode: 'C-EAST' },
  { deptCode: 'D-ENDO', name: '内分泌科', campusCode: 'C-EAST' },
  { deptCode: 'D-OUT', name: '门诊部', campusCode: 'C-EAST' },
  { deptCode: 'D-QC', name: '质控办', campusCode: 'C-ADMIN' },
  { deptCode: 'D-MRR', name: '病案室', campusCode: 'C-ADMIN' },
  { deptCode: 'D-IT', name: '信息科', campusCode: 'C-ADMIN' },
] as const

const campusNameByCode = new Map<string, string>(
  defaultCampusSeeds.map((campus) => [campus.campusCode, campus.name]),
)
const departmentSeedByCode = new Map<string, (typeof defaultDepartmentSeeds)[number]>(
  defaultDepartmentSeeds.map((department) => [department.deptCode, department]),
)
const departmentSeedByName = new Map<string, (typeof defaultDepartmentSeeds)[number]>(
  defaultDepartmentSeeds.map((department) => [department.name, department]),
)

export const ORG_DEPARTMENT_OVERRIDE_KEY = 'qc_mock_org_departments_v1'
export const ORG_CAMPUS_OVERRIDE_KEY = 'qc_mock_org_campuses_v1'
export const ORG_SOURCE_MODE_KEY = 'qc_mock_org_source_mode_v1'

export const defaultOrgDepartments: OrgDepartmentRow[] = defaultDepartmentSeeds.map(
  (department, index) => ({
    id: `org-dept-${index + 1}`,
    deptCode: department.deptCode,
    campusCode: department.campusCode,
    name: department.name,
    enabled: true,
  }),
)

export const defaultOrgCampuses: OrgCampusRow[] = defaultCampusSeeds.map((campus, index) => ({
  id: `org-campus-${index + 1}`,
  campusCode: campus.campusCode,
  name: campus.name,
  enabled: true,
}))

export function getOrgSourceMode(): OrganizationSourceMode {
  const stored = localStorage.getItem(ORG_SOURCE_MODE_KEY)
  return stored === 'local_config' ? 'local_config' : 'hospital_sync'
}

export function saveOrgSourceMode(mode: OrganizationSourceMode) {
  localStorage.setItem(ORG_SOURCE_MODE_KEY, mode)
}

export function getOrgCampuses(): OrgCampusRow[] {
  try {
    const stored = JSON.parse(
      localStorage.getItem(ORG_CAMPUS_OVERRIDE_KEY) ?? 'null',
    ) as OrgCampusRow[] | null
    return Array.isArray(stored) && stored.length > 0
      ? stored.map((campus) => ({
          ...campus,
          campusCode: campus.campusCode ?? campus.id,
        }))
      : defaultOrgCampuses
  } catch {
    return defaultOrgCampuses
  }
}

export function getOrgDepartments(): OrgDepartmentRow[] {
  try {
    const stored = JSON.parse(
      localStorage.getItem(ORG_DEPARTMENT_OVERRIDE_KEY) ?? 'null',
    ) as OrgDepartmentRow[] | null
    return Array.isArray(stored) && stored.length > 0
      ? stored.map((department) => {
          const seed = departmentSeedByName.get(department.name)
          return {
            ...department,
            deptCode: department.deptCode ?? seed?.deptCode ?? department.id,
            campusCode:
              department.campusCode ??
              seed?.campusCode ??
              defaultCampusSeeds.find(
                (campus) =>
                  campus.name ===
                  (department as OrgDepartmentRow & { campus?: string }).campus,
              )?.campusCode ??
              '',
          }
        })
      : defaultOrgDepartments
  } catch {
    return defaultOrgDepartments
  }
}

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
  ...users.map((user, index) => {
    const department = departmentSeedByCode.get(user.deptCode)
    const campusCode = department?.campusCode ?? ''
    return {
      id: user.id,
      userNo: user.account,
      name: user.name,
      campusCode,
      deptCode: user.deptCode,
      campus: campusNameByCode.get(campusCode) ?? '未匹配组织',
      dept: department?.name ?? user.deptName,
      roles: user.roleName,
      status: (user.status === 'active' ? '启用' : '停用') as SystemUserRow['status'],
      lastLogin: index < 4 ? `2026-12-0${6 - index} 08:12:16` : '2026-11-28 16:08:42',
    }
  }),
  ...extraSystemUserSeeds.map(([userNo, name, dept, roles, status], index) => {
    const department = departmentSeedByName.get(dept)
    const campusCode = department?.campusCode ?? ''
    return {
      id: `system-user-${index + 1}`,
      userNo,
      name,
      campusCode,
      deptCode: department?.deptCode ?? '',
      campus: campusNameByCode.get(campusCode) ?? '未匹配组织',
      dept: department?.name ?? '未匹配组织',
      roles,
      status,
      lastLogin: `2026-12-0${(index % 7) + 1} ${String(8 + (index % 9)).padStart(2, '0')}:${String(10 + index).padStart(2, '0')}:16`,
    }
  }),
]

export const auditLogs: AuditLogRow[] = [
  {
    id: 'log-001',
    time: '2026-12-06 10:28:16',
    operator: '李舒然',
    role: '住院医师',
    module: 'AI质控',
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
    dataScope: 'self',
    description: '查看本人住院患者，负责病历书写、主动质控、整改与提交签名。',
    userCount: 196,
    status: '启用',
  },
  {
    code: 'doctor_outpatient',
    roleNo: 'R02',
    name: '门诊接诊医师',
    scope: '医生工作台',
    dataScope: 'self',
    description: '查看本人门诊患者，负责病历书写、主动质控、整改与提交签名。',
    userCount: 72,
    status: '启用',
  },
  {
    code: 'qc_director',
    roleNo: 'R03',
    name: '质控主任',
    scope: '质控管理工作台',
    dataScope: 'all',
    description: '负责质控总览、门诊/住院质控、批量任务、规则配置和系统管理。',
    userCount: 12,
    status: '启用',
  },
  {
    code: 'medical_record_qc',
    roleNo: 'R04',
    name: '病历质检员',
    scope: '质控管理工作台',
    dataScope: 'all',
    description: '负责门诊/住院质控处理、定时批量任务和自主质控任务，不访问总览、规则与系统管理。',
    userCount: 6,
    status: '启用',
  },
  {
    code: 'system_admin',
    roleNo: 'R05',
    name: '系统管理员',
    scope: '质控管理工作台',
    dataScope: 'all',
    description: '同步院方用户与院区—科室组织，维护用户角色、启停状态和系统权限。',
    userCount: 3,
    status: '启用',
  },
]

export const ROLE_OVERRIDE_KEY = 'qc_mock_roles_v1'
export const SYSTEM_USER_OVERRIDE_KEY = 'qc_mock_system_user_overrides_v1'

export type SystemUserOverride = Partial<
  Pick<SystemUserRow, 'roles' | 'status' | 'deptCode' | 'campusCode'>
>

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
        dataScope:
          role.dataScope ??
          (role.scope === '医生工作台' ? 'self' : 'all'),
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
  const deptCode = override.deptCode ?? user.deptCode
  const department = getOrgDepartments().find((item) => item.deptCode === deptCode)
  return {
    ...user,
    roleName,
    roleCode: role?.code ?? user.roleCode,
    deptCode,
    deptName: department?.name ?? user.deptName,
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
    menu: '患者列表',
    path: '/doctor/patients',
    viewKey: 'doctor.patients.view',
    operateKey: 'doctor.record.edit',
    operateKeys: ['doctor.record.view', 'doctor.record.edit', 'doctor.qc.run'],
    roles: { doctor_inpatient: 'operate', doctor_outpatient: 'operate' },
  },
  {
    id: 'perm-messages',
    workbench: 'doctor',
    module: '医生工作台',
    menu: '整改与反馈',
    path: '/doctor/messages',
    viewKey: 'doctor.messages.view',
    operateKey: 'doctor.messages.operate',
    roles: { doctor_inpatient: 'operate', doctor_outpatient: 'operate' },
  },
  {
    id: 'perm-tasks',
    workbench: 'doctor',
    module: '医生工作台',
    menu: '质控任务',
    path: '/doctor/tasks',
    viewKey: 'doctor.tasks.view',
    operateKey: 'doctor.tasks.operate',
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
    id: 'perm-auto-tasks',
    workbench: 'management',
    module: '质控管理工作台',
    menu: '自主质控任务',
    path: '/qc/tasks',
    viewKey: 'qc.tasks.view',
    operateKey: 'qc.tasks.operate',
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
  { id: 'dict-011', category: '整改状态', code: 'review', label: '已整改待复核', sort: 20, enabled: true },
  { id: 'dict-012', category: '整改状态', code: 'pass', label: '复核通过', sort: 30, enabled: true },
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
