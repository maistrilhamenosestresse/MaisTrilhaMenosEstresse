import { test } from "node:test";
import assert from "node:assert/strict";
import { redactIvaAuthText, redactIvaAuthLog, IVA_AUTH_REDACTED } from "../iva-auth-message";

test("IVa authentication storage masks bare codes including leading zero",()=>{
 for(const text of ["01234567","IVa, codigo admin 01234567","IVa, acesso admin"]) assert.equal(redactIvaAuthText("MaisTrilhas2023",text),IVA_AUTH_REDACTED);
 assert.equal(redactIvaAuthText("MaisTrilhas2023","3"),"3");
 assert.equal(redactIvaAuthText("other","01234567"),"01234567");
});
test("IVa log redaction leaves signed source payload intact and masks nested quoted codes",()=>{
 const data={content:"01234567",quoted:{content:"IVa, codigo admin 01234567"},items:["3","12345678"]};
 assert.deepEqual(redactIvaAuthLog("MaisTrilhas2023",data),{content:IVA_AUTH_REDACTED,quoted:{content:IVA_AUTH_REDACTED},items:["3",IVA_AUTH_REDACTED]});
 assert.equal(data.content,"01234567");
 assert.equal(redactIvaAuthLog("other",data),data);
});