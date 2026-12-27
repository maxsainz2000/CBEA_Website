import { unstable_cache } from 'next/cache'
import { createPublicClient } from '../supabase/public'
import { createClient } from '../supabase/server'
import { BudgetEntry, BudgetEntryRecordSchema, LastUpdatedSchema } from '../types'
import { logger } from '../log'

export const BUDGET_ENTRIES_CACHE_TAG = 'budget-entries'
const CACHE_REVALIDATE_SECONDS = 300

class SupabaseQueryError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SupabaseQueryError'
  }
}

export type DataResult<T> =
  | { status: 'ok'; data: T }
  | { status: 'error'; message: string }

interface EntriesQueryParams {
  semester?: string;
  category?: string;
  search?: string;
  page: number;
  pageSize: number;
}

async function fetchEntriesFromSupabase({
  semester,
  category,
  search,
  page,
  pageSize,
}: EntriesQueryParams): Promise<{ entries: BudgetEntry[]; totalCount: number; hasMore: boolean }> {
  const supabase = createPublicClient();
  let query = supabase.from('budget_entries').select('*', { count: 'exact' });

  if (semester) query = query.eq('semester', semester);
  if (category) query = query.eq('category', category);
  if (search) {
    // Escape ILIKE wildcards so user input is treated literally
    const escaped = search.replace(/[%_\\]/g, '\\$&');
    query = query.ilike('description', `%${escaped}%`);
  }

  query = query
    .order('date', { ascending: false })
    .order('created_at', { ascending: false })
    .range((page - 1) * pageSize, page * pageSize - 1);

  const { data, error, count } = await query;

  if (error) {
    logger.error('Database error fetching entries', {
      code: error.code,
    });
    throw new SupabaseQueryError('Database error fetching entries');
  }

  const totalCount = count ?? 0;
  const validatedEntries: BudgetEntry[] = [];
  if (data) {
    for (const row of data) {
      const parsed = BudgetEntryRecordSchema.safeParse(row);
      if (parsed.success) {
        validatedEntries.push(parsed.data);
      } else {
        logger.error('Invalid budget entry database row', {
          id: row.id,
          errors: parsed.error.issues,
        });
      }
    }
  }

  return {
    entries: validatedEntries,
    totalCount,
    hasMore: page * pageSize < totalCount,
  };
}

const getCachedEntries = unstable_cache(
  async (semester: string, category: string, page: number, pageSize: number) =>
    fetchEntriesFromSupabase({
      semester: semester || undefined,
      category: category || undefined,
      page,
      pageSize,
    }),
  ['budget-entries'],
  {
    tags: [BUDGET_ENTRIES_CACHE_TAG],
    revalidate: CACHE_REVALIDATE_SECONDS,
  }
);

export async function getEntries(filters?: {
  semester?: string;
  category?: string;
  search?: string;
  page?: number;       // 1-indexed page number, default 1
  pageSize?: number;   // entries per page, default 50, max 100
}): Promise<DataResult<{ entries: BudgetEntry[]; totalCount: number; hasMore: boolean }>> {
  const rawPage = filters?.page;
  const page =
    typeof rawPage === 'number' && Number.isFinite(rawPage)
      ? Math.max(1, Math.floor(rawPage))
      : 1;
  const rawPageSize = filters?.pageSize;
  const pageSize =
    typeof rawPageSize === 'number' && Number.isFinite(rawPageSize)
      ? Math.min(100, Math.max(1, Math.floor(rawPageSize)))
      : 50;
  const semester = filters?.semester || '';
  const category = filters?.category || '';
  const search = filters?.search || '';

  try {
    const data = search
      ? await fetchEntriesFromSupabase({
          semester: semester || undefined,
          category: category || undefined,
          search,
          page,
          pageSize,
        })
      : await getCachedEntries(semester, category, page, pageSize);

    return {
      status: 'ok',
      data,
    };
  } catch (err) {
    if (!(err instanceof SupabaseQueryError)) {
      logger.error('Unhandled exception fetching entries');
    }
    return { status: 'error', message: "We couldn't load budget entries. Please try again later." };
  }
}

export async function getEntry(id: string): Promise<DataResult<BudgetEntry | null>> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('budget_entries')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) {
      logger.error('Database error fetching entry', {
        id,
        code: error.code,
      });
      return { status: 'error', message: "We couldn't load this budget entry. Please try again later." };
    }

    if (!data) {
      return { status: 'ok', data: null };
    }

    const parsed = BudgetEntryRecordSchema.safeParse(data);
    if (!parsed.success) {
      logger.error('Invalid budget entry fetched', {
        id,
        errors: parsed.error.issues,
      });
      return { status: 'error', message: "We couldn't load this budget entry. Please try again later." };
    }

    return { status: 'ok', data: parsed.data };
  } catch {
    logger.error('Unhandled exception fetching entry', { id });
    return { status: 'error', message: "We couldn't load this budget entry. Please try again later." };
  }
}

const getCachedSummaryStats = unstable_cache(
  async (semester: string) => {
    const supabase = createPublicClient();
    const { data, error } = await supabase.rpc('get_summary_stats', { p_semester: semester });

    if (error) {
      logger.error('Database error fetching summary stats', {
        semester,
        code: error.code,
      });
      throw new SupabaseQueryError('Database error fetching summary stats');
    }

    if (!data || data.length === 0) {
      return { totalCollected: 0, totalSpent: 0, remainingBalance: 0 };
    }

    const row = data[0];
    const totalCollected = Number(row.total_collected);
    const totalSpent = Number(row.total_spent);
    const remainingBalance = Number(row.remaining_balance);

    if (
      Number.isNaN(totalCollected) ||
      Number.isNaN(totalSpent) ||
      Number.isNaN(remainingBalance)
    ) {
      logger.error('Invalid summary stats payload', { semester });
      throw new SupabaseQueryError('Invalid summary stats payload');
    }

    return {
      totalCollected,
      totalSpent,
      remainingBalance,
    };
  },
  ['budget-summary-stats'],
  {
    tags: [BUDGET_ENTRIES_CACHE_TAG],
    revalidate: CACHE_REVALIDATE_SECONDS,
  }
);

export async function getSummaryStats(semester?: string): Promise<DataResult<{
  totalCollected: number;
  totalSpent: number;
  remainingBalance: number;
}>> {
  if (!semester) {
    return { status: 'ok', data: { totalCollected: 0, totalSpent: 0, remainingBalance: 0 } };
  }

  try {
    const data = await getCachedSummaryStats(semester);
    return { status: 'ok', data };
  } catch (err) {
    if (!(err instanceof SupabaseQueryError)) {
      logger.error('Unhandled exception fetching summary stats', { semester });
    }
    return { status: 'error', message: "We couldn't load summary statistics. Please try again later." };
  }
}

const getCachedSemesters = unstable_cache(
  async () => {
    const supabase = createPublicClient();
    const { data, error } = await supabase.from('distinct_semesters').select('semester');

    if (error) {
      logger.error('Database error fetching semesters', {
        code: error.code,
      });
      throw new SupabaseQueryError('Database error fetching semesters');
    }

    return (data || []).map(row => row.semester);
  },
  ['budget-semesters'],
  {
    tags: [BUDGET_ENTRIES_CACHE_TAG],
    revalidate: CACHE_REVALIDATE_SECONDS,
  }
);

export async function getSemesters(): Promise<DataResult<string[]>> {
  try {
    const data = await getCachedSemesters();
    return { status: 'ok', data };
  } catch (err) {
    if (!(err instanceof SupabaseQueryError)) {
      logger.error('Unhandled exception fetching semesters');
    }
    return { status: 'error', message: "We couldn't load semester options. Please try again later." };
  }
}

const getCachedCategories = unstable_cache(
  async () => {
    const supabase = createPublicClient();
    const { data, error } = await supabase.from('distinct_categories').select('category');

    if (error) {
      logger.error('Database error fetching categories', {
        code: error.code,
      });
      throw new SupabaseQueryError('Database error fetching categories');
    }

    return (data || []).map(row => row.category);
  },
  ['budget-categories'],
  {
    tags: [BUDGET_ENTRIES_CACHE_TAG],
    revalidate: CACHE_REVALIDATE_SECONDS,
  }
);

export async function getCategories(): Promise<DataResult<string[]>> {
  try {
    const data = await getCachedCategories();
    return { status: 'ok', data };
  } catch (err) {
    if (!(err instanceof SupabaseQueryError)) {
      logger.error('Unhandled exception fetching categories');
    }
    return { status: 'error', message: "We couldn't load category options. Please try again later." };
  }
}

const getCachedLastUpdatedDate = unstable_cache(
  async (semester: string) => {
    const supabase = createPublicClient();
    let query = supabase.from('budget_entries').select('updated_at');
    if (semester) query = query.eq('semester', semester);
    query = query.order('updated_at', { ascending: false }).limit(1);
    const { data, error } = await query;

    if (error) {
      throw new SupabaseQueryError('Database error fetching last updated date');
    }

    if (!data || data.length === 0) {
      return null;
    }

    const parsed = LastUpdatedSchema.safeParse(data[0]);
    if (!parsed.success) {
      throw new SupabaseQueryError('Invalid last updated date payload');
    }

    return parsed.data.updated_at;
  },
  ['budget-last-updated'],
  {
    tags: [BUDGET_ENTRIES_CACHE_TAG],
    revalidate: CACHE_REVALIDATE_SECONDS,
  }
);

export async function getLastUpdatedDate(semester?: string): Promise<string | null> {
  try {
    return await getCachedLastUpdatedDate(semester || '');
  } catch {
    return null;
  }
}
