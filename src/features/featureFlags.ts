export interface FeatureFlags {
  p1ReportDrilldown: boolean
  p1RuleSimulation: boolean
  p1FollowUp: boolean
}

export const featureFlags: FeatureFlags = {
  p1ReportDrilldown: false,
  p1RuleSimulation: false,
  p1FollowUp: false,
}

export function isFeatureEnabled(flag: keyof FeatureFlags) {
  return featureFlags[flag]
}
