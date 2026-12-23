/** What went wrong with a save, read out as an alert, or nothing. */
export function ErrorLine({ error }: { error: string | null }) {
  return error ? (
    <p className="errors" role="alert">
      {error}
    </p>
  ) : null;
}
