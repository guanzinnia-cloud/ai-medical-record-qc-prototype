import type { RuleModifyMode } from '../types'

const ONE_CLICK_RULE_PATTERNS: RegExp[] = [
  /现病史.*(发病时间|起病时间).*(未描述|未填写|错误|不一致)/,
  /主诉.*时间.*(未描述|不正确|不一致)/,
  /入院日期.*(错误|未填)/,
  /(出生地|职业|婚姻|民族).*(未填|填写错误|错误)/,
  /病理诊断.*(未填写|缺失)/,
  /药物过敏.*(未填写|缺失)/,
  /血型.*(未填写|缺失)/,
]

// 原型用规则内容特征模拟解析模型对“能否生成单字段确定替换值”的判定。
export function inferRuleModifyMode(ruleContent: string): RuleModifyMode {
  const normalized = ruleContent.replace(/\s+/g, '')
  return ONE_CLICK_RULE_PATTERNS.some((pattern) => pattern.test(normalized))
    ? 'one_click'
    : 'suggest'
}
