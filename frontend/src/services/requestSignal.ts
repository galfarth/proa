// One deadline for the fetch, including its body. Works without AbortSignal.any
// or AbortSignal.timeout, which are missing in some browsers/WebViews.
export const API_TIMEOUT_MS = 30000

export function requestSignal(parent?: AbortSignal | null): AbortSignal {
  const controller = new AbortController()
  const onAbort = () => controller.abort(parent?.reason)
  const timer = setTimeout(() => controller.abort(new DOMException('API request timed out', 'TimeoutError')), API_TIMEOUT_MS)
  controller.signal.addEventListener('abort', () => {
    clearTimeout(timer)
    parent?.removeEventListener('abort', onAbort)
  }, { once: true })
  if (parent?.aborted) onAbort()
  else parent?.addEventListener('abort', onAbort, { once: true })
  return controller.signal
}
