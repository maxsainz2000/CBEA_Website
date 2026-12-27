/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const {
  cacheStore,
  cacheRegistrations,
  mockRevalidateTag,
  clearTestCache,
} = vi.hoisted(() => {
  const store = new Map<string, { value: unknown; tags: string[] }>();
  const registrations: Array<{ keyParts?: string[]; options?: { revalidate?: number | false; tags?: string[] } }> = [];

  const revalidateTag = vi.fn((tag: string) => {
    for (const [key, entry] of store.entries()) {
      if (entry.tags.includes(tag)) {
        store.delete(key);
      }
    }
  });

  const clear = () => {
    store.clear();
  };

  return {
    cacheStore: store,
    cacheRegistrations: registrations,
    mockRevalidateTag: revalidateTag,
    clearTestCache: clear,
  };
});

vi.mock('next/cache', () => ({
  unstable_cache: <T extends (...args: any[]) => Promise<any>>(
    cb: T,
    keyParts?: string[],
    options?: { revalidate?: number | false; tags?: string[] }
  ): T => {
    cacheRegistrations.push({ keyParts, options });
    const fixedKey = `${(keyParts || []).join(',')}`;
    const tags = options?.tags ?? [];
    const wrapped = (async (...args: any[]) => {
      const cacheKey = `${fixedKey}:${JSON.stringify(args)}`;
      if (cacheStore.has(cacheKey)) {
        return cacheStore.get(cacheKey)!.value;
      }
      const value = await cb(...args);
      cacheStore.set(cacheKey, { value, tags });
      return value;
    }) as T;
    return wrapped;
  },
  revalidateTag: mockRevalidateTag,
}));

vi.mock('../supabase/public', () => ({
  createPublicClient: vi.fn(),
}));

vi.mock('../supabase/server', () => ({
  createClient: vi.fn(),
}));

import {
  BUDGET_ENTRIES_CACHE_TAG,
  getEntries,
  getEntry,
  getSummaryStats,
  getSemesters,
  getCategories,
  getLastUpdatedDate,
} from './entries';
import { createPublicClient } from '../supabase/public';
import { createClient } from '../supabase/server';

const SAMPLE_ENTRY = {
  id: 'd0d0d0d0-d0d0-d0d0-d0d0-d0d0d0d0d001',
  type: 'income',
  description: 'a',
  category: 'Fees',
  amount: 100,
  date: '2025-01-15',
  semester: '1st Sem',
  academic_year: '2024-2025',
  notes: null,
  status: 'paid',
  entered_by: 'd0d0d0d0-d0d0-d0d0-d0d0-d0d0d0d0d001',
  created_at: '2025-01-15T00:00:00Z',
  updated_at: '2025-01-15T00:00:00Z',
};

describe('getEntries', () => {
  let mockQuery: any;
  let mockSupabase: any;

  beforeEach(() => {
    vi.clearAllMocks();
    clearTestCache();
  });

  const setupMockSupabase = (data: any, error: any, count: number | null = null) => {
    mockQuery = {
      select: vi.fn().mockImplementation(() => mockQuery),
      eq: vi.fn().mockImplementation(() => mockQuery),
      ilike: vi.fn().mockImplementation(() => mockQuery),
      order: vi.fn().mockImplementation(() => mockQuery),
      range: vi.fn().mockImplementation(() => mockQuery),
      limit: vi.fn().mockImplementation(() => mockQuery),
      then: vi.fn().mockImplementation((onfulfilled) => {
        return Promise.resolve({ data, error, count }).then(onfulfilled);
      }),
    };

    mockSupabase = {
      from: vi.fn().mockImplementation(() => mockQuery),
    };

    vi.mocked(createPublicClient).mockReturnValue(mockSupabase as any);
  };

  it('returns error status when Supabase returns an error', async () => {
    setupMockSupabase(null, { message: 'Database is down' });

    const result = await getEntries();

    expect(result).toEqual({
      status: 'error',
      message: "We couldn't load budget entries. Please try again later.",
    });
  });

  it('returns error status when an unhandled exception is thrown', async () => {
    // Force createPublicClient to throw an error
    vi.mocked(createPublicClient).mockImplementation(() => {
      throw new Error('Connection failure');
    });

    const result = await getEntries();

    expect(result).toEqual({
      status: 'error',
      message: "We couldn't load budget entries. Please try again later.",
    });
  });

  it('returns ok status with empty array when Supabase returns no data', async () => {
    setupMockSupabase(null, null, 0);

    const result = await getEntries();

    expect(result).toEqual({
      status: 'ok',
      data: {
        entries: [],
        totalCount: 0,
        hasMore: false,
      },
    });
  });

  it('returns paginated data with correct hasMore and totalCount', async () => {
    const mockData = Array(60).fill(SAMPLE_ENTRY);
    setupMockSupabase(mockData.slice(0, 50), null, 60);

    const result = await getEntries({ page: 1, pageSize: 50 });

    expect(result).toEqual({
      status: 'ok',
      data: {
        entries: mockData.slice(0, 50),
        totalCount: 60,
        hasMore: true,
      },
    });
    expect(mockQuery.range).toHaveBeenCalledWith(0, 49);
  });

  it('NEVER returns mock data', async () => {
    setupMockSupabase(null, { message: 'Database connection failed' });

    const result = await getEntries();

    expect(result.status).toBe('error');
    expect(result).not.toHaveProperty('data');
    // Ensure it doesn't return MOCK_ENTRIES or fallback values
    expect((result as any).data).toBeUndefined();
  });

  it('escapes ILIKE wildcards in search', async () => {
    setupMockSupabase([], null);

    await getEntries({ search: '100%_\\foo' });

    expect(mockQuery.ilike).toHaveBeenCalledWith('description', '%100\\%\\_\\\\foo%');
  });

  it('reuses cached entries for repeated identical and normalized filter inputs', async () => {
    setupMockSupabase([SAMPLE_ENTRY], null, 1);

    const first = await getEntries({ semester: '1st Sem', category: 'Fees' });
    const second = await getEntries({ category: 'Fees', semester: '1st Sem', page: 1, pageSize: 50 });

    expect(first).toEqual(second);
    expect(createPublicClient).toHaveBeenCalledTimes(1);
    expect(mockSupabase.from).toHaveBeenCalledTimes(1);
  });

  it('bypasses cache when search is non-empty', async () => {
    setupMockSupabase([SAMPLE_ENTRY], null, 1);

    await getEntries({ semester: '1st Sem', search: 'Fees' });
    await getEntries({ semester: '1st Sem', search: 'Fees' });

    expect(createPublicClient).toHaveBeenCalledTimes(2);
    expect(mockSupabase.from).toHaveBeenCalledTimes(2);
  });

  it('does not cache failed Supabase queries so a subsequent retry succeeds', async () => {
    setupMockSupabase(null, { code: '500', message: 'Temporary DB outage' });
    const failed = await getEntries({ semester: '1st Sem' });
    expect(failed.status).toBe('error');

    setupMockSupabase([SAMPLE_ENTRY], null, 1);
    const retried = await getEntries({ semester: '1st Sem' });
    expect(retried).toEqual({
      status: 'ok',
      data: { entries: [SAMPLE_ENTRY], totalCount: 1, hasMore: false },
    });
    expect(createPublicClient).toHaveBeenCalledTimes(2);
  });

  it('re-queries Supabase after budget-entries tag invalidation', async () => {
    setupMockSupabase([SAMPLE_ENTRY], null, 1);
    const first = await getEntries({ semester: '1st Sem' });
    expect(first.status).toBe('ok');
    expect(createPublicClient).toHaveBeenCalledTimes(1);

    mockRevalidateTag(BUDGET_ENTRIES_CACHE_TAG);

    const updatedEntry = { ...SAMPLE_ENTRY, description: 'Updated fee' };
    setupMockSupabase([updatedEntry], null, 1);
    const second = await getEntries({ semester: '1st Sem' });
    expect(second).toEqual({
      status: 'ok',
      data: { entries: [updatedEntry], totalCount: 1, hasMore: false },
    });
    expect(createPublicClient).toHaveBeenCalledTimes(2);
  });
});

describe('getEntry', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearTestCache();
  });

  it('uses cookie-backed server client without caching', async () => {
    const mockQuery: any = {
      select: vi.fn().mockImplementation(() => mockQuery),
      eq: vi.fn().mockImplementation(() => mockQuery),
      maybeSingle: vi.fn().mockResolvedValue({ data: SAMPLE_ENTRY, error: null }),
    };
    const mockServerSupabase = {
      from: vi.fn().mockImplementation(() => mockQuery),
    };
    vi.mocked(createClient).mockResolvedValue(mockServerSupabase as any);

    await getEntry(SAMPLE_ENTRY.id);
    await getEntry(SAMPLE_ENTRY.id);

    expect(createClient).toHaveBeenCalledTimes(2);
    expect(createPublicClient).not.toHaveBeenCalled();
  });
});

describe('getSummaryStats', () => {
  let mockSupabase: any;

  beforeEach(() => {
    vi.clearAllMocks();
    clearTestCache();
  });

  const setupMockRpc = (data: any, error: any) => {
    mockSupabase = {
      rpc: vi.fn().mockResolvedValue({ data, error }),
    };
    vi.mocked(createPublicClient).mockReturnValue(mockSupabase as any);
  };

  it('returns zeros if semester is not provided', async () => {
    const result = await getSummaryStats();
    expect(result).toEqual({
      status: 'ok',
      data: { totalCollected: 0, totalSpent: 0, remainingBalance: 0 },
    });
  });

  it('calls rpc and returns correct statistics when database query succeeds', async () => {
    setupMockRpc(
      [
        {
          total_collected: 5000,
          total_spent: 3000,
          remaining_balance: 2000,
        },
      ],
      null
    );

    const result = await getSummaryStats('1st Sem');

    expect(mockSupabase.rpc).toHaveBeenCalledWith('get_summary_stats', { p_semester: '1st Sem' });
    expect(result).toEqual({
      status: 'ok',
      data: {
        totalCollected: 5000,
        totalSpent: 3000,
        remainingBalance: 2000,
      },
    });
  });

  it('returns default zeros if rpc returns no data', async () => {
    setupMockRpc([], null);

    const result = await getSummaryStats('1st Sem');

    expect(result).toEqual({
      status: 'ok',
      data: { totalCollected: 0, totalSpent: 0, remainingBalance: 0 },
    });
  });

  it('returns error status when rpc call returns an error', async () => {
    setupMockRpc(null, { message: 'RPC execution failed' });

    const result = await getSummaryStats('1st Sem');

    expect(result).toEqual({
      status: 'error',
      message: "We couldn't load summary statistics. Please try again later.",
    });
  });

  it('returns error status when createPublicClient or rpc throws an exception', async () => {
    vi.mocked(createPublicClient).mockImplementation(() => {
      throw new Error('Connection failure');
    });

    const result = await getSummaryStats('1st Sem');

    expect(result).toEqual({
      status: 'error',
      message: "We couldn't load summary statistics. Please try again later.",
    });
  });

  it('caches summary stats per semester and invalidates on budget-entries tag', async () => {
    setupMockRpc(
      [{ total_collected: 5000, total_spent: 1000, remaining_balance: 4000 }],
      null
    );

    const first = await getSummaryStats('1st Sem');
    const second = await getSummaryStats('1st Sem');
    expect(first).toEqual(second);
    expect(mockSupabase.rpc).toHaveBeenCalledTimes(1);

    mockRevalidateTag(BUDGET_ENTRIES_CACHE_TAG);
    setupMockRpc(
      [{ total_collected: 6000, total_spent: 1000, remaining_balance: 5000 }],
      null
    );

    const third = await getSummaryStats('1st Sem');
    expect(third).toEqual({
      status: 'ok',
      data: { totalCollected: 6000, totalSpent: 1000, remainingBalance: 5000 },
    });
  });

  it('does not cache failed summary stats queries', async () => {
    setupMockRpc(null, { code: '500', message: 'RPC failed' });
    const failed = await getSummaryStats('1st Sem');
    expect(failed.status).toBe('error');

    setupMockRpc(
      [{ total_collected: 5000, total_spent: 3000, remaining_balance: 2000 }],
      null
    );
    const retried = await getSummaryStats('1st Sem');
    expect(retried).toEqual({
      status: 'ok',
      data: { totalCollected: 5000, totalSpent: 3000, remainingBalance: 2000 },
    });
  });
});

describe('getSemesters and getCategories', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearTestCache();
  });

  const setupSimpleSelect = (data: any, error: any) => {
    const mockQuery: any = {
      select: vi.fn().mockResolvedValue({ data, error }),
    };
    const mockSupabase = {
      from: vi.fn().mockReturnValue(mockQuery),
    };
    vi.mocked(createPublicClient).mockReturnValue(mockSupabase as any);
    return { mockQuery, mockSupabase };
  };

  it('caches getSemesters and refreshes after tag invalidation', async () => {
    const { mockSupabase } = setupSimpleSelect([{ semester: '1st Sem' }], null);

    const first = await getSemesters();
    const second = await getSemesters();
    expect(first).toEqual({ status: 'ok', data: ['1st Sem'] });
    expect(second).toEqual(first);
    expect(mockSupabase.from).toHaveBeenCalledTimes(1);

    mockRevalidateTag(BUDGET_ENTRIES_CACHE_TAG);
    setupSimpleSelect([{ semester: '1st Sem' }, { semester: '2nd Sem' }], null);
    const third = await getSemesters();
    expect(third).toEqual({ status: 'ok', data: ['1st Sem', '2nd Sem'] });
  });

  it('does not cache getSemesters failures', async () => {
    setupSimpleSelect(null, { code: '500' });
    expect((await getSemesters()).status).toBe('error');

    setupSimpleSelect([{ semester: '1st Sem' }], null);
    expect(await getSemesters()).toEqual({ status: 'ok', data: ['1st Sem'] });
  });

  it('caches getCategories and refreshes after tag invalidation', async () => {
    const { mockSupabase } = setupSimpleSelect([{ category: 'Fees' }], null);

    const first = await getCategories();
    const second = await getCategories();
    expect(first).toEqual({ status: 'ok', data: ['Fees'] });
    expect(second).toEqual(first);
    expect(mockSupabase.from).toHaveBeenCalledTimes(1);

    mockRevalidateTag(BUDGET_ENTRIES_CACHE_TAG);
    setupSimpleSelect([{ category: 'Fees' }, { category: 'Supplies' }], null);
    const third = await getCategories();
    expect(third).toEqual({ status: 'ok', data: ['Fees', 'Supplies'] });
  });

  it('registers all five public read caches with budget-entries tag and fallback revalidate', () => {
    expect(cacheRegistrations.length).toBe(5);
    for (const reg of cacheRegistrations) {
      expect(reg.options?.tags).toContain(BUDGET_ENTRIES_CACHE_TAG);
      expect(typeof reg.options?.revalidate).toBe('number');
      expect(reg.options?.revalidate as number).toBeGreaterThan(0);
    }
  });
});

describe('getLastUpdatedDate', () => {
  let mockQuery: any;
  let mockSupabase: any;

  beforeEach(() => {
    vi.clearAllMocks();
    clearTestCache();
  });

  const setupMockSupabase = (data: any, error: any) => {
    mockQuery = {
      select: vi.fn().mockImplementation(() => mockQuery),
      eq: vi.fn().mockImplementation(() => mockQuery),
      order: vi.fn().mockImplementation(() => mockQuery),
      limit: vi.fn().mockImplementation(() => mockQuery),
      then: vi.fn().mockImplementation((onfulfilled) => {
        return Promise.resolve({ data, error }).then(onfulfilled);
      }),
    };
    mockSupabase = {
      from: vi.fn().mockImplementation(() => mockQuery),
    };
    vi.mocked(createPublicClient).mockReturnValue(mockSupabase as any);
  };

  it('returns validated updated_at timestamp when database returns it', async () => {
    setupMockSupabase([{ updated_at: '2026-07-20T00:00:00Z' }], null);
    const result = await getLastUpdatedDate('1st Sem');
    expect(result).toBe('2026-07-20T00:00:00Z');
  });

  it('returns null on database error or empty payload', async () => {
    setupMockSupabase(null, { message: 'DB Error' });
    const result = await getLastUpdatedDate('1st Sem');
    expect(result).toBeNull();
  });

  it('returns null if validation fails (missing updated_at)', async () => {
    setupMockSupabase([{ not_updated_at: '2026-07-20' }], null);
    const result = await getLastUpdatedDate('1st Sem');
    expect(result).toBeNull();
  });

  it('caches valid timestamps and does not cache database errors or invalid payloads', async () => {
    setupMockSupabase(null, { message: 'Temporary DB Error' });
    expect(await getLastUpdatedDate('1st Sem')).toBeNull();

    setupMockSupabase([{ not_updated_at: 'bad' }], null);
    expect(await getLastUpdatedDate('1st Sem')).toBeNull();

    setupMockSupabase([{ updated_at: '2026-07-20T00:00:00Z' }], null);
    expect(await getLastUpdatedDate('1st Sem')).toBe('2026-07-20T00:00:00Z');
    expect(await getLastUpdatedDate('1st Sem')).toBe('2026-07-20T00:00:00Z');
    // Only 1 query for the two cached calls after the 2 uncached failures
    expect(createPublicClient).toHaveBeenCalledTimes(3);
  });
});
