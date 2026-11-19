import Link from "next/link";

export default function NotFound() {
  return (
    <main className="not-found-page">
      <span className="eyebrow">404 · TOPILMADI</span>
      <h1>Bu sahifa topilmadi.</h1>
      <p>Havola eskirgan yoki maqola o‘chirilgan bo‘lishi mumkin.</p>
      <Link className="button" href="/">Bosh sahifaga qaytish</Link>
    </main>
  );
}
