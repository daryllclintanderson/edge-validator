/**
 * EdgeValidator - macOS Contract Validator
 * Static analysis without Apple SDKs
 * 
 * Goal: Detect macOS compatibility issues on Windows WITHOUT compiling
 * 
 * Created: January 2026
 * Author: Clint Anderson
 * 
 * Database: 2,686+ symbols extracted from macOS Sequoia SDK
 */

const fs = require('fs');
const path = require('path');

// Load SDK-extracted symbols (from macOS Sequoia)
let SDK_SYMBOLS = {};
try {
    const sdkPath = path.join(__dirname, '..', 'data', 'sdk-symbols.js');
    if (fs.existsSync(sdkPath)) {
        const sdkModule = require(sdkPath);
        SDK_SYMBOLS = sdkModule.SDK_SYMBOLS || {};
        // console.log(`Loaded ${Object.keys(SDK_SYMBOLS).length} SDK symbols`);
    }
} catch (e) {
    // SDK symbols file not found - will use built-in database only
}

// Known macOS-only frameworks/modules
const MACOS_ONLY_MODULES = [
    'Cocoa', 'AppKit', 'SystemConfiguration', 'CoreServices',
    'IOKit', 'DiskArbitration', 'Security', 'CoreWLAN',
    'NetFS', 'OpenDirectory', 'ServiceManagement'
];

// =============================================================================
// VERSION MAPPING: macOS <-> iOS equivalents
// =============================================================================
const VERSION_MAP = {
    // macOS version -> iOS equivalent
    macos_to_ios: {
        '10.15': '13.0', '11.0': '14.0', '12.0': '15.0', '13.0': '16.0',
        '14.0': '17.0', '15.0': '18.0', '26.0': '26.0'
    },
    // iOS version -> macOS equivalent  
    ios_to_macos: {
        '13.0': '10.15', '14.0': '11.0', '15.0': '12.0', '16.0': '13.0',
        '17.0': '14.0', '18.0': '15.0', '26.0': '26.0'
    }
};

// Helper to convert iOS version to macOS
function iosToMacOS(iosVersion) {
    return VERSION_MAP.ios_to_macos[iosVersion] || iosVersion;
}

// Helper to convert macOS version to iOS
function macOSToIOS(macosVersion) {
    return VERSION_MAP.macos_to_ios[macosVersion] || macosVersion;
}

// =============================================================================
// VERSION PROFILES: Human-readable descriptions of what each version supports
// =============================================================================
const VERSION_PROFILES = {
    '10.15': {
        name: 'SwiftUI 1.0',
        macos: '10.15 Catalina',
        ios: '13.0',
        highlights: [
            'SwiftUI basics (View, Text, Image, Button)',
            'Layout stacks (VStack, HStack, ZStack)',
            'Lists, Forms, NavigationView',
            '@State, @Binding, @ObservedObject',
            'ObservableObject + @Published'
        ]
    },
    '11.0': {
        name: 'SwiftUI 2.0',
        macos: '11.0 Big Sur',
        ios: '14.0',
        highlights: [
            '@StateObject, @AppStorage, @SceneStorage',
            'Lazy stacks and grids',
            'App lifecycle (@main, WindowGroup)',
            'Label, Link, TextEditor, Map',
            'ProgressView, DisclosureGroup',
            'SF Symbols with Image(systemName:)',
            'WidgetKit support'
        ]
    },
    '12.0': {
        name: 'SwiftUI 3.0 + Async/Await',
        macos: '12.0 Monterey',
        ios: '15.0',
        highlights: [
            'Swift Concurrency (async/await, Task, actor)',
            '@FocusState, .focused modifier',
            '.searchable, .refreshable, .task',
            'Canvas, TimelineView, AsyncImage',
            'Table (macOS), .swipeActions',
            'AttributedString, .formatted()',
            'StoreKit 2 (Product, Transaction)'
        ]
    },
    '13.0': {
        name: 'SwiftUI 4.0 + Navigation',
        macos: '13.0 Ventura',
        ios: '16.0',
        highlights: [
            'NavigationStack, NavigationSplitView',
            '.navigationDestination, NavigationPath',
            'Swift Charts (Chart, BarMark, LineMark)',
            'ShareLink, PhotosPicker, Transferable',
            'Swift Regex, RegexBuilder',
            'Layout protocol, Grid, ViewThatFits',
            'AppIntents, App Shortcuts'
        ]
    },
    '14.0': {
        name: 'SwiftUI 5.0 + Observation',
        macos: '14.0 Sonoma',
        ios: '17.0',
        highlights: [
            '@Observable macro (replaces ObservableObject)',
            'SwiftData (@Model, ModelContainer)',
            'TipKit (Tip, TipView)',
            '.inspector, ContentUnavailableView',
            'Advanced scroll APIs (.scrollPosition)',
            'MapKit improvements (MapCircle, Marker)',
            '#Predicate macro'
        ]
    },
    '15.0': {
        name: 'SwiftUI 6.0',
        macos: '15.0 Sequoia',
        ios: '18.0',
        highlights: [
            '@Previewable macro',
            'Mesh gradients',
            'Custom containers',
            'SF Symbol animations'
        ]
    },
    '26.0': {
        name: 'SwiftUI 7.0',
        macos: '26.0 Tahoe',
        ios: '26.0',
        highlights: [
            'Liquid Glass design language',
            'Enhanced visionOS integration',
            'Advanced AI-powered features',
            'New system frameworks'
        ]
    }
};

// Get detailed profile for a version
function getVersionProfile(version) {
    return VERSION_PROFILES[version] || null;
}

// Print all version profiles (for --list-versions CLI option)
function printVersionProfiles() {
    console.log('\n\x1b[1m╔════════════════════════════════════════════════════════════╗\x1b[0m');
    console.log('\x1b[1m║\x1b[0m           \x1b[36mEdgeValidator Version Profiles\x1b[0m                   \x1b[1m║\x1b[0m');
    console.log('\x1b[1m╚════════════════════════════════════════════════════════════╝\x1b[0m\n');
    
    const versions = ['10.15', '11.0', '12.0', '13.0', '14.0', '15.0', '26.0'];
    
    for (const ver of versions) {
        const profile = VERSION_PROFILES[ver];
        if (!profile) continue;
        
        console.log(`\x1b[1m\x1b[35mmacOS ${profile.macos}\x1b[0m / \x1b[35miOS ${profile.ios}\x1b[0m - \x1b[36m${profile.name}\x1b[0m`);
        console.log('\x1b[2m────────────────────────────────────────────────────────────\x1b[0m');
        
        for (const highlight of profile.highlights) {
            console.log(`  • ${highlight}`);
        }
        
        // Show key APIs from BASELINE_APIS
        const apis = BASELINE_APIS[ver];
        if (apis && apis.size > 0) {
            const apiList = [...apis].slice(0, 10).join(', ');
            const more = apis.size > 10 ? ` (+${apis.size - 10} more)` : '';
            console.log(`  \x1b[2mKey APIs: ${apiList}${more}\x1b[0m`);
        }
        console.log('');
    }
    
    console.log('\x1b[2mUsage: edge-validator <path> --min-macos 13.0\x1b[0m');
    console.log('\x1b[2m   or: edge-validator <path> --min-ios 16.0\x1b[0m\n');
}

// Get cumulative list of what's AVAILABLE at a target version
function getAvailableAPIs(targetVersion) {
    const available = new Set();
    const versions = ['10.15', '11.0', '12.0', '13.0', '14.0', '15.0', '26.0'];
    
    for (const ver of versions) {
        if (parseFloat(ver) <= parseFloat(targetVersion)) {
            const apis = BASELINE_APIS[ver];
            if (apis) {
                for (const api of apis) {
                    available.add(api);
                }
            }
        }
    }
    return available;
}

// Get list of what's NOT AVAILABLE (requires newer version) for a target
function getUnavailableAPIs(targetVersion) {
    const unavailable = new Map(); // API -> required version
    const versions = ['10.15', '11.0', '12.0', '13.0', '14.0', '15.0', '26.0'];
    
    for (const ver of versions) {
        if (parseFloat(ver) > parseFloat(targetVersion)) {
            const apis = BASELINE_APIS[ver];
            if (apis) {
                for (const api of apis) {
                    unavailable.set(api, ver);
                }
            }
        }
    }
    return unavailable;
}

// =============================================================================
// ALWAYS EXCLUDED: Swift language keywords that should NEVER be flagged
// These are language constructs, not APIs
// =============================================================================
const ALWAYS_EXCLUDED = new Set([
    // Swift keywords - these are part of the language, not APIs
    'var', 'let', 'func', 'class', 'struct', 'enum', 'protocol', 'extension',
    'if', 'else', 'for', 'while', 'switch', 'case', 'return', 'break', 'continue',
    'import', 'public', 'private', 'internal', 'fileprivate', 'open', 'static',
    'override', 'final', 'required', 'convenience', 'init', 'deinit', 'self',
    'super', 'nil', 'true', 'false', 'try', 'catch', 'throw', 'throws', 'rethrows',
    'guard', 'defer', 'where', 'in', 'as', 'is', 'Any', 'Self', 'Type',
    'get', 'set', 'willSet', 'didSet', 'inout', 'mutating', 'nonmutating',
    'lazy', 'weak', 'unowned', 'dynamic', 'optional', 'indirect', 'associatedtype',
    'typealias', 'operator', 'precedencegroup', 'infix', 'prefix', 'postfix',
    'subscript', 'fatalError', 'precondition', 'assert',
    
    // Primitive types - always available
    'Int', 'Int8', 'Int16', 'Int32', 'Int64', 'UInt', 'UInt8', 'UInt16', 'UInt32', 'UInt64',
    'Float', 'Double', 'Bool', 'String', 'Character', 'Array', 'Dictionary', 'Set',
    'Optional', 'Never', 'Void', 'AnyObject', 'AnyClass', 'Error', 'Result', 'Value',
    
    // Standard protocols - always available
    'Codable', 'Encodable', 'Decodable', 'Hashable', 'Equatable', 'Comparable',
    'CustomStringConvertible', 'CustomDebugStringConvertible',
    'Sequence', 'Collection', 'IteratorProtocol', 'RawRepresentable',
    'OptionSet', 'CaseIterable', 'ExpressibleByStringLiteral',
]);

// =============================================================================
// GENERIC IDENTIFIERS: Common variable/property names that match SDK symbols
// These cause false positives because developers use these names constantly
// =============================================================================
const GENERIC_IDENTIFIERS = new Set([
    // Single-word identifiers that are commonly used as variable names
    'id', 'ID', 'name', 'Name', 'title', 'Title', 'label', 'identifier', 'key', 'tag', 'index',
    'description', 'debugDescription', 'displayName', 'localizedDescription',
    'value', 'values', 'data', 'content', 'Content', 'text', 'string', 'number', 'integer',
    'result', 'results', 'response', 'request', 'body', 'payload', 'raw', 'rawValue',
    'info', 'Info', 'metadata', 'attributes', 'properties', 'parameters', 'arguments',
    'state', 'State', 'status', 'Status', 'phase', 'mode', 'type', 'kind', 'category',
    'enabled', 'disabled', 'active', 'inactive', 'visible', 'hidden', 'selected',
    'detail', 'Detail', 'details', 'Details', 'sidebar', 'Sidebar',
    'product', 'Product', 'products', 'Products', 'item', 'Item',
    'perform', 'execute', 'run', 'call', 'invoke', 'handle',
    'isFocused', 'isPresented', 'isShowing', 'isLoading', 'isActive',
    'modelContext', 'viewContext', 'managedObjectContext',
    'binding', 'Binding', 'bindings',  // Common property wrapper variable names
    'highlighted', 'focused', 'editing', 'loading', 'loaded', 'ready', 'pending',
    'success', 'failure', 'error', 'warning', 'valid', 'invalid', 'empty', 'full',
    'isEnabled', 'isDisabled', 'isActive', 'isHidden', 'isVisible', 'isSelected',
    'isEmpty', 'isFull', 'isValid', 'isLoading', 'isEditing', 'isConnected',
    'size', 'width', 'height', 'length', 'count', 'capacity', 'total',
    'frame', 'bounds', 'rect', 'point', 'origin', 'center', 'anchor',
    'x', 'y', 'z', 'min', 'max', 'minimum', 'maximum', 'average', 'sum',
    'top', 'bottom', 'left', 'right', 'leading', 'trailing',
    'topLeading', 'topTrailing', 'bottomLeading', 'bottomTrailing',
    'horizontal', 'vertical', 'inset', 'insets', 'offset', 'margin', 'padding',
    'spacing', 'gap', 'radius', 'corner', 'edge', 'edges', 'axis', 'direction', 'alignment',
    'array', 'list', 'set', 'dictionary', 'map', 'collection', 'sequence',
    'first', 'last', 'next', 'previous', 'current', 'item', 'items',
    'element', 'elements', 'object', 'objects', 'member', 'members',
    'child', 'children', 'parent', 'root', 'head', 'tail',
    'start', 'end', 'begin', 'finish', 'range', 'interval',
    'row', 'rows', 'column', 'columns', 'section', 'sections', 'cell', 'cells',
    'header', 'footer', 'separator', 'divider', 'group', 'groups',
    'date', 'time', 'timestamp', 'duration', 'delay', 'timeout',
    'now', 'today', 'yesterday', 'tomorrow', 'past', 'future',
    'second', 'seconds', 'minute', 'minutes', 'hour', 'hours',
    'day', 'days', 'week', 'weeks', 'month', 'months', 'year', 'years',
    'action', 'actions', 'event', 'events', 'signal', 'message', 'notification',
    'handler', 'callback', 'closure', 'block', 'completion', 'selector',
    'target', 'sender', 'receiver', 'observer', 'listener', 'subscriber',
    'delegate', 'dataSource', 'provider', 'manager', 'controller', 'coordinator',
    'tap', 'click', 'press', 'touch', 'gesture', 'drag', 'drop', 'scroll', 'swipe',
    'submit', 'cancel', 'confirm', 'dismiss', 'present', 'push', 'pop', 'show', 'hide',
    'add', 'remove', 'insert', 'delete', 'update', 'refresh', 'reload', 'reset', 'clear',
    'load', 'save', 'fetch', 'send', 'receive', 'upload', 'download', 'sync',
    'start', 'stop', 'pause', 'resume', 'play', 'toggle', 'switch', 'change',
    'copy', 'paste', 'cut', 'undo', 'redo', 'select', 'deselect', 'highlight',
    'enable', 'disable', 'lock', 'unlock', 'validate', 'invalidate', 'verify',
    'view', 'views', 'subview', 'subviews', 'superview', 'window', 'screen',
    'image', 'images', 'icon', 'icons', 'symbol', 'symbols', 'photo', 'photos',
    'color', 'colors', 'tint', 'accent', 'background', 'foreground', 'fill', 'stroke',
    'font', 'fonts', 'style', 'styles', 'theme', 'appearance', 'format', 'layout', 'design',
    'border', 'shadow', 'opacity', 'alpha', 'blur', 'gradient', 'pattern',
    'animation', 'animations', 'transition', 'transitions', 'transform', 'effect',
    'interaction', 'feedback', 'haptic',
    'path', 'url', 'link', 'route', 'navigation', 'destination', 'source',
    'file', 'files', 'folder', 'folders', 'directory', 'directories', 'document',
    'page', 'pages', 'tab', 'tabs', 'menu', 'toolbar', 'sidebar', 'panel',
    'modal', 'sheet', 'popover', 'alert', 'toast', 'banner', 'overlay',
    'container', 'wrapper', 'stack', 'grid', 'form', 'table', 'outline',
    'user', 'users', 'account', 'profile', 'session', 'token', 'credential',
    'auth', 'authentication', 'authorization', 'permission', 'permissions',
    'login', 'logout', 'signin', 'signout', 'register', 'password', 'email',
    'config', 'configuration', 'settings', 'preferences', 'options', 'defaults',
    'environment', 'context', 'scope', 'namespace', 'bundle', 'resources',
    'locale', 'language', 'region', 'currency', 'unit', 'units',
    'api', 'endpoint', 'server', 'client', 'host', 'port', 'protocol',
    'http', 'https', 'method', 'headers', 'query', 'params', 'json', 'xml',
    'cache', 'storage', 'database', 'store', 'repository', 'model', 'entity',
    'schema', 'migration', 'version', 'versions', 'build', 'release', 'debug',
    'get', 'set', 'with', 'make', 'create', 'configure', 'setup',
    'initialize', 'prepare', 'process', 'parse', 'encode', 'decode',
    'read', 'write', 'open', 'close', 'connect', 'disconnect', 'bind', 'unbind',
    'filter', 'sort', 'reduce', 'find', 'search', 'contains', 'includes',
    'append', 'prepend', 'merge', 'split', 'join', 'trim', 'trimmed', 'replace',
    'formatted', 'localized', 'convert', 'normalize',
    'compare', 'equals', 'hash', 'clone', 'duplicate',
    'print', 'log', 'trace', 'dump', 'describe', 'inspect',
    'custom', 'Custom', 'default', 'Default', 'standard', 'basic', 'simple',
    'primary', 'secondary', 'tertiary', 'main', 'detail', 'preview', 'placeholder',
    'mandatory', 'readonly', 'writable', 'mutable',
    'async', 'concurrent', 'serial', 'parallel',
    'local', 'remote', 'global', 'shared', 'singleton', 'instance',
    'temporary', 'permanent', 'persistent', 'transient', 'volatile', 'cached',
    'encoded', 'decoded', 'compressed', 'encrypted', 'hashed', 'signed',
    'input', 'output', 'parameter', 'argument', 'generic',
    'Item', 'Model', 'Section', 'Results', 'Context', 'Environment', 'Publisher',
    'Subscriber', 'Observer', 'Binding', 'Wrapper', 'Provider', 'Factory',
    'Builder', 'Handler', 'Delegate', 'DataSource', 'Coordinator', 'Router',
    'ViewModel', 'Presenter', 'Interactor', 'UseCase', 'Repository', 'Service',
    'Manager', 'Helper', 'Utility', 'Extension', 'Protocol', 'Base', 'Abstract',
    'Binding', 'Published', 'ObservedObject', 'EnvironmentObject',
    'AppStorage', 'SceneStorage', 'FetchRequest', 'Query',
    'FocusState', 'GestureState', 'Namespace', 'ScaledMetric',
    'ok', 'OK', 'yes', 'no', 'on', 'off', 'all', 'none', 'any', 'some', 'other',
    'new', 'old', 'prev', 'curr', 'temp', 'tmp', 'src', 'dst', 'ref', 'ptr',
    'idx', 'len', 'num', 'val', 'str', 'arr', 'obj', 'err', 'res', 'req', 'msg',
    'fn', 'cb', 'ctx', 'cfg', 'opt', 'arg', 'prop', 'attr', 'elem', 'node',
    'tick', 'ticks', 'frames', 'cycle', 'cycles', 'iteration', 'step',
    'bytes', 'bits', 'utf8', 'utf16', 'ascii', 'unicode', 'encoding', 'charset',
    'pixel', 'pixels', 'scale', 'ratio', 'factor', 'multiplier', 'coefficient',
    'threshold', 'limit', 'cap', 'floor', 'ceiling', 'bound', 'clamp',
    'behavior', 'policy', 'strategy', 'rule', 'rules', 'constraint',
    'validation', 'validator', 'formatter', 'parser', 'serializer', 'deserializer',
    'encoder', 'decoder', 'converter', 'transformer', 'adapter', 'bridge',
    'proxy', 'facade', 'decorator', 'composite', 'mediator',
    'command', 'mutation', 'subscription', 'operation', 'task', 'job',
    'worker', 'thread', 'pool', 'buffer', 'channel', 'pipe',
    'mutex', 'semaphore', 'barrier', 'fence', 'condition',
    'Clock', 'Timer', 'Scheduler', 'Dispatcher', 'Executor', 'Runner',
    'Logger', 'Tracer', 'Monitor', 'Profiler', 'Debugger', 'Inspector',
    'Test', 'Mock', 'Stub', 'Fake', 'Spy', 'Fixture', 'Scenario', 'Spec',
    'publisher', 'subscriber', 'subject', 'sink', 'cancellable', 'upstream', 'downstream',
    'combine', 'zip', 'flatMap', 'compactMap', 'switchToLatest', 'debounce',
    'lines', 'monospaced', 'bold', 'italic', 'underline', 'strikethrough',
    'presented', 'presenting', 'fullscreen', 'compact',
    'regular', 'prominent', 'bordered', 'borderless', 'plain', 'grouped', 'inset',
    'automatic', 'manual', 'interactive', 'animated', 'withAnimation',
    'isEqual', 'mutableCopy',
    'products', 'purchase', 'transaction', 'receipt', 'entitlement',
    'tip', 'tips', 'hint', 'hints', 'suggestion', 'suggestions', 'recommendation',
    'attribute', 'Attribute', 'Parameter', 'Relationship', 'Entity', 'Schema',
    'triggers', 'conditions', 'effects', 'modifiers', 'decorators',
]);

// =============================================================================
// BASELINE APIS: APIs that are "baseline" for each target version
// If targeting this version or higher, these APIs don't need to be flagged
// =============================================================================
const BASELINE_APIS = {
    // macOS 10.15 / iOS 13 - SwiftUI 1.0 baseline
    '10.15': new Set([
        'SwiftUI', 'View', 'Text', 'Image', 'Button', 'VStack', 'HStack', 'ZStack',
        'List', 'NavigationView', 'ScrollView', 'Form', 'Section', 'Spacer', 'Divider',
        '@State', '@Binding', '@ObservedObject', '@EnvironmentObject', '@Environment',
        'ObservableObject', '@Published', 'AnyView', 'EmptyView', 'Color', 'Font',
        'Identifiable', 'UUID', 'URL', 'Data', 'Date',
    ]),
    
    // macOS 11.0 / iOS 14 - SwiftUI 2.0 baseline (includes 10.15)
    '11.0': new Set([
        '@StateObject', '@AppStorage', '@SceneStorage', 'LazyVStack', 'LazyHStack',
        'LazyVGrid', 'LazyHGrid', 'GridItem', 'ScrollViewReader', 'ProgressView',
        'Label', 'Link', 'TextEditor', 'Map', 'DisclosureGroup', 'OutlineGroup',
        'ToolbarItem', 'ToolbarItemGroup', '@main', 'App', 'Scene', 'WindowGroup',
        'DocumentGroup', 'Settings', 'CommandGroup', 'CommandMenu',
        'Image(systemName:', 'UniformTypeIdentifiers', 'UTType',
        '.onChange(of:', 'WidgetKit', 'Widget', 'WidgetBundle', 'TimelineProvider',
    ]),
    
    // macOS 12.0 / iOS 15 - SwiftUI 3.0 baseline (includes 11.0)
    '12.0': new Set([
        '@FocusState', 'FocusState', 'AsyncImage', 'Canvas', 'TimelineView',
        '.task', '.refreshable', '.searchable', '.confirmationDialog', '.swipeActions',
        '.focused', '.overlay(alignment:', '.background(alignment:', '.safeAreaInset',
        'Table', 'TableColumn', 'ControlGroup', 'Material',
        'Task {', 'Task.init', 'async let', 'await ', '@MainActor', 'actor ',
        'AsyncSequence', 'AsyncStream', 'TaskGroup', 'withTaskGroup',
        'withCheckedContinuation', 'withCheckedThrowingContinuation',
        'AttributedString', '.formatted(', 'FormatStyle',
        'StoreKit', 'Product', 'Transaction', 'Product.products',
        '.monospaced', '.monospacedDigit', 'dismiss',
    ]),
    
    // macOS 13.0 / iOS 16 - SwiftUI 4.0 baseline (includes 12.0)
    '13.0': new Set([
        'NavigationStack', 'NavigationSplitView', 'NavigationPath', '.navigationDestination',
        'Layout', 'AnyLayout', 'Grid', 'GridRow', 'ViewThatFits',
        'ShareLink', 'PhotosPicker', 'PhotosPickerItem',
        'Transferable', 'TransferRepresentation',
        'Chart', 'BarMark', 'LineMark', 'PointMark', 'AreaMark', 'RuleMark', 'RectangleMark',
        'Regex(', 'Regex {', 'RegexBuilder', '.wholeMatch', '.firstMatch',
        'URL(filePath:', 'Duration', '.seconds', '.milliseconds',
        '.presentationDetents', '.presentationDragIndicator', '.presentationBackground',
        '.scrollIndicators', '.scrollContentBackground', '.scrollDismissesKeyboard',
        '.fontDesign', '.fontWidth', '.bold', '.italic',
        'AppIntents', 'AppIntent', 'AppShortcut', 'AppShortcutsProvider',
        'foregroundStyle', '.contentTransition', 'Image', 'PHPickerViewController',
        'PHPickerConfiguration', 'WeatherKit', 'WeatherService', 'CurrentWeather', 'DayWeather',
    ]),
    
    // macOS 14.0 / iOS 17 - SwiftUI 5.0 baseline (includes 13.0)
    '14.0': new Set([
        '@Observable', '@Bindable', 'withObservationTracking', 'Observation',
        'SwiftData', '@Model', 'ModelContainer', 'ModelContext', '@Query', 'Schema', '@Attribute', '@Relationship',
        'TipKit', 'Tip', 'TipView', '.popoverTip', 'Tips.configure',
        '.inspector', 'ContentUnavailableView', '.containerRelativeFrame',
        '.scrollTargetBehavior', '.scrollPosition', '.scrollTargetLayout', 'ScrollPosition',
        '.sensoryFeedback', '.symbolEffect',
        'MapCircle', 'MapPolyline', 'MapPolygon', '.mapStyle', 'Marker(',
        'Predicate', '#Predicate', 'PredicateExpressions',
        '.focusedObject', '.toolbar(id:', '.toolbarRole', '.toolbarTitleDisplayMode',
        'SectorMark', '.photosPickerStyle',
    ]),
    
    // macOS 15.0 / iOS 18 - SwiftUI 6.0 baseline (includes 14.0)
    '15.0': new Set([
        '@Previewable', 'CADisplayLink',
        // Add more as iOS 18 / macOS 15 APIs are finalized
    ]),
};

// Build cumulative baseline for a given version
function getBaselineForVersion(targetVersion) {
    const baseline = new Set();
    const versions = ['10.15', '11.0', '12.0', '13.0', '14.0', '15.0', '26.0'];
    
    for (const ver of versions) {
        if (parseFloat(ver) <= parseFloat(targetVersion)) {
            const apis = BASELINE_APIS[ver];
            if (apis) {
                for (const api of apis) {
                    baseline.add(api);
                }
            }
        }
    }
    return baseline;
}

// Check if a symbol should be excluded based on target version
function shouldExcludeSymbol(symbol, targetVersion) {
    // Always exclude Swift keywords and primitives
    if (ALWAYS_EXCLUDED.has(symbol)) return true;
    
    // Always exclude generic identifiers (variable names)
    if (GENERIC_IDENTIFIERS.has(symbol)) return true;
    
    // If targeting a specific version, exclude APIs that are baseline for that version
    if (targetVersion) {
        const baseline = getBaselineForVersion(targetVersion);
        if (baseline.has(symbol)) return true;
    }
    
    return false;
}

// Legacy compatibility - keep old name working (deprecated, use shouldExcludeSymbol instead)
const EXCLUDED_SYMBOLS = ALWAYS_EXCLUDED;

// Modules that exist on both but have macOS-specific APIs
const CROSS_PLATFORM_WITH_MACOS_APIS = [
    'Foundation', 'CoreFoundation', 'Darwin'
];

// iOS-only modules (for detecting wrong platform)
const IOS_ONLY_MODULES = [
    'UIKit', 'ARKit', 'HealthKit', 'HomeKit', 'WatchKit'
];

// Known macOS-specific symbols and their minimum versions
// This is the CONTRACT DATABASE - the core of EdgeValidator
// 
// FORMAT: 'symbol': { module: 'Module', introduced: 'XX.X', macos_only: bool }
// - introduced: Minimum macOS version where this API exists
// - macos_only: true if this API doesn't exist on iOS/tvOS/watchOS
//
const MACOS_SYMBOLS = {
    // ==================== SWIFT LANGUAGE FEATURES ====================
    // Async/Await (Swift 5.5, macOS 12+)
    'Task {': { module: 'Swift', introduced: '12.0', macos_only: false },
    'Task.init': { module: 'Swift', introduced: '12.0', macos_only: false },
    'async let': { module: 'Swift', introduced: '12.0', macos_only: false },
    'await ': { module: 'Swift', introduced: '12.0', macos_only: false },
    '@MainActor': { module: 'Swift', introduced: '12.0', macos_only: false },
    'AsyncSequence': { module: 'Swift', introduced: '12.0', macos_only: false },
    'AsyncStream': { module: 'Swift', introduced: '12.0', macos_only: false },
    'TaskGroup': { module: 'Swift', introduced: '12.0', macos_only: false },
    'withTaskGroup': { module: 'Swift', introduced: '12.0', macos_only: false },
    'Task.detached': { module: 'Swift', introduced: '12.0', macos_only: false },
    'CheckedContinuation': { module: 'Swift', introduced: '12.0', macos_only: false },
    'withCheckedContinuation': { module: 'Swift', introduced: '12.0', macos_only: false },
    'withCheckedThrowingContinuation': { module: 'Swift', introduced: '12.0', macos_only: false },
    
    // Regex (Swift 5.7, macOS 13+)
    'Regex(': { module: 'Swift', introduced: '13.0', macos_only: false },
    'Regex {': { module: 'Swift', introduced: '13.0', macos_only: false },
    'Regex<': { module: 'Swift', introduced: '13.0', macos_only: false },
    '.wholeMatch': { module: 'Swift', introduced: '13.0', macos_only: false },
    '.firstMatch': { module: 'Swift', introduced: '13.0', macos_only: false },
    '.prefixMatch': { module: 'Swift', introduced: '13.0', macos_only: false },
    'RegexBuilder': { module: 'RegexBuilder', introduced: '13.0', macos_only: false },
    
    // Observation Framework (macOS 14+)
    '@Observable': { module: 'Observation', introduced: '14.0', macos_only: false },
    '@Bindable': { module: 'Observation', introduced: '14.0', macos_only: false },
    'withObservationTracking': { module: 'Observation', introduced: '14.0', macos_only: false },
    
    // ==================== FOUNDATION ====================
    // Classic macOS-only
    'NSHomeDirectoryForUser': { module: 'Foundation', introduced: '10.0', macos_only: true },
    'ProcessInfo.processInfo.userName': { module: 'Foundation', introduced: '10.0', macos_only: true },
    'NSUserName': { module: 'Foundation', introduced: '10.0', macos_only: false },
    'NSFullUserName': { module: 'Foundation', introduced: '10.0', macos_only: false },
    'NSHomeDirectory': { module: 'Foundation', introduced: '10.0', macos_only: false },
    
    // URL APIs (macOS 13+)
    'URL(filePath:': { module: 'Foundation', introduced: '13.0', macos_only: false },
    'URL(filePath:directoryHint:': { module: 'Foundation', introduced: '13.0', macos_only: false },
    '.path(percentEncoded:': { module: 'Foundation', introduced: '13.0', macos_only: false },
    'FilePath': { module: 'System', introduced: '12.0', macos_only: false },
    
    // AttributedString (macOS 12+)
    'AttributedString': { module: 'Foundation', introduced: '12.0', macos_only: false },
    'AttributedSubstring': { module: 'Foundation', introduced: '12.0', macos_only: false },
    'AttributeContainer': { module: 'Foundation', introduced: '12.0', macos_only: false },
    
    // Formatter APIs (macOS 12+)
    '.formatted(': { module: 'Foundation', introduced: '12.0', macos_only: false },
    'FormatStyle': { module: 'Foundation', introduced: '12.0', macos_only: false },
    'Date.FormatStyle': { module: 'Foundation', introduced: '12.0', macos_only: false },
    
    // Duration (macOS 13+)
    'Duration': { module: 'Swift', introduced: '13.0', macos_only: false },
    '.seconds': { module: 'Swift', introduced: '13.0', macos_only: false },
    '.milliseconds': { module: 'Swift', introduced: '13.0', macos_only: false },
    
    // ==================== SWIFTUI ====================
    // SwiftUI 1.0 (macOS 10.15)
    'SwiftUI': { module: 'SwiftUI', introduced: '10.15', macos_only: false },
    
    // SwiftUI 2.0 (macOS 11.0)
    '@StateObject': { module: 'SwiftUI', introduced: '11.0', macos_only: false },
    '@AppStorage': { module: 'SwiftUI', introduced: '11.0', macos_only: false },
    '@SceneStorage': { module: 'SwiftUI', introduced: '11.0', macos_only: false },
    '@FocusState': { module: 'SwiftUI', introduced: '12.0', macos_only: false },
    'LazyVGrid': { module: 'SwiftUI', introduced: '11.0', macos_only: false },
    'LazyHGrid': { module: 'SwiftUI', introduced: '11.0', macos_only: false },
    'LazyVStack': { module: 'SwiftUI', introduced: '11.0', macos_only: false },
    'LazyHStack': { module: 'SwiftUI', introduced: '11.0', macos_only: false },
    'ProgressView': { module: 'SwiftUI', introduced: '11.0', macos_only: false },
    'Label': { module: 'SwiftUI', introduced: '11.0', macos_only: false },
    'Link': { module: 'SwiftUI', introduced: '11.0', macos_only: false },
    'TextEditor': { module: 'SwiftUI', introduced: '11.0', macos_only: false },
    'Map': { module: 'SwiftUI', introduced: '11.0', macos_only: false },
    
    // SwiftUI 3.0 (macOS 12.0)
    'AsyncImage': { module: 'SwiftUI', introduced: '12.0', macos_only: false },
    '.task': { module: 'SwiftUI', introduced: '12.0', macos_only: false },
    '.refreshable': { module: 'SwiftUI', introduced: '12.0', macos_only: false },
    '.searchable': { module: 'SwiftUI', introduced: '12.0', macos_only: false },
    'Canvas': { module: 'SwiftUI', introduced: '12.0', macos_only: false },
    'TimelineView': { module: 'SwiftUI', introduced: '12.0', macos_only: false },
    '.confirmationDialog': { module: 'SwiftUI', introduced: '12.0', macos_only: false },
    '.swipeActions': { module: 'SwiftUI', introduced: '12.0', macos_only: false },
    'Table': { module: 'SwiftUI', introduced: '12.0', macos_only: true },  // macOS only!
    
    // SwiftUI 4.0 (macOS 13.0)
    'NavigationStack': { module: 'SwiftUI', introduced: '13.0', macos_only: false },
    'NavigationSplitView': { module: 'SwiftUI', introduced: '13.0', macos_only: false },
    'NavigationPath': { module: 'SwiftUI', introduced: '13.0', macos_only: false },
    '.navigationDestination': { module: 'SwiftUI', introduced: '13.0', macos_only: false },
    'Layout': { module: 'SwiftUI', introduced: '13.0', macos_only: false },
    'AnyLayout': { module: 'SwiftUI', introduced: '13.0', macos_only: false },
    'Grid': { module: 'SwiftUI', introduced: '13.0', macos_only: false },
    'GridRow': { module: 'SwiftUI', introduced: '13.0', macos_only: false },
    'ViewThatFits': { module: 'SwiftUI', introduced: '13.0', macos_only: false },
    'ShareLink': { module: 'SwiftUI', introduced: '13.0', macos_only: false },
    'PhotosPicker': { module: 'PhotosUI', introduced: '13.0', macos_only: false },
    '.contentTransition': { module: 'SwiftUI', introduced: '13.0', macos_only: false },
    
    // SwiftUI 5.0 (macOS 14.0)
    '@Bindable': { module: 'SwiftUI', introduced: '14.0', macos_only: false },
    '.inspector': { module: 'SwiftUI', introduced: '14.0', macos_only: false },
    '.contentMargins': { module: 'SwiftUI', introduced: '14.0', macos_only: false },
    '.scrollTargetBehavior': { module: 'SwiftUI', introduced: '14.0', macos_only: false },
    '.containerRelativeFrame': { module: 'SwiftUI', introduced: '14.0', macos_only: false },
    
    // SwiftUI App Protocol (macOS 11+)
    '@main': { module: 'SwiftUI', introduced: '11.0', macos_only: false },
    'WindowGroup': { module: 'SwiftUI', introduced: '11.0', macos_only: false },
    'DocumentGroup': { module: 'SwiftUI', introduced: '11.0', macos_only: false },
    'Settings': { module: 'SwiftUI', introduced: '11.0', macos_only: true },  // macOS only!
    'MenuBarExtra': { module: 'SwiftUI', introduced: '13.0', macos_only: true },  // macOS only!
    'Window': { module: 'SwiftUI', introduced: '13.0', macos_only: true },  // macOS only!
    
    // ==================== APPKIT (macOS ONLY) ====================
    'NSWorkspace': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSWorkspace.shared': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSApplication': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSApplication.shared': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSWindow': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSView': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSViewController': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSMenu': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSMenuItem': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSToolbar': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSToolbarItem': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSImage': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSImageView': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSTextField': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSTextView': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSButton': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSTableView': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSOutlineView': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSCollectionView': { module: 'AppKit', introduced: '10.5', macos_only: true },
    'NSSplitView': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSSplitViewController': { module: 'AppKit', introduced: '10.10', macos_only: true },
    'NSTabView': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSTabViewController': { module: 'AppKit', introduced: '10.10', macos_only: true },
    'NSStackView': { module: 'AppKit', introduced: '10.9', macos_only: true },
    'NSGridView': { module: 'AppKit', introduced: '10.12', macos_only: true },
    'NSScrollView': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSClipView': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSPopover': { module: 'AppKit', introduced: '10.7', macos_only: true },
    'NSAlert': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSOpenPanel': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSSavePanel': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSStatusBar': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSStatusItem': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSPasteboard': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSDraggingItem': { module: 'AppKit', introduced: '10.7', macos_only: true },
    'NSColorPanel': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSFontPanel': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSPrintInfo': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSPrintOperation': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSRunningApplication': { module: 'AppKit', introduced: '10.6', macos_only: true },
    'NSScreen': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSCursor': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSEvent': { module: 'AppKit', introduced: '10.0', macos_only: true },
    'NSTouch': { module: 'AppKit', introduced: '10.6', macos_only: true },
    'NSGestureRecognizer': { module: 'AppKit', introduced: '10.10', macos_only: true },
    'NSTouchBar': { module: 'AppKit', introduced: '10.12.2', macos_only: true },
    
    // ==================== SYSTEMCONFIGURATION (macOS ONLY) ====================
    'SCDynamicStoreCreate': { module: 'SystemConfiguration', introduced: '10.0', macos_only: true },
    'SCDynamicStoreCopyConsoleUser': { module: 'SystemConfiguration', introduced: '10.0', macos_only: true },
    'SCNetworkReachability': { module: 'SystemConfiguration', introduced: '10.3', macos_only: false },
    
    // ==================== NETWORK FRAMEWORK ====================
    'NWConnection': { module: 'Network', introduced: '10.14', macos_only: false },
    'NWListener': { module: 'Network', introduced: '10.14', macos_only: false },
    'NWEndpoint': { module: 'Network', introduced: '10.14', macos_only: false },
    'NWParameters': { module: 'Network', introduced: '10.14', macos_only: false },
    'NWPath': { module: 'Network', introduced: '10.14', macos_only: false },
    'NWPathMonitor': { module: 'Network', introduced: '10.14', macos_only: false },
    'NWBrowser': { module: 'Network', introduced: '10.15', macos_only: false },
    
    // ==================== CRYPTOKIT ====================
    'CryptoKit': { module: 'CryptoKit', introduced: '10.15', macos_only: false },
    'SHA256': { module: 'CryptoKit', introduced: '10.15', macos_only: false },
    'SHA384': { module: 'CryptoKit', introduced: '10.15', macos_only: false },
    'SHA512': { module: 'CryptoKit', introduced: '10.15', macos_only: false },
    'AES.GCM': { module: 'CryptoKit', introduced: '10.15', macos_only: false },
    'ChaChaPoly': { module: 'CryptoKit', introduced: '10.15', macos_only: false },
    'P256': { module: 'CryptoKit', introduced: '10.15', macos_only: false },
    'P384': { module: 'CryptoKit', introduced: '10.15', macos_only: false },
    'P521': { module: 'CryptoKit', introduced: '10.15', macos_only: false },
    'Curve25519': { module: 'CryptoKit', introduced: '10.15', macos_only: false },
    'HMAC': { module: 'CryptoKit', introduced: '10.15', macos_only: false },
    'SymmetricKey': { module: 'CryptoKit', introduced: '10.15', macos_only: false },
    
    // ==================== COMBINE ====================
    'Combine': { module: 'Combine', introduced: '10.15', macos_only: false },
    '@Published': { module: 'Combine', introduced: '10.15', macos_only: false },
    'ObservableObject': { module: 'Combine', introduced: '10.15', macos_only: false },
    'PassthroughSubject': { module: 'Combine', introduced: '10.15', macos_only: false },
    'CurrentValueSubject': { module: 'Combine', introduced: '10.15', macos_only: false },
    'AnyCancellable': { module: 'Combine', introduced: '10.15', macos_only: false },
    'AnyPublisher': { module: 'Combine', introduced: '10.15', macos_only: false },
    
    // ==================== COREML / VISION ====================
    'MLModel': { module: 'CoreML', introduced: '10.13', macos_only: false },
    'MLFeatureProvider': { module: 'CoreML', introduced: '10.13', macos_only: false },
    'VNRequest': { module: 'Vision', introduced: '10.13', macos_only: false },
    'VNImageRequestHandler': { module: 'Vision', introduced: '10.13', macos_only: false },
    'VNRecognizeTextRequest': { module: 'Vision', introduced: '10.15', macos_only: false },
    'VNDocumentCameraViewController': { module: 'VisionKit', introduced: '10.15', macos_only: false },
    
    // ==================== AVFOUNDATION ====================
    'AVPlayer': { module: 'AVFoundation', introduced: '10.7', macos_only: false },
    'AVPlayerItem': { module: 'AVFoundation', introduced: '10.7', macos_only: false },
    'AVAsset': { module: 'AVFoundation', introduced: '10.7', macos_only: false },
    'AVCaptureSession': { module: 'AVFoundation', introduced: '10.7', macos_only: false },
    'AVCaptureDevice': { module: 'AVFoundation', introduced: '10.7', macos_only: false },
    'AVAudioEngine': { module: 'AVFAudio', introduced: '10.10', macos_only: false },
    'AVAudioSession': { module: 'AVFAudio', introduced: '11.0', macos_only: false },  // Added to macOS 11!
    'AVSpeechSynthesizer': { module: 'AVFoundation', introduced: '10.14', macos_only: false },
    
    // ==================== METAL ====================
    'MTLDevice': { module: 'Metal', introduced: '10.11', macos_only: false },
    'MTLCommandQueue': { module: 'Metal', introduced: '10.11', macos_only: false },
    'MTLRenderPipelineState': { module: 'Metal', introduced: '10.11', macos_only: false },
    'MTLComputePipelineState': { module: 'Metal', introduced: '10.11', macos_only: false },
    'MTLTexture': { module: 'Metal', introduced: '10.11', macos_only: false },
    'MTLBuffer': { module: 'Metal', introduced: '10.11', macos_only: false },
    'MTLCreateSystemDefaultDevice': { module: 'Metal', introduced: '10.11', macos_only: false },
    'MetalKit': { module: 'MetalKit', introduced: '10.11', macos_only: false },
    'MTKView': { module: 'MetalKit', introduced: '10.11', macos_only: false },
    
    // ==================== STOREKIT ====================
    'StoreKit': { module: 'StoreKit', introduced: '10.7', macos_only: false },
    'Product': { module: 'StoreKit', introduced: '12.0', macos_only: false },  // StoreKit 2
    'Transaction': { module: 'StoreKit', introduced: '12.0', macos_only: false },  // StoreKit 2
    'Product.products': { module: 'StoreKit', introduced: '12.0', macos_only: false },
    
    // ==================== UNIFORMS & SHARING ====================
    'UniformTypeIdentifiers': { module: 'UniformTypeIdentifiers', introduced: '11.0', macos_only: false },
    'UTType': { module: 'UniformTypeIdentifiers', introduced: '11.0', macos_only: false },
    'ShareSheet': { module: 'AppKit', introduced: '10.0', macos_only: true },
    
    // ==================== WIDGETS & EXTENSIONS ====================
    'WidgetKit': { module: 'WidgetKit', introduced: '11.0', macos_only: false },
    'Widget': { module: 'WidgetKit', introduced: '11.0', macos_only: false },
    'WidgetBundle': { module: 'WidgetKit', introduced: '11.0', macos_only: false },
    'AppIntents': { module: 'AppIntents', introduced: '13.0', macos_only: false },
    '@AppIntent': { module: 'AppIntents', introduced: '13.0', macos_only: false },
    
    // ==================== SWIFT DATA (macOS 14+) ====================
    'SwiftData': { module: 'SwiftData', introduced: '14.0', macos_only: false },
    '@Model': { module: 'SwiftData', introduced: '14.0', macos_only: false },
    'ModelContainer': { module: 'SwiftData', introduced: '14.0', macos_only: false },
    'ModelContext': { module: 'SwiftData', introduced: '14.0', macos_only: false },
    '@Query': { module: 'SwiftData', introduced: '14.0', macos_only: false },
    
    // ==================== CORE DATA ====================
    'NSPersistentContainer': { module: 'CoreData', introduced: '10.12', macos_only: false },
    'NSPersistentCloudKitContainer': { module: 'CoreData', introduced: '10.15', macos_only: false },
    'NSBatchInsertRequest': { module: 'CoreData', introduced: '10.15', macos_only: false },
    'NSPersistentHistoryTransaction': { module: 'CoreData', introduced: '10.13', macos_only: false },
    
    // ==================== MAPKIT ====================
    'MKMapView': { module: 'MapKit', introduced: '10.9', macos_only: false },
    'MKAnnotation': { module: 'MapKit', introduced: '10.9', macos_only: false },
    'MKLocalSearch': { module: 'MapKit', introduced: '10.9', macos_only: false },
    'MKDirections': { module: 'MapKit', introduced: '10.9', macos_only: false },
    'MKLookAroundScene': { module: 'MapKit', introduced: '13.0', macos_only: false },
    'MKLookAroundSnapshotter': { module: 'MapKit', introduced: '13.0', macos_only: false },
    
    // ==================== CLOUDKIT ====================
    'CKContainer': { module: 'CloudKit', introduced: '10.10', macos_only: false },
    'CKDatabase': { module: 'CloudKit', introduced: '10.10', macos_only: false },
    'CKRecord': { module: 'CloudKit', introduced: '10.10', macos_only: false },
    'CKQuery': { module: 'CloudKit', introduced: '10.10', macos_only: false },
    'CKShare': { module: 'CloudKit', introduced: '10.12', macos_only: false },
    'CKSyncEngine': { module: 'CloudKit', introduced: '14.0', macos_only: false },
    
    // ==================== WEBKIT ====================
    'WKWebView': { module: 'WebKit', introduced: '10.10', macos_only: false },
    'WKWebViewConfiguration': { module: 'WebKit', introduced: '10.10', macos_only: false },
    'WKUserContentController': { module: 'WebKit', introduced: '10.10', macos_only: false },
    'WKScriptMessage': { module: 'WebKit', introduced: '10.10', macos_only: false },
    'WKDownload': { module: 'WebKit', introduced: '11.3', macos_only: false },
    
    // ==================== USERNOTIFICATIONS ====================
    'UNUserNotificationCenter': { module: 'UserNotifications', introduced: '10.14', macos_only: false },
    'UNNotificationRequest': { module: 'UserNotifications', introduced: '10.14', macos_only: false },
    'UNMutableNotificationContent': { module: 'UserNotifications', introduced: '10.14', macos_only: false },
    'UNNotificationTrigger': { module: 'UserNotifications', introduced: '10.14', macos_only: false },
    'UNNotificationAction': { module: 'UserNotifications', introduced: '10.14', macos_only: false },
    
    // ==================== NATURAL LANGUAGE ====================
    'NLTokenizer': { module: 'NaturalLanguage', introduced: '10.14', macos_only: false },
    'NLTagger': { module: 'NaturalLanguage', introduced: '10.14', macos_only: false },
    'NLLanguageRecognizer': { module: 'NaturalLanguage', introduced: '10.14', macos_only: false },
    'NLEmbedding': { module: 'NaturalLanguage', introduced: '10.15', macos_only: false },
    
    // ==================== SPEECH ====================
    'SFSpeechRecognizer': { module: 'Speech', introduced: '10.15', macos_only: false },
    'SFSpeechRecognitionTask': { module: 'Speech', introduced: '10.15', macos_only: false },
    'SFSpeechAudioBufferRecognitionRequest': { module: 'Speech', introduced: '10.15', macos_only: false },
    
    // ==================== CORELOCATION ====================
    'CLLocationManager': { module: 'CoreLocation', introduced: '10.6', macos_only: false },
    'CLGeocoder': { module: 'CoreLocation', introduced: '10.8', macos_only: false },
    'CLLocation': { module: 'CoreLocation', introduced: '10.6', macos_only: false },
    'CLBeaconRegion': { module: 'CoreLocation', introduced: '10.15', macos_only: false },
    
    // ==================== EVENTKIT ====================
    'EKEventStore': { module: 'EventKit', introduced: '10.8', macos_only: false },
    'EKEvent': { module: 'EventKit', introduced: '10.8', macos_only: false },
    'EKReminder': { module: 'EventKit', introduced: '10.8', macos_only: false },
    'EKCalendar': { module: 'EventKit', introduced: '10.8', macos_only: false },
    
    // ==================== CONTACTS ====================
    'CNContactStore': { module: 'Contacts', introduced: '10.11', macos_only: false },
    'CNContact': { module: 'Contacts', introduced: '10.11', macos_only: false },
    'CNMutableContact': { module: 'Contacts', introduced: '10.11', macos_only: false },
    'CNContactFetchRequest': { module: 'Contacts', introduced: '10.11', macos_only: false },
    
    // ==================== PHOTOS ====================
    'PHPhotoLibrary': { module: 'Photos', introduced: '10.13', macos_only: false },
    'PHAsset': { module: 'Photos', introduced: '10.13', macos_only: false },
    'PHFetchResult': { module: 'Photos', introduced: '10.13', macos_only: false },
    'PHImageManager': { module: 'Photos', introduced: '10.13', macos_only: false },
    'PHPickerViewController': { module: 'PhotosUI', introduced: '13.0', macos_only: false },
    'PHPickerConfiguration': { module: 'PhotosUI', introduced: '13.0', macos_only: false },
    
    // ==================== PDFKIT ====================
    'PDFDocument': { module: 'PDFKit', introduced: '10.4', macos_only: false },
    'PDFView': { module: 'PDFKit', introduced: '10.4', macos_only: false },
    'PDFPage': { module: 'PDFKit', introduced: '10.4', macos_only: false },
    'PDFAnnotation': { module: 'PDFKit', introduced: '10.4', macos_only: false },
    
    // ==================== GAMEKIT ====================
    'GKLocalPlayer': { module: 'GameKit', introduced: '10.8', macos_only: false },
    'GKLeaderboard': { module: 'GameKit', introduced: '10.8', macos_only: false },
    'GKAchievement': { module: 'GameKit', introduced: '10.8', macos_only: false },
    'GKMatchmaker': { module: 'GameKit', introduced: '10.8', macos_only: false },
    'GKAccessPoint': { module: 'GameKit', introduced: '11.0', macos_only: false },
    
    // ==================== COREBLUETOOTH ====================
    'CBCentralManager': { module: 'CoreBluetooth', introduced: '10.7', macos_only: false },
    'CBPeripheralManager': { module: 'CoreBluetooth', introduced: '10.9', macos_only: false },
    'CBPeripheral': { module: 'CoreBluetooth', introduced: '10.7', macos_only: false },
    'CBCharacteristic': { module: 'CoreBluetooth', introduced: '10.7', macos_only: false },
    
    // ==================== CORENFC ====================
    'NFCTagReaderSession': { module: 'CoreNFC', introduced: '11.0', macos_only: false },
    'NFCNDEFReaderSession': { module: 'CoreNFC', introduced: '11.0', macos_only: false },
    
    // ==================== ACCELERATE ====================
    'vDSP': { module: 'Accelerate', introduced: '10.0', macos_only: false },
    'vImage': { module: 'Accelerate', introduced: '10.3', macos_only: false },
    'BNNS': { module: 'Accelerate', introduced: '10.12', macos_only: false },
    
    // ==================== COREIMAGE ====================
    'CIFilter': { module: 'CoreImage', introduced: '10.4', macos_only: false },
    'CIImage': { module: 'CoreImage', introduced: '10.4', macos_only: false },
    'CIContext': { module: 'CoreImage', introduced: '10.4', macos_only: false },
    'CIKernel': { module: 'CoreImage', introduced: '10.4', macos_only: false },
    
    // ==================== COREGRAPHICS ====================
    'CGContext': { module: 'CoreGraphics', introduced: '10.0', macos_only: false },
    'CGImage': { module: 'CoreGraphics', introduced: '10.0', macos_only: false },
    'CGPath': { module: 'CoreGraphics', introduced: '10.0', macos_only: false },
    'CGColorSpace': { module: 'CoreGraphics', introduced: '10.0', macos_only: false },
    
    // ==================== COREANIMATION ====================
    'CALayer': { module: 'QuartzCore', introduced: '10.5', macos_only: false },
    'CAAnimation': { module: 'QuartzCore', introduced: '10.5', macos_only: false },
    'CABasicAnimation': { module: 'QuartzCore', introduced: '10.5', macos_only: false },
    'CAKeyframeAnimation': { module: 'QuartzCore', introduced: '10.5', macos_only: false },
    'CATransition': { module: 'QuartzCore', introduced: '10.5', macos_only: false },
    'CADisplayLink': { module: 'QuartzCore', introduced: '14.0', macos_only: false },  // NEW in macOS 14!
    
    // ==================== SPRITEKIT ====================
    'SKView': { module: 'SpriteKit', introduced: '10.9', macos_only: false },
    'SKScene': { module: 'SpriteKit', introduced: '10.9', macos_only: false },
    'SKNode': { module: 'SpriteKit', introduced: '10.9', macos_only: false },
    'SKSpriteNode': { module: 'SpriteKit', introduced: '10.9', macos_only: false },
    'SKAction': { module: 'SpriteKit', introduced: '10.9', macos_only: false },
    'SKPhysicsBody': { module: 'SpriteKit', introduced: '10.9', macos_only: false },
    
    // ==================== SCENEKIT ====================
    'SCNView': { module: 'SceneKit', introduced: '10.8', macos_only: false },
    'SCNScene': { module: 'SceneKit', introduced: '10.8', macos_only: false },
    'SCNNode': { module: 'SceneKit', introduced: '10.8', macos_only: false },
    'SCNGeometry': { module: 'SceneKit', introduced: '10.8', macos_only: false },
    'SCNMaterial': { module: 'SceneKit', introduced: '10.8', macos_only: false },
    
    // ==================== REALITYKIT (macOS 10.15+) ====================
    'RealityKit': { module: 'RealityKit', introduced: '10.15', macos_only: false },
    'ARView': { module: 'RealityKit', introduced: '10.15', macos_only: false },
    'Entity': { module: 'RealityKit', introduced: '10.15', macos_only: false },
    'ModelEntity': { module: 'RealityKit', introduced: '10.15', macos_only: false },
    'AnchorEntity': { module: 'RealityKit', introduced: '10.15', macos_only: false },
    
    // ==================== AUTHENTICATIONSERVICES ====================
    'ASAuthorizationController': { module: 'AuthenticationServices', introduced: '10.15', macos_only: false },
    'ASAuthorizationAppleIDProvider': { module: 'AuthenticationServices', introduced: '10.15', macos_only: false },
    'ASWebAuthenticationSession': { module: 'AuthenticationServices', introduced: '10.15', macos_only: false },
    'ASPasskeyCredentialRequest': { module: 'AuthenticationServices', introduced: '13.0', macos_only: false },
    
    // ==================== LOCALAUTH ====================
    'LAContext': { module: 'LocalAuthentication', introduced: '10.12.2', macos_only: false },
    
    // ==================== MULTIPEERCONNECTIVITY ====================
    'MCSession': { module: 'MultipeerConnectivity', introduced: '10.10', macos_only: false },
    'MCNearbyServiceAdvertiser': { module: 'MultipeerConnectivity', introduced: '10.10', macos_only: false },
    'MCNearbyServiceBrowser': { module: 'MultipeerConnectivity', introduced: '10.10', macos_only: false },
    'MCPeerID': { module: 'MultipeerConnectivity', introduced: '10.10', macos_only: false },
    
    // ==================== SWIFTUI 6 / macOS 15 (Sequoia) ====================
    '@Previewable': { module: 'SwiftUI', introduced: '15.0', macos_only: false },
    '.scrollPosition': { module: 'SwiftUI', introduced: '14.0', macos_only: false },
    '.scrollTargetLayout': { module: 'SwiftUI', introduced: '14.0', macos_only: false },
    'ScrollPosition': { module: 'SwiftUI', introduced: '14.0', macos_only: false },
    '.sensoryFeedback': { module: 'SwiftUI', introduced: '14.0', macos_only: false },
    '.symbolEffect': { module: 'SwiftUI', introduced: '14.0', macos_only: false },
    'ContentUnavailableView': { module: 'SwiftUI', introduced: '14.0', macos_only: false },
    'ControlGroup': { module: 'SwiftUI', introduced: '12.0', macos_only: false },
    
    // ==================== SF SYMBOLS ====================
    'Image(systemName:': { module: 'SwiftUI', introduced: '11.0', macos_only: false },
    'NSImage(systemSymbolName:': { module: 'AppKit', introduced: '11.0', macos_only: true },
    
    // ==================== ADDITIONAL SWIFTUI MODIFIERS ====================
    '.onChange(of:': { module: 'SwiftUI', introduced: '11.0', macos_only: false },
    '.focused': { module: 'SwiftUI', introduced: '12.0', macos_only: false },
    '.focusedSceneValue': { module: 'SwiftUI', introduced: '12.0', macos_only: false },
    '.focusedObject': { module: 'SwiftUI', introduced: '14.0', macos_only: false },
    '.overlay(alignment:': { module: 'SwiftUI', introduced: '12.0', macos_only: false },
    '.background(alignment:': { module: 'SwiftUI', introduced: '12.0', macos_only: false },
    '.safeAreaInset': { module: 'SwiftUI', introduced: '12.0', macos_only: false },
    '.toolbar(id:': { module: 'SwiftUI', introduced: '14.0', macos_only: false },
    '.toolbarRole': { module: 'SwiftUI', introduced: '14.0', macos_only: false },
    '.toolbarTitleDisplayMode': { module: 'SwiftUI', introduced: '14.0', macos_only: false },
    '.presentationDetents': { module: 'SwiftUI', introduced: '13.0', macos_only: false },
    '.presentationDragIndicator': { module: 'SwiftUI', introduced: '13.0', macos_only: false },
    '.presentationBackground': { module: 'SwiftUI', introduced: '13.0', macos_only: false },
    '.scrollDismissesKeyboard': { module: 'SwiftUI', introduced: '13.0', macos_only: false },
    '.scrollIndicators': { module: 'SwiftUI', introduced: '13.0', macos_only: false },
    '.scrollContentBackground': { module: 'SwiftUI', introduced: '13.0', macos_only: false },
    '.defaultFocus': { module: 'SwiftUI', introduced: '13.0', macos_only: false },
    '.defersSystemGestures': { module: 'SwiftUI', introduced: '13.0', macos_only: false },
    '.fontDesign': { module: 'SwiftUI', introduced: '13.0', macos_only: false },
    '.fontWidth': { module: 'SwiftUI', introduced: '13.0', macos_only: false },
    '.bold': { module: 'SwiftUI', introduced: '13.0', macos_only: false },
    '.italic': { module: 'SwiftUI', introduced: '13.0', macos_only: false },
    '.monospaced': { module: 'SwiftUI', introduced: '12.0', macos_only: false },
    '.monospacedDigit': { module: 'SwiftUI', introduced: '12.0', macos_only: false },
    
    // ==================== CHARTS (macOS 13+) ====================
    'Chart': { module: 'Charts', introduced: '13.0', macos_only: false },
    'BarMark': { module: 'Charts', introduced: '13.0', macos_only: false },
    'LineMark': { module: 'Charts', introduced: '13.0', macos_only: false },
    'PointMark': { module: 'Charts', introduced: '13.0', macos_only: false },
    'AreaMark': { module: 'Charts', introduced: '13.0', macos_only: false },
    'RuleMark': { module: 'Charts', introduced: '13.0', macos_only: false },
    'RectangleMark': { module: 'Charts', introduced: '13.0', macos_only: false },
    'SectorMark': { module: 'Charts', introduced: '14.0', macos_only: false },
    
    // ==================== TRANSFERABLE (macOS 13+) ====================
    'Transferable': { module: 'CoreTransferable', introduced: '13.0', macos_only: false },
    'TransferRepresentation': { module: 'CoreTransferable', introduced: '13.0', macos_only: false },
    'CodableRepresentation': { module: 'CoreTransferable', introduced: '13.0', macos_only: false },
    'DataRepresentation': { module: 'CoreTransferable', introduced: '13.0', macos_only: false },
    'FileRepresentation': { module: 'CoreTransferable', introduced: '13.0', macos_only: false },
    
    // ==================== TIP KIT (macOS 14+) ====================
    'TipKit': { module: 'TipKit', introduced: '14.0', macos_only: false },
    'Tip': { module: 'TipKit', introduced: '14.0', macos_only: false },
    'TipView': { module: 'TipKit', introduced: '14.0', macos_only: false },
    '.popoverTip': { module: 'TipKit', introduced: '14.0', macos_only: false },
    
    // ==================== ADDITIONAL FOUNDATION ====================
    'Predicate': { module: 'Foundation', introduced: '14.0', macos_only: false },
    '#Predicate': { module: 'Foundation', introduced: '14.0', macos_only: false },
    'PredicateExpressions': { module: 'Foundation', introduced: '14.0', macos_only: false },
    'JSONDecoder': { module: 'Foundation', introduced: '10.13', macos_only: false },
    'JSONEncoder': { module: 'Foundation', introduced: '10.13', macos_only: false },
    'PropertyListDecoder': { module: 'Foundation', introduced: '10.13', macos_only: false },
    'PropertyListEncoder': { module: 'Foundation', introduced: '10.13', macos_only: false },
    'ISO8601DateFormatter': { module: 'Foundation', introduced: '10.12', macos_only: false },
    'MeasurementFormatter': { module: 'Foundation', introduced: '10.12', macos_only: false },
    'PersonNameComponentsFormatter': { module: 'Foundation', introduced: '10.11', macos_only: false },
    'RelativeDateTimeFormatter': { module: 'Foundation', introduced: '10.15', macos_only: false },
    'ListFormatter': { module: 'Foundation', introduced: '10.15', macos_only: false },
    
    // ==================== UIKIT CATALYST ====================
    'UIScene': { module: 'UIKit', introduced: '10.15', macos_only: false },  // Catalyst
    'UIWindowScene': { module: 'UIKit', introduced: '10.15', macos_only: false },
    'UISceneDelegate': { module: 'UIKit', introduced: '10.15', macos_only: false },
};

// Merge SDK-extracted symbols (SDK symbols are authoritative for versions)
// Built-in MACOS_SYMBOLS take precedence for curated fix suggestions compatibility
const ALL_SYMBOLS = { ...SDK_SYMBOLS, ...MACOS_SYMBOLS };

// FIX SUGGESTIONS DATABASE
// Maps version-specific APIs to their fallback alternatives
const FIX_SUGGESTIONS = {
    // URL APIs
    'URL(filePath:': {
        fallback: 'URL(fileURLWithPath:)',
        example: `if #available(macOS 13.0, *) {
    let url = URL(filePath: path)
} else {
    let url = URL(fileURLWithPath: path)
}`,
        note: 'URL(fileURLWithPath:) works on all macOS versions'
    },
    '.path(percentEncoded:': {
        fallback: '.path',
        example: `if #available(macOS 13.0, *) {
    let p = url.path(percentEncoded: false)
} else {
    let p = url.path
}`,
        note: 'Note: behavior differs slightly for percent-encoded paths'
    },
    
    // Regex
    'Regex(': {
        fallback: 'NSRegularExpression',
        example: `if #available(macOS 13.0, *) {
    let regex = try Regex(pattern)
} else {
    let regex = try NSRegularExpression(pattern: pattern, options: [])
}`,
        note: 'NSRegularExpression requires different matching API'
    },
    'Regex {': {
        fallback: 'NSRegularExpression',
        example: 'Use NSRegularExpression with pattern string instead of RegexBuilder',
        note: 'RegexBuilder has no direct fallback - rewrite as pattern string'
    },
    
    // Async/Await
    'Task {': {
        fallback: 'DispatchQueue.global().async',
        example: `if #available(macOS 12.0, *) {
    Task { await doSomething() }
} else {
    DispatchQueue.global().async { /* callback-based alternative */ }
}`,
        note: 'Consider using completion handlers for pre-macOS 12'
    },
    'await ': {
        fallback: 'completion handlers',
        example: 'Convert async function to use completion handlers for backwards compatibility',
        note: 'Async/await requires macOS 12+. Use callbacks for older versions.'
    },
    '@MainActor': {
        fallback: 'DispatchQueue.main.async',
        example: `// Instead of @MainActor
DispatchQueue.main.async {
    // UI code here
}`,
        note: '@MainActor is syntactic sugar for main queue dispatch'
    },
    
    // SwiftUI Navigation
    'NavigationStack': {
        fallback: 'NavigationView',
        example: `if #available(macOS 13.0, *) {
    NavigationStack { content }
} else {
    NavigationView { content }
}`,
        note: 'NavigationView is deprecated but works on older versions'
    },
    'NavigationSplitView': {
        fallback: 'NavigationView with columns',
        example: `if #available(macOS 13.0, *) {
    NavigationSplitView { sidebar } detail: { detail }
} else {
    NavigationView { sidebar; detail }
}`,
        note: 'NavigationView behavior differs on older macOS'
    },
    '.navigationDestination': {
        fallback: 'NavigationLink',
        example: 'Use NavigationLink(destination:label:) for older macOS',
        note: 'NavigationLink works but programmatic navigation is limited'
    },
    
    // SwiftUI Views (macOS 13+)
    'Grid': {
        fallback: 'LazyVGrid or custom layout',
        example: `if #available(macOS 13.0, *) {
    Grid { /* content */ }
} else {
    LazyVGrid(columns: [GridItem(.flexible())]) { /* content */ }
}`,
        note: 'LazyVGrid provides similar functionality on macOS 11+'
    },
    'ShareLink': {
        fallback: 'NSSharingServicePicker',
        example: 'Use NSSharingServicePicker for macOS < 13',
        note: 'Requires AppKit integration'
    },
    
    // SwiftUI modifiers
    '.task': {
        fallback: '.onAppear with DispatchQueue',
        example: `.onAppear {
    DispatchQueue.global().async {
        // async work
    }
}`,
        note: '.task automatically cancels on disappear; manual handling needed'
    },
    '.searchable': {
        fallback: 'Custom TextField',
        example: 'Implement search with TextField and filtering logic',
        note: 'No direct equivalent; requires custom implementation'
    },
    '.refreshable': {
        fallback: 'Pull-to-refresh control',
        example: 'Implement custom pull-to-refresh or use button',
        note: 'No direct SwiftUI equivalent for older versions'
    },
    
    // SwiftUI macOS 14+
    '.inspector': {
        fallback: '.sheet or custom sidebar',
        example: `if #available(macOS 14.0, *) {
    content.inspector(isPresented: $show) { inspectorContent }
} else {
    content.sheet(isPresented: $show) { inspectorContent }
}`,
        note: 'Inspector is macOS 14+ only; use sheet or custom view'
    },
    
    // Observation
    '@Observable': {
        fallback: 'ObservableObject with @Published',
        example: `// macOS 14+: @Observable class Model { var value = 0 }
// Fallback:
class Model: ObservableObject {
    @Published var value = 0
}`,
        note: 'ObservableObject + @Published works on macOS 10.15+'
    },
    '@Bindable': {
        fallback: '@ObservedObject',
        example: `// macOS 14+: @Bindable var model: Model
// Fallback: @ObservedObject var model: Model`,
        note: 'Use @ObservedObject with ObservableObject classes'
    },
    
    // Formatters
    '.formatted(': {
        fallback: 'DateFormatter / NumberFormatter',
        example: `if #available(macOS 12.0, *) {
    date.formatted()
} else {
    let formatter = DateFormatter()
    formatter.dateStyle = .medium
    formatter.string(from: date)
}`,
        note: 'Traditional formatters work on all versions'
    },
    
    // SwiftData
    '@Model': {
        fallback: 'Core Data NSManagedObject',
        example: 'Use Core Data with NSManagedObject subclass',
        note: 'SwiftData is macOS 14+; Core Data is the fallback'
    },
    
    // StoreKit 2
    'Product': {
        fallback: 'SKProduct (StoreKit 1)',
        example: 'Use SKProductsRequest and SKProduct for older versions',
        note: 'StoreKit 2 requires complete rewrite for fallback'
    },
};


class EdgeValidatorAnalyzer {
    constructor(repoPath, options = {}) {
        this.repoPath = repoPath;
        this.options = options;  // { minMacOS: '13.0', minIOS: '16.0', strict: false }
        this.swiftFiles = [];
        this.result = this.createEmptyResult();
        
        // If iOS version specified, convert to macOS equivalent
        if (options.minIOS && !options.minMacOS) {
            this.options.minMacOS = iosToMacOS(options.minIOS);
        }
    }

    createEmptyResult() {
        return {
            tool: "edge-validator",
            schema_version: "0.2",
            run: {
                timestamp_utc: new Date().toISOString(),
                host_os: process.platform,
                analyzer_version: "0.2.0",
                repo: {
                    name: path.basename(this.repoPath),
                    source: "local",
                    path: this.repoPath
                }
            },
            project_detect: {
                build_system: [],
                swift_tools_version: null,
                declared_platforms: {},
                targets: []
            },
            modules: {
                imports: [],
                macos_only_imports: [],
                ios_only_imports: [],
                cross_platform_imports: []
            },
            availability_guards: {
                found: [],
                apis_behind_guards: []
            },
            symbols: {
                macos_specific: [],
                version_gated: [],
                unguarded_version_specific: []
            },
            constraints: {
                declared_min_macos: null,
                inferred_min_macos: null,
                conflict: false,
                reasons: []
            },
            dependencies: {
                resolved: [],
                version_conflicts: []
            },
            findings: {
                errors: [],
                warnings: [],
                notes: []
            }
        };
    }


    async analyze() {
        // Step 1: Detect build system
        this.detectBuildSystem();
        
        // Step 2: Parse Package.swift if exists
        this.parsePackageSwift();
        
        // Step 3: Parse Xcode project if exists
        this.parseXcodeProject();
        
        // Step 4: Find all Swift files
        this.findSwiftFiles(this.repoPath);
        
        // Step 5: Analyze each Swift file
        for (const file of this.swiftFiles) {
            this.analyzeSwiftFile(file);
        }
        
        // Step 6: Infer constraints
        this.inferConstraints();
        
        return this.result;
    }

    detectBuildSystem() {
        const packageSwift = path.join(this.repoPath, 'Package.swift');
        const xcodeproj = this.findFiles(this.repoPath, '.xcodeproj', 2);
        const podfile = path.join(this.repoPath, 'Podfile');
        
        if (fs.existsSync(packageSwift)) {
            this.result.project_detect.build_system.push('spm');
        }
        if (xcodeproj.length > 0) {
            this.result.project_detect.build_system.push('xcode');
        }
        if (fs.existsSync(podfile)) {
            this.result.project_detect.build_system.push('cocoapods');
        }
    }

    parsePackageSwift() {
        const packageSwift = path.join(this.repoPath, 'Package.swift');
        if (!fs.existsSync(packageSwift)) return;
        
        const content = fs.readFileSync(packageSwift, 'utf8');
        
        // Extract swift-tools-version
        const toolsMatch = content.match(/\/\/\s*swift-tools-version[:\s]*([0-9.]+)/i);
        if (toolsMatch) {
            this.result.project_detect.swift_tools_version = toolsMatch[1];
        }
        
        // Extract platform requirements
        const platformsMatch = content.match(/platforms:\s*\[([\s\S]*?)\]/);
        if (platformsMatch) {
            const platformsBlock = platformsMatch[1];
            const macosMatch = platformsBlock.match(/\.macOS\(\.v(\d+)_(\d+)\)/);
            if (macosMatch) {
                const version = `${macosMatch[1]}.${macosMatch[2]}`;
                this.result.project_detect.declared_platforms.macos = version;
                this.result.constraints.declared_min_macos = version;
            }
        }
    }


    parseXcodeProject() {
        const xcodeprojDirs = this.findFiles(this.repoPath, '.xcodeproj', 2);
        if (xcodeprojDirs.length === 0) return;
        
        for (const xcodeprojDir of xcodeprojDirs) {
            const pbxprojPath = path.join(xcodeprojDir, 'project.pbxproj');
            if (!fs.existsSync(pbxprojPath)) continue;
            
            try {
                const content = fs.readFileSync(pbxprojPath, 'utf8');
                
                // Extract MACOSX_DEPLOYMENT_TARGET
                const macosMatches = content.matchAll(/MACOSX_DEPLOYMENT_TARGET\s*=\s*([0-9.]+)/g);
                const versions = new Set();
                for (const match of macosMatches) versions.add(match[1]);
                
                if (versions.size > 0 && !this.result.project_detect.declared_platforms.macos) {
                    const lowestVersion = [...versions].sort((a, b) => parseFloat(a) - parseFloat(b))[0];
                    this.result.project_detect.declared_platforms.macos = lowestVersion;
                    this.result.constraints.declared_min_macos = lowestVersion;
                }
                
                // Extract SWIFT_VERSION
                const swiftMatch = content.match(/SWIFT_VERSION\s*=\s*([0-9.]+)/);
                if (swiftMatch && !this.result.project_detect.swift_tools_version) {
                    this.result.project_detect.swift_tools_version = swiftMatch[1];
                }
            } catch (e) {}
        }
    }

    findFiles(dir, extension, maxDepth, currentDepth = 0) {
        const results = [];
        if (currentDepth > maxDepth) return results;
        
        try {
            const entries = fs.readdirSync(dir, { withFileTypes: true });
            for (const entry of entries) {
                const fullPath = path.join(dir, entry.name);
                if (entry.isDirectory()) {
                    if (entry.name.endsWith(extension)) results.push(fullPath);
                    results.push(...this.findFiles(fullPath, extension, maxDepth, currentDepth + 1));
                } else if (entry.name.endsWith(extension)) {
                    results.push(fullPath);
                }
            }
        } catch (e) {}
        
        return results;
    }

    findSwiftFiles(dir, depth = 0) {
        if (depth > 10) return;
        
        try {
            const entries = fs.readdirSync(dir, { withFileTypes: true });
            for (const entry of entries) {
                const fullPath = path.join(dir, entry.name);
                
                if (entry.name.startsWith('.') || entry.name === 'node_modules' || 
                    entry.name === 'build' || entry.name === 'DerivedData') continue;
                
                if (entry.isDirectory()) {
                    this.findSwiftFiles(fullPath, depth + 1);
                } else if (entry.name.endsWith('.swift')) {
                    this.swiftFiles.push(fullPath);
                }
            }
        } catch (e) {}
    }


    analyzeSwiftFile(filePath) {
        const content = fs.readFileSync(filePath, 'utf8');
        const relativePath = path.relative(this.repoPath, filePath);
        const lines = content.split('\n');
        
        this.extractImports(content, relativePath);
        this.extractAvailabilityGuards(content, relativePath, lines);
        this.extractMacOSSymbols(content, relativePath, lines);
    }

    extractImports(content, relativePath) {
        const importMatches = content.matchAll(/^import\s+(\w+)/gm);
        
        for (const match of importMatches) {
            const moduleName = match[1];
            
            const existing = this.result.modules.imports.find(i => i.module === moduleName);
            if (existing) {
                existing.files.push(relativePath);
                existing.count++;
            } else {
                this.result.modules.imports.push({
                    module: moduleName,
                    files: [relativePath],
                    count: 1
                });
                
                if (MACOS_ONLY_MODULES.includes(moduleName)) {
                    this.result.modules.macos_only_imports.push(moduleName);
                } else if (IOS_ONLY_MODULES.includes(moduleName)) {
                    this.result.modules.ios_only_imports.push(moduleName);
                } else if (CROSS_PLATFORM_WITH_MACOS_APIS.includes(moduleName)) {
                    this.result.modules.cross_platform_imports.push(moduleName);
                }
            }
        }
    }

    extractAvailabilityGuards(content, relativePath, lines) {
        const availableMatches = content.matchAll(/@available\s*\(\s*(macOS\s+([0-9.]+)[^)]*)\)/g);
        const ifAvailableMatches = content.matchAll(/#available\s*\(\s*(macOS\s+([0-9.]+)[^)]*)\)/g);
        
        for (const match of availableMatches) {
            const lineNum = this.getLineNumber(content, match.index);
            this.result.availability_guards.found.push({
                type: '@available',
                platform: 'macOS',
                version: match[2],
                file: relativePath,
                line: lineNum,
                full_guard: match[1]
            });
        }
        
        for (const match of ifAvailableMatches) {
            const lineNum = this.getLineNumber(content, match.index);
            this.result.availability_guards.found.push({
                type: '#available',
                platform: 'macOS',
                version: match[2],
                file: relativePath,
                line: lineNum,
                full_guard: match[1]
            });
        }
    }


    extractMacOSSymbols(content, relativePath, lines) {
        // Get the target version for version-aware exclusions
        const targetVersion = this.options?.minMacOS || this.result.constraints.declared_min_macos || '10.15';
        
        for (const [symbol, info] of Object.entries(ALL_SYMBOLS)) {
            // Use version-aware exclusion: skip if it's a baseline API for target version
            if (shouldExcludeSymbol(symbol, targetVersion)) continue;
            
            // Also skip if the API version is <= target version (it's baseline)
            if (parseFloat(info.introduced) <= parseFloat(targetVersion)) continue;
            
            let escapedSymbol = symbol.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            let regex;
            
            if (symbol.startsWith('.') || symbol.startsWith('@')) {
                regex = new RegExp(escapedSymbol, 'g');
            } else if (symbol.includes('(') || symbol.includes(' ')) {
                regex = new RegExp(escapedSymbol, 'g');
            } else {
                regex = new RegExp(`\\b${escapedSymbol}\\b`, 'g');
            }
            
            let match;
            while ((match = regex.exec(content)) !== null) {
                const lineNum = this.getLineNumber(content, match.index);
                const lineContent = lines[lineNum - 1] || '';
                
                if (lineContent.trim().startsWith('//') || lineContent.trim().startsWith('*')) continue;
                
                const symbolUsage = {
                    symbol: symbol,
                    module: info.module,
                    introduced: info.introduced,
                    macos_only: info.macos_only,
                    file: relativePath,
                    line: lineNum
                };
                
                if (parseFloat(info.introduced) > 10.15) {
                    const hasGuard = this.hasAvailabilityGuard(content, match.index, info.introduced);
                    
                    if (hasGuard) {
                        this.result.symbols.version_gated.push({ ...symbolUsage, guarded: true });
                    } else {
                        // Add fix suggestion if available
                        const fix = FIX_SUGGESTIONS[symbol];
                        this.result.symbols.unguarded_version_specific.push({
                            ...symbolUsage,
                            guarded: false,
                            required_version: info.introduced,
                            fix_suggestion: fix ? {
                                fallback: fix.fallback,
                                note: fix.note
                            } : null
                        });
                    }
                } else if (info.macos_only) {
                    this.result.symbols.macos_specific.push(symbolUsage);
                }
            }
        }
    }


    hasAvailabilityGuard(content, symbolIndex, requiredVersion) {
        const beforeSymbol = content.substring(Math.max(0, symbolIndex - 1000), symbolIndex);
        const afterSymbol = content.substring(symbolIndex, Math.min(content.length, symbolIndex + 200));
        
        // Check for if #available (block scope)
        const ifAvailableMatches = [...beforeSymbol.matchAll(/if\s+#available\s*\(\s*macOS\s+([0-9.]+)[^)]*\)\s*\{/g)];
        for (const match of ifAvailableMatches.reverse()) {
            const version = parseFloat(match[1]);
            if (version >= parseFloat(requiredVersion)) {
                const afterGuard = beforeSymbol.substring(match.index + match[0].length);
                const openBraces = (afterGuard.match(/\{/g) || []).length;
                const closeBraces = (afterGuard.match(/\}/g) || []).length;
                if (openBraces >= closeBraces) return true;
            }
        }
        
        // Check for @available immediately before (for attributes on same declaration)
        const veryRecentAvailable = beforeSymbol.match(/@available\s*\(\s*macOS\s+([0-9.]+)[^)]*\)\s*\n?\s*$/);
        if (veryRecentAvailable) {
            const version = parseFloat(veryRecentAvailable[1]);
            if (version >= parseFloat(requiredVersion)) return true;
        }
        
        // Check for @available on func/struct/class with multiple attributes
        const funcPattern = /@available\s*\(\s*macOS\s+([0-9.]+)[^)]*\)\s*\n?\s*(?:@\w+(?:\s*\([^)]*\))?\s*\n?\s*)*(func|struct|class|enum|var|let)\s/g;
        const funcMatches = [...beforeSymbol.matchAll(funcPattern)];
        for (const match of funcMatches.reverse()) {
            const version = parseFloat(match[1]);
            if (version >= parseFloat(requiredVersion)) {
                const afterDecl = beforeSymbol.substring(match.index + match[0].length);
                const openBraces = (afterDecl.match(/\{/g) || []).length;
                const closeBraces = (afterDecl.match(/\}/g) || []).length;
                if (openBraces > closeBraces) return true;
            }
        }
        
        // Check for @available on surrounding type
        const typePattern = /@available\s*\(\s*macOS\s+([0-9.]+)[^)]*\)\s*\n?\s*(struct|class|enum)\s+\w+/g;
        const typeMatches = [...beforeSymbol.matchAll(typePattern)];
        for (const match of typeMatches.reverse()) {
            const version = parseFloat(match[1]);
            if (version >= parseFloat(requiredVersion)) {
                const afterType = beforeSymbol.substring(match.index + match[0].length);
                const openBraces = (afterType.match(/\{/g) || []).length;
                const closeBraces = (afterType.match(/\}/g) || []).length;
                if (openBraces > closeBraces) return true;
            }
        }
        
        return false;
    }

    getLineNumber(content, index) {
        return content.substring(0, index).split('\n').length;
    }


    inferConstraints() {
        // Find highest version required by unguarded APIs
        let maxVersion = this.result.constraints.declared_min_macos || '10.15';
        
        for (const api of this.result.symbols.unguarded_version_specific) {
            if (parseFloat(api.required_version) > parseFloat(maxVersion)) {
                maxVersion = api.required_version;
                this.result.constraints.reasons.push({
                    kind: 'api_requires_version',
                    symbol: api.symbol,
                    required: api.required_version,
                    file: api.file,
                    line: api.line
                });
            }
        }
        
        this.result.constraints.inferred_min_macos = maxVersion;
        
        // Check for conflict
        if (this.result.constraints.declared_min_macos && 
            parseFloat(maxVersion) > parseFloat(this.result.constraints.declared_min_macos)) {
            this.result.constraints.conflict = true;
            this.result.findings.errors.push({
                type: 'version_conflict',
                message: `Declared minimum macOS ${this.result.constraints.declared_min_macos} but code requires macOS ${maxVersion}`,
                impact: 'Will crash on older macOS versions'
            });
        }
        
        // Add warnings for top unguarded APIs
        const uniqueUnguarded = new Map();
        for (const api of this.result.symbols.unguarded_version_specific) {
            const key = `${api.symbol}-${api.file}-${api.line}`;
            if (!uniqueUnguarded.has(key)) uniqueUnguarded.set(key, api);
        }
        
        [...uniqueUnguarded.values()].slice(0, 5).forEach(api => {
            this.result.findings.warnings.push({
                type: 'unguarded_api',
                message: `${api.symbol} requires macOS ${api.required_version} but no @available guard found`,
                file: api.file,
                line: api.line
            });
        });
        
        // Add notes about platform
        if (this.result.modules.macos_only_imports.length > 0) {
            this.result.findings.notes.push({
                type: 'macos_only',
                message: `Uses macOS-only frameworks: ${this.result.modules.macos_only_imports.join(', ')}`,
                impact: 'Will not compile for iOS/tvOS/watchOS'
            });
        }
        
        if (this.result.modules.ios_only_imports.length > 0) {
            this.result.findings.errors.push({
                type: 'wrong_platform',
                message: `Uses iOS-only frameworks: ${this.result.modules.ios_only_imports.join(', ')}`,
                impact: 'Will not compile for macOS'
            });
        }
        
        // Add notes about version-gated code
        for (const guard of this.result.availability_guards.found) {
            this.result.findings.notes.push({
                type: 'version_gated_code',
                message: `Code path requires macOS ${guard.version} (properly guarded)`,
                file: guard.file,
                line: guard.line
            });
        }
    }
}

// Export for CLI
module.exports = { 
    EdgeValidatorAnalyzer, 
    MACOS_SYMBOLS, 
    ALL_SYMBOLS, 
    SDK_SYMBOLS, 
    MACOS_ONLY_MODULES, 
    IOS_ONLY_MODULES,
    // Version mapping helpers
    VERSION_MAP,
    VERSION_PROFILES,
    BASELINE_APIS,
    iosToMacOS,
    macOSToIOS,
    getVersionProfile,
    printVersionProfiles,
    getAvailableAPIs,
    getUnavailableAPIs,
    shouldExcludeSymbol,
};

// Run if called directly
if (require.main === module) {
    const repoPath = process.argv[2];
    if (!repoPath) {
        console.error('Usage: node analyzer.js <path-to-swift-project>');
        process.exit(1);
    }
    
    const analyzer = new EdgeValidatorAnalyzer(repoPath);
    analyzer.analyze().then(result => {
        const outputPath = path.join(repoPath, path.basename(repoPath) + '-preflight.json');
        fs.writeFileSync(outputPath, JSON.stringify(result, null, 2));
        console.log(`Results saved to: ${outputPath}`);
    });
}


// Patent Pending, Owner Daryll Clint Anderson
