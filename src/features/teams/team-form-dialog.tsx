import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { Controller, useForm } from 'react-hook-form'
import { useEffect } from 'react'
import { z } from 'zod'

import { FormDialog } from '@/components/forms/form-dialog'
import { PhotoUpload } from '@/components/forms/photo-upload'
import { Input } from '@/components/ui/input'
import { useToast } from '@/components/ui/toast'
import { getServices } from '@/services'
import type { Team } from '@/types/domain'

const teamSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Team name is required')
    .max(60, 'Keep the name under 60 characters'),
  shortName: z
    .string()
    .trim()
    .min(1, 'Short name is required')
    .max(4, 'Short name must be 4 characters or fewer'),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Choose a valid team colour'),
  homeVenue: z
    .string()
    .trim()
    .max(80, 'Keep the venue under 80 characters')
    .optional()
    .or(z.literal('')),
  photoUrl: z.string().optional(),
})

type TeamFormValues = z.infer<typeof teamSchema>

const BLANK: TeamFormValues = {
  name: '',
  shortName: '',
  color: '#0F6B4B',
  homeVenue: '',
  photoUrl: undefined,
}

export interface TeamFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Present when editing an existing team. */
  team?: Team
  onSaved?: (team: Team) => void
}

export function TeamFormDialog({
  open,
  onOpenChange,
  team,
  onSaved,
}: TeamFormDialogProps) {
  const { toast } = useToast()
  const isEdit = Boolean(team)

  const {
    register,
    handleSubmit,
    control,
    reset,
    setError,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<TeamFormValues>({
    resolver: zodResolver(teamSchema),
    mode: 'onTouched',
    defaultValues: team
      ? {
          name: team.name,
          shortName: team.shortName,
          color: team.color,
          homeVenue: team.homeVenue ?? '',
          photoUrl: team.photoUrl,
        }
      : BLANK,
  })

  useEffect(() => {
    if (open) {
      reset(
        team
          ? {
              name: team.name,
              shortName: team.shortName,
              color: team.color,
              homeVenue: team.homeVenue ?? '',
              photoUrl: team.photoUrl,
            }
          : BLANK,
      )
    }
  }, [open, team, reset])

  const mutation = useMutation({
    mutationFn: (values: TeamFormValues) =>
      isEdit && team
        ? getServices().teams.update(team.id, {
            name: values.name,
            shortName: values.shortName,
            color: values.color,
            homeVenue: values.homeVenue || undefined,
            photoUrl: values.photoUrl || undefined,
          })
        : getServices().teams.create({
            name: values.name,
            shortName: values.shortName,
            color: values.color,
            homeVenue: values.homeVenue || undefined,
            photoUrl: values.photoUrl || undefined,
          }),
    onSuccess: (saved) => {
      reset()
      onOpenChange(false)
      onSaved?.(saved)
      toast({
        title: isEdit ? 'Team updated' : 'Team created',
        description: `${saved.name} saved.`,
        variant: 'success',
      })
    },
    onError: (err) => {
      const message =
        err instanceof Error ? err.message : 'Could not save the team.'
      if (/name/i.test(message)) {
        setError('name', { message })
      }
      toast({
        title: 'Could not save team',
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
      title={isEdit ? 'Edit team' : 'New team'}
      description={
        isEdit
          ? 'Update the club details below.'
          : 'Register a club in your organization.'
      }
      isDirty={isDirty}
      isSubmitting={isSubmitting || mutation.isPending}
      submitLabel={isEdit ? 'Save changes' : 'Create team'}
      formId="team-form"
      onSubmit={onSubmit}
    >
      <Input
        label="Team name"
        isRequired
        placeholder="e.g. Titans CC"
        error={errors.name?.message}
        {...register('name')}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Short name"
          isRequired
          hint="Up to 4 characters"
          placeholder="TTN"
          error={errors.shortName?.message}
          {...register('shortName')}
        />
        <Input
          label="Colour"
          isRequired
          type="color"
          error={errors.color?.message}
          {...register('color')}
        />
      </div>
      <Input
        label="Home venue"
        placeholder="e.g. Fort Ground"
        error={errors.homeVenue?.message}
        {...register('homeVenue')}
      />
      <Controller
        control={control}
        name="photoUrl"
        render={({ field }) => (
          <PhotoUpload
            label="Team photo"
            value={field.value}
            onChange={field.onChange}
          />
        )}
      />
    </FormDialog>
  )
}
