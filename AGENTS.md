# Sideloom Project Rules

## Plugin Build & Deploy

After any modification to the Obsidian plugin (`plugin/src/`, `plugin/styles.css`, `plugin/manifest.json`), you MUST:

1. Rebuild the plugin: `cd plugin && npm run build`
2. Copy artifacts to the test vault:
   ```bash
   cp plugin/main.js plugin/manifest.json plugin/styles.css test-vault/.obsidian/plugins/sideloom/
   ```
3. Verify `test-vault/.obsidian/plugins/sideloom/` has the updated `main.js`, `manifest.json`, and `styles.css`

This is required every time plugin source files are changed, before committing.