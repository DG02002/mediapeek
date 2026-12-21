import { ReportEmptyHeader } from "~/components/media-view/report-empty-header"
import { Button } from "~/components/ui/button"
import { Empty, EmptyContent, EmptyDescription, EmptyTitle } from "~/components/ui/empty"
import { seed } from "~/dev/runtime"

import { reportStorageStore } from "./report-storage"

export function ReportStorageError({ message }: { message: string }) {
  return (
    <Empty>
      <ReportEmptyHeader error>
        <EmptyTitle>Couldn’t open reports saved in this browser</EmptyTitle>
        <EmptyDescription role="alert">{message}</EmptyDescription>
      </ReportEmptyHeader>
      <EmptyContent>
        <Button variant="outline" onClick={() => void (seed?.retryStorage() ?? reportStorageStore.list())}>
          Retry
        </Button>
      </EmptyContent>
    </Empty>
  )
}
