"""Writes Metadata.appintents for a build made without Xcode.

iOS finds Siri, Shortcuts, Focus filter, Control Center and Live Activity actions through this index.
Xcode makes it with a tool that only runs on a Mac. The Swift compiler already leaves everything it needs
in <module>.swiftconstvalues, so this reads that and writes the same format.

  python3 appintents.py <file.swiftconstvalues> <Lull.app or LullWidgets.appex>
"""
import json
import os
import re
import sys

EVERYWHERE = {'LNPlatformNameWildcard': {'introducedVersion': '*'}}
SYSTEM = {
    'AudioPlaybackIntent': 'AudioStarting',
    'LiveActivityIntent': 'SessionStarting',
    'SetFocusFilterIntent': 'FocusConfiguration',
}
TEXT, WHOLE, YES_NO, DECIMAL = 0, 2, 1, 7


def primitive(n): return {'primitive': {'wrapper': {'typeIdentifier': n}}}
def words(key): return {'alternatives': [], 'key': key}


LIST_OF_WHOLE = {'array': {'wrapper': {'capabilities': 3, 'memberValueType': primitive(WHOLE)}}}
# Swift type: (type number, what Shortcuts may pass in instead)
PLAIN = {
    'Swift.String': (TEXT, [primitive(TEXT), primitive(WHOLE), LIST_OF_WHOLE]),
    'Swift.Int': (WHOLE, [primitive(DECIMAL), primitive(WHOLE), primitive(TEXT)]),
    'Swift.Bool': (YES_NO, [primitive(YES_NO)]),
}


def text(node):
    """A plain string, or one with ${mode} and ${applicationName} in it."""
    if node['valueKind'] == 'RawLiteral':
        return node['value']
    if node['valueKind'] != 'InterpolatedStringLiteral':
        raise SystemExit(f'not a plain text: {node}')
    out = ''
    for part in node['value']['segments']:
        value = part['value']
        out += value if isinstance(value, str) else '${' + value.get('name', value.get('path', '')).lstrip('$') + '}'
    return out


def labelled(node): return {a['label']: a for a in node['value']['arguments']}
def given(node): return node is not None and node['valueKind'] not in ('NilLiteral', 'Runtime')


def parameter(prop, enums):
    kind = re.fullmatch(r'AppIntents\.IntentParameter<(.+)>', prop['type'])[1]
    optional = re.fullmatch(r'Swift\.Optional<(.+)>', kind)
    kind = optional[1] if optional else kind
    args, start = labelled(prop), None
    default = args.get('default')
    if kind in enums:
        value, takes = {'linkEnumeration': {'wrapper': {'identifier': kind.split('.')[-1]}}}, []
        if given(default):
            start = {'string': {'wrapper': default['value']['name']}}
    elif kind in PLAIN:
        number, takes = PLAIN[kind]
        value, takes = primitive(number), [{'kindValue': 0, 'valueType': t} for t in takes]
        if given(default):
            raw = default['value']
            start = {'string': {'wrapper': raw}} if number == TEXT else {'int': {'wrapper': int(str(raw).replace('true', '1').replace('false', '0'))}}
    else:
        raise SystemExit(f'no rule for the parameter type {kind}')
    return {
        'capabilities': 0, 'dynamicOptionsSupport': 0, 'inputConnectionBehavior': 0, 'isInput': False,
        'isOptional': bool(optional), 'name': prop['label'].lstrip('_'), 'resolvableInputTypes': takes,
        'title': words(text(args['title'])),
        'typeSpecificMetadata': ['LNValueTypeSpecificMetadataKeyDefaultValue', start] if start else [], 'valueType': value,
    }


def action(t, props, enums):
    name = t['typeName'].split('.')[-1]
    system = [f'com.apple.link.systemProtocol.{SYSTEM[c.split(".")[-1]]}' for c in t['conformances'] if c.split('.')[-1] in SYSTEM]
    extra = [x for s in system for x in (s, {'empty': {}})]
    result = next(a for a in t['associatedTypeAliases'] if a['typeAliasName'] == 'PerformResult')
    out = {
        'assistantDefinedSchemaTraits': [], 'assistantDefinedSchemas': [], 'authenticationPolicy': 0,
        'availabilityAnnotations': EVERYWHERE, 'effectiveBundleIdentifiers': [], 'fullyQualifiedTypeName': t['typeName'],
        'identifier': name, 'isAuthPolExplicit': False, 'isDiscoverable': True, 'mangledTypeName': t['mangledTypeName'],
        'mangledTypeNameByBundleIdentifier': {}, 'mangledTypeNameByBundleIdentifierV2': {}, 'mangledTypeNameV2': t['mangledTypeName'],
        'openAppWhenRun': False, 'outputFlags': 4 if 'ProvidesDialog' in result['substitutedTypeName'] else 0,
        'parameters': [parameter(p, enums) for p in t['properties'] if p['label'].startswith('_') and p['type'].startswith('AppIntents.IntentParameter<')],
        'presentationStyle': 0, 'requiredCapabilities': [], 'supportedModes': 1, 'systemProtocolMetadata': extra,
        'systemProtocolMetadataV2': extra, 'systemProtocols': system, 'title': words(text(props['title'])),
        'typeSpecificMetadata': [], 'visibilityMetadata': {'assistantOnly': False, 'isDiscoverable': True},
    }
    if given(props.get('description')):
        about = props['description']
        out['descriptionMetadata'] = {'descriptionText': words(text(about if about['valueKind'] == 'RawLiteral' else about['value']['arguments'][0])), 'searchKeywords': []}
    return name, out


def choices(t, props):
    shown = props['caseDisplayRepresentations']['value']
    titles = {pair['key']['value']['name']: text(pair['value']) for pair in shown}
    raw = {c['name']: c.get('rawValue', c['name']) for c in t.get('cases', [])}
    return {
        'assistantDefinedSchemas': [], 'availabilityAnnotations': EVERYWHERE,
        'cases': [{'displayRepresentation': {'title': words(title)}, 'identifier': raw.get(case, case)} for case, title in titles.items()],
        'displayTypeName': words(text(props['typeDisplayRepresentation'])), 'effectiveBundleIdentifiers': [],
        'fullyQualifiedTypeName': t['typeName'], 'identifier': t['typeName'].split('.')[-1], 'isSystem': False,
        'mangledTypeName': t['mangledTypeName'], 'mangledTypeNameByBundleIdentifier': {}, 'systemProtocolMetadata': [],
        'visibilityMetadata': {'assistantOnly': False, 'isDiscoverable': True},
    }


def shortcut(node):
    args = labelled(node)
    return {
        'actionIdentifier': args['intent']['type'].split('.')[-1], 'availabilityAnnotations': EVERYWHERE,
        'phraseTemplates': [words(text(p)) for p in args['phrases']['value']],
        'shortTitle': words(text(args['shortTitle'])), 'systemImageName': args['systemImageName']['value'],
    }


def index(types):
    enums = {t['typeName'] for t in types if 'AppIntents.AppEnum' in t['conformances']}
    out = {
        'actions': {}, 'assistantEntities': [], 'assistantIntentNegativePhrases': [], 'assistantIntents': [], 'autoShortcuts': [],
        'entities': {}, 'enums': [], 'generator': {'name': 'xcode-tools', 'version': '27B52'}, 'negativePhrases': [], 'queries': {},
        'shortcutTileColor': 14, 'version': 1,
    }
    for t in types:
        props = {p['label']: p for p in t['properties']}
        if 'AppIntents.AppIntent' in t['conformances']:
            name, one = action(t, props, enums)
            out['actions'][name] = one
        elif t['typeName'] in enums:
            out['enums'].append(choices(t, props))
        elif 'AppIntents.AppShortcutsProvider' in t['conformances']:
            out['autoShortcutProviderMangledName'] = t['mangledTypeName']
            out['autoShortcuts'] = [shortcut(m['element']) for m in props['appShortcuts']['value']['members']]
    return out


if __name__ == '__main__':
    source, bundle = sys.argv[1:]
    made = index(json.load(open(source, encoding='utf-8')))
    folder = os.path.join(bundle, 'Metadata.appintents')
    os.makedirs(folder, exist_ok=True)
    json.dump(made, open(os.path.join(folder, 'extract.actionsdata'), 'w'), sort_keys=True, separators=(',', ':'))
    json.dump({'toolsVersion': '27B52', 'version': '3.0'}, open(os.path.join(folder, 'version.json'), 'w'))
    print(f'{os.path.basename(bundle)}: {len(made["actions"])} actions, {len(made["enums"])} lists, {len(made["autoShortcuts"])} shortcuts')
