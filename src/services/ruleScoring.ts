import type { QcIssue, QcRule, RuleScoreMode, RuleScoreUnit } from '../types'

export interface RuleScoreResolution {
  mode: RuleScoreMode
  value?: number
  unit?: RuleScoreUnit
}

export function resolveRuleScore(rule: QcRule): RuleScoreResolution {
  if (rule.scoreMode === 'none' || rule.scoreMode === 'unset') {
    return { mode: rule.scoreMode }
  }
  if (rule.scoreMode === 'fixed' || rule.scoreMode === 'per_unit') {
    const fallbackValue = Number.parseFloat(rule.score)
    return {
      mode: rule.scoreMode,
      value:
        rule.scoreValue ??
        (Number.isFinite(fallbackValue) ? fallbackValue : undefined),
      unit: rule.scoreMode === 'per_unit' ? '次' : undefined,
    }
  }

  if (/不计分|无独立分值/.test(rule.score)) return { mode: 'none' }
  if (/待设置/.test(rule.score)) return { mode: 'unset' }
  const value = Number.parseFloat(rule.score)
  if (!Number.isFinite(value) || value <= 0) return { mode: 'unset' }
  const perUnit = /\/(?:次|项|页|处|份)/.test(rule.score)
  return perUnit
    ? { mode: 'per_unit', value, unit: '次' }
    : { mode: 'fixed', value }
}

export function isRuleScoreConfigured(rule: QcRule) {
  const resolved = resolveRuleScore(rule)
  return (
    resolved.mode === 'none' ||
    ((resolved.mode === 'fixed' || resolved.mode === 'per_unit') &&
      Boolean(resolved.value && resolved.value > 0))
  )
}

export function decorateIssueDeductions(
  issues: QcIssue[],
  rules: QcRule[],
  overwrite = false,
) {
  const byCode = new Map(
    rules
      .filter((rule) => rule.enabled && !rule.deletedAt)
      .map((rule) => [rule.ruleCode, rule]),
  )
  return issues.map((issue) => {
    if (!overwrite && issue.scoreMode !== undefined) return issue
    const rule = byCode.get(issue.ruleCode)
    if (!rule) {
      return overwrite
        ? {
            ...issue,
            scoreMode: 'unset' as const,
            scoreValue: undefined,
            scoreUnit: undefined,
            scoreQuantity: undefined,
            deduction: undefined,
          }
        : issue
    }
    const resolved = resolveRuleScore(rule)
    const quantity =
      resolved.mode === 'per_unit'
        ? Math.max(1, issue.scoreQuantity ?? 1)
        : undefined
    const deduction =
      (resolved.mode === 'fixed' || resolved.mode === 'per_unit') &&
      resolved.value &&
      resolved.value > 0
        ? resolved.value * (quantity ?? 1)
        : undefined
    return {
      ...issue,
      scoreMode: resolved.mode,
      scoreValue: resolved.value,
      scoreUnit: resolved.unit,
      scoreQuantity: quantity,
      deduction,
    }
  })
}

export function calculateQcScore(issues: QcIssue[], rules: QcRule[]) {
  const hasScoredRule = rules.some((rule) => {
    if (!rule.enabled || rule.deletedAt) return false
    const mode = resolveRuleScore(rule).mode
    return mode === 'fixed' || mode === 'per_unit'
  })
  if (!hasScoredRule) return undefined
  const deduction = issues.reduce(
    (sum, issue) => sum + (issue.deduction ?? 0),
    0,
  )
  return Math.max(0, Math.round((100 - deduction) * 100) / 100)
}
