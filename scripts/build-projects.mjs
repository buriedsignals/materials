import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import {basename, resolve} from "node:path";

const projectsRoot = resolve("projects");
const distRoot = resolve("dist");
const shellPath = resolve(distRoot, "index.html");
const shell = readFileSync(shellPath, "utf8");

const copyDirectory = (source, destination) => {
  if (!existsSync(source)) return;
  mkdirSync(destination, {recursive: true});
  cpSync(source, destination, {recursive: true, force: true});
};

const copyFlatDirectory = (source, destination) => {
  if (!existsSync(source)) return;
  mkdirSync(destination, {recursive: true});
  for (const entry of readdirSync(source, {withFileTypes: true})) {
    cpSync(
      resolve(source, entry.name),
      resolve(destination, entry.name),
      {recursive: true, force: true},
    );
  }
};

const redirectDocument = (target) => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="refresh" content="0; url=${target}">
  <link rel="canonical" href="${target}">
  <title>Moved — Buried Signals Materials</title>
</head>
<body>
  <p>This page has moved to <a href="${target}">${target}</a>.</p>
  <script>location.replace(${JSON.stringify(target)} + location.search + location.hash)</script>
</body>
</html>
`;

const siteOrigin = "https://materials.buriedsignals.com";

const escapeAttribute = (value) => String(value)
  .replaceAll("&", "&amp;")
  .replaceAll('"', "&quot;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;");

const imageTypes = {".gif": "image/gif", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"};

// Link previews are built by crawlers that do not run JavaScript, so each
// project page carries its own title, description and share image in static HTML.
// The title and description match what src/investigation-page.js sets at runtime.
const projectDocument = (manifest) => {
  const title = `Investigation Companion — ${manifest.title} | Buried Signals`;
  const description = `Transparency package for ${manifest.title}. Sources, methodology, AI disclosure, and downloadable data.`;
  const url = `${siteOrigin}/${manifest.id}/`;
  const meta = [
    `<link rel="canonical" href="${url}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="Buried Signals">`,
    `<meta property="og:title" content="${escapeAttribute(title)}">`,
    `<meta property="og:description" content="${escapeAttribute(description)}">`,
    `<meta property="og:url" content="${url}">`,
  ];
  const image = manifest.shareImage;
  if (image) {
    const imageUrl = `${siteOrigin}${image.src}`;
    const extension = image.src.slice(image.src.lastIndexOf(".")).toLowerCase();
    meta.push(
      `<meta property="og:image" content="${imageUrl}">`,
      `<meta property="og:image:type" content="${imageTypes[extension]}">`,
      `<meta property="og:image:width" content="${image.width}">`,
      `<meta property="og:image:height" content="${image.height}">`,
      `<meta property="og:image:alt" content="${escapeAttribute(image.alt)}">`,
      `<meta name="twitter:card" content="summary_large_image">`,
      `<meta name="twitter:image" content="${imageUrl}">`,
      `<meta name="twitter:image:alt" content="${escapeAttribute(image.alt)}">`,
    );
  } else {
    meta.push(`<meta name="twitter:card" content="summary">`);
  }
  meta.push(
    `<meta name="twitter:title" content="${escapeAttribute(title)}">`,
    `<meta name="twitter:description" content="${escapeAttribute(description)}">`,
  );

  const page = shell
    .replace(/<title>[^<]*<\/title>/, `<title>${escapeAttribute(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${escapeAttribute(description)}">`)
    .replace("</head>", `  ${meta.join("\n  ")}\n</head>`);
  if (!page.includes(`og:url" content="${url}"`) || !page.includes(`<title>${escapeAttribute(title)}</title>`)) {
    throw new Error(`Could not write share metadata for "${manifest.id}"`);
  }
  return page;
};

const writeRedirect = (relativePath, target) => {
  const destination = resolve(distRoot, relativePath);
  mkdirSync(destination, {recursive: true});
  writeFileSync(resolve(destination, "index.html"), redirectDocument(target));
};

const projectDirectories = readdirSync(projectsRoot, {withFileTypes: true})
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

mkdirSync(resolve(distRoot, "investigations"), {recursive: true});

for (const slug of projectDirectories) {
  const source = resolve(projectsRoot, slug);
  const manifestPath = resolve(source, "project.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  if (manifest.id !== slug) {
    throw new Error(`Project folder "${slug}" does not match manifest id "${manifest.id}"`);
  }

  const published = resolve(distRoot, slug);
  mkdirSync(published, {recursive: true});
  cpSync(manifestPath, resolve(published, "project.json"));
  if (manifest.shareImage && !existsSync(resolve(source, manifest.shareImage.src.replace(`/${slug}/`, "")))) {
    throw new Error(`Share image for "${slug}" not found: ${manifest.shareImage.src}`);
  }
  writeFileSync(resolve(published, "index.html"), projectDocument(manifest));

  for (const directory of ["data", "geo", "media"]) {
    copyDirectory(resolve(source, directory), resolve(published, directory));
  }

  // Compatibility aliases for URLs published before the project-first layout.
  cpSync(manifestPath, resolve(distRoot, "investigations", `${slug}.json`));
  copyDirectory(resolve(source, "data"), resolve(distRoot, "data", slug));
  copyFlatDirectory(resolve(source, "geo"), resolve(distRoot, "geo"));
  copyFlatDirectory(resolve(source, "media"), resolve(distRoot, "media"));
}

const skillSlugs = readdirSync(resolve("skills"), {withFileTypes: true})
  .filter((entry) => entry.isDirectory())
  .map((entry) => basename(entry.name));

for (const slug of skillSlugs) {
  writeRedirect(`skills/${slug}`, `/skill-docs/${slug}/`);
}

writeRedirect("skills/ar-map", "/lab/water-wars/ar-map/");
writeRedirect("lab/ar-map", "/lab/water-wars/ar-map/");
