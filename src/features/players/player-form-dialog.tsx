import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { Controller, useForm } from 'react-hook-form'
import { useEffect } from 'react'
import { z } from 'zod'

import { FormDialog } from '@/components/forms/form-dialog'
import { PhotoUpload } from '@/components/forms/photo-upload'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { useToast } from '@/components/ui/toast'
import { getServices } from '@/services'
import type { Player, PlayerRole } from '@/types/domain'

const ROLE_OPTIONS: Array<{ value: PlayerRole; label: string }> = [
  { value: 'batter', label: 'Batter' },
  { value: 'bowler', label: 'Bowler' },
  { value: 'all-rounder', label: 'All-rounder' },
  { value: 'wicket-keeper', label: 'Wicket-keeper' },
]

const BAT_OPTIONS = [
  { value: '', label: 'Not recorded' },
  { value: 'right-hand', label: 'Right-hand bat' },
  { value: 'left-hand', label: 'Left-hand bat' },
]

const playerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Player name is required')
    .max(60, 'Keep the name under 60 characters'),
  role: z.enum(['batter', 'bowler', 'all-rounder', 'wicket-keeper']),
  battingStyle: z.enum(['', 'right-hand', 'left-hand']),
  bowlingStyle: z
    .string()
    .trim()
    .max(60, 'Keep the style under 60 characters')
    .optional()
    .or(z.literal('')),
  isMinor: z.boolean(),
  profilePrivate: z.boolean(),
  email: z
    .string()
    .trim()
    .optional()
    .or(z.literal(''))
    .refine((value) => !value || value.includes('@'), {
      message: 'Enter a valid email address',
    }),
  phone: z
    .string()
    .trim()
    .max(24, 'Keep the phone number short')
    .optional()
    .or(z.literal('')),
  photoUrl: z.string().optional(),
})

type PlayerFormValues = z.infer<typeof playerSchema>

const BLANK: PlayerFormValues = {
  name: '',
  role: 'batter',
  battingStyle: '',
  bowlingStyle: '',
  isMinor: false,
  profilePrivate: false,
  email: '',
  phone: '',
  photoUrl: undefined,
}

function toValues(player?: Player): PlayerFormValues {
  if (!player) return BLANK
  return {
    name: player.name,
    role: player.role,
    battingStyle: player.battingStyle ?? '',
    bowlingStyle: player.bowlingStyle ?? '',
    isMinor: player.isMinor,
    profilePrivate: player.profilePrivate,
    email: player.email ?? '',
    phone: player.phone ?? '',
    photoUrl: player.photoUrl,
  }
}

export interface PlayerFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Present when editing an existing player. */
  player?: Player
  onSaved?: (player: Player) => void
}

export function PlayerFormDialog({
  open,
  onOpenChange,
  player,
  onSaved,
}: PlayerFormDialogProps) {
  const { toast } = useToast()
  const isEdit = Boolean(player)

  const {
    register,
    handleSubmit,
    control,
    watch,
    reset,
    setValue,
    setError,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<PlayerFormValues>({
    resolver: zodResolver(playerSchema),
    mode: 'onTouched',
    defaultValues: toValues(player),
  })

  const isMinor = watch('isMinor')

  useEffect(() => {
    if (open) reset(toValues(player))
  }, [open, player, reset])

  const mutation = useMutation({
    mutationFn: (values: PlayerFormValues) => {
      const input = {
        name: values.name,
        role: values.role,
        battingStyle: values.battingStyle || undefined,
        bowlingStyle: values.bowlingStyle || undefined,
        isMinor: values.isMinor,
        // Minors always carry a private profile; mirror the service rule.
        profilePrivate: values.isMinor ? true : values.profilePrivate,
        email: values.email || undefined,
        phone: values.phone || undefined,
        photoUrl: values.photoUrl || undefined,
      }
      return isEdit && player
        ? getServices().players.update(player.id, input)
        : getServices().players.create(input)
    },
    onSuccess: (saved) => {
      reset(toValues(saved))
      onOpenChange(false)
      onSaved?.(saved)
      toast({
        title: isEdit ? 'Player updated' : 'Player added',
        description: `${saved.name} saved.`,
        variant: 'success',
      })
    },
    onError: (err) => {
      const message =
        err instanceof Error ? err.message : 'Could not save the player.'
      if (/name/i.test(message)) {
        setError('name', { message })
      }
      if (/email/i.test(message)) {
        setError('email', { message })
      }
      toast({
        title: 'Could not save player',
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
      title={isEdit ? 'Edit player' : 'New player'}
      description={
        isEdit
          ? 'Update the player details below.'
          : 'Register a player in your organization.'
      }
      isDirty={isDirty}
      isSubmitting={isSubmitting || mutation.isPending}
      submitLabel={isEdit ? 'Save changes' : 'Add player'}
      formId="player-form"
      onSubmit={onSubmit}
    >
      <Input
        label="Full name"
        isRequired
        placeholder="e.g. Asha Rao"
        error={errors.name?.message}
        {...register('name')}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Controller
          control={control}
          name="role"
          render={({ field }) => (
            <Select
              label="Role"
              isRequired
              value={field.value}
              onValueChange={field.onChange}
              options={ROLE_OPTIONS}
            />
          )}
        />
        <Controller
          control={control}
          name="battingStyle"
          render={({ field }) => (
            <Select
              label="Batting style"
              value={field.value}
              onValueChange={field.onChange}
              options={BAT_OPTIONS}
            />
          )}
        />
      </div>
      <Input
        label="Bowling style"
        placeholder="e.g. Right-arm medium"
        error={errors.bowlingStyle?.message}
        {...register('bowlingStyle')}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Email"
          type="email"
          placeholder="Optional"
          error={errors.email?.message}
          {...register('email')}
        />
        <Input
          label="Phone"
          type="tel"
          placeholder="Optional"
          error={errors.phone?.message}
          {...register('phone')}
        />
      </div>
      <div className="flex flex-col gap-3 rounded-card border border-border p-4">
        <Controller
          control={control}
          name="isMinor"
          render={({ field }) => (
            <Checkbox
              label="Underage player"
              description="Minors always carry a private profile."
              checked={field.value}
              onCheckedChange={(checked) => {
                field.onChange(checked === true)
                if (checked === true) {
                  setValue('profilePrivate', true, { shouldDirty: true })
                }
              }}
            />
          )}
        />
        <Controller
          control={control}
          name="profilePrivate"
          render={({ field }) => (
            <Checkbox
              label="Private profile"
              description="Hide contact details from non-admin users."
              checked={isMinor ? true : field.value}
              disabled={isMinor}
              onCheckedChange={(checked) => field.onChange(checked === true)}
            />
          )}
        />
      </div>
      <Controller
        control={control}
        name="photoUrl"
        render={({ field }) => (
          <PhotoUpload
            label="Player photo"
            value={field.value}
            onChange={field.onChange}
          />
        )}
      />
    </FormDialog>
  )
}
