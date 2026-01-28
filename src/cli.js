#!/usr/bin/env node

/**
 * EdgeValidator CLI
 * macOS Contract Validator - Validate macOS/iOS apps from Windows
 * 
 * Created: January 2026
 * Author: Clint Anderson
 */

const fs = require('fs');
const path = require('path');
const { LicenseManager, TIERS, FREE_FILE_LIMIT } = require('./license.js');

// ANSI color codes for terminal output
const colors = {
    reset: '\x1b[0m',
    bold: '\x1b[1m',
    dim: '\x1b[2m',
    
    // Text colors
    red: '\x1b[31m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    magenta: '\x1b[35m',
    cyan: '\x1b[36m',
    white: '\x1b[37m',
    
    // Background colors
    bgRed: '\x1b[41m',
    bgGreen: '\x1b[42m',
    bgYellow: '\x1b[43m',
};

// Helper functions for colored output
const c = {
    error: (text) => `${colors.red}${colors.bold}${text}${colors.reset}`,
    warning: (text) => `${colors.yellow}${text}${colors.reset}`,
    success: (text) => `${colors.green}${text}${colors.reset}`,
    info: (text) => `${colors.cyan}${text}${colors.reset}`,
    bold: (text) => `${colors.bold}${text}${colors.reset}`,
    dim: (text) => `${colors.dim}${text}${colors.reset}`,
    file: (text) => `${colors.blue}${text}${colors.reset}`,
    version: (text) => `${colors.magenta}${text}${colors.reset}`,
};

// Symbols for output
const symbols = {
    error: '✖',
    warning: '⚠',
    success: '✔',
    info: 'ℹ',
    arrow: '→',
    bullet: '•',
};

class EdgeValidatorCLI {
    constructor() {
        this.args = process.argv.slice(2);
        this.options = this.parseArgs();
    }

    parseArgs() {
        const options = {
            path: null,
            format: 'pretty',  // pretty, json, summary
            outputFile: null,
            minMacOS: null,
            minIOS: null,
            strict: false,
            help: false,
            version: false,
            listVersions: false,
            // License options
            activate: null,
            deactivate: false,
            status: false,
            generateKey: false,
        };

        for (let i = 0; i < this.args.length; i++) {
            const arg = this.args[i];
            
            if (arg === '-h' || arg === '--help') {
                options.help = true;
            } else if (arg === '-v' || arg === '--version') {
                options.version = true;
            } else if (arg === '-f' || arg === '--format') {
                options.format = this.args[++i] || 'pretty';
            } else if (arg === '-o' || arg === '--output') {
                options.outputFile = this.args[++i];
            } else if (arg === '--min-macos') {
                options.minMacOS = this.args[++i];
            } else if (arg === '--min-ios') {
                options.minIOS = this.args[++i];
            } else if (arg === '--list-versions' || arg === '--profiles') {
                options.listVersions = true;
            } else if (arg === '--strict') {
                options.strict = true;
            } else if (arg === '--json') {
                options.format = 'json';
            } else if (arg === '--summary') {
                options.format = 'summary';
            } else if (arg === '--activate') {
                options.activate = this.args[++i];
            } else if (arg === '--deactivate') {
                options.deactivate = true;
            } else if (arg === '--status') {
                options.status = true;
            } else if (arg === '--generate-key') {
                options.generateKey = true;
            } else if (!arg.startsWith('-')) {
                options.path = arg;
            }
        }

        // Legacy support: --min-macos maps to minVersion
        if (options.minMacOS) {
            options.minVersion = options.minMacOS;
        }

        return options;
    }

    showHelp() {
        console.log(`
${c.bold('EdgeValidator')} - macOS Contract Validator

${c.bold('USAGE:')}
  edge-validator <path> [options]

${c.bold('ARGUMENTS:')}
  <path>              Path to Swift project directory

${c.bold('OPTIONS:')}
  -h, --help          Show this help message
  -v, --version       Show version number
  -f, --format <fmt>  Output format: pretty (default), json, summary
  -o, --output <file> Write results to file
  --json              Shorthand for --format json
  --summary           Shorthand for --format summary
  --min-macos <ver>   Override minimum macOS version check (e.g., 13.0)
  --min-ios <ver>     Set minimum iOS version (auto-converts to macOS)
  --list-versions     Show all version profiles and what APIs they include
  --strict            Treat warnings as errors

${c.bold('LICENSE:')}
  --status            Show license status and remaining validations
  --activate <key>    Activate a license key (EV-XXXX-XXXX-XXXX-XXXX)
  --deactivate        Deactivate current license

${c.bold('FREE TIER:')}
  • 5 validations per day
  • Up to 10 files per validation
  
  Upgrade at: https://andersonsys.gumroad.com

${c.bold('VERSION MAPPING:')}
  macOS 10.15 = iOS 13    macOS 12.0 = iOS 15    macOS 14.0 = iOS 17
  macOS 11.0  = iOS 14    macOS 13.0 = iOS 16    macOS 15.0 = iOS 18

${c.bold('EXAMPLES:')}
  edge-validator ./MyApp
  edge-validator ./MyApp --min-ios 16.0
  edge-validator ./MyApp --status
  edge-validator --activate EV-XXXX-XXXX-XXXX-XXXX

${c.bold('EXIT CODES:')}
  0  All checks passed
  1  Warnings found (or errors in strict mode)
  2  Errors found

${c.dim('Created by Clint Anderson | Edge Software')}
${c.dim('Patent Pending')}
`);
    }

    showVersion() {
        console.log('EdgeValidator v0.2.0');
    }

    printHeader() {
        console.log('');
        console.log(c.bold('╔════════════════════════════════════════════════════════════╗'));
        console.log(c.bold('║') + '              ' + c.info('EdgeValidator') + ' - macOS Contract Validator         ' + c.bold('║'));
        console.log(c.bold('║') + '                   ' + c.dim('Validate from Windows') + '                      ' + c.bold('║'));
        console.log(c.bold('╚════════════════════════════════════════════════════════════╝'));
        console.log('');
    }

    printProjectInfo(result) {
        console.log(c.bold('PROJECT INFORMATION'));
        console.log(c.dim('─'.repeat(60)));
        
        const projName = result.run.repo.name;
        const buildSystems = result.project_detect.build_system.join(', ') || 'Unknown';
        const swiftVersion = result.project_detect.swift_tools_version || 'Unknown';
        const declaredMacOS = result.constraints.declared_min_macos || 'Not specified';
        
        console.log(`  ${c.dim('Project:')}      ${c.bold(projName)}`);
        console.log(`  ${c.dim('Build System:')} ${buildSystems}`);
        console.log(`  ${c.dim('Swift:')}        ${swiftVersion}`);
        console.log(`  ${c.dim('Min macOS:')}    ${c.version(declaredMacOS)}`);
        console.log('');
    }

    printAnalysisSummary(result) {
        const fileCount = new Set();
        result.modules.imports.forEach(imp => imp.files.forEach(f => fileCount.add(f)));
        
        console.log(c.bold('ANALYSIS SUMMARY'));
        console.log(c.dim('─'.repeat(60)));
        console.log(`  ${c.dim('Files analyzed:')}     ${fileCount.size}`);
        console.log(`  ${c.dim('Modules imported:')}   ${result.modules.imports.length}`);
        console.log(`  ${c.dim('macOS-only modules:')} ${result.modules.macos_only_imports.length}`);
        console.log(`  ${c.dim('Availability guards:')} ${result.availability_guards.found.length}`);
        console.log(`  ${c.dim('Version-gated APIs:')} ${result.symbols.version_gated.length}`);
        console.log('');
    }

    printFindings(result) {
        const errors = result.findings.errors;
        const warnings = result.findings.warnings;
        const notes = result.findings.notes;

        // Errors
        if (errors.length > 0) {
            console.log(c.error(`${symbols.error} ERRORS (${errors.length})`));
            console.log(c.dim('─'.repeat(60)));
            errors.forEach(err => {
                console.log(`  ${c.error(symbols.error)} ${err.message}`);
                if (err.impact) {
                    console.log(`    ${c.dim(symbols.arrow)} ${err.impact}`);
                }
                if (err.file) {
                    console.log(`    ${c.dim('at')} ${c.file(err.file)}:${err.line}`);
                }
            });
            console.log('');
        }

        // Warnings
        if (warnings.length > 0) {
            console.log(c.warning(`${symbols.warning} WARNINGS (${warnings.length})`));
            console.log(c.dim('─'.repeat(60)));
            warnings.forEach(warn => {
                console.log(`  ${c.warning(symbols.warning)} ${warn.message}`);
                if (warn.file) {
                    console.log(`    ${c.dim('at')} ${c.file(warn.file)}:${warn.line}`);
                }
            });
            console.log('');
        }

        // Notes (only show if no errors)
        if (errors.length === 0 && notes.length > 0) {
            console.log(c.info(`${symbols.info} NOTES (${notes.length})`));
            console.log(c.dim('─'.repeat(60)));
            notes.slice(0, 5).forEach(note => {  // Show max 5 notes
                console.log(`  ${c.info(symbols.info)} ${note.message}`);
            });
            if (notes.length > 5) {
                console.log(c.dim(`  ... and ${notes.length - 5} more`));
            }
            console.log('');
        }
    }

    printUnguardedAPIs(result) {
        const unguarded = result.symbols.unguarded_version_specific;
        if (unguarded.length === 0) return;

        console.log(c.warning('UNGUARDED VERSION-SPECIFIC APIs'));
        console.log(c.dim('─'.repeat(60)));
        
        // Group by file
        const byFile = {};
        unguarded.forEach(api => {
            if (!byFile[api.file]) byFile[api.file] = [];
            byFile[api.file].push(api);
        });

        Object.entries(byFile).forEach(([file, apis]) => {
            console.log(`  ${c.file(file)}`);
            apis.forEach(api => {
                console.log(`    ${c.dim('Line ' + api.line + ':')} ${c.bold(api.symbol)} ${c.dim('requires')} ${c.version('macOS ' + api.required_version)}`);
                // Show fix suggestion if available
                if (api.fix_suggestion) {
                    console.log(`      ${c.success('→ Fix:')} Use ${c.info(api.fix_suggestion.fallback)}`);
                }
            });
        });
        console.log('');
    }

    printFixSuggestions(result) {
        const unguarded = result.symbols.unguarded_version_specific;
        const withFixes = unguarded.filter(api => api.fix_suggestion);
        if (withFixes.length === 0) return;

        // Get unique symbols that have fixes
        const uniqueSymbols = new Map();
        withFixes.forEach(api => {
            if (!uniqueSymbols.has(api.symbol)) {
                uniqueSymbols.set(api.symbol, api);
            }
        });

        console.log(c.success('FIX SUGGESTIONS'));
        console.log(c.dim('─'.repeat(60)));
        
        [...uniqueSymbols.values()].slice(0, 5).forEach(api => {
            console.log(`  ${c.bold(api.symbol)} ${c.dim('(requires macOS ' + api.required_version + ')')}`);
            console.log(`    ${c.dim('Fallback:')} ${c.info(api.fix_suggestion.fallback)}`);
            console.log(`    ${c.dim('Note:')} ${api.fix_suggestion.note}`);
            console.log('');
        });

        if (uniqueSymbols.size > 5) {
            console.log(c.dim(`  ... and ${uniqueSymbols.size - 5} more fixes available in JSON output`));
            console.log('');
        }
    }

    printConstraints(result) {
        const declared = result.constraints.declared_min_macos;
        const inferred = result.constraints.inferred_min_macos;
        const conflict = result.constraints.conflict;

        console.log(c.bold('VERSION CONSTRAINTS'));
        console.log(c.dim('─'.repeat(60)));
        
        if (conflict) {
            console.log(`  ${c.error(symbols.error)} ${c.error('CONFLICT DETECTED')}`);
            console.log(`    Declared minimum: ${c.version('macOS ' + declared)}`);
            console.log(`    Required minimum: ${c.version('macOS ' + inferred)}`);
            console.log(`    ${c.dim(symbols.arrow)} Code will crash on macOS ${declared} through ${parseFloat(inferred) - 0.1}`);
        } else {
            console.log(`  ${c.success(symbols.success)} No version conflicts`);
            console.log(`    Declared: ${c.version('macOS ' + (declared || 'Not specified'))}`);
            console.log(`    Required: ${c.version('macOS ' + (inferred || declared || 'Unknown'))}`);
        }
        console.log('');
    }

    printFinalStatus(result) {
        const errors = result.findings.errors.length;
        const warnings = result.findings.warnings.length;

        console.log(c.dim('═'.repeat(60)));
        
        if (errors > 0) {
            console.log(c.error(`${symbols.error} VALIDATION FAILED`));
            console.log(`  ${errors} error(s), ${warnings} warning(s)`);
        } else if (warnings > 0) {
            console.log(c.warning(`${symbols.warning} VALIDATION PASSED WITH WARNINGS`));
            console.log(`  ${warnings} warning(s)`);
        } else {
            console.log(c.success(`${symbols.success} VALIDATION PASSED`));
            console.log(c.dim('  No compatibility issues detected'));
        }
        console.log('');
    }

    printSummaryFormat(result) {
        const errors = result.findings.errors.length;
        const warnings = result.findings.warnings.length;
        const declared = result.constraints.declared_min_macos || 'N/A';
        const inferred = result.constraints.inferred_min_macos || 'N/A';
        
        console.log(`Project: ${result.run.repo.name}`);
        console.log(`Declared macOS: ${declared}`);
        console.log(`Required macOS: ${inferred}`);
        console.log(`Errors: ${errors}`);
        console.log(`Warnings: ${warnings}`);
        console.log(`Status: ${errors > 0 ? 'FAILED' : warnings > 0 ? 'PASSED_WITH_WARNINGS' : 'PASSED'}`);
    }

    async run() {
        const licenseManager = new LicenseManager();

        // Handle help/version
        if (this.options.help) {
            this.showHelp();
            process.exit(0);
        }

        if (this.options.version) {
            this.showVersion();
            process.exit(0);
        }

        // Handle license commands
        if (this.options.status) {
            console.log('\n' + licenseManager.getStatusMessage() + '\n');
            process.exit(0);
        }

        if (this.options.activate) {
            const result = licenseManager.activateLicense(this.options.activate);
            console.log('\n' + result.message + '\n');
            process.exit(result.success ? 0 : 1);
        }

        if (this.options.deactivate) {
            const result = licenseManager.deactivateLicense();
            console.log('\n' + result.message + '\n');
            process.exit(0);
        }

        if (this.options.generateKey) {
            // Hidden option for generating keys (for your use)
            const tier = this.args[this.args.indexOf('--generate-key') + 1] || 'starter';
            if (!['starter', 'pro', 'unlimited'].includes(tier)) {
                console.log('Valid tiers: starter, pro, unlimited');
                process.exit(1);
            }
            console.log(`\nGenerated ${tier.toUpperCase()} license key:`);
            console.log(LicenseManager.generateLicenseKey(tier));
            console.log('');
            process.exit(0);
        }

        // Handle --list-versions
        if (this.options.listVersions) {
            const { printVersionProfiles } = require('./analyzer.js');
            printVersionProfiles();
            process.exit(0);
        }

        // Check usage limits before validation
        const usageCheck = licenseManager.checkUsage();
        if (!usageCheck.allowed) {
            console.error(usageCheck.message);
            process.exit(1);
        }

        // Validate path
        if (!this.options.path) {
            console.error(c.error('Error: No project path specified'));
            console.error('Run with --help for usage information');
            process.exit(2);
        }

        const projectPath = path.resolve(this.options.path);
        if (!fs.existsSync(projectPath)) {
            console.error(c.error(`Error: Path does not exist: ${projectPath}`));
            process.exit(2);
        }

        // Import and run analyzer with options
        const { EdgeValidatorAnalyzer, iosToMacOS } = require('./analyzer.js');
        
        // Build analyzer options
        const analyzerOptions = {
            minMacOS: this.options.minMacOS,
            minIOS: this.options.minIOS,
            strict: this.options.strict,
        };
        
        // Convert iOS version to macOS if specified
        if (this.options.minIOS && !this.options.minMacOS) {
            analyzerOptions.minMacOS = iosToMacOS(this.options.minIOS);
            console.log(c.dim(`iOS ${this.options.minIOS} → macOS ${analyzerOptions.minMacOS}`));
        }
        
        const analyzer = new EdgeValidatorAnalyzer(projectPath, analyzerOptions);
        const result = await analyzer.analyze();

        // Override min version if specified (use the resolved macOS version)
        const effectiveMinVersion = analyzerOptions.minMacOS || this.options.minVersion;
        if (effectiveMinVersion) {
            result.constraints.declared_min_macos = effectiveMinVersion;
            // Recalculate conflict
            if (result.constraints.inferred_min_macos) {
                result.constraints.conflict = 
                    parseFloat(result.constraints.inferred_min_macos) > parseFloat(effectiveMinVersion);
            }
        }

        // Output based on format
        if (this.options.format === 'json') {
            const output = JSON.stringify(result, null, 2);
            if (this.options.outputFile) {
                fs.writeFileSync(this.options.outputFile, output);
                console.log(`Results written to ${this.options.outputFile}`);
            } else {
                console.log(output);
            }
        } else if (this.options.format === 'summary') {
            this.printSummaryFormat(result);
        } else {
            // Pretty format
            this.printHeader();
            this.printProjectInfo(result);
            this.printAnalysisSummary(result);
            this.printConstraints(result);
            this.printUnguardedAPIs(result);
            this.printFixSuggestions(result);
            this.printFindings(result);
            this.printFinalStatus(result);

            // Save JSON as well if output file specified
            if (this.options.outputFile) {
                fs.writeFileSync(this.options.outputFile, JSON.stringify(result, null, 2));
                console.log(c.dim(`Full results saved to: ${this.options.outputFile}`));
            }

            // Show usage status for free tier
            if (usageCheck.tier === 'free') {
                console.log(c.dim(`${usageCheck.remaining - 1} free validations remaining today`));
                console.log(c.dim('Upgrade for unlimited: https://edgevalidator.com/pro\n'));
            }
        }

        // Record this usage
        licenseManager.recordUsage();

        // Exit code
        const errors = result.findings.errors.length;
        const warnings = result.findings.warnings.length;
        
        if (errors > 0) {
            process.exit(2);
        } else if (warnings > 0 && this.options.strict) {
            process.exit(1);
        } else if (warnings > 0) {
            process.exit(0);  // Warnings don't fail by default
        } else {
            process.exit(0);
        }
    }
}

// Export for module use
module.exports = { EdgeValidatorCLI };

// Run if called directly
if (require.main === module) {
    const cli = new EdgeValidatorCLI();
    cli.run().catch(err => {
        console.error(c.error('Fatal error:'), err.message);
        process.exit(2);
    });
}


// Patent Pending, Owner Daryll Clint Anderson
