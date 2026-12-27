import type { Metadata } from 'next';
import { Suspense } from 'react';
import Header from './components/Header';
import SummaryStats from './components/SummaryStats';
import ClientFilters from './components/ClientFilters';
import BudgetEntryList from './components/BudgetEntryList';
import ErrorBanner from './components/ErrorBanner';
import { getEntries, getSummaryStats, getSemesters, getCategories, getLastUpdatedDate } from '../lib/data/entries';

// This page reads searchParams (a Dynamic API in Next.js 15), which forces
// dynamic rendering. No ISR/revalidate is possible without PPR + Suspense.
// See AUDIT-v2 §7 N1 for details.


export const metadata: Metadata = {
  title: 'Budget Transparency | CBEA Budget Transparency Portal',
};

interface SearchParams {
  search?: string;
  semester?: string;
  category?: string;
  page?: string;
}

interface PageProps {
  searchParams: Promise<SearchParams>;
}

export async function HomepageContent({ searchParams }: PageProps) {
  const params = await searchParams;
  const search = params.search || '';
  const semester = params.semester || '';
  const category = params.category || '';
  const page = Number(params.page) || 1;

  // Fetch semesters and categories list to populate the filters
  const semestersResult = await getSemesters();
  if (semestersResult.status === 'error') {
    return <ErrorBanner message={semestersResult.message} />;
  }
  const semestersList = semestersResult.data;
  
  // Default to the first semester if none is specified in the URL
  const activeSemester = semester || semestersList[0] || '1st Sem';

  // Fetch entries, summary statistics, categories, and last updated date in parallel
  const [entriesResult, statsResult, categoriesResult, lastUpdated] = await Promise.all([
    getEntries({
      semester: activeSemester,
      category: category && category !== 'All' ? category : undefined,
      search: search || undefined,
      page,
    }),
    getSummaryStats(activeSemester),
    getCategories(),
    getLastUpdatedDate(activeSemester),
  ]);

  if (entriesResult.status === 'error' || statsResult.status === 'error' || categoriesResult.status === 'error') {
    return <ErrorBanner message="We couldn't load budget data. Please try again later." />;
  }

  const entries = entriesResult.data.entries;
  const hasMore = entriesResult.data.hasMore;
  const stats = statsResult.data;
  const categoriesList = categoriesResult.data;
  const asOfDate = lastUpdated
    ? new Date(lastUpdated).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'Asia/Manila',
      })
    : 'No data published yet';

  return (
    <div className="flex flex-col gap-lg w-full">
      {/* Summary Stats Cards */}
      <section aria-label="Financial Summary Stats">
        <SummaryStats
          totalCollected={stats.totalCollected}
          totalSpent={stats.totalSpent}
          remainingBalance={stats.remainingBalance}
          asOfDate={`as of ${asOfDate}`}
        />
      </section>

      {/* Interactive Filters (Semesters & Categories & Search) */}
      <section aria-label="Filters">
        <ClientFilters
          semesters={semestersList}
          categories={categoriesList}
          initialSemester={activeSemester}
          initialCategory={category}
          initialSearch={search}
        />
      </section>

      {/* Budget Entries List with Slide-in Fade Animation */}
      <section aria-label="Budget Entries" className="animate-slide-in-fade" key={`${activeSemester}-${category}-${search}-${page}`}>
        <h2 className="font-label-caps text-label-caps text-secondary uppercase tracking-label-caps mb-sm select-none">
          Budget Entries for {activeSemester}
        </h2>
        <BudgetEntryList
          entries={entries}
          hasMoreInitial={hasMore}
          semester={activeSemester}
          category={category && category !== 'All' ? category : undefined}
          search={search || undefined}
          initialPage={page}
          emptyMessage={`No budget entries found for ${activeSemester}${category && category !== 'All' ? ` in category "${category}"` : ''}${search ? ` matching "${search}"` : ''}.`}
        />
      </section>
    </div>
  );
}

export default function Homepage({ searchParams }: PageProps) {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Shared Portal Header */}
      <Header isLoggedIn={false} />

      {/* Main Content Area */}
      <main id="main-content" tabIndex={-1} className="flex-1 w-full max-w-5xl mx-auto px-margin-mobile md:px-margin py-lg md:py-xl flex flex-col gap-lg focus:outline-none">
        {/* Page Title Header */}
        <header className="flex flex-col gap-xs mb-sm">
          <span className="font-label-caps text-label-caps text-primary uppercase tracking-label-caps select-none">
            Public Transparency Portal
          </span>
          <h1 className="font-headline-display text-headline-display font-light text-on-background leading-headline-display tracking-tight">
            CBEA Student Council Budget Transparency
          </h1>
        </header>

        {/* Suspense Wrapper to handle loading states cleanly */}
        <Suspense
          fallback={
            <div className="flex flex-col gap-lg w-full py-xl items-center justify-center text-secondary select-none" data-testid="fallback-loader">
              <div className="w-8 h-8 border-4 border-outline border-t-primary rounded-full animate-spin mb-sm" />
              <span className="font-caption text-caption">Loading database records...</span>
            </div>
          }
        >
          <HomepageContent searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}
