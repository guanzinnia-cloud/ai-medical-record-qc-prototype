import { readScenario } from '../mocks/scenarios'

export class ApiError extends Error {
  code: string

  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

export async function simulate<T>(
  factory: () => T,
  options?: { latencyMs?: number; failMode?: 'auth' | 'timeout' | 'forbidden' | 'conflict' },
): Promise<T> {
  const scenario = readScenario()
  const latency = options?.latencyMs ?? scenario.latencyMs
  await new Promise((resolve) => window.setTimeout(resolve, Math.max(0, latency)))

  const failure = options?.failMode
  if (failure && scenario.failureMode === failure) {
    if (failure === 'timeout') {
      throw new ApiError('TIMEOUT', '请求超时，请重试')
    }
    if (failure === 'forbidden') {
      throw new ApiError('FORBIDDEN', '当前账号无权访问该数据')
    }
    if (failure === 'conflict') {
      throw new ApiError('VERSION_CONFLICT', '文书版本已更新，请重新加载')
    }
    if (failure === 'auth') {
      throw new ApiError('AUTH_FAILED', '认证校验未通过，请重新认证')
    }
  }

  return factory()
}
