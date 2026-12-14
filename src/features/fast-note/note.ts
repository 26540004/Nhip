/**
 * Ghi nhanh (Fast Note), pure part (unit-tested): a captured text / picture → a note document,
 * and AI task previews → task rows. Saving lives in save.ts.
 */
import { vi } from '../../i18n/vi';
import type { TaskCreate } from '../../lib/api/mutations';
import type { ParsedTask } from '../../lib/api/types';
import { type Block, blockId, type NoteDoc } from '../../lib/notes/doc';

const TITLE_MAX = 80;
const pad = (n: number) => String(n).padStart(2, '0');

/** Title from the first line; the rest (or everything, when the line was cut) is the body. */
export function splitQuickNote(text: string, at: Date): { title: string; body: string[] } {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const first = lines.findIndex((l) => l.trim() !== '');
  if (first < 0)
    return {
      title: vi.fastNote.untitled(`${pad(at.getHours())}:${pad(at.getMinutes())} ${pad(at.getDate())}/${pad(at.getMonth() + 1)}`),
      body: [],
    };
  const line = lines[first]!.trim();
  const cut = line.length > TITLE_MAX;
  const title = cut ? `${line.slice(0, TITLE_MAX - 1).trimEnd()}…` : line;
  const body = (cut ? lines.slice(first) : lines.slice(first + 1)).map((l) => l.trimEnd());
  // No leading/trailing blank lines, and at most one blank line in a row.
  const tidy = body.filter((l, i) => l !== '' || (i > 0 && body[i - 1] !== ''));
  while (tidy.length && tidy[0] === '') tidy.shift();
  while (tidy.length && tidy[tidy.length - 1] === '') tidy.pop();
  return { title, body: tidy };
}

export function quickNoteDoc(body: readonly string[], imageAttachmentId: string | null): NoteDoc {
  const blocks: Block[] = body.map((text): Block => ({ id: blockId(), type: 'p', text }));
  if (imageAttachmentId) blocks.push({ id: blockId(), type: 'image', attachmentId: imageAttachmentId });
  if (!blocks.length || !('text' in blocks[blocks.length - 1]!)) blocks.push({ id: blockId(), type: 'p', text: '' });
  return { type: 'doc', version: 1, blocks };
}

/** Parsed previews → rows for one batch insert (top-level tasks first, then their steps). */
export function rowsFromParsed(
  tasks: readonly ParsedTask[],
  opts: { subtasks: boolean; makeId: () => string },
): { rows: TaskCreate[]; topIds: string[] } {
  const { makeId } = opts;
  const rows: TaskCreate[] = [];
  const topIds: string[] = [];
  for (const t of tasks) {
    const id = makeId();
    topIds.push(id);
    rows.push({
      id,
      title: t.title.trim().slice(0, 500),
      space: t.space,
      collection_id: t.collection_id,
      deadline_at: t.deadline_at,
      estimate_minutes: t.estimate_minutes,
      priority: t.priority,
      priority_reason: t.priority_reason || null,
      source: 'quick_add',
    });
    if (opts.subtasks)
      t.subtasks.forEach((s, i) =>
        rows.push({
          id: makeId(),
          parent_task_id: id,
          title: s.title,
          space: t.space,
          collection_id: t.collection_id,
          estimate_minutes: s.estimate_minutes,
          priority: t.priority,
          source: 'ai_split',
          sort_order: i,
        }),
      );
  }
  return { rows, topIds };
}
