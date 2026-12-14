import * as assert from 'node:assert/strict';
import * as vscode from 'vscode';

const extensionId = 'undefined_publisher.agglookup';
const panels = () => vscode.window.tabGroups.all.flatMap(group => group.tabs)
    .filter(tab => tab.input instanceof vscode.TabInputWebview && tab.input.viewType === 'mainThreadWebview-agglookup');

suite('Agg Lookup command', () => {
    suiteTeardown(async () => {
        await vscode.window.tabGroups.close(panels());
    });

    test('opens the explorer with no prompt and reuses it for a named source', async () => {
        const extension = vscode.extensions.getExtension(extensionId);
        assert.ok(extension);
        await extension.activate();
        await vscode.commands.executeCommand('agglookup.show');
        const tab = panels()[0];
        assert.ok(tab);
        await vscode.commands.executeCommand('agglookup.show', 'VISITORS');
        assert.deepEqual(panels(), [tab]);
    });
});
