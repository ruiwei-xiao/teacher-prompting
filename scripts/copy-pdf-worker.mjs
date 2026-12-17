// Copy pdf.js's worker into public/ so the browser can load it from /pdfjs/.
import fs from "node:fs";
fs.mkdirSync("public/pdfjs", { recursive: true });
fs.copyFileSync("node_modules/pdfjs-dist/build/pdf.worker.min.mjs", "public/pdfjs/pdf.worker.min.mjs");
