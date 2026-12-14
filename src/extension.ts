import * as vscode from 'vscode';
import { getSource, hoverText, loadCatalog } from './tableLoader';
import type { Source } from './tableLoader';

interface ViewMessage {
    type?: string;
    source?: string;
    value?: string;
}

export function activate(context: vscode.ExtensionContext) {
    let panel: vscode.WebviewPanel | undefined;
    let requestedSource: string | undefined;
    let catalog: Source[] = [];
    const output = vscode.window.createOutputChannel('Agg Lookup');
    function refreshCatalog() {
        const extra = vscode.workspace.getConfiguration('agglookup').inspect<string>('schemaFile')?.globalValue;
        catalog = loadCatalog(context.extensionPath, extra, error => {
            output.appendLine(`Couldn't load your extra schema: ${error instanceof Error ? error.message : String(error)}`);
            void vscode.window.showWarningMessage('Agg Lookup could not load your extra schema. Built-in definitions are still available.', 'Show log')
                .then(choice => { if (choice) { output.show(); } });
        });
    }

    function show(keyword?: string) {
        refreshCatalog();
        const selected = typeof keyword === 'string' && keyword ? getSource(catalog, keyword) : undefined;
        if (keyword && !selected) {
            void vscode.window.showInformationMessage(`Agg Lookup: No source named "${keyword}".`);
        }
        requestedSource = selected?.name;
        if (panel) {
            panel.reveal(panel.viewColumn);
            const explicit = requestedSource;
            void panel.webview.postMessage({ type: 'catalog', catalog, selected: explicit }).then(delivered => {
                if (delivered && requestedSource === explicit) { requestedSource = undefined; }
            });
            return;
        }

        const media = vscode.Uri.joinPath(context.extensionUri, 'media');
        const view = vscode.window.createWebviewPanel('agglookup', 'Agg Lookup',
            vscode.window.activeTextEditor ? vscode.ViewColumn.Beside : vscode.ViewColumn.Active,
            { enableScripts: true, localResourceRoots: [media] });
        panel = view;
        const messages = view.webview.onDidReceiveMessage(async (message: ViewMessage) => {
            if (message?.type === 'ready') {
                const explicit = requestedSource;
                requestedSource = undefined;
                await view.webview.postMessage({ type: 'catalog', catalog, selected: explicit });
                return;
            }
            if (typeof message?.source !== 'string') { return; }
            const source = getSource(catalog, message.source);
            if (!source) { return; }
            if (message.type !== 'copy') { return; }
            const value = message.value;
            if (typeof value !== 'string' ||
                (value !== source.name && value !== source.starter && !source.fields.includes(value) && !source.parameters?.includes(value))) { return; }
            try {
                await vscode.env.clipboard.writeText(value);
                await view.webview.postMessage({ type: 'copied' });
            } catch {
                await view.webview.postMessage({ type: 'copyFailed' });
            }
        });
        view.onDidDispose(() => {
            messages.dispose();
            panel = undefined;
            requestedSource = undefined;
        });
        view.webview.html = getWebviewContent(view.webview, media);
    }

    function refreshPanel() {
        refreshCatalog();
        void panel?.webview.postMessage({ type: 'catalog', catalog });
    }

    context.subscriptions.push(output,
        { dispose: () => panel?.dispose() },
        vscode.commands.registerCommand('agglookup.show', show),
        vscode.commands.registerCommand('agglookup.reload', refreshPanel),
        vscode.workspace.onDidChangeConfiguration(event => {
            if (event.affectsConfiguration('agglookup.schemaFile')) { refreshPanel(); }
        }),
        vscode.languages.registerHoverProvider({ scheme: '*', language: '*' }, {
            provideHover(document, position) {
                if (!vscode.workspace.getConfiguration('agglookup', document.uri).get('hoverProvider', false)) {
                    return;
                }
                const range = document.getWordRangeAtPosition(position);
                if (!range) { return; }
                if (!catalog.length) { refreshCatalog(); }
                const source = getSource(catalog, document.getText(range));
                if (source) {
                    const markdown = new vscode.MarkdownString(hoverText(source));
                    markdown.isTrusted = false;
                    return new vscode.Hover(markdown, range);
                }
            },
        }),
    );
}

function getWebviewContent(webview: vscode.Webview, media: vscode.Uri) {
    const css = webview.asWebviewUri(vscode.Uri.joinPath(media, 'explorer.css'));
    const js = webview.asWebviewUri(vscode.Uri.joinPath(media, 'explorer.js'));
    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource}; script-src ${webview.cspSource};">
    <link rel="stylesheet" href="${css}">
    <title>Agg Lookup</title>
</head>
<body>
    <header class="hero">
        <p class="eyebrow">PENDO AGGREGATION REFERENCE</p>
        <h1>Agg Lookup</h1>
        <p>Find the right source, field, or starter for your next query.</p>
        <label class="sr-only" for="search">Search sources and fields</label>
        <input id="search" type="search" spellcheck="false" placeholder="Search sources and fields… e.g. visitorId">
        <div class="filter-bar">
            <label for="kind">Type</label>
            <select id="kind">
                <option value="all">All sources &amp; stages</option>
                <option value="event">Event sources</option>
                <option value="object">Object sources</option>
                <option value="stage">Pipeline stages</option>
                <option value="reference">Other references</option>
            </select>
            <span id="count" role="status"></span>
        </div>
    </header>
    <main class="layout">
        <nav aria-label="Schema results" id="results"></nav>
        <section aria-label="Schema details" id="details"></section>
    </main>
    <div id="feedback" role="status" aria-live="polite"></div>
    <footer><kbd>/</kbd> to search <span aria-hidden="true">·</span> No Pendo connection required</footer>
    <script src="${js}"></script>
</body>
</html>`;
}
