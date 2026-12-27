import { render, screen, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import Homepage, { HomepageContent } from './page';
import { getEntries, getSummaryStats, getSemesters, getCategories, getLastUpdatedDate } from '@/lib/data/entries';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('@/lib/data/entries', () => ({
  getEntries: vi.fn(),
  getSummaryStats: vi.fn(),
  getSemesters: vi.fn(),
  getCategories: vi.fn(),
  getLastUpdatedDate: vi.fn(),
}));

const mockGetEntries = vi.mocked(getEntries);
const mockGetSummaryStats = vi.mocked(getSummaryStats);
const mockGetSemesters = vi.mocked(getSemesters);
const mockGetCategories = vi.mocked(getCategories);
const mockGetLastUpdatedDate = vi.mocked(getLastUpdatedDate);

describe('Homepage Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetLastUpdatedDate.mockResolvedValue('2026-07-20T00:00:00Z');
  });

  it('renders synchronous Homepage wrapper with Title and fallback loader', async () => {
    mockGetSemesters.mockResolvedValue({ status: 'ok', data: [] });
    mockGetEntries.mockResolvedValue({ status: 'ok', data: { entries: [], totalCount: 0, hasMore: false } });
    mockGetSummaryStats.mockResolvedValue({ status: 'ok', data: { totalCollected: 0, totalSpent: 0, remainingBalance: 0 } });
    mockGetCategories.mockResolvedValue({ status: 'ok', data: [] });

    await act(async () => {
      render(<Homepage searchParams={Promise.resolve({})} />);
    });
    
    expect(screen.getByText('Public Transparency Portal')).toBeDefined();
    expect(screen.getByText('CBEA Student Council Budget Transparency')).toBeDefined();
  });
});

describe('HomepageContent Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders successfully on valid data fetches', async () => {
    mockGetSemesters.mockResolvedValue({
      status: 'ok',
      data: ['1st Sem', '2nd Sem'],
    });
    mockGetEntries.mockResolvedValue({
      status: 'ok',
      data: {
        entries: [
          {
            id: 'e1',
            type: 'income',
            description: 'Mock Income Entry',
            category: 'Fees',
            amount: 10000,
            date: '2026-07-20',
            semester: '1st Sem',
            academic_year: '2025-2026',
            notes: null,
            status: 'paid',
            entered_by: 'officer-1',
            created_at: '2026-07-20T00:00:00Z',
            updated_at: '2026-07-20T00:00:00Z',
          },
        ],
        totalCount: 1,
        hasMore: false,
      },
    });
    mockGetSummaryStats.mockResolvedValue({
      status: 'ok',
      data: {
        totalCollected: 10000,
        totalSpent: 0,
        remainingBalance: 10000,
      },
    });
    mockGetCategories.mockResolvedValue({
      status: 'ok',
      data: ['Fees', 'Supplies'],
    });

    const jsx = await HomepageContent({
      searchParams: Promise.resolve({}),
    });
    render(jsx);

    expect(screen.getByText(/Remaining Balance/i)).toBeDefined();
    expect(screen.getByText(/Total Collected/i)).toBeDefined();
    expect(screen.getByPlaceholderText(/search/i)).toBeDefined();
    expect(screen.getByText('Mock Income Entry')).toBeDefined();
  });

  it('renders ErrorBanner when getSemesters fails', async () => {
    mockGetSemesters.mockResolvedValue({
      status: 'error',
      message: 'Failed to retrieve semesters from DB.',
    });

    const jsx = await HomepageContent({
      searchParams: Promise.resolve({}),
    });
    render(jsx);

    expect(screen.getByText('Failed to retrieve semesters from DB.')).toBeDefined();
  });

  it('renders fallback ErrorBanner when other fetches fail', async () => {
    mockGetSemesters.mockResolvedValue({
      status: 'ok',
      data: ['1st Sem'],
    });
    mockGetEntries.mockResolvedValue({
      status: 'error',
      message: 'Failed to retrieve entries.',
    });
    mockGetSummaryStats.mockResolvedValue({
      status: 'ok',
      data: { totalCollected: 0, totalSpent: 0, remainingBalance: 0 },
    });
    mockGetCategories.mockResolvedValue({
      status: 'ok',
      data: [],
    });

    const jsx = await HomepageContent({
      searchParams: Promise.resolve({}),
    });
    render(jsx);

    expect(screen.getByText("We couldn't load budget data. Please try again later.")).toBeDefined();
  });

  it('passes searchParams properly to data fetchers', async () => {
    mockGetSemesters.mockResolvedValue({
      status: 'ok',
      data: ['2nd Sem'],
    });
    mockGetEntries.mockResolvedValue({
      status: 'ok',
      data: { entries: [], totalCount: 0, hasMore: false },
    });
    mockGetSummaryStats.mockResolvedValue({
      status: 'ok',
      data: { totalCollected: 0, totalSpent: 0, remainingBalance: 0 },
    });
    mockGetCategories.mockResolvedValue({
      status: 'ok',
      data: [],
    });

    const jsx = await HomepageContent({
      searchParams: Promise.resolve({
        semester: '2nd Sem',
        category: 'Supplies',
        search: 'eraser',
        page: '2',
      }),
    });
    render(jsx);

    expect(mockGetEntries).toHaveBeenCalledWith({
      semester: '2nd Sem',
      category: 'Supplies',
      search: 'eraser',
      page: 2,
    });
    expect(mockGetSummaryStats).toHaveBeenCalledWith('2nd Sem');
  });
});

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe('HomepageContent concurrency and error precedence', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('runs all five queries in a single Promise.all wave when params.semester is set', async () => {
    const semestersDeferred = createDeferred<Awaited<ReturnType<typeof getSemesters>>>();
    const entriesDeferred = createDeferred<Awaited<ReturnType<typeof getEntries>>>();
    const statsDeferred = createDeferred<Awaited<ReturnType<typeof getSummaryStats>>>();
    const categoriesDeferred = createDeferred<Awaited<ReturnType<typeof getCategories>>>();
    const lastUpdatedDeferred = createDeferred<Awaited<ReturnType<typeof getLastUpdatedDate>>>();

    mockGetSemesters.mockReturnValue(semestersDeferred.promise);
    mockGetEntries.mockReturnValue(entriesDeferred.promise);
    mockGetSummaryStats.mockReturnValue(statsDeferred.promise);
    mockGetCategories.mockReturnValue(categoriesDeferred.promise);
    mockGetLastUpdatedDate.mockReturnValue(lastUpdatedDeferred.promise);

    const renderPromise = HomepageContent({
      searchParams: Promise.resolve({
        semester: '2nd Sem',
        category: 'All',
        search: 'chalk',
        page: '3',
      }),
    });

    // Allow `await searchParams` to settle
    await Promise.resolve();

    // All five queries must be started concurrently before any of them resolve
    expect(mockGetSemesters).toHaveBeenCalledTimes(1);
    expect(mockGetCategories).toHaveBeenCalledTimes(1);
    expect(mockGetEntries).toHaveBeenCalledTimes(1);
    expect(mockGetEntries).toHaveBeenCalledWith({
      semester: '2nd Sem',
      category: undefined,
      search: 'chalk',
      page: 3,
    });
    expect(mockGetSummaryStats).toHaveBeenCalledTimes(1);
    expect(mockGetSummaryStats).toHaveBeenCalledWith('2nd Sem');
    expect(mockGetLastUpdatedDate).toHaveBeenCalledTimes(1);
    expect(mockGetLastUpdatedDate).toHaveBeenCalledWith('2nd Sem');

    semestersDeferred.resolve({ status: 'ok', data: ['1st Sem', '2nd Sem'] });
    entriesDeferred.resolve({ status: 'ok', data: { entries: [], totalCount: 0, hasMore: false } });
    statsDeferred.resolve({ status: 'ok', data: { totalCollected: 0, totalSpent: 0, remainingBalance: 0 } });
    categoriesDeferred.resolve({ status: 'ok', data: ['Supplies'] });
    lastUpdatedDeferred.resolve('2026-07-20T00:00:00Z');

    const jsx = await renderPromise;
    render(jsx);

    expect(screen.getByText('Budget Entries for 2nd Sem')).toBeDefined();
  });

  it('starts getCategories in parallel with getSemesters when params.semester is empty', async () => {
    const semestersDeferred = createDeferred<Awaited<ReturnType<typeof getSemesters>>>();
    const categoriesDeferred = createDeferred<Awaited<ReturnType<typeof getCategories>>>();

    mockGetSemesters.mockReturnValue(semestersDeferred.promise);
    mockGetCategories.mockReturnValue(categoriesDeferred.promise);
    mockGetEntries.mockResolvedValue({ status: 'ok', data: { entries: [], totalCount: 0, hasMore: false } });
    mockGetSummaryStats.mockResolvedValue({ status: 'ok', data: { totalCollected: 0, totalSpent: 0, remainingBalance: 0 } });
    mockGetLastUpdatedDate.mockResolvedValue('2026-07-20T00:00:00Z');

    const renderPromise = HomepageContent({
      searchParams: Promise.resolve({}),
    });

    // Allow `await searchParams` to settle
    await Promise.resolve();

    // Wave 1: getSemesters and getCategories start together before getSemesters resolves
    expect(mockGetSemesters).toHaveBeenCalledTimes(1);
    expect(mockGetCategories).toHaveBeenCalledTimes(1);

    // Wave 2: semester-dependent queries must wait for getSemesters
    expect(mockGetEntries).not.toHaveBeenCalled();
    expect(mockGetSummaryStats).not.toHaveBeenCalled();
    expect(mockGetLastUpdatedDate).not.toHaveBeenCalled();

    semestersDeferred.resolve({ status: 'ok', data: ['2nd Sem', '1st Sem'] });
    categoriesDeferred.resolve({ status: 'ok', data: ['Fees'] });

    const jsx = await renderPromise;
    render(jsx);

    expect(mockGetEntries).toHaveBeenCalledWith({
      semester: '2nd Sem',
      category: undefined,
      search: undefined,
      page: 1,
    });
    expect(mockGetSummaryStats).toHaveBeenCalledWith('2nd Sem');
    expect(mockGetLastUpdatedDate).toHaveBeenCalledWith('2nd Sem');
    expect(screen.getByText('Budget Entries for 2nd Sem')).toBeDefined();
  });

  it('falls back to 1st Sem when params.semester is empty and getSemesters returns an empty list', async () => {
    mockGetSemesters.mockResolvedValue({ status: 'ok', data: [] });
    mockGetCategories.mockResolvedValue({ status: 'ok', data: [] });
    mockGetEntries.mockResolvedValue({ status: 'ok', data: { entries: [], totalCount: 0, hasMore: false } });
    mockGetSummaryStats.mockResolvedValue({ status: 'ok', data: { totalCollected: 0, totalSpent: 0, remainingBalance: 0 } });
    mockGetLastUpdatedDate.mockResolvedValue(null);

    const jsx = await HomepageContent({
      searchParams: Promise.resolve({}),
    });
    render(jsx);

    expect(mockGetEntries).toHaveBeenCalledWith({
      semester: '1st Sem',
      category: undefined,
      search: undefined,
      page: 1,
    });
    expect(mockGetSummaryStats).toHaveBeenCalledWith('1st Sem');
    expect(mockGetLastUpdatedDate).toHaveBeenCalledWith('1st Sem');
    expect(screen.getByText('Budget Entries for 1st Sem')).toBeDefined();
  });

  it('returns semestersResult.message without running wave-two queries when params.semester is empty and getSemesters fails', async () => {
    mockGetSemesters.mockResolvedValue({
      status: 'error',
      message: 'Semesters DB error',
    });
    mockGetCategories.mockResolvedValue({
      status: 'error',
      message: 'Categories DB error',
    });

    const jsx = await HomepageContent({
      searchParams: Promise.resolve({}),
    });
    render(jsx);

    expect(screen.getByText('Semesters DB error')).toBeDefined();
    expect(mockGetCategories).toHaveBeenCalledTimes(1);
    expect(mockGetEntries).not.toHaveBeenCalled();
    expect(mockGetSummaryStats).not.toHaveBeenCalled();
    expect(mockGetLastUpdatedDate).not.toHaveBeenCalled();
  });

  it('prioritizes semestersResult.message over other query errors when params.semester is set', async () => {
    mockGetSemesters.mockResolvedValue({
      status: 'error',
      message: 'Semesters DB error',
    });
    mockGetEntries.mockResolvedValue({
      status: 'error',
      message: 'Entries DB error',
    });
    mockGetSummaryStats.mockResolvedValue({
      status: 'error',
      message: 'Stats DB error',
    });
    mockGetCategories.mockResolvedValue({
      status: 'error',
      message: 'Categories DB error',
    });
    mockGetLastUpdatedDate.mockResolvedValue(null);

    const jsx = await HomepageContent({
      searchParams: Promise.resolve({ semester: '2nd Sem' }),
    });
    render(jsx);

    expect(screen.getByText('Semesters DB error')).toBeDefined();
  });

  it('renders fallback ErrorBanner when getCategories fails with params.semester set', async () => {
    mockGetSemesters.mockResolvedValue({ status: 'ok', data: ['2nd Sem'] });
    mockGetEntries.mockResolvedValue({ status: 'ok', data: { entries: [], totalCount: 0, hasMore: false } });
    mockGetSummaryStats.mockResolvedValue({ status: 'ok', data: { totalCollected: 0, totalSpent: 0, remainingBalance: 0 } });
    mockGetCategories.mockResolvedValue({ status: 'error', message: 'Categories DB error' });
    mockGetLastUpdatedDate.mockResolvedValue(null);

    const jsx = await HomepageContent({
      searchParams: Promise.resolve({ semester: '2nd Sem' }),
    });
    render(jsx);

    expect(screen.getByText("We couldn't load budget data. Please try again later.")).toBeDefined();
  });

  it('completes in one fewer round-trip when params.semester is set under simulated query delay', async () => {
    const DELAY_MS = 50;
    const delayed = <T,>(value: T) =>
      new Promise<T>((resolve) => {
        setTimeout(() => resolve(value), DELAY_MS);
      });

    mockGetSemesters.mockImplementation(() => delayed({ status: 'ok' as const, data: ['1st Sem', '2nd Sem'] }));
    mockGetCategories.mockImplementation(() => delayed({ status: 'ok' as const, data: ['Fees'] }));
    mockGetEntries.mockImplementation(() =>
      delayed({ status: 'ok' as const, data: { entries: [], totalCount: 0, hasMore: false } })
    );
    mockGetSummaryStats.mockImplementation(() =>
      delayed({ status: 'ok' as const, data: { totalCollected: 0, totalSpent: 0, remainingBalance: 0 } })
    );
    mockGetLastUpdatedDate.mockImplementation(() => delayed('2026-07-20T00:00:00Z'));

    const startWithSemester = performance.now();
    await HomepageContent({ searchParams: Promise.resolve({ semester: '2nd Sem' }) });
    const withSemesterMs = performance.now() - startWithSemester;

    const startWithoutSemester = performance.now();
    await HomepageContent({ searchParams: Promise.resolve({}) });
    const withoutSemesterMs = performance.now() - startWithoutSemester;

    // Single wave (~1x DELAY_MS) should be significantly faster than two waves (~2x DELAY_MS)
    expect(withSemesterMs).toBeLessThan(withoutSemesterMs);
    expect(withoutSemesterMs - withSemesterMs).toBeGreaterThanOrEqual(DELAY_MS * 0.5);
  });
});
