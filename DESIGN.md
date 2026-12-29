# Syncora — Design System: "Obsidian Silver"

Web identity (current): black glass, silver chrome, monochrome imagery and a new
type pairing. Implemented by `web/styles/obsidian.css`, loaded last after
`nocturne.css`. The legacy layers keep the structure and the JS keep the logic;
the red hue was swept out of every stylesheet (all warm reds became neutral
silver) and the Obsidian layer re-frames the lobby, room, modals and landing.
Android mirrors the same Obsidian Silver palette (`Color.kt`), silver chrome primary
buttons and the silver mark (`ic_syncora_mark.xml`, launcher) — no dominant red.

## Palette (web · `--ob-*`, bridged onto `--rr-*`)

| Role | Dark — Obsidian | Light — Platinum |
| --- | --- | --- |
| Canvas (`--ob-void`) | `#050506` | `#E7E9ED` |
| Glass panel (`--ob-glass`) | `rgba(18,19,23,.56)` | `rgba(255,255,255,.62)` |
| Glass raised (`--ob-glass-2`) | `rgba(27,29,35,.64)` | `rgba(255,255,255,.78)` |
| Inset well (`--ob-glass-3`) | `rgba(255,255,255,.045)` | `rgba(11,13,18,.045)` |
| Ink (`--ob-ink`) | `#F5F6F8` | `#0B0C10` |
| Secondary ink (`--ob-ink-2`) | `#AAB0BA` | `#4A4F5A` |
| Muted ink (`--ob-ink-3`) | `#767C87` | `#7A808B` |
| Hairline (`--ob-line`) | `rgba(255,255,255,.09)` | `rgba(11,13,18,.10)` |
| Strong hairline (`--ob-line-2`) | `rgba(255,255,255,.19)` | `rgba(11,13,18,.22)` |
| Chrome (primary button) | `#FFFFFF → #E4E7EC → #A9B0BC`, ink `#07080A` | `#4B505B → #24272F → #0D0E12`, ink `#F7F8FA` |
| Accent (`--rr-ember`) | `#E8EAEE` | `#16181D` |
| Sync mint (`--rr-sync`) | `#7FE3BC` | `#7FE3BC` |

The landing hero and the room stage are always dark (they sit on photos / video);
all other surfaces follow the active theme through the `--ob-*` tokens.

## Typography

- Display (Latin): **Sora** 600/700, tight tracking (`-0.03em` to `-0.04em`).
- UI (Latin): **Manrope** 400–800.
- Arabic display + UI: **IBM Plex Sans Arabic** 400–700, zero tracking.
- Mono (room codes, friend codes, timecodes, diagnostics): **JetBrains Mono**.
- Headlines use tight leading (≈1.0) and balance across lines; body copy is 14–15px
  with 1.55 line height and secondary ink color.

## Imagery

- `web/assets/cinema-hero.webp|jpg` — hero scene: cinema audience. Unsplash
  (`photo-1517604931442-7e0c8ed2963c`), Unsplash License. Now stored in grayscale.
- `web/assets/cinema-screen.webp|jpg` — empty cinema with a lit screen; used inside the
  hero player mock and the sync tile. Unsplash (`photo-1595769816263-9b910be24d5f`).
  Grayscale.
- `web/assets/cinema-devices.webp|jpg` — dark laptop/device photo for the ecosystem
  section. Unsplash (`photo-1517336714731-489689fd1ca8`). Grayscale.
- `web/assets/syncora-mark.svg` — flat single-colour silver glyph (`#E7E9ED`): open
  sync ring, ring end dot and play triangle on transparent. No tile, no gradient, no
  glow. Drives favicon, splash, header and lobby brand. The Android launcher still
  uses the red emblem.
- Legacy `poster-*.webp|jpg`, `*-new.jpg`, `syncora-hero-cinema.jpg`,
  `syncora-devices-3d.jpg` and `syncora-ribbon.webp` remain in git history only;
  not referenced.

## Shape & depth

- Controls are **chrome pills** (999px radius): primary = polished silver gradient
  with dark ink and an inset highlight; secondary / ghost / icon buttons = frosted
  glass pills with a hairline border. Inputs are 14px-radius glass wells.
- Cards and sheets: 20–30px radius, 1px hairline border, deep soft shadow, glass blur
  over the obsidian backdrop (22px blur, 140–150% saturation).
- No coloured glow, no warm hue, no paper/print textures, no sprocket decoration.

## Motion

- One curve (`cubic-bezier(.22,1,.36,1)`): 160ms for colour, border and opacity, 120ms
  for transform. Every control on landing, lobby, room and modals shares this set.
- Hover changes colour or surface only; nothing lifts, tilts, scales or zooms.
  Press dips a control to 0.97. Same behaviour at 320px, tablet and desktop.
- No looping decoration: no Ken Burns, no pulsing dots or play discs, no floating or
  cycling bubbles, no equaliser or progress loops, no sheen tracking.
- Kept motion: one staggered hero entrance, one screen entrance, scroll reveal for
  tiles/steps/room cards, splash mark pop, and the ticking hero preview clock.
- GPU-only (transform, opacity, colour) and disabled under `prefers-reduced-motion`.

## Nocturne v2 — "Projection Room" layout layer (`web/styles/nocturne.css`)

Loaded after `poster.css`; it replaces the landing markup and re-frames lobby/room.

- **Hero**: full-bleed cinema photo, left editorial headline ("Same film. / Same
  second." with a muted second line), 12px-radius CTA buttons (not pills), a quiet
  start-aligned APK row, and a glass player window on the right with live clock,
  chat bubbles, voice pill and a ticking progress bar.
- **Buttons on phones**: hero CTAs stack full width; lobby keeps the "New room"
  label beside APK/settings/profile/sign-out (40px targets); the room drops the
  topbar "Load video" while the empty stage already shows its own loader.
- **Features**: asymmetric bento — one tall "sync" tile with a TV + phone visual
  using real cinema stills, plus two stacked tiles (voice wave + reactions, room
  rows). No icon-left cards; nothing overlaps text.
- **How it works**: sticky heading column + three numbered rule-separated rows.
- **Lobby**: featured banner glass pills (status + code), room cards as 16:9 poster
  cards with a single title, optional distinct media line, and a meta row with code.
  Room name is never repeated as its own subtitle (fixed in `lobby.js`).
- **Room**: full-height cinema grid — stage fills the left column with the transport
  attached, comms panel fills the right column. No dead space under the controls.
  "+ Save title" and "+ Add link" are dashed glass rows, not full-width pills.
- **Download hub**: device tabs sit under the heading, left aligned (start in RTL),
  with an underline for the active tab. The Android tab keeps one APK action: the
  persistent phone APK bar below it becomes the primary button for that tab.
  The device photo is grayscale so it stays inside the palette.

## Motion (web)

- Hero: staggered copy rise and screen entrance. Bento tiles and step rows reveal on
  scroll via `cinema-pulse.js`. The hero preview clock ticks the time and bar.
- Controls: one shared transition set, colour-only hover, 0.97 press dip, 2px
  focus-visible ring. See the Motion section above; looping decoration is removed.

## Glass budget (web)

Frosted surfaces are used sparingly: scrolled header / lobby topbar / room topbar,
hero player window (bar, bubbles, controls), bento tiles, lobby status pills, room
transport + comms panel, and modal sheets. Fullscreen HUD stays translucent without
blur.

## Obsidian Silver layer (`web/styles/obsidian.css`)

- **Lobby shell**: the vertical rail is gone. A sticky glass header uses a three-column
  grid — brand left, pill dock nav centered (Rooms / Library / Friends / History,
  active tab is a chrome pill), actions right (APK, New room, settings, profile,
  sign out). Below 1080px the nav drops to a scrollable pill row.
- **Rooms**: the toolbar is one glass dock (search, code well, Join, TV QR). The
  featured banner is a framed monochrome hero with glass status pills and a chrome
  watch button. Room cards are frosted tiles with hairline borders; the poster
  desaturates until hover.
- **Friends**: code card is a glass pill with a mono silver code; Add friend is one
  glass dock; friend cards are glass tiles.
- **Room**: glass topbar, floating glass stage frame and a glass transport deck with a
  chrome play disc and glass reaction pills. The timeline is YouTube-style: a 3px
  silver progress line that grows on hover, a soft white thumb, and a preview bubble
  (frame or poster still + time in minutes) on hover and drag, inline and in
  fullscreen, LTR and RTL. The deck has no word buttons: sync dot, speed/quality
  selects and round icon buttons (fit, stats, re-sync, auto-sync, fullscreen) with
  tooltips; the media title, drift readout and phase wave live in fullscreen and the
  diagnostics panel only. On phones the room header becomes one row of seven even
  round buttons (Load video first, silver), and the deck is two rows: transport with
  timecode, then sync dot with option icons. The comms
  panel is a frosted deck with a segmented pill tab bar; chat bubbles, composer, voice
  card and in-room list use inset glass wells. The empty stage is always obsidian in
  both themes with a chrome play disc and a single chrome Load button.
- **Modals**: one frosted sheet with silver hairline, glass fields, pill actions and
  monochrome avatar presets.
- **Motion**: same curve and timings as Nocturne — colour-only hover, 0.97 press dip,
  2px focus ring, reduced-motion guard.

## Android mapping

- `Color.kt` carries the Obsidian Silver tokens (names kept for callers): black
  glass surfaces, silver chrome primary (`#E9EBEF`, ink `#07080A`), mint sync
  `#7FE3BC`, amber drift, crimson only for destructive; light theme is Platinum
  with dark chrome primary `#16181D`.
- `Type.kt` holds Inter Tight / Inter / IBM Plex Arabic / JetBrains Mono;
  `Theme.kt` sets radius 8/12/16/22/28dp; `ScreenMotion.kt` draws the flat silver
  emblem (same glyph as the web mark) and backdrop.
- Launcher icon: `ic_syncora_background` is `#0E0E11`; `ic_launcher_foreground`,
  `drawable/ic_syncora_mark.xml`, `mipmap-anydpi/ic_launcher(_round).xml` and the
  PNG mipmaps carry the same silver glyph. No old ribbon icon remains.
- **Friends tab**: Instagram-style circles (silver ring + presence dot, first
  name below, 3–8 columns) replace the old rows; tapping a circle opens a
  profile sheet (cover banner, ringed avatar, @handle, presence, bio, code,
  socials, Join / Invite / Remove). Search filters circles; Requests tab and
  add-by-code stay.
- **Home friends strip**: the Rooms (Home) tab shows a horizontal row of the
  same friend circles with a "Manage" button that opens the Friends tab; on web
  this is `#home-friends-strip` / `#home-friends-list`, on Android
  `HomeFriendsStrip` (`home_friends_strip`).
- **Profile sheet**: cover banner, overlapping silver-ring avatar, headline name,
  @handle, stats row, friend-code pill with QR/copy, mood, avatar presets,
  socials; carries the Settings entry on phones.
- **Phone lobby header**: brand + scan + avatar only; TV pairing and settings
  move to the rail (tablet/TV) or the profile sheet.
- Auth screen keeps the "no Settings before sign-in" guard and APK focus.
- **Ads (non-intrusive)**: web shows a small labelled, dismissible card in three
  spots (landing above footer, lobby after the rooms list, room Library tab) while
  `ADS_CONFIG.adsenseClient` is empty; set it plus `ADS_CONFIG.slots` in
  `web/config.js` to serve real AdSense units there. Android shows one AdMob
  banner in the lobby only (above the bottom tabs / under the side rail); set
  `ADMOB_APP_ID` and `ADMOB_BANNER_UNIT_ID` repository secrets for real ads, else
  debug builds use Google test IDs and release builds hide the banner. Ads never
  appear inside the player, voice call or chat.
- **Room header + deck**: "Load video" is one round silver icon button on every
  width; quick emoji reactions row removed; lobby header is one row from 641px up
  (brand | tabs | actions), never cut off.
