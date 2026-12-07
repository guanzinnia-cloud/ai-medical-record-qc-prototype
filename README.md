# AI病历质控系统 P0 原型

## 启动

```bash
npm install
npm run dev
```

本地地址：`http://127.0.0.1:5174/`

生产构建：

```bash
npm run build
npm run preview
```

## 部署到 Vercel

首次部署：

```bash
npm install
npx vercel login
npx vercel
npx vercel --prod
```

部署配置：

- Framework Preset：`Vite`
- Build Command：`npm run build`
- Output Directory：`dist`
- 项目已包含`vercel.json`，用于把 React Router 路由回退到`index.html`

部署完成后，把生产地址加上`/login?demo=1`发给评审者，可直接使用身份快捷卡片进入演示。原型只使用 mock 数据，不要上传真实患者信息；对外分享时建议开启 Vercel Deployment Protection。

## 入口

- 登录：`/login`，填写医院工号与访问令牌，演示令牌统一为 `valid`
- 快捷身份：`/login?demo=1`，点击身份卡片填入工号和令牌
- SSO 回调：`/auth/sso/callback?ticket=demo`
- HIS/EMR 嵌入：`/embed?id=D100238&etoken=valid&lsh=ZY20261206001&qcType=1`
- 无效令牌：`/embed?id=D100238&etoken=invalid&lsh=ZY20261206001`
- 联调场景：`/__scenario`

## 演示身份

- 住院医师：李舒然 `D100238`，只看本人住院患者
- 门诊医师：孙嘉 `D100315`，只看本人门诊患者
- 质控办 主任：王敏 `Q200117`
- 病案室 病历质检员：周远 `M300021`
- 信息科 系统管理员：陈立 `A900016`

认证异常验证：

- 无角色：赵宁 `N000001`，返回无权限
- 停用账号：刘洋 `D100422`，返回无权限

身份与异常场景在 `/__scenario` 切换；独立登录不再按场景身份登录，而是按 `id + etoken` 校验。

## 主要页面

- 医生患者列表：`/doctor/patients`
- 病历三栏详情：`/doctor/records/ZY20261206001`
- 质控总览：`/qc/overview`
- 门诊质控：`/qc/outpatient`
- 住院质控：`/qc/inpatient`
- 定时批量质控：`/qc/scheduled-tasks`
- 规则管理：`/qc/rules`
- 系统管理：`/qc/system/users`

数据字段、规则映射、接口对应关系与替换方式见 [MOCK_DATA.md](./MOCK_DATA.md)。

## 能力开关

`src/features/featureFlags.ts` 预留报表下钻、规则模拟与随访能力开关。开关关闭时不注册对应路由，工作台导航不展示入口；后续启用时复用当前工程与页面框架。
