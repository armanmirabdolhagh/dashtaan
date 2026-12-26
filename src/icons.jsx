// SVG icon primitives — pure presentational components (automatic JSX runtime, no app deps).
// Base stroke style follows the app's design system (round caps/joins, thin 1.5 stroke) —
// see the icon set redrawn below from the "Dashtaan" Figma draft's line-icon reference (Iconsax-
// style linear pack: arrow-circle-left/right, bubble, calendar, drop, frame, grammerly, setting-2,
// sms-notification, sun). All colors are currentColor (never hardcoded), so every icon still
// inherits theme/context color the same way the rest of this file always has.
// `I`, `IcoCheck` and `IcoPhone` live in icon-base.jsx (2026-11-17) so the first-run onboarding screen
// can draw them without loading this whole set; re-exported below, so every import still works.
import { I, IcoCheck, IcoPhone } from './icon-base.jsx';
const IcoToday=p=><I {...p} d={<><rect x="4" y="4" width="16" height="16" rx="4"/><line x1="12" y1="9" x2="12" y2="15"/><line x1="9" y1="12" x2="15" y2="12"/></>}/>;
// IcoCal — redrawn from calendar.svg (rounded calendar, two header hangers, dot grid).
const IcoCal=p=><I {...p} d={<><path d="M8 2.5V5"/><path d="M16 2.5V5"/><path d="M3.5 9.09H20.5"/><path d="M21 8.5V17C21 20 19.5 22 16 22H8C4.5 22 3 20 3 17V8.5C3 5.5 4.5 3.5 8 3.5H16C19.5 3.5 21 5.5 21 8.5Z"/><path d="M15.7 13.7h.01" strokeWidth="2.2"/><path d="M15.7 16.7h.01" strokeWidth="2.2"/><path d="M12 13.7h.01" strokeWidth="2.2"/><path d="M12 16.7h.01" strokeWidth="2.2"/><path d="M8.3 13.7h.01" strokeWidth="2.2"/><path d="M8.3 16.7h.01" strokeWidth="2.2"/></>}/>;
// IcoData — the maintainers' Figma glyph (2026-10-10): rounded document with a folded-in bottom-left corner
// and two text lines. Native 22×22 artwork, placed in a 24-unit box (viewBox -1 -1 24 24) so it
// renders at the same scale and stroke weight as the 24-grid nav icons beside it.
const IcoData=p=><I {...p} viewBox="-1 -1 24 24" d={<><path d="M14.75 0.75H6.75C2.75 0.75 0.75 2.75 0.75 6.75V19.75C0.75 20.3 1.2 20.75 1.75 20.75H14.75C18.75 20.75 20.75 18.75 20.75 14.75V6.75C20.75 2.75 18.75 0.75 14.75 0.75Z"/><path d="M5.75 8.25H15.75"/><path d="M5.75 13.25H12.75"/></>}/>;
// IcoInsight — redrawn from frame.svg (two bars of different height on a baseline, i.e. a
// minimal bar-chart glyph — a better fit for the Insights tab than the old sunburst shape).
const IcoInsight=p=><I {...p} d={<><path d="M13.76 18.9V7.1C13.76 5.6 14.4 5 15.99 5H17.03C18.62 5 19.26 5.6 19.26 7.1V18.9"/><path d="M5.26 18.9V12.1C5.26 10.6 5.9 10 7.49 10H8.53C10.12 10 10.76 10.6 10.76 12.1V18.9"/><path d="M2 19H22"/></>}/>;
// IcoSun — redrawn from sun.svg (open ring + 8 short rays).
const IcoSun=p=><I {...p} d={<><circle cx="12" cy="12" r="5"/><path d="M12 2.5v1.2"/><path d="M12 20.3v1.2"/><path d="M21.5 12h-1.2"/><path d="M3.7 12H2.5"/><path d="M18.9 5.1l-.85.85"/><path d="M5.95 18.05l-.85.85"/><path d="M18.9 18.9l-.85-.85"/><path d="M5.95 5.95l-.85-.85"/></>}/>;
const IcoMoon=p=><I {...p} d={<path d="M20 14.5A8 8 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5Z"/>}/>;
// IcoBell — redrawn from sms-notification.svg (rounded message bubble + read-chevron + accent dot).
// `dot` prop: fills the icon's own accent circle tangerine (unread-notifications state) —
// the ONLY hardcoded color in this file, matching the reference SVG's #CC4429 bell dot.
// Kept as an icon prop (not a CSS overlay) so the badge sits exactly in the circle already
// drawn into the glyph instead of floating next to it.
const IcoBell=({dot,...p})=><I {...p} d={<><path d="M22 10.5V15.5C22 19 20 20.5 17 20.5H7C4 20.5 2 19 2 15.5V8.5C2 5 4 3.5 7 3.5H14"/><path d="M7 9L10.13 11.5C11.16 12.32 12.85 12.32 13.88 11.5L15.06 10.56"/><circle cx="19.5" cy="5.5" r="2.5" {...(dot?{fill:'#CC4429',stroke:'#CC4429'}:{})}/></>}/>;
// IcoChat — exact paths from the design reference (message-bubble-with-tail + typing-dots +
// accent circle). The accent circle keeps the reference's hardcoded #CC4429 stroke (same
// hardcoded-accent exception IcoBell's `dot` prop already carries in this file) since it's a
// fixed brand-accent mark, not a themeable icon color; the bubble outline and typing dots are
// currentColor like every other icon here so they still follow the button's own color.
const IcoChat=p=><I {...p} d={<><path d="M22 10V13C22 17 20 19 16 19H15.5C15.19 19 14.89 19.15 14.7 19.4L13.2 21.4C12.54 22.28 11.46 22.28 10.8 21.4L9.3 19.4C9.14 19.18 8.77 19 8.5 19H8C4 19 2 18 2 13V8C2 4 4 2 8 2H14"/><circle cx="19.5" cy="4.5" r="2.5" stroke="#CC4429"/><path d="M15.9965 11H16.0054" strokeWidth="2"/><path d="M11.9955 11H12.0045" strokeWidth="2"/><path d="M7.99451 11H8.00349" strokeWidth="2"/></>}/>;
const IcoDown=p=><I {...p} d={<><line x1="12" y1="4" x2="12" y2="15"/><polyline points="7 11 12 16 17 11"/><line x1="5" y1="20" x2="19" y2="20"/></>}/>;
// Plain disclosure chevron (no stem/baseline) — the Settings page's "opens a sub-page" row
// indicator, per the design settings mockup's caret glyph. Distinct from IcoDown above, which
// is a download icon (stem+baseline) reused elsewhere and too busy for a small inline row marker.
const IcoChevronDown=p=><I {...p} d={<polyline points="6 9 12 15 18 9"/>}/>;
// IcoChevronLeft (added 2026-08-13, Data-tab IA follow-up) — the "‹" disclosure chevron for rows
// that navigate to a whole separate screen (DataTab's Doctor/Tests rows), as opposed to the
// accordion rows that expand in place. Points left because in this RTL app "deeper into the app"
// reads right-to-left, same convention as IcoArrowCircleLeft's prev-month glyph elsewhere.
const IcoChevronLeft=p=><I {...p} d={<polyline points="15 6 9 12 15 18"/>}/>;
const IcoUp=p=><I {...p} d={<><line x1="12" y1="20" x2="12" y2="9"/><polyline points="7 13 12 8 17 13"/><line x1="5" y1="4" x2="19" y2="4"/></>}/>;
const IcoTrash=p=><I {...p} d={<><polyline points="4 7 20 7"/><path d="M6 7l1 13h10l1-13"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/><path d="M9 7V4h6v3"/></>}/>;
const IcoLock=p=><I {...p} d={<><rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></>}/>;
const IcoCloud=p=><I {...p} d={<path d="M7 18a4 4 0 0 1 0-8 5 5 0 0 1 9.6-1.3A3.5 3.5 0 0 1 17.5 18Z"/>}/>;
const IcoNote=p=><I {...p} d={<><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 3 14 8 20 8"/></>}/>;
// IcoSettings — redrawn from setting-2.svg (rounded gear with six lobes, matches header icon buttons).
const IcoSettings=p=><I {...p} d={<><circle cx="12" cy="12" r="3"/><path d="M2 12.88V11.12C2 10.08 2.85 9.22 3.9 9.22C5.71 9.22 6.45 7.94 5.54 6.37C5.02 5.47 5.33 4.3 6.24 3.78L7.97 2.79C8.76 2.32 9.78 2.6 10.25 3.39L10.36 3.58C11.26 5.15 12.74 5.15 13.65 3.58L13.76 3.39C14.23 2.6 15.25 2.32 16.04 2.79L17.77 3.78C18.68 4.3 18.99 5.47 18.47 6.37C17.56 7.94 18.3 9.22 20.11 9.22C21.15 9.22 22.01 10.07 22.01 11.12V12.88C22.01 13.92 21.16 14.78 20.11 14.78C18.3 14.78 17.56 16.06 18.47 17.63C18.99 18.54 18.68 19.7 17.77 20.22L16.04 21.21C15.25 21.68 14.23 21.4 13.76 20.61L13.65 20.42C12.75 18.85 11.27 18.85 10.36 20.42L10.25 20.61C9.78 21.4 8.76 21.68 7.97 21.21L6.24 20.22C5.33 19.7 5.02 18.53 5.54 17.63C6.45 16.06 5.71 14.78 3.9 14.78C2.85 14.78 2 13.92 2 12.88Z"/></>}/>;
// IcoGame — redrawn from the "استراحت" (Relax) tab reference: three linked circles
// (original artwork drawn on a 22x22 viewBox; coordinates shifted +1 to sit centered in
// this file's shared 24x24 viewBox).
const IcoGame=p=><I {...p} d={<><circle cx="15.29" cy="7.54" r="4.7"/><circle cx="6.83" cy="15.997" r="2.82"/><circle cx="16.235" cy="18.82" r="2.35"/></>}/>;
// New from the uploaded design-reference icon pack — added for use where a matching slot
// exists elsewhere in the app (period/flow indicators, notes/mood dots, calendar month nav).
const IcoDrop=p=><I {...p} d={<path d="M12.61 2.21C12.25 1.93 11.75 1.93 11.39 2.21C9.49 3.66 3.88 8.39 3.91 13.9C3.91 18.36 7.54 22 12.01 22C16.48 22 20.11 18.37 20.11 13.91C20.12 8.48 14.5 3.67 12.61 2.21Z"/>}/>;
const IcoDots=p=><I {...p} d={<><circle cx="14.29" cy="6.54" r="4.7"/><circle cx="5.83" cy="14.99" r="2.82"/><circle cx="15.24" cy="17.82" r="2.35"/></>}/>;
const IcoRing=p=><I {...p} d={<><path d="M17.48 4.54C21.12 8.18 21.06 14.12 17.3 17.68C13.82 20.97 8.19 20.97 4.7 17.68C0.93 14.12 0.87 8.18 4.52 4.54C8.09 0.95 13.91 0.95 17.48 4.54Z"/><path d="M14.52 14.73C12.58 16.56 9.42 16.56 7.49 14.73"/></>}/>;
const IcoArrowCircleLeft=p=><I {...p} d={<><circle cx="12" cy="12" r="10"/><polyline points="13.26 15.53 9.74 12 13.26 8.47"/></>}/>;
const IcoArrowCircleRight=p=><I {...p} d={<><circle cx="12" cy="12" r="10"/><polyline points="10.74 15.53 14.26 12 10.74 8.47"/></>}/>;
// IcoSend — paper-airplane/send glyph, exact paths from the design reference's "SHARE IT" card
// header (translated from the reference's 314x290 canvas into this file's 24x24 icon box, same
// "use the real numbers when we have them" treatment as IcoRxPad — no reshaping, just a coordinate
// offset). Added for ShareMessage's redesigned header (components.jsx) — see that component's own
// comment for the full card-redesign context.
const IcoSend=p=><I {...p} d={<><path d="M7.71 6.1L16.2 3.27C20.01 2 22.08 4.08 20.82 7.89L17.99 16.38C16.09 22.09 12.97 22.09 11.07 16.38L10.23 13.86L7.71 13.02C2 11.12 2 8.01 7.71 6.1Z"/><path d="M10.42 13.43L14 9.84"/></>}/>;
// Today-suggestion glyphs (2026-10-11) — exact paths from the design reference SVG, kept in that
// canvas's coordinates and centred by a 24-unit viewBox rather than re-numbered by hand.
const IcoBowl=p=><I {...p} viewBox="288 34.78 24 24" d={<><path d="M300 55.78C302.39 55.78 304.68 54.83 306.36 53.15C307.82 51.7 308.72 49.8 308.95 47.78C309.01 47.23 308.55 46.78 308 46.78H292C291.45 46.78 290.99 47.23 291.06 47.78C291.28 49.8 292.19 51.7 293.64 53.15C294.47 53.98 295.46 54.65 296.56 55.1C297.65 55.55 298.82 55.78 300 55.78Z"/><path d="M300.69 44.01L304.85 37.78"/><path d="M302.77 44.71L307.62 40.55"/></>}/>;
const IcoCup=p=><I {...p} viewBox="287.85 80.12 24 24" d={<><path d="M292.77 88.8H301.62C302.09 88.8 302.54 88.99 302.87 89.32C303.2 89.65 303.39 90.1 303.39 90.57V99.42C303.39 100.36 303.01 101.26 302.35 101.92C301.69 102.59 300.79 102.96 299.85 102.96H294.54C293.6 102.96 292.7 102.59 292.04 101.92C291.37 101.26 291 100.36 291 99.42V90.57C291 90.1 291.19 89.65 291.52 89.32C291.85 88.99 292.3 88.8 292.77 88.8Z"/><path d="M303.39 90.57H304.27C305.44 90.57 306.57 91.04 307.4 91.87C308.23 92.7 308.69 93.82 308.69 95C308.69 96.17 308.23 97.29 307.4 98.12C306.57 98.95 305.44 99.42 304.27 99.42H303.39"/><path d="M294.54 81.28V84.82"/><path d="M299.85 81.28V84.82"/></>}/>;
const IcoSendTilted=p=><I {...p} viewBox="282.3 404.6 24 24" d={<><path d="M290.43 409.82L298.15 409.06C301.61 408.72 302.96 410.88 301.16 413.86L297.14 420.49C294.43 424.95 291.79 424.35 291.29 419.15L291.06 416.86L289.09 415.67C284.63 412.96 285.23 410.33 290.43 409.82Z"/><path d="M291.31 416.53L295.02 414.19"/></>}/>;
const IcoBattery=p=><I {...p} viewBox="287.57 131.28 24 24" d={<><path d="M301.57 151.28H294.71C290.14 151.28 289 150.14 289 145.57V141C289 136.43 290.14 135.28 294.71 135.28H301.57C306.14 135.28 307.29 136.43 307.29 141V145.57C307.29 150.14 306.14 151.28 301.57 151.28Z"/><path d="M308.43 140.43C310.14 140.43 310.14 141 310.14 142.14V144.43C310.14 145.57 310.14 146.14 308.43 146.14"/><path d="M294 140.28V146.28"/><path d="M298 140.28V146.28"/><path d="M302 140.28V146.28"/></>}/>;
// Games/Relax hub icons (2026-07-10 redesign — replaced the emoji tiles, see GamesHub.jsx)
const IcoBreath=p=><I {...p} d={<><path d="M3 8h9a2.5 2.5 0 1 0-2.5-2.5"/><path d="M3 12h13a2.5 2.5 0 1 1-2.5 2.5"/><path d="M3 16h6"/></>}/>;
const IcoYoga=p=><I {...p} d={<><path d="M12 20c-3.5 0-6.5-2-7.5-5 2.5-1 5.5-.5 7.5 1.5 2-2 5-2.5 7.5-1.5-1 3-4 5-7.5 5Z"/><path d="M12 16.5c-2-1.5-3-4-2.2-7C11.2 10 12 12 12 14.5c0-2.5.8-4.5 2.2-5 .8 3-.2 5.5-2.2 7Z"/></>}/>;
const IcoLeaf=p=><I {...p} d={<><path d="M6 20c0-8 4.5-13 12-14-.7 8-4.5 12-12 14Z"/><path d="M6 20c2.5-5 5.5-8 9-10"/></>}/>;
const IcoCards=p=><I {...p} d={<><rect x="4" y="7" width="10" height="13" rx="1"/><path d="M8 4h12v13"/></>}/>;
const IcoTree=p=><I {...p} d={<><path d="M16.08 9.96H7.91C6.75 9.96 6.35 9.19 7.03 8.25L11.11 2.52C11.59 1.84 12.39 1.84 12.86 2.52L16.95 8.25C17.64 9.19 17.24 9.96 16.08 9.96Z"/><path d="M17.47 17.74H6.53C4.98 17.74 4.45 16.71 5.36 15.46L9.27 9.96H14.73L18.64 15.46C19.55 16.71 19.02 17.74 17.47 17.74Z"/><path d="M11.95 22.01V17.8"/></>}/>;
const IcoPlay=p=><I {...p} d={<polygon points="8 5 19 12 8 19 8 5"/>}/>;
const IcoStop=p=><I {...p} d={<rect x="7" y="7" width="10" height="10" rx="1"/>}/>;
// Rest-tab redesign (2026-10-12), drawn from the design mockups (Iconsax-style linear set):
// paw (CarePage), the player's pause / skip pair, and a small arrow for
// links that leave the app.
const IcoPaw=p=><I {...p} d={<><path d="M12 13.5C9 13.5 6.5 16.4 6.5 18.6C6.5 20.4 8 21 9.4 21C10.6 21 11.2 20.4 12 20.4C12.8 20.4 13.4 21 14.6 21C16 21 17.5 20.4 17.5 18.6C17.5 16.4 15 13.5 12 13.5Z"/><ellipse cx="9.2" cy="6.2" rx="1.9" ry="2.6"/><ellipse cx="14.8" cy="6.2" rx="1.9" ry="2.6"/><ellipse cx="4.6" cy="11" rx="1.8" ry="2.3"/><ellipse cx="19.4" cy="11" rx="1.8" ry="2.3"/></>}/>;
const IcoPause=p=><I {...p} d={<><rect x="6.5" y="5" width="4" height="14" rx="1.5"/><rect x="13.5" y="5" width="4" height="14" rx="1.5"/></>}/>;
const IcoSkipNext=p=><I {...p} d={<><path d="M5 7.2V16.8C5 18.1 6.4 18.9 7.5 18.2L15.4 13.4C16.4 12.8 16.4 11.2 15.4 10.6L7.5 5.8C6.4 5.1 5 5.9 5 7.2Z"/><path d="M19 6V18"/></>}/>;
const IcoSkipPrev=p=><I {...p} d={<><path d="M19 16.8V7.2C19 5.9 17.6 5.1 16.5 5.8L8.6 10.6C7.6 11.2 7.6 12.8 8.6 13.4L16.5 18.2C17.6 18.9 19 18.1 19 16.8Z"/><path d="M5 18V6"/></>}/>;
// A child: round head over a small body with raised arms (Care page, children group, 2026-10-13).
const IcoKid=p=><I {...p} d={<><circle cx="12" cy="5.5" r="2.75"/><path d="M8.5 21.5V13.2C8.5 11.4 10 10 12 10C14 10 15.5 11.4 15.5 13.2V21.5"/><path d="M8.6 12.6L4.5 9"/><path d="M15.4 12.6L19.5 9"/><path d="M12 16.5V21.5"/></>}/>;
// A woman: round head over a flared dress (Care page, women group, 2026-10-13).
const IcoWoman=p=><I {...p} d={<><circle cx="12" cy="5.5" r="2.75"/><path d="M12 10C10.2 10 9 11.3 8.6 13L6.5 18.5H17.5L15.4 13C15 11.3 13.8 10 12 10Z"/><path d="M10 18.5V21.5"/><path d="M14 18.5V21.5"/></>}/>;
const IcoArrowOut=p=><I {...p} d={<><path d="M8 16L16 8"/><path d="M9.5 8H16V14.5"/></>}/>;

// Cycle-summary tile icons (added for the Insights "خلاصهٔ چرخه" tiles — exact paths from the
// the design reference pack, redrawn currentColor so they take the tile's own color prop
// (var(--ovulation)/var(--signal)/var(--pms-color)) instead of the reference's hardcoded hex,
// matching this file's one rule that every icon inherits theme color rather than baking it in.
const IcoOvulation=p=><I {...p} d={<><circle cx="12" cy="12" r="6.5"/><path d="M19.14 19.14l-.13-.13M19.01 4.99l.13-.13M4.86 19.14l.13-.13M12 2.08V2M12 22v-.08M2.08 12H2M22 12h-.08M4.99 4.99l-.13-.13" strokeWidth="2"/></>}/>;
const IcoBleeding=p=><I {...p} d={<><path d="M12.61 2.21C12.25 1.93 11.75 1.93 11.39 2.21C9.49 3.66 3.88 8.39 3.91 13.9C3.91 18.36 7.54 22 12.01 22C16.48 22 20.11 18.37 20.11 13.91C20.12 8.48 14.5 3.67 12.61 2.21Z"/><path d="M12.5186 11.1155C12.2074 10.9615 11.7754 10.9615 11.4643 11.1155C9.8223 11.913 4.97418 14.5145 5.0001 17.545C5.0001 19.998 8.13712 22 12.0001 22C15.863 22 19 20.0035 19 17.5505C19.0086 14.564 14.1519 11.9185 12.5186 11.1155Z" fill="currentColor" stroke="none"/></>}/>;
const IcoPms=p=><I {...p} d={<><path d="M16.61 20C17.95 20.01 19.24 19.51 20.23 18.61C23.5 15.75 21.75 10.01 17.44 9.47C15.9 0.13 2.43 3.67 5.62 12.56"/><path d="M7.28 12.97C6.75 12.7 6.16 12.56 5.57 12.57C0.91 12.9 0.92 19.68 5.57 20.01"/><path d="M15.82 9.89C16.34 9.63 16.9 9.49 17.48 9.48"/><path d="M9.23 19.16H10.23V21.49C10.23 21.83 10.66 22 10.88 21.74L13.33 18.95C13.63 18.61 13.5 18.33 13.05 18.33H12.05V16C12.05 15.66 11.62 15.49 11.4 15.75L8.95 18.54C8.65 18.88 8.78 19.16 9.23 19.16Z" strokeWidth="1"/></>}/>;

// Day-editor tab-strip icons (added for the 6-section quick-entry pill): heart (sex), thermometer (BBT/LH clinical), wave (mucus/discharge),
// bolt (energy), symptoms (magnifier+bandage). Heart/wave/symptoms icons are exact paths
// supplied from the design reference icon
// strip (2026-07-11). Each keeps its own native viewBox (passed through {...p} after `I`'s
// default 0 0 24 24, so it overrides cleanly) instead of being rescaled/re-plotted onto a
// 24x24 grid — safer than hand-converting coordinates and pixel-identical to the source SVGs.
// Stroke-weight normalization (2026-07-13): a 1.5-unit stroke inside a small viewBox (16/15/19)
// renders VISUALLY THICKER at the same on-screen icon size than the same 1.5-unit stroke in
// Thermo/Drop/Bolt's 24x24 default viewBox — confirmed live side-by-side in the daytab-strip
// (bleed/IcoDrop looked noticeably thinner than discharge/IcoWave right next to it). Heart/
// Wave/Symptoms now pass an explicit strokeWidth scaled by (their own viewBox width / 24) so
// every daytab-strip icon renders at the same pixel stroke weight regardless of native viewBox.
// Don't revert to the bare default without re-checking the strip side-by-side.
const IcoHeart=p=><I {...p} viewBox="0 0 16 15" strokeWidth={1} strokeLinecap="round" strokeLinejoin="round"
  d={<path d="M8.184 13.6843C7.946 13.7719 7.554 13.7719 7.316 13.6843C5.286 12.9612 0.75 9.94494 0.75 4.83258C0.75 2.57584 2.493 0.75 4.642 0.75C5.916 0.75 7.043 1.3927 7.75 2.38596C8.457 1.3927 9.591 0.75 10.858 0.75C13.007 0.75 14.75 2.57584 14.75 4.83258C14.75 9.94494 10.214 12.9612 8.184 13.6843Z"/>}/>;
const IcoThermo=p=><I {...p} d={<><path d="M12 3.5A2.5 2.5 0 0 0 9.5 6V14.7C8.6 15.35 8 16.42 8 17.63C8 19.6 9.79 21.2 12 21.2C14.21 21.2 16 19.6 16 17.63C16 16.42 15.4 15.35 14.5 14.7V6A2.5 2.5 0 0 0 12 3.5Z"/><line x1="12" y1="7" x2="12" y2="14.7"/><circle cx="12" cy="17.63" r="1.6" fill="currentColor" stroke="none"/></>}/>;
// IcoPill — capsule split diagonally in half (standard pill/medication glyph), same line
// vocabulary as the rest of this file. Replaces a raw 💊 platform emoji that was the one place
// in the app breaking from the hand-authored icon system (DayEditor's hormonal-contraception
// toggle, see the AGENTS.md redesign notes on icon-system consistency).
const IcoPill=p=><I {...p} d={<><rect x="4.5" y="8.5" width="15" height="7" rx="3.5" transform="rotate(-45 12 12)"/><line x1="9" y1="9" x2="15" y2="15"/></>}/>;
const IcoWave=p=><I {...p} viewBox="0 0 15 17" strokeWidth={0.9375} strokeMiterlimit="10"
  d={<><path d="M3.97224 0.834C3.8389 0.722 3.65373 0.722 3.5204 0.834C2.8167 1.414 0.738933 3.306 0.750044 5.51C0.750044 7.294 2.09448 8.75 3.75003 8.75C5.40557 8.75 6.75 7.298 6.75 5.514C6.7537 3.342 4.67223 1.418 3.97224 0.834Z"/><path d="M10.5093 6.8445C10.3537 6.7185 10.1377 6.7185 9.98213 6.8445C9.16115 7.497 6.73709 9.6255 6.75005 12.105C6.75005 14.112 8.31856 15.75 10.25 15.75C12.1815 15.75 13.75 14.1165 13.75 12.1095C13.7543 9.666 11.3259 7.5015 10.5093 6.8445Z"/></>}/>;
const IcoBolt=p=><I {...p} strokeLinecap="round" strokeLinejoin="round" d={<path d="M12.75 2.5L4.5 13.5H11L11.25 21.5L19.5 10.5H13L12.75 2.5Z"/>}/>;
// IcoWarning (added 2026-08-30) — the app had NO warning glyph at all, which is why the PBAC
// red-flag block first shipped with IcoBolt (a lightning bolt: energy, not danger). A triangle
// with a bar and a dot is the one shape that reads as "warning" without any cultural or product
// context, which matters more here than anywhere else in this icon set — this glyph's whole job
// is to say "different from the paragraph above" at a glance.
// Drawn in the same line vocabulary as the rest: 1.5 stroke inherited from I, rounded joins so
// the apex doesn't spike, and an exclamation built from a line plus a short capped stroke rather
// than a filled dot (a fill would be the only filled glyph in the set).
const IcoWarning=p=><I {...p} strokeLinecap="round" strokeLinejoin="round"
  d={<><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/><line x1="12" y1="9" x2="12" y2="13.5"/><line x1="12" y1="17.2" x2="12" y2="17.3"/></>}/>;
const IcoSymptoms=p=><I {...p} viewBox="0 0 19 19" strokeWidth={1.1875} strokeMiterlimit="10"
  d={<><path d="M13.1496 15.8333C14.2104 15.8412 15.2317 15.4454 16.0154 14.7329C18.6042 12.4687 17.2188 7.92457 13.8067 7.49707C12.5875 0.102907 1.92378 2.90541 4.4492 9.94332"/><path d="M5.76341 10.2679C5.34383 10.0542 4.87674 9.94333 4.40966 9.95125C0.720492 10.2125 0.728409 15.58 4.40966 15.8412"/><path d="M12.5242 7.82957C12.9358 7.62374 13.3792 7.51291 13.8383 7.50499"/><path d="M7.30694 15.1683H8.09861V17.0129C8.09861 17.2821 8.43902 17.4167 8.61319 17.2108L10.5528 15.0021C10.7903 14.7329 10.6874 14.5113 10.3311 14.5113H9.53944V12.6667C9.53944 12.3975 9.19902 12.2629 9.02486 12.4688L7.08527 14.6775C6.84777 14.9467 6.95069 15.1683 7.30694 15.1683Z"/></>}/>;

// Data-tab redesign icons (added 2026-08-07 — see tabs/DataTab.jsx/TestsPage.jsx/DoctorPage.jsx).
// Same hand-drawn line vocabulary as the rest of this file: currentColor, round caps/joins.
// IcoMicroscope/IcoBriefcase/IcoFolder/IcoPaperclip below are the exact paths from the design
// reference icon pack (supplied 2026-08-07), replacing this file's own first-pass placeholder
// redraws — same "use the real source paths, don't hand-approximate" rule this file has followed
// for every other reference-pack icon (IcoHeart/IcoWave/IcoSymptoms etc., see that block's own
// comment). Each keeps its native viewBox + a strokeWidth scaled by (native width / 24), the same
// stroke-normalization formula already established there (nativeStrokeWidth 1.5 * nativeWidth/24)
// so every icon in this file renders at the same visual stroke weight regardless of source viewBox.
const IcoMicroscope=p=><I {...p} viewBox="0 0 16 25" strokeWidth={1}
  d={<><path d="M10.2183 9.69464C11.4705 9.7202 12.6077 10.2441 13.4255 11.0619C14.2688 11.918 14.7927 13.0808 14.7927 14.3713C14.7927 16.9524 12.6972 19.048 10.1033 19.048H2.58997"/><path d="M14.8055 23.7502H0.75"/><path d="M9.7072 4.00855C8.48054 3.58689 7.15165 4.23855 6.72998 5.46522L4.40443 12.2247C3.98276 13.4513 4.63443 14.7802 5.86109 15.2019C7.08776 15.6235 8.41665 14.9719 8.83831 13.7452L11.1639 6.98577C11.5855 5.75911 10.9339 4.43022 9.7072 4.00855Z"/><path d="M9.70728 4.00855L10.8317 0.750214"/><path d="M10.8317 19.048L12.4417 23.7502"/></>}/>;
const IcoBriefcase=p=><I {...p} viewBox="0 0 20 18" strokeWidth={1.25}
  d={<path d="M1.75 7.82143V14.25C1.75 15.9069 3.09315 17.25 4.75 17.25H14.75C16.4069 17.25 17.75 15.9069 17.75 14.25V7.82143M1.75 7.82143H17.75M1.75 7.82143C1.13163 7.46807 0.75 6.81046 0.75 6.09825V5.25C0.75 4.14543 1.64543 3.25 2.75 3.25H5.75M17.75 7.82143C18.3684 7.46807 18.75 6.81046 18.75 6.09825V5.25C18.75 4.14543 17.8546 3.25 16.75 3.25H13.75M5.75 3.25H13.75M5.75 3.25C5.75 1.86929 6.86929 0.75 8.25 0.75H11.25C12.6307 0.75 13.75 1.86929 13.75 3.25M9.75 10V12M9.75 12V14M9.75 12H7.75M9.75 12H11.75"/>}/>;
// Redrawn 2026-08-08 with TestsPage's exact reference paths (open folder body + separate hinge-tab
// path + an inner document-line stroke) — the source SVG's own native viewBox/stroke-width (21x22,
// 1.5), not the formula-scaled guess the rest of this block uses, since this one came with its
// real numbers already. Source draws flat/mitered corners (stroke-miterlimit=10), not this file's
// usual rounded joins, so both are overridden per-icon rather than changing the shared default.
const IcoFolder=p=><I {...p} viewBox="0 0 21 22" strokeWidth={1.5} strokeLinejoin="miter" strokeMiterlimit={10}
  d={<><path d="M20.1043 13.02L19.7043 18.02C19.5543 19.55 19.4343 20.72 16.7243 20.72H4.14434C1.43434 20.72 1.31434 19.55 1.16434 18.02L0.764337 13.02C0.684337 12.19 0.944337 11.42 1.41434 10.83C1.42434 10.82 1.42434 10.82 1.43434 10.81C1.98434 10.14 2.81434 9.71997 3.74434 9.71997H17.1243C18.0543 9.71997 18.8743 10.14 19.4143 10.79C19.4243 10.8 19.4343 10.81 19.4343 10.82C19.9243 11.41 20.1943 12.18 20.1043 13.02Z"/><path d="M1.93433 10.15V5C1.93433 1.6 2.78433 0.75 6.18433 0.75H7.45433C8.72433 0.75 9.01433 1.13 9.49433 1.77L10.7643 3.47C11.0843 3.89 11.2743 4.15 12.1243 4.15H14.6743C18.0743 4.15 18.9243 5 18.9243 8.4V10.19"/><path d="M7.86426 15.72H13.0043"/></>}/>;
const IcoPaperclip=p=><I {...p} viewBox="0 0 20 20" strokeWidth={1.25}
  d={<path d="M16.4287 10L9.64297 16.7857C7.86776 18.5609 4.98959 18.5609 3.21439 16.7857C1.43919 15.0105 1.43919 12.1323 3.21439 10.3571L3.39296 10.1786L6.06099 7.57614M12.143 5.71429L5.25521 12.602C4.66347 13.1938 4.66347 14.1532 5.25521 14.7449C5.84694 15.3366 6.80633 15.3366 7.39806 14.7449L15.7144 6.42857C16.8979 5.2451 16.8979 3.32632 15.7144 2.14286C14.5309 0.95939 12.6121 0.95939 11.4287 2.14286L10.1787 3.39286L8.48225 5.08929"/>}/>;
const IcoUserCircle=p=><I {...p} d={<><circle cx="12" cy="12" r="9"/><circle cx="12" cy="9.8" r="3"/><path d="M5.8 18.2C6.9 15.9 9.2 14.5 12 14.5s5.1 1.4 6.2 3.7"/></>}/>;
// Reading or answering time (Screening, wiki); it replaced a raw emoji that each phone drew its own way.
const IcoClock=p=><I {...p} d={<><circle cx="12" cy="12" r="9"/><path d="M12 7V12L15.5 14"/></>}/>;
// Four app tiles: Settings «آیکون برنامه», which wore the person of IcoUserCircle until 2026-12-25.
const IcoAppTiles=p=><I {...p} d={<><rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/></>}/>;
const IcoPlusCircle=p=><I {...p} d={<><circle cx="12" cy="12" r="9"/><path d="M12 8.3v7.4"/><path d="M8.3 12h7.4"/></>}/>;
// Bare cross, no circle — added 2026-08-07 for DoctorPage/TestsPage's own circular `.archive-add-fab`
// button. IcoPlusCircle already draws its own ring, which doubled up visually once it sat inside a
// button that's ALSO a drawn circle (border-radius:50%) — this is the "just the plus" half of that
// glyph for exactly that case, not a replacement for IcoPlusCircle's existing call sites elsewhere.
const IcoPlus=p=><I {...p} d={<><path d="M12 5v14"/><path d="M5 12h14"/></>}/>;
const IcoClose=p=><I {...p} d={<><path d="M6.5 6.5l11 11"/><path d="M17.5 6.5l-11 11"/></>}/>;
const IcoEdit=p=><I {...p} d={<><path d="M4 20h4.2L18.4 9.8a2.3 2.3 0 0 0 0-3.2l-.9-.9a2.3 2.3 0 0 0-3.2 0L4 15.9Z"/><path d="M13 6l5 5"/></>}/>;
// Capsule pill (two rotated ellipse halves, diagonal split) — the maintainers' second-round replacement
// for the two-tablet-blob attempt above (flagged as still the wrong glyph for "قرص"). Kept as the
// same IcoPillPack export name (only call site is DataTab.jsx's Pill row) so no wiring changed,
// just the path data — same "distinct from the existing IcoPill" reasoning as before: IcoPill is
// already in production use on DayEditor's hormonal-contraception toggle, untouched here.
const IcoPillPack=p=><I {...p} viewBox="0 0 17 20" strokeWidth={1.0625}
  d={<><path d="M15.6948 4.84172C15.9686 6.12743 15.7543 7.5441 14.9805 8.73457L12.6114 12.3655L3.93286 6.74648L6.30191 3.10362C7.86143 0.710767 11.0519 0.0321958 13.4567 1.57981C14.6471 2.35362 15.421 3.556 15.6948 4.84172Z"/><path d="M12.6115 12.3656L10.2424 16.0084C8.68292 18.4013 5.49245 19.0799 3.09959 17.5203C1.90912 16.7346 1.13531 15.556 0.861499 14.2584C0.587689 12.9608 0.81388 11.5679 1.58769 10.3656L3.94483 6.73462L12.6115 12.3537V12.3656Z"/></>}/>;
// Phone-call handset — distinct from the existing IcoPhone (a smartphone-device silhouette used by
// InstallPrompt's "install on your phone" banner, a different meaning entirely). New name so the
// doctor-card phone number can use a real call glyph without changing InstallPrompt's icon.
const IcoCall=p=><I {...p} viewBox="0 0 11 12" strokeWidth={0.6875} strokeMiterlimit="10"
  d={<path d="M10.5 9.4815C10.5 9.6795 10.4599 9.883 10.3748 10.081C10.2897 10.279 10.1795 10.466 10.0343 10.642C9.78893 10.939 9.51853 11.1535 9.21307 11.291C8.91262 11.4285 8.58713 11.5 8.23661 11.5C7.72584 11.5 7.18002 11.368 6.60416 11.0985C6.02829 10.829 5.45243 10.466 4.88157 10.0095C4.30571 9.5475 3.75989 9.036 3.23911 8.4695C2.72333 7.8975 2.25764 7.298 1.84201 6.671C1.4314 6.044 1.1009 5.417 0.860541 4.7955C0.62018 4.1685 0.5 3.569 0.5 2.997C0.5 2.623 0.56009 2.2655 0.68027 1.9355C0.800451 1.6 0.990736 1.292 1.25613 1.017C1.57661 0.6705 1.92714 0.5 2.2977 0.5C2.43791 0.5 2.57812 0.533 2.70331 0.599C2.8335 0.665 2.94867 0.764 3.03881 0.907L4.20055 2.7055C4.29069 2.843 4.35578 2.9695 4.40085 3.0905C4.44592 3.206 4.47096 3.3215 4.47096 3.426C4.47096 3.558 4.4359 3.69 4.3658 3.8165C4.3007 3.943 4.20556 4.075 4.08538 4.207L3.70481 4.6415C3.64972 4.702 3.62469 4.7735 3.62469 4.8615C3.62469 4.9055 3.62969 4.944 3.63971 4.988C3.65473 5.032 3.66975 5.065 3.67977 5.098C3.76991 5.2795 3.92514 5.516 4.14547 5.802C4.37081 6.088 4.61117 6.3795 4.87156 6.671C5.14196 6.9625 5.40235 7.232 5.66775 7.4795C5.92814 7.7215 6.14347 7.8865 6.31372 7.9855C6.33876 7.9965 6.3688 8.013 6.40386 8.0295C6.44392 8.046 6.48398 8.0515 6.52904 8.0515C6.61417 8.0515 6.67927 8.0185 6.73435 7.958L7.11492 7.5455C7.24011 7.408 7.36029 7.3035 7.47546 7.2375C7.59064 7.1605 7.70581 7.122 7.831 7.122C7.92614 7.122 8.02629 7.144 8.13646 7.1935C8.24662 7.243 8.36179 7.3145 8.48698 7.408L10.1445 8.7005C10.2747 8.7995 10.3648 8.915 10.4199 9.0525C10.47 9.19 10.5 9.3275 10.5 9.4815Z"/>}/>;
// Map-pin location marker — for a doctor's saved address.
const IcoLocationPin=p=><I {...p} viewBox="0 0 11 13" strokeWidth={0.6875}
  d={<><circle cx="5.50049" cy="4.5" r="2"/><path d="M0.641253 4.39497C1.78358 -0.802324 9.22321 -0.796322 10.3597 4.40098C11.0266 7.44974 9.19422 10.0304 7.588 11.6268C6.42248 12.7911 4.57852 12.7911 3.4072 11.6268C1.80678 10.0304 -0.0255881 7.44374 0.641253 4.39497Z"/></>}/>;
// Calendar with a plus mark — "add this date" (visit-reminder / archive add buttons), distinct
// from the plain IcoCal used by the bottom nav.
const IcoCalendarPlus=p=><I {...p} d={<><path d="M8 2V5"/><path d="M16 2V5"/><path d="M15.81 3.41998C19.15 3.53998 20.84 4.76998 20.94 9.46998L21.07 15.64C21.15 19.76 20.2 21.83 15.2 21.94L9.19996 22.06C4.19996 22.16 3.15996 20.12 3.07996 16.01L2.93996 9.82998C2.83996 5.12998 4.48996 3.82998 7.80996 3.57998L15.81 3.41998Z"/><path d="M9.56006 18V13"/><path d="M12 15.5H7"/></>}/>;
// Circular download/restore arrow — used where "restore" means pulling data back INTO the app
// (backup restore buttons), as opposed to IcoUp's plain upload arrow (choosing a file to send in).
const IcoRefreshDown=p=><I {...p} viewBox="0 0 18 18" strokeMiterlimit="10"
  d={<><path d="M6.06995 8.42999L8.62995 10.99L11.1899 8.42999"/><path d="M8.63 0.75V10.92"/><path d="M16.75 8.92999C16.75 13.35 13.75 16.93 8.75 16.93C3.75 16.93 0.75 13.35 0.75 8.92999"/></>}/>;
// Two overlapping speech bubbles — consultation/notes glyph for "همراه ویزیت" (doctor-visit
// preparation), a better fit than the generic document IcoNote for a "talking with your doctor"
// concept.
const IcoChatBubbles=p=><I {...p} viewBox="0 0 22 22" strokeWidth={1.375}
  d={<><path d="M17.22 15.58L17.61 18.74C17.71 19.57 16.82 20.15 16.11 19.72L11.92 17.23C11.46 17.23 11.01 17.2 10.57 17.14C11.31 16.27 11.75 15.17 11.75 13.98C11.75 11.14 9.28997 8.84003 6.24997 8.84003C5.08997 8.84003 4.01997 9.17 3.12997 9.75C3.09997 9.5 3.08997 9.24999 3.08997 8.98999C3.08997 4.43999 7.03997 0.75 11.92 0.75C16.8 0.75 20.75 4.43999 20.75 8.98999C20.75 11.69 19.36 14.08 17.22 15.58Z"/><path d="M11.75 13.98C11.75 15.17 11.31 16.2701 10.57 17.1401C9.58001 18.3401 8.01 19.11 6.25 19.11L3.64 20.66C3.2 20.93 2.64 20.56 2.7 20.05L2.95 18.0801C1.61 17.1501 0.75 15.66 0.75 13.98C0.75 12.22 1.69 10.6701 3.13 9.75006C4.02 9.17006 5.09 8.84009 6.25 8.84009C9.29 8.84009 11.75 11.14 11.75 13.98Z"/></>}/>;
// Rotated prescription-pad glyph (two overlapping notepads + two short text-line strokes) — added
// 2026-08-08, replacing IcoChatBubbles specifically for DataTab.jsx's "همراه ویزیت" row. the maintainers'
// own reference SVG, exact paths (native viewBox 22x21, native stroke-width 1.5 as given — not the
// formula-scaled guess elsewhere in this block, same "use the real numbers when we have them"
// exception as IcoFolder). IcoChatBubbles itself is untouched — DoctorPage.jsx's Visit-History
// section head still uses it, and this was scoped to the one Data-tab row only.
const IcoRxPad=p=><I {...p} viewBox="0 0 22 21" strokeWidth={1.5}
  d={<><path d="M20.4241 8.68854L19.4441 12.8685C18.6041 16.4785 16.9441 17.9385 13.8241 17.6385C13.3241 17.5985 12.7841 17.5085 12.2041 17.3685L10.5241 16.9685C6.3541 15.9785 5.0641 13.9185 6.0441 9.73854L7.0241 5.54854C7.2241 4.69854 7.4641 3.95854 7.7641 3.34854C8.9341 0.928543 10.9241 0.278543 14.2641 1.06854L15.9341 1.45854C20.1241 2.43854 21.4041 4.50854 20.4241 8.68854Z"/><path d="M13.824 17.6385C13.204 18.0585 12.424 18.4085 11.474 18.7185L9.89401 19.2385C5.92401 20.5185 3.83401 19.4485 2.54401 15.4785L1.26401 11.5285C-0.015987 7.55851 1.04401 5.45851 5.01401 4.17851L6.59401 3.65851C7.00401 3.52851 7.39401 3.41851 7.76401 3.34851C7.46401 3.95851 7.22401 4.69851 7.02401 5.54851L6.04401 9.73851C5.06401 13.9185 6.35401 15.9785 10.524 16.9685L12.204 17.3685C12.784 17.5085 13.324 17.5985 13.824 17.6385Z"/><path d="M11.4041 6.77856L16.2541 8.00856"/><path d="M10.4241 10.6486L13.3241 11.3886"/></>}/>;

// Blu-style circular question-mark icon for screen walkthroughs and contextual help
const IcoHelp=p=><I {...p} d={<><circle cx="12" cy="12" r="9"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><circle cx="12" cy="17" r=".75" fill="currentColor"/></>}/>;

// Same circle-badge shape as IcoHelp, "i" instead of "?" — plain informational notices (storage
// banners) rather than a help/walkthrough trigger. Deliberately reuses IcoHelp's exact circle
// radius/dot treatment so the two read as one family rather than two hand-drawn "circle icons".
const IcoInfo=p=><I {...p} d={<><circle cx="12" cy="12" r="9"/><line x1="12" y1="11" x2="12" y2="16"/><circle cx="12" cy="8" r=".75" fill="currentColor"/></>}/>;

// Plain magnifying glass for the Wiki search input (2026-09-02) — a real icon component rather
// than baking a 🔍 glyph into the translatable placeholder string (WIKI_UI_AND_COPY_SPEC.md's own
// approach): an emoji inside `t()`-rendered text renders inconsistently across fonts/screen
// readers and can't be positioned/sized independently, the same reasoning IcoInfo/IcoWarning were
// already real components instead of ⚠️/ℹ️ glyphs elsewhere in this app.
const IcoSearch=p=><I {...p} d={<><circle cx="10.5" cy="10.5" r="6.5"/><line x1="20" y1="20" x2="15.3" y2="15.3"/></>}/>;

// IcoBookOpen — open book. It was the Wiki tab's icon («دانستنی‌ها», 2026-09-02 to 2026-11-03); unused since
// the tab went, kept because the native icon sets mirror this file (scripts/native-icons.mjs). Drawn 2026-09-02. Replaces IcoNote's single
// vertical page there specifically: a lone sheet reads as a form/document, the same silhouette
// family as the adjacent Data tab's IcoData rectangle, so the two sat too close together in the
// bottom nav's five-icon row. A book's two curved wings is a shape nothing else in the nav uses.
// the maintainers' own path data (native viewBox 0 0 24 24, native strokeWidth 1.5 — matches this file's
// own default exactly, no scaling needed, same "use the real numbers when given them" treatment as
// IcoRxPad/IcoFolder above).
const IcoBookOpen=p=><I {...p} d={<><path d="M2 7.2C2 5.5 3.5 4.5 6 4.5C9 4.5 11 5.8 12 6.8C13 5.8 15 4.5 18 4.5C20.5 4.5 22 5.5 22 7.2V18.2C22 19.9 20.5 20.5 18 20.5C15 20.5 13 19.2 12 18.2C11 19.2 9 20.5 6 20.5C3.5 20.5 2 19.9 2 18.2V7.2Z"/><path d="M12 6.8V18.2"/><path d="M6 9.5H8.5"/><path d="M6 13.5H9.5"/><path d="M15.5 9.5H18"/><path d="M14.5 13.5H18"/></>}/>;

// IcoChecklist — clipboard with a checkmark, for the Screening tab («غربالگری»), 2026-09-02.
// Replaces IcoMicroscope there specifically: a microscope reads as lab/diagnostic, which is not
// what this tab does (it's self-report questionnaires, not a lab result), and its fine diagonal
// hatching goes muddy at the ~18-20px this icon renders at in the bottom nav on real phone
// screens. A checklist reads as self-assessment/questionnaire, matching the tab's actual content,
// and its strokes stay legible small. Same native-path treatment as IcoBookOpen above.
const IcoChecklist=p=><I {...p} d={<><path d="M16 4.02C19.33 4.2 21 5.76 21 9.5V16.5C21 20.5 19 22 15 22H9C5 22 3 20.5 3 16.5V9.5C3 5.76 4.67 4.2 8 4.02"/><path d="M8.5 2H15.5C16.33 2 17 2.67 17 3.5V4.5C17 5.33 16.33 6 15.5 6H8.5C7.67 6 7 5.33 7 4.5V3.5C7 2.67 7.67 2 8.5 2Z"/><path d="M7.5 11H16.5"/><path d="M7.5 15.5H12"/><path d="M15.5 15.5L17 17L20.5 13.5"/></>}/>;

// IcoTwin — stylised person-with-sparkle glyph for the Digital Twin / Vitality tab.
// A standing figure silhouette (circle head + body line + arms) with a 4-point sparkle
// at top-right — reads as "your personal wellness companion". The sparkle distinguishes
// it from a plain user icon and signals the "smart / living" nature of the twin.
// Same native-path treatment as IcoBookOpen/IcoChecklist above.
const IcoTwin=p=><I {...p} d={<><circle cx="10" cy="5" r="2.5"/><path d="M10 9.5V16"/><path d="M10 11.5L6 14"/><path d="M10 11.5L14 14"/><path d="M7 20L10 16L13 20"/><path d="M19 3V7" strokeWidth="1.8"/><path d="M17 5H21" strokeWidth="1.8"/></>}/>;

// IcoSelfCheck — the breast self-check row and page. the design SVG (2026-10-12, replacing the
// three-ring 2026-10-10 version): a 20px ring with a 6px ring at its centre, 1.5px lines.
// Still deliberately NOT a ribbon or any body shape — the Data tab is on screen under decoy, and a
// recognisable breast-cancer symbol there is a tell.
const IcoSelfCheck=p=><I {...p} viewBox="0 0 21.5 21.5" d={<><circle cx="10.75" cy="10.75" r="10"/><circle cx="10.75" cy="10.75" r="3"/></>}/>;

// Settings-row glyphs (2026-10-11), traced from the design Settings mockup SVG (vuesax linear):
// menu-board (calendar system), brush (theme), emoji-smile (profile), notification (bell), lock
// with a circle keyhole, shield-tick (privacy) and a half-dashed refresh (restart onboarding).
// Paths re-centred on the 24-unit grid; stroke weight comes from <I>.
const IcoMenuBoard=p=><I {...p} d={<><path d="M 21.93,6.73 L 18.56,20.26 C 18.32,21.27 17.42,21.97 16.38,21.97 L 3.24,21.97 C 1.73,21.97 0.65,20.49 1.10,19.04 L 5.31,5.52 C 5.60,4.58 6.47,3.93 7.45,3.93 L 19.75,3.93 C 20.70,3.93 21.49,4.51 21.82,5.31 C 22.01,5.74 22.05,6.23 21.93,6.73"/><path d="M 16.00,21.97 L 20.78,21.97 C 22.07,21.97 23.08,20.88 22.99,19.59 L 22.00,5.97"/><path d="M 9.68,6.35 L 10.72,2.03"/><path d="M 16.38,6.36 L 17.32,2.02"/><path d="M 7.70,11.97 L 15.70,11.97"/><path d="M 6.70,15.97 L 14.70,15.97"/></>}/>;
const IcoBrush=p=><I {...p} d={<><path d="M 21.85,3.92 C 20.31,7.76 16.45,12.98 13.22,15.57 L 11.25,17.15 C 11.00,17.33 10.75,17.49 10.47,17.60 C 10.47,17.42 10.46,17.22 10.43,17.03 C 10.32,16.19 9.94,15.41 9.27,14.74 C 8.59,14.06 7.76,13.66 6.91,13.55 C 6.71,13.54 6.51,13.52 6.31,13.54 C 6.42,13.23 6.59,12.94 6.80,12.70 L 8.36,10.73 C 10.94,7.50 16.18,3.62 20.01,2.09 C 20.60,1.87 21.17,2.03 21.53,2.40 C 21.91,2.77 22.09,3.34 21.85,3.92"/><path d="M 10.47,17.60 C 10.47,18.70 10.05,19.75 9.26,20.55 C 8.65,21.16 7.82,21.58 6.83,21.71 L 4.37,21.98 C 3.03,22.13 1.88,20.99 2.04,19.63 L 2.31,17.17 C 2.55,14.98 4.38,13.58 6.32,13.54 C 6.52,13.53 6.73,13.54 6.92,13.55 C 7.77,13.66 8.60,14.05 9.28,14.74 C 9.95,15.41 10.33,16.19 10.44,17.03 C 10.45,17.22 10.47,17.41 10.47,17.60"/><path d="M 14.28,14.45 C 14.28,11.84 12.16,9.72 9.55,9.72"/></>}/>;
const IcoSmile=p=><I {...p} d={<><path d="M 12.0,22.0 C 17.52,22.0 22.0,17.52 22.0,12.0 C 22.0,6.47 17.52,2.0 12.0,2.0 C 6.47,2.0 2.0,6.47 2.0,12.0 C 2.0,17.52 6.47,22.0 12.0,22.0"/><path d="M 8.0,14.0 C 10.20,16.20 13.79,16.20 16.0,14.0"/></>}/>;
const IcoNotification=p=><I {...p} d={<><path d="M 12.02,2.90 C 8.71,2.90 6.02,5.59 6.02,8.90 L 6.02,11.79 C 6.02,12.40 5.76,13.33 5.45,13.85 L 4.30,15.76 C 3.59,16.94 4.08,18.25 5.38,18.69 C 9.69,20.13 14.34,20.13 18.65,18.69 C 19.86,18.29 20.39,16.86 19.73,15.76 L 18.58,13.85 C 18.28,13.33 18.02,12.40 18.02,11.79 L 18.02,8.90 C 18.02,5.60 15.32,2.90 12.02,2.90"/><path d="M 13.87,3.19 C 13.56,3.10 13.24,3.03 12.91,2.99 C 11.95,2.87 11.03,2.94 10.17,3.19 C 10.46,2.45 11.18,1.93 12.02,1.93 C 12.86,1.93 13.58,2.45 13.87,3.19"/><path d="M 15.02,19.05 C 15.02,20.70 13.67,22.05 12.02,22.05 C 11.20,22.05 10.44,21.71 9.90,21.17 C 9.36,20.63 9.02,19.87 9.02,19.05"/></>}/>;
const IcoLockCircle=p=><I {...p} d={<><path d="M 6.5,10.5 L 6.5,8.75 C 6.5,5.85 7.41,3.5 12.0,3.5 C 16.58,3.5 17.5,5.85 17.5,8.75 L 17.5,10.5"/><path d="M 12.0,17.5 C 13.38,17.5 14.5,16.60 14.5,15.5 C 14.5,14.39 13.38,13.5 12.0,13.5 C 10.61,13.5 9.5,14.39 9.5,15.5 C 9.5,16.60 10.61,17.5 12.0,17.5"/><path d="M 16.25,20.5 L 7.75,20.5 C 4.35,20.5 3.5,19.66 3.5,16.33 L 3.5,14.66 C 3.5,11.33 4.35,10.5 7.75,10.5 L 16.25,10.5 C 19.64,10.5 20.5,11.33 20.5,14.66 L 20.5,16.33 C 20.5,19.66 19.64,20.5 16.25,20.5"/></>}/>;
const IcoShieldTick=p=><I {...p} d={<><path d="M 10.47,2.23 L 5.48,4.11 C 4.33,4.54 3.39,5.90 3.39,7.12 L 3.39,14.55 C 3.39,15.73 4.17,17.28 5.12,17.99 L 9.42,21.20 C 10.83,22.26 13.15,22.26 14.56,21.20 L 18.86,17.99 C 19.81,17.28 20.59,15.73 20.59,14.55 L 20.59,7.12 C 20.59,5.89 19.65,4.53 18.50,4.10 L 13.51,2.23 C 12.66,1.92 11.30,1.92 10.47,2.23"/><path d="M 9.03,11.87 L 10.64,13.48 L 14.94,9.18"/></>}/>;
const IcoRefreshDashed=p=><I {...p} d={<><path d="M 14.55,21.66 C 18.84,20.53 22.00,16.63 22.00,12.0 C 22.00,6.48 17.56,2.0 12.00,2.0 C 5.33,2.0 2.00,7.55 2.00,7.55 M 6.44,7.55 L 4.01,7.55 L 2.00,7.55 L 2.00,3.0"/><path d="M 2.00,12.0 C 2.00,17.51 6.48,22.0 12.00,22.0" strokeDasharray="3 3"/></>}/>;
// Day-sheet section icons (2026-10-11) — lifted path-for-path from the design Figma frame for the
// expanded day sheet (Period · Cervical Fluid · Sex · Symptoms · Energy · Temperature). Each keeps
// the frame's own coordinates and centres them with a viewBox, so a re-export can be diffed against
// this file. The fluid icon's small drop paints over the large one with --ico-cutout (the sheet's
// own background), the way the frame masks it with white — a hard-coded white would show as a
// white blob on the almond peek and on the dark theme.
const IcoSecPeriod=p=><I {...p} viewBox="322.1 384 24 24" d={<path d="M334.7 386.21C334.34 385.93 333.84 385.93 333.48 386.21C331.58 387.66 325.97 392.39 326 397.9C326 402.36 329.63 406 334.1 406C338.57 406 342.2 402.37 342.2 397.91C342.21 392.48 336.59 387.67 334.7 386.21Z"/>}/>;
const IcoSecFluid=p=><I {...p} viewBox="322 438 24 24" d={<><path d="M333.056 441.189C332.722 440.937 332.259 440.937 331.926 441.189C330.167 442.494 324.972 446.751 325 451.71C325 455.724 328.361 459 332.5 459C336.639 459 340 455.733 340 451.719C340.009 446.832 334.806 442.503 333.056 441.189Z"/><path style={{fill:'var(--ico-cutout, #fff)'}} d="M338.833 441.116C338.633 440.962 338.356 440.962 338.156 441.116C337.1 441.913 333.983 444.514 334 447.545C334 449.998 336.017 452 338.5 452C340.983 452 343 450.003 343 447.55C343.006 444.564 339.883 441.919 338.833 441.116Z"/></>}/>;
const IcoSecSex=p=><I {...p} viewBox="321.5 497 24 24" d={<path d="M334.089 517.909C333.766 518.03 333.234 518.03 332.911 517.909C330.156 516.908 324 512.731 324 505.653C324 502.528 326.365 500 329.282 500C331.011 500 332.54 500.89 333.5 502.265C334.459 500.89 335.999 500 337.718 500C340.635 500 343 502.528 343 505.653C343 512.731 336.844 516.908 334.089 517.909Z"/>}/>;
const IcoSecSymptoms=p=><I {...p} viewBox="320 554 24 24" d={<><circle cx="332" cy="566" r="10"/><path d="M328 568C330.209 570.209 333.791 570.209 336 568"/></>}/>;
const IcoSecEnergy=p=><I {...p} viewBox="323.6 609 24 24" d={<><path d="M337.571 629H330.714C326.143 629 325 627.857 325 623.286V618.714C325 614.143 326.143 613 330.714 613H337.571C342.143 613 343.286 614.143 343.286 618.714V623.286C343.286 627.857 342.143 629 337.571 629Z"/><path d="M344.428 618.143C346.143 618.143 346.143 618.714 346.143 619.857V622.143C346.143 623.286 346.143 623.857 344.428 623.857"/><path d="M330 618V624"/><path d="M334 618V624"/><path d="M338 618V624"/></>}/>;
const IcoSecTemp=p=><I {...p} viewBox="321 672 26 26" d={<><path d="M334.5 678H337" strokeWidth="1"/><path d="M334.5 680H337" strokeWidth="1"/><path d="M334.5 682H337" strokeWidth="1"/><path d="M337 689V675C337 674.204 336.684 673.441 336.121 672.879C335.559 672.316 334.796 672 334 672C333.204 672 332.441 672.316 331.879 672.879C331.316 673.441 331 674.204 331 675V689C330.16 689.63 329.54 690.507 329.227 691.509C328.915 692.511 328.925 693.586 329.257 694.581C329.588 695.577 330.225 696.443 331.076 697.056C331.928 697.67 332.951 698 334 698C335.049 698 336.072 697.67 336.924 697.056C337.775 696.443 338.412 695.577 338.743 694.581C339.075 693.586 339.085 692.511 338.773 691.509C338.46 690.507 337.84 689.63 337 689Z"/></>}/>;

// Theme lamps (2026-10-16, replacement glyph): a desk lamp, unlit for dark, the same lamp
// with three signal-coloured rays for light. Paths are her SVG's own 24-grid coordinates (the lit
// copy translated back by its 60-unit artboard offset); her hard-coded black became currentColor
// and her #CC4429 rays became --signal, so both follow the theme. Both share one viewBox, widened
// to 25 so the rightmost ray's round cap is not clipped, and so the lamp body never shifts.
const LAMP=<><path d="M5 21H14"/><path d="M10 21L3 13L11.5 7.5"/><path d="M13.0016 13.9994C10.8536 11.8514 10.8536 8.14737 13.0016 5.99937C15.0896 3.91137 18.8436 4.02737 21.0016 5.99937L13.0016 13.9994Z"/><path d="M11.7421 7.57446L10.5861 6.41846C10.2109 6.04344 10.0001 5.53476 10 5.00431C9.99991 4.47386 10.2105 3.96511 10.5856 3.58996C10.9606 3.21481 11.4693 3.004 11.9997 3.00391C12.5301 3.00381 13.0389 3.21444 13.4141 3.58946L14.5581 4.73346"/><path d="M15.5 12.0009L15.708 12.2749C16.1812 12.7434 16.8201 13.0062 17.486 13.0062C18.1519 13.0062 18.7908 12.7434 19.264 12.2749C20.203 11.3419 20.244 9.85486 19.386 8.87486L19.02 8.50586"/></>;
const LAMP_RAYS={stroke:'var(--signal)',strokeWidth:1};
const LAMP_VIEWBOX='0 -0.5 25 25';
const IcoLampOff=p=><I {...p} viewBox={LAMP_VIEWBOX} d={LAMP}/>;
const IcoLampOn=p=><I {...p} viewBox={LAMP_VIEWBOX} d={<>{LAMP}<g style={LAMP_RAYS}><path d="M22 11H24"/><path d="M21 14L23 16"/><path d="M18 17L18.0069 15"/></g></>}/>;

// Data-tab glyphs from the design mockups (2026-10-12): trash with two lines («پاک کردن داده‌ها»),
// calendar with a tick (check-up reminder), a page with a folded corner (the report link) and a
// clipboard (suggested questions). Re-centred on the 24-unit grid.
const IcoTrashLines=p=><I {...p} d={<><path d="M 21.0,5.98 C 17.67,5.64 14.31,5.48 10.98,5.48 C 9.0,5.48 7.01,5.57 5.04,5.78 L 3.0,5.98"/><path d="M 8.5,4.96 L 8.72,3.66 C 8.87,2.71 9.0,2.0 10.68,2.0 L 13.31,2.0 C 15.0,2.0 15.12,2.75 15.27,3.67 L 15.5,4.96"/><path d="M 18.85,9.14 L 18.19,19.21 C 18.08,20.78 18.0,22.0 15.20,22.0 L 8.79,22.0 C 6.0,22.0 5.91,20.78 5.80,19.21 L 5.14,9.14"/><path d="M 10.32,16.5 L 13.66,16.5"/><path d="M 9.5,12.5 L 14.5,12.5"/></>}/>;
const IcoCalendarTick=p=><I {...p} d={<><path d="M 8.0,2.0 L 8.0,5.0"/><path d="M 16.0,2.0 L 16.0,5.0"/><path d="M 15.81,3.42 C 19.14,3.53 20.83,4.77 20.93,9.46 L 21.06,15.64 C 21.14,19.75 20.19,21.83 15.19,21.93 L 9.19,22.06 C 4.19,22.15 3.16,20.11 3.07,16.01 L 2.93,9.82 C 2.83,5.12 4.49,3.82 7.81,3.57 L 15.81,3.42"/><path d="M 8.0,16.0 L 9.0,17.0 L 12.0,14.0"/></>}/>;
const IcoDocFold=p=><I {...p} d={<><path d="M 20.5,10.29 L 20.5,14.54 C 20.5,18.79 18.80,20.5 14.55,20.5 L 9.44,20.5 C 5.19,20.5 3.5,18.79 3.5,14.54 L 3.5,9.45 C 3.5,5.20 5.19,3.5 9.44,3.5 L 13.69,3.5"/><path d="M 20.5,10.29 L 17.10,10.29 C 14.55,10.29 13.69,9.45 13.69,6.90 L 13.69,3.5 L 20.5,10.29"/></>}/>;
const IcoClipboard=p=><I {...p} d={<><path d="M 8.0,12.19 L 15.0,12.19"/><path d="M 8.0,16.19 L 12.37,16.19"/><path d="M 10.0,6.0 L 14.0,6.0 C 16.0,6.0 16.0,5.0 16.0,4.0 C 16.0,2.0 15.0,2.0 14.0,2.0 L 10.0,2.0 C 9.0,2.0 8.0,2.0 8.0,4.0 C 8.0,6.0 9.0,6.0 10.0,6.0"/><path d="M 16.0,4.02 C 19.32,4.19 21.0,5.43 21.0,10.0 L 21.0,16.0 C 21.0,20.0 20.0,22.0 15.0,22.0 L 9.0,22.0 C 4.0,22.0 3.0,20.0 3.0,16.0 L 3.0,10.0 C 3.0,5.43 4.67,4.19 8.0,4.02"/></>}/>;

// IcoTwoSquares — «وارد کردن از اپ دیگر» (2026-10-12, design SVG): two overlapping rounded squares,
// "another app's data into this one". Native 22px artwork.
const IcoTwoSquares=p=><I {...p} viewBox="0 0 21.5 21.5" d={<><path d="M14.75 11.65V15.85C14.75 19.35 13.35 20.75 9.85 20.75H5.65C2.15 20.75 0.75 19.35 0.75 15.85V11.65C0.75 8.15 2.15 6.75 5.65 6.75H9.85C13.35 6.75 14.75 8.15 14.75 11.65Z"/><path d="M20.75 5.65V9.85C20.75 13.35 19.35 14.75 15.85 14.75H14.75V11.65C14.75 8.15 13.35 6.75 9.85 6.75H6.75V5.65C6.75 2.15 8.15 0.75 11.65 0.75H15.85C19.35 0.75 20.75 2.15 20.75 5.65Z"/></>}/>;

// The day sheet's hint mark (the design 2026-10-14 frame): a circle with a short bar over a dot — not
// IcoInfo's "i". 16px is its drawn size.
const IcoHintMark=({size=16,...p})=>(
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <circle cx="8" cy="8" r="6.667" strokeWidth="1.5"/><path d="M8 5.333V8.667" strokeWidth="1.5"/><path d="M7.996 10.667H8.002" strokeWidth="2"/>
  </svg>
);

// The «i» twin of IcoHintMark (same circle and strokes, dot over bar): the mark at the start of a
// closed fold-away card (CollapsedCardRow), so a guide and a hint share one drawing (2026-11-18).
const IcoInfoMark=({size=16,...p})=>(
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <circle cx="8" cy="8" r="6.667" strokeWidth="1.5"/><path d="M7.996 5.333H8.002" strokeWidth="2"/><path d="M8 7.333V10.667" strokeWidth="1.5"/>
  </svg>
);

// The emergency-pill title's capsule (17×20 as drawn, the design 2026-10-14 sex-panel frame).
const IcoEcPill=p=>(
  <svg width="17" height="20" viewBox="254.2 132.8 17 19.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <path d="M270.092 138.032C270.366 139.317 270.152 140.734 269.378 141.925L267.009 145.556L258.331 139.936L260.7 136.294C262.259 133.901 265.45 133.222 267.854 134.77C269.045 135.544 269.819 136.746 270.092 138.032Z"/>
    <path d="M267.009 145.556L264.64 149.198C263.081 151.591 259.89 152.27 257.497 150.71C256.307 149.925 255.533 148.746 255.259 147.448C254.985 146.151 255.212 144.758 255.985 143.556L258.343 139.925L267.009 145.544V145.556Z"/>
  </svg>
);

// SymptomContextCard's question mark (a 14px circle with a "?"), drawn on the 24 grid.
const IcoContextQuestion=({size=14,...p})=>(
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <circle cx="12" cy="12" r="10"/><path d="M9.5 9a2.5 2.5 0 0 1 4.9.8c0 1.7-2.4 2-2.4 3.7"/><path d="M12 17h.01"/>
  </svg>
);

export { I, IcoHintMark, IcoInfoMark, IcoContextQuestion, IcoEcPill, IcoToday, IcoCal, IcoData, IcoInsight, IcoSun, IcoMoon, IcoBell, IcoChat, IcoDown, IcoUp, IcoChevronDown, IcoChevronLeft, IcoTrash, IcoPhone, IcoCheck, IcoLock, IcoCloud, IcoNote, IcoSettings, IcoGame, IcoDrop, IcoDots, IcoRing, IcoArrowCircleLeft, IcoArrowCircleRight, IcoSend, IcoSendTilted, IcoBowl, IcoCup, IcoBattery, IcoBreath, IcoYoga, IcoLeaf, IcoCards, IcoTree, IcoPlay, IcoStop, IcoPaw, IcoKid, IcoWoman, IcoPause, IcoSkipNext, IcoSkipPrev, IcoArrowOut, IcoHeart, IcoThermo, IcoWave, IcoBolt, IcoWarning, IcoSymptoms, IcoOvulation, IcoBleeding, IcoPms, IcoPill, IcoMicroscope, IcoBriefcase, IcoFolder, IcoPaperclip, IcoUserCircle, IcoClock, IcoAppTiles, IcoPlusCircle, IcoPlus, IcoClose, IcoEdit, IcoPillPack, IcoCall, IcoLocationPin, IcoCalendarPlus, IcoRefreshDown, IcoChatBubbles, IcoRxPad, IcoHelp, IcoInfo, IcoSearch, IcoBookOpen, IcoChecklist, IcoTwin, IcoSelfCheck, IcoMenuBoard, IcoBrush, IcoSmile, IcoNotification, IcoLockCircle, IcoShieldTick, IcoRefreshDashed, IcoLampOff, IcoLampOn, IcoTrashLines, IcoCalendarTick, IcoTwoSquares, IcoDocFold, IcoClipboard, IcoSecPeriod, IcoSecFluid, IcoSecSex, IcoSecSymptoms, IcoSecEnergy, IcoSecTemp };
