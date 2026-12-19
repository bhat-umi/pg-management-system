import { RefreshCw, Settings } from 'lucide-react';
import { toast } from 'sonner';

import {
  parsePgSettingsForm,
  type PgSettingsFormInput,
  type UpdatePgFormInput,
} from '@shared/schemas/pg';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

import { normalizeError } from '@/lib/errors';

import { usePg } from '../hooks/usePg';
import { usePgDetails, useUpdatePg, useUpdatePgSettings } from '../hooks/usePgMutations';
import { PgProfileForm } from '../components/PgProfileForm';
import { PgSettingsForm } from '../components/PgSettingsForm';

export function PgSettingsPage() {
  const { selectedPgId } = usePg();
  const detailsQuery = usePgDetails(selectedPgId);
  const updatePg = useUpdatePg();
  const updateSettings = useUpdatePgSettings();

  if (!selectedPgId) {
    return null;
  }

  const pg = detailsQuery.data;
  const loadError = detailsQuery.error ? normalizeError(detailsQuery.error) : null;
  const profileError = updatePg.error ? normalizeError(updatePg.error) : null;
  const settingsError = updateSettings.error ? normalizeError(updateSettings.error) : null;

  const handleProfileSubmit = async (values: UpdatePgFormInput) => {
    try {
      const updated = await updatePg.mutateAsync({ pgId: selectedPgId, input: values });
      toast.success(`${updated.name} was updated.`);
    } catch {
      // PgProfileForm shows the mapped server error.
    }
  };

  const handleSettingsSubmit = async (values: PgSettingsFormInput) => {
    const settings = parsePgSettingsForm(values);
    if (!settings) {
      return;
    }

    try {
      await updateSettings.mutateAsync({ pgId: selectedPgId, settings });
      toast.success('PG settings saved.');
    } catch {
      // PgSettingsForm shows the mapped server error.
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">PG settings</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Update the PG profile, rent due day, and reminder settings.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Refresh PG settings"
          title="Refresh PG settings"
          onClick={() => void detailsQuery.refetch()}
          disabled={detailsQuery.isFetching}
        >
          <RefreshCw
            className={detailsQuery.isFetching ? 'animate-spin' : undefined}
            aria-hidden="true"
          />
        </Button>
      </div>

      {detailsQuery.isLoading ? (
        <div className="space-y-4" aria-label="Loading PG settings">
          {[0, 1].map((item) => (
            <div key={item} className="h-72 animate-pulse rounded-xl border bg-card" />
          ))}
        </div>
      ) : loadError ? (
        <Alert variant="destructive">
          <AlertTitle>Could not load PG settings</AlertTitle>
          <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>{loadError.message}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void detailsQuery.refetch()}
            >
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : !pg ? (
        <Alert>
          <AlertTitle>PG settings are not available</AlertTitle>
          <AlertDescription>Select another PG or refresh the page.</AlertDescription>
        </Alert>
      ) : (
        <>
          <Card>
            <CardHeader>
              <span className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                <Settings className="h-5 w-5" aria-hidden="true" />
              </span>
              <CardTitle>PG profile</CardTitle>
              <CardDescription>
                The name and contact number appear on PG screens and tenant documents.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <PgProfileForm
                key={`profile-${pg.id}`}
                initialValues={{
                  name: pg.name,
                  contactNumber: pg.contactNumber,
                  address: {
                    line1: pg.address.line1,
                    line2: pg.address.line2 ?? '',
                    city: pg.address.city,
                    state: pg.address.state,
                    pincode: pg.address.pincode,
                    country: pg.address.country,
                  },
                }}
                isPending={updatePg.isPending}
                error={profileError}
                onSubmit={handleProfileSubmit}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Rent and reminders</CardTitle>
              <CardDescription>
                These settings apply to bills and reminders for this PG.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <PgSettingsForm
                key={`settings-${pg.id}`}
                initialValues={{
                  timezone: pg.settings.timezone,
                  rentDueDay: pg.settings.rentDueDay,
                  remindersEnabled: pg.settings.remindersEnabled,
                  reminderDaysBeforeInput: pg.settings.reminderDaysBefore.join(', '),
                }}
                isPending={updateSettings.isPending}
                error={settingsError}
                onSubmit={handleSettingsSubmit}
              />
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
