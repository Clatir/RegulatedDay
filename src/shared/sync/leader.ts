/**
 * The leading computer (spec „Kilka komputerów”): the one with the latest presence at the computer by the synced
 * presences. What is newer is decided by the local time this computer saw the field „last presence” change in the other's
 * file, never by the other's clock (on the first read after the start: now minus the time in its content, not below 0).
 * The leader stays one until it hands over itself – after at least 150 s without presence at it while it sees a newer
 * presence of another computer – so two computers used at once do not pass it to each other. A new computer takes the
 * leader's tasks only when the leader's presence points at it, when the leader wrote „closed”, or when the leader did
 * not refresh its presence for 10 min. A computer with older rules leads only when no computer with the newest rules had
 * presence in the last 10 min, or one handed over to it (pointing at it without presence for 150 s – one in use pointing
 * at it follows it, and the older one gives way); a version with a recorded crash never counts as the newest.
 * Without a running OneDrive a computer does not take others for asleep for lack of changes; it keeps leading if it
 * leads, and takes over when it has presence in the last 150 s and no other computer had any in the last 10 min.
 * The phone (D805, T4001) is one more device of the folder: it leads only while no PC is present (not closed, its file refreshed within
 * 10 min) and only on the foreground (its presence „used” – off it, a phone counts as closed, `countsClosed`); a PC present always comes
 * first – among PCs the rules above, phones neither lead, nor rival, nor have rules newer. A phone that led keeps its tasks till it hands
 * them over to a PC (pointing at it once seen leading, T415), leaves the foreground, closes or goes silent. Every device decides the same.
 * Pure: the scheduler feeds it what the files and this computer's clock say.
 */
import { FRESH_MS, countsClosed, deviceOf, type Device, type Presence, type PresenceState } from './presence'

export const HANDOVER_MS = 150_000
export const SILENT_MS = 10 * 60_000

/**
 * A phone gone silent (T4028): its file unchanged for 10 min by this computer's clock while OneDrive runs here (without it nobody is taken for
 * asleep for lack of changes). iOS may suspend the app before it writes „idle”: for the bar's lines, the freezing and the list of computers it
 * is off the foreground, as one closed – never „Brak zmian z iPhone”, never 72 h of waiting. Leading already leaves a silent device out.
 */
export const phoneSilent = (p: { presence: { device?: Device }; fileSeenAt: number }, now: number, oneDriveRunning: boolean): boolean =>
  deviceOf(p.presence) === 'phone' && oneDriveRunning && now - p.fileSeenAt >= SILENT_MS && p.fileSeenAt <= now

export interface Peer {
  presence: Presence
  /** This computer's clock when it saw the peer's „last presence” change; null before it saw a change. */
  presenceSeenAt: number | null
  /** This computer's clock when it last saw the peer's file change at all. */
  fileSeenAt: number
  /** The peer's running version has a recorded crash. */
  crashed: boolean
  /** This computer's clock when it saw the peer's presence for the sound (`soundPresence`) change; null: not seen changing. */
  soundSeenAt?: number | null
}

export interface LeaderInput {
  now: number
  self: {
    computer: string
    rulesVersion: number
    crashed: boolean
    lastPresence: number | null
    oneDriveRunning: boolean
    /** The device deciding (T4001); left out – a PC. */
    device?: Device
    /** Its own presence's state: a phone leads only on the foreground – „used” (D805); a PC's is not read. */
    state?: PresenceState
  }
  peers: readonly Peer[]
  /** Who this computer took for the leader at its last decision (null at the start). */
  current: string | null
  /**
   * The current leader has been seen taking the lead itself (its presence pointing at itself) since this computer took it
   * for the leader. Only then does its presence pointing elsewhere hand the lead over: right after a handover the new
   * leader's file still names the old one, written before it saw the handover (T415).
   */
  currentClaimed?: boolean
}

export interface LeaderDecision {
  /** Who leads, as this computer sees it (written into its presence as „widziany prowadzący”). */
  leader: string | null
  iLead: boolean
  why: string
  /** For the next decision: the leader has been seen taking the lead. */
  claimed: boolean
}

/** The local time of a peer's last presence (not after now). */
function presenceTime(p: Peer, now: number): number | null {
  if (p.presenceSeenAt != null) return Math.min(p.presenceSeenAt, now)
  const own = p.presence.lastPresence
  return own == null ? null : Math.min(own, now)
}

export function decideLeader(inp: LeaderInput): LeaderDecision {
  const { now, self } = inp
  const selfDevice = self.device ?? 'pc'
  // Peers that count: not closed (a phone off the foreground counts as closed), and – unless OneDrive does not run here – refreshed within 10 min.
  const present = inp.peers.filter((p) => !countsClosed(p.presence) && (!self.oneDriveRunning || now - p.fileSeenAt < SILENT_MS || p.fileSeenAt > now))
  // D805: with a PC present (this one, or another one awake) only PCs lead; without one, the phones on the foreground.
  const pcHere = selfDevice === 'pc' || present.some((p) => deviceOf(p.presence) === 'pc')
  const leadsHere = (d: Device) => d === (pcHere ? 'pc' : 'phone')
  const selfMay = leadsHere(selfDevice) && (selfDevice === 'pc' || self.state === 'used')
  // The rest of the rules run among those that may lead; phones present beside a PC only hold a lead they took before it came.
  const awake = present.filter((p) => leadsHere(deviceOf(p.presence)))
  const phones = present.filter((p) => !leadsHere(deviceOf(p.presence)))
  const byId = new Map(awake.map((p) => [p.presence.computer, p]))
  const selfTime = self.lastPresence
  const times = new Map<string, number | null>([...(selfMay ? [[self.computer, selfTime] as const] : []), ...awake.map((p) => [p.presence.computer, presenceTime(p, now)] as const)])

  // The newest rules among computers whose version has no crash recorded (all of them when every one crashed).
  const versions = [...(selfMay ? [{ id: self.computer, v: self.rulesVersion, crashed: self.crashed }] : []), ...awake.map((p) => ({ id: p.presence.computer, v: p.presence.rulesVersion, crashed: p.crashed }))]
  const sane = versions.filter((x) => !x.crashed)
  const newest = Math.max(...(sane.length ? sane : versions).map((x) => x.v))
  const versionOf = (id: string) => versions.find((x) => x.id === id)?.v ?? 0
  /**
   * May `id` lead under the rule of versions: newest rules, or no newest-rules computer present in 10 min, or one handed
   * over to it – pointing at it while without presence for 150 s (one in use pointing at it only follows it: the older
   * leader gives way to it, A8-08).
   */
  const mayLead = (id: string): boolean => {
    if (versionOf(id) >= newest) return true
    for (const x of versions) {
      if (x.v < newest || x.crashed || x.id === id) continue
      const t = times.get(x.id)
      const idle = t == null || now - t >= HANDOVER_MS
      const handedOver = x.id !== self.computer && idle && byId.get(x.id)?.presence.seenLeader === id
      if (handedOver) continue
      if (t != null && now - t < SILENT_MS) return false
    }
    return true
  }
  /** The latest presence among those who may lead (ties: the lower id). */
  const latest = (exclude: string | null = null): string | null => {
    let best: string | null = null
    let bestT = Number.NEGATIVE_INFINITY
    for (const [id, t] of times) {
      if (id === exclude || !mayLead(id)) continue
      const tt = t ?? Number.NEGATIVE_INFINITY
      if (tt > bestT || (tt === bestT && best != null && id < best)) {
        best = id
        bestT = tt
      }
    }
    return best
  }
  const decide = (leader: string | null, why: string): LeaderDecision => {
    const claimsNow = leader === self.computer || inp.peers.some((p) => p.presence.computer === leader && p.presence.seenLeader === leader)
    return { leader, iLead: leader === self.computer, why, claimed: claimsNow || (leader === inp.current && inp.currentClaimed === true) }
  }
  /** The lowest id of those that point at themselves (lead). */
  const claimer = (ps: readonly Peer[]): string | null => ps.filter((p) => p.presence.seenLeader === p.presence.computer).map((p) => p.presence.computer).sort()[0] ?? null
  /** May a pointing at `id` hand the lead to it: never to a device that may not lead here (a phone while a PC is present). */
  const mayTake = (id: string): boolean => {
    if (id === self.computer) return selfMay
    const p = inp.peers.find((x) => x.presence.computer === id)
    return !p || leadsHere(deviceOf(p.presence))
  }
  // A phone present beside a PC that led before the PC came (the one this device takes for the leader; at the start – one pointing at itself).
  const holder = inp.current == null ? claimer(phones) : (phones.find((p) => p.presence.computer === inp.current)?.presence.computer ?? null)

  if (!awake.length && holder == null) return selfMay ? decide(self.computer, 'żaden inny komputer nie ma świeżej obecności') : decide(null, 'telefon poza pierwszym planem – nikt nie prowadzi')

  if (!self.oneDriveRunning) {
    // Only those that may lead here count – beside a PC, of the phones only the one leading (T4025): a phone in your hand never holds a PC back.
    const others = holder == null ? awake : [...awake, ...phones.filter((p) => p.presence.computer === holder)]
    const othersSilent = others.every((p) => {
      const t = presenceTime(p, now)
      return t == null || now - t >= SILENT_MS
    })
    if (inp.current === self.computer && selfMay) return decide(self.computer, 'OneDrive nie działa – prowadzi dalej')
    if (selfMay && selfTime != null && now - selfTime < HANDOVER_MS && othersSilent) return decide(self.computer, 'OneDrive nie działa – przejmuje, inne bez obecności od 10 min')
    return decide(inp.current === self.computer ? null : inp.current, 'OneDrive nie działa – nie uznaje innych za uśpione')
  }

  let current = inp.current
  if (current == null) {
    // At the start: a fresh peer that leads (points at itself) keeps leading – a phone too, till it hands over; else the latest presence. A
    // device that may not lead (a phone beside a PC) points at a PC even without any presence there – the lowest id, as when it hands the lead
    // over: a PC that took it for the leader waits for its pointing (T4024).
    current = claimer(awake) ?? holder ?? latest() ?? (selfMay ? null : ([...byId.keys()].sort()[0] ?? null))
  }

  if (current === self.computer && !selfMay) {
    // A phone that led: a PC came (D805) or it left the foreground – it hands the lead over to the one that leads or came last (a PC
    // without any presence yet too: the lowest id), or to nobody.
    const to = claimer(awake) ?? latest() ?? [...byId.keys()].sort()[0] ?? null
    return decide(to, pcHere ? 'telefon oddaje prowadzenie komputerowi' : 'telefon poza pierwszym planem oddaje prowadzenie')
  }

  if (current === self.computer) {
    // Rules: an older version gives way to a newest-rules computer present in the last 10 min.
    if (!mayLead(self.computer)) return decide(latest(self.computer), 'starsza wersja reguł oddaje prowadzenie')
    // Two leaders after a pause of sync: the lower id keeps it (both used – no passing back and forth).
    const rival = awake.find((p) => p.presence.seenLeader === p.presence.computer && mayLead(p.presence.computer))
    if (rival && rival.presence.computer < self.computer) {
      const rt = presenceTime(rival, now)
      if (rt != null && now - rt < HANDOVER_MS) return decide(rival.presence.computer, 'dwa prowadzące – zostaje niższy identyfikator')
    }
    const idle = selfTime == null || now - selfTime >= HANDOVER_MS
    if (idle) {
      const next = latest()
      if (next && next !== self.computer && (times.get(next) ?? -Infinity) > (selfTime ?? -Infinity)) return decide(next, 'oddaje prowadzenie: 150 s bez obecności, nowsza obecność gdzie indziej')
    }
    return decide(self.computer, 'prowadzi')
  }

  // Another computer leads: its tasks pass only when it handed over, wrote „closed” or went silent for 10 min.
  const leaderPeer = current ? inp.peers.find((p) => p.presence.computer === current) : undefined
  // At the start (no belief yet) a leader found by its own claim has claimed; later only a claim seen counts.
  const claimed = inp.current == null ? leaderPeer?.presence.seenLeader === current : inp.currentClaimed === true
  const pointed = claimed && leaderPeer?.presence.seenLeader && leaderPeer.presence.seenLeader !== current ? leaderPeer.presence.seenLeader : null
  // A phone pointing at another phone while a PC is present hands nothing over: the PC takes the lead as that phone leaves (D805).
  const handedTo = pointed && mayTake(pointed) ? pointed : null
  // A phone leader off the foreground has left the lead, as one closed (D805).
  const closed = !!leaderPeer && countsClosed(leaderPeer.presence)
  const silent = !leaderPeer || now - leaderPeer.fileSeenAt >= SILENT_MS
  // The leader runs older rules while this one has the newest and presence: it gives way by itself (its own `mayLead`),
  // pointing at the latest present – taken over only then, as at any change of computers, so two never lead at once
  // while its file comes (A8-08); silent or closed – as below.
  if (handedTo) return decide(handedTo, current && !mayLead(current) ? 'prowadzący ze starszymi regułami oddał prowadzenie' : 'prowadzący oddał prowadzenie')
  const phoneLeads = !!leaderPeer && deviceOf(leaderPeer.presence) === 'phone'
  if (closed || silent) return decide(latest(current), closed ? (phoneLeads && leaderPeer.presence.state !== 'closed' ? 'telefon prowadzący zszedł z pierwszego planu' : 'prowadzący zamknięty') : 'prowadzący bez obecności od 10 min')
  return decide(current, phoneLeads && pcHere ? 'prowadzi telefon – czeka, aż odda prowadzenie' : 'prowadzi inny komputer')
}

/**
 * The computer the bar's tones play on (spec „Włączony dźwięk gra na jednym komputerze”, A8-04): of the computers awake
 * – this one, and others whose presence file was refreshed in the last 10 min, not „closed” – the one with the latest
 * presence, whatever its age (by this computer's clock: its own, the others' as seen changing); never the one recording
 * a lecture now; a tie goes to the leader, then to the lower id. Null: none (only the recording ones). Without OneDrive
 * running here no computer is taken for asleep for lack of changes (as for leading); a presence file without a „last
 * presence” (an app started again with nobody at it) has none, whenever this computer saw it change.
 * D806: with a PC present (this one, or another one awake) the tones play on a PC – a phone stays silent; without one, on the phone with
 * the latest presence. A phone off the foreground counts as closed (`countsClosed`), this one too (its `state`).
 */
export function soundComputer(inp: {
  now: number
  /** `state` – its own presence's: a phone plays only on the foreground („used”, T4027); a PC's is not read. */
  self: { computer: string; lastPresence: number | null; soundPresence?: number | null; device?: Device; state?: PresenceState }
  peers: readonly Peer[]
  leader: string | null
  recorders: readonly string[]
  oneDriveRunning: boolean
}): string | null {
  const { now } = inp
  const NONE = Number.NEGATIVE_INFINITY
  const awake = inp.peers.filter((p) => !countsClosed(p.presence) && !(inp.oneDriveRunning && now - p.fileSeenAt >= SILENT_MS && p.fileSeenAt <= now))
  const selfDevice = inp.self.device ?? 'pc'
  const pcHere = selfDevice === 'pc' || awake.some((p) => deviceOf(p.presence) === 'pc')
  const plays = (d: Device) => !pcHere || d === 'pc'
  // The screen unlocked on the computer holding a passive block's sleep counts as a presence here only (D331).
  const selfPlays = plays(selfDevice) && (selfDevice === 'pc' || inp.self.state === 'used')
  const times = new Map<string, number>(selfPlays ? [[inp.self.computer, Math.max(inp.self.lastPresence ?? NONE, inp.self.soundPresence ?? NONE)]] : [])
  for (const p of awake) {
    if (!plays(deviceOf(p.presence))) continue
    const presence = (p.presence.lastPresence == null ? null : presenceTime(p, now)) ?? NONE
    const sound = p.presence.soundPresence == null ? NONE : Math.min(p.soundSeenAt ?? p.presence.soundPresence, now)
    times.set(p.presence.computer, Math.max(presence, sound))
  }
  for (const r of inp.recorders) times.delete(r)
  let best: string | null = null
  let bestT = Number.NEGATIVE_INFINITY
  for (const [id, t] of times) {
    const tie = best != null && t === bestT
    if (best == null || t > bestT || (tie && best !== inp.leader && (id === inp.leader || id < best))) {
      best = id
      bestT = t
    }
  }
  return best
}

/**
 * The gate of the minutes (spec „Minuta jest zapisywana dopiero wtedy …”): the latest instant up to which every computer
 * with a fresh presence has written its presence after it, and the last event that presence names is already visible in
 * its log. A computer nobody uses writes its presence every 5 min, so minutes never wait for its events. A phone off the foreground writes
 * nothing till it comes back (D805): no presence after the minute is waited for – only the last event its presence names, which may come
 * after the presence saying „idle” (T4023, as the freezing waits for it), and only for 150 s from the last change of its file (T4034): iOS
 * may suspend it in the middle of sending, and its log comes only when it is back.
 */
export function minuteGate(now: number, day: string, peers: readonly Peer[], visibleLast: Readonly<Record<string, number>>): number {
  let gate = now
  for (const p of peers) {
    if (now - p.fileSeenAt >= FRESH_MS) continue
    const named = p.presence.lastEvents[day] ?? -1
    const visible = visibleLast[p.presence.computer] ?? -1
    if (countsClosed(p.presence)) {
      if (deviceOf(p.presence) === 'phone' && named > visible && now - p.fileSeenAt < HANDOVER_MS) gate = Number.NEGATIVE_INFINITY
      continue
    }
    // Its presence is after the minute only up to the moment this computer saw it written.
    const upTo = named > visible ? Number.NEGATIVE_INFINITY : Math.min(p.fileSeenAt, now)
    gate = Math.min(gate, upTo)
  }
  return gate
}
