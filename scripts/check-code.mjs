#!/usr/bin/env node
/**
 * Checks of the code that a type checker cannot do (spec „Widget”, „Powiadomienia i dźwięki”, T381):
 * - the built `out/main/start.js` requires nothing but electron, Node's modules and index.js (run after the build);
 * - the desktop bar's window is changed only by showInactive, hide, setBounds and setContentProtection – never focus,
 *   blur, setFocusable, moveTop, moveAbove, show, restore, setAlwaysOnTop or setParentWindow;
 * - the bar's components have no title attribute (also no <title> in SVG), no <select>, no date or colour field and no
 *   alert / confirm / prompt – each would be a separate window of Chromium on top of every other;
 * - no window uses Notification (only the main process does, through notify.ts);
 * - the helper's commands that answer only a request (with an id) are never sent without one – their answer would be
 *   lost (`helper.send('toastSetting')` read Windows' setting and said nothing);
 * - the window „Do Skrzynki” (D385, D564 P15) comes over the other windows only on your shortcut or your click of „+ Do Skrzynki”
 *   on the desktop bar: show, focus (also of its contents) and „on top” only in its private `raise`, `raise` only from the
 *   callback of the global shortcut it registers and as the one direct statement of `openFromBar`, never shown nor on top by
 *   the options it is made with, and its window never under another name (`checkQuickWindow`);
 * - `openFromBar` only from the widget's dependency `openQuick` in `index.ts`, `openQuick` – declared, given and called once
 *   (in `widget.ts`, only for the desktop bar's own click), never read anywhere else in the main process (`checkQuickOpeners`).
 * - the code the phone runs too (`vite.mobile.config.mts`: `safari16` – the phone bundles `src/renderer`, `src/shared` and parts of
 *   `src/main`, so all of `src`) has no regular expression WebKit of iOS 16.0 cannot read – a lookbehind (16.4) or the flag `v` (17):
 *   the whole module throws a SyntaxError and the phone's app is a white screen (`checkPhoneSyntax`).
 * - no two files of `src`, `tests` or `scripts` in one folder have names that differ only in letter case, extension aside
 *   (`TileFit.tsx` and `tileFit.ts`): Windows and macOS do not tell them apart, so an import without extension finds the
 *   other file there – Linux builds, the Windows and iPhone builds fail (`checkCaseClash`, T5533).
 * `--self-test` proves each check catches its case.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const rel = (p) => relative(root, p).replace(/\\/g, '/')

function files(dir, ext) {
  if (!existsSync(dir)) return []
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? files(p, ext) : ext.some((e) => n.endsWith(e)) ? [p] : []
  })
}

/** The bundle of start: its requires. */
export function checkStart(text) {
  const problems = []
  // Rolldown (Vite 8) calls an imported function indirectly – `(0, node_path.join)(…)`: read it as `node_path.join(…)` (T6312).
  const plain = text.replace(/\(0,\s*([\w$]+(?:\.[\w$]+)*)\)/g, '$1')
  for (const m of plain.matchAll(/require\(([^)]*)\)/g)) {
    const arg = m[1].trim()
    const lit = /^["']([^"']+)["']$/.exec(arg)
    if (lit) {
      if (!/^(electron|node:[a-z_/]+)$/.test(lit[1])) problems.push(`start.js wymaga „${lit[1]}” – start może importować tylko electron i moduły Node`)
    } else if (!/join\(__dirname,\s*["']index\.js["']$/.test(arg)) problems.push(`start.js: nieoczekiwane require(${arg})`)
  }
  return problems
}

const BAR_ALLOWED = new Set(['showInactive', 'hide', 'setBounds', 'setContentProtection', 'getNativeWindowHandle', 'isDestroyed', 'on', 'once', 'webContents'])

/** The desktop bar's file: what it calls on its window. */
export function checkBarWindow(text) {
  const problems = []
  for (const m of text.matchAll(/this\.win\.(\w+)/g)) {
    if (BAR_ALLOWED.has(m[1])) continue
    // D291: „Zawsze na wierzchu” only as your choice, once, from apply's `change.onTop`.
    if (m[1] === 'setAlwaysOnTop') continue
    problems.push(`pasek pulpitu: this.win.${m[1]} – dozwolone tylko showInactive, hide, setBounds, setContentProtection (i setAlwaysOnTop z wyboru, D291)`)
  }
  const top = [...text.matchAll(/this\.win\.setAlwaysOnTop\(([^)]*)\)/g)]
  if (top.length > 1 || top.some((m) => !/^change\.onTop\b/.test(m[1].trim()))) problems.push('pasek pulpitu: setAlwaysOnTop tylko raz, z wyborem „Zawsze na wierzchu” (change.onTop)')
  return problems
}

/** The body of a method (`private raise(): void {` … its closing brace), or null. */
function methodBody(text, head) {
  const at = text.indexOf(head)
  if (at < 0) return null
  const open = text.indexOf('{', at + head.length - 1)
  let depth = 0
  for (let i = open; i < text.length; i++) {
    if (text[i] === '{') depth++
    else if (text[i] === '}' && --depth === 0) return { from: open, to: i + 1 }
  }
  return null
}

/** What raises a window over the others (or activates it): only `setAlwaysOnTop(false)` is no raise. */
const RAISES = /this\.win\.(?:show|showInactive|focus|moveTop|moveAbove|restore|maximize|setFullScreen|setParentWindow)\(|this\.win\.setAlwaysOnTop\((?!\s*false\s*\))|this\.win\.webContents\.focus\(/g

/**
 * The window „Do Skrzynki” (D385, D564 P15): on top only by the shortcut or the desktop bar's „+ Do Skrzynki” – `raise` private,
 * alone raising, called once by the shortcut's callback and at most once by `openFromBar`, nowhere else.
 */
export function checkQuickWindow(text) {
  const code = text.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '')
  const problems = []
  const body = methodBody(code, 'private raise(how: string): void {')
  if (!body) return ['okienko „Do Skrzynki”: brak prywatnej metody raise(how) – jedynej drogi na wierzch']
  for (const m of code.matchAll(RAISES)) if (m.index < body.from || m.index >= body.to) problems.push(`okienko „Do Skrzynki”: ${m[0]} poza raise() – na wierzch wychodzi tylko na skrót (D385)`)
  // Shown or on top from its making: before any shortcut (the options of `new BrowserWindow`).
  for (const m of code.matchAll(/new BrowserWindow\(\s*\{([\s\S]*?)\}\s*\)/g)) {
    const opts = m[1].replace(/webPreferences:\s*\{[\s\S]*?\}/g, '')
    if (/\bshow:(?!\s*false\b)/.test(opts)) problems.push('okienko „Do Skrzynki”: show w opcjach okna inne niż false – pokazane bez skrótu')
    if (/\balwaysOnTop:(?!\s*false\b)/.test(opts)) problems.push('okienko „Do Skrzynki”: alwaysOnTop w opcjach okna – na wierzchu bez skrótu')
  }
  // The window under another name would escape every check above.
  if (/=\s*this\.win\s*(?:[;,)\n]|$)|\{[^}]*\bwin\b[^}]*\}\s*=\s*this\b/m.test(code)) problems.push('okienko „Do Skrzynki”: this.win pod inną nazwą – zmiany okna tylko przez this.win')
  const calls = [...code.matchAll(/this\.raise\(/g)].length
  const byShortcut = [...code.matchAll(/\.register\([^,()]+,\s*\(\)\s*=>\s*this\.raise\('[^']*'\)\s*\)/g)].length
  // „+ Do Skrzynki” of the desktop bar (D564 P15): `openFromBar` is one direct `this.raise('…')` – no callback, no condition –
  // and the window never calls it itself.
  const bar = methodBody(code, 'openFromBar(): void {')
  const byBar = bar ? [...code.slice(bar.from, bar.to).matchAll(/this\.raise\(/g)].length : 0
  if (bar && !/^\{\s*this\.raise\('[^']*'\);?\s*\}$/.test(code.slice(bar.from, bar.to))) problems.push("okienko „Do Skrzynki”: openFromBar() to tylko jedno wprost this.raise('…') – bez warunku, setTimeout ani wywołania zwrotnego")
  if (/this\.openFromBar\(/.test(code)) problems.push('okienko „Do Skrzynki”: openFromBar() wołane w samym okienku – woła je tylko proces główny na kliknięcie paska')
  if (byShortcut !== 1 || byBar > 1 || calls !== byShortcut + byBar) problems.push('okienko „Do Skrzynki”: raise() wołane gdzie indziej niż w wywołaniu skrótu globalnego (register) i raz w openFromBar()')
  return problems
}

/** Where the dependency `openQuick` may stand (each once): declared and called in `widget.ts`, given in `index.ts`. */
const OPEN_QUICK_ALLOWED = {
  'src/main/widget.ts': [/\bopenQuick\?:\s*\(\)\s*=>\s*void\b/g, /if \(from === 'bar'\) this\.d\.openQuick\?\.\(\)/g],
  'src/main/index.ts': [/\bopenQuick:\s*\(\)\s*=>\s*quick\?\.openFromBar\(\)/g]
}

/**
 * Who brings the window „Do Skrzynki” up besides its shortcut (D564 P15): `openFromBar` only from the widget's dependency
 * `openQuick` in `index.ts`; `openQuick` itself only where `OPEN_QUICK_ALLOWED` says – once each: its declaration and its
 * one call for the desktop bar's own click (`from === 'bar'`) in `widget.ts`, the dependency given in `index.ts`; every
 * other mention (a call, a bare reference passed on or read) in any file of the main process is a problem.
 * `sources`: the main process's files (path → code without comments), `quickWindow.ts` aside.
 */
export function checkQuickOpeners(sources) {
  const problems = []
  for (const path of Object.keys(OPEN_QUICK_ALLOWED)) if (!(path in sources)) problems.push(`${path}: brak pliku – sprawdzenie, kto otwiera okienko „Do Skrzynki”, nie ma czego sprawdzić`)
  for (const [path, code] of Object.entries(sources)) {
    const calls = [...code.matchAll(/\.openFromBar\(/g)].length
    const allowed = path === 'src/main/index.ts' ? [...code.matchAll(/\bopenQuick:\s*\(\)\s*=>\s*quick\?\.openFromBar\(\)/g)].length : 0
    if (calls !== allowed || allowed > 1) problems.push(`${path}: openFromBar() poza zależnością openQuick paska (index.ts) – okienko „Do Skrzynki” wychodzi tylko na skrót albo „+ Do Skrzynki” paska pulpitu`)
    const rules = OPEN_QUICK_ALLOWED[path] ?? []
    const counts = rules.map((re) => [...code.matchAll(re)].length)
    const mentions = [...code.matchAll(/\bopenQuick\b/g)].length
    if (counts.some((n) => n !== 1) || mentions !== counts.reduce((a, n) => a + n, 0))
      problems.push(`${path}: openQuick poza jego deklaracją, jednym wywołaniem pod if (from === 'bar') (widget.ts) i zależnością (index.ts) – okienko tylko na kliknięcie paska pulpitu`)
  }
  return problems
}

/** The bar's components: nothing that opens a window of its own. */
export function checkBarComponent(text) {
  const problems = []
  const rules = [
    [/\stitle=\{|\stitle="/, 'atrybut title (podpowiedź to osobne okno)'],
    [/<title[\s>]/, 'element <title> (podpowiedź SVG)'],
    [/<select[\s>]/, 'lista rozwijana <select>'],
    [/type=["'](date|time|datetime-local|month|week|color)["']/, 'systemowy wybór daty albo koloru'],
    [/\b(alert|confirm|prompt)\s*\(/, 'okno dialogowe alert / confirm / prompt'],
    [/onContextMenu/, 'menu kontekstowe']
  ]
  for (const [re, what] of rules) if (re.test(text)) problems.push(what)
  return problems
}

/** A window's code: no notifications of its own. */
export function checkRenderer(text) {
  return /\bNotification\b/.test(text) ? ['powiadomienie w oknie – powiadomienia pokazuje tylko proces główny (notify.ts)'] : []
}

/** The helper's commands whose only result is their answer (helper/src/Helper/HelperMain.cs). */
const ANSWER_ONLY = ['notificationState', 'toastSetting', 'session.start', 'oneDrive', 'attributes', 'powerState', 'installLocation', 'selftest']

/** The main process's code: an answer-only command goes by request(), never by send(). */
export function checkHelperCalls(text) {
  const problems = []
  for (const m of text.matchAll(/\.send\(\s*['"]([\w.]+)['"]/g)) if (ANSWER_ONLY.includes(m[1])) problems.push(`pomocnik: send('${m[1]}') – ta komenda odpowiada tylko na request() (z id), odpowiedź by przepadła`)
  return problems
}

/**
 * A regular expression with the flag `v`: a literal `/…/v` after what may start an expression (not a closing tag of JSX – `</div>`), or
 * `RegExp(…, '…v…')` – its flags the last argument, on one line. Comments do not count. A text that looks like one after what may start an
 * expression (`<p>a: /b/v</p>`, `':/x/v'`) is caught too (the heuristic does not tell texts) – cut it (`/b/{'v'}`, `'/x/' + 'v'`).
 */
const FLAG_V =
  /(?:^|[=(,:!&|?{;[)+<]|=>|\b(?:return|typeof|case))\s*\/(?![*/>])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/[dgimsuy]*v[dgimsuy]*(?![\w$>])|RegExp\([^;\n]*,\s*(['"`])[dgimsuy]*v[dgimsuy]*\1\s*\)/m

/** The code without its comments (`//` after a colon is an address – `https://`, kept). */
const uncommented = (text) => text.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:\\])\/\/.*$/gm, '$1')

/** Code the phone runs too: no lookbehind (comments too – the simplest rule) and no flag `v` (iOS 16.0 – a SyntaxError, a white screen). */
export function checkPhoneSyntax(text) {
  const problems = []
  if (/\(\?<[=!]/.test(text)) problems.push('wyrażenie regularne z lookbehind – iOS 16.0–16.3 go nie zna (telefon: SyntaxError, biały ekran)')
  if (FLAG_V.test(uncommented(text)))
    problems.push("wyrażenie regularne z flagą v – iOS przed 17 jej nie zna (telefon: SyntaxError, biały ekran); jeśli to tekst, nie wyrażenie – rozdziel go (`/b/{'v'}`, `'/x/' + 'v'`)")
  return problems
}

/** Paths (relative, with `/`) whose folder and name without extension are the same ignoring letter case. */
export function checkCaseClash(paths) {
  const seen = new Map()
  const problems = []
  for (const p of paths) {
    const key = p.replace(/\.[^./]+$/, '').toLowerCase()
    const other = seen.get(key)
    if (other !== undefined && other !== p)
      problems.push(`${other} i ${p} różnią się tylko wielkością liter – na Windows i macOS import bez rozszerzenia trafia w zły plik`)
    else seen.set(key, p)
  }
  return problems
}

function run() {
  const problems = []
  const startJs = join(root, 'out', 'main', 'start.js')
  if (existsSync(startJs)) problems.push(...checkStart(readFileSync(startJs, 'utf8')).map((p) => `out/main/start.js: ${p}`))
  else console.log('out/main/start.js nie istnieje (przed buildem) – sprawdzenie startu pominięte')
  const barFile = join(root, 'src', 'main', 'windows', 'desktopBar.ts')
  problems.push(...checkBarWindow(readFileSync(barFile, 'utf8')).map((p) => `${rel(barFile)}: ${p}`))
  const quickFile = join(root, 'src', 'main', 'windows', 'quickWindow.ts')
  problems.push(...checkQuickWindow(readFileSync(quickFile, 'utf8')).map((p) => `${rel(quickFile)}: ${p}`))
  for (const f of files(join(root, 'src', 'renderer', 'widget'), ['.tsx', '.ts'])) problems.push(...checkBarComponent(readFileSync(f, 'utf8')).map((p) => `${rel(f)}: ${p}`))
  for (const f of files(join(root, 'src', 'renderer'), ['.tsx', '.ts'])) problems.push(...checkRenderer(readFileSync(f, 'utf8')).map((p) => `${rel(f)}: ${p}`))
  for (const f of files(join(root, 'src'), ['.tsx', '.ts', '.mts', '.mjs', '.js'])) problems.push(...checkPhoneSyntax(readFileSync(f, 'utf8')).map((p) => `${rel(f)}: ${p}`))
  const sources = ['src', 'tests', 'scripts'].flatMap((d) => files(join(root, d), ['.tsx', '.ts', '.mts', '.mjs', '.js', '.cjs'])).map(rel)
  problems.push(...checkCaseClash(sources))
  const openers = {}
  for (const f of files(join(root, 'src', 'main'), ['.ts'])) {
    const code = readFileSync(f, 'utf8').replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '')
    if (f !== quickFile) openers[rel(f)] = code
    problems.push(...checkHelperCalls(code).map((p) => `${rel(f)}: ${p}`))
    if (rel(f) === 'src/main/notify.ts') continue
    if (/\bNotification\b/.test(code)) problems.push(`${rel(f)}: Notification poza notify.ts`)
  }
  problems.push(...checkQuickOpeners(openers))
  if (problems.length) {
    console.error(problems.join('\n'))
    process.exit(1)
  }
  console.log('check-code: ok')
}

/** A window „Do Skrzynki” as it must be (the self-test changes it one way at a time). */
const QUICK_OK = `class Q {
  constructor() { this.win = new BrowserWindow({ show: false, frame: false, webPreferences: { preload } }) }
  setShortcut(key) { ok = this.shortcuts.register(key, () => this.raise('skrótem')) }
  openFromBar(): void { this.raise('paskiem') }
  private raise(how: string): void { if (x) { y() } this.win.setAlwaysOnTop(true, 'floating'); this.win.show(); this.win.focus() }
  close(): void { this.win.setAlwaysOnTop(false); this.win.hide() }
}`

/** Who brings the window „Do Skrzynki” up, as it must be (the self-test changes it one way at a time). */
const OPENERS_OK = {
  'src/main/index.ts': 'const widget = new WidgetEngine({ openQuick: () => quick?.openFromBar() })',
  'src/main/widget.ts': "interface WidgetDeps { openQuick?: () => void } if (action === 'quickOpen') { if (from === 'bar') this.d.openQuick?.(); return }"
}

/** Each check catches what it is for (the test bar with one title must be caught). */
function selfTest() {
  const cases = [
    [checkStart('const x = require("./chunks/shared.js")').length === 1, 'start: chunk'],
    [checkStart('require("electron");require("node:fs");require(node_path.join(__dirname, "index.js"))').length === 0, 'start: ok'],
    [checkStart('require("electron");require((0, node_path.join)(__dirname, "index.js"))').length === 0, 'start: ok (Rolldown)'],
    [checkStart('require((0, node_path.join)(__dirname, "chunks/x.js"))').length === 1, 'start: chunk (Rolldown)'],
    [checkBarWindow('this.win.focus()').length === 1, 'pasek: focus'],
    [checkBarWindow('this.win.showInactive(); this.win.setBounds(b)').length === 0, 'pasek: ok'],
    [checkBarWindow('this.win.setAlwaysOnTop(true)').length === 1, 'pasek: setAlwaysOnTop bez wyboru'],
    [checkBarWindow("this.win.setAlwaysOnTop(change.onTop, 'floating')").length === 0, 'pasek: setAlwaysOnTop z wyboru'],
    [checkBarComponent('<button title="x">').length === 1, 'title'],
    [checkBarComponent('<svg><title>x</title></svg>').length === 1, '<title>'],
    [checkBarComponent('<select>').length === 1, 'select'],
    [checkBarComponent('<input type="color" />').length === 1, 'color'],
    [checkBarComponent('if (confirm("x"))').length === 1, 'confirm'],
    [checkRenderer('new Notification("x")').length === 1, 'Notification'],
    [checkPhoneSyntax('const PATH = /(?<![a-z])C:/u').length === 1, 'telefon: lookbehind (?<!'],
    [checkPhoneSyntax("const x = new RegExp('(?<=a)b')").length === 1, 'telefon: lookbehind (?<= w RegExp'],
    [checkPhoneSyntax('const SET = /[\\p{L}--[a-z]]/v').length === 1, 'telefon: flaga v'],
    [checkPhoneSyntax('if (/[a-z]/gv.test(s)) x()').length === 1, 'telefon: flaga v z g'],
    [checkPhoneSyntax("new RegExp(src, 'gv')").length === 1, 'telefon: flaga v w RegExp'],
    [checkPhoneSyntax("const A = /(?<name>x)\\k<name>/u; const B = /a\\/v/g; const n = a / b / v; const u = 'x/y/v'").length === 0, 'telefon: ok (grupa nazwana, dzielenie, ukośnik w tekście)'],
    [checkPhoneSyntax('{x ? <A onClick={() => f()} /> : <div className="p">Czytam</div>}').length === 0, 'telefon: ok (JSX – znacznik zamykający)'],
    [checkPhoneSyntax('const f = (s) => /[a-z]/v.test(s)').length === 1, 'telefon: flaga v po =>'],
    [checkPhoneSyntax('if (ok) /[a-z]/v.test(s)').length === 1, 'telefon: flaga v po )'],
    [checkPhoneSyntax("const s = 'x' + /[a-z]/v.source").length === 1, 'telefon: flaga v po +'],
    [checkPhoneSyntax('if (n < /[a-z]/v.lastIndex) x()').length === 1, 'telefon: flaga v po <'],
    [checkPhoneSyntax('const t = typeof /[a-z]/v').length === 1, 'telefon: flaga v po typeof'],
    [checkPhoneSyntax('switch (s) { case /[a-z]/v.source: x() }').length === 1, 'telefon: flaga v po case'],
    [checkPhoneSyntax('const re = new RegExp(`(${a})|(b)`, \'v\')').length === 1, 'telefon: flaga v w RegExp z nawiasami w pierwszym argumencie'],
    [checkPhoneSyntax("const u = 'https://x.pl'; const re = /[a-z]/v").length === 1, 'telefon: flaga v za adresem (:// to nie komentarz)'],
    [checkPhoneSyntax('// see: /usr/v\n/* a: /b/v */ const x = 1').length === 0, 'telefon: ok (komentarze)'],
    [checkCaseClash(['src/a/TileFit.tsx', 'src/a/tileFit.ts']).length === 1, 'pliki: nazwy różne tylko wielkością liter'],
    [checkCaseClash(['src/a/TileFit.tsx', 'src/a/tileFitRules.ts', 'src/b/tileFit.ts']).length === 0, 'pliki: ok (inna nazwa, inny folder)'],
    [checkHelperCalls("helper?.send('toastSetting')").length === 1, 'pomocnik: send bez id'],
    [checkHelperCalls("helper?.send('bar.watch', { hwnd }); void helper.request('toastSetting')").length === 0, 'pomocnik: ok'],
    [checkQuickWindow(QUICK_OK).length === 0, 'okienko: ok'],
    [checkQuickWindow(QUICK_OK.replace('close(): void {', 'close(): void { this.win.show()')).length === 1, 'okienko: show poza raise'],
    [checkQuickWindow(QUICK_OK.replace('close(): void {', 'close(): void { this.win.setAlwaysOnTop(true)')).length === 1, 'okienko: na wierzchu poza raise'],
    [checkQuickWindow(QUICK_OK.replace('close(): void {', 'close(): void { this.raise()')).length === 1, 'okienko: raise bez skrótu'],
    [checkQuickWindow(QUICK_OK.replace("openFromBar(): void { this.raise('paskiem') }", '')).length === 0, 'okienko: bez openFromBar też ok'],
    [checkQuickWindow(QUICK_OK.replace("openFromBar(): void { this.raise('paskiem') }", "openFromBar(): void { this.raise('a'); this.raise('b') }")).length >= 1, 'okienko: raise dwa razy w openFromBar'],
    [checkQuickWindow(QUICK_OK.replace("this.raise('skrótem')", 'other()')).length === 1, 'okienko: raise bez skrótu, tylko z paska'],
    [checkQuickWindow(QUICK_OK.replace("openFromBar(): void { this.raise('paskiem') }", "openFromBar(): void { setTimeout(() => this.raise('paskiem'), 0) }")).length === 1, 'okienko: raise w openFromBar nie wprost (setTimeout)'],
    [checkQuickWindow(QUICK_OK.replace("openFromBar(): void { this.raise('paskiem') }", "openFromBar(): void { if (x) this.raise('paskiem') }")).length === 1, 'okienko: raise w openFromBar pod warunkiem'],
    [checkQuickWindow(QUICK_OK.replace('close(): void {', 'close(): void { this.openFromBar()')).length === 1, 'okienko: openFromBar wołane w okienku'],
    [checkQuickOpeners(OPENERS_OK).length === 0, 'otwierający okienko: ok'],
    [checkQuickOpeners({ ...OPENERS_OK, 'src/main/index.ts': OPENERS_OK['src/main/index.ts'] + ' quick?.openFromBar()' }).length === 1, 'otwierający okienko: openFromBar poza openQuick'],
    [checkQuickOpeners({ ...OPENERS_OK, 'src/main/other.ts': 'quick.openFromBar()' }).length === 1, 'otwierający okienko: openFromBar w innym pliku'],
    [checkQuickOpeners({ ...OPENERS_OK, 'src/main/widget.ts': "if (action === 'quickOpen') { this.d.openQuick?.(); return }" }).length === 1, 'otwierający okienko: openQuick bez warunku paska'],
    [checkQuickOpeners({ ...OPENERS_OK, 'src/main/widget.ts': OPENERS_OK['src/main/widget.ts'] + ' this.d.openQuick?.()' }).length === 1, 'otwierający okienko: openQuick drugi raz'],
    [checkQuickOpeners({ ...OPENERS_OK, 'src/main/widget.ts': OPENERS_OK['src/main/widget.ts'] + ' const open = this.d.openQuick' }).length === 1, 'otwierający okienko: openQuick goła referencja'],
    [checkQuickOpeners({ ...OPENERS_OK, 'src/main/other.ts': 'deps.openQuick()' }).length === 1, 'otwierający okienko: openQuick w innym pliku'],
    [checkQuickOpeners({ 'src/main/index.ts': OPENERS_OK['src/main/index.ts'] }).length === 1, 'otwierający okienko: brak widget.ts'],
    [checkQuickOpeners({ ...OPENERS_OK, 'src/main/index.ts': OPENERS_OK['src/main/index.ts'] + ' const q = deps.openQuick' }).length === 1, 'otwierający okienko: openQuick czytane w index.ts'],
    [checkQuickWindow(QUICK_OK.replace('private raise(', 'raise(')).length === 1, 'okienko: raise nie prywatne'],
    [checkQuickWindow(QUICK_OK.replace('show: false', 'show: true')).length === 1, 'okienko: pokazane od razu (show: true)'],
    [checkQuickWindow(QUICK_OK.replace('frame: false', 'frame: false, alwaysOnTop: true')).length === 1, 'okienko: na wierzchu od razu (alwaysOnTop: true)'],
    [checkQuickWindow(QUICK_OK.replace('close(): void {', 'close(): void { this.win.webContents.focus()')).length === 1, 'okienko: webContents.focus poza raise'],
    [checkQuickWindow(QUICK_OK.replace('close(): void {', 'close(): void { const w = this.win; w.show()')).length >= 1, 'okienko: this.win pod inną nazwą'],
    [checkQuickWindow(QUICK_OK.replace('close(): void {', 'close(): void { const { win } = this; win.show()')).length >= 1, 'okienko: win wyjęte z this']
  ]
  const failed = cases.filter(([ok]) => !ok).map(([, name]) => name)
  if (failed.length) {
    console.error(`check-code --self-test: nie wykrywa: ${failed.join(', ')}`)
    process.exit(1)
  }
  console.log('check-code --self-test: ok')
}

if (process.argv.includes('--self-test')) selfTest()
else run()
