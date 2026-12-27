// Keep the flight model's logical codes independent of the physical keyboard.
export const actions = {
  KeyW: 'Forward', KeyS: 'Reverse',
  KeyA: 'Turn left', KeyD: 'Turn right',
  ArrowUp: 'Pitch forward', ArrowDown: 'Pitch back',
  ArrowLeft: 'Roll left', ArrowRight: 'Roll right',
  ShiftLeft: 'Lift / jog', Space: 'Descend',
  KeyE: 'Board / winch / deliver', KeyF: 'Step out / board',
  KeyQ: 'Radio', KeyT: 'Thermal vision',
  KeyM: 'Valley map', KeyV: 'Centre view',
  KeyP: '4K photo', KeyH: 'Hide instruments',
  KeyB: 'Weather', Enter: 'Skip / return',
  KeyR: 'Restart flight',
}
const names = {
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  ShiftLeft: 'Shift', Space: 'Space', Enter: 'Enter',
  Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'",
  Minus: '−', Equal: '=', BracketLeft: '[', BracketRight: ']',
}
const label = code => names[code] || code.replace(/^(Key|Digit)/, '')
const defaults = Object.keys(actions)
const byLabel = new Map(defaults.map(code => [label(code),code]))
const storage = 'kora-keys-v1'
const canonical = code => code === 'ShiftRight' ? 'ShiftLeft' : code
const valid = code => typeof code === 'string' &&
  (Object.hasOwn(names,code) || /^(?:Key[A-Z]|Digit[0-9])$/.test(code))

let mapping, reverse
function apply(codes) {
  mapping = Object.fromEntries(defaults.map((a,i) => [a,codes[i]]))
  reverse = new Map(defaults.map((a,i) => [codes[i],a]))
}
apply(defaults)
try {
  const saved = JSON.parse(localStorage.getItem(storage))
  if (saved) {
    const codes = defaults.map(a => saved[a] ?? a)
    if (codes.every(valid) && new Set(codes).size === codes.length) apply(codes)
  }
} catch {} // A private browsing session can still use custom bindings.

export function assign(action,code) {
  code = canonical(code)
  if (!Object.hasOwn(actions,action) || !valid(code)) return null
  const prior = reverse.get(code)
  if (prior && prior !== action) mapping[prior] = mapping[action]
  mapping[action] = code
  apply(defaults.map(a => mapping[a]))
  return { swapped: prior !== action && prior, saved: save() }
}
function save() {
  try {
    localStorage.setItem(storage,JSON.stringify(mapping))
    return true
  } catch { return false }
}
export function resetKeys() { apply(defaults); return save() }

// An unassigned physical key must never fall through to its old action.
export function logicalCode(code) {
  const key = canonical(code)
  return reverse.get(key) ?? (Object.hasOwn(actions,key) ? '' : key)
}
export const physicalCode = action => mapping[action] || action
export const keyLabel = action => label(mapping[action])
export function keyHint(token) {
  if (byLabel.has(token)) return keyLabel(byLabel.get(token))
  if (/^[A-Z]{2,4}$/.test(token) && Array.from(token).every(c => byLabel.has(c))) {
    const labels = Array.from(token, keyHint)
    return labels.join(labels.some(k => k.length > 1) ? ' ' : '')
  }
  return token
}
export function hints(html) {
  return html.replace(/<kbd>([^<]+)<\/kbd>/g, (_,key) => '<kbd>' + keyHint(key) + '</kbd>')
}
// Static HTML and the quick bar persist between sorties. Remember the original
// token so a second remap (including a swap) never translates a hint twice.
export function refreshHints() {
  for (const el of document.querySelectorAll('#quick kbd, #radar kbd, #receiver kbd, .skipCue kbd')) {
    el.dataset.originalKey ??= el.textContent
    el.textContent = keyHint(el.dataset.originalKey)
  }
}
