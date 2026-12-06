import Link from 'next/link';

// Teljes képernyős 404 (a fejlécet is eltakarja), a /404 oldal és a not-found is ezt használja.
export default function NotFoundView() {
  return (
    <div className="nfPage" role="main">
      <div className="nfBox">
        <h1 className="nfCode">404</h1>
        <p className="nfText">Ez az oldal nem található.</p>
        <Link href="/" className="nfBtn">Vissza a főoldalra</Link>
      </div>
    </div>
  );
}
