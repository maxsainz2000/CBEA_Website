/**
 * @vitest-environment node
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'
import { middleware, config } from './middleware'
import { updateSession } from '@/lib/supabase/middleware'

vi.mock('@/lib/supabase/middleware', () => ({
  updateSession: vi.fn(),
}))

describe('Root Middleware Configuration', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('scopes config.matcher to /admin/:path* and /login and excludes /', () => {
    expect(config.matcher).toEqual(['/admin/:path*', '/login'])
    expect(config.matcher).toContain('/admin/:path*')
    expect(config.matcher).toContain('/login')
    expect(config.matcher).not.toContain('/')
  })

  it('delegates matched requests directly to updateSession', async () => {
    const mockResponse = NextResponse.next()
    vi.mocked(updateSession).mockResolvedValueOnce(mockResponse)

    const request = new NextRequest('http://localhost/admin')
    const response = await middleware(request)

    expect(updateSession).toHaveBeenCalledTimes(1)
    expect(updateSession).toHaveBeenCalledWith(request)
    expect(response).toBe(mockResponse)
  })
})
