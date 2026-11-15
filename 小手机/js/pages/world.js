import { page, reportError, showConfirm, showPrompt, showToast } from '../ui-helpers.js';
import { createBackup, restoreBackup } from '../storage-state.js';
import { collectUnusedAssets } from '../database-state.js';
import { createWorldbook, deleteWorldbook, exportWorldbook, loadWorldbooks, parseWorldbookFile, saveWorldbook, subscribeToWorldbooks } from '../world-state.js';
import { uniqueId } from '../storage-state.js';

function initBackupActions() {
  if (page !== 'world.html') return;
  document.getElementById('btn-backup')?.addEventListener('click', async () => {
    try {
      const blob = new Blob([JSON.stringify(await createBackup(), null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a'); link.href = url; link.download = `echo-backup-${new Date().toISOString().slice(0, 10)}.json`; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      // Explicit backup is a suitable maintenance point; chat startup never scans the whole database.
      void collectUnusedAssets().catch(error => console.warn('[Echo] 资源回收未完成：', error.message));
    } catch (error) { reportError(error); }
  });
  document.getElementById('btn-restore')?.addEventListener('click', () => {
    const input = document.createElement('input'); input.type = 'file'; input.accept = '.json,application/json';
    input.addEventListener('change', async () => {
      try {
        const file = input.files?.[0]; if (!file) return;
        if (file.size > 128 * 1024 * 1024) throw new Error('备份文件过大。');
        const backup = JSON.parse(await file.text());
        if (!await showConfirm('将恢复备份中包含的数据。请确认已导出当前备份。API Key 不会从文件导入。', { title: '恢复备份', confirmText: '继续恢复', tone: 'danger' })) return;
        await restoreBackup(backup);
        void showToast('数据已恢复，正在重新载入。');
        setTimeout(() => window.location.reload(), 420);
      } catch (error) { reportError(error); }
    });
    input.click();
  });
}

async function editEntry(book, entry = null) {
  const name = await showPrompt('给条目一个便于管理的名称。', { title: entry ? '编辑世界条目' : '新建世界条目', value: entry?.name || '', placeholder: '例如：潮汐镇的天气', confirmText: '下一步', maxLength: 100 });
  if (name === null) return;
  const content = await showPrompt('这段内容会注入角色上下文，请写成明确的世界观资料。', { title: '条目正文', value: entry?.content || '', placeholder: '例如：潮汐镇每年秋天都会出现蓝色潮汐。', confirmText: '保存', multiline: true, maxLength: 20000 });
  if (content === null || !content.trim()) return reportError(new Error('条目正文不能为空。'));
  const keysRaw = await showPrompt('可选：输入关键词，用逗号分隔；留空表示每次对话都注入。', { title: '触发关键词', value: entry?.keys?.join(', ') || '', placeholder: '例如：潮汐镇, 蓝色潮汐', confirmText: '保存', maxLength: 1000 });
  if (keysRaw === null) return;
  const keys = keysRaw.split(/[,，]/).map(key => key.trim()).filter(Boolean).slice(0, 30);
  const next = { id: entry?.id || uniqueId('entry-'), name: name.trim(), content: content.trim(), keys, enabled: entry?.enabled !== false, constant: keys.length === 0, priority: entry?.priority || 50 };
  await saveWorldbook({ ...book, entries: entry ? book.entries.map(item => item.id === entry.id ? next : item) : [...book.entries, next] });
  void showToast('世界书已保存');
}

function initWorldbooks() {
  if (page !== 'world.html') return;
  const list = document.getElementById('world-list'); if (!list) return;
  const render = books => {
    list.innerHTML = '';
    if (!books.length) { const empty = document.createElement('li'); empty.className = 'world-empty'; empty.textContent = '还没有世界书，先创建一本吧。'; list.appendChild(empty); return; }
    books.forEach(book => {
      const li = document.createElement('li'); const row = document.createElement('div'); row.className = 'world-item glass';
      row.innerHTML = `<span class="world-item__chip"><i class="fa-solid fa-earth-asia" aria-hidden="true"></i></span><span class="world-item__body"><span class="world-item__name"></span><span class="world-item__meta"></span></span>`;
      row.querySelector('.world-item__name').textContent = book.name;
      row.querySelector('.world-item__meta').textContent = `${book.entries?.length || 0} 条目 · 点击管理`;
      const actions = document.createElement('div'); actions.className = 'world-item__actions';
      const add = document.createElement('button'); add.className = 'btn-pill btn-pill--ghost'; add.textContent = '添加条目'; add.onclick = () => editEntry(book);
      const exportBtn = document.createElement('button'); exportBtn.className = 'btn-pill btn-pill--ghost'; exportBtn.textContent = '导出'; exportBtn.onclick = () => { const blob = new Blob([JSON.stringify(exportWorldbook(book), null, 2)], { type: 'application/json' }); const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = `${book.name || 'worldbook'}.echo-worldbook.json`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
      const remove = document.createElement('button'); remove.className = 'btn-pill btn-pill--ghost'; remove.textContent = '删除'; remove.onclick = async () => { if (await showConfirm(`删除“${book.name}”？`, { title: '删除世界书', confirmText: '删除', tone: 'danger' })) await deleteWorldbook(book.id); };
      actions.append(add, exportBtn, remove); row.appendChild(actions); li.appendChild(row);
      (book.entries || []).forEach(entry => {
        const entryRow = document.createElement('div'); entryRow.className = 'world-entry glass';
        const entryText = document.createElement('span'); entryText.className = 'world-entry__text'; entryText.textContent = `${entry.name} · ${entry.constant ? '常驻' : `关键词：${entry.keys.join('、')}`}`;
        const edit = document.createElement('button'); edit.className = 'btn-pill btn-pill--ghost'; edit.textContent = '编辑'; edit.onclick = () => editEntry(book, entry);
        const del = document.createElement('button'); del.className = 'btn-pill btn-pill--ghost'; del.textContent = '删除'; del.onclick = async () => { if (await showConfirm(`删除条目“${entry.name}”？`, { title: '删除条目', confirmText: '删除', tone: 'danger' })) await saveWorldbook({ ...book, entries: book.entries.filter(item => item.id !== entry.id) }); };
        entryRow.append(entryText, edit, del); li.appendChild(entryRow);
      });
      list.appendChild(li);
    });
  };
  render(loadWorldbooks()); subscribeToWorldbooks(render);
  document.getElementById('btn-import-worldbook')?.addEventListener('click', () => { const input = document.createElement('input'); input.type = 'file'; input.accept = 'application/json,.json'; input.onchange = async () => { try { const book = parseWorldbookFile(JSON.parse(await input.files[0].text())); await saveWorldbook(book); void showToast('世界书已导入'); } catch (error) { reportError(error); } }; input.click(); });
  document.getElementById('btn-import-preset')?.addEventListener('click', async () => { const name = await showPrompt('创建一本空白世界书，之后可以逐条添加设定。', { title: '新建世界书', placeholder: '例如：潮汐镇', confirmText: '创建', maxLength: 100 }); if (!name?.trim()) return; await createWorldbook(name); void showToast('世界书已创建'); });
}

export async function initPage() { initBackupActions(); initWorldbooks(); }
