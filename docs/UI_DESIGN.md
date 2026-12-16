# UI Design – Mensa Companion Coburg (v1)

This document is the source of truth for the M5 web app. It describes what the screens look like, which words they use in German and English, and the rules the UI must follow. Requirement IDs refer to `docs/SRS.md`.

Reference images of every screen are in `docs/design/`. When an image and this document disagree, this document wins.

## 1. Look and feel

- Name shown in the app: **Mensa Companion**, with **Coburg** underneath in the accent colour.
- Feel: warm and friendly. Rounded cards, soft cream background, amber accent.
- Mobile first. Design width is 390 px. The layout must also work at 320 px and at 200 % zoom without horizontal scrolling (NFR-22). On wide screens the content column stays at max 640 px and is centred.
- Light and dark theme follow the phone setting (`prefers-color-scheme`). There is no theme toggle in v1.

## 2. Design tokens

Define these once as CSS custom properties and use only the tokens in components. No hard-coded colours elsewhere.

| Token | Light | Dark | Used for |
| :- | :- | :- | :- |
| `--bg` | `#FFF7EC` | `#1A1510` | Page background |
| `--surface` | `#FFFFFF` | `#241D16` | Cards, buttons, inputs |
| `--surface-alt` | `#FDEBD3` | `#33281C` | Info boxes |
| `--text` | `#2B2118` | `#F6EDE2` | Main text |
| `--muted` | `#6B5A49` | `#C2B3A1` | Secondary text, labels |
| `--accent` | `#A84A06` | `#FBBF24` | Prices, "Coburg", text links in accent |
| `--accent-fill` | `#F59E0B` | `#F59E0B` | Filled buttons, selected day, active DE/EN |
| `--on-accent` | `#2B2118` | `#1A1510` | Text on `--accent-fill` |
| `--border` | `#EBDCC6` | `#3D3226` | Card and control borders |
| `--tag-bg` | `#E6F2E1` | `#1F3320` | Vegan / Vegetarian tag |
| `--tag-fg` | `#2C5A24` | `#B4E0A8` | Vegan / Vegetarian tag text |
| `--warn-bg` | `#FCE8E6` | `#3F1B18` | "Allergens unknown" badge |
| `--warn-fg` | `#8F1C14` | `#FFB4AB` | "Allergens unknown" badge text |
| `--focus` | `#A84A06` | `#FBBF24` | 3 px focus outline, 2 px offset |

Rules for colour:

- Amber fill is for actions and the current selection. Dark amber text (`--accent`) is for prices.
- Red (`--warn-*`) is used **only** for "Allergene unbekannt / Allergens unknown". Nothing else is red.
- Every colour pair above must meet 4.5:1 for text and 3:1 for controls (NFR-20). Check them with a contrast checker before merging and note the results in the PR.

Spacing and shape:

| Token | Value |
| :- | :- |
| Page padding | 20 px sides (cards: 16 px) |
| Gap between cards | 12 px |
| Card radius | 20 px, padding 16 px, 1 px `--border` |
| Pill buttons / chips | radius 22 px, min height 44 px |
| Day buttons | radius 16 px, min 62 × 52 px |
| Tags and badges | radius 10 px |
| Touch targets | at least 44 × 44 px |

## 3. Typography

- Font: **Nunito** (weights 400, 600, 700, 800), **self-hosted** from the app's own origin as `woff2`, Latin subset only. Never load it from Google Fonts or any other CDN (NFR-15). Fallback stack: `Nunito, system-ui, sans-serif`. Use `font-display: swap`.
- Sizes: app title 24/800, section heading 18/800, dish name 17/700, price 18/800, body 14–15/400–600, small text 13/600–700.
- Line height 1.3 for headings, 1.45 for body text.

## 4. Screens

### 4.1 Today (start screen) – FR-1, FR-2, FR-3, FR-4, FR-10

Top to bottom:

1. **Header**: "Mensa Companion" / "Coburg" on the left, the **DE | EN** switch on the right.
2. **Date line**: full weekday and date (`Mittwoch, 16.12.2026`) and below it when the data was imported (`Stand heute, 04:30`). Next to it the **location button** ("Hauptmensa"). With only one active location (current state) the button is shown but not clickable; FR-6 switching comes when a second location is active.
3. **Day strip**: today plus the next days that the API returns, as buttons (`Heute 16.12.`, `Do 17.12.` …). The selected day uses `--accent-fill`. Horizontally scrollable on narrow screens.
4. **Price tier**: label "Preise für" and a native `<select>` with the four tiers. Default `student`, stored on the device (FR-4).
5. **Quick filters**: toggle chips "Vegan" and "Vegetarisch" (`aria-pressed`), and the filled button "Allergene ausschließen" that opens the filter screen. When allergens are excluded, show the count on the button, e.g. "Allergene ausschließen (2)", and a visible "Filter löschen" link (FR-12).
6. **Dish list**, grouped by category with a heading per group ("Hauptgerichte", "Snack, Salat" …). Each card is a link to the dish detail and shows:
   - dish name (left) and the price for the selected tier (right, `--accent`);
   - for per-100 g dishes, "pro 100 g" under the price (FR-31);
   - the tag "Vegan" or "Vegetarisch" if the dish has it (vegan shows only "Vegan", not both);
   - "Enthält: Sellerie (i) · Weizengluten (a1)" – allergen name plus code;
   - "Zusatzstoffe: 1, 14, 16" in small muted text (information only, FR-34);
   - if allergen data is missing: the red badge with a warning-triangle icon and the text "Allergene unbekannt" instead of the "Enthält" line (FR-15, NFR-21).
7. **Footer**: info box "Allergenangaben stammen vom Studierendenwerk. Bei einer Allergie bitte immer an der Ausgabe nachfragen.", the line "Kein offizielles Angebot des Studierendenwerks Oberfranken.", and the links Impressum and Datenschutz (NFR-16).

### 4.2 Filters – FR-10 to FR-15, FR-32, FR-34

Opens as a full screen (own route or dialog with focus trap; back button returns to the list with focus on the button that opened it).

- **Ernährung** (radio group): "Alles anzeigen" (default), "Vegetarisch (inkl. vegan)", "Vegan". This is the same state as the chips on the start screen.
- **Allergene ausschließen**: the 14 top-level allergens as checkboxes, each with name and code. Checking a parent with sub-codes (`a` Gluten, `h` Schalenfrüchte) expands it and shows its sub-codes as checked and disabled, so the user sees that they are covered (FR-32). v1 excludes by top-level allergen only; there is no way to tick a sub-code on its own.

  The filtering logic still accepts a lone sub-code, because one can reach it from stored data. It is treated as the safer case: excluding `h4` also hides a dish tagged bare `h`, since an unspecified nut may be the cashew. It does not hide `h1` — widening runs up to the parent, never sideways to a sibling.
- A short note that additives are not filter options because they are not allergens (FR-34).
- **Sticky bar at the bottom**: "Alle löschen" and the primary button "N Gerichte anzeigen" with the live count. The count updates immediately (NFR-3).

### 4.3 Dish detail

- Back link with the date ("Hauptgerichte · Mi 16.12.").
- Dish name (as sent by the source, see §8), location.
- **Preise**: all four tiers in a list. The selected tier is highlighted and labelled "deine Auswahl".
- **Allergene**: each code with its full name. If data is missing, the same red badge as on the card plus the sentence from §6.
- **Zusatzstoffe**: each code with its full name, labelled as information.
- Source note: "Angaben vom Studierendenwerk Oberfranken, Stand …".

### 4.4 States – FR-5, FR-9, FR-14, FR-15, NFR-5

| State | What the user sees | Action |
| :- | :- | :- |
| Loading | Date line, day strip, price selection and filter chips as usual; in place of the list a category heading and skeleton cards in the card shape (no spinner-only screen) | – |
| Closed day (FR-5) | "Heute geschlossen" + "Für diesen Tag gibt es keinen Speiseplan." | Button "Montag, 21.12. ansehen" (next day with a menu) |
| Filters hide everything (FR-14) | "Keine Gerichte passen" + "Deine Filter blenden alle Gerichte aus." | Button "Filter löschen" |
| Old data (FR-9) | Info bar above the list: "Stand: gestern, 14:30. Neuere Daten konnten nicht geladen werden." The menu is still shown. | – |
| Unknown allergens (FR-15) | Red badge on the card, explanation on the detail page | – |
| Loading failed (NFR-5) | "Keine Verbindung" + "Der Speiseplan konnte nicht geladen werden." | Button "Erneut versuchen" |

Never show an empty screen.

Every state keeps the same screen above the list: the date line, the day strip, the price selection and the filter chips are drawn from the date and the stored settings, so they are there from the first paint and only the area below them changes. The import time and the location name arrive with the response and get a reserved slot in the date line. Nothing there may appear or change size afterwards (NFR-30).

## 5. Language (NFR-24)

- German is the default. The **DE | EN** switch in the header changes all interface text immediately, without a reload. The choice is stored on the device (local storage key next to the filter keys) and sets `<html lang>`.
- All interface strings live in two message files (`de` and `en`) with the same keys. No string is hard-coded in a component. A test checks that both files have exactly the same keys.
- **Dish names** in English mode use the source's English title (`name_en`, from `title_eng`). If it is empty, show the German name. The menus API does not return `nameEn` for dishes yet (`docs/API_SPECIFICATION.md`); M5 adds it to the response.
- **Allergen and additive names** in English mode use `nameEn`. These columns are still empty. Fill the 14 top-level allergens and their sub-codes from the official English wording of Annex II of Regulation (EU) No 1169/2011 in a new seed/migration. Until a name is filled, show the German name.
- Number and date formats stay German in both languages (NFR-25, NFR-26): `3,50 €`, `16.12.2026`. Only the weekday and month words change language.

### 5.1 Interface text

| Key | Deutsch | English |
| :- | :- | :- |
| language | Sprache | Language |
| updatedToday | Stand heute, {time} | Updated today, {time} |
| updatedYesterday | Stand: gestern, {time} | Updated yesterday, {time} |
| today | Heute | Today |
| chooseDay | Tag wählen | Choose a day |
| pricesFor | Preise für | Prices for |
| tier.student | Student | Student |
| tier.staff | Bedienstete | Staff |
| tier.guests | Gäste | Guest |
| tier.special_price | Sondertarif | Special rate |
| vegan | Vegan | Vegan |
| vegetarian | Vegetarisch | Vegetarian |
| vegetarianInclVegan | Vegetarisch (inkl. vegan) | Vegetarian (incl. vegan) |
| showAll | Alles anzeigen | Show all |
| excludeAllergens | Allergene ausschließen | Exclude allergens |
| clearFilters | Filter löschen | Clear filters |
| clearAll | Alle löschen | Clear all |
| showDishes | {count} Gerichte anzeigen | Show {count} dishes |
| showDish | 1 Gericht anzeigen | Show 1 dish |
| perHundredGrams | pro 100 g | per 100 g |
| contains | Enthält: | Contains: |
| additives | Zusatzstoffe: | Additives: |
| allergensUnknown | Allergene unbekannt | Allergens unknown |
| allergensUnknownText | Das Studierendenwerk nennt für dieses Gericht keine Allergene. Das heißt nicht, dass es allergenfrei ist. | The Studierendenwerk lists no allergens for this dish. That does not mean it is allergen-free. |
| yourChoice | deine Auswahl | your choice |
| closedTitle | Heute geschlossen | Closed today |
| closedText | Für diesen Tag gibt es keinen Speiseplan. | There is no menu for this day. |
| showNextDay | {day} ansehen | View {day} |
| noMatchTitle | Keine Gerichte passen | No dishes match |
| noMatchText | Deine Filter blenden alle Gerichte aus. | Your filters hide every dish. |
| staleText | Neuere Daten konnten nicht geladen werden. | Newer data could not be loaded. |
| errorTitle | Keine Verbindung | No connection |
| errorText | Der Speiseplan konnte nicht geladen werden. | The menu could not be loaded. |
| retry | Erneut versuchen | Try again |
| allergenNote | Allergenangaben stammen vom Studierendenwerk. Bei einer Allergie bitte immer an der Ausgabe nachfragen. | Allergen information comes from the Studierendenwerk. If you have an allergy, always ask at the counter. |
| notOfficial | Kein offizielles Angebot des Studierendenwerks Oberfranken. | Not an official service of the Studierendenwerk Oberfranken. |
| additivesNotFilters | Zusatzstoffe sind keine Allergene und stehen deshalb nicht zur Auswahl. | Additives are not allergens, so they are not filter options. |
| imprint | Impressum | Impressum |
| privacy | Datenschutz | Privacy |

"Impressum" stays German in English mode; it is the legal term required in Germany.

## 6. Safety rules for allergens (do not change without updating the SRS)

1. A dish with no allergen data is **unknown**, never "free of allergens" (FR-15).
2. As soon as **any** allergen is excluded, dishes with unknown allergen data are hidden (FR-15).
3. Excluding a parent code hides every dish carrying one of its sub-codes: excluding `a` hides a dish tagged only `a1`, excluding `h` hides a dish tagged only `h1`–`h8` (FR-32). Excluding only `a1` does **not** hide a dish tagged `a2`.
4. Additives are never filter options (FR-34).
5. Warnings and tags always have text, and the warning also an icon. Colour is never the only signal (NFR-21).
6. Required named test: *Rote Linsenbolognese* (tagged `i, a1`, no `a`) is hidden when `a` is excluded.

## 7. Accessibility (NFR-18 to NFR-22)

- Semantic HTML: one `h1`, section `h2`, dish names `h3`; real `button`, `a`, `select`, `input`.
- Toggle chips and the DE | EN switch use `aria-pressed`. The day strip marks the selected day with `aria-current="date"`.
- Visible focus ring on every control (`--focus`, 3 px). Never `outline: none` without a replacement.
- Everything works with the keyboard alone, including the filter screen and its sticky bar.
- The filter count and the "no matches" message are announced with a polite live region.
- Respect `prefers-reduced-motion`: no animations other than simple fades.
- Icons are inline SVG with `aria-hidden="true"`; the meaning is always in the text next to them.

## 8. Open points

- **"Sale:" prefix**: the source puts "Sale:" in front of some dish names. v1 shows names exactly as sent. Decide later whether to strip it and show a "Sale" tag instead.
- **Vegan/vegetarian tags in the mockups** on the 16.12 dishes are illustrative. Only the couscous salad's vegan tag comes from real data. Real tags come from `essenssymbole` (54 vegan, 53 vegetarian).
- **Location switch** stays disabled until a second location is active.
