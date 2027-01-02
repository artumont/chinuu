<script lang="ts">
  import Editor from "@chinuu/editor";

  let markdown = $state(`# Mapa de arquitectura

Documento de prueba para revisar el editor. Selecciona texto para ver la barra de formato.

| Componente | Stack | Entry point |
| --- | --- | --- |
| Backend | FastAPI, Postgres | \`app/main.py\` |
| Frontend | Vue 3, TypeScript | \`src/main.ts\` |

Inline math: $E = mc^2$

$$
\\int_0^1 x^2 \\, dx
$$

\`\`\`mermaid
graph TD
  A[Start] --> B{Decision}
  B -->|Yes| C[Do it]
  B -->|No| D[Skip]
\`\`\`

\`\`\`chart
{
  "type": "bar",
  "data": {
    "labels": ["A", "B", "C"],
    "datasets": [{ "label": "Series", "data": [12, 19, 7] }]
  }
}
\`\`\`
`);
</script>

<main>
  <Editor value={markdown} onchange={(value) => (markdown = value)} />
</main>

<style>
  :global(html),
  :global(body) {
    height: 100%;
    margin: 0;
    background: var(--chinuu-bg, #24283b);
    color: var(--chinuu-text, #a9b1d6);
    color-scheme: dark;
    font-family: Inter, system-ui, -apple-system, sans-serif;
  }

  main {
    max-width: 760px;
    margin: 0 auto;
    padding: 1.5rem 2rem 50vh;
  }
</style>
