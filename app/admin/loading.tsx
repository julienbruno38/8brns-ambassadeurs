/** Affiché immédiatement pendant que la page se charge. */
export default function Loading() {
  return (
    <div className="stack skeleton" role="status" aria-label="Chargement">
      <div style={{ height: 44 }} />
      <div style={{ height: 110 }} />
      <div style={{ height: 320 }} />
    </div>
  );
}
