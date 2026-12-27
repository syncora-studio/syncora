# Syncora — Design System: "Nocturne"

Cinematic modern identity, in the spirit of the best streaming and premium hardware apps:
deep black glass, one vivid red signal, crisp neutral typography and full-bleed
cinematic photography. Implemented on the web by `web/styles/poster.css`
(loaded last, after `reelroom.css`) and on Android by `ui/theme/*`,
`ui/motion/ScreenMotion.kt` and the hardcoded-hex remap across screens.

## Palette

| Role | Dark | Light |
| --- | --- | --- |
| Canvas (`--rr-lamp`) | `#060607` | `#F5F5F7` |
| Surface (`--rr-house`) | `#0E0E11` | `#FFFFFF` |
| Raised (`--rr-seat`) | `#18181C` | `#EFEFF2` |
| Raised high (`--rr-seat-hi`) | `#222228` | `#E3E3E8` |
| Primary ink (`--rr-ink`) | `#F5F5F7` | `#1D1D1F` |
| Secondary ink (`--rr-ink-2`) | `#A1A1A8` | `#515154` |
| Muted ink (`--rr-ink-3`) | `#6E6E77` | `#86868B` |
| Hairline (`--rr-line`) | `rgba(255,255,255,.08)` | `rgba(0,0,0,.08)` |
| Strong hairline | `rgba(255,255,255,.18)` | `rgba(0,0,0,.18)` |
| Signal red (`--rr-ember`) | `#FF2D3A` | `#E50914` |
| Red hover (`--rr-ember-hi`) | `#FF4A56` | `#C40812` |
| Sync emerald (`--rr-sync`) | `#34D399` | `#0E8F5A` |
| Warning amber (`--rr-warn`) | `#FBBF24` | `#B45309` |
| Danger (`--rr-danger`) | `#FF453A` | `#D70015` |

The landing hero is always dark (it sits on the cinematic photo); sections, lobby
and room follow the active theme through the tokens above.

## Typography

- Display (Latin): **Inter Tight** 700, tight tracking (`-0.03em`).
- UI (Latin): **Inter** 400/500/600.
- Arabic display + UI: **IBM Plex Sans Arabic** 400–700, zero tracking.
- Mono (room codes, timecodes, diagnostics): **JetBrains Mono**.
- Headlines use tight leading (≈1.0) and balance across lines; body copy is 15–19px
  with 1.55 line height and secondary ink color.

## Imagery

- `web/assets/cinema-hero.webp|jpg` — hero scene: cinema audience under red seats.
  Photo by Unsplash (`photo-1517604931442-7e0c8ed2963c`), Unsplash License, free to use.
- `web/assets/cinema-screen.webp|jpg` — empty cinema with a lit screen; used inside the
  hero player mock and the sync tile. Unsplash (`photo-1595769816263-9b910be24d5f`).
- `web/assets/cinema-devices.webp|jpg` — dark laptop/device photo for the ecosystem
  section. Unsplash (`photo-1517336714731-489689fd1ca8`).
- `web/assets/syncora-mark.svg` — flat single-colour signal-red glyph: open sync ring,
  ring end dot and play triangle on transparent. No tile, no gradient, no glow. The
  same glyph drives favicon, splash, header, lobby brand and the Android
  `ic_syncora_mark` vector plus `SyncoraAnimatedEmblem`.
- Legacy `poster-*.webp|jpg`, `*-new.jpg`, `syncora-hero-cinema.jpg`,
  `syncora-devices-3d.jpg` and `syncora-ribbon.webp` remain in git history only;
  not referenced.

## Shape & depth

- Cards and panels: 16–26px radius, 1px hairline border, 6–14px hairline shadows.
- Action buttons (primary, secondary, ghost, shield, icon-text): one 12px control
  radius (`--nx-control-r`), no coloured glow or drop shadow. Device tabs are
  underline tabs in a rule, not pills. True circles stay only for play discs and
  avatars; segmented tracks keep their inset pills.
- No hard offset shadows, no paper/print textures, no sprocket decoration. The only
  remaining perforation is a faint hairline in the Android backdrop.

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

## Android mapping

- `Color.kt` defines the Nocturne palette (names kept for callers); `Type.kt` holds
  Inter Tight / Inter / IBM Plex Arabic / JetBrains Mono; `Theme.kt` sets radius
  8/12/16/22/28dp; `ScreenMotion.kt` draws the flat red emblem (same glyph as the
  web mark) and backdrop.
- Launcher icon: `ic_launcher_background` is `#0E0E11`; `ic_launcher_foreground`,
  `mipmap-anydpi/ic_launcher(_round).xml` and the PNG mipmaps (48–192px) all carry
  the same flat red glyph. No old ribbon icon remains.
- Auth screen keeps the "no Settings before sign-in" guard and APK focus.
