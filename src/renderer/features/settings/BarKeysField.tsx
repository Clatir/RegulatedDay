/**
 * „Skróty paska” in the settings of this computer (D1116): the global shortcuts of the bar's main button, „Dalej” and „Przedłuż +15” – one field each, empty at the
 * start and to switch it off. A typed one is checked before it is sent (`ownKeyRefusal`: the app's other shortcuts, AltGr); under a set one only why it does not work.
 */
import { BAR_KEY_LABEL } from '@shared/barKeyAct'
import { BAR_KEYS } from '@shared/machine'
import { CommitField } from '../../components/fields'
import { useBarShortcuts } from '../../store/cases'
import { setMachinePrefs, useMachine } from '../../store/machine'
import { barKeyNote, ownKeyRefusal, parseBarKey, quickKeyShown } from './quickKey'

export function BarKeysField() {
  const prefs = useMachine((s) => s.prefs)
  const states = useBarShortcuts()
  return (
    <div className="flex flex-col gap-1.5">
      {BAR_KEYS.map((k) => {
        const key = prefs.barKeys[k]
        // The state of the keys shown – not the one of the keys just changed, before the main process said the new one.
        const note = states?.[k]?.key === key ? barKeyNote(states[k]) : null
        return (
          <div key={k} className="flex flex-col gap-0.5">
            <div className="flex items-start gap-2">
              <span className="w-[92px] shrink-0 pt-1 text-[12.5px] leading-snug text-muted">{BAR_KEY_LABEL[k]}</span>
              <CommitField
                value={key}
                onCommit={(next) => void setMachinePrefs({ barKeys: { ...useMachine.getState().prefs.barKeys, [k]: next } })}
                parse={parseBarKey}
                check={(next) => (next ? ownKeyRefusal(next, k, prefs) : null)}
                format={(x) => (x ? quickKeyShown(x) : '')}
                placeholder="brak"
                errorPlacement="below"
                shellClassName="w-[170px]"
                aria-label={`Skrót paska: ${BAR_KEY_LABEL[k]}`}
                data-testid={`pref-bar-key-${k}`}
              />
            </div>
            {note && (
              <span className="max-w-[270px] text-[12px] leading-snug text-rose" role="alert" data-testid={`pref-bar-key-${k}-note`}>
                {note}
              </span>
            )}
          </div>
        )
      })}
    </div>
  )
}
