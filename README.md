# Number Stepper Card

[![hacs_badge](https://img.shields.io/badge/HACS-Custom-41BDF5.svg)](https://hacs.xyz/docs/faq/custom_repositories)

A Home Assistant dashboard card to set a `number` or `input_number`:

```
[ − ]   Volume 57 %   [ + ]
```

- **Left = down, right = up, number in the middle.** Tap the number to open more-info (or set `tap_action`, e.g. to do nothing).
- **One call per burst of presses.** Presses only change the number shown on the card. `set_value` is called **once**, after you stop pressing for `debounce` ms (default 1 s). Press 20 times and Home Assistant gets one call with the final value. If you end up back on the starting value, nothing is sent.
- While a value is waiting to be sent it shows in your theme's primary color, with a small countdown bar under it.
- Hold a button to repeat (it speeds up after a few steps). It still sends only once, after you let go.
- Follows the entity's `min`, `max` and `step` (you can override them). The buttons are disabled at the limits.
- Keyboard: focus the number and use the arrow keys. Enter sends right away.
- **Sections (grid) layout:** the card fills whatever size you give it and scales the number to fit. At 1 row high it hides the name.
- Visual editor.

## Installation

### HACS (custom repository)

1. Open **HACS** in Home Assistant.
2. Open the menu (⋮) in the top right and choose **Custom repositories**.
3. Add `https://github.com/sheaeinhorn/lovelace-number-stepper-card` and choose the type **Dashboard**.
4. Search for **Number Stepper Card**, install it, and reload the browser.

HACS adds the dashboard resource for you (`/hacsfiles/lovelace-number-stepper-card/number-stepper-card.js`).

### Manual

Copy `number-stepper-card.js` to `/config/www/`, then add `/local/number-stepper-card.js` as a **JavaScript module** under Settings → Dashboards → ⋮ → Resources.

## Grid size (sections view)

Edit the card and open the **Layout** tab to drag the width (columns) and height (rows). The card also supports setting them in YAML:

```yaml
type: custom:number-stepper-card
entity: input_number.target_temp
grid_options:
  columns: 6    # 3–12 on the 12-column grid ("full" = full width)
  rows: 2       # 1 or more; each row is about 56 px
```

Defaults: 6 columns × 2 rows (1 row if `show_name: false`). The minimum is 3 columns × 1 row.

## Options

| Option | Default | Description |
|---|---|---|
| `entity` | **required** | A `number.*` or `input_number.*` entity |
| `name` | friendly name | Text shown above the number |
| `debounce` | `1000` | Milliseconds to wait after the last press before sending |
| `step` | entity's step | Amount added or taken away per press |
| `min` / `max` | entity's min / max | Limits |
| `decimals` | from `step` | Decimal places shown and sent |
| `unit` | entity's unit | Unit shown next to the number |
| `show_name` | `true` | Show the name |
| `show_unit` | `true` | Show the unit |
| `hold_repeat` | `true` | Keep stepping while a button is held |
| `icon_decrement` | `mdi:minus` | Left button icon |
| `icon_increment` | `mdi:plus` | Right button icon |
| `tap_action` | `more-info` | What tapping the number does. Any standard [action](https://www.home-assistant.io/dashboards/actions/); use `action: none` to do nothing |
| `grid_options` | – | `columns` / `rows` in sections view (see above) |

## Example

```yaml
type: custom:number-stepper-card
entity: number.speaker_volume
name: Volume
step: 5
debounce: 1500
grid_options:
  columns: 12
  rows: 2
```

To stop the number from opening the more-info / history dialog:

```yaml
type: custom:number-stepper-card
entity: number.speaker_volume
tap_action:
  action: none
```

## License

MIT
