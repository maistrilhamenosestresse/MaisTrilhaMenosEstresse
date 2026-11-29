import type { MetadataRoute } from "next";
import {SITE,noIndexEnvironment} from "@/lib/seo";
export default function robots(): MetadataRoute.Robots {
 return {rules:{userAgent:"*",allow:"/",disallow:["/admin","/api/","/album/dashboard"]},...(noIndexEnvironment?{}:{sitemap:SITE+"/sitemap.xml"})};
}
