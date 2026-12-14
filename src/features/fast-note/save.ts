/**
 * Ghi nhanh (Fast Note): what happens to a captured text and/or picture.
 *  - "Chỉ lưu vào ghi chú" → a new note with the text and the picture.
 *  - "AI xếp vào lịch"     → parse-task reads it → tasks (here) → propose-plan (the caller).
 * Pure helpers (note.ts) are unit-tested. Saving goes through the ordered write queue, so the note row is
 * written before its picture's attachment row, and a note saved offline is sent later.
 */
import type { QueryClient } from '@tanstack/react-query';
import { enqueueWrite, newId } from '../../lib/api/mutations';
import type { ParsedTask, Space } from '../../lib/api/types';
import { addImage } from '../../lib/media/images';
import { docToPlainText } from '../../lib/notes/doc';
import { quickNoteDoc, rowsFromParsed, splitQuickNote } from './note';

export { quickNoteDoc, rowsFromParsed, splitQuickNote };

export interface QuickImage {
  uri: string;
  width: number;
  height: number;
}

/** "Chỉ lưu vào ghi chú". Returns the new note's id. */
export async function saveQuickNote(
  qc: QueryClient,
  input: { text: string; image: QuickImage | null; space: Space; at?: Date },
): Promise<string> {
  const id = newId();
  const imageId = input.image ? newId() : null;
  const { title, body } = splitQuickNote(input.text, input.at ?? new Date());
  const doc = quickNoteDoc(body, imageId);
  void enqueueWrite(qc, 'noteCreate', { id, space: input.space, title, content_json: doc, plain_text: docToPlainText(doc) }).catch(
    () => undefined,
  );
  if (input.image && imageId) await addImage(qc, { type: 'note', id }, input.image, imageId);
  return id;
}

/** Saves the tasks and resolves once the server has them (propose-plan needs them). */
export async function saveParsedTasks(qc: QueryClient, tasks: readonly ParsedTask[]): Promise<string[]> {
  const { rows, topIds } = rowsFromParsed(tasks, { subtasks: true, makeId: newId });
  await enqueueWrite(qc, 'taskCreate', rows);
  return topIds;
}
