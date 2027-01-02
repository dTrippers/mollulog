const path = require("node:path");

// Vite turns an imported image into its hashed URL. Jest has no Vite, so it gets the file name under /assets.
module.exports = {
  process(_sourceText, sourcePath) {
    const url = `/assets/${path.basename(sourcePath)}`;
    return { code: `module.exports = { __esModule: true, default: ${JSON.stringify(url)} };` };
  },
};
