# Agg Lookup

Search Pendo aggregation schemas without leaving your editor. No API key or network
connection is required.

1. Open the VS Code Command Palette and run **Agg Lookup: Explore Schema**.
2. Search for a source or field (for example, `visitorId`), then narrow by type.
3. Copy the exact name or a starter query (when supplied) from the details pane. In the explorer,
   press `/` to search, then use the arrow keys and Enter to pick a result.

The explorer opens beside the current editor and reuses the same panel. Enable
`agglookup.hoverProvider` in Settings for quick previews in text files.

This is a reference, not a query validator. Definitions are not exhaustive; actual
fields and source availability may vary by subscription. Confirm the app, scope,
and time window before running any query.

## Add to the catalog

See [Table Definitions](TABLES_GUIDE.md) to contribute a built-in field or load an
additional local schema that is not checked into Git.

## Build and test

- `npm ci`
- `npm run lint`
- `npm run test:unit` for the catalog tests
- `npm test` for the VS Code extension-host tests (requires a graphical session)
- Package with `vsce package`, then use **Extensions: Install from VSIX…** in VS Code.

License: [MIT](LICENSE).
