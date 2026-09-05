import "server-only";

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export type IneaPdfInput = {
  signatureId: string;
  fullName: string;
  rg: string;
  cpf: string;
  phone: string;
  guideName: string;
  guideRegistration?: string | null;
  visitDate: string;
  signedAt: string;
  documentHash: string;
  signaturePng: Uint8Array;
};

const TEMPLATE_PATH = path.join(
  process.cwd(),
  "src",
  "assets",
  "contracts",
  "inea-saco-bravo-anexo-ii.pdf",
);

export async function sourceIneaDocumentHash() {
  return createHash("sha256").update(await readFile(TEMPLATE_PATH)).digest("hex");
}

export async function generateIneaSignedPdf(input: IneaPdfInput) {
  const template = await readFile(TEMPLATE_PATH);
  const pdf = await PDFDocument.load(template);
  if (pdf.getPageCount() !== 2) {
    throw new Error("Modelo oficial do INEA inválido");
  }

  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const signature = await pdf.embedPng(input.signaturePng);
  const [firstPage, secondPage] = pdf.getPages();

  // Mantém as linhas e os rótulos do formulário oficial visíveis. Os dados são
  // posicionados logo acima da linha-base, como em um formulário preenchido.
  drawLineField(firstPage, 72, 621, 259, input.fullName, regular, 8.2);
  drawLineField(firstPage, 44, 608, 152, input.rg, regular, 7.8);
  drawLineField(firstPage, 274, 608, 200, input.cpf, regular, 7.8);
  drawPhoneField(firstPage, input.phone, regular);

  const signedDate = new Date(input.signedAt).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "America/Sao_Paulo",
  });
  secondPage.drawRectangle({
    x: 128,
    y: 362,
    width: 355,
    height: 21,
    color: rgb(1, 1, 1),
  });
  secondPage.drawText(safePdfText(`Paraty, ${signedDate}.`), {
    x: 165,
    y: 368,
    size: 10,
    font: regular,
    color: rgb(0, 0, 0),
  });

  const signatureScale = Math.min(205 / signature.width, 38 / signature.height);
  secondPage.drawImage(signature, {
    x: 195,
    y: 326,
    width: signature.width * signatureScale,
    height: signature.height * signatureScale,
  });
  const visitorLine = `Visitante: ${input.fullName}`;
  secondPage.drawText(safePdfText(visitorLine), {
    x: centeredX(visitorLine, regular, 8.2, 298),
    y: 276,
    size: 8.2,
    font: regular,
    color: rgb(0.08, 0.08, 0.08),
  });

  const guide = input.guideRegistration
    ? `${input.guideName} - credencial ${input.guideRegistration}`
    : input.guideName;
  secondPage.drawText(safePdfText(`Guia responsável: ${guide}`), {
    x: 52,
    y: 264,
    size: 7.3,
    font: bold,
    color: rgb(0.1, 0.16, 0.23),
  });
  secondPage.drawText(safePdfText(`Visita programada: ${formatVisitDate(input.visitDate)}`), {
    x: 52,
    y: 252,
    size: 7.1,
    font: regular,
    color: rgb(0.15, 0.18, 0.22),
  });
  secondPage.drawText(
    safePdfText(`Assinatura eletrônica: ${formatDateTime(input.signedAt)} | Protocolo ${input.signatureId}`),
    { x: 52, y: 240, size: 6.7, font: regular, color: rgb(0.15, 0.18, 0.22) },
  );
  secondPage.drawText(safePdfText(`Integridade SHA-256: ${input.documentHash}`), {
    x: 52,
    y: 228,
    size: 5.8,
    font: regular,
    color: rgb(0.25, 0.27, 0.3),
  });

  pdf.setTitle("Termo de Responsabilidade e Reconhecimento de Risco - Saco Bravo");
  pdf.setAuthor("Mais Trilha Menos Estresse");
  pdf.setSubject("Anexo II da Resolução INEA nº 192/2019 preenchido eletronicamente");
  pdf.setCreationDate(new Date(input.signedAt));
  pdf.setModificationDate(new Date(input.signedAt));
  return Buffer.from(await pdf.save({ useObjectStreams: false }));
}

function drawLineField(
  page: ReturnType<PDFDocument["getPage"]>,
  x: number,
  y: number,
  width: number,
  value: string,
  font: Awaited<ReturnType<PDFDocument["embedFont"]>>,
  maxSize: number,
) {
  const text = safePdfText(value);
  let size = maxSize;
  while (size > 6 && font.widthOfTextAtSize(text, size) > width - 4) size -= 0.25;
  page.drawText(text, {
    x,
    y,
    size,
    font,
    color: rgb(0.03, 0.04, 0.05),
  });
}

function drawPhoneField(
  page: ReturnType<PDFDocument["getPage"]>,
  value: string,
  font: Awaited<ReturnType<PDFDocument["embedFont"]>>,
) {
  const digits = String(value || "").replace(/\D/g, "");
  const hasCountryCode = digits.length > 11 && digits.startsWith("55");
  const localDigits = hasCountryCode ? digits.slice(2) : digits;
  const ddd = localDigits.slice(0, 2);
  const subscriber = localDigits.slice(2);
  const formattedSubscriber = subscriber.length === 9
    ? `${subscriber.slice(0, 5)}-${subscriber.slice(5)}`
    : subscriber.length === 8
      ? `${subscriber.slice(0, 4)}-${subscriber.slice(4)}`
      : subscriber;

  if (ddd) {
    const dddSize = 6.2;
    const dddCenter = 56;
    page.drawText(ddd, {
      x: dddCenter - font.widthOfTextAtSize(ddd, dddSize) / 2,
      y: 594,
      size: dddSize,
      font,
      color: rgb(0.03, 0.04, 0.05),
    });
  }
  drawLineField(page, 73, 594, 115, formattedSubscriber || value, font, 7.8);
}

function centeredX(value: string, font: Awaited<ReturnType<PDFDocument["embedFont"]>>, size: number, center: number) {
  return Math.max(165, center - font.widthOfTextAtSize(safePdfText(value), size) / 2);
}

function safePdfText(value: string) {
  return String(value || "")
    .replace(/[–—]/g, "-")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[^\u0020-\u00FF]/g, "");
}

function formatDateTime(value: string) {
  return new Date(value).toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "medium",
    timeZone: "America/Sao_Paulo",
  });
}

function formatVisitDate(value: string) {
  return new Date(`${value}T12:00:00`).toLocaleDateString("pt-BR");
}
