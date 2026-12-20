import { Skeleton } from "~/components/ui/skeleton"

const videoFieldKeys = [
  "video-field-one",
  "video-field-two",
  "video-field-three",
  "video-field-four",
]

const audioTrackKeys = ["audio-track-one", "audio-track-two"]

export function MediaSkeleton() {
  return (
    <div className="mt-8 w-full space-y-6 pb-20">
      <div className="flex flex-col gap-4">
        <Skeleton className="h-8 w-3/4 max-w-md  " />{" "}
        <div className="flex flex-wrap items-center gap-4">
          <Skeleton className="h-4 w-24  " />{" "}
          <div className="flex gap-2 border-l border-muted pl-4 ">
            <Skeleton className="h-6 w-10  " />{" "}
            <Skeleton className="h-6 w-10  " />
          </div>
          <div className="mt-2 flex w-full shrink-0 items-center justify-start gap-4 sm:mt-0 sm:ml-auto sm:w-auto sm:justify-end">
            <Skeleton className="h-6 w-32   " />{" "}
            <div className="flex gap-2">
              <Skeleton className="h-9 w-24   " />{" "}
              <Skeleton className="h-9 w-24   " />{" "}
            </div>
          </div>
        </div>
        <Skeleton className="h-px w-full  " />{" "}
      </div>

      <div className="space-y-4">
        <Skeleton className="h-6 w-16  " />{" "}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {videoFieldKeys.map((key) => (
            <div key={key} className="flex flex-col gap-2">
              <Skeleton className="h-3 w-16  " />{" "}
              <Skeleton className="h-5 w-24  " />{" "}
            </div>
          ))}
        </div>
        <Skeleton className="h-px w-full  " />
      </div>

      <div className="space-y-4">
        <Skeleton className="h-6 w-16  " />
        <div className="space-y-3">
          {audioTrackKeys.map((key) => (
            <div
              key={key}
              className="bg-muted/10 flex h-20 w-full animate-pulse rounded-lg border border-muted "
            />
          ))}
        </div>
      </div>
    </div>
  )
}
