/**
 * What is set on this computer alone (UX14, E1, E6) – three sections instead of one of seventeen fields: „Pasek pulpitu” (the
 * bar, where it stands, how it behaves), „Powiadomienia i dźwięk” and „Ten komputer” (the autostart, the quick shortcut, the
 * look). All work at once. The fields only the bar has stand always on their places – with the bar off they are switched off
 * together (one `fieldset`), never hidden one by one. The data folder and the extra place for backups are in „Dane”.
 * The phone (TEL5, D812, T4267) has two of them: „Powiadomienia” (the kinds its plan of notices follows – no Windows, no sound)
 * and „Wygląd” (the brightness, the animations and the energy lanes of its window – its mode is always the system's, D1034); the
 * rest of them only a computer sets.
 */
import { useEffect, useState } from 'react'
import type { AutostartState } from '@shared/api'
import { BRIGHTNESS_STEPS, ZOOM_STEPS } from '@shared/machine'
import { THEME_PREF_LABEL, THEME_PREFS } from '@shared/theme'
import { useCompact } from '../../components/compact'
import { Field, NowTag, Section, Segmented, Toggle, cx } from '../../components/ui'
import { STATIONARY } from '../../lib/sameWords'
import { setMachinePrefs, useMachine, useShellChanges, useTheme } from '../../store/machine'
import { useWidget } from '../../store/widget'
import { BarPlaceMap } from './BarPlaceMap'
import { BarSwitch } from './BarSwitch'
import { QuickKeyField } from './QuickKeyField'
import { BarKeysField } from './BarKeysField'
import { BAR_KEYS_HELP, QUICK_KEY_HELP } from './quickKey'

export function BarSection() {
  const prefs = useMachine((s) => s.prefs)
  const barNote = useWidget((s) => s.view?.barNote ?? null)
  const off = !prefs.desktopBar
  return (
    <Section title="Pasek pulpitu" data-testid="settings-bar" tag={<NowTag />} rows>
      <Field label="Pasek pulpitu" data-testid="field-bar" hint={barNote ?? (prefs.onTop !== 'off' ? 'Leży nad oknami (Zawsze na wierzchu), bez zabierania fokusu; chowa się nad pełnym ekranem i przy oknie głównym na pierwszym planie.' : 'Leży pod oknami innych aplikacji – widać go tam, gdzie nic go nie zasłania.')}>
        <BarSwitch />
      </Field>
      {off && (
        <p className="text-[12px] text-muted" data-testid="settings-bar-off">
          Pasek pulpitu jest wyłączony – jego ustawienia (powrót z oknem głównym, miejsce, pulsowanie) są wyłączone, dopóki go nie włączysz.
        </p>
      )}
      <fieldset disabled={off} data-rowcard="" className={cx('m-0 flex min-w-0 flex-col gap-3 border-0 p-0', off && 'opacity-60')}>
        <Field
          label="Pasek wraca z oknem głównym"
          data-testid="field-bar-back"
          hint={
            prefs.barBackWithMain
              ? 'Pasek schowany „×” pojawia się znowu, gdy minimalizujesz albo zamykasz okno główne.'
              : 'Pasek schowany „×” wraca tylko z „Pasek pulpitu” w menu ikony, z panelu ikony, z ustawień albo po ponownym uruchomieniu.'
          }
        >
          <Toggle checked={prefs.barBackWithMain} onChange={(v) => void setMachinePrefs({ barBackWithMain: v })} label={prefs.barBackWithMain ? 'włączone' : 'wyłączone'} data-testid="pref-bar-back-with-main" />
        </Field>
        <Field label="Miejsce paska" stack data-testid="field-bar-place" hint="Monitory tak, jak ustawia je Windows. Pasek zostaje w wybranym miejscu na tym komputerze; schowany „×” pokazuje się w nowym miejscu.">
          <BarPlaceMap />
        </Field>
        <Field label="Pulsowanie paska" data-testid="field-bar-pulse" hint={prefs.animations ? 'Pasek pulpitu pulsuje trzy razy, gdy do końca zostaje 5 min i przy końcu (poza trybem sesji, zajęć i „mniej pytań”).' : 'Bez animacji pasek tylko zmienia kolor.'}>
          <Toggle checked={prefs.barPulse} onChange={(v) => void setMachinePrefs({ barPulse: v })} label={prefs.barPulse ? 'włączone' : 'wyłączone'} data-testid="pref-bar-pulse" />
        </Field>
      </fieldset>
      <Field
        label="Zawsze na wierzchu"
        data-testid="field-on-top"
        hint="Domyślnie nic z Regulated Day nie wychodzi nad okna innych aplikacji. Możesz to zmienić na tym komputerze: pasek pulpitu nad oknami (bez zabierania fokusu, chowa się nad oknem na pełnym ekranie), albo pasek i panel ikony – panel zostaje wtedy na wierzchu, dopóki go nie zamkniesz."
      >
        <Segmented
          value={prefs.onTop}
          options={[
            { value: 'off' as const, label: 'wyłączone' },
            { value: 'bar' as const, label: 'pasek pulpitu' },
            { value: 'barPanel' as const, label: 'pasek i panel' }
          ]}
          onChange={(v) => void setMachinePrefs({ onTop: v })}
          aria-label="Zawsze na wierzchu"
          data-testid="pref-on-top"
        />
      </Field>
      <Field label="Tryb sesji i tryb zajęć" stack data-testid="field-modes" hint="W czasie sesji i zajęć pasek jest zwarty i przygaszony, a pytania czekają cicho. Wyłączony tryb na tym komputerze: pasek zachowuje się wtedy zwyczajnie.">
        <div className="flex flex-wrap gap-3">
          <Toggle checked={prefs.sessionMode} onChange={(v) => void setMachinePrefs({ sessionMode: v })} label={prefs.sessionMode ? 'tryb sesji włączony' : 'tryb sesji wyłączony'} data-testid="pref-session-mode" />
          <Toggle checked={prefs.classMode} onChange={(v) => void setMachinePrefs({ classMode: v })} label={prefs.classMode ? 'tryb zajęć włączony' : 'tryb zajęć wyłączony'} data-testid="pref-class-mode" />
        </div>
      </Field>
    </Section>
  )
}

export function NoticesSection() {
  const prefs = useMachine((s) => s.prefs)
  const phone = useCompact()
  return (
    <Section title={phone ? 'Powiadomienia' : 'Powiadomienia i dźwięk'} data-testid="settings-notices" tag={<NowTag />} rows>
      <Field
        label={phone ? 'Powiadomienia' : 'Powiadomienia Windows'}
        stack
        data-testid="field-notices"
        hint={
          phone
            ? 'Telefon pokazuje je, gdy żaden komputer nie jest przy pracy, każde raz. Główny przełącznik „Powiadomienia na telefonie” jest w Więcej → Telefon i synchronizacja.'
            : 'Pokazuje je tylko komputer prowadzący, każde raz. Wszystko widać też w pasku. Przez „Nie przeszkadzać” i nad pełnym ekranem przejdą tylko wtedy, gdy dodasz Regulated Day do powiadomień priorytetowych Windows.'
        }
      >
        <div className="flex flex-col gap-1.5">
          <Toggle checked={prefs.notices.start5} onChange={(v) => void setMachinePrefs({ notices: { ...prefs.notices, start5: v } })} label="5 min przed sesją, zajęciami i dojazdem" data-testid="pref-notice-start5" />
          <Toggle checked={prefs.notices.hardEnd} onChange={(v) => void setMachinePrefs({ notices: { ...prefs.notices, hardEnd: v } })} label="twardy koniec projektów" data-testid="pref-notice-hardend" />
          <Toggle checked={prefs.notices.reserve} onChange={(v) => void setMachinePrefs({ notices: { ...prefs.notices, reserve: v } })} label="energia na poziomie rezerwy" data-testid="pref-notice-reserve" />
          <Toggle checked={prefs.notices.reminders} onChange={(v) => void setMachinePrefs({ notices: { ...prefs.notices, reminders: v } })} label="przypomnienia: plan poranny i rytuał" data-testid="pref-notice-reminders" />
        </div>
      </Field>
      {!phone && (
        <Field label="Dźwięk" data-testid="field-sound" hint="Cichy dźwięk 5 i 0 min przed końcem bloku i startem bloku stałego (gra także przy „Nie przeszkadzać”). Nigdy w trybie „mniej pytań”, w dniu zjazdu stacjonarnego ani na komputerze nagrywającym w czasie wykładu.">
          <div className="flex flex-wrap items-center gap-3">
            <Toggle checked={prefs.sound} onChange={(v) => void setMachinePrefs({ sound: v })} label={prefs.sound ? 'włączony' : 'wyłączony'} data-testid="pref-sound" />
            {prefs.sound && (
              <Segmented
                value={prefs.soundVolume}
                options={[0.2, 0.4, 0.5, 0.7, 1].map((v) => ({ value: v, label: `${Math.round(v * 100)} %` }))}
                onChange={(v) => void setMachinePrefs({ soundVolume: v })}
                aria-label="Głośność"
                data-testid="pref-sound-volume"
              />
            )}
          </div>
        </Field>
      )}
    </Section>
  )
}

/** What only a computer's window has before the look: the autostart, the quick shortcut, the capture, the scale (not on the phone, T4267). */
function ComputerFields() {
  const prefs = useMachine((s) => s.prefs)
  const [auto, setAuto] = useState<AutostartState | null>(null)
  const changed = useShellChanges((s) => s.n)
  useEffect(() => {
    void window.rd.autostart().then(setAuto)
  }, [changed])
  return (
    <>
      <Field
        label="Uruchamiaj z Windows"
        data-testid="field-autostart"
        hint={
          !auto?.supported
            ? 'Ta wersja (deweloperska albo testowa) nie dopisuje się do autostartu.'
            : auto.disabledInTaskManager
              ? 'Wyłączone w Menedżerze zadań – aplikacja sama tego nie zmienia; włączenie tutaj włączy je też tam.'
              : auto.willStart
                ? 'Windows uruchomi aplikację po zalogowaniu, ukrytą w zasobniku.'
                : 'Aplikacja nie uruchomi się z Windows.'
        }
      >
        <Toggle checked={!!auto?.willStart} disabled={!auto?.supported} onChange={(v) => void window.rd.setAutostart(v).then(setAuto)} label={auto?.willStart ? 'włączone' : 'wyłączone'} data-testid="autostart" />
      </Field>
      <Field label="Skrót „Do Skrzynki”" data-testid="field-quick-key" hint={`${QUICK_KEY_HELP}`}>
        <QuickKeyField />
      </Field>
      <Field label="Skróty paska" data-testid="field-bar-keys" hint={BAR_KEYS_HELP}>
        <BarKeysField />
      </Field>
      <Field label="Na nagraniach ekranu" data-testid="field-hide-capture" hint="Panel ikony i pasek pulpitu nie pojawiają się na nagraniach i udostępnianiu ekranu (przed Windows 10 2004 są tam czarnym prostokątem). Wyłącz np. do zrzutu ekranu z błędem.">
        <Toggle checked={prefs.hideFromCapture} onChange={(v) => void setMachinePrefs({ hideFromCapture: v })} label={prefs.hideFromCapture ? 'ukryte' : 'widoczne'} data-testid="pref-hide-capture" />
      </Field>
      <Field label="Skala interfejsu" data-testid="field-zoom">
        <Segmented value={prefs.zoom} options={ZOOM_STEPS.map((z) => ({ value: z, label: `${Math.round(z * 100)} %` }))} onChange={(z) => void setMachinePrefs({ zoom: z })} aria-label="Skala interfejsu" data-testid="pref-zoom" />
      </Field>
    </>
  )
}

/** The brightness's hint (D1034): it works only in the dark mode – in the light one the choice is switched off and says so. */
export const BRIGHTNESS_HINT = { dark: 'Przyciemnia tło, grafikę i akcenty; tekst zostaje tak samo czytelny.', light: 'Działa tylko w trybie ciemnym.' } as const
/** The note beside the switched-off steps in the light mode. */
export const BRIGHTNESS_LIGHT_NOTE = 'tylko w trybie ciemnym'

/** The steps of the brightness (50–100 %), switched off in the light mode (D1034) – the settings and the wizard's step. */
export function BrightnessChoice({ 'data-testid': testId }: { 'data-testid'?: string }) {
  const brightness = useMachine((s) => s.prefs.brightness)
  const light = useTheme() === 'light'
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Segmented value={brightness} options={BRIGHTNESS_STEPS.map((b) => ({ value: b, label: `${Math.round(b * 100)} %`, disabled: light }))} onChange={(b) => void setMachinePrefs({ brightness: b })} aria-label="Jasność" data-testid={testId} />
      {light && (
        <span className="text-[12px] text-muted" data-testid={testId ? `${testId}-light` : undefined}>
          {BRIGHTNESS_LIGHT_NOTE}
        </span>
      )}
    </div>
  )
}

export function MachineSection() {
  const prefs = useMachine((s) => s.prefs)
  const theme = useTheme()
  const phone = useCompact()
  return (
    <Section title={phone ? 'Wygląd' : 'Ten komputer'} data-testid="settings-machine" tag={<NowTag />} rows>
      {!phone && <ComputerFields />}
      {!phone && (
        <Field label="Tryb" data-testid="field-theme" hint="Systemowy idzie za ustawieniem Windows.">
          <Segmented value={prefs.theme} options={THEME_PREFS.map((t) => ({ value: t, label: THEME_PREF_LABEL[t] }))} onChange={(t) => void setMachinePrefs({ theme: t })} aria-label="Tryb" data-testid="pref-theme" />
        </Field>
      )}
      <Field label="Jasność" data-testid="field-brightness" hint={BRIGHTNESS_HINT[theme]}>
        <BrightnessChoice data-testid="pref-brightness" />
      </Field>
      <Field label="Animacje" data-testid="field-animations" hint="Bez animacji zostaje sam kolor ostrzeżeń.">
        <Toggle checked={prefs.animations} onChange={(v) => void setMachinePrefs({ animations: v })} label={prefs.animations ? 'włączone' : 'wyłączone'} data-testid="pref-animations" />
      </Field>
      <Field label="Pasy energii przy osi" data-testid="field-energy-lanes" hint="Cztery pasy pul obok osi „Dziś” (jak przed 1.63). Pasy nad osią pokazują stan pul i bez nich.">
        <Toggle checked={prefs.energyLanes} onChange={(v) => void setMachinePrefs({ energyLanes: v })} label={prefs.energyLanes ? 'włączone' : 'wyłączone'} data-testid="pref-energy-lanes" />
      </Field>
      {!phone && (
        <Field label={STATIONARY.label} data-testid="field-stationary" hint={STATIONARY.hint}>
          <Toggle checked={prefs.stationaryClasses} onChange={(v) => void setMachinePrefs({ stationaryClasses: v })} label={prefs.stationaryClasses ? STATIONARY.yes : STATIONARY.no} data-testid="pref-stationary" />
        </Field>
      )}
    </Section>
  )
}
