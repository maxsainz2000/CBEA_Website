'use client';

import Link from 'next/link';

interface HeaderProps {
  isLoggedIn?: boolean;
  onLogout?: () => void;
}

export default function Header({ isLoggedIn = false, onLogout }: HeaderProps) {
  return (
    <header className="w-full min-h-12 flex flex-wrap items-center justify-between py-xs gap-xs border-b border-outline bg-background px-margin-mobile md:px-margin">
      <span className="font-headline-sm text-headline-sm text-on-background select-none">
        CBEA Student Council
      </span>
      <nav aria-label="Primary" className="flex flex-wrap items-center gap-sm">
        {isLoggedIn ? (
          <>
            <Link href="/admin" className="btn-ghost flex items-center justify-center">
              Dashboard
            </Link>
            <Link href="/admin/change-password" className="btn-ghost flex items-center justify-center">
              Change Password
            </Link>
            <button
              onClick={onLogout}
              className="btn-ghost flex items-center justify-center cursor-pointer"
              type="button"
            >
              Logout
            </button>
          </>
        ) : (
          <Link href="/admin" className="btn-ghost flex items-center justify-center">
            Admin
          </Link>
        )}
      </nav>
    </header>
  );
}
