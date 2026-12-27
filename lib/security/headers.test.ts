import { describe, it, expect } from 'vitest'
import {
  buildContentSecurityPolicy,
  getSecurityHeaders,
  isHttpsRequest,
  STRICT_TRANSPORT_SECURITY_HEADER,
} from './headers'

describe('HTTP Security Headers', () => {
  describe('buildContentSecurityPolicy', () => {
    it('builds a production CSP without unsafe-eval and with Supabase origin', () => {
      const csp = buildContentSecurityPolicy({
        supabaseUrl: 'https://abc123.supabase.co/rest/v1',
        isProduction: true,
      })

      expect(csp).toContain("default-src 'self'")
      expect(csp).toContain("script-src 'self' 'unsafe-inline'")
      expect(csp).not.toContain("'unsafe-eval'")
      expect(csp).toContain("style-src 'self' 'unsafe-inline'")
      expect(csp).toContain("connect-src 'self' https://abc123.supabase.co wss://abc123.supabase.co")
      expect(csp).toContain("object-src 'none'")
      expect(csp).toContain("base-uri 'self'")
      expect(csp).toContain("form-action 'self'")
      expect(csp).toContain("frame-ancestors 'none'")
    })

    it('permits unsafe-eval and local websockets in development', () => {
      const csp = buildContentSecurityPolicy({
        supabaseUrl: 'http://127.0.0.1:54321',
        isProduction: false,
      })

      expect(csp).toContain("script-src 'self' 'unsafe-inline' 'unsafe-eval'")
      expect(csp).toContain("connect-src 'self' http://127.0.0.1:54321 ws://127.0.0.1:54321 ws: wss:")
    })

    it('gracefully handles missing or invalid Supabase URLs', () => {
      const missingUrlCsp = buildContentSecurityPolicy({
        supabaseUrl: undefined,
        isProduction: true,
      })
      expect(missingUrlCsp).toContain("connect-src 'self';")

      const invalidUrlCsp = buildContentSecurityPolicy({
        supabaseUrl: 'not-a-valid-url',
        isProduction: true,
      })
      expect(invalidUrlCsp).toContain("connect-src 'self';")
    })
  })

  describe('getSecurityHeaders', () => {
    it('returns all required security headers without HSTS for non-HTTPS requests', () => {
      const headers = getSecurityHeaders({
        supabaseUrl: 'https://your-project.supabase.co',
        isProduction: true,
        isHttps: false,
      })

      const map = new Map(headers.map((h) => [h.key, h.value]))
      expect(map.get('X-Frame-Options')).toBe('DENY')
      expect(map.get('X-Content-Type-Options')).toBe('nosniff')
      expect(map.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin')
      expect(map.get('Permissions-Policy')).toBe('camera=(), microphone=(), geolocation=()')
      expect(map.get('Content-Security-Policy')).toContain("frame-ancestors 'none'")
      expect(map.has('Strict-Transport-Security')).toBe(false)
    })

    it('includes Strict-Transport-Security only for production HTTPS responses', () => {
      const prodHttps = getSecurityHeaders({
        supabaseUrl: 'https://your-project.supabase.co',
        isProduction: true,
        isHttps: true,
      })
      expect(prodHttps).toContainEqual(STRICT_TRANSPORT_SECURITY_HEADER)

      const devHttps = getSecurityHeaders({
        supabaseUrl: 'https://your-project.supabase.co',
        isProduction: false,
        isHttps: true,
      })
      expect(devHttps).not.toContainEqual(STRICT_TRANSPORT_SECURITY_HEADER)
    })
  })

  describe('isHttpsRequest', () => {
    it('detects direct HTTPS URLs and x-forwarded-proto headers', () => {
      expect(
        isHttpsRequest({
          nextUrl: { protocol: 'https:' },
          headers: new Headers(),
        })
      ).toBe(true)

      expect(
        isHttpsRequest({
          nextUrl: { protocol: 'http:' },
          headers: new Headers({ 'x-forwarded-proto': 'https' }),
        })
      ).toBe(true)

      expect(
        isHttpsRequest({
          nextUrl: { protocol: 'http:' },
          headers: new Headers({ 'x-forwarded-proto': 'https, http' }),
        })
      ).toBe(true)

      expect(
        isHttpsRequest({
          nextUrl: { protocol: 'http:' },
          headers: new Headers({ 'x-forwarded-proto': 'http' }),
        })
      ).toBe(false)
    })
  })
})
