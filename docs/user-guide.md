# User guide

Open [MediaPeek](https://mediapeek.dg02002.workers.dev/app), paste a public link to a media file and press <kbd>Enter</kbd>. The report opens on its own page and is saved in your browser.

## Which links work

| Link                                               | Works                                    |
| -------------------------------------------------- | ---------------------------------------- |
| Direct `http` or `https` link to a media file      | Yes                                      |
| Direct link to a `.zip` or `.tar` with media in it | Yes, for a media file inside it          |
| Public Google Drive file link                      | Yes, unless Google is limiting the file  |
| Google Drive folder                                | No, open the folder and copy a file link |
| OneDrive sharing page                              | No, use a direct download link           |
| Web page with a player on it                       | No, use the link to the file itself      |
| File that needs a login, or is on your own network | No                                       |

## When a report is incomplete

MediaPeek reads only part of a file, so some values can be missing. A notice on the report tells you why:

- **The server doesn't support partial downloads.** MediaPeek can read only the beginning of the file.
- **The size of a file in an archive is estimated.** Its size and bitrate are marked as estimates.

If an analysis fails, select **Retry** on its page. If it was interrupted, select **Resume analysis**. Links that expire need a new link.

## Reports and history

- **Recent** lists every link you analyzed. Opening a saved report doesn't fetch the file again.
- **Options → View as** switches between the default view, JSON and text. **Full Details** shows every field MediaInfo found.
- **Options → Analyze again** replaces a saved report with a fresh one.
- **Compare** in a report's menu shows it next to another finished report, line by line.
- **Settings → Clear history** removes your links, reports and saved share links from this browser. Reports you already shared stay online until they expire.

## Copy, share and download

All three are in the **Options** menu:

- **Copy** puts the JSON or text on your clipboard.
- **Share** encrypts the output in your browser and uploads it to [PrivateBin](https://privatebin.net). The link works for one week, and anyone with the full link can read the report.
- **Download PNG** saves the report as an image. It appears only in up-to-date browsers.

## Privacy

> [!WARNING]
> The link you submit is logged in full. Don't paste links that contain passwords or private tokens.

Your reports stay in your browser. The [privacy page](https://mediapeek.dg02002.workers.dev/privacy) has the details.
