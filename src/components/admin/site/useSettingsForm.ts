import { useEffect, useState } from 'react';

/** A form over saved settings: follows them until something is edited, and warns before unsaved work is lost. */
export const useSettingsForm = <T,>(saved: T) => {
  const [form, setForm] = useState(saved);
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (!dirty) setForm(saved);
  }, [saved, dirty]);
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const change = (patch: Partial<T>) => {
    setForm((current) => ({ ...current, ...patch }));
    setDirty(true);
  };
  return { form, change, dirty, saved: () => setDirty(false) };
};
