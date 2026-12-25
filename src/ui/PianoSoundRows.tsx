import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useSoundfont } from '../audio/soundfont/store'
import { chosenPresetKey } from '../audio/soundfont/sync'
import { listedCount, presetMenu } from '../audio/soundfont/presetMenu'
import { pickAndImportSoundfont, type ActionResult } from '../projects/actions'
import { useStore } from '../store'
import { trackPresetKey } from '../audio/trackSoundfonts'
import { Icon, MenuItem, MenuPopover, MenuSection, MenuSelect, MenuSeparator, SubmenuTrigger } from './kit'
import { showAlert } from './confirm'
import { ScopeNote, SearchableBlock } from './controls'

/** The SoundFont is the piano: loaded, and chosen over the built-in one. */
export function useSoundfontPlays(): boolean {
  const loaded = useSoundfont((s) => s.file !== null)
  const active = useStore((s) => s.settings.soundfontActive)
  return loaded && active
}

/** Settings that go in one undo entry with the change they belong to, like the Inspector's other rows. */
function commit(patch: { soundfontActive?: boolean; soundfontPreset?: string | null }) {
  const s = useStore.getState()
  s.beginSettingsEdit()
  s.updateSettings(patch)
  s.endSettingsEdit()
}

function FieldRow({ label, children, scope }: { label: string; children: ReactNode; scope?: boolean }) {
  return (
    <div className="grid gap-1.5">
      <span className="select-none truncate text-ink-muted">{label}</span>
      {children}
      {scope && <ScopeNote settingKey="soundfontActive" />}
    </div>
  )
}

async function report(result: ActionResult, fallbackTitle: string) {
  if (result.kind !== 'error') return
  await showAlert({ title: result.title ?? fallbackTitle, message: result.message, tone: 'error' })
}

/**
 * "Piano sound": the built-in piano, the loaded `.sf2`, and the actions to load, replace or remove it; below it
 * "Instrument" when the file holds more than one preset to choose from.
 */
export function PianoSoundRows() {
  const { t } = useTranslation('inspector')
  const { t: td } = useTranslation('dialogs')
  const fileName = useSoundfont((s) => s.fileName)
  const file = useSoundfont((s) => s.file)
  const loading = useSoundfont((s) => s.loading)
  const remove = useSoundfont((s) => s.clear)
  const active = useStore((s) => s.settings.soundfontActive)
  const chosen = useStore((s) => s.settings.soundfontPreset)
  const multi = useStore(s=>s.settings.multiInstrument)
  const assignments = useStore(s=>s.settings.trackPresets)
  const song = useStore(s=>s.song)
  const transport = useStore(s=>s.transport)
  const change = (patch: {multiInstrument?:boolean; trackPresets?:Record<string,string>}) => {const s=useStore.getState();s.beginSettingsEdit();try{s.updateSettings(patch)}finally{s.endSettingsEdit()}}
  const plays = file !== null && active

  const title = t('soundfont.title')
  const errorTitle = td('actions.couldNotLoadSoundfontTitle')
  const pick = () => void pickAndImportSoundfont().then((r) => report(r, errorTitle))

  const menu = file ? presetMenu(file.presets) : null
  const presetKey = file ? chosenPresetKey(file, chosen) : null

  return (
    <>
      <SearchableBlock label={title}>
        <FieldRow label={title} scope>
          <MenuSelect
            aria-label={title}
            isDisabled={loading}
            value={plays && fileName ? fileName : t('soundfont.builtIn')}
          >
            <MenuItem checked={!plays} onAction={() => commit({ soundfontActive: false })}>
              {t('soundfont.builtIn')}
            </MenuItem>
            {fileName && (
              <MenuItem checked={plays} onAction={() => commit({ soundfontActive: true })}>
                {fileName}
              </MenuItem>
            )}
            <MenuSeparator />
            <MenuItem icon={<Icon.UploadIcon />} onAction={pick}>
              {fileName ? t('soundfont.loadAnother') : t('soundfont.load')}
            </MenuItem>
            {fileName && (
              <MenuItem danger onAction={remove}>
                {t('soundfont.remove')}
              </MenuItem>
            )}
          </MenuSelect>
        </FieldRow>
      </SearchableBlock>
      {plays && file && presetKey && <SearchableBlock label="Multi-instrument MIDI"><div className="grid gap-2 text-xs"><label className="flex items-center gap-2"><input type="checkbox" checked={multi} disabled={transport==='playing'} onChange={e=>change({multiInstrument:e.target.checked})}/> Multi-instrument MIDI (GM / SF2)</label>{multi && <><p className="text-ink-muted">Auto uses MIDI program numbers and bank 128 for drums. A complete General MIDI SoundFont is recommended.</p>{song?.tracks.map((track,i)=>track.hasNotes && <label key={i} className="grid gap-1"><span>{track.name}</span><select className="w-full rounded border bg-canvas p-1 text-ink" disabled={transport==='playing'} value={assignments[String(i)] ?? ''} onChange={e=>{const next={...assignments};if(e.target.value)next[String(i)]=e.target.value;else delete next[String(i)];change({trackPresets:next})}}><option value="">Auto · {file.presets.find(p=>p.key===trackPresetKey(file,track,undefined,presetKey))?.name ?? 'Fallback'}</option>{file.presets.map(p=><option key={p.key} value={p.key}>{p.name} ({p.key})</option>)}</select>{(track.percussion || track.channel===9) && !file.presets.some(p=>p.bank===128) && <span className="text-ink-muted">This bank has no GM drum presets.</span>}</label>)}</>}</div></SearchableBlock>}
      {plays && menu && presetKey && listedCount(menu) > 1 && (
        <SearchableBlock label={t('soundfont.instrument')}>
          <FieldRow label={t('soundfont.instrument')}>
            <MenuSelect aria-label={t('soundfont.instrument')} value={menu.labelOf(presetKey)}>
              {menu.piano.length > 0 ? (
                <>
                  <MenuSection title={t('soundfont.piano')}>
                    {menu.piano.map((e) => (
                      <MenuItem key={e.key} checked={e.key === presetKey} onAction={() => commit({ soundfontPreset: e.key })}>
                        {e.label}
                      </MenuItem>
                    ))}
                  </MenuSection>
                  {menu.other.length > 0 && (
                    <>
                      <MenuSeparator />
                      <SubmenuTrigger>
                        <MenuItem textValue={t('soundfont.otherInstruments')}>{t('soundfont.otherInstruments')}</MenuItem>
                        <MenuPopover aria-label={t('soundfont.otherInstruments')} placement="end top" menuClassName="min-w-[240px]">
                          {menu.other.map((e) => (
                            <MenuItem key={e.key} checked={e.key === presetKey} onAction={() => commit({ soundfontPreset: e.key })}>
                              {e.label}
                            </MenuItem>
                          ))}
                        </MenuPopover>
                      </SubmenuTrigger>
                    </>
                  )}
                </>
              ) : (
                menu.other.map((e) => (
                  <MenuItem key={e.key} checked={e.key === presetKey} onAction={() => commit({ soundfontPreset: e.key })}>
                    {e.label}
                  </MenuItem>
                ))
              )}
            </MenuSelect>
          </FieldRow>
        </SearchableBlock>
      )}
    </>
  )
}
