import type { QcRule, RuleMatchResult } from '../types'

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

function extractTimeLimit(value: string) {
  const match = value.match(/(\d+)\s*(小时|分钟|天)/)
  return match ? `${match[1]}${match[2]}` : ''
}

function extractThreshold(value: string) {
  const match = value.match(/(\d+(?:\.\d+)?)\s*(℃|分|次|项|页|处|份|天|小时)/)
  return match ? `${match[1]}${match[2]}` : ''
}

function extractDeduction(value: string) {
  const match = value.match(/扣\s*(\d+(?:\.\d+)?)\s*分/)
  return match ? `${match[1]}分` : ''
}

function conflictReason(left: string, right: string) {
  const mandatory =
    /(均需|必须|应当|须|需要)/.test(left) &&
    /(无需|不需|可以不|可不|除外|豁免)/.test(right)
  const reverseMandatory =
    /(均需|必须|应当|须|需要)/.test(right) &&
    /(无需|不需|可以不|可不|除外|豁免)/.test(left)
  if (mandatory || reverseMandatory) return '适用条件相互排斥'

  const leftTime = extractTimeLimit(left)
  const rightTime = extractTimeLimit(right)
  if (leftTime && rightTime && leftTime !== rightTime) {
    return '时限要求不一致'
  }

  const leftThreshold = extractThreshold(left)
  const rightThreshold = extractThreshold(right)
  if (
    leftThreshold &&
    rightThreshold &&
    leftThreshold !== rightThreshold &&
    !leftTime &&
    !rightTime
  ) {
    return '阈值要求不一致'
  }

  const leftDeduction = extractDeduction(left)
  const rightDeduction = extractDeduction(right)
  if (leftDeduction && rightDeduction && leftDeduction !== rightDeduction) {
    return '扣分标准不一致'
  }

  if (
    (/术者本人|手术者本人/.test(left) &&
      /科主任|第一助手|护士/.test(right)) ||
    (/术者本人|手术者本人/.test(right) &&
      /科主任|第一助手|护士/.test(left))
  ) {
    return '执行主体不一致'
  }
  return ''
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
    return {
      status: 'duplicate',
      rules: duplicates,
      reason: '规则内容完全一致',
    }
  }

  // 原型用结构化文本特征模拟冲突检测，真实环境由规则冲突检测服务返回。
  const conflicts = scopedRules
    .map((rule) => ({
      rule,
      reason: conflictReason(rule.dimension, input.dimension),
      similarity: contentSimilarity(
        normalizeRuleContent(rule.dimension),
        normalizedContent,
      ),
    }))
    .filter((item) => item.reason && item.similarity >= 0.2)
  if (conflicts.length > 0) {
    return {
      status: 'conflict',
      rules: conflicts.map((item) => item.rule),
      reason: conflicts[0].reason,
    }
  }

  // 语义高度相似但没有互相矛盾时归为重复，避免把普通相似文本误判为冲突。
  const semanticDuplicates = scopedRules
    .filter(
      (rule) =>
        contentSimilarity(
          normalizeRuleContent(rule.dimension),
          normalizedContent,
        ) >= 0.82,
    )
  if (semanticDuplicates.length > 0) {
    return {
      status: 'duplicate',
      rules: semanticDuplicates,
      reason: '规则语义高度相似',
    }
  }

  return { status: 'new', rules: [] }
}
