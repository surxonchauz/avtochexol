import { Suspense } from "react";
import Link from "next/link";
import LoginForm from "./login-form";

export const metadata = { title: "Biznes boshqaruvi — kirish" };

type LoginPageProps = {
  searchParams: Promise<{ access?: string; loggedOut?: string }>;
};

async function LoginNotice({ searchParams }: LoginPageProps) {
  const { access, loggedOut } = await searchParams;
  return (
    <>
      {access === "denied" && (
        <p className="business-admin-error">Bu admin hisobiga biznes boshqaruviga kirish huquqi berilmagan.</p>
      )}
      {loggedOut === "1" && <p>Hisobdan xavfsiz chiqdingiz.</p>}
    </>
  );
}

export default function BusinessAdminLoginPage(props: LoginPageProps) {
  return (
    <main className="business-admin-login-page">
      <section className="business-admin-login-card">
        <Link className="logo" href="/">AVTOCHEXOL<span>.UZ</span></Link>
        <span className="eyebrow">XUSUSIY BIZNES BOSHQARUVI</span>
        <h1>Admin panelga kirish</h1>
        <p>Strapi admin hisobingiz bilan kiring. ERP huquqi administrator tomonidan alohida beriladi.</p>
        <Suspense fallback={null}>
          <LoginNotice searchParams={props.searchParams} />
        </Suspense>
        <LoginForm />
      </section>
    </main>
  );
}
