import type { QcRule } from '../types'

export type RuleMatchStatus = 'duplicate' | 'conflict' | 'new'

export interface RuleMatchResult {
  status: RuleMatchStatus
  rules: QcRule[]
}

export function normalizeRuleContent(value: string) {
  return value.replace(/\s+/g, '').replace(/[，。；：、,.!?！？;:]/g, '')
}

function bigrams(value: string) {
  const chars = Array.from(value)
  if (chars.length < 2) return chars
  return Array.from(
    { length: chars.length - 1 },
    (_, index) => `${chars[index]}${chars[index + 1]}`,
  )
}

function contentSimilarity(left: string, right: string) {
  const leftSet = new Set(bigrams(left))
  const rightSet = new Set(bigrams(right))
  if (leftSet.size === 0 || rightSet.size === 0) return 0
  let intersection = 0
  leftSet.forEach((item) => {
    if (rightSet.has(item)) intersection += 1
  })
  return (intersection * 2) / (leftSet.size + rightSet.size)
}

export function matchRule(
  input: Pick<QcRule, 'dimension' | 'module' | 'recordType'>,
  existingRules: QcRule[],
  excludeRuleId?: string,
): RuleMatchResult {
  const normalizedContent = normalizeRuleContent(input.dimension)
  const scopedRules = existingRules.filter(
    (rule) =>
      !rule.deletedAt &&
      rule.id !== excludeRuleId &&
      rule.module === input.module &&
      rule.recordType === input.recordType,
  )
  const duplicates = scopedRules.filter(
    (rule) => normalizeRuleContent(rule.dimension) === normalizedContent,
  )
  if (duplicates.length > 0) {
    return { status: 'duplicate', rules: duplicates }
  }

  // 原型用文本相似度模拟语义冲突检测，真实环境由规则冲突检测服务返回。
  const conflicts = scopedRules.filter(
    (rule) =>
      contentSimilarity(
        normalizeRuleContent(rule.dimension),
        normalizedContent,
      ) >= 0.68,
  )
  if (conflicts.length > 0) {
    return { status: 'conflict', rules: conflicts }
  }

  return { status: 'new', rules: [] }
}
