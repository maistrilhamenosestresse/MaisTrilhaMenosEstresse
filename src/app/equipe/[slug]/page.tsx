import Image from "next/image";
import { BRAND, SITE, publicMetadata, jsonLd } from "@/lib/seo";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { notFound } from "next/navigation";
import { teamMembers } from "@/components/site/team-data";

export function generateStaticParams() {
  return teamMembers.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({params}:{params:Promise<{slug:string}>}) {
 const {slug}=await params;const member=teamMembers.find(x=>x.slug===slug);
 if(!member)return {title:"Integrante não encontrado",robots:{index:false,follow:true}};
 const founder=slug==="nivia-maria";
 return publicMetadata("/equipe/"+slug, founder?"Nívea Maria | Guia e fundadora do Mais Trilha":member.name+" | "+member.role+" - "+BRAND,
 founder?"Conheça a história de Nívea Maria, guia e fundadora do Mais Trilha Menos Estresse, e descubra como o ecoturismo transformou sua vida.":member.intro,{index:founder,image:member.image});
}
export default async function TeamMemberPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const member = teamMembers.find((item) => item.slug === slug);
  if (!member) notFound();

  return <main className="site-page site-team-profile">
    {slug==="nivia-maria" && <script type="application/ld+json" dangerouslySetInnerHTML={{__html:jsonLd({"@context":"https://schema.org","@type":"ProfilePage",url:SITE+"/equipe/nivia-maria",mainEntity:{"@type":"Person","@id":SITE+"/equipe/nivia-maria#person",name:member.name,jobTitle:"Guia e fundadora",image:SITE+member.image,description:member.intro,worksFor:{"@id":SITE+"/#organization"}}})}} />}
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
