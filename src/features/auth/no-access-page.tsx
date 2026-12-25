import { ShieldAlert } from 'lucide-react'
import { Link } from 'react-router'

import { buttonVariants } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'

export function NoAccessPage() {
  return (
    <div className="flex min-h-svh items-center justify-center bg-background p-5">
      <Card className="w-full max-w-md text-center">
        <CardHeader className="items-center">
          <span className="mb-2 flex size-12 items-center justify-center rounded-full bg-danger/10 text-danger">
            <ShieldAlert className="size-6" aria-hidden="true" />
          </span>
          <CardTitle>Access denied</CardTitle>
          <CardDescription>
            Your account doesn&apos;t have permission to view this page. If you
            believe this is a mistake, contact your club administrator.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center">
          <Link to="/app" className={buttonVariants({ variant: 'outline' })}>
            Back to dashboard
          </Link>
        </CardContent>
      </Card>
    </div>
  )
}
