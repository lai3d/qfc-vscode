import * as vscode from 'vscode';
import * as path from 'path';
import { exec } from 'child_process';
import {
    LanguageClient,
    LanguageClientOptions,
    ServerOptions,
    TransportKind,
    Trace,
} from 'vscode-languageclient/node';

let client: LanguageClient | undefined;

export async function activate(context: vscode.ExtensionContext) {
    console.log('QuantumScript extension is activating...');

    // Register commands
    context.subscriptions.push(
        vscode.commands.registerCommand('quantumscript.restartServer', restartServer),
        vscode.commands.registerCommand('quantumscript.format', formatDocument),
        vscode.commands.registerCommand('quantumscript.compile', compileContract),
    );

    // Start LSP client if enabled
    const config = vscode.workspace.getConfiguration('quantumscript');
    if (config.get<boolean>('lsp.enabled', true)) {
        await startLanguageClient(context);
    }

    // Watch for configuration changes
    context.subscriptions.push(
        vscode.workspace.onDidChangeConfiguration(async (e) => {
            if (e.affectsConfiguration('quantumscript.lsp')) {
                const enabled = vscode.workspace
                    .getConfiguration('quantumscript')
                    .get<boolean>('lsp.enabled', true);

                if (enabled && !client) {
                    await startLanguageClient(context);
                } else if (!enabled && client) {
                    await stopLanguageClient();
                }
            }
        }),
    );

    console.log('QuantumScript extension activated');
}

export async function deactivate(): Promise<void> {
    await stopLanguageClient();
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
async function startLanguageClient(_context: vscode.ExtensionContext): Promise<void> {
    const config = vscode.workspace.getConfiguration('quantumscript');
    const serverPath = config.get<string>('lsp.path', 'qsc-lsp');
    const traceLevel = config.get<string>('trace.server', 'off');

    // Check if the server executable exists
    const serverCommand = await findServerExecutable(serverPath);
    if (!serverCommand) {
        vscode.window.showWarningMessage(
            `QuantumScript Language Server not found at "${serverPath}". ` +
            'Some features may be unavailable. Install qsc-lsp or configure the path.',
        );
        return;
    }

    const serverOptions: ServerOptions = {
        run: {
            command: serverCommand,
            transport: TransportKind.stdio,
        },
        debug: {
            command: serverCommand,
            transport: TransportKind.stdio,
            args: ['--debug'],
        },
    };

    const clientOptions: LanguageClientOptions = {
        documentSelector: [
            { scheme: 'file', language: 'quantumscript' },
            { scheme: 'untitled', language: 'quantumscript' },
        ],
        synchronize: {
            fileEvents: [
                vscode.workspace.createFileSystemWatcher('**/*.qs'),
                vscode.workspace.createFileSystemWatcher('**/*.qsc'),
            ],
        },
        outputChannel: vscode.window.createOutputChannel('QuantumScript Language Server'),
        traceOutputChannel: vscode.window.createOutputChannel('QuantumScript LSP Trace'),
    };

    client = new LanguageClient(
        'quantumscript',
        'QuantumScript Language Server',
        serverOptions,
        clientOptions,
    );

    // Set trace level
    if (traceLevel !== 'off') {
        client.setTrace(
            traceLevel === 'verbose' ? Trace.Verbose : Trace.Messages,
        );
    }

    try {
        await client.start();
        console.log('QuantumScript Language Server started');
    } catch (error) {
        console.error('Failed to start language server:', error);
        vscode.window.showErrorMessage(
            `Failed to start QuantumScript Language Server: ${error}`,
        );
        client = undefined;
    }
}

async function stopLanguageClient(): Promise<void> {
    if (client) {
        try {
            await client.stop();
        } catch (error) {
            console.error('Error stopping language client:', error);
        }
        client = undefined;
    }
}

async function restartServer(): Promise<void> {
    const context = vscode.extensions.getExtension('qfc-network.quantumscript');
    if (!context) {
        vscode.window.showErrorMessage('QuantumScript extension not found');
        return;
    }

    vscode.window.showInformationMessage('Restarting QuantumScript Language Server...');
    await stopLanguageClient();
    await startLanguageClient(context.exports);
    vscode.window.showInformationMessage('QuantumScript Language Server restarted');
}

async function formatDocument(): Promise<void> {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        vscode.window.showWarningMessage('No active editor');
        return;
    }

    if (editor.document.languageId !== 'quantumscript') {
        vscode.window.showWarningMessage('Not a QuantumScript file');
        return;
    }

    if (client && client.isRunning()) {
        // Use LSP formatting if available
        await vscode.commands.executeCommand('editor.action.formatDocument');
    } else {
        // Fallback: use qsc fmt command
        const qscPath = await findQscExecutable();
        if (!qscPath) {
            vscode.window.showWarningMessage(
                'qsc not found. Install qsc or start the language server.',
            );
            return;
        }

        const terminal = vscode.window.createTerminal('QuantumScript Format');
        terminal.sendText(`${qscPath} fmt "${editor.document.fileName}"`);
        terminal.show();
    }
}

async function compileContract(): Promise<void> {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        vscode.window.showWarningMessage('No active editor');
        return;
    }

    if (editor.document.languageId !== 'quantumscript') {
        vscode.window.showWarningMessage('Not a QuantumScript file');
        return;
    }

    // Save the document first
    await editor.document.save();

    const qscPath = await findQscExecutable();
    if (!qscPath) {
        vscode.window.showWarningMessage(
            'qsc compiler not found. Install qsc to compile contracts.',
        );
        return;
    }

    // Create output channel for compilation results
    const outputChannel = vscode.window.createOutputChannel('QuantumScript Compile');
    outputChannel.show();
    outputChannel.appendLine(`Compiling ${editor.document.fileName}...`);

    const fileName = editor.document.fileName;
    const outputPath = fileName.replace(/\.(qs|qsc)$/, '.qbin');

    exec(
        `${qscPath} compile "${fileName}" -o "${outputPath}"`,
        { cwd: path.dirname(fileName) },
        (error, stdout, stderr) => {
            if (stdout) {
                outputChannel.appendLine(stdout);
            }
            if (stderr) {
                outputChannel.appendLine(stderr);
            }
            if (error) {
                outputChannel.appendLine(`Compilation failed: ${error.message}`);
                vscode.window.showErrorMessage('Compilation failed. See output for details.');
            } else {
                outputChannel.appendLine(`Compilation successful: ${outputPath}`);
                vscode.window.showInformationMessage('Contract compiled successfully');
            }
        },
    );
}

async function findServerExecutable(configPath: string): Promise<string | undefined> {
    // If it's an absolute path, check if it exists
    if (path.isAbsolute(configPath)) {
        try {
            await vscode.workspace.fs.stat(vscode.Uri.file(configPath));
            return configPath;
        } catch {
            return undefined;
        }
    }

    // Try to find in PATH
    return new Promise((resolve) => {
        const command = process.platform === 'win32' ? 'where' : 'which';
        exec(`${command} ${configPath}`, (error, stdout) => {
            if (error) {
                resolve(undefined);
            } else {
                resolve(stdout.trim().split('\n')[0]);
            }
        });
    });
}

async function findQscExecutable(): Promise<string | undefined> {
    return new Promise((resolve) => {
        const command = process.platform === 'win32' ? 'where' : 'which';
        exec(`${command} qsc`, (error, stdout) => {
            if (error) {
                resolve(undefined);
            } else {
                resolve(stdout.trim().split('\n')[0]);
            }
        });
    });
}
