import type { IssueSeverity } from '../types'

const HIGH_RISK_PATTERNS: RegExp[] = [
  /死亡|抢救|危急|病重/,
  /输血|麻醉/,
  /(?:手术|有创操作).*(?:安全|核查|同意|审批|讨论|记录|签名|缺失|未|无)/,
  /(?:病理诊断|出院诊断|主要诊断|西医诊断|中医诊断|诊断).*(?:未填|缺失|未记录|不正确|错误|不全面|不符合|不一致|矛盾|是否正确)/,
  /(?:缺失|未填|未记录|未完成|无).*(?:诊断|抢救|死亡|手术|麻醉|输血|危急|知情|同意|会诊|查房)/,
  /(?:24|8|6|48)小时内/,
  /发病时间.*(?:未描述|错误)/,
  /出院医嘱.*(?:过于简单|未|缺失|不)/,
  /异常检查结果.*(?:分析|处理|缺失|未)/,
]

// 原型用规则内容特征模拟解析模型对规则等级的判定。
export function inferRuleSeverity(
  ruleContent: string,
): IssueSeverity | undefined {
  const normalized = ruleContent.replace(/\s+/g, '')
  if (!normalized) return undefined
  return HIGH_RISK_PATTERNS.some((pattern) => pattern.test(normalized))
    ? 'high'
    : 'review'
}
