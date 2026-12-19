import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, Check, Loader2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useForm, type FieldPath } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import { PG_LIMITS } from '@shared/constants/pg';
import { createPgFormSchema, type CreatePgFormInput } from '@shared/schemas/pg';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import { normalizeError } from '@/lib/errors';
import { cn } from '@/lib/utils';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { usePg } from '../hooks/usePg';
import { useCreatePg } from '../hooks/usePgMutations';

const STEP_TITLES = ['PG details', 'Address', 'Review'] as const;
const STEP_FIELDS: FieldPath<CreatePgFormInput>[][] = [
  ['name', 'contactNumber', 'floorCount'],
  ['address.line1', 'address.line2', 'address.city', 'address.state', 'address.pincode'],
];
const FLOOR_OPTIONS = Array.from({ length: PG_LIMITS.maxFloors }, (_, index) => index + 1);
const SELECT_CLASS =
  'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive';

const DEFAULT_VALUES: CreatePgFormInput = {
  name: '',
  contactNumber: '',
  floorCount: 1,
  address: {
    line1: '',
    line2: '',
    city: '',
    state: '',
    pincode: '',
    country: 'India',
  },
};

export function PgNewPage() {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { activePgs, selectPg, error: pgsError } = usePg();
  const createPg = useCreatePg();

  const [step, setStep] = useState(0);
  const [createdPgId, setCreatedPgId] = useState<string | null>(null);
  const [createdPgName, setCreatedPgName] = useState('');

  const {
    register,
    handleSubmit,
    trigger,
    getValues,
    setError,
    formState: { errors },
  } = useForm<CreatePgFormInput>({
    resolver: zodResolver(createPgFormSchema),
    defaultValues: DEFAULT_VALUES,
  });

  const error = createPg.error ? normalizeError(createPg.error) : null;

  useEffect(() => {
    if (!error?.fieldErrors) {
      return;
    }

    for (const [field, message] of Object.entries(error.fieldErrors)) {
      if (
        field === 'name' ||
        field === 'contactNumber' ||
        field === 'floorCount' ||
        field.startsWith('address.')
      ) {
        setError(field as FieldPath<CreatePgFormInput>, { type: 'server', message });
      }
    }
  }, [error, setError]);

  useEffect(() => {
    if (!createdPgId) {
      return;
    }

    const profileHasPg = profile?.pgIds.includes(createdPgId) ?? false;
    const activePgExists = activePgs.some((pg) => pg.id === createdPgId);

    if (profileHasPg && activePgExists) {
      selectPg(createdPgId);
      navigate('/app/rooms', { replace: true });
    }
  }, [createdPgId, profile, activePgs, selectPg, navigate]);

  const goNext = async () => {
    const fields = STEP_FIELDS[step];
    if (!fields) {
      return;
    }

    const valid = await trigger(fields);
    if (valid) {
      setStep((current) => Math.min(2, current + 1));
    }
  };

  const submit = async (values: CreatePgFormInput) => {
    try {
      const pg = await createPg.mutateAsync(values);
      setCreatedPgName(pg.name);
      setCreatedPgId(pg.id);
      toast.success(`${pg.name} was created.`);
    } catch {
      // The mapped server error is shown in the alert and field messages.
    }
  };

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (step < 2) {
      void goNext();
      return;
    }
    void handleSubmit(submit)();
  };

  if (createdPgId) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">PG created</h1>
          <p className="text-sm text-muted-foreground">
            {createdPgName || 'Your PG'} is ready. Opening the room setup…
          </p>
        </div>

        {pgsError ? (
          <Alert variant="destructive">
            <AlertTitle>Could not open the new PG</AlertTitle>
            <AlertDescription className="space-y-3">
              <p>{pgsError.message}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => window.location.reload()}
              >
                Refresh page
              </Button>
            </AlertDescription>
          </Alert>
        ) : (
          <Card>
            <CardContent className="flex items-center gap-3 p-6 text-sm text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin text-primary" aria-hidden="true" />
              <span>Loading your new PG and selecting it…</span>
            </CardContent>
          </Card>
        )}
      </div>
    );
  }

  const values = getValues();

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Set up a PG</h1>
        <p className="text-sm text-muted-foreground">
          Add your PG details, address, and number of floors. You can add rooms next.
        </p>
      </div>

      <ol className="flex flex-wrap gap-2" aria-label="Setup steps">
        {STEP_TITLES.map((title, index) => {
          const complete = index < step;
          const current = index === step;
          return (
            <li key={title} className="flex items-center gap-2">
              <span
                className={cn(
                  'flex h-7 w-7 items-center justify-center rounded-full border text-xs font-semibold',
                  current && 'border-primary bg-primary text-primary-foreground',
                  complete && 'border-primary bg-accent text-accent-foreground',
                  !current && !complete && 'text-muted-foreground',
                )}
                aria-hidden="true"
              >
                {complete ? <Check className="h-3.5 w-3.5" /> : index + 1}
              </span>
              <span
                className={cn(
                  'text-xs font-medium sm:text-sm',
                  current ? 'text-foreground' : 'text-muted-foreground',
                )}
                aria-current={current ? 'step' : undefined}
              >
                {title}
              </span>
              {index < STEP_TITLES.length - 1 && (
                <span className="mx-1 hidden h-px w-6 bg-border sm:block" aria-hidden="true" />
              )}
            </li>
          );
        })}
      </ol>

      <Card>
        <CardHeader>
          <span className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-accent text-accent-foreground">
            <Building2 className="h-5 w-5" aria-hidden="true" />
          </span>
          <CardTitle>{STEP_TITLES[step]}</CardTitle>
          <CardDescription>
            {step === 0 && 'This name appears in your workspace and on tenant documents.'}
            {step === 1 && 'Use the full postal address of the PG.'}
            {step === 2 && 'Check the details before creating the PG.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-5" onSubmit={handleFormSubmit} noValidate>
            {error && (
              <Alert variant="destructive">
                <AlertTitle>Could not create the PG</AlertTitle>
                <AlertDescription>{error.message}</AlertDescription>
              </Alert>
            )}

            {step === 0 && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="pg-name">PG name</Label>
                  <Input
                    id="pg-name"
                    autoComplete="organization"
                    placeholder="For example, Sunrise PG"
                    aria-invalid={Boolean(errors.name)}
                    {...register('name')}
                  />
                  {errors.name && (
                    <p className="text-xs font-medium text-destructive">{errors.name.message}</p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="pg-contact">Contact number</Label>
                  <Input
                    id="pg-contact"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="+919876543210"
                    aria-invalid={Boolean(errors.contactNumber)}
                    aria-describedby="pg-contact-hint"
                    {...register('contactNumber')}
                  />
                  {errors.contactNumber ? (
                    <p className="text-xs font-medium text-destructive">
                      {errors.contactNumber.message}
                    </p>
                  ) : (
                    <p id="pg-contact-hint" className="text-xs text-muted-foreground">
                      Include the country code.
                    </p>
                  )}
                </div>

                <div className="space-y-2 sm:max-w-xs">
                  <Label htmlFor="pg-floors">Number of floors</Label>
                  <select
                    id="pg-floors"
                    className={SELECT_CLASS}
                    aria-invalid={Boolean(errors.floorCount)}
                    aria-describedby="pg-floors-hint"
                    {...register('floorCount', { valueAsNumber: true })}
                  >
                    {FLOOR_OPTIONS.map((count) => (
                      <option key={count} value={count}>
                        {count} {count === 1 ? 'floor' : 'floors'}
                      </option>
                    ))}
                  </select>
                  {errors.floorCount ? (
                    <p className="text-xs font-medium text-destructive">
                      {errors.floorCount.message}
                    </p>
                  ) : (
                    <p id="pg-floors-hint" className="text-xs text-muted-foreground">
                      Floor 0 is the Ground Floor. You can change this later if a floor has no
                      rooms.
                    </p>
                  )}
                </div>
              </div>
            )}

            {step === 1 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="pg-address-line1">Address line 1</Label>
                  <Input
                    id="pg-address-line1"
                    autoComplete="address-line1"
                    placeholder="Building name and street"
                    aria-invalid={Boolean(errors.address?.line1)}
                    {...register('address.line1')}
                  />
                  {errors.address?.line1 && (
                    <p className="text-xs font-medium text-destructive">
                      {errors.address.line1.message}
                    </p>
                  )}
                </div>

                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="pg-address-line2">Address line 2 (optional)</Label>
                  <Input
                    id="pg-address-line2"
                    autoComplete="address-line2"
                    placeholder="Area, landmark"
                    aria-invalid={Boolean(errors.address?.line2)}
                    {...register('address.line2')}
                  />
                  {errors.address?.line2 && (
                    <p className="text-xs font-medium text-destructive">
                      {errors.address.line2.message}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="pg-city">City</Label>
                  <Input
                    id="pg-city"
                    autoComplete="address-level2"
                    aria-invalid={Boolean(errors.address?.city)}
                    {...register('address.city')}
                  />
                  {errors.address?.city && (
                    <p className="text-xs font-medium text-destructive">
                      {errors.address.city.message}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="pg-state">State</Label>
                  <Input
                    id="pg-state"
                    autoComplete="address-level1"
                    aria-invalid={Boolean(errors.address?.state)}
                    {...register('address.state')}
                  />
                  {errors.address?.state && (
                    <p className="text-xs font-medium text-destructive">
                      {errors.address.state.message}
                    </p>
                  )}
                </div>

                <div className="space-y-2 sm:max-w-xs">
                  <Label htmlFor="pg-pincode">PIN code</Label>
                  <Input
                    id="pg-pincode"
                    inputMode="numeric"
                    autoComplete="postal-code"
                    maxLength={6}
                    placeholder="560001"
                    aria-invalid={Boolean(errors.address?.pincode)}
                    {...register('address.pincode')}
                  />
                  {errors.address?.pincode && (
                    <p className="text-xs font-medium text-destructive">
                      {errors.address.pincode.message}
                    </p>
                  )}
                </div>
              </div>
            )}

            {step === 2 && (
              <dl className="grid gap-x-8 gap-y-4 rounded-lg border bg-muted/30 p-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted-foreground">PG name</dt>
                  <dd className="mt-0.5 font-medium">{values.name}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Contact number</dt>
                  <dd className="mt-0.5 font-medium">{values.contactNumber}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Floors</dt>
                  <dd className="mt-0.5 font-medium">
                    {values.floorCount} {values.floorCount === 1 ? 'floor' : 'floors'} (Ground Floor
                    to Floor {Math.max(0, values.floorCount - 1)})
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-muted-foreground">Address</dt>
                  <dd className="mt-0.5 font-medium">
                    {values.address.line1}
                    {values.address.line2 ? `, ${values.address.line2}` : ''}, {values.address.city}
                    , {values.address.state} {values.address.pincode}, {values.address.country}
                  </dd>
                </div>
              </dl>
            )}

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
              <div>
                {step > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setStep((current) => Math.max(0, current - 1))}
                    disabled={createPg.isPending}
                  >
                    Back
                  </Button>
                )}
              </div>
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                {step < 2 ? (
                  <Button type="button" onClick={() => void goNext()}>
                    Continue
                  </Button>
                ) : (
                  <Button type="submit" disabled={createPg.isPending}>
                    {createPg.isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
                    {createPg.isPending ? 'Creating PG…' : 'Create PG'}
                  </Button>
                )}
              </div>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
