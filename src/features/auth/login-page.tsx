import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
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
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { SegmentedTabs } from '@/components/ui/segmented-tabs'
import { useToast } from '@/components/ui/toast'
import { getServices } from '@/services'

import { useAuth } from './auth-context'

const identifierSchema = z.string().trim().min(1, 'Enter your email or phone')

const signInSchema = z.object({
  identifier: identifierSchema,
  password: z.string().min(1, 'Password is required'),
  remember: z.boolean(),
})

const signUpSchema = z.object({
  fullName: z.string().trim().min(1, 'Full name is required'),
  email: z.email('Enter a valid email address'),
  password: z.string().min(8, 'Use at least 8 characters'),
  inviteCode: z.string().trim(),
})

type SignInFormValues = z.infer<typeof signInSchema>
type SignUpFormValues = z.infer<typeof signUpSchema>

const MODE_TABS = [
  { value: 'signin', label: 'Sign in' },
  { value: 'signup', label: 'Create account' },
]

export function LoginPage() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {mode === 'signin' ? 'Sign in to CricketHub' : 'Create your account'}
        </CardTitle>
        <CardDescription>
          {mode === 'signin'
            ? 'Demo workspace — use the demo password below.'
            : 'Create a new account in the demo workspace.'}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <SegmentedTabs
          value={mode}
          onValueChange={(value) =>
            setMode(value === 'signup' ? 'signup' : 'signin')
          }
          tabs={MODE_TABS}
          ariaLabel="Authentication mode"
        />
        {mode === 'signin' ? <SignInForm /> : <SignUpForm />}
      </CardContent>
    </Card>
  )
}

function SignInForm() {
  const { signIn } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()

  const {
    register,
    handleSubmit,
    control,
    getValues,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SignInFormValues>({
    resolver: zodResolver(signInSchema),
    mode: 'onTouched',
    defaultValues: { identifier: '', password: '', remember: true },
  })

  const otpMutation = useMutation({
    mutationFn: (identifier: string) =>
      getServices().auth.requestOtp(identifier),
    onSuccess: () => {
      toast({
        title: 'One-time code sent',
        description: 'Check your inbox for the demo code.',
        variant: 'success',
      })
    },
    onError: (error) => {
      toast({
        title: 'Could not send code',
        description:
          error instanceof Error ? error.message : 'Please try again.',
        variant: 'danger',
      })
    },
  })

  const onSubmit = handleSubmit(async (values) => {
    try {
      await signIn({ email: values.identifier, password: values.password })
      toast({
        title: 'Signed in',
        description: 'Welcome back to CricketHub.',
        variant: 'success',
      })
      navigate('/app', { replace: true })
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Unable to sign in. Please try again.'
      setError('password', { message })
      toast({
        title: 'Sign in failed',
        description: message,
        variant: 'danger',
      })
    }
  })

  return (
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
      <Input
        label="Password"
        type="password"
        autoComplete="current-password"
        placeholder="••••••••"
        isRequired
        error={errors.password?.message}
        {...register('password')}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Controller
          control={control}
          name="remember"
          render={({ field }) => (
            <Checkbox
              checked={field.value}
              onCheckedChange={(checked) => field.onChange(checked === true)}
              label="Keep me signed in"
            />
          )}
        />
        <Link
          to="/forgot-password"
          className="text-caption font-medium text-primary hover:underline"
        >
          Forgot password?
        </Link>
      </div>
      <Button type="submit" size="lg" disabled={isSubmitting}>
        {isSubmitting ? 'Signing in…' : 'Sign in'}
      </Button>
      <Button
        type="button"
        variant="outline"
        size="lg"
        disabled={otpMutation.isPending}
        onClick={() => otpMutation.mutate(getValues('identifier'))}
      >
        {otpMutation.isPending ? 'Sending…' : 'Send me a one-time code'}
      </Button>
      <p className="text-caption text-muted">
        Demo password:{' '}
        <span className="font-medium text-foreground">demo1234</span>
      </p>
    </form>
  )
}

function SignUpForm() {
  const { createAccount } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SignUpFormValues>({
    resolver: zodResolver(signUpSchema),
    mode: 'onTouched',
    defaultValues: { fullName: '', email: '', password: '', inviteCode: '' },
  })

  const onSubmit = handleSubmit(async (values) => {
    try {
      await createAccount({
        fullName: values.fullName,
        email: values.email,
        password: values.password,
        inviteCode: values.inviteCode || undefined,
      })
      toast({
        title: 'Account created',
        description: 'Welcome to CricketHub.',
        variant: 'success',
      })
      navigate('/app', { replace: true })
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Unable to create account. Please try again.'
      setError('email', { message })
      toast({
        title: 'Could not create account',
        description: message,
        variant: 'danger',
      })
    }
  })

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <Input
        label="Full name"
        type="text"
        autoComplete="name"
        placeholder="Your name"
        isRequired
        error={errors.fullName?.message}
        {...register('fullName')}
      />
      <Input
        label="Email"
        type="email"
        autoComplete="email"
        placeholder="you@club.com"
        isRequired
        error={errors.email?.message}
        {...register('email')}
      />
      <Input
        label="Password"
        type="password"
        autoComplete="new-password"
        placeholder="••••••••"
        hint="Use at least 8 characters"
        isRequired
        error={errors.password?.message}
        {...register('password')}
      />
      <Input
        label="Invite code"
        type="text"
        autoComplete="off"
        placeholder="Optional"
        error={errors.inviteCode?.message}
        {...register('inviteCode')}
      />
      <Button type="submit" size="lg" disabled={isSubmitting}>
        {isSubmitting ? 'Creating account…' : 'Create account'}
      </Button>
    </form>
  )
}
