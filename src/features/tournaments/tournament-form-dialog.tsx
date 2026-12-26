import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Controller, useForm } from 'react-hook-form'
import { useEffect } from 'react'
import { z } from 'zod'

import { FormDialog } from '@/components/forms/form-dialog'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { useToast } from '@/components/ui/toast'
import { getServices, type TournamentInput } from '@/services'
import type { Tournament } from '@/types/domain'

const FORMAT_OPTIONS = [
  { value: 'T10', label: 'T10' },
  { value: 'T20', label: 'T20' },
  { value: 'ODI', label: 'ODI' },
  { value: 'TEST', label: 'Test' },
  { value: 'CUSTOM', label: 'Custom' },
] as const

const tournamentSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Tournament name is required')
      .max(80, 'Keep the name under 80 characters'),
    format: z.enum(['T10', 'T20', 'ODI', 'TEST', 'CUSTOM']),
    teamIds: z
      .array(z.string())
      .refine((ids) => ids.length >= 2, 'Select at least two teams'),
    venue: z
      .string()
      .trim()
      .max(80, 'Keep the venue under 80 characters')
      .optional()
      .or(z.literal('')),
    startDate: z.string().optional().or(z.literal('')),
    endDate: z.string().optional().or(z.literal('')),
    pointsPerWin: z
      .number({ message: 'Points per win is required' })
      .int('Whole numbers only')
      .min(0, 'Must be 0 or more'),
    pointsPerTie: z
      .number({ message: 'Points per tie is required' })
      .int('Whole numbers only')
      .min(0, 'Must be 0 or more'),
  })
  .refine(
    (values) =>
      !values.startDate ||
      !values.endDate ||
      values.endDate >= values.startDate,
    {
      message: 'End date cannot be before the start date',
      path: ['endDate'],
    },
  )

type TournamentFormValues = z.infer<typeof tournamentSchema>

function toValues(tournament?: Tournament): TournamentFormValues {
  if (!tournament) {
    return {
      name: '',
      format: 'T20',
      teamIds: [],
      venue: '',
      startDate: '',
      endDate: '',
      pointsPerWin: 2,
      pointsPerTie: 1,
    }
  }
  return {
    name: tournament.name,
    format: tournament.format,
    teamIds: [...tournament.teamIds],
    venue: tournament.venue ?? '',
    startDate: tournament.startDate ?? '',
    endDate: tournament.endDate ?? '',
    pointsPerWin: tournament.pointsPerWin,
    pointsPerTie: tournament.pointsPerTie,
  }
}

export interface TournamentFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Present when editing an existing tournament. */
  tournament?: Tournament
  onSaved?: (tournament: Tournament) => void
}

export function TournamentFormDialog({
  open,
  onOpenChange,
  tournament,
  onSaved,
}: TournamentFormDialogProps) {
  const { toast } = useToast()
  const isEdit = Boolean(tournament)

  const { data: teams } = useQuery({
    queryKey: ['teams'],
    queryFn: () => getServices().teams.list(),
    enabled: open,
  })

  const {
    register,
    handleSubmit,
    control,
    reset,
    setError,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<TournamentFormValues>({
    resolver: zodResolver(tournamentSchema),
    mode: 'onTouched',
    defaultValues: toValues(tournament),
  })

  useEffect(() => {
    if (open) reset(toValues(tournament))
  }, [open, tournament, reset])

  const mutation = useMutation({
    mutationFn: (values: TournamentFormValues) => {
      const input: TournamentInput = {
        name: values.name,
        format: values.format,
        teamIds: values.teamIds,
        venue: values.venue || undefined,
        startDate: values.startDate || undefined,
        endDate: values.endDate || undefined,
        pointsPerWin: values.pointsPerWin,
        pointsPerTie: values.pointsPerTie,
      }
      return isEdit && tournament
        ? getServices().tournaments.update(tournament.id, input)
        : getServices().tournaments.create(input)
    },
    onSuccess: (saved) => {
      reset(toValues(saved))
      onOpenChange(false)
      onSaved?.(saved)
      toast({
        title: isEdit ? 'Tournament updated' : 'Tournament created',
        description: `${saved.name} saved.`,
        variant: 'success',
      })
    },
    onError: (err) => {
      const message =
        err instanceof Error ? err.message : 'Could not save the tournament.'
      if (/name/i.test(message)) {
        setError('name', { message })
      }
      if (/team/i.test(message)) {
        setError('teamIds', { message })
      }
      toast({
        title: 'Could not save tournament',
        description: message,
        variant: 'danger',
      })
    },
  })

  const onSubmit = handleSubmit((values) => mutation.mutate(values))

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={isEdit ? 'Edit tournament' : 'New tournament'}
      description={
        isEdit
          ? 'Update the tournament details below.'
          : 'Create a cup or league with live standings.'
      }
      isDirty={isDirty}
      isSubmitting={isSubmitting || mutation.isPending}
      submitLabel={isEdit ? 'Save changes' : 'Create tournament'}
      formId="tournament-form"
      onSubmit={onSubmit}
    >
      <Input
        label="Tournament name"
        isRequired
        placeholder="e.g. Winter Cup"
        error={errors.name?.message}
        {...register('name')}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Controller
          control={control}
          name="format"
          render={({ field }) => (
            <Select
              label="Format"
              isRequired
              value={field.value}
              onValueChange={field.onChange}
              options={FORMAT_OPTIONS.map((option) => ({
                value: option.value,
                label: option.label,
              }))}
            />
          )}
        />
        <Input
          label="Venue"
          placeholder="Optional"
          error={errors.venue?.message}
          {...register('venue')}
        />
      </div>
      <Controller
        control={control}
        name="teamIds"
        render={({ field }) => (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-caption font-medium text-foreground">
              Teams
              <span className="ml-0.5 text-danger" aria-hidden="true">
                *
              </span>
              <span className="sr-only"> (required, at least two)</span>
            </legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {(teams ?? []).map((team) => {
                const checked = field.value.includes(team.id)
                return (
                  <Checkbox
                    key={team.id}
                    label={team.name}
                    checked={checked}
                    onCheckedChange={(isChecked) => {
                      const next = isChecked
                        ? [...field.value, team.id]
                        : field.value.filter((id) => id !== team.id)
                      field.onChange(next)
                    }}
                  />
                )
              })}
            </div>
            {errors.teamIds?.message ? (
              <p role="alert" className="text-caption text-danger">
                {errors.teamIds.message}
              </p>
            ) : null}
          </fieldset>
        )}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Start date"
          type="date"
          error={errors.startDate?.message}
          {...register('startDate')}
        />
        <Input
          label="End date"
          type="date"
          error={errors.endDate?.message}
          {...register('endDate')}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Points per win"
          isRequired
          type="number"
          min={0}
          step={1}
          error={errors.pointsPerWin?.message}
          {...register('pointsPerWin', { valueAsNumber: true })}
        />
        <Input
          label="Points per tie"
          isRequired
          type="number"
          min={0}
          step={1}
          error={errors.pointsPerTie?.message}
          {...register('pointsPerTie', { valueAsNumber: true })}
        />
      </div>
    </FormDialog>
  )
}
