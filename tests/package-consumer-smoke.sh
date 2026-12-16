#!/usr/bin/env bash
set -euo pipefail

react_version="${1:?Pass React major version 18 or 19}"
case "$react_version" in 18|19) ;; *) echo 'Unsupported React version' >&2; exit 1;; esac
repo_root="$(cd "$(dirname "$0")/.." && pwd)"
fixture="$(mktemp -d)"
trap 'rm -rf -- "$fixture"' EXIT
npm pack --workspace gridmaster-react --pack-destination "$fixture" --silent --prefix "$repo_root"
cd "$fixture"
printf '{"private":true,"type":"module"}\n' > package.json
npm install --no-audit --no-fund ./gridmaster-react-*.tgz "react@$react_version" "react-dom@$react_version" "@types/react@$react_version" "@types/react-dom@$react_version" typescript@6 vite@8
node --input-type=module -e 'import { GridMaster } from "gridmaster-react"; if (typeof GridMaster !== "function") process.exit(1)'
node -e 'if (typeof require("gridmaster-react").GridMaster !== "function") process.exit(1); require.resolve("gridmaster-react/styles.css")'
node --input-type=module -e 'import React from "react"; import { renderToString } from "react-dom/server"; import { GridMaster } from "gridmaster-react"; if (!renderToString(React.createElement(GridMaster, { rows: [], columns: [] })).includes("role=\"grid\"")) process.exit(1)'
cat > index.html <<'EOF'
<div id="root"></div><script type="module" src="/src.tsx"></script>
EOF
cat > src.tsx <<'EOF'
import React from "react";
import { createRoot } from "react-dom/client";
import { GridMaster, createColumnFactory } from "gridmaster-react";
import "gridmaster-react/styles.css";
type Row = { id: string; name: string };
const columns = [createColumnFactory<Row>().text("name")];
createRoot(document.getElementById("root")!).render(<GridMaster rows={[{ id: "1", name: "Example" }]} columns={columns} />);
EOF
cat > tsconfig.json <<'EOF'
{"compilerOptions":{"target":"ES2022","module":"ESNext","moduleResolution":"Bundler","jsx":"react-jsx","strict":true,"skipLibCheck":false,"noEmit":true,"lib":["ES2022","DOM"],"types":["vite/client"]},"include":["src.tsx"]}
EOF
npx tsc -p tsconfig.json
npx vite build
test -n "$(find dist -name '*.css' -print -quit)"
echo "React $react_version package consumer checks passed"
