# What the inventory leaves out, and why

Every root HTML page (154) and every root JavaScript file (140) is in `inventory.json`. None is excluded. These are the gaps inside that.

| Not covered | Why | Where it gets covered |
|---|---|---|
| Controls more than two taps deep | The crawl taps each kind of control, then each thing that tap reveals, and stops there | Phase 4, waves F and I |
| Controls inside folded sections: 12 kinds on `the-500.html`, 4 on `turn-and-burn.html` | On the page, but folded shut when the crawl arrived | Phase 4, wave I |
| Buttons that are off until something is chosen or finished | Recorded as "off until something else is done", not tapped | Phase 4, waves B and I |
| Signed-in, admin and Program Manager screens | The crawl is signed out and other hosts are refused. Nothing here may sign in as the owner | Phase 4, waves I and K, with the fake cloud |
| Plain links in lists | Recorded with where they lead, not tapped. Every one names a page that exists | Phase 4, wave I |
| The same control on many pages | Tapped on two pages, listed on all | Phase 4 repeats it wherever the engine differs |
| Text typed into fields | Recorded as "takes typing" | Phase 4, waves B, H and I |
| Phones: Safari, installed app, lock screen, vibration, push | The crawl uses Chromium at 390 pixels wide | Phase 4, wave J, and `IPHONE-SCRIPT.md` |
| Edits published from Program Manager | They live in the database, not in source | Phase 4, wave K, read only |
| What the live database and functions really run | Read from the files in `supabase/`, not from the live project | Phase 4, wave K |
| JavaScript in `tools/`, `tests/`, `supabase/` and `GO_LIVE/` | Not part of the app a person opens. Functions and automations are listed | Phase 3 for the tools |
| The other scheduled tasks on the owner's account | Personal, nothing to do with this app | Not covered, on purpose |

Known limit of the page crawl: a tap that only moves a highlight, opens the phone's own pop-up, picks a file or starts a download shows as "nothing seen" (48 kinds). Each was looked at on 2026-12-30. The option was already chosen, or it did one of those four things. `popeye.html` Skip does nothing before the circuit starts.
