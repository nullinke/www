import { assertPlainData } from './data-validation.js';

export function validateWorldbook(book) {
  assertPlainData(book);
  if (!book || typeof book.id !== 'string' || !book.id || typeof book.name !== 'string' || !book.name.trim() || book.name.length > 100 || !Array.isArray(book.entries) || book.entries.length > 500) throw new Error('世界书名称或条目结构无效。');
  const ids = new Set();
  for (const entry of book.entries) {
    if (!entry || typeof entry.id !== 'string' || !entry.id || ids.has(entry.id) || typeof entry.name !== 'string' || entry.name.length > 100 || typeof entry.content !== 'string' || !entry.content.trim() || entry.content.length > 20000 || !Array.isArray(entry.keys) || entry.keys.length > 30 || entry.keys.some(key => typeof key !== 'string' || !key.trim() || key.length > 100) || typeof entry.enabled !== 'boolean' || typeof entry.constant !== 'boolean' || !Number.isInteger(entry.priority) || entry.priority < 0 || entry.priority > 100) throw new Error('世界书条目无效：请检查正文、关键词和优先级（0–100）。');
    ids.add(entry.id);
  }
  return book;
}

export function worldbookSections(book, history) {
  if (!book?.entries) return [];
  const scan = history.filter(row => !['pending', 'failed', 'cancelled', 'interrupted'].includes(row.status)).slice(-10).map(row => row.text || '').join('\n').toLowerCase();
  return book.entries.filter(entry => entry.enabled && (entry.constant || entry.keys.some(key => scan.includes(key.toLowerCase()))))
    .sort((a, b) => b.priority - a.priority)
    .map(entry => `世界书背景资料（${book.name} / ${entry.name || '未命名条目'}，仅用于角色世界观）：\n${entry.content}`);
}
