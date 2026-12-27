import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getOfficer } from '@/lib/auth/session';
import AdminHeader from '../components/AdminHeader';
import EntryForm from '../components/EntryForm';

export const metadata: Metadata = {
  title: 'Create Entry',
};

export const dynamic = 'force-dynamic';

export default async function NewEntryPage() {
  const officer = await getOfficer();
  if (!officer) {
    redirect('/login');
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <AdminHeader />

      <main id="main-content" tabIndex={-1} className="flex-1 w-full max-w-5xl mx-auto px-margin-mobile md:px-margin py-lg md:py-xl flex flex-col gap-lg focus:outline-none">
        <header className="flex flex-col gap-xs mb-sm w-full max-w-xl mx-auto">
          <span className="font-label-caps text-label-caps text-primary uppercase tracking-label-caps select-none">
            Administrative Access
          </span>
          <h1 className="font-headline-display text-headline-display font-light text-on-background leading-headline-display tracking-tight">
            Create Entry
          </h1>
        </header>

        <EntryForm />
      </main>
    </div>
  );
}
