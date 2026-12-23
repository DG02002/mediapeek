import type { ReactNode } from "react"

import { usePlayback } from "./use-read-sequence"

const container = { value: "MPEG-4", text: "The container" }
const encoder = { value: "x264", text: "The encoder" }
const video = { value: "AVC", text: "1280 × 534, 24 fps" }
const audio = { value: "MP3", text: "Stereo, 192 kb/s" }

function Part({ name, raw, facts }: { name: string; raw?: ReactNode; facts: Array<typeof container> }) {
  return (
    <div className="reel-part" data-part={name}>
      {raw}
      <div className="reel-read">
        {facts.map(({ value, text }) => (
          <p key={value}>
            <strong>{value}</strong>
            {text}
          </p>
        ))}
      </div>
    </div>
  )
}

export function DemoMediaReads() {
  const { ref, playback } = usePlayback()
  return (
    <section aria-labelledby="reads-title" className="px-5 sm:px-10">
      <div className="quiet-background mx-auto max-w-3xl text-center">
        <h2 id="reads-title" className="text-4xl font-medium tracking-tighter text-balance sm:text-6xl">
          How MediaInfo reads a file.
        </h2>
        <p className="text-muted-foreground mx-auto mt-5 max-w-xl text-lg text-balance">
          It reads the start, then skips the movie and goes straight to the index at the end.
        </p>
      </div>
      <div ref={ref} className="byte-reader" data-playback={playback}>
        <div key={playback} className="reel-stage" aria-hidden="true">
          <p className="reel-name">Tears of Steel.mov</p>
          <div className="reel">
            <Part
              name="start"
              facts={[container]}
              raw={<p className="reel-raw">00 00 00 14 66 74 79 70 71 74 20 20 00 00 02 00 71 74 20 20</p>}
            />
            <Part name="film" facts={[encoder]} />
            <div className="reel-film" />
            <div className="reel-fold" />
            <Part
              name="index"
              facts={[video, audio]}
              raw={
                <p className="reel-raw">
                  moov mvhd trak tkhd mdia minf stbl stsd stts stss stsc stsz stco trak tkhd mdia minf stbl stsd stts
                  stsc stsz stco
                </p>
              }
            />
          </div>
          <div className="reel-head">
            <p>
              <img src="/badges/mediainfo.svg" alt="" className="dark:hidden" />
              <img src="/badges/mediainfo-light.svg" alt="" className="hidden dark:block" />
              <span>
                <span>Reading</span>
                <span>Skipping</span>
              </span>
            </p>
          </div>
          <div className="reel-track">
            <i />
            <i />
            <div>
              <div />
            </div>
          </div>
          <p className="reel-note">Under 1 MiB read, 354 MiB skipped</p>
        </div>
        <dl className="sr-only">
          {[container, video, audio, encoder].map(({ value, text }) => (
            <div key={value}>
              <dt>{value}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}
