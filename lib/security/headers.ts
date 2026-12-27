export interface SecurityHeader {
  key: string
  value: string
}

export interface SecurityHeaderOptions {
  supabaseUrl?: string
  isProduction?: boolean
  isHttps?: boolean
}

export const STRICT_TRANSPORT_SECURITY_HEADER: SecurityHeader = {
  key: 'Strict-Transport-Security',
  value: 'max-age=63072000; includeSubDomains',
}

function getSupabaseConnectSources(supabaseUrl?: string): string[] {
  if (!supabaseUrl) {
    return []
  }

  try {
    const parsed = new URL(supabaseUrl)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return []
    }

    const sources = [parsed.origin]
    const wsProtocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:'
    sources.push(`${wsProtocol}//${parsed.host}`)
    return sources
  } catch {
    return []
  }
}

export function buildContentSecurityPolicy({
  supabaseUrl,
  isProduction = process.env.NODE_ENV === 'production',
}: Pick<SecurityHeaderOptions, 'supabaseUrl' | 'isProduction'> = {}): string {
  const scriptSrc = isProduction
    ? "'self' 'unsafe-inline'"
    : "'self' 'unsafe-inline' 'unsafe-eval'"

  const connectSources = ["'self'", ...getSupabaseConnectSources(supabaseUrl)]
  if (!isProduction) {
    connectSources.push('ws:', 'wss:')
  }

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src ${connectSources.join(' ')}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ]

  return directives.join('; ')
}

export function getSecurityHeaders({
  supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL,
  isProduction = process.env.NODE_ENV === 'production',
  isHttps = false,
}: SecurityHeaderOptions = {}): SecurityHeader[] {
  const headers: SecurityHeader[] = [
    {
      key: 'X-Frame-Options',
      value: 'DENY',
    },
    {
      key: 'X-Content-Type-Options',
      value: 'nosniff',
    },
    {
      key: 'Referrer-Policy',
      value: 'strict-origin-when-cross-origin',
    },
    {
      key: 'Permissions-Policy',
      value: 'camera=(), microphone=(), geolocation=()',
    },
    {
      key: 'Content-Security-Policy',
      value: buildContentSecurityPolicy({ supabaseUrl, isProduction }),
    },
  ]

  if (isProduction && isHttps) {
    headers.push(STRICT_TRANSPORT_SECURITY_HEADER)
  }

  return headers
}

export function isHttpsRequest(request: {
  nextUrl: { protocol: string }
  headers: Pick<Headers, 'get'>
}): boolean {
  if (request.nextUrl.protocol === 'https:') {
    return true
  }

  const forwardedProto = request.headers.get('x-forwarded-proto')
  if (!forwardedProto) {
    return false
  }

  return forwardedProto.split(',')[0]?.trim().toLowerCase() === 'https'
}

export function applySecurityHeaders<T extends { headers: Pick<Headers, 'set'> }>(
  response: T,
  request: {
    nextUrl: { protocol: string }
    headers: Pick<Headers, 'get'>
  }
): T {
  const headers = getSecurityHeaders({
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    isProduction: process.env.NODE_ENV === 'production',
    isHttps: isHttpsRequest(request),
  })

  for (const { key, value } of headers) {
    response.headers.set(key, value)
  }

  return response
}
