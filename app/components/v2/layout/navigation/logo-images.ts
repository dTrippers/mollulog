// Imported so that Vite serves the logos under /assets with a content hash: browsers then keep them for a year
// instead of asking the CDN again on every document. The files of the same names in public/ stay for the OAuth
// consent page, pages opened before this change and links from outside; replace both copies when a logo changes.
// Only the navigation imports this module: a second route would move it into a file of its own, one more request.
export { default as fullLogoDark } from "~/assets/logos/mollulog-full-dark.png";
export { default as fullLogoLight } from "~/assets/logos/mollulog-full-light.png";
export { default as rectangleLogoDark } from "~/assets/logos/mollulog-rectangle-dark.png";
export { default as rectangleLogoLight } from "~/assets/logos/mollulog-rectangle-light.png";
