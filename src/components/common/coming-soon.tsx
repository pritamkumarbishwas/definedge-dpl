import { Clock } from 'lucide-react'

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'

export function ComingSoon({ title }: { title: string }) {
  return (
    <div className="mx-auto max-w-xl">
      <Card>
        <CardHeader className="items-center text-center">
          <span className="mb-2 flex size-12 items-center justify-center rounded-full bg-primary-tint text-primary">
            <Clock className="size-6" aria-hidden="true" />
          </span>
          <CardTitle>{title}</CardTitle>
          <CardDescription>
            This section arrives in an upcoming phase. The foundation — auth,
            routing, services and the design system — is ready underneath it.
          </CardDescription>
        </CardHeader>
        <CardContent />
      </Card>
    </div>
  )
}
