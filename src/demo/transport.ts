// What the HTTP client does instead of `fetch` in the demo.
//
// The sample data is loaded on the first read, so it costs a signed-in session
// nothing.
import { ApiRequestError } from '../services/errors.ts'
import { blockedInDemo } from './demoMode.ts'

interface DemoRequestOptions {
  method?: string
  signal?: AbortSignal
}

export async function demoRequest<T>(path: string, options: DemoRequestOptions): Promise<T> {
  if ((options.method ?? 'GET') !== 'GET') throw blockedInDemo()
  const { answerDemo } = await import('./backend.ts')
  if (options.signal?.aborted) throw new ApiRequestError(0, 'timeout', 'The request timed out.')
  return answerDemo(path) as T
}
