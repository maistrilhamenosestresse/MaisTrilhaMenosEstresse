/**
 * Wellington Ferreira de Oliveira — Mais Trilha Menos Estresse
 *
 * Prepara os modelos OBJ entregues para uso no navegador. O processo mantém
 * os arquivos-fonte intactos, corrige os caminhos quebrados dos materiais,
 * reduz texturas muito grandes e gera GLBs autocontidos em public/models.
 */

import { mkdir, copyFile, rm, writeFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import obj2gltf from "obj2gltf";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceRoot = path.join(root, "design-references", "3d-assets-source");
const outputRoot = path.join(root, "public", "models");
const masterOutputRoot = path.join(root, "design-references", "3d-compiled");
const temporaryRoot = path.join(root, ".tmp", "3d-build");

async function optimizedJpeg(source, destination, size = 1536, quality = 88) {
  await sharp(source)
    .resize(size, size, { fit: "inside", withoutEnlargement: true })
    .jpeg({ quality, mozjpeg: true, chromaSubsampling: "4:4:4" })
    .toFile(destination);
}

async function optimizedPng(source, destination, size = 1024) {
  await sharp(source)
    .resize(size, size, { fit: "inside", withoutEnlargement: true })
    .png({ compressionLevel: 9, adaptiveFiltering: true })
    .toFile(destination);
}

async function convertObj(source, destination, webDestination) {
  const options = {
    metallicRoughness: true,
    packOcclusion: true,
    secure: true,
    doubleSidedMaterial: true,
  };
  const glb = await obj2gltf(source, {
    ...options,
    binary: true,
  });
  await writeFile(destination, glb);

  await rm(webDestination, { recursive: true, force: true });
  await mkdir(webDestination, { recursive: true });
  const gltf = await obj2gltf(source, {
    ...options,
    separate: true,
    outputDirectory: webDestination,
  });
  await writeFile(path.join(webDestination, "scene.gltf"), JSON.stringify(gltf));
}

async function buildBoot() {
  const source = path.join(sourceRoot, "bota", "source");
  const working = path.join(temporaryRoot, "boot");
  await mkdir(working, { recursive: true });
  await copyFile(path.join(source, "model.obj"), path.join(working, "model.obj"));

  for (const tile of ["tex_u1_v1", "tex_u2_v1", "tex_u1_v2"]) {
    await optimizedJpeg(
      path.join(source, `${tile}_diffuse.jpg`),
      path.join(working, `${tile}_diffuse.jpg`),
      1536,
      89,
    );
    await optimizedJpeg(
      path.join(source, `${tile}_normal.jpg`),
      path.join(working, `${tile}_normal.jpg`),
      1024,
      91,
    );
  }

  const materials = ["tex_u1_v1", "tex_u2_v1", "tex_u1_v2"]
    .map((name) => `newmtl ${name}\nKa 0.82 0.82 0.82\nKd 1 1 1\nKs 0 0 0\nNs 0.82\nd 1\nillum 2\nmap_Ka ${name}_diffuse.jpg\nmap_Kd ${name}_diffuse.jpg\nmap_Bump ${name}_normal.jpg\n`)
    .join("\n");
  await writeFile(path.join(working, "model.mtl"), materials, "utf8");
  await convertObj(
    path.join(working, "model.obj"),
    path.join(masterOutputRoot, "trekking-boot-detailed.glb"),
    path.join(outputRoot, "boot"),
  );
}

async function buildCompass() {
  const source = path.join(sourceRoot, "bussula", "source");
  const textures = path.join(sourceRoot, "bussula", "textures");
  const working = path.join(temporaryRoot, "compass");
  await mkdir(working, { recursive: true });
  await copyFile(path.join(source, "compass.obj"), path.join(working, "compass.obj"));

  await optimizedJpeg(path.join(textures, "150a1c622bce4f17261785019694.jpg"), path.join(working, "map-antique.jpg"), 1600, 90);
  await optimizedJpeg(path.join(textures, "compass_Base_Color.png"), path.join(working, "compass-base.jpg"), 1536, 90);
  await optimizedPng(path.join(textures, "compass_Normal_OpenGL.png"), path.join(working, "compass-normal.png"));
  await optimizedPng(path.join(textures, "compass_Metallic.png"), path.join(working, "compass-metallic.png"));
  await optimizedPng(path.join(textures, "compass_Roughness.png"), path.join(working, "compass-roughness.png"));
  await optimizedPng(path.join(textures, "compass_Mixed_AO.png"), path.join(working, "compass-ao.png"));
  await optimizedPng(path.join(textures, "compass_Opacity.png"), path.join(working, "compass-opacity.png"));
  await optimizedJpeg(path.join(textures, "environment_Base_Color.png"), path.join(working, "environment-base.jpg"), 1280, 88);
  await optimizedJpeg(path.join(textures, "environment_Normal_OpenGL.png"), path.join(working, "environment-normal.jpg"), 1024, 91);
  await optimizedPng(path.join(textures, "environment_Metallic.png"), path.join(working, "environment-metallic.png"));
  await optimizedPng(path.join(textures, "environment_Roughness.png"), path.join(working, "environment-roughness.png"));
  await optimizedPng(path.join(textures, "environment_Opacity.png"), path.join(working, "environment-opacity.png"));

  const material = `newmtl Map
Ka 0.88 0.88 0.88
Kd 1 1 1
Ks 0 0 0
Ns 0.96
d 1
illum 2
map_Ka map-antique.jpg
map_Kd map-antique.jpg

newmtl compass
Ka 1 1 1
Kd 1 1 1
Ks 1 1 1
Ns 0.42
d 1
illum 2
map_Ka compass-ao.png
map_Kd compass-base.jpg
map_Ks compass-metallic.png
map_Ns compass-roughness.png
map_Bump compass-normal.png
map_d compass-opacity.png

newmtl environment
Ka 0.9 0.9 0.9
Kd 1 1 1
Ks 1 1 1
Ns 0.74
d 1
illum 2
map_Kd environment-base.jpg
map_Ks environment-metallic.png
map_Ns environment-roughness.png
map_Bump environment-normal.jpg
map_d environment-opacity.png
`;
  await writeFile(path.join(working, "compass.mtl"), material, "utf8");
  await convertObj(
    path.join(working, "compass.obj"),
    path.join(masterOutputRoot, "compass-detailed.glb"),
    path.join(outputRoot, "compass"),
  );
}

await rm(temporaryRoot, { recursive: true, force: true });
await mkdir(outputRoot, { recursive: true });
await mkdir(masterOutputRoot, { recursive: true });
await Promise.all([buildBoot(), buildCompass()]);

for (const filename of ["trekking-boot-detailed.glb", "compass-detailed.glb"]) {
  const details = await stat(path.join(masterOutputRoot, filename));
  console.log(`${filename}: ${(details.size / 1024 / 1024).toFixed(2)} MB`);
}

await rm(temporaryRoot, { recursive: true, force: true });
