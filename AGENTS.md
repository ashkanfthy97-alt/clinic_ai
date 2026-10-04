# Token & Context Efficiency

- Search for relevant files before reading; read only the sections needed.
- Skip `node_modules`, `.next`, build outputs, and generated files unless necessary.
- Keep terminal output and progress updates concise, and avoid repeating established project context.
- Load skills only when relevant. Use the fewest agents needed; avoid delegation for small or sequential tasks and parallelize only independent work when beneficial.
- Preserve necessary verification and testing; never save tokens by skipping validation.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
