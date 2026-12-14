import * as fs from 'node:fs';
import * as path from 'node:path';

export type SourceKind = 'object' | 'event' | 'stage' | 'reference';

export interface Source {
    name: string;
    kind: SourceKind;
    description: string;
    fields: string[];
    parameters?: string[];
    starter?: string;
}

type Guide = Omit<Source, 'name' | 'fields'>;

const entries = (value: unknown): Record<string, unknown> =>
    value !== null && typeof value === 'object' && !Array.isArray(value)
        ? value as Record<string, unknown> : {};
const namePattern = /^[A-Za-z][A-Za-z0-9_]*$/;
const fieldPattern = /^[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z0-9_*]+)*$/;
const strings = (value: unknown): string[] => Array.isArray(value)
    ? [...new Set(value.filter((item): item is string => typeof item === 'string' && fieldPattern.test(item)))]
    : [];
const kinds: SourceKind[] = ['object', 'event', 'stage', 'reference'];
const read = (filename: string): unknown => JSON.parse(fs.readFileSync(filename, 'utf8'));

export function buildCatalog(tables: unknown, guides: unknown, ...overlays: unknown[]): Source[] {
    const builtin = entries(tables);
    const hints = entries(guides);
    const additions = overlays.map(entries);
    const names = new Set([...Object.keys(builtin), ...additions.flatMap(overlay => Object.keys(overlay))]
        .filter(name => namePattern.test(name)));
    return [...names].map(name => {
        const defaults = entries(Object.hasOwn(hints, name) ? hints[name] : undefined);
        const extensions = additions.filter(item => Object.hasOwn(item, name)).map(item => entries(item[name]));
        const guide: Partial<Guide> = Object.assign({}, defaults, ...extensions);
        const fields = [...new Set([...strings(Object.hasOwn(builtin, name) ? builtin[name] : undefined),
            ...extensions.flatMap(extension => strings(extension.fields))])];
        return {
            name,
            kind: guide.kind && kinds.includes(guide.kind) ? guide.kind : 'reference',
            description: typeof guide.description === 'string' ? guide.description : '',
            fields,
            parameters: strings(guide.parameters),
            starter: typeof guide.starter === 'string' && guide.starter.trim() ? guide.starter.trim() : undefined,
        } satisfies Source;
    }).filter(source => source.fields.length || source.parameters.length || source.starter || source.description)
        .sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

export function loadCatalog(root: string, extraPath?: string, onError = (_error: unknown) => {}): Source[] {
    let extra: unknown;
    if (extraPath) {
        try {
            const trimmed = extraPath.trim();
            if (!path.isAbsolute(trimmed) || /^[/\\]{2}/.test(trimmed) || path.extname(trimmed).toLowerCase() !== '.json') {
                throw new Error('Use an absolute local path to a JSON file.');
            }
            const stats = fs.statSync(trimmed);
            if (!stats.isFile() || stats.size > 1024 * 1024) {
                throw new Error('The schema must be a JSON file no larger than 1 MB.');
            }
            extra = read(trimmed);
            if (extra === null || typeof extra !== 'object' || Array.isArray(extra)) {
                throw new Error('The schema must be a JSON object keyed by source name.');
            }
        } catch (error) {
            onError(error);
        }
    }
    const packagedPath = path.join(root, 'supplemental-schema.json');
    const packaged = fs.existsSync(packagedPath) ? read(packagedPath) : undefined;
    return buildCatalog(read(path.join(root, 'tables.json')), read(path.join(root, 'source-guides.json')), packaged, extra);
}

export function getSource(catalog: Source[], name: string): Source | undefined {
    const key = name.trim().toLowerCase();
    return catalog.find(source => source.name.toLowerCase() === key);
}

export function hoverText(source: Source): string {
    const content = [`**${source.name}**`, '', ...source.fields.slice(0, 12).map(field => `- \`${field}\``)];
    if (source.fields.length > 12) {
        content.push('', `+${source.fields.length - 12} more in Agg Lookup: Explore Schema`);
    }
    return content.join('\n');
}
