import { AdminPage, Panel, SwitchRow } from '@/components/admin/site/parts';
import { useSettingsSaver } from '@/components/admin/site/useSettingsSaver';
import { useSiteSettings } from '@/context/SiteSettingsContext';
import type { Visibility } from '@/lib/siteSettings';

const GROUPS: { title: string; items: { key: keyof Visibility; label: string; note: string }[] }[] = [
  {
    title: 'Look of the site',
    items: [
      { key: 'lightGoldTheme', label: 'Light gold theme', note: 'Very light gold to smokey white on every page. Off brings back the original dark look.' },
      { key: 'background3d', label: '3D background', note: 'Soft silk waves behind the page.' },
      { key: 'cardTilt', label: '3D tilt on project cards', note: 'Cards lean towards the mouse pointer.' },
      { key: 'compactCards', label: 'Small cards, no extra space', note: 'Off brings back the original large cards and wide gaps.' },
    ],
  },
  {
    title: 'Features',
    items: [
      { key: 'homeFlag', label: 'You on the tower with the flag', note: 'The scene on the home page. What the flag shows is set on the Flag page.' },
      { key: 'chatBot', label: 'I logo assistant', note: 'The chat button in the corner. Its words and answers are set on the Assistant page.' },
      { key: 'avatarIntro', label: 'Avatar intro', note: 'The introduction on the home page and its “Play my intro” button.' },
      { key: 'projectAds', label: 'AI ads on projects', note: 'The “AI ads” button on project cards. Each ad also has its own switch.' },
      { key: 'aiContent', label: 'Video Content page', note: 'The page of looping videos and its buttons in the top bar and on the home page.' },
      { key: 'aiModeButton', label: '“Go Into AI Mode” button', note: 'In the top bar and on the home page.' },
      { key: 'aiCorePanel', label: 'Box in the About section', note: 'The flag, AI Core box, picture or video beside your experience. Chosen on the About box page.' },
    ],
  },
];

const AdminVisibility = () => {
  const { visibility, loaded, ready } = useSiteSettings();
  const save = useSettingsSaver('visibility');
  return (
    <AdminPage title="Show or hide" intro="Switch each feature on or off for visitors. A change is saved as soon as you move the switch.">
      {GROUPS.map((group) => (
        <Panel key={group.title} title={group.title}>
          {group.items.map((item) => (
            <SwitchRow
              key={item.key}
              label={item.label}
              note={item.note}
              checked={visibility[item.key]}
              disabled={!loaded || !ready || save.isPending}
              onChange={(on) => save.mutate({ ...visibility, [item.key]: on })}
            />
          ))}
        </Panel>
      ))}
    </AdminPage>
  );
};

export default AdminVisibility;
