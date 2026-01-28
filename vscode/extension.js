const vscode = require('vscode');
const { spawn } = require('child_process');
const path = require('path');

let diagnosticCollection;
let outputChannel;

function activate(context) {
    console.log('EdgeValidator extension activated');

    // Create output channel
    outputChannel = vscode.window.createOutputChannel('EdgeValidator');
    
    // Create diagnostic collection for showing errors in Problems panel
    diagnosticCollection = vscode.languages.createDiagnosticCollection('edgeValidator');
    context.subscriptions.push(diagnosticCollection);

    // Register commands
    context.subscriptions.push(
        vscode.commands.registerCommand('edge-validator.validate', () => {
            const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
            if (workspaceFolder) {
                validateProject(workspaceFolder.uri.fsPath);
            } else {
                vscode.window.showErrorMessage('No workspace folder open');
            }
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('edge-validator.validateFile', () => {
            const editor = vscode.window.activeTextEditor;
            if (editor && editor.document.languageId === 'swift') {
                const workspaceFolder = vscode.workspace.getWorkspaceFolder(editor.document.uri);
                if (workspaceFolder) {
                    validateProject(workspaceFolder.uri.fsPath);
                }
            }
        })
    );

    // Auto-validate on save
    context.subscriptions.push(
        vscode.workspace.onDidSaveTextDocument((document) => {
            const config = vscode.workspace.getConfiguration('edgeValidator');
            if (config.get('autoValidate') && document.languageId === 'swift') {
                const workspaceFolder = vscode.workspace.getWorkspaceFolder(document.uri);
                if (workspaceFolder) {
                    validateProject(workspaceFolder.uri.fsPath);
                }
            }
        })
    );

    // Status bar item
    const statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
    statusBarItem.text = '$(shield) EdgeValidator';
    statusBarItem.command = 'edge-validator.validate';
    statusBarItem.tooltip = 'Click to validate macOS compatibility';
    statusBarItem.show();
    context.subscriptions.push(statusBarItem);
}

function getCliPath() {
    const config = vscode.workspace.getConfiguration('edgeValidator');
    const customPath = config.get('cliPath');
    
    if (customPath && customPath.length > 0) {
        return customPath;
    }
    
    // Try to find in PATH or common locations
    if (process.platform === 'win32') {
        return 'edge-validator.exe';
    }
    return 'edge-validator';
}

async function validateProject(projectPath) {
    outputChannel.clear();
    outputChannel.show(true);
    outputChannel.appendLine('═'.repeat(60));
    outputChannel.appendLine('EdgeValidator - Analyzing: ' + projectPath);
    outputChannel.appendLine('═'.repeat(60));
    outputChannel.appendLine('');

    const cliPath = getCliPath();
    const config = vscode.workspace.getConfiguration('edgeValidator');
    const minMacOS = config.get('minMacOS');

    const args = [projectPath, '--json'];
    if (minMacOS) {
        args.push('--min-macos', minMacOS);
    }

    return new Promise((resolve) => {
        const child = spawn(cliPath, args, { shell: true });
        let stdout = '';
        let stderr = '';

        child.stdout.on('data', (data) => {
            stdout += data.toString();
        });

        child.stderr.on('data', (data) => {
            stderr += data.toString();
        });

        child.on('close', (code) => {
            try {
                const result = JSON.parse(stdout);
                displayResults(projectPath, result);
                resolve(result);
            } catch (e) {
                outputChannel.appendLine('Error parsing results:');
                outputChannel.appendLine(stderr || stdout || e.message);
                vscode.window.showErrorMessage('EdgeValidator: Failed to parse results. Is edge-validator.exe in your PATH?');
                resolve(null);
            }
        });

        child.on('error', (err) => {
            outputChannel.appendLine('Error running EdgeValidator: ' + err.message);
            outputChannel.appendLine('');
            outputChannel.appendLine('Make sure edge-validator.exe is installed and in your PATH.');
            outputChannel.appendLine('Or set the path in settings: edgeValidator.cliPath');
            vscode.window.showErrorMessage('EdgeValidator: ' + err.message);
            resolve(null);
        });
    });
}

function displayResults(projectPath, result) {
    // Clear previous diagnostics
    diagnosticCollection.clear();

    // Output summary
    outputChannel.appendLine('PROJECT: ' + result.project.name);
    outputChannel.appendLine('Declared macOS: ' + (result.project.min_macos || 'Not specified'));
    outputChannel.appendLine('Required macOS: ' + result.summary.required_macos);
    outputChannel.appendLine('');
    outputChannel.appendLine('Errors: ' + result.summary.errors);
    outputChannel.appendLine('Warnings: ' + result.summary.warnings);
    outputChannel.appendLine('');

    if (result.summary.errors === 0 && result.summary.warnings === 0) {
        outputChannel.appendLine('✅ All checks passed!');
        vscode.window.showInformationMessage('EdgeValidator: All checks passed! ✅');
        return;
    }

    // Show conflict if exists
    if (result.conflicts && result.conflicts.length > 0) {
        outputChannel.appendLine('⚠️  VERSION CONFLICT DETECTED');
        outputChannel.appendLine('   Your code requires macOS ' + result.summary.required_macos);
        outputChannel.appendLine('   But declares support for macOS ' + result.project.min_macos);
        outputChannel.appendLine('');
    }

    // Group diagnostics by file
    const diagnosticMap = new Map();

    if (result.unguarded_apis) {
        result.unguarded_apis.forEach(api => {
            const filePath = path.join(projectPath, api.file);
            const uri = vscode.Uri.file(filePath);
            
            const line = Math.max(0, (api.line || 1) - 1);
            const range = new vscode.Range(line, 0, line, 1000);
            
            const severity = vscode.DiagnosticSeverity.Warning;
            const message = `${api.symbol} requires macOS ${api.required_version}` +
                (api.fix_suggestion ? ` (Fix: Use ${api.fix_suggestion.fallback})` : '');
            
            const diagnostic = new vscode.Diagnostic(range, message, severity);
            diagnostic.source = 'EdgeValidator';
            diagnostic.code = api.symbol;

            if (!diagnosticMap.has(uri.toString())) {
                diagnosticMap.set(uri.toString(), []);
            }
            diagnosticMap.get(uri.toString()).push(diagnostic);

            outputChannel.appendLine(`${api.file}:${api.line}: ${api.symbol} requires macOS ${api.required_version}`);
        });
    }

    // Apply diagnostics
    diagnosticMap.forEach((diagnostics, uriString) => {
        diagnosticCollection.set(vscode.Uri.parse(uriString), diagnostics);
    });

    outputChannel.appendLine('');
    outputChannel.appendLine('═'.repeat(60));
    
    const issueCount = result.summary.errors + result.summary.warnings;
    vscode.window.showWarningMessage(
        `EdgeValidator: Found ${issueCount} compatibility issue(s). Check Problems panel.`,
        'Show Output'
    ).then(selection => {
        if (selection === 'Show Output') {
            outputChannel.show();
        }
    });
}

function deactivate() {
    if (diagnosticCollection) {
        diagnosticCollection.dispose();
    }
    if (outputChannel) {
        outputChannel.dispose();
    }
}

module.exports = {
    activate,
    deactivate
};


// Patent Pending, Owner Daryll Clint Anderson
