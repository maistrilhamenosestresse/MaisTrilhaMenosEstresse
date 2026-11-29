import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { teamMembers } from "./team-data";

const journeyPath = "M 22 50 C 92 18, 154 82, 234 50 S 380 22, 458 50 S 580 78, 698 50";

export default function TeamJourney() {
  return <>
    <div className="site-about-journey-line site-team-journey" aria-label="Integrantes da equipe">
      <svg className="site-team-journey-svg" viewBox="0 0 720 100" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <filter id="team-energy-glow" x="-80%" y="-300%" width="260%" height="700%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>
        <path className="site-team-trail-base" d={journeyPath} />
        <path className="site-team-trail-glow" d={journeyPath} pathLength="100" />
        <g className="site-team-energy-particles">
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((particle) => <circle key={particle} className={`site-team-particle is-${particle + 1}`} r={particle % 4 === 0 ? 2.1 : particle % 3 === 0 ? 1.55 : 1.05}>
            <animateMotion dur="6.5s" begin={`${particle * -0.045}s`} repeatCount="indefinite" path={journeyPath} />
          </circle>)}
        </g>
        <circle className="site-team-energy-halo" r="11" filter="url(#team-energy-glow)"><animateMotion dur="6.5s" repeatCount="indefinite" path={journeyPath} /></circle>
        <circle className="site-team-energy-point" r="5.2" filter="url(#team-energy-glow)"><animateMotion dur="6.5s" repeatCount="indefinite" path={journeyPath} /></circle>
      </svg>
      {teamMembers.map((member, index) => <div className={`site-team-marker is-${index + 1}`} key={member.slug}>
        <Link href={`/equipe/${member.slug}`} aria-label={`Conhecer ${member.name}, ${member.role}`}>
          <span>{String(index + 1).padStart(2, "0")}</span>
          <span className="site-team-popover">
            <span className="site-team-popover-photo"><Image src={member.image} alt="" fill sizes="170px" style={{ objectPosition: member.imagePosition }} /></span>
            <b>{member.name}</b><small>{member.role}</small><em>Conhecer história <ArrowRight size={13} /></em>
          </span>
        </Link>
      </div>)}
    </div>
    <Link className="site-team-journey-button" href="/equipe/nivia-maria">Conheça a história da Nívea <ArrowRight size={18} /></Link>
  </>;
}
