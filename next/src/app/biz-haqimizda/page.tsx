import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { entries, getCollection, mediaUrl, TeamMember } from "@/lib/strapi";

export const metadata: Metadata = {
  title: "Biz haqimizda — Avtochexol.uz",
  description: "Avtochexol.uz ustaxonasi jamoasi, tajribasi va bog‘lanish ma’lumotlari.",
};

export const instant = false;

export default async function AboutPage() {
  const members = entries<TeamMember>(
    await getCollection("team-members?populate[photo]=true&sort[0]=sortOrder:asc&pagination[pageSize]=100"),
  );

  return (
    <main className="content-page">
      <header className="article-topbar">
        <Link className="logo" href="/">AVTO<span>CHEXOL</span><small>.UZ</small></Link>
        <nav className="content-page-nav" aria-label="Asosiy menyu">
          <Link href="/foto-albom">Fotoalbom</Link>
          <Link href="/biz-haqimizda" aria-current="page">Biz haqimizda</Link>
          <Link href="/">Bosh sahifa</Link>
        </nav>
      </header>
      <section className="about-page-content">
        <span className="eyebrow">AVTOCHEXOL.UZ · ANGOR</span>
        <h1>Biz haqimizda</h1>
        <p className="about-intro">
          Jamoamiz va xizmatlarimiz haqida bilib oling. Savollaringiz bo‘lsa, xodimlarimiz bilan bog‘laning.
        </p>
        {members.length ? (
          <div className="team-grid">
            {members.map((member) => {
              const photo = mediaUrl(member.photo);
              return (
                <article className="team-card" key={member.documentId ?? member.id}>
                  {photo ? (
                    <Image
                      className="team-photo"
                      src={photo}
                      alt={member.name}
                      width={720}
                      height={720}
                      unoptimized
                    />
                  ) : (
                    <div className="team-photo-placeholder" aria-hidden="true">{member.name.slice(0, 1)}</div>
                  )}
                  <div className="team-card-content">
                    <h2>{member.name}</h2>
                    <p className="team-position">{member.position}</p>
                    {member.experience && <p className="team-experience">Tajriba: {member.experience}</p>}
                    {member.bio && <p className="team-bio">{member.bio}</p>}
                    <div className="team-links">
                      {member.phone && <a href={`tel:${member.phone}`}>☎ Qo‘ng‘iroq</a>}
                      {member.instagramUrl && (
                        <a
                          className="team-social-link team-social-instagram"
                          href={member.instagramUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`${member.name} — Instagram`}
                          title="Instagram"
                        >
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
                            <circle cx="12" cy="12" r="4" />
                            <circle className="instagram-dot" cx="17.5" cy="6.8" r="1" />
                          </svg>
                        </a>
                      )}
                      {member.telegramUrl && (
                        <a
                          className="team-social-link team-social-telegram"
                          href={member.telegramUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`${member.name} — Telegram`}
                          title="Telegram"
                        >
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M21.7 3.2 18.5 20c-.2 1.2-.9 1.5-1.8.9l-5-3.7-2.4 2.3c-.3.3-.5.5-1 .5l.4-5.1 9.3-8.4c.4-.4-.1-.6-.6-.2L6 13.5l-4.9-1.6c-1.1-.3-1.1-1.1.2-1.6L20.4 2.8c1-.4 1.8.2 1.3.4Z" />
                          </svg>
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <p className="about-empty">Jamoa ma’lumotlari tez orada qo‘shiladi.</p>
        )}
      </section>
    </main>
  );
}
