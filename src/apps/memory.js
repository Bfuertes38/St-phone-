/**
 * Memory: distills story events into long-term memories and injects them into context.
 * Supports auto-summarization, filtering by character, and editing/deleting entries.
 */
import { h, icon, sheet, toast } from '../render.js';
import { getData, saveNow } from '../store.js';
import { summarizeMemory } from '../ai.js';
import {
  memoryEntries, clearMemory, plannedDepth, chatFloors, memoryCursor,
  searchMemory, updateMemoryEntry, removeMemoryEntry, autoWindow,
} from '../memory.js';

export function mountMemory(host, { nav }) {
  let busy = false;
  let query = '';
  const el = h('div', { class: 'mp-mem' });
  const body = h('div', { class: 'mp-mem__body' });
  el.append(
    h('div', { class: 'mp-nav' },
      h('button', { class: 'mp-nav__btn', type: 'button', 'aria-label': 'Back', onclick: () => nav.home() }, icon('back')),
      h('div', { class: 'mp-nav__title' }, 'Memory', h('small', { text: 'MEMORY' })),
      h('div', { class: 'mp-nav__spacer' }),
    ),
    body,
  );
  host.appendChild(el);

  function render() {
    body.innerHTML = '';
    const floors = chatFloors();
    const hidden = floors.filter(item => item.hidden).length;
    const cursor = memoryCursor();
    const depth = plannedDepth(Math.max(1, floors.length - cursor));
    const entries = memoryEntries();
    const list = query ? searchMemory(query) : entries;

    body.appendChild(h('div', { class: 'mp-mem__hero' },
      h('div', { class: 'mp-mem__count', text: String(entries.length) }),
      h('div', {},
        h('div', { class: 'mp-mem__hero-title', text: 'Long-term Memories' }),
        h('div', { class: 'mp-mem__hero-sub', text: floors.length + ' floors total · ' + hidden + ' hidden included · Auto window ~' + (autoWindow() || '—') + ' floors' })),
    ));

    const search = h('input', {
      class: 'mp-input', type: 'text', placeholder: 'Search by name or keyword',
      value: query,
      oninput: event => {
        query = event.target.value.trim();
        renderList();
      },
    });
    body.appendChild(h('div', { class: 'mp-mem__search' }, icon('search'), search));

    body.appendChild(h('div', { class: 'mp-mem__actions' },
      h('button', {
        type: 'button', class: 'mp-btn primary small', text: busy ? 'Summarizing…' : 'Summarize ' + depth + ' Floors',
        disabled: busy, onclick: () => run(depth),
      }),
      h('button', { type: 'button', class: 'mp-btn small', text: 'All Unread', onclick: () => run(0) }),
    ));

    const wrap = h('div', { class: 'mp-mem__list' });
    body.appendChild(wrap);

    function renderList() {
      wrap.innerHTML = '';
      const shown = query ? searchMemory(query) : memoryEntries();
      if (!shown.length) {
        wrap.appendChild(h('div', { class: 'mp-st-hint', text: query ? 'No matching memories found' : 'No memories yet. Tap the button above to summarize.' }));
        return;
      }
      for (const entry of shown) {
        wrap.appendChild(h('div', {
          class: 'mp-mem__card',
          onclick: () => openEntry(entry),
        },
          h('div', { class: 'mp-mem__card-top' },
            h('span', { class: 'mp-mem__title', text: entry.title || 'A Memory' }),
            h('span', { class: 'mp-mem__range', text: '#' + entry.from + '–#' + entry.to })),
          h('div', { class: 'mp-mem__text', text: entry.text }),
          (entry.facts || []).length ? h('div', { class: 'mp-mem__facts' },
            ...(entry.facts || []).slice(0, 3).map(fact => h('span', { class: 'mp-mem__fact', text: fact }))) : null,
        ));
      }
    }
    renderList();

    body.appendChild(h('div', { class: 'mp-mem__foot' },
      h('button', {
        type: 'button', class: 'mp-btn ghost small', text: 'Clear Memories',
        onclick: () => {
          if (!globalThis.confirm?.('Clear all memories for this chat?')) return;
          clearMemory();
          saveNow('data');
          toast('Cleared');
          render();
        },
      }),
    ));
  }

  /** Tap an entry to view, edit, or delete. */
  function openEntry(entry) {
    const title = h('input', { class: 'mp-input', type: 'text', value: entry.title || '' });
    const text = h('textarea', { class: 'mp-input', rows: '6' });
    text.value = entry.text || '';
    const facts = h('input', { class: 'mp-input', type: 'text', value: (entry.facts || []).join('；') });
    const dialog = sheet({
      title: 'Edit Memory',
      content: h('div', { class: 'mp-field-list' },
        h('div', { class: 'mp-st-hint', text: 'Floors #' + entry.from + '–#' + entry.to + (entry.hidden ? ' · ' + entry.hidden + ' hidden' : '') }),
        title, text, facts,
        h('div', { class: 'mp-st-hint', text: 'Separate facts with semicolons (;)' }),
      ),
      actions: h('div', { style: { display: 'flex', gap: '8px' } },
        h('button', {
          class: 'mp-btn ghost small', type: 'button', text: 'Delete',
          onclick: () => {
            removeMemoryEntry(entry.id);
            saveNow('data');
            dialog.close();
            toast('Deleted');
            render();
          },
        }),
        h('button', {
          class: 'mp-btn primary small', type: 'button', text: 'Save',
          onclick: () => {
            updateMemoryEntry(entry.id, {
              title: title.value.trim(),
              text: text.value.trim(),
              facts: facts.value.split(/[；;]/).map(part => part.trim()).filter(Boolean),
            });
            saveNow('data');
            dialog.close();
            toast('Saved');
            render();
          },
        }),
      ),
    });
    return dialog;
  }

  async function run(depth) {
    if (busy) return;
    busy = true;
    render();
    try {
      const entry = await summarizeMemory({ turns: depth });
      toast('Saved: ' + (entry.title || 'Memory'), 2600);
    } catch (error) {
      toast(String(error?.message || 'Summarization failed').slice(0, 40), 3200);
    } finally {
      busy = false;
      render();
    }
  }

  render();
  return { refresh: render };
}
