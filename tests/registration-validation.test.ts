/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

import { describe, expect, it } from "vitest";
import { isValidCpf, validateRegistrationInput } from "../src/lib/registration-validation";

const validRegistration = {
  full_name: "Pessoa de Teste",
  email: "pessoa@example.com",
  cpf: "529.982.247-25",
  rg: "MG-12.345.678",
  birth_date: "1990-01-10",
  phone: "31999999999",
  emergency_contact_name: "Contato de Teste",
  emergency_contact_phone: "31988888888",
  signature_url: "s3://assinatura",
  accepted_terms: true,
};

describe("cadastro", () => {
  it("valida CPF com dígitos verificadores", () => {
    expect(isValidCpf(validRegistration.cpf)).toBe(true);
    expect(isValidCpf("111.111.111-11")).toBe(false);
  });

  it("aceita uma ficha completa", () => {
    expect(validateRegistrationInput(validRegistration)).toBeNull();
  });

  it("exige aceite e assinatura", () => {
    expect(validateRegistrationInput({ ...validRegistration, accepted_terms: false })?.field).toBe("accepted_terms");
    expect(validateRegistrationInput({ ...validRegistration, signature_url: "" })?.field).toBe("signature_url");
  });
});
