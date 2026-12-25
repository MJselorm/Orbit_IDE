const fs = require("node:fs/promises");
const path = require("node:path");

const PROJECT_TEMPLATES = Object.freeze({
  empty: {
    id: "empty",
    name: "Empty workspace",
    files: {}
  },
  python: {
    id: "python",
    name: "Python application",
    files: {
      "README.md": "# Python Application\n\nOpen `main.py` to start editing.\n",
      "main.py": "def main():\n    print(\"Hello from Orbit\")\n\n\nif __name__ == \"__main__\":\n    main()\n",
      "pyproject.toml": "[project]\nname = \"orbit-python-app\"\nversion = \"0.1.0\"\nrequires-python = \">=3.10\"\n"
    }
  },
  node: {
    id: "node",
    name: "Node.js application",
    files: {
      "README.md": "# Node.js Application\n\nRun `npm start` to start the application.\n",
      "package.json": "{\n  \"name\": \"orbit-node-app\",\n  \"private\": true,\n  \"scripts\": { \"start\": \"node src/index.js\" }\n}\n",
      "src/index.js": "console.log('Hello from Orbit');\n"
    }
  },
  web: {
    id: "web",
    name: "Web application",
    files: {
      "README.md": "# Web Application\n\nOpen `index.html` in a browser or serve the folder locally.\n",
      "index.html": "<!doctype html>\n<html lang=\"en\">\n<head>\n  <meta charset=\"utf-8\">\n  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n  <title>Orbit App</title>\n  <link rel=\"stylesheet\" href=\"styles.css\">\n</head>\n<body>\n  <h1>Hello from Orbit</h1>\n  <script src=\"app.js\"></script>\n</body>\n</html>\n",
      "styles.css": "body { font-family: system-ui, sans-serif; margin: 2rem; }\n",
      "app.js": "console.log('Hello from Orbit');\n"
    }
  }
});

function listProjectTemplates() {
  return Object.values(PROJECT_TEMPLATES).map(({ id, name }) => ({ id, name }));
}

async function initializeProjectTemplate(rootPath, templateId = "empty") {
  if (typeof rootPath !== "string" || !rootPath) {
    throw new Error("A workspace folder is required.");
  }
  const template = PROJECT_TEMPLATES[templateId];
  if (!template) throw new Error(`Unknown project template: ${templateId}`);

  for (const [relativePath, contents] of Object.entries(template.files)) {
    const target = path.resolve(rootPath, ...relativePath.split("/"));
    const relative = path.relative(path.resolve(rootPath), target);
    if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
      throw new Error("A template file escaped the workspace.");
    }
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, contents, { encoding: "utf8", flag: "wx" });
  }
  return { id: template.id, name: template.name };
}

module.exports = { PROJECT_TEMPLATES, initializeProjectTemplate, listProjectTemplates };
