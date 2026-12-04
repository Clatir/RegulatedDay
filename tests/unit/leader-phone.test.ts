/**
 * The phone among the computers (D805, D806, T415): it leads only on the foreground and only with no PC present – a PC present always
 * comes first and takes the lead over from a phone as from any leader (the phone's pointing counts once it was seen leading); both
 * sides come to the same answer. The tones play on a PC while one is present; a phone off the foreground holds back no minute.
 */
import { describe, expect, it } from 'vitest'
import { decideLeader, HANDOVER_MS, minuteGate, soundComputer, type LeaderInput, type Peer } from '@shared/sync/leader'
import type { Presence } from '@shared/sync/presence'

const T = 10_000_000
const PH = 'iphone-a1b2c3'
const presence = (computer: string, p: Partial<Presence> = {}): Presence => ({
  format: 1,
  computer,
  name: computer,
  windowsId: null,
  appVersion: '1.48.0',
  rulesVersion: 1,
  versions: [],
  installing: null,
  lastPresence: T,
  lastUse: null,
  lastOutsideInput: null,
  state: 'used',
  locked: false,
  power: null,
  seenLeader: null,
  settled: true,
  lastEvents: {},
  writtenAt: T,
  ...p
})
const peer = (computer: string, seenAt: number | null, fileSeenAt: number, p: Partial<Presence> = {}): Peer => ({ presence: presence(computer, p), presenceSeenAt: seenAt, fileSeenAt, crashed: false })
const phone = (seenAt: number | null, fileSeenAt: number, p: Partial<Presence> = {}): Peer => peer(PH, seenAt, fileSeenAt, { device: 'phone', ...p })
const pc = (computer: string, seenAt: number | null, fileSeenAt: number, p: Partial<Presence> = {}): Peer => peer(computer, seenAt, fileSeenAt, { device: 'pc', ...p })
type Over = Omit<Partial<LeaderInput>, 'self'> & { self?: Partial<LeaderInput['self']> }
/** As the PC „pca” decides. */
const onPc = (over: Over): LeaderInput => ({ now: T, current: null, peers: [], ...over, self: { computer: 'pca', rulesVersion: 1, crashed: false, lastPresence: T, oneDriveRunning: true, ...over.self } })
/** As the phone decides (on the foreground unless said otherwise). */
const onPhone = (over: Over): LeaderInput => ({ now: T, current: null, peers: [], ...over, self: { computer: PH, rulesVersion: 1, crashed: false, lastPresence: T, oneDriveRunning: true, device: 'phone', state: 'used', ...over.self } })

describe('telefon prowadzi tylko bez obecnego PC i na pierwszym planie (D805)', () => {
  it('PC obecny i telefon na pierwszym planie z nowszą obecnością – prowadzi PC, tak samo z obu stron', () => {
    // PC: nobody at it for 20 min (it still writes its presence every 5 min); the phone in your hand.
    const fromPc = decideLeader(onPc({ self: { lastPresence: T - 20 * 60_000 }, peers: [phone(T - 5_000, T - 5_000)] }))
    expect(fromPc).toMatchObject({ leader: 'pca', iLead: true })
    const fromPhone = decideLeader(onPhone({ peers: [pc('pca', T - 20 * 60_000, T - 60_000)] }))
    expect(fromPhone).toMatchObject({ leader: 'pca', iLead: false })
  })

  it('PC prowadzący bez obecności od 150 s nie oddaje prowadzenia telefonowi w użyciu', () => {
    const d = decideLeader(onPc({ current: 'pca', self: { lastPresence: T - 200_000 }, peers: [phone(T - 10_000, T - 10_000)] }))
    expect(d).toMatchObject({ leader: 'pca', iLead: true })
  })

  it('dwa prowadzące po wstrzymanej synchronizacji: PC zostaje, choć identyfikator telefonu jest niższy', () => {
    expect(PH < 'pca').toBe(true)
    const d = decideLeader(onPc({ current: 'pca', peers: [phone(T - 10_000, T - 10_000, { seenLeader: PH })] }))
    expect(d).toMatchObject({ leader: 'pca', iLead: true })
    // The phone gives way at once: a PC is present.
    expect(decideLeader(onPhone({ current: PH, peers: [pc('pca', T - 10_000, T - 10_000, { seenLeader: 'pca' })] }))).toMatchObject({ leader: 'pca', iLead: false })
  })

  it('PC ze starszymi regułami nie oddaje prowadzenia telefonowi z nowszymi (telefon przy PC nie prowadzi)', () => {
    const d = decideLeader(onPc({ current: 'pca', peers: [phone(T - 5_000, T - 5_000, { rulesVersion: 2 })] }))
    expect(d).toMatchObject({ leader: 'pca', iLead: true })
  })

  it('PC zamknięty albo milczący od 10 min – telefon na pierwszym planie prowadzi', () => {
    expect(decideLeader(onPhone({ current: 'pca', currentClaimed: true, peers: [pc('pca', T - 60_000, T - 60_000, { state: 'closed', seenLeader: 'pca' })] }))).toMatchObject({ leader: PH, iLead: true })
    expect(decideLeader(onPhone({ current: 'pca', currentClaimed: true, peers: [pc('pca', T - 11 * 60_000, T - 10 * 60_000, { seenLeader: 'pca' })] }))).toMatchObject({ leader: PH, iLead: true })
    expect(decideLeader(onPhone({ peers: [pc('pca', T - 11 * 60_000, T - 10 * 60_000, { state: 'idle' })] }))).toMatchObject({ leader: PH, iLead: true })
    // Still writing its presence (9 min): the PC is present.
    expect(decideLeader(onPhone({ current: 'pca', currentClaimed: true, peers: [pc('pca', T - 11 * 60_000, T - 9 * 60_000, { seenLeader: 'pca' })] }))).toMatchObject({ leader: 'pca', iLead: false })
  })

  it('telefon w tle bez PC – nikt nie prowadzi; PC, który się pojawi, prowadzi od razu', () => {
    expect(decideLeader(onPhone({ self: { state: 'idle' } }))).toMatchObject({ leader: null, iLead: false })
    expect(decideLeader(onPhone({ current: PH, self: { state: 'idle' } }))).toMatchObject({ leader: null, iLead: false })
    // The PC starts: the phone's file still names itself, but it is off the foreground – it neither leads nor holds the lead.
    const d = decideLeader(onPc({ peers: [phone(null, T - 60_000, { state: 'idle', seenLeader: PH })] }))
    expect(d).toMatchObject({ leader: 'pca', iLead: true })
  })

  it('PC wraca: przejmuje od telefonu, dopiero gdy telefon wskaże go po przyjęciu prowadzenia (T415)', () => {
    // At the PC's start the phone leads (points at itself, on the foreground): the PC waits.
    const start = decideLeader(onPc({ self: { lastPresence: null }, peers: [phone(null, T - 20_000, { seenLeader: PH })] }))
    expect(start).toMatchObject({ leader: PH, iLead: false, claimed: true })
    // The phone sees the PC (no presence at it yet) and hands the lead over to it.
    const gives = decideLeader(onPhone({ current: PH, peers: [pc('pca', null, T - 20_000, { lastPresence: null, state: 'idle', seenLeader: PH })] }))
    expect(gives).toMatchObject({ leader: 'pca', iLead: false })
    // The PC sees the phone (seen leading) point at it: it takes the lead.
    const takes = decideLeader(onPc({ current: PH, currentClaimed: true, self: { lastPresence: null }, peers: [phone(T - 20_000, T - 5_000, { seenLeader: 'pca' })] }))
    expect(takes).toMatchObject({ leader: 'pca', iLead: true })
    // A pointing not seen after a claim is no handover (a file written before the phone took the lead).
    const stale = decideLeader(onPc({ current: PH, currentClaimed: false, peers: [phone(T - 20_000, T - 5_000, { seenLeader: 'pca' })] }))
    expect(stale).toMatchObject({ leader: PH, iLead: false })
  })

  it('telefon, który prowadził, schodzi z pierwszego planu – PC przejmuje od razu, nie po 10 min', () => {
    const d = decideLeader(onPc({ current: PH, currentClaimed: true, peers: [phone(T - 20_000, T - 5_000, { seenLeader: PH, state: 'idle' })] }))
    expect(d).toMatchObject({ leader: 'pca', iLead: true })
    // From the phone's side: off the foreground it gives the lead to the PC.
    expect(decideLeader(onPhone({ current: PH, self: { state: 'idle' }, peers: [pc('pca', T - 60_000, T - 60_000, { seenLeader: PH })] }))).toMatchObject({ leader: 'pca', iLead: false })
  })

  it('przy obecnym PC telefon wskazujący inny telefon to nie oddanie', () => {
    const d = decideLeader(onPc({ current: PH, currentClaimed: true, peers: [phone(T - 20_000, T - 5_000, { seenLeader: 'iphone-ffffff' }), peer('iphone-ffffff', T - 5_000, T - 5_000, { device: 'phone' })] }))
    expect(d.leader).not.toBe('iphone-ffffff')
  })

  it('bez PC między telefonami zwykłe zasady (dwa prowadzące – niższy identyfikator)', () => {
    const d = decideLeader(onPhone({ current: 'iphone-ffffff', self: { computer: 'iphone-ffffff' }, peers: [phone(T - 10_000, T - 10_000, { seenLeader: PH })] }))
    expect(d).toMatchObject({ leader: PH, iLead: false })
  })

  it('telefon bez łączności: przy niezamkniętym PC nie prowadzi; przy zamkniętym przejmuje, gdy sam ma obecność', () => {
    expect(decideLeader(onPhone({ self: { oneDriveRunning: false }, current: PH, peers: [pc('pca', T - 3 * 3_600_000, T - 3 * 3_600_000, { state: 'idle' })] }))).toMatchObject({ iLead: false })
    expect(decideLeader(onPhone({ self: { oneDriveRunning: false, lastPresence: T - 10_000 }, current: 'pca', peers: [pc('pca', T - 3 * 3_600_000, T - 3 * 3_600_000, { state: 'closed' })] }))).toMatchObject({ iLead: true })
  })

  it('telefon uruchomiony obok PC bez obecności, który czeka na niego jako prowadzącego, wskazuje PC (zapas: najniższy identyfikator)', () => {
    // The PC took the phone for the leader (the phone's last file pointed at itself); the phone's app starts again, no PC has a presence yet.
    const d = decideLeader(onPhone({ peers: [pc('pca', null, T - 20_000, { lastPresence: null, state: 'idle', seenLeader: PH })] }))
    expect(d).toMatchObject({ leader: 'pca', iLead: false })
    // Two such PCs: the lower id, as when the phone hands the lead over.
    const two = decideLeader(onPhone({ peers: [pc('pcb', null, T - 20_000, { lastPresence: null, state: 'idle', seenLeader: PH }), pc('pca', null, T - 20_000, { lastPresence: null, state: 'idle', seenLeader: PH })] }))
    expect(two).toMatchObject({ leader: 'pca', iLead: false })
    // The PC, which took the phone for the leader (seen claiming), sees it point at it: it takes the lead.
    expect(decideLeader(onPc({ current: PH, currentClaimed: true, self: { lastPresence: null }, peers: [phone(T - 5_000, T - 5_000, { seenLeader: 'pca' })] }))).toMatchObject({ leader: 'pca', iLead: true })
  })

  it('PC bez działającego OneDrive przejmuje mimo świeżej obecności telefonu, który nie prowadzi; telefon prowadzący nadal wstrzymuje przejęcie', () => {
    // The other PC led and has had no presence for 3 h; the phone in your hand (not leading) does not count beside a PC.
    const d = decideLeader(onPc({ current: 'pcb', currentClaimed: true, self: { oneDriveRunning: false, lastPresence: T - 10_000 }, peers: [pc('pcb', T - 3 * 3_600_000, T - 3 * 3_600_000, { state: 'idle', seenLeader: 'pcb' }), phone(T - 5_000, T - 5_000, { seenLeader: 'pcb' })] }))
    expect(d).toMatchObject({ leader: 'pca', iLead: true })
    // A phone that leads (before the PC came) with a fresh presence: the PC without OneDrive does not take it for asleep.
    const held = decideLeader(onPc({ current: PH, currentClaimed: true, self: { oneDriveRunning: false, lastPresence: T - 10_000 }, peers: [phone(T - 5_000, T - 5_000, { seenLeader: PH })] }))
    expect(held).toMatchObject({ leader: PH, iLead: false })
  })
})

describe('dźwięk przy obecnym PC gra na PC (D806)', () => {
  const sound = (self: { computer: string; lastPresence: number | null; device?: 'pc' | 'phone'; state?: Presence['state'] }, peers: Peer[], recorders: string[] = []) => soundComputer({ now: T, self, peers, leader: 'pca', recorders, oneDriveRunning: true })

  it('PC obecny – gra PC, choć telefon ma nowszą obecność; z obu stron', () => {
    expect(sound({ computer: 'pca', lastPresence: T - 30 * 60_000 }, [phone(T - 5_000, T - 5_000)])).toBe('pca')
    expect(sound({ computer: PH, lastPresence: T - 5_000, device: 'phone', state: 'used' }, [pc('pca', T - 30 * 60_000, T - 60_000)])).toBe('pca')
  })

  it('bez obecnego PC (zamknięty, milczy od 10 min) gra telefon', () => {
    expect(sound({ computer: PH, lastPresence: T - 5_000, device: 'phone', state: 'used' }, [pc('pca', T - 60_000, T - 60_000, { state: 'closed' })])).toBe(PH)
    expect(sound({ computer: PH, lastPresence: T - 5_000, device: 'phone', state: 'used' }, [pc('pca', T - 60_000, T - 11 * 60_000)])).toBe(PH)
  })

  it('PC nagrywający wykład – nikt nie gra (telefon przy obecnym PC nadal bez dźwięku)', () => {
    expect(sound({ computer: PH, lastPresence: T - 5_000, device: 'phone', state: 'used' }, [pc('pca', T - 60_000, T - 60_000)], ['pca'])).toBeNull()
  })

  it('telefon poza pierwszym planem nie gra', () => {
    expect(sound({ computer: PH, lastPresence: T - 60_000, device: 'phone', state: 'used' }, [peer('iphone-ffffff', T - 5_000, T - 5_000, { device: 'phone', state: 'idle' })])).toBe(PH)
  })

  it('ten telefon poza pierwszym planem nie wybiera siebie (czyta własny stan)', () => {
    expect(sound({ computer: PH, lastPresence: T - 5_000, device: 'phone', state: 'idle' }, [])).toBeNull()
    // Another phone on the foreground plays, though this one had the newer presence.
    expect(sound({ computer: PH, lastPresence: T - 5_000, device: 'phone', state: 'idle' }, [peer('iphone-ffffff', T - 60_000, T - 60_000, { device: 'phone' })])).toBe('iphone-ffffff')
  })
})

describe('bramka minut i telefon', () => {
  const DAY = '2026-12-02'
  it('telefon na pierwszym planie wstrzymuje minuty jak komputer', () => {
    const p = phone(T - 30_000, T - 30_000, { lastEvents: { [DAY]: 4 } })
    expect(minuteGate(T, DAY, [p], { [PH]: 4 })).toBe(T - 30_000)
    expect(minuteGate(T, DAY, [p], { [PH]: 3 })).toBe(Number.NEGATIVE_INFINITY)
  })

  it('telefon w tle niczego już nie zapisze – minuty na niego nie czekają (jak na zamknięty komputer)', () => {
    const p = phone(T - 5 * 60_000, T - 5 * 60_000, { state: 'idle', lastEvents: { [DAY]: 4 } })
    expect(minuteGate(T, DAY, [p], { [PH]: 4 })).toBe(T)
  })

  it('telefon w tle, którego ostatnie zdarzenie jeszcze nie dotarło – minuty czekają na nie (obecność „w tle” może przyjść przed logiem)', () => {
    const p = phone(T - 60_000, T - 60_000, { state: 'idle', lastEvents: { [DAY]: 4 } })
    expect(minuteGate(T, DAY, [p], { [PH]: 3 })).toBe(Number.NEGATIVE_INFINITY)
    expect(minuteGate(T, DAY, [p], {})).toBe(Number.NEGATIVE_INFINITY)
    // Its file unchanged for 10 min: as a computer not refreshing its presence – never waited for.
    expect(minuteGate(T, DAY, [phone(T - 10 * 60_000, T - 10 * 60_000, { state: 'idle', lastEvents: { [DAY]: 4 } })], { [PH]: 3 })).toBe(T)
  })

  it('telefon w tle czeka na swoje ostatnie zdarzenie najwyżej 150 s od zmiany pliku – iOS mógł go uśpić w trakcie wysyłania (T4034)', () => {
    const named = (fileSeenAt: number) => phone(fileSeenAt, fileSeenAt, { state: 'idle', lastEvents: { [DAY]: 4 } })
    expect(minuteGate(T, DAY, [named(T - HANDOVER_MS + 1)], { [PH]: 3 })).toBe(Number.NEGATIVE_INFINITY)
    expect(minuteGate(T, DAY, [named(T - HANDOVER_MS)], { [PH]: 3 })).toBe(T)
    expect(minuteGate(T, DAY, [named(T - 3 * 60_000)], {})).toBe(T)
    // A file seen at a time after now (a clock set back here) still holds the gate.
    expect(minuteGate(T, DAY, [named(T + 60_000)], { [PH]: 3 })).toBe(Number.NEGATIVE_INFINITY)
    // A PC is waited for as ever – by its presence after the minute, the whole 10 min.
    expect(minuteGate(T, DAY, [pc('pcb', T - 3 * 60_000, T - 3 * 60_000, { lastEvents: { [DAY]: 4 } })], { pcb: 3 })).toBe(Number.NEGATIVE_INFINITY)
  })
})
