import type { Metadata } from "next";
export const SITE = "https://www.maistrilhasmenosestresse.com";
export const BRAND = "Mais Trilha Menos Estresse";
export const SOCIAL_IMAGE = "/assets/compartilhar-maistrilha-v2.jpg";
export const noIndexEnvironment = process.env.SEO_NOINDEX === "true" || process.env.VERCEL_ENV === "preview" || [process.env.VERCEL_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL].some(v => /(^|\.)teste-9313(?:[.-]|$)/i.test(v || ""));
export const publicMetadata = (path: string, title: string, description: string, options: {index?: boolean;image?:string} = {}): Metadata => {
  const url = SITE + (path === "/" ? "/" : path);
  const previewOrigin = SITE;
  const image = new URL(options.image || SOCIAL_IMAGE, previewOrigin).toString();
  const socialUrl = previewOrigin + (path === "/" ? "/" : path);
  const index = !noIndexEnvironment && options.index !== false;
  return { title, description, alternates:{canonical:url}, robots:{index,follow:true},
    openGraph:{title,description,url:socialUrl,siteName:BRAND,locale:"pt_BR",type:"website",images:[options.image ? {url:image,alt:title} : {url:image,width:1200,height:630,type:"image/jpeg",alt:`${BRAND} — Trilhas, cachoeiras e expedições`}]},
    twitter:{card:"summary_large_image",title,description,images:[image]} };
};
export const jsonLd = (data: unknown) => JSON.stringify(data).replace(/</g,"\\u003c");
