import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/components/ui/use-toast';
import { SETTINGS_QUERY_KEY, saveSettings } from '@/lib/siteSettings';
import type { SettingsGroup, SettingsResult, SiteSettings } from '@/lib/siteSettings';

/** Saves one group of settings. The switch moves at once and moves back if the save fails. */
export const useSettingsSaver = <K extends SettingsGroup>(group: K) => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (value: SiteSettings[K]) => saveSettings(group, value),
    onMutate: async (value) => {
      await queryClient.cancelQueries({ queryKey: SETTINGS_QUERY_KEY });
      const before = queryClient.getQueryData<SettingsResult>(SETTINGS_QUERY_KEY);
      if (before) {
        queryClient.setQueryData<SettingsResult>(SETTINGS_QUERY_KEY, { ...before, settings: { ...before.settings, [group]: value } });
      }
      return { before };
    },
    onError: (error: Error, _value, context) => {
      if (context?.before) queryClient.setQueryData(SETTINGS_QUERY_KEY, context.before);
      toast({ title: 'Not saved', description: error.message, variant: 'destructive' });
    },
    onSuccess: () => toast({ title: 'Saved', description: 'The change is live on your site.' }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: SETTINGS_QUERY_KEY }),
  });
};
