let isRefreshing = false
let refreshPromise: Promise<boolean> | null = null

async function refreshToken(): Promise<boolean> {
  if (isRefreshing) return refreshPromise!
  isRefreshing = true
  refreshPromise = fetchWithAuth('/api/auth/refresh', { method: 'POST' })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => { isRefreshing = false; refreshPromise = null })
  return refreshPromise
}

export async function fetchWithAuth(
  input: RequestInfo,
  init?: RequestInit
): Promise<Response> {
  const res = await fetch(input, init)
  if (res.status === 401) {
    const refreshed = await refreshToken()
    if (refreshed) return fetchWithAuth(input, init)
  }
  return res
}