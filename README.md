# ArachnoShell

Process Flow & Cross-Process Utilization Mapper built with React, TypeScript, React Flow (`@xyflow/react`), ELK (`elkjs`), and Vite.

## Features

- **Process Flow Canvas**: Interactive node graph with automatic Input/Output linking, animated flow edges, ELK layered auto-layout (*Tidy Up*), and 3 node detail levels (*Inputs & Outputs*, *Full Turtle Legs*, *Shell Only*).
- **Full Turtle Diagram View**: Dedicated 6-box Turtle Diagram editor (*With What / Resources*, *Who / People*, *Inputs*, *Shell / Process*, *Outputs*, *How / Methods*, *Criteria / Measures*) with upstream/downstream quick navigation.
- **Utilization Mode**: Cross-process **Connection Graph** (drag from resource hubs to processes to assign) and interactive **Usage Matrix** with summary KPI cards.
- **Growing Menus & Shared Registry**: Live-synced shared catalog across all processes, quick command palette (`Cmd/Ctrl + K`), built-in system templates (*Precision CNC Manufacturing*, *Enterprise Order-to-Cash*, *Blank*), JSON import/export, and Audit/SOP Markdown export.

## Development

```bash
npm install
npm run dev
```

## Build

```bash
# Standard Vite production build
npm run build

# Standalone single-file HTML bundle
npm run build:singlefile
```
