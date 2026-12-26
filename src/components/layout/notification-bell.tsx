import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, Check, CheckCheck, X } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import { useNavigate } from 'react-router'

import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/components/ui/toast'
import { formatRelativeTime } from '@/lib/date'
import { cn } from '@/lib/utils'
import { getServices } from '@/services'
import type { Notification } from '@/types/domain'

const MAX_VISIBLE = 15

function entityRoute(notification: Notification): string | null {
  const { entityType, entityId } = notification
  if (!entityId) return null
  switch (entityType) {
    case 'match':
      return `/app/matches/${entityId}`
    case 'team':
      return `/app/teams/${entityId}`
    case 'player':
      return `/app/players/${entityId}`
    case 'tournament':
      return `/app/tournaments/${entityId}`
    default:
      return null
  }
}

export function NotificationBell() {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const panelId = useId()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const {
    data: notifications,
    isPending: isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => getServices().notifications.list(),
  })

  const list = notifications ?? []
  const unread = list.filter((notification) => !notification.readAt)
  const visible = list.slice(0, MAX_VISIBLE)

  const close = useCallback((restoreFocus: boolean) => {
    setOpen(false)
    if (restoreFocus) triggerRef.current?.focus()
  }, [])

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        close(false)
      }
    }
    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [open, close])

  useEffect(() => {
    if (open) panelRef.current?.focus()
  }, [open])

  const markReadMutation = useMutation({
    mutationFn: (notificationId: string) =>
      getServices().notifications.markRead(notificationId),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  })

  const markAllReadMutation = useMutation({
    mutationFn: () => getServices().notifications.markAllRead(),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  })

  const decideMutation = useMutation({
    mutationFn: ({
      claimId,
      decision,
    }: {
      claimId: string
      decision: 'approved' | 'declined'
    }) => getServices().claims.decide(claimId, decision),
    onSuccess: (claim) => {
      void queryClient.invalidateQueries({ queryKey: ['claims'] })
      void queryClient.invalidateQueries({ queryKey: ['notifications'] })
      void queryClient.invalidateQueries({ queryKey: ['teams'] })
      void queryClient.invalidateQueries({ queryKey: ['players'] })
      toast({
        title:
          claim.status === 'approved' ? 'Claim approved' : 'Claim declined',
        description:
          claim.status === 'approved'
            ? 'The player was added to the squad.'
            : 'The request was declined.',
        variant: claim.status === 'approved' ? 'success' : 'default',
      })
    },
    onError: (err) => {
      toast({
        title: 'Could not update claim',
        description: err instanceof Error ? err.message : undefined,
        variant: 'danger',
      })
    },
  })

  const handleSelect = (notification: Notification) => {
    if (!notification.readAt) {
      markReadMutation.mutate(notification.id)
    }
    const route = entityRoute(notification)
    if (route) {
      close(false)
      void navigate(route)
    }
  }

  const handlePanelKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      close(true)
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-label={
          unread.length > 0
            ? `Notifications, ${unread.length} unread`
            : 'Notifications'
        }
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((prev) => !prev)}
        className="relative inline-flex size-9 items-center justify-center rounded-control text-muted transition-colors hover:bg-divider hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <Bell className="size-5" aria-hidden="true" />
        {unread.length > 0 ? (
          <span
            aria-hidden="true"
            className="absolute -right-0.5 -top-0.5 flex min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold leading-4 text-danger-foreground"
          >
            {unread.length > 9 ? '9+' : unread.length}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label="Notifications"
          tabIndex={-1}
          onKeyDown={handlePanelKeyDown}
          className="absolute right-0 top-full z-50 mt-2 w-80 overflow-hidden rounded-card border border-border bg-surface shadow-xl focus:outline-none sm:w-96"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <h2 className="text-body font-semibold text-foreground">
              Notifications
            </h2>
            <Button
              variant="ghost"
              size="sm"
              disabled={unread.length === 0 || markAllReadMutation.isPending}
              onClick={() => markAllReadMutation.mutate()}
            >
              <CheckCheck className="size-4" aria-hidden="true" />
              Mark all read
            </Button>
          </div>

          {isLoading ? (
            <div
              className="flex flex-col gap-3 px-4 py-4"
              aria-busy="true"
              aria-label="Loading notifications"
            >
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : error ? (
            <div className="flex flex-col items-center gap-3 px-4 py-8 text-center">
              <p className="text-caption text-muted">
                {error instanceof Error
                  ? error.message
                  : 'Could not load notifications.'}
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void refetch()}
              >
                Try again
              </Button>
            </div>
          ) : visible.length === 0 ? (
            <p className="px-4 py-8 text-center text-caption text-muted">
              You're all caught up.
            </p>
          ) : (
            <ul
              className="max-h-80 overflow-y-auto"
              aria-label="Recent notifications"
            >
              {visible.map((notification) => {
                const isUnread = !notification.readAt
                const route = entityRoute(notification)
                const isClaim = notification.type === 'claim-requested'
                return (
                  <li
                    key={notification.id}
                    className={cn(
                      'border-b border-border last:border-b-0',
                      isUnread && 'bg-primary-tint/40',
                    )}
                  >
                    <div className="flex items-start gap-3 px-4 py-3">
                      <span
                        aria-hidden="true"
                        className={cn(
                          'mt-1.5 size-2 shrink-0 rounded-full',
                          isUnread ? 'bg-primary' : 'bg-transparent',
                        )}
                      />
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          disabled={!route}
                          onClick={() => handleSelect(notification)}
                          className={cn(
                            'block w-full rounded-control text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                            route ? 'cursor-pointer' : 'cursor-default',
                          )}
                        >
                          <span
                            className={cn(
                              'block truncate text-body',
                              isUnread
                                ? 'font-semibold text-foreground'
                                : 'font-medium text-foreground',
                            )}
                          >
                            {notification.title}
                          </span>
                          <span className="mt-0.5 block text-caption text-muted">
                            {notification.body}
                          </span>
                          <span className="mt-1 block text-caption text-muted">
                            {formatRelativeTime(notification.createdAt)}
                          </span>
                        </button>

                        {isClaim ? (
                          <div className="mt-2 flex items-center gap-2">
                            <Button
                              size="sm"
                              disabled={decideMutation.isPending}
                              onClick={() =>
                                decideMutation.mutate({
                                  claimId: notification.entityId ?? '',
                                  decision: 'approved',
                                })
                              }
                            >
                              <Check className="size-4" aria-hidden="true" />
                              Approve
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={decideMutation.isPending}
                              onClick={() =>
                                decideMutation.mutate({
                                  claimId: notification.entityId ?? '',
                                  decision: 'declined',
                                })
                              }
                            >
                              <X className="size-4" aria-hidden="true" />
                              Decline
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  )
}
