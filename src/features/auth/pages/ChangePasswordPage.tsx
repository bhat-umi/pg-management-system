import { LogOut } from 'lucide-react';

import { LOGIN_PATH } from '@shared/utils/authRouting';

import { Button } from '@/components/ui/button';

import { ChangePasswordForm } from '../components/ChangePasswordForm';
import { useSignOut } from '../hooks/useSignOut';

export function ChangePasswordPage() {
  const { signOut, isPending } = useSignOut(LOGIN_PATH);

  return (
    <div>
      <ChangePasswordForm />
      <div className="mt-6 border-t pt-4 text-center">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => signOut()}
          disabled={isPending}
        >
          <LogOut aria-hidden="true" />
          {isPending ? 'Signing out…' : 'Sign out'}
        </Button>
      </div>
    </div>
  );
}
