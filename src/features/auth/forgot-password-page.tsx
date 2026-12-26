import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { CheckCircle2 } from 'lucide-react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { z } from 'zod'

import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useToast } from '@/components/ui/toast'
import { cn } from '@/lib/utils'
import { getServices } from '@/services'

const stepOneSchema = z.object({
  identifier: z.string().trim().min(1, 'Enter your email or phone'),
})

const stepTwoSchema = z.object({
  password: z.string().min(10, 'Use at least 10 characters'),
  confirmPassword: z.string().min(1, 'Confirm your new password'),
})

type StepOneValues = z.infer<typeof stepOneSchema>
type StepTwoValues = z.infer<typeof stepTwoSchema>

function passwordStrength(value: string): string {
  if (!value) return ''
  if (value.length < 10) return 'Weak'
  const hasLetter = /[a-zA-Z]/.test(value)
  const hasNumber = /\d/.test(value)
  const hasSymbol = /[^a-zA-Z0-9]/.test(value)
  const variety = [hasLetter, hasNumber, hasSymbol].filter(Boolean).length
  if (variety >= 3 && value.length >= 14) return 'Strong'
  if (variety >= 2) return 'Okay'
  return 'Weak'
}

const strengthColor: Record<string, string> = {
  Weak: 'text-danger',
  Okay: 'text-warning',
  Strong: 'text-success',
}

export function ForgotPasswordPage() {
  const [step, setStep] = useState<1 | 2>(1)
  const [identifier, setIdentifier] = useState('')

  return (
    <Card>
      {step === 1 ? (
        <StepOne
          onSent={(value) => {
            setIdentifier(value)
            setStep(2)
          }}
        />
      ) : (
        <StepTwo identifier={identifier} />
      )}
    </Card>
  )
}

function StepOne({ onSent }: { onSent: (identifier: string) => void }) {
  const { toast } = useToast()
  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<StepOneValues>({
    resolver: zodResolver(stepOneSchema),
    mode: 'onTouched',
    defaultValues: { identifier: '' },
  })

  const mutation = useMutation({
    mutationFn: (identifier: string) =>
      getServices().auth.requestPasswordReset(identifier),
    onSuccess: () => onSent(getValues('identifier')),
    onError: (error) => {
      toast({
        title: 'Could not send reset link',
        description:
          error instanceof Error ? error.message : 'Please try again.',
        variant: 'danger',
      })
    },
  })

  const onSubmit = handleSubmit((values) => {
    mutation.mutate(values.identifier)
  })

  return (
    <>
      <CardHeader>
        <CardTitle>Forgot password</CardTitle>
        <CardDescription>
          Enter your email or phone and we'll send a reset link.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          <Input
            label="Email or phone"
            type="text"
            autoComplete="username"
            placeholder="you@club.com"
            isRequired
            error={errors.identifier?.message}
            {...register('identifier')}
          />
          <Button type="submit" size="lg" disabled={mutation.isPending}>
            {mutation.isPending ? 'Sending…' : 'Send reset link'}
          </Button>
        </form>
        <Link
          to="/login"
          className="text-caption font-medium text-primary hover:underline"
        >
          Back to sign in
        </Link>
      </CardContent>
    </>
  )
}

function StepTwo({ identifier }: { identifier: string }) {
  const { toast } = useToast()
  const navigate = useNavigate()
  const {
    register,
    handleSubmit,
    control,
    setError,
    formState: { errors },
  } = useForm<StepTwoValues>({
    resolver: zodResolver(stepTwoSchema),
    mode: 'onTouched',
    defaultValues: { password: '', confirmPassword: '' },
  })

  const password = useWatch({ control, name: 'password' })
  const strength = passwordStrength(password)

  const mutation = useMutation({
    mutationFn: (password: string) =>
      getServices().auth.resetPassword({ identifier, password }),
    onSuccess: () => {
      toast({
        title: 'Password saved',
        description: 'Sign in with your new password.',
        variant: 'success',
      })
      navigate('/login', { replace: true })
    },
    onError: (error) => {
      toast({
        title: 'Could not save password',
        description:
          error instanceof Error ? error.message : 'Please try again.',
        variant: 'danger',
      })
    },
  })

  const onSubmit = handleSubmit((values) => {
    if (values.password !== values.confirmPassword) {
      setError('confirmPassword', { message: 'Passwords do not match' })
      return
    }
    mutation.mutate(values.password)
  })

  return (
    <>
      <CardHeader>
        <CardTitle>Set a new password</CardTitle>
        <CardDescription>
          Choose a new password for your account.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div
          role="status"
          className="flex items-start gap-2 rounded-control border border-success/40 bg-success/10 p-3"
        >
          <CheckCircle2
            className="mt-0.5 size-4 shrink-0 text-success"
            aria-hidden="true"
          />
          <p className="text-caption text-foreground">
            Check your email — the link expires in 30 minutes.
          </p>
        </div>
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          <div>
            <Input
              label="New password"
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              hint="At least 10 characters"
              isRequired
              error={errors.password?.message}
              {...register('password')}
            />
            {strength ? (
              <p className="mt-1 text-caption text-muted">
                Strength:{' '}
                <span className={cn('font-medium', strengthColor[strength])}>
                  {strength}
                </span>
              </p>
            ) : null}
          </div>
          <Input
            label="Confirm password"
            type="password"
            autoComplete="new-password"
            placeholder="••••••••"
            isRequired
            error={errors.confirmPassword?.message}
            {...register('confirmPassword')}
          />
          <Button type="submit" size="lg" disabled={mutation.isPending}>
            {mutation.isPending ? 'Saving…' : 'Save password'}
          </Button>
        </form>
        <Link
          to="/login"
          className="text-caption font-medium text-primary hover:underline"
        >
          Back to sign in
        </Link>
      </CardContent>
    </>
  )
}
