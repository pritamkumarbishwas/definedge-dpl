import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Controller, useForm } from 'react-hook-form'
import { useEffect } from 'react'
import { z } from 'zod'

import { FormDialog } from '@/components/forms/form-dialog'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { useToast } from '@/components/ui/toast'
import { getServices, type MatchInput } from '@/services'
import type { Match, MatchFormat } from '@/types/domain'

const FORMAT_OPTIONS = [
  { value: 'T10', label: 'T10' },
  { value: 'T20', label: 'T20' },
  { value: 'ODI', label: 'ODI' },
  { value: 'CUSTOM', label: 'Custom' },
] as const

const DEFAULT_OVERS: Record<MatchFormat, string> = {
  T10: '10',
  T20: '20',
  ODI: '50',
  CUSTOM: '',
}

const matchSchema = z
  .object({
    teamAId: z.string().min(1, 'Select the first team'),
    teamBId: z.string().min(1, 'Select the opposing team'),
    venue: z
      .string()
      .trim()
      .min(1, 'Venue is required')
      .max(80, 'Keep the venue under 80 characters'),
    city: z
      .string()
      .trim()
      .max(60, 'Keep the city under 60 characters')
      .optional()
      .or(z.literal('')),
    startsAt: z
      .string()
      .min(1, 'Start date and time is required')
      .refine((value) => !Number.isNaN(Date.parse(value)), {
        message: 'Enter a valid date and time',
      }),
    format: z.enum(['T10', 'T20', 'ODI', 'CUSTOM']),
    oversLimit: z.string(),
    tournamentId: z.string(),
    scorerUserId: z.string(),
  })
  .refine((values) => values.teamAId !== values.teamBId, {
    message: 'A match needs two different teams',
    path: ['teamBId'],
  })
  .refine(
    (values) =>
      values.oversLimit === '' ||
      (/^\d+$/.test(values.oversLimit) && Number(values.oversLimit) > 0),
    {
      message: 'Overs limit must be a positive whole number',
      path: ['oversLimit'],
    },
  )

type MatchFormValues = z.infer<typeof matchSchema>

/** ISO timestamp → value for <input type="datetime-local"> (local time). */
function isoToLocalInput(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function defaultStartsAt(): string {
  const date = new Date()
  date.setDate(date.getDate() + 7)
  date.setHours(9, 30, 0, 0)
  return isoToLocalInput(date.toISOString())
}

function toValues(match?: Match): MatchFormValues {
  if (!match) {
    return {
      teamAId: '',
      teamBId: '',
      venue: '',
      city: '',
      startsAt: defaultStartsAt(),
      format: 'T20',
      oversLimit: DEFAULT_OVERS.T20,
      tournamentId: '',
      scorerUserId: '',
    }
  }
  return {
    teamAId: match.teamAId,
    teamBId: match.teamBId,
    venue: match.venue,
    city: match.city ?? '',
    startsAt: isoToLocalInput(match.startsAt),
    format: match.format,
    oversLimit: match.oversLimit == null ? '' : String(match.oversLimit),
    tournamentId: match.tournamentId ?? '',
    scorerUserId: match.scorerUserId ?? '',
  }
}

export interface MatchFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Present when editing an existing match. */
  match?: Match
  onSaved?: (match: Match) => void
}

export function MatchFormDialog({
  open,
  onOpenChange,
  match,
  onSaved,
}: MatchFormDialogProps) {
  const { toast } = useToast()
  const isEdit = Boolean(match)

  const { data: teams } = useQuery({
    queryKey: ['teams'],
    queryFn: () => getServices().teams.list(),
    enabled: open,
  })
  const { data: tournaments } = useQuery({
    queryKey: ['tournaments'],
    queryFn: () => getServices().tournaments.list(),
    enabled: open,
  })
  const { data: users } = useQuery({
    queryKey: ['users'],
    queryFn: () => getServices().users.list(),
    enabled: open,
  })

  const {
    register,
    handleSubmit,
    control,
    reset,
    setValue,
    setError,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<MatchFormValues>({
    resolver: zodResolver(matchSchema),
    mode: 'onTouched',
    defaultValues: toValues(match),
  })

  useEffect(() => {
    if (open) reset(toValues(match))
  }, [open, match, reset])

  const mutation = useMutation({
    mutationFn: (values: MatchFormValues) => {
      const input: MatchInput = {
        teamAId: values.teamAId,
        teamBId: values.teamBId,
        venue: values.venue,
        city: values.city || undefined,
        startsAt: new Date(values.startsAt).toISOString(),
        format: values.format,
        oversLimit: values.oversLimit === '' ? null : Number(values.oversLimit),
        tournamentId: values.tournamentId || undefined,
        scorerUserId: values.scorerUserId || undefined,
      }
      return isEdit && match
        ? getServices().matches.update(match.id, input)
        : getServices().matches.create(input)
    },
    onSuccess: (saved) => {
      reset(toValues(saved))
      onOpenChange(false)
      onSaved?.(saved)
      toast({
        title: isEdit ? 'Match updated' : 'Match scheduled',
        description: 'The fixture is saved.',
        variant: 'success',
      })
    },
    onError: (err) => {
      const message =
        err instanceof Error ? err.message : 'Could not save the match.'
      if (/team/i.test(message)) {
        setError('teamBId', { message })
      }
      if (/venue/i.test(message)) {
        setError('venue', { message })
      }
      if (/overs/i.test(message)) {
        setError('oversLimit', { message })
      }
      toast({
        title: 'Could not save match',
        description: message,
        variant: 'danger',
      })
    },
  })

  const onSubmit = handleSubmit((values) => mutation.mutate(values))

  const teamOptions = [
    { value: '', label: 'Select a team' },
    ...(teams ?? []).map((team) => ({
      value: team.id,
      label: team.name,
    })),
  ]
  const tournamentOptions = [
    { value: '', label: 'Not part of a tournament' },
    ...(tournaments ?? []).map((tournament) => ({
      value: tournament.id,
      label: tournament.name,
    })),
  ]
  const scorerOptions = [
    { value: '', label: 'No scorer assigned' },
    ...(users ?? []).map((user) => ({
      value: user.id,
      label: `${user.name} (${user.role})`,
    })),
  ]

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={isEdit ? 'Edit match' : 'New match'}
      description={
        isEdit
          ? 'Update the fixture details below.'
          : 'Schedule a fixture between two teams.'
      }
      isDirty={isDirty}
      isSubmitting={isSubmitting || mutation.isPending}
      submitLabel={isEdit ? 'Save changes' : 'Schedule match'}
      formId="match-form"
      onSubmit={onSubmit}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Controller
          control={control}
          name="teamAId"
          render={({ field }) => (
            <Select
              label="Team A"
              isRequired
              value={field.value}
              onValueChange={field.onChange}
              options={teamOptions}
              placeholder="Select a team"
            />
          )}
        />
        <Controller
          control={control}
          name="teamBId"
          render={({ field }) => (
            <Select
              label="Team B"
              isRequired
              value={field.value}
              onValueChange={field.onChange}
              options={teamOptions}
              placeholder="Select a team"
              error={errors.teamBId?.message}
            />
          )}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Venue"
          isRequired
          placeholder="e.g. Fort Ground"
          error={errors.venue?.message}
          {...register('venue')}
        />
        <Input
          label="City"
          placeholder="Optional"
          error={errors.city?.message}
          {...register('city')}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Starts"
          isRequired
          type="datetime-local"
          error={errors.startsAt?.message}
          {...register('startsAt')}
        />
        <Controller
          control={control}
          name="format"
          render={({ field }) => (
            <Select
              label="Format"
              isRequired
              value={field.value}
              onValueChange={(value) => {
                field.onChange(value)
                setValue(
                  'oversLimit',
                  DEFAULT_OVERS[value as MatchFormat] ?? '',
                  { shouldDirty: true },
                )
              }}
              options={FORMAT_OPTIONS.map((option) => ({
                value: option.value,
                label: option.label,
              }))}
            />
          )}
        />
      </div>
      <Input
        label="Overs limit"
        type="number"
        min={1}
        hint="Leave empty for unlimited overs"
        error={errors.oversLimit?.message}
        {...register('oversLimit')}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Controller
          control={control}
          name="tournamentId"
          render={({ field }) => (
            <Select
              label="Tournament"
              value={field.value}
              onValueChange={field.onChange}
              options={tournamentOptions}
            />
          )}
        />
        <Controller
          control={control}
          name="scorerUserId"
          render={({ field }) => (
            <Select
              label="Scorer"
              value={field.value}
              onValueChange={field.onChange}
              options={scorerOptions}
            />
          )}
        />
      </div>
    </FormDialog>
  )
}
