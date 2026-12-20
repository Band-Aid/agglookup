# Table definitions

The built-in catalog uses two files at the extension root:

- `tables.json`: source names mapped to arrays of returned field names. Preserve
  exact API field spelling. `*` marks a pattern, not a literal field to paste.
- `source-guides.json`: optional metadata keyed by the same names. Set `kind` to
  `object`, `event`, `stage`, or `reference`; use `description` for context,
  `parameters` for inputs, and `starter` for a short query template.

## Load a local schema

Set **Agg Lookup › Schema File** in VS Code User Settings to an absolute path to
your JSON file (up to 1 MB). Both new and existing source definitions are
supported. Fields are added and deduplicated; metadata properties you supply
override the corresponding built-in properties. A stage is presented separately
from event and object sources. For example:

```json
{
  "visitors": {
    "fields": ["metadata.custom.plan"]
  }
}
```

After editing that file, run **Agg Lookup: Reload Schema** or reopen the explorer.
Workspace settings do not supply this path. If the local file can't be read, the
built-in catalog remains available. The path and file remain local to the
extension host.
