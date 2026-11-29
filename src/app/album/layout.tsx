import {publicMetadata} from "@/lib/seo";
export const metadata = publicMetadata("/album","Álbum de fotos | Mais Trilha Menos Estresse","Acesse as fotos das suas aventuras com o Mais Trilha Menos Estresse.",{index:false});
export default function Layout({children}:{children:React.ReactNode}){return <>{children}</>}
