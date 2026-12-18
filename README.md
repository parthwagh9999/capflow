# CapFlow — Mindful Daily Tab Limit Companion

> Caps tab overload with a gentle zen limit, safe Parking Lot stash, living Bonsai companion, and +30m Research Burst pass.

**Manifest V3 (`v1.0.0`)** · Local-First · Zero Login · Zero Tracking

![CapFlow Preview](docs/preview.png)

## What It Can Do (Screenshots)

| 1. Living Bonsai & Tab Cap | 2. Research Burst Mode |
| :---: | :---: |
| ![1. Living Bonsai & Tab Cap](docs/01-overview.png)<br>_Visual Bonsai gauge tracks open tabs against your daily comfort cap._ | ![2. Research Burst Mode](docs/02-action.png)<br>_Temporarily suspends cap enforcement during intense research bursts._ |

| 3. Parking Lot Auto-Stash | 4. Clean Sweep & Reset |
| :---: | :---: |
| ![3. Parking Lot Auto-Stash](docs/03-controls.png)<br>_Excess older tabs safely stashed in the searchable Parking Lot._ | ![4. Clean Sweep & Reset](docs/04-result.png)<br>_Restore stashed tabs individually or clear the parking lot cleanly._ |

## Overview
Gentle daily tab cap with safe Parking Lot stashing, living Bonsai visual, and Research Burst pass. Built using `Toolbar Action Popup, Background Service Worker` with `chrome.storage.local` persistence and zero external dependencies.

## Features
- Customizable per-window tab cap with live color-coded toolbar badge (`7/10`) and optional pinned-tab exclusion
- Auto-Stash Oldest Idle Tab mode safely moves extras to Parking Lot (preserving pinned/group metadata)
- Adorable SVG Bonsai companion that thrives when you stay within cap
- +30 Min Research Burst temporary cap-doubler pass with live remaining-minutes badge
- Configurable Zen Sweep idle threshold + searchable Parking Lot with Restore All, JSON export, Undo Clear, and Reset Defaults

## Reset & Data Controls
Dedicated recovery and reset actions are built into the UI so you can clear state cleanly at any point:

- `Restore All`
- `Clear`
- `Undo`
- `Reset Defaults`

## Permissions & Privacy
**Permissions declared in `manifest.json`:** `tabs, tabGroups, storage, alarms, notifications`

- **`tabs`**: Reads/manages open browser tabs, URLs, or titles only when performing user-initiated tab actions.
- **`tabGroups`**: Reads and preserves Chrome Tab Group names and colors.
- **`storage`**: Persists user preferences, rules, and local data inside `chrome.storage` without external servers.
- **`alarms`**: Schedules periodic background timers and non-blocking reminders cleanly under Manifest V3.
- **`notifications`**: Displays local desktop reminder notifications with interactive action buttons.

All data stays inside your browser profile. See [PRIVACY.md](PRIVACY.md).

## Install Locally (Developer Mode)
1. Clone or download this repository:
   ```bash
   git clone https://github.com/parthwagh9999/capflow.git
   ```
2. Open Chrome and go to `chrome://extensions`.
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the cloned `capflow` folder.

## Project Structure
```text
capflow/
.gitignore
LICENSE.md
PRIVACY.md
README.md
background.js
manifest.json
docs/
  preview.png
  01-overview.png
  02-action.png
  03-controls.png
  04-result.png
icons/
  icon128.png
  icon16.png
  icon48.png
popup/
  popup.css
  popup.html
  popup.js
```

## License
Source-Available for **Personal, Non-Commercial Use Only**. See [LICENSE.md](LICENSE.md).
