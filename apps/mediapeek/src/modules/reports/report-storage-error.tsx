import { ReportEmptyHeader } from "~/components/media-view/report-empty-header"
import { Button } from "~/components/ui/button"
import { Empty, EmptyContent, EmptyDescription, EmptyTitle } from "~/components/ui/empty"
import { seed } from "~/dev/runtime"

import { reportStorageStore } from "./report-storage"

export function ReportStorageError({ message, fullScreen = false }: { message: string; fullScreen?: boolean }) {
  return (
    <Empty data-full-screen={fullScreen ? "" : undefined}>
      <ReportEmptyHeader error>
        <EmptyTitle>Couldn’t open your history</EmptyTitle>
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
