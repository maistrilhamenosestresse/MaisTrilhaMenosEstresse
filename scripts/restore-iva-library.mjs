import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
for (const dir of ["Biblioteca_IVa_2/base_v1","iva_biblioteca_v1"]) {
  for (const name of ["dialogues.jsonl","utterances.jsonl"]) {
    const target = fileURLToPath(new URL("../src/lib/"+dir+"/"+name,import.meta.url));
    const compressed = target+".gz";
    if (existsSync(compressed)) {
      const bytes=gunzipSync(readFileSync(compressed));
      if (!existsSync(target) || !readFileSync(target).equals(bytes)) writeFileSync(target,bytes);
    } else if (!existsSync(target)) throw new Error("Missing IVA library fixture: "+dir+"/"+name);
  }
}
