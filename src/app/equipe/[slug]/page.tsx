import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { notFound } from "next/navigation";
import { teamMembers } from "@/components/site/team-data";

export function generateStaticParams() {
  return teamMembers.map(({ slug }) => ({ slug }));
}

export default async function TeamMemberPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const member = teamMembers.find((item) => item.slug === slug);
  if (!member) notFound();

  return <main className="site-page site-team-profile">
    <section className="site-team-profile-hero">
      <div className="site-team-profile-photo">
        <Image src={member.image} alt={member.name} fill priority sizes="(max-width: 767px) 100vw, 52vw" style={{ objectPosition: member.imagePosition }} />
        <span aria-hidden="true">{member.role}</span>
      </div>
      <div className="site-team-profile-copy">
        <Link href="/sobre#equipe" className="site-team-profile-back"><ArrowLeft size={17} /> Voltar para a equipe</Link>
        <p className="site-eyebrow">Quem faz a trilha acontecer</p>
        <h1>{member.name}</h1>
        <strong>{member.role}</strong>
        <p className="site-team-profile-intro">{member.intro}</p>
        <div className="site-team-profile-story">{member.biography.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}</div>
        <Link href="/agenda" className="site-button">Conhecer as aventuras <ArrowRight size={18} /></Link>
      </div>
    </section>
  </main>;
}
