'use client';

import { useState, useTransition, useEffect, useRef } from 'react';
import Link from 'next/link';
import { BudgetEntry } from '@/lib/types';
import { deleteEntry, fetchEntriesAction } from '@/app/actions/entries';
import { formatCentavos } from '@/lib/format/currency';
import { formatISODate } from '@/lib/format/date';

interface EntryTableProps {
  entries: BudgetEntry[];
  hasMoreInitial?: boolean;
  semester?: string;
  initialPage?: number;
}

export default function EntryTable({
  entries,
  hasMoreInitial = false,
  semester,
  initialPage = 1,
}: EntryTableProps) {
  const [displayedEntries, setDisplayedEntries] = useState<BudgetEntry[]>(entries);
  const [currentPage, setCurrentPage] = useState(initialPage);
  const [hasMore, setHasMore] = useState(hasMoreInitial);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const confirmBtnRef = useRef<HTMLButtonElement>(null);
  const tableWrapperRef = useRef<HTMLDivElement>(null);
  const deleteBtnRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const pendingFocusTargetRef = useRef<
    { type: 'row'; id: string } | { type: 'wrapper' } | null
  >(null);

  useEffect(() => {
    if (deletingId && !isPending) {
      confirmBtnRef.current?.focus();
    }
  }, [deletingId, isPending]);

  useEffect(() => {
    if (!deletingId && pendingFocusTargetRef.current) {
      const target = pendingFocusTargetRef.current;
      pendingFocusTargetRef.current = null;
      if (target.type === 'row') {
        const btn = deleteBtnRefs.current.get(target.id);
        if (btn) {
          btn.focus();
          return;
        }
      }
      tableWrapperRef.current?.focus();
    }
  }, [deletingId, displayedEntries]);

  useEffect(() => {
    setDisplayedEntries(entries);
    setCurrentPage(initialPage);
    setHasMore(hasMoreInitial);
  }, [entries, hasMoreInitial, initialPage]);

  const loadMore = async () => {
    setIsLoadingMore(true);
    const nextPage = currentPage + 1;
    const result = await fetchEntriesAction({
      semester,
      page: nextPage,
    });
    if (result.status === 'ok') {
      setDisplayedEntries((prev) => [...prev, ...result.data.entries]);
      setCurrentPage(nextPage);
      setHasMore(result.data.hasMore);
    }
    setIsLoadingMore(false);
  };

  const handleDelete = (id: string) => {
    setError(null);
    startTransition(async () => {
      const result = await deleteEntry(id);
      if (result.success) {
        setDeletingId(null);
        setDisplayedEntries((prev) => {
          const deletedIndex = prev.findIndex((e) => e.id === id);
          const remaining = prev.filter((e) => e.id !== id);
          if (remaining.length === 0) {
            pendingFocusTargetRef.current = { type: 'wrapper' };
          } else {
            const nextIndex =
              deletedIndex >= 0 && deletedIndex < remaining.length
                ? deletedIndex
                : remaining.length - 1;
            pendingFocusTargetRef.current = {
              type: 'row',
              id: remaining[nextIndex].id,
            };
          }
          return remaining;
        });
      } else {
        setError(result.error || 'Failed to delete the entry.');
      }
    });
  };

  const trimmedSemester = semester?.trim();
  const tableCaption = trimmedSemester
    ? `Budget records for ${trimmedSemester}`
    : 'Budget records';

  return (
    <div className="w-full flex flex-col gap-sm">
      {error && (
        <div role="alert" className="p-sm bg-surface border-l-4 border-error text-error font-body-sm text-body-sm select-none" data-testid="table-error-message">
          {error}
        </div>
      )}

      <div
        ref={tableWrapperRef}
        tabIndex={-1}
        className="overflow-x-auto border border-outline"
      >
        <table className="data-table" data-testid="admin-entry-table">
          <caption className="sr-only">{tableCaption}</caption>
          <thead>
            <tr>
              <th scope="col" className="select-none">Date</th>
              <th scope="col" className="select-none">Type</th>
              <th scope="col" className="select-none">Description</th>
              <th scope="col" className="select-none">Category</th>
              <th scope="col" className="select-none amount-col text-right">Amount</th>
              <th scope="col" className="select-none">Status</th>
              <th scope="col" className="select-none text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {displayedEntries.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center text-secondary py-lg">
                  No records found in the database.
                </td>
              </tr>
            ) : (
              displayedEntries.map((entry) => {
                const isIncome = entry.type === 'income';
                const statusBadgeClass =
                  entry.status === 'paid'
                    ? 'status-badge-paid'
                    : entry.status === 'pending'
                    ? 'status-badge-pending'
                    : 'status-badge-flagged';

                const isConfirming = deletingId === entry.id;

                return (
                  <tr key={entry.id} data-testid={`entry-row-${entry.id}`}>
                    <td className="whitespace-nowrap">{formatISODate(entry.date)}</td>
                    <td className="whitespace-nowrap font-body-sm-strong select-none">
                      <span className={isIncome ? 'text-income' : 'text-expense'}>
                        {isIncome ? 'Income' : 'Expense'}
                      </span>
                    </td>
                    <td className="max-w-xs whitespace-normal break-words">
                      {entry.description}
                    </td>
                    <td className="whitespace-nowrap">{entry.category}</td>
                    <td className={`amount-col tabular-nums whitespace-nowrap font-body-sm-strong ${isIncome ? 'text-income' : 'text-expense'}`}>
                      {formatCentavos(isIncome ? entry.amount : -entry.amount, { sign: true })}
                    </td>
                    <td className="whitespace-nowrap select-none">
                      <span className={`status-badge ${statusBadgeClass}`}>
                        {entry.status}
                      </span>
                    </td>
                    <td className="whitespace-nowrap text-right">
                      {isConfirming ? (
                        <div className="flex items-center justify-end gap-xs">
                          <button
                            ref={confirmBtnRef}
                            onClick={() => handleDelete(entry.id)}
                            disabled={isPending}
                            className="btn-danger flex items-center justify-center cursor-pointer select-none text-body-sm h-12 px-sm"
                            type="button"
                            aria-label={
                              isPending
                                ? `Deleting... ${entry.description}`
                                : `Confirm Delete? ${entry.description}`
                            }
                            data-testid={`confirm-delete-${entry.id}`}
                          >
                            {isPending ? 'Deleting...' : 'Confirm Delete?'}
                          </button>
                          <button
                            onClick={() => {
                              pendingFocusTargetRef.current = {
                                type: 'row',
                                id: entry.id,
                              };
                              setDeletingId(null);
                            }}
                            disabled={isPending}
                            className="btn-ghost flex items-center justify-center cursor-pointer select-none text-body-sm h-12 px-sm"
                            type="button"
                            aria-label={`Cancel deleting ${entry.description}`}
                            data-testid={`cancel-delete-${entry.id}`}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-end gap-xs">
                          <Link
                            href={`/admin/edit/${entry.id}`}
                            className="btn-ghost flex items-center justify-center text-body-sm h-12 px-sm select-none"
                            aria-label={`Edit ${entry.description}`}
                            data-testid={`edit-btn-${entry.id}`}
                          >
                            Edit
                          </Link>
                          <button
                            ref={(el) => {
                              if (el) {
                                deleteBtnRefs.current.set(entry.id, el);
                              } else {
                                deleteBtnRefs.current.delete(entry.id);
                              }
                            }}
                            onClick={() => {
                              setError(null);
                              setDeletingId(entry.id);
                            }}
                            className="btn-ghost-danger flex items-center justify-center cursor-pointer text-body-sm h-12 px-sm select-none"
                            type="button"
                            aria-label={`Delete ${entry.description}`}
                            data-testid={`delete-btn-${entry.id}`}
                          >
                            Delete
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      {hasMore && (
        <div className="flex justify-center p-md border border-t-0 border-outline bg-surface">
          <button
            onClick={loadMore}
            disabled={isLoadingMore}
            className="btn-ghost uppercase tracking-wider font-body-sm-strong select-none"
            data-testid="admin-load-more-btn"
          >
            {isLoadingMore ? 'Loading...' : 'Load More'}
          </button>
        </div>
      )}
    </div>
  );
}
