'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import LifeGoalOnboarding from './LifeGoalOnboarding';
import PolicyNotice from './PolicyNotice';

// '/s/' is a shared link, which opens without an account ('/sharing' does not match it).
const PUBLIC_PATHS = ['/auth', '/s/', '/pricing'];

export default function AppChrome({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));

  useEffect(() => {
    if (loading || isPublic || user) return;
    router.replace('/auth');
  }, [user, loading, isPublic, router]);

  if (isPublic) {
    return <>{children}</>;
  }

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <LifeGoalOnboarding key={user.id} userId={user.id}>
      {children}
      {/* Home only: closing it refreshes the account, which would reload the Profile form. */}
      {pathname === '/' && <PolicyNotice user={user} />}
    </LifeGoalOnboarding>
  );
}
