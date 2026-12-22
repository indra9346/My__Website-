import { Check } from 'lucide-react';
import { AdminPage, Choice, Panel, SwitchRow } from '@/components/admin/site/parts';
import { useSettingsSaver } from '@/components/admin/site/useSettingsSaver';
import { useSiteSettings } from '@/context/SiteSettingsContext';
import type { ThemeOptions } from '@/lib/siteSettings';

const THEMES = [
  { light: true, name: 'Light gold', note: 'Very light gold to smokey white', background: 'linear-gradient(135deg,#fbefc9,#f7f6f3)', line: '#a87a18', ink: '#2a2417' },
  { light: false, name: 'Original dark', note: 'Navy with cyan', background: 'linear-gradient(135deg,#0f172a,#16213c)', line: '#03e9f4', ink: '#f8fafc' },
];

const AdminThemes = () => {
  const { visibility, theme, loaded, ready } = useSiteSettings();
  const saveVisibility = useSettingsSaver('visibility');
  const saveTheme = useSettingsSaver('theme');
  const locked = !loaded || !ready || saveVisibility.isPending || saveTheme.isPending;
  const set = <K extends keyof ThemeOptions>(key: K, value: ThemeOptions[K]) => saveTheme.mutate({ ...theme, [key]: value });

  return (
    <AdminPage title="Themes" intro="Choose the look of your whole site, this admin included. Changes are saved at once.">
      <Panel title="Theme">
        <div className="grid gap-4 sm:grid-cols-2">
          {THEMES.map((item) => {
            const active = visibility.lightGoldTheme === item.light;
            return (
              <button
                key={item.name}
                type="button"
                aria-pressed={active}
                disabled={locked}
                onClick={() => !active && saveVisibility.mutate({ ...visibility, lightGoldTheme: item.light })}
                className={`rounded-xl border-2 p-4 text-left transition-colors disabled:cursor-not-allowed ${active ? 'border-primary' : 'border-border hover:border-gray-600'}`}
                style={{ background: item.background, color: item.ink }}
              >
                <span className="mb-10 block h-1.5 w-14 rounded-full" style={{ background: item.line }} />
                <span className="flex items-center gap-2 font-semibold">
                  {item.name} {active && <Check size={16} aria-label="In use" />}
                </span>
                <span className="text-sm opacity-80">{item.note}</span>
              </button>
            );
          })}
        </div>
        <div className="mt-5">
          <Choice label="Strength of the gold" value={theme.goldStrength} disabled={locked || !visibility.lightGoldTheme} onChange={(value) => set('goldStrength', value)}
            options={[{ value: 'soft', label: 'Very light' }, { value: 'medium', label: 'Light' }, { value: 'rich', label: 'Warm' }]} />
        </div>
      </Panel>

      <Panel title="3D look">
        <SwitchRow label="Silk waves in the background" checked={visibility.background3d} disabled={locked} onChange={(on) => saveVisibility.mutate({ ...visibility, background3d: on })} />
        <SwitchRow label="3D tilt on project cards" checked={visibility.cardTilt} disabled={locked} onChange={(on) => saveVisibility.mutate({ ...visibility, cardTilt: on })} />
        <div className="mt-5 grid gap-5 sm:grid-cols-3">
          <Choice label="Strength" value={theme.patternStrength} disabled={locked || !visibility.background3d} onChange={(value) => set('patternStrength', value)}
            options={[{ value: 'soft', label: 'Soft' }, { value: 'medium', label: 'Medium' }, { value: 'rich', label: 'Rich' }]} />
          <Choice label="Size of the folds" value={theme.patternSize} disabled={locked || !visibility.background3d} onChange={(value) => set('patternSize', value)}
            options={[{ value: 'small', label: 'Small' }, { value: 'medium', label: 'Medium' }, { value: 'large', label: 'Large' }]} />
          <Choice label="Movement" value={theme.patternMotion} disabled={locked || !visibility.background3d} onChange={(value) => set('patternMotion', value)}
            options={[{ value: 'still', label: 'Still' }, { value: 'calm', label: 'Calm' }, { value: 'lively', label: 'Lively' }]} />
        </div>
      </Panel>

      <Panel title="Cards">
        <SwitchRow label="Small cards" note="Off brings back the original large cards." checked={visibility.compactCards} disabled={locked} onChange={(on) => saveVisibility.mutate({ ...visibility, compactCards: on })} />
      </Panel>
    </AdminPage>
  );
};

export default AdminThemes;
