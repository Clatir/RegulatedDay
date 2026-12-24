/**
 * D1081: the actions of the palette (Ctrl K) on the block running or selected – „Skończyłem: X”, „Pauza”, „Dalej: Y”, „Zaparkuj X”, „Przenieś X na jutro”,
 * „Zatwierdź plan”, „Wstałem teraz” (D1113), „Rytuał”. Not a new way of writing: each one is the very action the same words have in the window (D1042) – the panel's
 * `finishBlock` / `pauseBlock` / `parkBlock`, the bar's „Dalej”, the menu's „Zaparkuj” and „Przenieś na dzień…” (`runBlockGroup`, its line with „Cofnij”),
 * the morning plan's `approveMorning`, the bar's „Rytuał”. Which of them stand now is counted by the rules of those places (`blockNowOf`, the engine's verdicts of
 * the menu, `useWidget`'s buttons) – a pure function of the day and what it is given; the window's own writes are the `run` of each (`ActionHandlers`).
 * Only the main window (the desktop bar takes no keys, D564); the phone's palette has none.
 */
import { blockName, type Names } from '@shared/blockName'
import type { RuleVerdict } from '@shared/engine/groupEdit'
import { fixesLeft, type MorningWrite } from '@shared/engine/morningList'
import { wokeNowHint } from '@shared/engine/wokeNow'
import { finishedLabel, nextLabel, shortTitle, WOKE_NOW_LABEL, type WidgetView } from '@shared/widget'
import type { SearchRecord } from '@shared/search'
import { PAUSE_LABEL } from '../plan/groupMenu'
import { judgeBlocks, runBlockGroup } from '../plan/groupRun'
import { approveMorning, type MorningQueue } from '../today/morningApprove'
import { blockNowOf, finishBlock, nextBlock, parkBlock, pauseBlock, type BlockNow } from '../today/blockNow'
import { moveShortcuts } from '../today/MoveDialogs'
import { sayWokeNow } from '../today/morningChange'
import { wokeNowOf } from '../today/WokeNow'
import type { DayModel } from '../../store/day'
import { openRitual } from '../../store/ui'

/** One action of the palette: its row and what Enter does. */
export interface PaletteAction {
  record: SearchRecord
  run: () => void
}

/** What the actions write – the window's own functions; tests give their own. */
export interface ActionHandlers {
  finish: (id: string) => unknown
  pause: (id: string) => unknown
  next: () => unknown
  /** A block running – the panel's „Zaparkuj” (the bar's action, its line in the bar). */
  parkRunning: (id: string) => unknown
  /** A block not running – the menu's „Zaparkuj” (the day's own line with „Cofnij”). */
  parkOpen: (date: string, id: string) => unknown
  /** The menu's „Przenieś na dzień…” – to `to`. */
  move: (date: string, id: string, to: string) => unknown
  /** „Wstałem teraz” beside „pobudka” of today (D1113). */
  wokeNow: (date: string) => unknown
  approve: (m: MorningApproval) => unknown
  ritual: () => unknown
}

export const WINDOW_HANDLERS: ActionHandlers = {
  finish: finishBlock,
  pause: pauseBlock,
  next: nextBlock,
  parkRunning: parkBlock,
  parkOpen: (date, id) => runBlockGroup('today', [id], { kind: 'park' }, { date }),
  move: (date, id, to) => runBlockGroup('today', [id], { kind: 'moveTo', date: to }, { date }),
  wokeNow: sayWokeNow,
  approve: (m) => approveMorning(m.model, m.names, m.write, m.queue),
  ritual: openRitual
}

/** The plan's „Zatwierdź” as the palette knows it (D1108): the day of today, what the button writes with the answers chosen on the card, the sprawy ticked there. */
export interface MorningApproval {
  model: DayModel
  names: Names
  write: MorningWrite
  queue: MorningQueue | null
  /** The boundary to approve or answers to write (`approveShown`). */
  shown: boolean
}

export interface ActionsInput {
  today: string
  /** Today's day (null – not read). */
  model: DayModel | null
  /** The day of the one block selected on the axis (D527; two or more selected – none, the actions are of one block) with its model; null – none. */
  selected: { date: string; id: string; model: DayModel | null } | null
  names: Names
  /** The bar's view – „Dalej: <nazwa>” and „Rytuał” stand when the bar has them. */
  view: WidgetView | null
  morning: MorningApproval | null
  on?: ActionHandlers
}

/** The block's words as the panel says them: its name, a block begun outside the plan – what the bar shows. */
const NAME_CHARS = 40

const row = (id: string, title: string, o: Partial<SearchRecord> = {}): SearchRecord => ({ kind: 'action', id, title, ...o })

/** A rule of the menu takes the block (the engine's verdict of the very block). */
const takes = (v: RuleVerdict | undefined): boolean => v != null && v.take > 0

/** The actions standing now, in the order of the palette: what runs, what comes next, what is done with a block, the plan, the wake, the ritual. */
export function paletteActions(i: ActionsInput): PaletteAction[] {
  const on = i.on ?? WINDOW_HANDLERS
  const out: PaletteAction[] = []
  const add = (record: SearchRecord, run: () => void) => out.push({ record, run })
  const now: BlockNow | null = i.model ? blockNowOf(i.model, i.today) : null
  const todayPlan = i.model?.ctx.plan ?? []
  const front = now?.front ?? null
  const bar = i.view && !i.view.hidden ? i.view : null
  /** A block of today by its name: the plan's, the front one begun outside the plan – the bar's. */
  const nameOfToday = (id: string): string | null => {
    const b = todayPlan.find((x) => x.id === id)
    if (b) return shortTitle(blockName(b, i.names), NAME_CHARS)
    return id === front && i.view?.block?.name ? shortTitle(i.view.block.name, NAME_CHARS) : null
  }
  // The block selected on today's axis (a running one – the panel's rules) and the one running in front.
  const sel = i.selected
  const selToday = sel && sel.date === i.today ? sel.id : null
  const selRunning = selToday != null && now != null && (now.front === selToday || now.behind.has(selToday)) ? selToday : null

  // „Skończyłem: X” (D666, D675): the selected block when it runs (in front or behind – the menu's rule), and the one in front; the panel's button is the front's only.
  for (const id of new Set([selRunning, front].filter((x): x is string => x != null))) {
    add(row(`finish:${id}`, finishedLabel(nameOfToday(id)), { keys: 'zakończ koniec gotowe' }), () => void on.finish(id))
  }
  // „Pauza” (D714) of the block in front – `pausableFront`; the words are the panel's, the block is the hint.
  if (now?.pausable != null) {
    const id = now.pausable
    add(row(`pause:${id}`, PAUSE_LABEL, { ...(nameOfToday(id) ? { hint: nameOfToday(id)! } : {}), keys: 'wstrzymaj' }), () => void on.pause(id))
  }
  // „Dalej: Y” (D564 P20): the bar's own button – only while the bar shows it, and it names what it begins.
  if (bar && bar.buttons.next && bar.buttons.nextName) add(row('next', nextLabel(bar.buttons.nextName), { keys: 'następny' }), () => void on.next())

  // „Zaparkuj X”: the selected block first (the panel's rule for a running one, the menu's verdict for another), else the block in front (`pausableFront`).
  const parkName = (id: string, model: DayModel | null): string | null => {
    const b = model?.ctx.plan.find((x) => x.id === id)
    return b ? shortTitle(blockName(b, i.names), NAME_CHARS) : null
  }
  if (sel && sel.model && selToday != null && now?.parkable.has(selToday)) {
    const id = selToday
    add(row(`park:${id}`, `Zaparkuj ${parkName(id, sel.model) ?? ''}`.trim(), { keys: 'odłóż' }), () => void on.parkRunning(id))
  } else if (sel && sel.model && sel.model.ctx.plan.some((b) => b.id === sel.id) && takes(judgeBlocks(sel.model, [sel.id], i.today).park)) {
    add(row(`park:${sel.id}`, `Zaparkuj ${parkName(sel.id, sel.model) ?? ''}`.trim(), { keys: 'odłóż' }), () => void on.parkOpen(sel.date, sel.id))
  } else if (now?.pausable != null) {
    const id = now.pausable
    add(row(`park:${id}`, `Zaparkuj ${nameOfToday(id) ?? ''}`.trim(), { keys: 'odłóż' }), () => void on.parkRunning(id))
  }

  // „Przenieś X na jutro”: the selected block, by the menu's rule of a new place; „jutro” is the menu's first shortcut (counted from today – a day shown that is tomorrow has none).
  if (sel && sel.model && sel.model.ctx.plan.some((b) => b.id === sel.id)) {
    const tomorrow = moveShortcuts(sel.date, i.today)[0]
    if (tomorrow && !tomorrow.disabled && takes(judgeBlocks(sel.model, [sel.id], i.today).place)) {
      add(row(`move:${sel.id}`, `Przenieś ${parkName(sel.id, sel.model) ?? 'blok'} na jutro`, { keys: 'przesuń następny dzień' }), () => void on.move(sel.date, sel.id, tomorrow.date))
    }
  }

  // „Zatwierdź plan” (D1108): the button of the morning's list – its words beforehand („Zapisze: …”) are the hint, with the fixes of the week it does not take (D1129).
  const m = i.morning
  const left = m && fixesLeft(m.write)
  const hint = m && [m.write.words.length && `zapisze: ${m.write.words.join(', ')}`, left && `bez odpowiedzi zostaje: ${left}`].filter(Boolean).join(' · ')
  if (m?.shown) add(row('approve', 'Zatwierdź plan', { ...(hint ? { hint } : {}), keys: 'poranny granica' }), () => void on.approve(m))
  // „Wstałem teraz” (D1113): while the button stands beside „pobudka” – the engine's own rule, what it would do is the hint.
  const woke = i.model ? wokeNowOf(i.model) : null
  if (woke) add(row('wokeNow', WOKE_NOW_LABEL, { hint: wokeNowHint(woke), keys: 'pobudka później zaspałem' }), () => void on.wokeNow(i.today))
  // „Rytuał”: the bar's button (the ritual is due and not closed); it is the static command's place – the palette leaves that one out while this stands.
  if (bar?.ritual) add(row('ritual', 'Rytuał', { hint: 'rytuał dzisiejszego dnia', keys: 'wieczór podsumowanie' }), () => void on.ritual())
  return out
}

