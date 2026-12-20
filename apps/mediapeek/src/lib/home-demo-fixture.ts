import type { MediaInfoJSON } from "~/types/media"

const sampleObjectResult = {
  media: {
    track: [
      {
        "@type": "General",
        CompleteName: "Demo-Showcase-Clip.mkv",
        Archive_Name: "MediaPeek-Demo-Pack.zip",
        Format: "Matroska",
        Duration_String3: "2 min 14 s",
        FileSize_String4: "186 MiB",
        OverallBitRate_String: "11.7 Mb/s",
      },
      {
        "@type": "Video",
        Format: "HEVC",
        Format_Profile: "Main 10@L5@Main",
        HDR_Format: "Dolby Vision, HDR10",
        Width: "3840",
        Height: "2160",
        FrameRate_String: "23.976 FPS",
        BitRate_String: "9 500 kb/s",
      },
      {
        "@type": "Audio",
        Format: "E-AC-3 JOC",
        CommercialName: "Dolby Digital Plus with Dolby Atmos",
        ChannelLayout: "L R C LFE Ls Rs",
        SamplingRate_String: "48.0 kHz",
        BitRate_String: "768 kb/s",
        Language: "English",
      },
      { "@type": "Text", Format: "utf8", Language: "English", Title: "CC" },
    ],
  },
  creatingLibrary: { name: "MediaInfoLib", version: "26.10", url: "https://mediaarea.net/MediaInfo" },
} satisfies MediaInfoJSON

const sampleTextResult = [
  "General",
  "Complete name                            : MediaPeek-Demo-Pack.zip / Demo-Showcase-Clip.mkv",
  "Format                                   : Matroska",
  "Duration                                 : 2 min 14 s",
  "Overall bit rate                         : 11.7 Mb/s",
  "",
  "Video",
  "Format                                   : HEVC",
  "HDR format                               : Dolby Vision, HDR10",
  "Width                                    : 3 840 pixels",
  "Height                                   : 2 160 pixels",
  "Frame rate                               : 23.976 FPS",
  "",
  "Audio",
  "Commercial name                          : Dolby Digital Plus with Dolby Atmos",
  "Channels                                 : 6 channels",
  "Sampling rate                            : 48.0 kHz",
].join("\n")
const tracks = sampleObjectResult.media.track.map((track) => {
  const fields = Object.entries(track).filter(([name]) => name !== "@type")
  return {
    xml:
      '<track type="' +
      track["@type"] +
      '">' +
      fields.map(([name, value]) => "<" + name + ">" + String(value) + "</" + name + ">").join("") +
      "</track>",
    html:
      "<h2>" +
      track["@type"] +
      "</h2><dl>" +
      fields.map(([name, value]) => "<dt>" + name + "</dt><dd>" + String(value) + "</dd>").join("") +
      "</dl>",
  }
})
export const homeDemoFixture = {
  sourceUrl: "https://cdn.example.com/public/media/MediaPeek-Demo-Pack.zip#Demo-Showcase-Clip.mkv",
  results: {
    json: JSON.stringify(sampleObjectResult, null, 2),
    text: sampleTextResult,
    xml: "<MediaInfo><media>" + tracks.map((track) => track.xml).join("") + "</media></MediaInfo>",
    html: "<!doctype html><html><body>" + tracks.map((track) => track.html).join("") + "</body></html>",
  },
}
