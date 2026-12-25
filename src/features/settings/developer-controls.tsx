import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { ErrorState } from '@/components/ui/error-state'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/components/ui/toast'
import { getServices, type DevControlState } from '@/services'

export function DeveloperControls() {
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const settingsQuery = useQuery({
    queryKey: ['settings'],
    queryFn: () => getServices().settings.get(),
  })

  const mutation = useMutation({
    mutationFn: (patch: Partial<DevControlState>) =>
      getServices().settings.setDevControls(patch),
    onMutate: async (patch) => {
      await queryClient.cancelQueries({ queryKey: ['settings'] })
      const current = settingsQuery.data
      if (current) {
        queryClient.setQueryData(['settings'], {
          ...current,
          devControls: { ...current.devControls, ...patch },
        })
      }
    },
    onError: (error) => {
      toast({
        title: 'Could not update developer controls',
        description:
          error instanceof Error ? error.message : 'Please try again.',
        variant: 'danger',
      })
      queryClient.invalidateQueries({ queryKey: ['settings'] })
    },
  })

  return (
    <Card>
      <CardHeader>
        <CardTitle>Developer controls</CardTitle>
        <CardDescription>
          Demo-only switches to exercise error and slow-network states.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {settingsQuery.isPending ? (
          <div
            className="flex flex-col gap-4"
            aria-busy="true"
            aria-label="Loading developer controls"
          >
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
          </div>
        ) : settingsQuery.error ? (
          <ErrorState
            message={
              settingsQuery.error instanceof Error
                ? settingsQuery.error.message
                : 'Could not load developer controls.'
            }
            onRetry={() => settingsQuery.refetch()}
          />
        ) : settingsQuery.data ? (
          <div className="flex flex-col gap-4">
            <Checkbox
              checked={settingsQuery.data.devControls.simulateErrors}
              onCheckedChange={(checked) =>
                mutation.mutate({ simulateErrors: checked === true })
              }
              disabled={mutation.isPending}
              label="Simulate errors"
              description="Fail roughly 30% of service calls to exercise error states."
            />
            <Checkbox
              checked={settingsQuery.data.devControls.slowNetwork}
              onCheckedChange={(checked) =>
                mutation.mutate({ slowNetwork: checked === true })
              }
              disabled={mutation.isPending}
              label="Slow network"
              description="Add about 1.2s of latency to every service call."
            />
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
