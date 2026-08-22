/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

import { describe, expect, it } from "vitest";
import {
  PUBLIC_GROUP_MIN_FACES,
  classifyAlbumMedia,
  parseAlbumFaceIds,
  serializeVideoAnalysis,
} from "../src/lib/album-media";

const faceIds = Array.from({ length: PUBLIC_GROUP_MIN_FACES }, (_, index) => (
  `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`
));

describe("privacidade do álbum", () => {
  it("mantém retratos e grupos pequenos protegidos", () => {
    expect(classifyAlbumMedia({ aws_key: "foto.jpg", aws_face_id: faceIds[0] }).isPublic).toBe(false);
    expect(classifyAlbumMedia({ aws_key: "foto.jpg", aws_face_id: faceIds.slice(0, 5).join(",") }).isPublic).toBe(false);
  });

  it("libera paisagens e grupos com seis pessoas", () => {
    expect(classifyAlbumMedia({ aws_key: "paisagem.jpg", aws_face_id: "" }).privacyClass).toBe("landscape");
    expect(classifyAlbumMedia({ aws_key: "grupo.jpg", aws_face_id: faceIds.join(",") }).privacyClass).toBe("large-group");
  });

  it("protege vídeo durante análise e aplica a regra depois", () => {
    const processing = serializeVideoAnalysis([], 6, 6, "processing");
    const analyzed = serializeVideoAnalysis(faceIds, 6, 6, "analyzed");
    expect(classifyAlbumMedia({ aws_key: "video.mp4", aws_face_id: processing }).isPublic).toBe(false);
    expect(classifyAlbumMedia({ aws_key: "video.mp4", aws_face_id: analyzed }).isPublic).toBe(true);
  });

  it("ignora identificadores faciais malformados", () => {
    expect(parseAlbumFaceIds(`invalido,${faceIds[0]}`)).toEqual([faceIds[0]]);
  });
});
