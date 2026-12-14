import * as assert from 'node:assert/strict';
import * as vscode from 'vscode';

suite('Optional schema hover', () => {
    test('can be enabled after activation and uses canonical field names', async () => {
        const extension = vscode.extensions.getExtension('undefined_publisher.agglookup');
        assert.ok(extension);
        await extension.activate();
        const config = vscode.workspace.getConfiguration('agglookup');
        const original = config.inspect<boolean>('hoverProvider')?.globalValue;
        try {
            await config.update('hoverProvider', true, vscode.ConfigurationTarget.Global);
            const document = await vscode.workspace.openTextDocument({ content: 'visitors unknownSource', language: 'plaintext' });
            const execute = (column: number) => vscode.commands.executeCommand<vscode.Hover[]>(
                'vscode.executeHoverProvider', document.uri, new vscode.Position(0, column));
            const getText = (hover: vscode.Hover[]) => hover.flatMap(item => item.contents)
                .map(item => typeof item === 'string' ? item : item.value).join('\n');
            const found = getText(await execute(4));
            assert.match(found, /\*\*visitors\*\*/);
            assert.match(found, /\bvisitorId\b/);
            assert.doesNotMatch(found, /\bvisitorld\b/);
            assert.doesNotMatch(getText(await execute(13)), /\*\*unknownSource\*\*/);
        } finally {
            await config.update('hoverProvider', original, vscode.ConfigurationTarget.Global);
        }
    });
});
