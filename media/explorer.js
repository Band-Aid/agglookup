/* global acquireVsCodeApi */
(() => {
    const host = acquireVsCodeApi();
    const state = host.getState() || {};
    const search = document.querySelector('#search');
    const kind = document.querySelector('#kind');
    const results = document.querySelector('#results');
    const details = document.querySelector('#details');
    const count = document.querySelector('#count');
    const feedback = document.querySelector('#feedback');
    const types = { event: 'Event source', object: 'Object source', stage: 'Pipeline stage', reference: 'Reference' };
    let catalog = [];
    let selected = state.selected;
    let feedbackTimeout;
    let pendingCopyLabel = '';

    search.value = state.search || '';
    kind.value = types[state.kind] ? state.kind : 'all';

    function element(tag, className, text) {
        const el = document.createElement(tag);
        if (className) { el.className = className; }
        if (text) { el.textContent = text; }
        return el;
    }

    function matchesText(value, terms) {
        const normalized = value.toLowerCase();
        return terms.every(term => normalized.includes(term));
    }

    function hitsIn(source, terms) {
        const fieldHits = source.fields.filter(field => matchesText(field, terms));
        const paramHits = (source.parameters || []).filter(param => matchesText(param, terms));
        const nameHit = matchesText(source.name, terms);
        const sourceHit = matchesText([source.name, source.description, types[source.kind]].join(' '), terms);
        return { source, fieldHits, paramHits, sourceHit, nameHit };
    }

    function showFeedback(text) {
        clearTimeout(feedbackTimeout);
        feedback.textContent = text;
        feedbackTimeout = setTimeout(() => { feedback.textContent = ''; }, 3500);
    }

    function copyButton(source, value, label, announcement) {
        const copy = element('button', 'copy', label);
        copy.type = 'button';
        copy.setAttribute('aria-label', label === 'Copy' ? `Copy ${value}` : label);
        copy.addEventListener('click', () => {
            pendingCopyLabel = announcement;
            host.postMessage({ type: 'copy', source: source.name, value });
        });
        return copy;
    }

    function fieldGroup(source, title, values) {
        if (!values.length) { return; }
        const section = element('section', 'field-group');
        section.append(element('h3', '', title));
        const list = element('ul', 'field-list');
        for (const value of values) {
            const row = element('li', 'field-row');
            row.append(element('code', '', value));
            if (value.includes('*')) {
                const hint = element('span', 'pattern', 'Pattern');
                hint.title = 'Replace * with a field from your subscription.';
                row.append(hint);
            } else {
                row.append(copyButton(source, value, 'Copy', value));
            }
            list.append(row);
        }
        section.append(list);
        details.append(section);
    }

    function renderDetails(hit, terms) {
        details.replaceChildren();
        if (!hit) {
            details.append(element('h2', '', 'No matching sources'),
                element('p', 'muted', 'Try a different field or clear the type filter.'));
            return;
        }
        const { source, nameHit, fieldHits, paramHits } = hit;
        const header = element('div', 'detail-header');
        const title = element('div');
        title.append(element('span', `badge ${source.kind}`, types[source.kind]), element('h2', '', source.name));
        header.append(title, copyButton(source, source.name, source.kind === 'stage' ? 'Copy stage' : 'Copy source', source.name));
        details.append(header);
        if (source.description) { details.append(element('p', 'description', source.description)); }

        if (source.starter) {
            const section = element('section', 'starter');
            const titleRow = element('div', 'starter-header');
            titleRow.append(element('h3', '', 'Query starter'));
            titleRow.append(copyButton(source, source.starter, 'Copy starter', 'query starter'));
            const pre = element('pre');
            pre.append(element('code', '', source.starter));
            section.append(titleRow, pre);
            details.append(section);
        }
        const fieldTitle = source.kind === 'stage' ? 'Known output fields' : 'Fields';
        if (terms.length && !nameHit && (fieldHits.length || paramHits.length)) {
            fieldGroup(source, 'Matching parameters', paramHits);
            fieldGroup(source, source.kind === 'stage' ? 'Matching output fields' : 'Matching fields', fieldHits);
        } else {
            fieldGroup(source, source.kind === 'stage' ? 'Stage options' : 'Source parameters', source.parameters || []);
            fieldGroup(source, fieldTitle, source.fields);
        }
    }

    function update(focusSource = false) {
        const terms = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
        const all = catalog.filter(source => kind.value === 'all' || source.kind === kind.value);
        const hits = all.map(source => hitsIn(source, terms))
            .filter(hit => hit.sourceHit || hit.fieldHits.length || hit.paramHits.length);
        const exact = search.value.trim().toLowerCase();
        if (exact) {
            const idx = hits.findIndex(hit => hit.source.name.toLowerCase() === exact);
            if (idx > 0) { hits.unshift(...hits.splice(idx, 1)); }
        }
        const active = hits.find(hit => hit.source.name === selected) ?? hits[0];
        selected = active?.source.name;
        count.textContent = `${hits.length} ${hits.length === 1 ? 'result' : 'results'}`;
        results.replaceChildren();
        let activeButton;
        for (const hit of hits) {
            const { source } = hit;
            const button = element('button', 'source-item');
            button.type = 'button';
            const label = element('strong', '', source.name);
            const hint = terms.length && !hit.nameHit && (hit.fieldHits.length || hit.paramHits.length)
                ? [...hit.fieldHits, ...hit.paramHits].slice(0, 3).join(', ')
                : `${types[source.kind]} · ${source.fields.length} fields`;
            button.append(label, element('small', '', hint));
            if (source.name === selected) {
                activeButton = button;
                button.setAttribute('aria-current', 'true');
            }
            button.addEventListener('click', () => {
                selected = source.name;
                update(true);
            });
            results.append(button);
        }
        renderDetails(active, terms);
        host.setState({ search: search.value, kind: kind.value, selected });
        if (focusSource) { activeButton?.focus(); }
    }

    search.addEventListener('input', () => {
        selected = undefined;
        update();
    });
    search.addEventListener('keydown', event => {
        if (event.key === 'ArrowDown' && results.firstElementChild) {
            event.preventDefault();
            results.firstElementChild.focus();
        }
        if (event.key === 'Escape' && search.value) {
            event.preventDefault();
            search.value = '';
            update();
        }
    });
    kind.addEventListener('change', () => update());
    results.addEventListener('keydown', event => {
        const offset = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
        if (!offset) { return; }
        const buttons = [...results.querySelectorAll('button')];
        const index = buttons.indexOf(document.activeElement);
        if (index < 0) { return; }
        event.preventDefault();
        if (index + offset < 0) { search.focus(); }
        else { buttons[index + offset]?.focus(); }
    });
    window.addEventListener('keydown', event => {
        if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey
            && !event.target?.closest?.('input, textarea, select, [contenteditable]')) {
            event.preventDefault();
            search.focus();
        }
    });
    window.addEventListener('message', ({ data }) => {
        if (data?.type === 'catalog' && Array.isArray(data.catalog)) {
            catalog = data.catalog;
            if (data.selected) {
                search.value = '';
                kind.value = 'all';
                selected = data.selected;
            }
            update();
        } else if (data?.type === 'copied') {
            showFeedback(`Copied ${pendingCopyLabel}.`);
        } else if (data?.type === 'copyFailed') {
            showFeedback('Could not copy. Select the text and copy it manually.');
        }
    });
    host.postMessage({ type: 'ready' });
})();
