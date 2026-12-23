import { useState } from "react";

/** Runs a save and keeps what went wrong, if anything, for an ErrorLine. Resolves to whether it worked. */
export function useSave() {
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  async function run(action: () => Promise<void>): Promise<boolean> {
    setSaving(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Couldn't save. Try again.");
      return false;
    } finally {
      setSaving(false);
    }
  }
  return { error, saving, run };
}
