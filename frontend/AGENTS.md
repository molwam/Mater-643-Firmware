# Guitar Router – Frontend

Domain-Hintergrund, Hardware-Modell und Backend-Architektur: siehe [`../AGENTS.md`](../AGENTS.md) im Projektroot.

## UI / Datenmodell-Anforderungen (Produkt)

- UI kann Namen vergeben für:
  - Gitarrensignale (Input 1/2)
  - Amps (Preamp/Poweramp Geräte)
  - Ext FX Loops
  - Speaker
- Diese Benennungen sollen **dauerhaft** gespeichert bleiben (persistente Konfiguration über die API).

### Presets

- UI soll Routing-Konfigurationen als **Presets** speichern/laden können.

## Techstack

- **Vite+ + React** (Arbeitstitel „viteplus“ = Vite+ Toolchain / `vp`).
- **Paketmanager: pnpm** (nicht npm/yarn). In diesem Verzeichnis: `pnpm install`, `pnpm dev`, `pnpm build`, `pnpm check`, `pnpm lint`, `pnpm fmt`. Die genaue pnpm-Version steht in [`package.json`](package.json) unter `packageManager` (Corepack: `corepack enable`); zusätzlich `engines.pnpm` in derselben Datei.
- Anbindung ans Backend:
  - **REST** für Aktionen
  - **WebSocket** für Echtzeit-State-Updates

### OXC / Editor (Format & Lint)

- **Vite+** nutzt intern **OXC** (Oxlint/Oxfmt). Lint in der **CLI** (`vp lint`) ist die Referenz.
- **Formatierung beim Speichern** in Cursor/VS Code: nicht nur Lint-Fixes (`source.fixAll.oxc`), sondern **Format on Save** mit **Oxc** als Standard-Formatter (`editor.defaultFormatter`: `oxc.oxc-vscode`) und sinnvoll **`editor.formatOnSaveMode`: `file`**; optional `source.format.oxc` in `editor.codeActionsOnSave`. Workspace-Pfade zu `.oxlintrc.json` / `.oxfmtrc.json` unter diesem Ordner setzen (siehe `.vscode/settings.json` im Repo-Root).
- **`sortImports` in `.oxfmtrc.json`**: die **CLI** (`vp fmt`) sortiert Imports zuverlässig; die **OXC-Extension** wendet Import-Sortierung per LSP oft **nicht** an (bekanntes Verhalten, z. B. [oxc-vscode#127](https://github.com/oxc-project/oxc-vscode/issues/127)). Workaround: **`pnpm fmt`** / `vp fmt` oder Task **„vp fmt: current file“** (`.vscode/tasks.json`), wenn die Reihenfolge im Editor stimmen muss.

### Styling & Animation

- **Styled Components** für das Styling der UI (kein globales `index.css` für App-Styles; Basis-Reset/GlobalStyle über Theme).
- **Framer Motion** für Animationen (wo sinnvoll einsetzen).
- **Design-Tokens zentral** in [`src/theme/tokens.ts`](src/theme/tokens.ts):
  - **Farben:** nur Konstanten aus diesem Katalog verwenden; **keine** Inline-Farben (`#…`, `rgb(…)`) in Komponenten.
  - **Schrift:** Schriftarten, **Weights** und **Größen** ebenfalls nur über die definierten Token / `theme` (keine willkürlichen Inline-Angaben für Font-Familie, `font-weight`, `font-size` in Komponenten).
- Umsetzung: `ThemeProvider` + `appTheme`; Styled Components **colocated** in den jeweiligen Komponentendateien, Werte über `${({ theme }) => …}` und die Tokens.
