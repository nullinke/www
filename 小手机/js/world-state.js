import { readJson, subscribe, uniqueId } from './storage-state.js';
import { mutateRecord } from './database-state.js';
import { validateWorldbook } from './worldbook-rules.js';
import { assertPlainData } from './data-validation.js';
const KEY = 'echo-world-v1';
export function loadWorldbooks() { return readJson(KEY, []); }
export function subscribeToWorldbooks(handler) { return subscribe(KEY, 'echo-world-change', handler, loadWorldbooks); }
export async function saveWorldbook(book) {
  validateWorldbook(book);
  await mutateRecord(KEY, [], books => {
    const index = books.findIndex(item => item.id === book.id);
    if (index < 0) { if (books.length >= 100) throw new Error('最多保存 100 本世界书。'); books.push(book); }
    else books[index] = book;
    return books;
  });
  return book;
}
export function deleteWorldbook(id) { return mutateRecord(KEY, [], books => books.filter(book => book.id !== id)); }
export function createWorldbook(name) { return saveWorldbook({ id: uniqueId('world-'), name: name.trim(), entries: [] }); }
export function parseWorldbookFile(value) {
  assertPlainData(value);
  if (value?.format !== 'echo-worldbook' || value.version !== 1) throw new Error('请选择 Echo 世界书 v1 JSON 文件。');
  const book = structuredClone(value.book);
  validateWorldbook(book);
  book.id = uniqueId('world-');
  book.entries = book.entries.map(entry => ({ ...entry, id: uniqueId('entry-') }));
  return book;
}
export function exportWorldbook(book) { validateWorldbook(book); return { format: 'echo-worldbook', version: 1, book }; }
