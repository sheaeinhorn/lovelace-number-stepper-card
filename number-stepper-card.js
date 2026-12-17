/**
 * Number Stepper Card for Home Assistant
 *
 *   [ − ]   42 %   [ + ]
 *
 * Left button = down, right button = up, the number sits in the middle.
 * Presses are collected locally and sent ONCE (number.set_value /
 * input_number.set_value) after you stop pressing for `debounce` ms.
 * Press 20 times -> 1 call with the final value.
 *
 * Fully supports the sections (grid) layout: it fills whatever
 * columns/rows you give it in the Layout tab or via `grid_options`.
 */

const CARD_VERSION = "1.1.0";

const DEFAULTS = {
  debounce: 1000,
  hold_repeat: true,
  show_name: true,
  show_unit: true,
  icon_decrement: "mdi:minus",
  icon_increment: "mdi:plus",
};

const SUPPORTED_DOMAINS = ["number", "input_number"];

// How long to keep showing the sent value while waiting for HA to report the new state.
const CONFIRM_TIMEOUT = 5000;
const HOLD_DELAY = 450;
const HOLD_INTERVAL = 150;
const HOLD_FAST_INTERVAL = 60;
const HOLD_FAST_AFTER = 8;

const fireEvent = (node, type, detail = {}) => {
  const ev = new Event(type, { bubbles: true, composed: true, cancelable: false });
  ev.detail = detail;
  node.dispatchEvent(ev);
  return ev;
};

const num = (v) => {
  if (v === "" || v === null || v === undefined) return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
};

const decimalsOf = (n) => {
  if (!Number.isFinite(n)) return 0;
  const s = String(n);
  if (s.includes("e-")) return Number(s.split("e-")[1]) || 0;
  return s.includes(".") ? s.split(".")[1].length : 0;
};

const STYLE = `
  :host { display: block; }
  :host([layout="grid"]) { height: 100%; }
  ha-card { box-sizing: border-box; overflow: hidden; }
  :host([layout="grid"]) ha-card { height: 100%; }
  .row {
    box-sizing: border-box;
    height: 100%;
    min-height: 56px;
    padding: 8px;
    display: flex;
    align-items: stretch;
    gap: 8px;
  }
  :host([layout="grid"]) .row { container-type: size; }

  .btn {
    flex: 0 0 auto;
    width: clamp(36px, 28%, 140px);
    min-height: 40px;
    border: none;
    border-radius: var(--ha-card-border-radius, 12px);
    background: var(--secondary-background-color, rgba(127, 127, 127, 0.12));
    color: var(--primary-text-color);
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    padding: 0;
    font: inherit;
    touch-action: manipulation;
    user-select: none;
    -webkit-user-select: none;
    -webkit-tap-highlight-color: transparent;
    transition: transform 0.08s ease, background-color 0.15s ease;
  }
  .btn:hover { background: var(--divider-color, rgba(127, 127, 127, 0.2)); }
  .btn.active { transform: scale(0.94); background: var(--divider-color, rgba(127, 127, 127, 0.25)); }
  .btn:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
  .btn:disabled { opacity: 0.35; cursor: not-allowed; transform: none; }
  .btn ha-icon { --mdc-icon-size: 28px; pointer-events: none; }
  :host([layout="grid"]) .btn ha-icon { --mdc-icon-size: clamp(22px, 40cqh, 40px); }

  .center {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    cursor: pointer;
    border-radius: 8px;
    outline: none;
    user-select: none;
    -webkit-user-select: none;
  }
  .center:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
  .name {
    font-size: 14px;
    color: var(--secondary-text-color);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 100%;
    line-height: 1.2;
  }
  .value-row {
    display: flex;
    align-items: baseline;
    justify-content: center;
    gap: 4px;
    max-width: 100%;
    line-height: 1;
  }
  .value {
    font-size: 32px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    color: var(--primary-text-color);
    transition: color 0.15s ease;
    white-space: nowrap;
  }
  .unit { font-size: 16px; color: var(--secondary-text-color); white-space: nowrap; }
  :host([layout="grid"]) .value { font-size: clamp(16px, min(42cqh, 15cqw), 72px); }
  :host([layout="grid"]) .unit { font-size: clamp(10px, min(18cqh, 7cqw), 28px); }
  :host([layout="grid"]) .name { font-size: clamp(12px, 14cqh, 18px); }

  /* Waiting to send / waiting for confirmation */
  .pending .value { color: var(--primary-color); }
  .bar {
    width: 40%;
    height: 3px;
    border-radius: 2px;
    background: var(--primary-color);
    transform-origin: left center;
    transform: scaleX(0);
    opacity: 0;
  }
  .pending .bar { opacity: 1; animation: countdown var(--debounce, 1000ms) linear forwards; }
  .sending .bar { opacity: 0.4; transform: scaleX(1); animation: none; }
  .error .value { color: var(--error-color, #db4437); }
  @keyframes countdown { from { transform: scaleX(1); } to { transform: scaleX(0); } }

  .unavailable .value { color: var(--disabled-text-color, var(--secondary-text-color)); }

  /* Short cards (1 grid row): hide the name so the number has room. */
  :host([compact]) .name { display: none; }
  :host([compact]) .bar { height: 2px; }
`;

class NumberStepperCard extends HTMLElement {
  static getConfigElement() {
    return document.createElement("number-stepper-card-editor");
  }

  static getStubConfig(hass) {
    const entity = Object.keys(hass?.states || {}).find((id) => SUPPORTED_DOMAINS.includes(id.split(".")[0]));
    return { entity: entity || "" };
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._pending = undefined; // value shown locally, not yet confirmed by HA
    this._phase = "idle"; // idle | pending | sending | error
    this._debounceTimer = null;
    this._confirmTimer = null;
    this._holdTimer = null;
    this._holdCount = 0;
  }

  // ---------- Lovelace API ----------

  setConfig(config) {
    if (!config || !config.entity) throw new Error("Please define an entity");
    const domain = String(config.entity).split(".")[0];
    if (!SUPPORTED_DOMAINS.includes(domain)) {
      throw new Error(`Entity must be a number or input_number (got "${config.entity}")`);
    }
    if (this._config && this._config.entity !== config.entity) this._reset();
    this._config = { ...DEFAULTS, ...config };
    this._build();
    this._update();
  }

  set hass(hass) {
    const old = this._hass;
    this._hass = hass;
    const id = this._config?.entity;
    if (!id) return;
    const prev = old?.states[id];
    const next = hass.states[id];
    if (prev === next && old) return;

    // HA confirmed the value we sent: drop the local override.
    if (this._phase === "sending" && next && this._same(num(next.state), this._pending)) this._reset();
    this._update();
  }

  set layout(value) {
    this._layout = value;
    if (value) this.setAttribute("layout", value);
    else this.removeAttribute("layout");
  }

  get layout() {
    return this._layout;
  }

  /** Sections view (HA 2024.11+). 12-column grid, rows are ~56px. */
  getGridOptions() {
    return {
      columns: 6,
      rows: this._config?.show_name === false ? 1 : 2,
      min_columns: 3,
      min_rows: 1,
    };
  }

  /** Sections view (HA 2024.8 – 2024.10). 4-column grid. */
  getLayoutOptions() {
    return {
      grid_columns: 2,
      grid_rows: this._config?.show_name === false ? 1 : 2,
      grid_min_columns: 1,
      grid_min_rows: 1,
    };
  }

  getCardSize() {
    return this._config?.show_name === false ? 1 : 2;
  }

  connectedCallback() {
    if (!this._ro && "ResizeObserver" in window) {
      this._ro = new ResizeObserver((entries) => {
        const h = entries[0]?.contentRect.height ?? 0;
        this.toggleAttribute("compact", h > 0 && h < 64);
      });
    }
    if (this._card) this._ro?.observe(this._card);
  }

  disconnectedCallback() {
    this._ro?.disconnect();
    this._stopHold();
    // Don't lose a value the user already chose: send it right away.
    if (this._phase === "pending") this._flush();
  }

  // ---------- Rendering ----------

  _build() {
    if (this._card) return;
    const root = this.shadowRoot;
    root.innerHTML = `
      <style>${STYLE}</style>
      <ha-card><div class="row">
        <button class="btn dec" type="button"><ha-icon></ha-icon></button>
        <div class="center" tabindex="0" role="spinbutton">
          <div class="name"></div>
          <div class="value-row"><span class="value"></span><span class="unit"></span></div>
          <div class="bar"></div>
        </div>
        <button class="btn inc" type="button"><ha-icon></ha-icon></button>
      </div></ha-card>
    `;
    this._card = root.querySelector("ha-card");
    this._dec = root.querySelector(".dec");
    this._inc = root.querySelector(".inc");
    this._center = root.querySelector(".center");
    this._nameEl = root.querySelector(".name");
    this._valueEl = root.querySelector(".value");
    this._unitEl = root.querySelector(".unit");
    this._bar = root.querySelector(".bar");

    this._wireButton(this._dec, -1);
    this._wireButton(this._inc, +1);

    this._center.addEventListener("click", () => this._tap());
    this._center.addEventListener("keydown", (ev) => {
      const dir = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[ev.key];
      if (dir) {
        ev.preventDefault();
        this._step(dir);
      } else if (ev.key === "Enter") {
        ev.preventDefault();
        this._flush();
      }
    });

    if (this.isConnected) this._ro?.observe(this._card);
  }

  _wireButton(btn, dir) {
    // Pointer: one step on press, then auto-repeat while held.
    btn.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0 || btn.disabled) return;
      ev.preventDefault();
      btn.setPointerCapture?.(ev.pointerId);
      btn.classList.add("active");
      this._step(dir);
      this._startHold(dir);
    });
    const end = () => {
      btn.classList.remove("active");
      this._stopHold();
    };
    btn.addEventListener("pointerup", end);
    btn.addEventListener("pointercancel", end);
    btn.addEventListener("lostpointercapture", end);
    btn.addEventListener("contextmenu", (ev) => ev.preventDefault());
    // Keyboard (Enter / Space) produces a click with detail === 0.
    btn.addEventListener("click", (ev) => {
      if (ev.detail === 0) this._step(dir);
    });
  }

  _update() {
    if (!this._card || !this._config) return;
    const c = this._config;
    const stateObj = this._hass?.states[c.entity];
    const name = c.name ?? stateObj?.attributes.friendly_name ?? c.entity;

    this._nameEl.textContent = name;
    this._nameEl.style.display = c.show_name ? "" : "none";
    this._dec.querySelector("ha-icon").setAttribute("icon", c.icon_decrement);
    this._inc.querySelector("ha-icon").setAttribute("icon", c.icon_increment);
    this._dec.setAttribute("aria-label", `Decrease ${name}`);
    this._inc.setAttribute("aria-label", `Increase ${name}`);
    this._center.setAttribute("aria-label", name);
    this._center.style.cursor = this._tapAction().action === "none" ? "default" : "";
    this._card.style.setProperty("--debounce", `${Math.max(0, Number(c.debounce) || 0)}ms`);

    if (!stateObj) {
      this._valueEl.textContent = "—";
      this._unitEl.textContent = "";
      this._nameEl.textContent = `Entity not found: ${c.entity}`;
      this._nameEl.style.display = "";
      this._setDisabled(true, true);
      this._center.className = "center unavailable";
      return;
    }

    const unavailable = stateObj.state === "unavailable" || stateObj.state === "unknown";
    const { min, max } = this._limits();
    const value = this._current();

    this._valueEl.textContent = value === undefined ? (unavailable ? "—" : stateObj.state) : this._format(value);
    this._unitEl.textContent = c.show_unit ? (c.unit ?? stateObj.attributes.unit_of_measurement ?? "") : "";

    this._setDisabled(
      unavailable || value === undefined || (min !== undefined && value <= min),
      unavailable || value === undefined || (max !== undefined && value >= max),
    );

    this._center.setAttribute("aria-valuenow", value ?? "");
    if (min !== undefined) this._center.setAttribute("aria-valuemin", min);
    if (max !== undefined) this._center.setAttribute("aria-valuemax", max);

    const cls = ["center"];
    if (unavailable) cls.push("unavailable");
    if (this._phase === "pending") cls.push("pending");
    if (this._phase === "sending") cls.push("pending", "sending");
    if (this._phase === "error") cls.push("error");
    this._center.className = cls.join(" ");
  }

  _tapAction() {
    return this._config.tap_action || { action: "more-info" };
  }

  /** Tap on the number: run `tap_action` (default: more-info). */
  _tap() {
    const action = this._tapAction();
    if (!action.action || action.action === "none") return;
    if (action.action === "more-info") {
      fireEvent(this, "hass-more-info", { entityId: action.entity || this._config.entity });
      return;
    }
    // Let Home Assistant run every other action (navigate, url, perform-action, toggle, ...).
    fireEvent(this, "hass-action", { config: { entity: this._config.entity, tap_action: action }, action: "tap" });
  }

  _setDisabled(dec, inc) {
    this._dec.disabled = dec;
    this._inc.disabled = inc;
    if (dec || inc) this._stopHold();
  }

  _restartBar() {
    // Restart the countdown animation on every press.
    this._bar.style.animation = "none";
    void this._bar.offsetWidth;
    this._bar.style.animation = "";
  }

  // ---------- Value logic ----------

  _limits() {
    const a = this._hass?.states[this._config.entity]?.attributes || {};
    const step = num(this._config.step) ?? num(a.step) ?? 1;
    return {
      min: num(this._config.min) ?? num(a.min),
      max: num(this._config.max) ?? num(a.max),
      step: step > 0 ? step : 1,
    };
  }

  _decimals() {
    const d = num(this._config.decimals);
    if (d !== undefined) return Math.max(0, Math.min(10, Math.round(d)));
    const { min, step } = this._limits();
    return Math.max(decimalsOf(step), decimalsOf(min ?? 0));
  }

  _format(v) {
    return v.toFixed(this._decimals());
  }

  _same(a, b) {
    if (a === undefined || b === undefined) return false;
    return Math.abs(a - b) < 10 ** -(this._decimals() + 1);
  }

  /** Value to show: the local pending one, else the entity state. */
  _current() {
    if (this._pending !== undefined) return this._pending;
    return num(this._hass?.states[this._config.entity]?.state);
  }

  _step(dir) {
    const base = this._current();
    if (base === undefined) return;
    const { min, max, step } = this._limits();
    const origin = min ?? 0;
    // Snap to the step grid, then move one step.
    let next = origin + Math.round((base - origin) / step + dir) * step;
    if (min !== undefined) next = Math.max(min, next);
    if (max !== undefined) next = Math.min(max, next);
    next = Number(next.toFixed(this._decimals()));
    if (this._same(next, base)) return; // already at min/max

    this._pending = next;
    this._phase = "pending";
    clearTimeout(this._confirmTimer);
    clearTimeout(this._debounceTimer);
    const delay = Math.max(0, Number(this._config.debounce) || 0);
    this._debounceTimer = setTimeout(() => this._flush(), delay);
    this._restartBar();
    this._update();
  }

  _startHold(dir) {
    this._stopHold();
    if (!this._config.hold_repeat) return;
    this._holdCount = 0;
    const tick = () => {
      this._holdCount += 1;
      this._step(dir);
      const wait = this._holdCount >= HOLD_FAST_AFTER ? HOLD_FAST_INTERVAL : HOLD_INTERVAL;
      this._holdTimer = setTimeout(tick, wait);
    };
    this._holdTimer = setTimeout(tick, HOLD_DELAY);
  }

  _stopHold() {
    clearTimeout(this._holdTimer);
    this._holdTimer = null;
  }

  /** Send the pending value: exactly one service call per burst of presses. */
  async _flush() {
    clearTimeout(this._debounceTimer);
    this._debounceTimer = null;
    if (this._phase !== "pending" || this._pending === undefined) return;
    // Still holding a button: wait until it is released.
    if (this._holdTimer) {
      this._debounceTimer = setTimeout(() => this._flush(), 200);
      return;
    }

    const value = this._pending;
    const entity = this._config.entity;
    const hass = this._hass || document.querySelector("home-assistant")?.hass;
    if (!hass) return;

    // Back where we started: nothing to send.
    if (this._same(num(hass.states[entity]?.state), value)) {
      this._reset();
      this._update();
      return;
    }

    this._phase = "sending";
    this._update();
    try {
      await hass.callService(entity.split(".")[0], "set_value", { entity_id: entity, value });
    } catch (err) {
      console.error("number-stepper-card: set_value failed", err);
      this._phase = "error";
      this._pending = undefined;
      this._update();
      setTimeout(() => {
        if (this._phase === "error") {
          this._phase = "idle";
          this._update();
        }
      }, 2000);
      return;
    }
    // The user may have pressed again while the call was in flight.
    if (this._phase !== "sending" || this._pending !== value) return;
    if (this._same(num(this._hass?.states[entity]?.state), value)) {
      this._reset();
      this._update();
      return;
    }
    // Wait for the state update; give up after a while and show HA's value.
    this._confirmTimer = setTimeout(() => {
      if (this._phase === "sending") {
        this._reset();
        this._update();
      }
    }, CONFIRM_TIMEOUT);
  }

  _reset() {
    clearTimeout(this._debounceTimer);
    clearTimeout(this._confirmTimer);
    this._debounceTimer = null;
    this._confirmTimer = null;
    this._pending = undefined;
    this._phase = "idle";
  }
}

// ---------- GUI editor ----------

const LABELS = {
  entity: "Entity",
  name: "Name",
  debounce: "Send delay after last press",
  step: "Step (blank = entity's step)",
  min: "Min (blank = entity's min)",
  max: "Max (blank = entity's max)",
  decimals: "Decimals (blank = auto)",
  unit: "Unit (blank = entity's unit)",
  show_name: "Show name",
  show_unit: "Show unit",
  hold_repeat: "Repeat while holding",
  icon_decrement: "Down button icon",
  icon_increment: "Up button icon",
  tap_action: "Tap action (on the number)",
};

const HELPERS = {
  debounce: "The value is sent once, this long after you stop pressing",
};

class NumberStepperCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = { ...config };
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    if (this._form) this._form.hass = hass;
  }

  _schema() {
    const grid = (...schema) => ({ type: "grid", name: "", schema });
    const box = { number: { mode: "box", step: "any" } };
    return [
      { name: "entity", required: true, selector: { entity: { domain: SUPPORTED_DOMAINS } } },
      grid({ name: "name", selector: { text: {} } }, { name: "unit", selector: { text: {} } }),
      {
        name: "debounce",
        selector: { number: { min: 0, max: 10000, step: 100, mode: "slider", unit_of_measurement: "ms" } },
      },
      grid(
        { name: "step", selector: box },
        { name: "decimals", selector: { number: { min: 0, max: 10, mode: "box" } } },
      ),
      grid({ name: "min", selector: box }, { name: "max", selector: box }),
      grid(
        { name: "show_name", selector: { boolean: {} } },
        { name: "show_unit", selector: { boolean: {} } },
      ),
      { name: "hold_repeat", selector: { boolean: {} } },
      grid(
        { name: "icon_decrement", selector: { icon: {} } },
        { name: "icon_increment", selector: { icon: {} } },
      ),
      { name: "tap_action", selector: { ui_action: { default_action: "more-info" } } },
    ];
  }

  _render() {
    if (!this._config) return;
    if (!this._form) {
      this._form = document.createElement("ha-form");
      this._form.computeLabel = (s) => LABELS[s.name] ?? s.name;
      this._form.computeHelper = (s) => HELPERS[s.name];
      this._form.addEventListener("value-changed", (ev) => this._changed(ev));
      const note = document.createElement("p");
      note.style.cssText = "color: var(--secondary-text-color); font-size: 13px; margin: 16px 0 0;";
      note.textContent =
        "In a sections dashboard, set the card's width and height (grid columns and rows) on the Layout tab.";
      this.replaceChildren(this._form, note);
    }
    const { type, grid_options, layout_options, ...rest } = this._config;
    this._form.hass = this._hass;
    this._form.data = { ...DEFAULTS, ...rest };
    this._form.schema = this._schema();
  }

  _changed(ev) {
    ev.stopPropagation();
    const config = { ...this._config, ...ev.detail.value };
    for (const [k, v] of Object.entries(config)) {
      const isDefault = DEFAULTS[k] === v && this._config[k] === undefined;
      if (v === undefined || v === "" || v === null || (k !== "type" && isDefault)) delete config[k];
    }
    this._config = config;
    fireEvent(this, "config-changed", { config });
  }
}

if (!customElements.get("number-stepper-card")) customElements.define("number-stepper-card", NumberStepperCard);
if (!customElements.get("number-stepper-card-editor")) {
  customElements.define("number-stepper-card-editor", NumberStepperCardEditor);
}

window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === "number-stepper-card")) {
  window.customCards.push({
    type: "number-stepper-card",
    name: "Number Stepper Card",
    description: "− value + buttons for a number / input_number. Sends one set_value after you stop pressing.",
    preview: true,
    documentationURL: "https://github.com/sheaeinhorn/lovelace-number-stepper-card",
  });
}

console.info(
  `%c NUMBER-STEPPER-CARD %c v${CARD_VERSION} `,
  "color: white; background: #03a9f4; font-weight: 700;",
  "color: #03a9f4; background: white; font-weight: 700;",
);
