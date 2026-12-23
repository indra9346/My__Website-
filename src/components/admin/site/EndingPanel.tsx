import { Button } from '@/components/ui/button';
import { DEFAULT_SETTINGS } from '@/lib/siteSettings';
import type { EndingOptions } from '@/lib/siteSettings';
import { Choice, MediaField, Panel, Range, SwitchRow } from './parts';

/** Everything about how the intro ends: the buzzer, the smoke and water, and the watermark. */
const EndingPanel = ({ value, onChange }: { value: EndingOptions; onChange: (value: EndingOptions) => void }) => {
  const set = (patch: Partial<EndingOptions>) => onChange({ ...value, ...patch });
  const standard = () => window.confirm('Put all ending controls back to the standard ones? It is only saved when you press Save changes.') && onChange(DEFAULT_SETTINGS.avatar.ending);
  const buzzer = value.kind === 'buzzer';
  return (
    <>
      <Panel title="Ending" note="What happens after the last words. With both switches off, the person simply dissolves and the page appears.">
        <SwitchRow label="Buzzer ending" note="The person presses your logo button on the wall, a little smoke and water creeps out of its edge, then the button gives way and it all bursts out, and the page forms as the person disappears." checked={buzzer} onChange={(on) => set({ kind: on ? 'buzzer' : 'fade' })} />
        <SwitchRow label="Exit walk" note="The person walks out to the left instead of pressing the buzzer." checked={value.kind === 'walk'} onChange={(on) => set({ kind: on ? 'walk' : 'fade' })} />
        {value.kind !== 'walk' && (
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <Range label="Time to disappear" value={value.dissolveSeconds} min={0.6} max={4} step={0.1} unit=" s" onChange={(dissolveSeconds) => set({ dissolveSeconds })} />
            <Range label={buzzer ? 'Page starts to form after the burst' : 'Page starts to form after'} value={value.pageDelay} min={0} max={3} step={0.1} unit=" s" onChange={(pageDelay) => set({ pageDelay })} />
          </div>
        )}
        <Button type="button" variant="ghost" size="sm" className="mt-4" onClick={standard}>Use the standard ending</Button>
      </Panel>

      {buzzer && (
        <>
          <Panel title="Smoke, water and sound">
            <SwitchRow label="3D smoke" checked={value.smoke} onChange={(smoke) => set({ smoke })} />
            <SwitchRow label="Water and drops" checked={value.water} onChange={(water) => set({ water })} />
            <SwitchRow label="Click and smoke sound" checked={value.sound} onChange={(sound) => set({ sound })} />
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <Range label="Slow start before the burst" value={value.buildSeconds} min={0} max={6} step={0.5} unit=" s" onChange={(buildSeconds) => set({ buildSeconds })} />
              {value.smoke && <Range label="Smoke thickness" value={value.smokeStrength} min={20} max={100} step={5} unit="%" onChange={(smokeStrength) => set({ smokeStrength })} />}
              {value.smoke && <Range label="Smoke speed" value={value.smokeSpeed} min={0.7} max={2} step={0.05} unit="×" onChange={(smokeSpeed) => set({ smokeSpeed })} />}
              {value.water && <Range label="Water strength" value={value.waterStrength} min={10} max={100} step={5} unit="%" onChange={(waterStrength) => set({ waterStrength })} />}
              {value.smoke && <Choice label="Smoke colour" value={value.smokeTone} onChange={(smokeTone) => set({ smokeTone })} options={[{ value: 'white', label: 'White' }, { value: 'gold', label: 'Gold' }]} />}
            </div>
          </Panel>

          <Panel title="Watermark" note="After the press, the buzzer settles behind the page as a watermark.">
            <SwitchRow label="Show the watermark" checked={value.watermark} onChange={(watermark) => set({ watermark })} />
            {value.watermark && (
              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                <Range label="Visibility" value={value.watermarkOpacity} min={2} max={30} step={1} unit="%" onChange={(watermarkOpacity) => set({ watermarkOpacity })} />
                <Range label="Size" value={value.watermarkSize} min={20} max={100} step={2} unit="%" onChange={(watermarkSize) => set({ watermarkSize })} />
                <Choice label="Place" value={value.watermarkPlace} onChange={(watermarkPlace) => set({ watermarkPlace })} options={[{ value: 'left', label: 'Left' }, { value: 'center', label: 'Centre' }, { value: 'right', label: 'Right' }]} />
                <MediaField label="Another picture for the watermark" note="Leave empty to use the buzzer" kind="image" folder="avatar" value={value.watermarkImage} onChange={(watermarkImage) => set({ watermarkImage })} />
              </div>
            )}
          </Panel>

          <Panel title="Your own press film" note="Only needed when you change the person or the button. Film or generate the person pressing a button on a green wall, then set the moment of the press and the place of the button.">
            <div className="grid gap-5 sm:grid-cols-2">
              <MediaField label="Press film" note="Leave empty to use the standard one" kind="video" folder="avatar" value={value.clipUrl} onChange={(clipUrl) => set({ clipUrl })} />
              <MediaField label="Button picture" note="Round, with a clear background. Fits only together with a film of the same button." kind="image" folder="avatar" value={value.buzzerImage} onChange={(buzzerImage) => set({ buzzerImage })} />
              <Range label="The button is pressed at" value={value.pressAt} min={0} max={15} step={0.05} unit=" s" onChange={(pressAt) => set({ pressAt })} />
              {value.clipUrl && <Range label="Button, from the left" value={value.buzzerX} min={0} max={100} step={0.5} unit="%" onChange={(buzzerX) => set({ buzzerX })} />}
              {value.clipUrl && <Range label="Button, from the top" value={value.buzzerY} min={0} max={100} step={0.5} unit="%" onChange={(buzzerY) => set({ buzzerY })} />}
            </div>
          </Panel>
        </>
      )}
    </>
  );
};

export default EndingPanel;
