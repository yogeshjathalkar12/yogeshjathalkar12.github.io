// Makes the PC app's copy of the Channels and SMS screens (raptor-ui/src/pages/connections/hub) from the web app's. The types are
// removed and nothing else changes. env.js is the PC's own and is never touched.
//   node scripts/port_hub_desktop.mjs <raptor-ui>/src/pages/connections/hub
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const here = path.dirname(fileURLToPath(import.meta.url));
const from = path.join(here, '..', 'src', 'pages', 'connections', 'hub');
const to = process.argv[2];
if (!to || !fs.existsSync(path.join(to, 'env.js'))) throw new Error('Give the PC hub folder (the one with env.js) as the argument.');

for (const file of fs.readdirSync(from)) {
  if (!/\.tsx?$/.test(file) || file === 'env.ts') continue;
  const tsx = file.endsWith('x');
  const source = fs.readFileSync(path.join(from, file), 'utf8');
let code = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.Preserve, newLine: ts.NewLineKind.LineFeed }, fileName: file }).outputText;
  code = code.replace(/from '\.\.\/\.\.\/\.\.\/((?:components|hooks)\/[^']+)'/g, "from '../../../webapp/$1.js'");
  const head = `// Generated from raptor-app/src/pages/connections/hub/${file} (the web app) by raptor-app/scripts/port_hub_desktop.mjs: change it there, then\n// run the script. Only env.js is written separately for the desktop app.\n\n`;
  fs.writeFileSync(path.join(to, file.replace(/\.tsx?$/, '.js')), head + (tsx ? "import React from 'react';\n" : '') + code);
}
console.log('Hub screens written to', to);
