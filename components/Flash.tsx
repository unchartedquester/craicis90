export default function Flash({ error, msg }: { error?: string; msg?: string }) {
  if (!error && !msg) return null;
  return <p className={error ? "flash flash-error" : "flash"}>{error || msg}</p>;
}
