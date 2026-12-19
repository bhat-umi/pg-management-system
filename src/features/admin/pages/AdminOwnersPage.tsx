import {
  Ban,
  Building2,
  CheckCircle2,
  Copy,
  KeyRound,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import type { CreateOwnerInput } from '@shared/schemas/auth';
import { formatDateTime } from '@shared/utils/format';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

import { getErrorMessage, normalizeError } from '@/lib/errors';
import type { AppError } from '@/lib/errors/app-error';

import { OwnerForm } from '../components/OwnerForm';
import {
  useCreateOwner,
  useDeleteOwner,
  useDisableOwner,
  useEnableOwner,
  useOwnerOverview,
  useReissueTemporaryPassword,
  useUpdateOwner,
} from '../hooks/useAdminOwners';
import type { OwnerWithPgs } from '../types';

type FormState = { mode: 'create' } | { mode: 'edit'; owner: OwnerWithPgs };

interface CredentialState {
  title: string;
  email: string;
  password: string;
}

function ownerInitialValues(owner: OwnerWithPgs): CreateOwnerInput {
  return {
    displayName: owner.displayName,
    email: owner.email,
    phone: owner.phone ?? '',
  };
}

export function AdminOwnersPage() {
  const overview = useOwnerOverview();
  const createOwner = useCreateOwner();
  const updateOwner = useUpdateOwner();
  const disableOwner = useDisableOwner();
  const enableOwner = useEnableOwner();
  const deleteOwner = useDeleteOwner();
  const reissuePassword = useReissueTemporaryPassword();

  const [formState, setFormState] = useState<FormState | null>(null);
  const [credential, setCredential] = useState<CredentialState | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const owners = overview.data ?? [];
  const rowActionPending =
    disableOwner.isPending ||
    enableOwner.isPending ||
    deleteOwner.isPending ||
    reissuePassword.isPending;

  const formError: AppError | null =
    formState?.mode === 'edit'
      ? updateOwner.error
        ? normalizeError(updateOwner.error)
        : null
      : createOwner.error
        ? normalizeError(createOwner.error)
        : null;
  const formPending = formState?.mode === 'edit' ? updateOwner.isPending : createOwner.isPending;

  const openCreateForm = () => {
    createOwner.reset();
    updateOwner.reset();
    setFormState({ mode: 'create' });
    setNotice(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openEditForm = (owner: OwnerWithPgs) => {
    createOwner.reset();
    updateOwner.reset();
    setFormState({ mode: 'edit', owner });
    setNotice(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const closeForm = () => {
    setFormState(null);
    createOwner.reset();
    updateOwner.reset();
  };

  const handleFormSubmit = async (values: CreateOwnerInput) => {
    if (!formState) {
      return;
    }

    if (formState.mode === 'edit') {
      const result = await updateOwner.mutateAsync({
        uid: formState.owner.uid,
        input: values,
      });
      setFormState(null);
      setCredential(null);
      setNotice(`${result.owner.displayName} was updated.`);
      toast.success('Owner updated.');
      return;
    }

    const result = await createOwner.mutateAsync(values);
    setFormState(null);

    if (result.temporaryPassword) {
      setNotice(null);
      setCredential({
        title: `Temporary password for ${result.owner.displayName}`,
        email: result.owner.email,
        password: result.temporaryPassword,
      });
      toast.success('Owner created.');
      return;
    }

    setCredential(null);
    setNotice(
      `${result.owner.displayName} was already created by an earlier request. Reissue a temporary password if needed.`,
    );
    toast.info('This owner already exists.');
  };

  const handleToggleStatus = async (owner: OwnerWithPgs) => {
    try {
      if (owner.status === 'active') {
        await disableOwner.mutateAsync(owner.uid);
        toast.success(`${owner.displayName} was disabled.`);
      } else {
        await enableOwner.mutateAsync(owner.uid);
        toast.success(`${owner.displayName} was enabled.`);
      }
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleReissuePassword = async (owner: OwnerWithPgs) => {
    const confirmed = window.confirm(
      `Reset the password for ${owner.displayName}? Their current sessions will be signed out.`,
    );
    if (!confirmed) {
      return;
    }

    try {
      const result = await reissuePassword.mutateAsync(owner.uid);
      setNotice(null);
      setCredential({
        title: `New temporary password for ${result.owner.displayName}`,
        email: result.owner.email,
        password: result.temporaryPassword,
      });
      toast.success('Temporary password generated.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleDeleteOwner = async (owner: OwnerWithPgs) => {
    if (owner.pgs.length > 0) {
      toast.error('Delete the owner’s PGs before deleting the owner.');
      return;
    }

    const confirmed = window.confirm(
      `Delete ${owner.displayName} (${owner.email})? This cannot be undone.`,
    );
    if (!confirmed) {
      return;
    }

    try {
      await deleteOwner.mutateAsync(owner.uid);
      if (formState?.mode === 'edit' && formState.owner.uid === owner.uid) {
        closeForm();
      }
      setCredential((current) => (current?.email === owner.email ? null : current));
      setNotice(`${owner.displayName} was deleted.`);
      toast.success('Owner deleted.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleCopyPassword = async () => {
    if (!credential) {
      return;
    }

    try {
      await navigator.clipboard.writeText(credential.password);
      toast.success('Temporary password copied.');
    } catch {
      toast.error('Could not copy. Select the password and copy it manually.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">PG Owners</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Create owner accounts and control who can sign in. Owners manage their own PGs and
            tenant data.
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Refresh owners"
            title="Refresh owners"
            onClick={() => void overview.refetch()}
            disabled={overview.isFetching}
          >
            <RefreshCw
              className={overview.isFetching ? 'animate-spin' : undefined}
              aria-hidden="true"
            />
          </Button>
          <Button type="button" onClick={openCreateForm} disabled={formState?.mode === 'create'}>
            <Plus aria-hidden="true" />
            Add owner
          </Button>
        </div>
      </div>

      {formState && (
        <Card>
          <CardHeader>
            <CardTitle>{formState.mode === 'edit' ? 'Edit owner' : 'Add a PG Owner'}</CardTitle>
            <CardDescription>
              {formState.mode === 'edit'
                ? 'Changes to the name also update the owner name shown on the owner’s PGs.'
                : 'The owner gets a temporary password and must change it at first sign-in.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <OwnerForm
              key={formState.mode === 'edit' ? formState.owner.uid : 'new-owner'}
              mode={formState.mode}
              initialValues={
                formState.mode === 'edit' ? ownerInitialValues(formState.owner) : undefined
              }
              isPending={formPending}
              error={formError}
              onSubmit={handleFormSubmit}
              onCancel={closeForm}
            />
          </CardContent>
        </Card>
      )}

      {credential && (
        <Alert variant="warning">
          <AlertTitle>{credential.title}</AlertTitle>
          <AlertDescription>
            <p>Share these details securely. The temporary password is shown only once.</p>
            <div className="mt-3 rounded-md border bg-background/80 p-3 text-foreground">
              <p className="text-xs text-muted-foreground">Email</p>
              <p className="break-all text-sm font-medium">{credential.email}</p>
              <p className="mt-3 text-xs text-muted-foreground">Temporary password</p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <code className="rounded bg-muted px-2 py-1 text-sm font-semibold tracking-wide">
                  {credential.password}
                </code>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    void handleCopyPassword();
                  }}
                >
                  <Copy aria-hidden="true" />
                  Copy
                </Button>
              </div>
            </div>
            <p className="mt-2 text-xs">
              The owner must change this password at first sign-in. You cannot view it again.
            </p>
          </AlertDescription>
        </Alert>
      )}

      {notice && (
        <Alert variant="success">
          <AlertTitle>Owner accounts</AlertTitle>
          <AlertDescription className="flex items-start justify-between gap-3">
            <span>{notice}</span>
            <button
              type="button"
              className="rounded-sm p-0.5 opacity-70 hover:opacity-100"
              aria-label="Dismiss notice"
              onClick={() => setNotice(null)}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </AlertDescription>
        </Alert>
      )}

      {overview.isLoading ? (
        <div className="space-y-3" aria-label="Loading owners">
          {[0, 1, 2].map((item) => (
            <div key={item} className="h-44 animate-pulse rounded-xl border bg-card" />
          ))}
        </div>
      ) : overview.isError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not load owners</AlertTitle>
          <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>{normalizeError(overview.error).message}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void overview.refetch()}
            >
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : owners.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-accent-foreground">
              <Users className="h-6 w-6" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-lg font-semibold">No PG Owners yet</h2>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              Create the first owner account. Share the temporary password securely. The owner can
              then sign in and add a PG.
            </p>
            <Button type="button" className="mt-5" onClick={openCreateForm}>
              <UserPlus aria-hidden="true" />
              Add first owner
            </Button>
          </CardContent>
        </Card>
      ) : (
        <ul className="space-y-3" aria-label="PG Owners">
          {owners.map((owner) => {
            const isActive = owner.status === 'active';
            return (
              <li key={owner.uid}>
                <Card>
                  <CardContent className="p-5">
                    <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                      <div className="min-w-0 flex-1 space-y-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base font-semibold tracking-tight">
                            {owner.displayName}
                          </h2>
                          <Badge variant={isActive ? 'success' : 'destructive'}>
                            {isActive ? 'Active' : 'Disabled'}
                          </Badge>
                          {isActive && owner.mustChangePassword && (
                            <Badge variant="warning">Password change pending</Badge>
                          )}
                        </div>

                        <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2 xl:grid-cols-3">
                          <div className="min-w-0">
                            <dt className="text-xs text-muted-foreground">Email</dt>
                            <dd className="truncate font-medium">{owner.email}</dd>
                          </div>
                          <div>
                            <dt className="text-xs text-muted-foreground">Phone</dt>
                            <dd className="font-medium">{owner.phone ?? 'Not added'}</dd>
                          </div>
                          <div>
                            <dt className="text-xs text-muted-foreground">Added</dt>
                            <dd className="font-medium">{formatDateTime(owner.createdAt)}</dd>
                          </div>
                        </dl>

                        <div>
                          <p className="mb-1.5 text-xs font-medium text-muted-foreground">
                            PGs ({owner.pgs.length})
                          </p>
                          {owner.pgs.length === 0 ? (
                            <p className="text-sm text-muted-foreground">No PGs yet.</p>
                          ) : (
                            <ul className="flex flex-wrap gap-1.5">
                              {owner.pgs.map((pg) => (
                                <li key={pg.id}>
                                  <Badge
                                    variant="outline"
                                    className="max-w-full gap-1.5 py-1 font-medium"
                                  >
                                    <Building2
                                      className="h-3.5 w-3.5 shrink-0"
                                      aria-hidden="true"
                                    />
                                    <span className="truncate">{pg.name}</span>
                                    {pg.status === 'archived' && (
                                      <span className="text-muted-foreground">(archived)</span>
                                    )}
                                  </Badge>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap gap-2 lg:max-w-[22rem] lg:justify-end">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openEditForm(owner)}
                          disabled={rowActionPending}
                        >
                          <Pencil aria-hidden="true" />
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void handleToggleStatus(owner)}
                          disabled={rowActionPending}
                        >
                          {isActive ? (
                            <Ban aria-hidden="true" />
                          ) : (
                            <CheckCircle2 aria-hidden="true" />
                          )}
                          {isActive ? 'Disable' : 'Enable'}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void handleReissuePassword(owner)}
                          disabled={rowActionPending}
                          title="Generate a new temporary password"
                        >
                          <KeyRound aria-hidden="true" />
                          Temp password
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                          onClick={() => void handleDeleteOwner(owner)}
                          disabled={rowActionPending || owner.pgs.length > 0}
                          title={
                            owner.pgs.length > 0
                              ? 'Delete the owner’s PGs before deleting the owner'
                              : 'Delete owner'
                          }
                        >
                          <Trash2 aria-hidden="true" />
                          Delete
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
