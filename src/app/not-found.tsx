import Link from "next/link";
export default function Missing() {
  return (
    <main className="empty">
      <h1>Page not found</h1>
      <Link href="/">Back to projects</Link>
    </main>
  );
}
