import Link from "next/link";
export default function NotFound() {
  return (
    <div className="narrow empty">
      <h1>Ah no, that&apos;s not here.</h1>
      <p>It may be waiting for review, or it was taken down.</p>
      <Link href="/" className="btn">Back to the feed</Link>
    </div>
  );
}
