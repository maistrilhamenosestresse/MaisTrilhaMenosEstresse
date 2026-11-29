import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Mail, ShieldCheck } from "lucide-react";

const email = "maistrilhamenosestresse@gmail.com";
const requestUrl = "mailto:" + email + "?subject=" + encodeURIComponent("Solicitação de exclusão de dados pessoais") + "&body=" + encodeURIComponent("Olá, Mais Trilha Menos Estresse.\n\nSolicito a exclusão dos meus dados pessoais, quando legalmente cabível.\nNome:\nE-mail cadastrado (se houver):\nCanal utilizado (site, WhatsApp, Facebook ou Instagram):\nDados cuja exclusão solicito:\n\n");

export const metadata: Metadata = {
  title: "Exclusão de dados pessoais | Mais Trilha Menos Estresse",
  description: "Saiba como solicitar a exclusão de seus dados pessoais tratados pelo Mais Trilha Menos Estresse, inclusive no atendimento pelo WhatsApp e pela Nivi.",
  alternates: { canonical: "https://www.maistrilhasmenosestresse.com/exclusao-de-dados" },
  robots: { index: false, follow: true },
};

export default function DataDeletionPage() {
  return (
    <main className="site-page min-h-screen bg-[#F4F1E9] px-4 pb-16 pt-28 text-[#132431] sm:px-6 md:pt-32">
      <div className="mx-auto max-w-3xl">
        <Link href="/termos-de-uso#privacidade" className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#DEDCD4] bg-white px-4 py-2 text-sm font-bold text-[#53615D] hover:bg-[#EBE8E0]">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Política de Privacidade
        </Link>
        <header className="rounded-[2rem] border border-[#DEDCD4] bg-[#ebe8e0] p-6 sm:p-9">
          <ShieldCheck className="mb-4 h-10 w-10 text-[#B94912]" aria-hidden="true" />
          <p className="text-xs font-black uppercase tracking-widest text-[#B94912]">Privacidade e transparência</p>
          <h1 className="mt-3 text-3xl font-black leading-tight sm:text-5xl">Exclusão de dados pessoais</h1>
          <p className="mt-4 leading-relaxed text-[#53615D]">Instruções para solicitar a exclusão de dados pessoais tratados pelo Mais Trilha Menos Estresse em seu site, aplicativos e canais de atendimento, incluindo a Nivi no WhatsApp e integrações com serviços da Meta, quando utilizados.</p>
        </header>
        <div className="mt-6 space-y-5">
          <section className="rounded-3xl border border-[#DEDCD4] bg-white p-6 sm:p-8" aria-labelledby="solicitar">
            <h2 id="solicitar" className="text-2xl font-black">Como solicitar</h2>
            <ol className="mt-4 list-decimal space-y-3 pl-5 text-sm leading-relaxed sm:text-base">
              <li>Envie um e-mail para <a className="break-all font-bold underline" href={"mailto:" + email}>{email}</a>, com o assunto “Solicitação de exclusão de dados pessoais”.</li>
              <li>Informe seu nome, o e-mail associado ao cadastro (se houver), o canal pelo qual utilizou nossos serviços e quais dados deseja excluir. Se o atendimento ocorreu no WhatsApp, informe o número associado à conversa somente quando necessário para localizar seus dados.</li>
              <li>A equipe poderá solicitar uma confirmação de identidade proporcional à solicitação, por um canal seguro, para impedir a exclusão indevida de dados de terceiros.</li>
              <li>Após analisar a solicitação, comunicaremos por e-mail as providências adotadas, eventual necessidade de informações adicionais e os motivos de qualquer retenção legalmente necessária.</li>
            </ol>
            <p className="mt-5 rounded-2xl bg-[#F4F1E9] p-4 text-sm leading-relaxed">Não envie senhas, códigos de autenticação, dados completos de cartão ou documentos de identidade no primeiro contato. O exercício dos direitos do titular é gratuito, nos termos da LGPD.</p>
            <a href={requestUrl} className="mt-6 inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#132431] px-6 py-3 text-center font-bold text-white hover:bg-[#29414e]">
              <Mail className="h-5 w-5" aria-hidden="true" /> Solicitar exclusão por e-mail
            </a>
          </section>
          <section className="rounded-3xl border border-[#DEDCD4] bg-white p-6 sm:p-8">
            <h2 className="text-xl font-black">Quais dados podem ser excluídos?</h2>
            <p className="mt-3 leading-relaxed">A solicitação pode abranger dados do cadastro, informações de contato, registros de atendimento e preferências, bem como dados pessoais recebidos por integrações da Meta, quando existentes e sob nosso controle. Avaliaremos a eliminação ou anonimização dos dados desnecessários, excessivos ou tratados em desconformidade com a LGPD, e dos dados tratados com consentimento quando cabível.</p>
          </section>
          <section className="rounded-3xl border border-[#DEDCD4] bg-white p-6 sm:p-8">
            <h2 className="text-xl font-black">Prazos e conservação legal</h2>
            <p className="mt-3 leading-relaxed">A solicitação será analisada e respondida nos prazos aplicáveis da legislação e da regulamentação de proteção de dados. Alguns registros de compras, contratos, pagamentos e obrigações fiscais podem precisar ser conservados quando houver fundamento legal, inclusive para cumprimento de obrigações ou exercício regular de direitos. Informaremos as razões da conservação, quando aplicável.</p>
            <p className="mt-3 leading-relaxed">A exclusão do cadastro pode impedir o acesso a funcionalidades vinculadas à conta. Ela não cancela automaticamente reservas ou contratos em vigor.</p>
          </section>
          <section className="rounded-3xl border border-[#DEDCD4] bg-white p-6 sm:p-8">
            <h2 className="text-xl font-black">Dados mantidos por outras plataformas</h2>
            <p className="mt-3 leading-relaxed">Este procedimento refere-se aos dados tratados pelo Mais Trilha Menos Estresse. Para apagar informações mantidas pela própria Meta, pelo WhatsApp ou por outros serviços independentes, utilize também as configurações de privacidade e os canais de atendimento dessas plataformas. Quando aplicável, comunicaremos aos agentes de tratamento com os quais compartilhamos dados as providências previstas na LGPD.</p>
            <p className="mt-4 text-sm leading-relaxed">Consulte nossa <Link href="/termos-de-uso#privacidade" className="font-bold underline">Política de Privacidade</Link> e a <a href="https://www.gov.br/anpd/pt-br/assuntos/titular-de-dados-1/direito-dos-titulares" className="font-bold underline">orientação da ANPD sobre os direitos dos titulares</a>. Se não conseguir exercer seus direitos junto à empresa, você pode recorrer à ANPD pelos canais oficiais.</p>
          </section>
        </div>
      </div>
    </main>
  );
}
