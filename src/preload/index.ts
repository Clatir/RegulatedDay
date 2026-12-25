// adapted from FI src/preload/index.ts @ de81f2b
/**
 * `window.rd` for every window (the main one, the icon's panel, the desktop bar, „Do Skrzynki”): the view comes from the
 * window's arguments. In the desktop bar a tooltip would be a separate Chromium window on top of every other (D229): the
 * preload removes every `title` attribute and empties the text inside `<title>` elements (SVG) through nodeValue – never removing
 * an element or a node by textContent, which would break React at its next change.
 */
import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron'
import { CH, type RdApi, type ViewKind } from '../shared/api'
import { clockShiftOf } from '../shared/clockArg'
import { shiftDate } from '../shared/shiftDate'

// ZT1: a test run's wall clock (the shift the main process has, `windowArgs`) – here and in the page, before its scripts run.
const clockShift = clockShiftOf(process.argv)
if (clockShift !== null) {
  shiftDate(clockShift)
  contextBridge.executeInMainWorld({ func: shiftDate, args: [clockShift] })
}

const viewArg = process.argv.find((a) => a.startsWith('--rd-view='))?.slice('--rd-view='.length)
const view: ViewKind = viewArg === 'bar' || viewArg === 'panel' || viewArg === 'sound' || viewArg === 'quick' ? viewArg : 'main'

function on<T>(channel: string, cb: (payload: T) => void): () => void {
  const listener = (_e: IpcRendererEvent, payload: T) => cb(payload)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

const api: RdApi = {
  view,
  appInfo: () => ipcRenderer.invoke(CH.appInfo),
  prefs: () => ipcRenderer.invoke(CH.prefs),
  setPrefs: (patch) => ipcRenderer.invoke(CH.setPrefs, patch),
  onPrefs: (cb) => on(CH.onPrefs, cb),
  autostart: () => ipcRenderer.invoke(CH.autostart),
  setAutostart: (value) => ipcRenderer.invoke(CH.setAutostart, value),
  openLogs: () => ipcRenderer.invoke(CH.openLogs),
  widget: () => ipcRenderer.invoke(CH.widget),
  onWidget: (cb) => on(CH.onWidget, cb),
  widgetAction: (action, arg) => ipcRenderer.invoke(CH.widgetAction, action, arg),
  barLayout: (layout) => ipcRenderer.send(CH.barLayout, layout),
  barDrag: (phase, why) => ipcRenderer.send(CH.barDrag, phase, why),
  barScreens: () => ipcRenderer.invoke(CH.barScreens),
  placeBar: (display, spot) => ipcRenderer.invoke(CH.placeBar, display, spot),
  panelTouch: () => ipcRenderer.send(CH.panelTouch),
  panelClose: (how) => ipcRenderer.send(CH.panelClose, how),
  barClose: (how) => ipcRenderer.send(CH.barClose, how),
  barAction: (action, arg) => ipcRenderer.invoke(CH.barAction, action, arg),
  update: () => ipcRenderer.invoke(CH.update),
  onUpdate: (cb) => on(CH.onUpdate, cb),
  updateAction: (action) => ipcRenderer.invoke(CH.updateAction, action),
  onNavigate: (cb) => on(CH.onNavigate, cb),
  showMain: (page) => ipcRenderer.send(CH.showMain, page),
  copyText: (text) => ipcRenderer.invoke(CH.copyText, text),
  onPanelTarget: (cb) => on('rd:panelTarget', cb),
  onBarGrows: (cb) => on('rd:barGrows', cb),
  onBarDragOver: (cb) => on(CH.onBarDragOver, cb),
  dataView: () => ipcRenderer.invoke(CH.dataView),
  onData: (cb) => on(CH.onData, cb),
  dayData: (date, retry) => ipcRenderer.invoke(CH.dayData, date, retry),
  dayFiles: (dates) => ipcRenderer.invoke(CH.dayFiles, dates),
  dayDatesFrom: (from) => ipcRenderer.invoke(CH.dayDatesFrom, from),
  edit: (entries) => ipcRenderer.invoke(CH.edit, entries),
  planPushed: (day, count, entry, made, line) => ipcRenderer.invoke(CH.planPushed, day, count, entry, made, line),
  morningCard: (card) => ipcRenderer.invoke(CH.morningCard, card),
  planArranged: (day, label, entry, made) => ipcRenderer.invoke(CH.planArranged, day, label, entry, made),
  logEvents: (events) => ipcRenderer.invoke(CH.logEvents, events),
  resolve: (id, choice) => ipcRenderer.invoke(CH.resolve, id, choice),
  monthEvents: (month, kinds) => ipcRenderer.invoke(CH.monthEvents, month, kinds),
  requestCounters: () => ipcRenderer.invoke(CH.requestCounters),
  historyList: () => ipcRenderer.invoke(CH.historyList),
  historyVersions: (kind, id) => ipcRenderer.invoke(CH.historyVersions, kind, id),
  historyRestore: (kind, id, file) => ipcRenderer.invoke(CH.historyRestore, kind, id, file),
  historyRemoved: () => ipcRenderer.invoke(CH.historyRemoved),
  folderDefault: () => ipcRenderer.invoke(CH.folderDefault),
  folderPick: (current) => ipcRenderer.invoke(CH.folderPick, current),
  folderProbe: (path) => ipcRenderer.invoke(CH.folderProbe, path),
  wizardFinish: (w) => ipcRenderer.invoke(CH.wizardFinish, w),
  pinFolder: () => ipcRenderer.invoke(CH.pinFolder),
  openSystemSettings: (page) => ipcRenderer.invoke(CH.openSystemSettings, page),
  openDataFolder: () => ipcRenderer.invoke(CH.openDataFolder),
  openLink: (url) => ipcRenderer.invoke(CH.openLink, url),
  setNightInstall: (on) => ipcRenderer.invoke(CH.setNightInstall, on),
  timer: (click) => ipcRenderer.invoke(CH.timer, click),
  answer: (id, answer, value) => ipcRenderer.invoke(CH.answer, id, answer, value ?? null),
  ritual: (day) => ipcRenderer.invoke(CH.ritual, day),
  ritualAnswer: (day, row, choice, value, item) => ipcRenderer.invoke(CH.ritualAnswer, day, row, choice, value ?? null, item ?? null),
  closeDay: (day, how, options) => ipcRenderer.invoke(CH.closeDay, day, how, options),
  undoClose: (day, ids) => ipcRenderer.invoke(CH.undoClose, day, ids),
  checkin: (day, answers) => ipcRenderer.invoke(CH.checkin, day, answers),
  undoCheckin: (day, ids) => ipcRenderer.invoke(CH.undoCheckin, day, ids),
  groupLog: (day, kind, ids) => ipcRenderer.invoke(CH.groupLog, day, kind, ids),
  undoGroupLog: (day, ids) => ipcRenderer.invoke(CH.undoGroupLog, day, ids),
  confirmPast: (day, ids) => ipcRenderer.invoke(CH.confirmPast, day, ids),
  undoConfirmPast: (day, ids) => ipcRenderer.invoke(CH.undoConfirmPast, day, ids),
  restStarts: (day, ids) => ipcRenderer.invoke(CH.restStarts, day, ids),
  wokeNow: (day) => ipcRenderer.invoke(CH.wokeNow, day),
  undoWokeNow: (undo) => ipcRenderer.invoke(CH.undoWokeNow, undo),
  lateWake: (day, shown) => ipcRenderer.invoke(CH.lateWake, day, shown),
  undoLateWake: (undo) => ipcRenderer.invoke(CH.undoLateWake, undo),
  pastChange: (day, act) => ipcRenderer.invoke(CH.pastChange, day, act),
  undoPastChange: (undo) => ipcRenderer.invoke(CH.undoPastChange, undo),
  undoRestStarts: (day, ids, keep) => ipcRenderer.invoke(CH.undoRestStarts, day, ids, keep),
  undoTypeChange: (day, ids) => ipcRenderer.invoke(CH.undoTypeChange, day, ids),
  applyTemplateDays: (entries, asks) => ipcRenderer.invoke(CH.applyTemplateDays, entries, asks),
  judgeTemplateUndo: (asks) => ipcRenderer.invoke(CH.judgeTemplateUndo, asks),
  undoTemplateDays: (entries, asks, kept) => ipcRenderer.invoke(CH.undoTemplateDays, entries, asks, kept),
  dayRuns: (day) => ipcRenderer.invoke(CH.dayRuns, day),
  unclosedDays: () => ipcRenderer.invoke(CH.unclosedDays),
  computerList: () => ipcRenderer.invoke(CH.computerList),
  exportCsv: (from, to) => ipcRenderer.invoke(CH.exportCsv, from, to),
  backups: () => ipcRenderer.invoke(CH.backups),
  backupContents: (path) => ipcRenderer.invoke(CH.backupContents, path),
  restoreRecords: (path, rels) => ipcRenderer.invoke(CH.restoreRecords, path, rels),
  restoreWhole: (path) => ipcRenderer.invoke(CH.restoreWhole, path),
  moveTo: (dir) => ipcRenderer.invoke(CH.moveTo, dir),
  game: () => ipcRenderer.invoke(CH.game),
  celebrated: (keys) => ipcRenderer.invoke(CH.celebrated, keys),
  sideB: () => ipcRenderer.invoke(CH.sideB),
  calibration: (o?: { felt?: boolean }) => ipcRenderer.invoke(CH.calibration, o),
  stats: (period) => ipcRenderer.invoke(CH.stats, period),
  durationHistory: () => ipcRenderer.invoke(CH.durationHistory),
  searchDays: () => ipcRenderer.invoke(CH.searchDays),
  pastBlocks: () => ipcRenderer.invoke(CH.pastBlocks),
  pastTasks: () => ipcRenderer.invoke(CH.pastTasks),
  weekView: (date) => ipcRenderer.invoke(CH.weekView, date),
  daysView: (dates, opts) => ipcRenderer.invoke(CH.daysView, dates, opts),
  monthView: (month) => ipcRenderer.invoke(CH.monthView, month),
  goals: (month) => ipcRenderer.invoke(CH.goals, month),
  setGoals: (month, patch) => ipcRenderer.invoke(CH.setGoals, month, patch),
  seen: (ids) => ipcRenderer.send(CH.seen, ids),
  onSound: (cb) => on('rd:sound', cb),
  zjazdyRead: () => ipcRenderer.invoke(CH.zjazdyRead),
  zjazdySave: (days) => ipcRenderer.invoke(CH.zjazdySave, days),
  zjazdyUndo: (undo) => ipcRenderer.invoke(CH.zjazdyUndo, undo),
  seriesCreate: (input) => ipcRenderer.invoke(CH.seriesCreate, input),
  seriesChange: (target, scope, patch) => ipcRenderer.invoke(CH.seriesChange, target, scope, patch),
  seriesRemove: (target, scope) => ipcRenderer.invoke(CH.seriesRemove, target, scope),
  seriesEnd: (seriesId, last) => ipcRenderer.invoke(CH.seriesEnd, seriesId, last),
  seriesAnswer: (date, blockId, keep) => ipcRenderer.invoke(CH.seriesAnswer, date, blockId, keep),
  seriesUndo: (undo) => ipcRenderer.invoke(CH.seriesUndo, undo),
  pathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file)
    } catch {
      return ''
    }
  },
  attachFiles: (owner, paths) => ipcRenderer.invoke(CH.attachFiles, owner, paths),
  attachPick: (owner) => ipcRenderer.invoke(CH.attachPick, owner),
  attachCommit: (ids) => ipcRenderer.invoke(CH.attachCommit, ids),
  attachCopy: (owner, ids) => ipcRenderer.invoke(CH.attachCopy, owner, ids),
  addLink: (owner, url) => ipcRenderer.invoke(CH.addLink, owner, url),
  openAttachment: (id) => ipcRenderer.invoke(CH.openAttachment, id),
  openAttachments: (ids) => ipcRenderer.invoke(CH.openAttachments, ids),
  showAttachment: (id) => ipcRenderer.invoke(CH.showAttachment, id),
  quickAdd: (title, like, asRequest) => ipcRenderer.invoke(CH.quickAdd, title, like, asRequest),
  quickAddMany: (lines, asRequest) => ipcRenderer.invoke(CH.quickAddMany, lines, asRequest),
  quickPeople: () => ipcRenderer.invoke(CH.quickPeople),
  quickUndo: (batch) => ipcRenderer.invoke(CH.quickUndo, batch),
  quickClose: () => ipcRenderer.send(CH.quickClose),
  quickGrow: (extra) => ipcRenderer.send(CH.quickGrow, extra),
  quickToday: () => ipcRenderer.invoke(CH.quickToday),
  quickCategories: () => ipcRenderer.invoke(CH.quickCategories),
  onQuickShown: (cb) => on(CH.onQuickShown, cb),
  quickShortcut: () => ipcRenderer.invoke(CH.quickShortcut),
  onQuickShortcut: (cb) => on(CH.onQuickShortcut, cb),
  barShortcuts: () => ipcRenderer.invoke(CH.barShortcuts),
  onBarShortcuts: (cb) => on(CH.onBarShortcuts, cb),
  casesRitual: (day) => ipcRenderer.invoke(CH.casesRitual, day),
  caseDays: (dates) => ipcRenderer.invoke(CH.caseDays, dates)
}

contextBridge.exposeInMainWorld('rd', api)

/** The desktop bar: no `title` anywhere, no text inside `<title>` (each would open a tooltip window on top). */
function stripTooltips(root: ParentNode): void {
  for (const el of root.querySelectorAll('[title]')) el.removeAttribute('title')
  for (const t of root.querySelectorAll('title'))
    for (const node of t.childNodes) if (node.nodeType === Node.TEXT_NODE && node.nodeValue) node.nodeValue = ''
}

const inTitle = (n: Node) => n.nodeType === Node.TEXT_NODE && n.parentNode?.nodeName.toLowerCase() === 'title'

/** An element added to the bar, with everything inside it. */
function stripElement(el: Element): void {
  if (el.hasAttribute('title')) el.removeAttribute('title')
  if (el.nodeName.toLowerCase() === 'title') for (const node of el.childNodes) if (inTitle(node) && node.nodeValue) node.nodeValue = ''
  stripTooltips(el)
}

// The window „Do Skrzynki” is on top while it is open (D385): no tooltip window over it either.
if (view === 'bar' || view === 'quick') {
  window.addEventListener('DOMContentLoaded', () => {
    stripTooltips(document)
    new MutationObserver((records) => {
      for (const r of records) {
        if (r.type === 'attributes') {
          if (r.target instanceof Element && r.target.hasAttribute('title')) r.target.removeAttribute('title')
          continue
        }
        if (r.type === 'characterData') {
          if (inTitle(r.target) && r.target.nodeValue) r.target.nodeValue = ''
          continue
        }
        for (const n of r.addedNodes) {
          if (n instanceof Element) stripElement(n)
          else if (inTitle(n) && n.nodeValue) n.nodeValue = ''
        }
      }
    }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['title'], characterData: true })
  })
}
