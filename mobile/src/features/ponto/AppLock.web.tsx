import type { ReactNode } from 'react';

export default function AppLock({ children }: {
  children: (props: { freshLogin: boolean; onSession: (signedIn: boolean) => void; onOpenSettings: () => void }) => ReactNode;
}) {
  return <>{children({ freshLogin: false, onSession: () => {}, onOpenSettings: () => {} })}</>;
}
