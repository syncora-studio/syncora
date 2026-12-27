# Syncora Design System — "Nocturne"

Cinematic modern identity (dark glass + signal red + Inter typography + cinematic
photography). The web layer lives in `web/styles/poster.css` (loaded last) with
`web/styles/reelroom.css` as the structural base. Android mirrors it through
`ui/theme/Color.kt`, `Type.kt`, `Theme.kt` and `ui/motion/ScreenMotion.kt`.

## Tokens

- Dark: canvas `#060607`, surface `#0E0E11`, raised `#18181C`, raised-high `#222228`,
  ink `#F5F5F7`, secondary `#A1A1A8`, muted `#6E6E77`.
- Light: canvas `#F5F5F7`, surface `#FFFFFF`, raised `#EFEFF2`, ink `#1D1D1F`,
  secondary `#515154`.
- Signal red `#FF2D3A` (light `#E50914`), hover `#FF4A56`; sync emerald `#34D399`;
  amber `#FBBF24`; danger `#FF453A`.
- Hairlines: white 8% / 18% in dark, black 8% / 18% in light.
- Web exposes these as `--rr-*`; legacy `--cp-*`, `--studio-*`, `--bg-*`, `--ink*`
  and `--accent` names are bridged to them in `poster.css`.

## Type

Inter Tight 700 (display, tracking −0.03em), Inter 400/500/600 (UI),
IBM Plex Sans Arabic (Arabic display + UI), JetBrains Mono (codes/timecodes).
Android font files: `inter_regular`, `inter_medium`, `inter_semibold`,
`intertight_semibold`, `intertight_bold` (+ existing IBM Plex Arabic, JetBrains Mono).

## Shape & components

- Cards/panels: radius 16–26px, hairline border, soft black shadow on hover.
- Buttons/tabs/inputs/chips: pills; segmented tabs = recessed track + inverted active pill.
- Hero: full-bleed cinematic image, dark gradient scrim, white Inter Tight headline,
  red primary pill + glass secondary pill, floating glass "now playing" card.
- Sections: centered editorial heading with red uppercase kicker, 3-up soft gradient cards.
- Lobby: quiet black sidebar/topbar, poster-first cards with hover lift, full-bleed
  featured banner with directional scrim.
- Room: black stage, rounded transport with red play, dark chat bubbles, self messages red.
- Fullscreen HUD and modals: neutral dark glass, red play/primary, pill buttons.

## Motion & performance

GPU-only transform/opacity transitions; `prefers-reduced-motion` collapses all motion.
Web blur budget: landing header (scrolled), hero preview card, modal backdrop only.
Android touch targets ≥48dp, `testTag` and `contentDescription` preserved.

## Guardrails kept

- No Settings access before sign-in (web `#auth-view`/Android `AuthScreen`).
- APK download visible in hero, every device tab, `#cp-phone-apk-bar`, mobile lobby.
- RTL parity: native Arabic fonts, zero tracking, mirrored scrims/gradients, LTR URL inputs.
- No changes to Firebase auth/Firestore/WebRTC/sync math, signing or permissions.
- `strings.xml` parity across EN/AR/FR/ES (445 keys each).
