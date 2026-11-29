import { describe, expect, it } from "vitest";
import { resolveGuideContact } from "./customer-entry";

describe("Contatos dos guias na Nivi",()=>{
 it.each([
 ["Nívia","nivia"],["Nívea","nivia"],["nivea","nivia"],["Wellington","wellington"],
 ["Falar com guia","menu"],["Quero falar com um guia","menu"],["Falar com a Nívia","nivia"],
 ["Falar com o Wellington","wellington"],["Me passa o WhatsApp da Nívea","nivia"],
 ["Nivi, quero conversar com Wellington","wellington"],["meta_guide_nivia","nivia"],
 ["meta_guide_wellington","wellington"],["iva_menu_guide","menu"],["Nívea ou Wellington","menu"],
 ["Quero falar com a Nívea e o Wellington","menu"],
 ["Quais são as próximas trilhas? ",undefined],["Wellington vai para Caparaó?",undefined],
 ["Oi Nivi",undefined],["Quero reservar a trilha teste",undefined]
 ] as const)("reconhece %s",(text,target)=>expect(resolveGuideContact(text)).toBe(target));
});
