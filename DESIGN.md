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

- `web/assets/cinema-hero.webp|jpg` — hero scene (dark home theater, friends, big screen).
- `web/assets/cinema-devices.webp|jpg` — Apple-style dark device trio for the ecosystem section.
- `web/assets/syncora-mark.svg` — dark rounded tile, white reel ring, red play triangle.
- Legacy `poster-*.webp|jpg`, `*-new.jpg` remain in git history only; not referenced.

## Shape & depth

- Cards and panels: 16–26px radius, 1px hairline border, soft near-black shadow on hover.
- Buttons, tabs, inputs, chips: full pills (999px); segmented controls on a recessed
  dark track with the active item in white-on-black (inverted in light theme).
- No hard offset shadows, no paper/print textures, no sprocket decoration. The only
  remaining perforation is a faint hairline in the Android backdrop.

## Motion

- Hover lift −4px on cards, scale 1.02–1.04 on buttons, 160–240ms `cubic-bezier(.22,1,.36,1)`.
- Splash: mark scales in, wordmark rises, then the scene fades in.
- All motion is GPU-only (transform/opacity) and disabled under `prefers-reduced-motion`.

## Glass budget (web)

At most three active `backdrop-filter` layers: scrolled landing header, hero preview
card, modal backdrop. Lobby topbar, room chrome and fullscreen HUD are opaque or
translucent without blur.

## Android mapping

- `Color.kt` defines the Nocturne palette (names kept for callers); `Type.kt` holds
  Inter Tight / Inter / IBM Plex Arabic / JetBrains Mono; `Theme.kt` sets radius
  8/12/16/22/28dp; `ScreenMotion.kt` draws the new dark-tile emblem and backdrop.
- Auth screen keeps the "no Settings before sign-in" guard and APK focus.
