# EdgeValidator

**Validate macOS/iOS app compatibility from Windows or Linux — no Mac required.**

EdgeValidator statically analyzes Swift projects to detect API compatibility issues before you even compile. It catches:

- ❌ **Unguarded version-specific APIs** (e.g., using `Regex` without `@available(macOS 13.0, *)`)
- ❌ **Version conflicts** (declaring support for macOS 10.15 but using macOS 14 APIs)
- ⚠️ **Platform-specific code** (detecting macOS-only vs iOS-only frameworks)
- ✅ **Properly guarded code** (recognizing `#available` and `@available` guards)

## Why EdgeValidator?

**Problem:** You're developing a macOS/iOS app on Windows or Linux. You write code, push to GitHub, wait for CI to run on a Mac... and discover your code won't compile because you used an API that requires macOS 13 but your app targets macOS 10.15.

**Solution:** EdgeValidator catches these issues instantly on any platform. No Mac needed. No compilation. No waiting.

## Installation

```bash
# npm (global)
npm install -g edge-validator

# npx (no install)
npx edge-validator ./your-swift-project
```

## Usage

### Command Line

```bash
# Basic validation
edge-validator ./MyApp

# JSON output
edge-validator ./MyApp --json

# Save results to file
edge-validator ./MyApp -o results.json

# Override minimum version
edge-validator ./MyApp --min-macos 12.0

# Strict mode (warnings = errors)
edge-validator ./MyApp --strict
```

### GitHub Action

```yaml
- name: Validate macOS Compatibility
  uses: edge-software/edge-validator@v1
  with:
    path: '.'
    strict: false
```

## Example Output

```
╔════════════════════════════════════════════════════════════╗
║              EdgeValidator - macOS Contract Validator      ║
╚════════════════════════════════════════════════════════════╝

PROJECT INFORMATION
────────────────────────────────────────────────────────────
  Project:      MyApp
  Build System: xcode
  Swift:        5.0
  Min macOS:    10.15

VERSION CONSTRAINTS
────────────────────────────────────────────────────────────
  ✖ CONFLICT DETECTED
    Declared minimum: macOS 10.15
    Required minimum: macOS 13.0
    → Code will crash on macOS 10.15 through 12.9

UNGUARDED VERSION-SPECIFIC APIs
────────────────────────────────────────────────────────────
  MyApp/NetworkManager.swift
    Line 22: Regex( requires macOS 13.0
      → Fix: Use NSRegularExpression
    Line 45: .task requires macOS 12.0
      → Fix: Use .onAppear with DispatchQueue

FIX SUGGESTIONS
────────────────────────────────────────────────────────────
  Regex( (requires macOS 13.0)
    Fallback: NSRegularExpression
    Note: NSRegularExpression requires different matching API

✖ VALIDATION FAILED
  1 error(s), 2 warning(s)
```

## What It Detects

### 200+ APIs Tracked

| Category | Examples |
|----------|----------|
| Swift Language | `async/await`, `Regex`, `@Observable` |
| SwiftUI | `NavigationStack`, `.task`, `.searchable`, `Grid` |
| Foundation | `URL(filePath:)`, `.formatted()`, `AttributedString` |
| AppKit | 47 macOS-only classes |
| CryptoKit | `SHA256`, `AES.GCM`, `P256` |
| And more... | StoreKit 2, SwiftData, Metal, Network framework |

### Build Systems Supported

- ✅ Swift Package Manager (Package.swift)
- ✅ Xcode projects (.xcodeproj)
- ✅ Mixed projects (both)

## How It Works

EdgeValidator doesn't compile your code. It doesn't need Apple's SDKs. Instead, it:

1. **Parses** your Swift files looking for API usage patterns
2. **Checks** against a database of known version requirements
3. **Detects** `@available` and `#available` guards
4. **Reports** unguarded APIs with fix suggestions

It's like having a macOS version expert review your code — but instant and automated.

## Exit Codes

| Code | Meaning |
|------|---------|
| 0 | All checks passed |
| 1 | Warnings found (or errors in strict mode) |
| 2 | Errors found |

## License

MIT © Clint Anderson

---

**Built with ❤️ for developers who can't (or won't) buy a Mac.**
