<p>
  <a href="https://mediapeek.dg02002.workers.dev/">
    <picture><source media="(prefers-color-scheme: dark)" srcset="apps/mediapeek/public/badges/icon-light.webp" /><img src="apps/mediapeek/public/badges/icon-dark.webp" width="72" height="72" alt="" align="absmiddle" /></picture>
    <picture><source media="(prefers-color-scheme: dark)" srcset="resources/wordmark-light.svg" /><img src="resources/wordmark-dark.svg" height="72" alt="MediaPeek" align="absmiddle" /></picture>
  </a>
</p>

Inspect video, audio and subtitle tracks from a public URL without downloading the whole file.

**[Open MediaPeek](https://mediapeek.dg02002.workers.dev/)** · [User guide](docs/user-guide.md) · [Docs](#documentation) · [Report a bug](https://github.com/DG02002/mediapeek/issues/new/choose)

[![The MediaPeek home page with a sample report](resources/preview.webp)](https://mediapeek.dg02002.workers.dev/)

## What you get

- **Reads only what it needs.** MediaPeek asks the server for the parts of the file that MediaInfo needs.
- **Looks inside archives.** Paste a link to a `.zip` or `.tar` and see the media file inside it.
- **Keeps reports on your device.** No account. Your history stays in your browser until you clear it.
- **Compares two files.** See the differences between two reports line by line, as JSON or text.
- **Shares safely.** Copy the output, download a PNG, or create an encrypted [PrivateBin](https://privatebin.net) link that expires after a week.

> [!NOTE]
> MediaPeek logs each URL you submit. Read the [privacy page](https://mediapeek.dg02002.workers.dev/privacy) before you paste a private link.

## Try it

Paste one of these links into MediaPeek:

```text
https://download.blender.org/durian/trailer/sintel_trailer-720p.mp4
```

```text
https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/1080/Big_Buck_Bunny_1080_10s_1MB.mp4
```

<details>
<summary>Websites with more sample files</summary>

Open the page first, then copy the link to a media file.

- [HEVC Videos](https://lf-tk-sg.ibytedtos.com/obj/tcs-client-sg/resources/video_demo_hevc.html)
- [MPEG-H Audio](https://mpegh.com/academy/testing-and-qa/)
- [Dolby AC-4 Online Delivery Kit](https://ott.dolby.com/OnDelKits/AC-4/Dolby_AC-4_Online_Delivery_Kit_1.5/help_files/topics/kit_wrapper_MP4_multiplexed_streams.html)
- [PeterPee Atmos](https://www.peterpee.com/demo)
- [Kodi Samples](https://kodi.wiki/view/Samples)
- [Netflix Open Content](https://opencontent.netflix.com/)
- [Jellyfin Test Videos](https://repo.jellyfin.org/test-videos/)
- [4K-8K Dolby Vision Samples by Salty01](https://drive.google.com/drive/folders/1yAq-jgsb8pYa92PnGZkxyEV0E3VVkhiC)
- [Surround Sound by Buzz*Buzz_Buzz*](https://drive.google.com/drive/folders/1JxmeedtAtgmoafXv9rroiDOS2vEX7N4b)
- [Dolby Vision, Atmos, DTS-X Demos](https://1drv.ms/f/c/999a020cf5718098/EobEBJqZ92ZFipImX5WugTUB7xX5r5ko-omYcTJQ9chLPA)

</details>

## Documentation

- [User guide](docs/user-guide.md): which links work, reports, comparing and sharing
- [Architecture](docs/architecture.md): how the two Workers and the browser fit together, and why
- [Development](docs/development.md): run it locally, sample reports and checks
- [Release runbook](docs/release.md): how a version tag reaches production

## Contributing

Bug reports and small, focused fixes are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) before you open a pull request, and report vulnerabilities through the [security policy](SECURITY.md).

## License

**MediaPeek** is released under the [GNU GPLv3](LICENSE).

### Acknowledgments

- **MediaInfo**: Copyright © 2002–2026 MediaArea.net SARL. Analysis is powered by [mediainfo.js](https://github.com/buzz/mediainfo.js), a WebAssembly port of [MediaInfoLib](https://github.com/MediaArea/MediaInfoLib). ([License](https://mediaarea.net/en/MediaInfo/License)) Thanks to `@cjee21` for the seek patch shared in [MediaInfoLib #2555](https://github.com/MediaArea/MediaInfoLib/issues/2555).
- **PrivateBin**: Enables secure sharing of results. ([License](https://github.com/PrivateBin/PrivateBin/blob/master/LICENSE.md))
- **Apple Services Badges**: Video badge assets, including SD, HD, 4K, HDR, HDR10+, Dolby, Immersive, and 3D, are sourced from [Apple TV](https://tv.apple.com/), while audio badge assets (Lossless, Hi-Res Lossless, Apple Digital Master, Spatial Audio, AAC) are sourced from [Apple Music](https://music.apple.com/). Special thanks to @SuperSaltyGamer for providing the Apple Music SVG badges.
- **Cloudflare Workers**: MediaPeek runs on the free plan of [Cloudflare Workers](https://workers.cloudflare.com/).
- **T3 Code**: Parts of [AGENTS.md](AGENTS.md) are adapted from [T3 Code](https://github.com/pingdotgg/t3code). Copyright © 2026 T3 Tools Inc. ([MIT License](https://github.com/pingdotgg/t3code/blob/main/LICENSE))
- **Inter**: The app ships two subsets of the Inter typeface. ([License](apps/mediapeek/public/inter-license.txt))
