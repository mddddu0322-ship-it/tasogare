import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const root = mkdtempSync(join(tmpdir(), 'tasogare-reader-'));
const dataDir = join(root, 'data');
const uploadDir = join(root, 'uploads');
const bookId = 'a1b2c3d4';
const fidelityBookId = 'f1e2d3c4';
const port = 19173;
const base = `http://127.0.0.1:${port}`;
let child = null;
let output = '';

const fixture = {
  id: bookId,
  title: '临时功能测试书',
  filename: 'temporary.txt',
  mode: 'reflow',
  created_at: '2026-01-02T03:04:05.000Z',
  paragraphs: Array.from({ length: 6 }, (_, i) => ({
    id: i + 1,
    text: `这是第${i + 1}段临时正文，用于验证书签、划线与独立段落批注可以共存。`,
  })),
  pages: [[1, 2, 3], [4, 5, 6]],
  annotations: [],
  vocab: [],
  bookmark: 2,
  progress: { page: 2, updated_at: '2026-02-03T04:05:06.000Z' },
};

async function waitForHealth() {
  for (let i = 0; i < 80; i += 1) {
    try {
      const res = await fetch(`${base}/health`);
      if (res.ok) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw new Error(`server did not become healthy\n${output}`);
}

async function startServer() {
  output = '';
  child = spawn(process.execPath, ['server.mjs', '--port', String(port)], {
    cwd: new URL('.', import.meta.url),
    env: { ...process.env, DATA_DIR: dataDir, UPLOAD_DIR: uploadDir, HOST: '127.0.0.1', NODE_ENV: 'test' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', chunk => { output += chunk; });
  child.stderr.on('data', chunk => { output += chunk; });
  await waitForHealth();
}

async function stopServer() {
  if (!child || child.exitCode != null) return;
  child.kill('SIGTERM');
  await Promise.race([
    new Promise(resolve => child.once('exit', resolve)),
    new Promise(resolve => setTimeout(resolve, 1200)),
  ]);
  child = null;
}

async function json(path, options) {
  const res = await fetch(`${base}${path}`, {
    ...options,
    headers: { 'content-type': 'application/json', ...(options?.headers || {}) },
  });
  const body = await res.json();
  assert.equal(res.ok, true, `${res.status} ${path}: ${JSON.stringify(body)}`);
  return body;
}

function toolText(result) {
  return (result.content || []).filter(item => item.type === 'text').map(item => item.text).join('\n');
}

try {
  await import('node:fs/promises').then(fs => fs.mkdir(dataDir, { recursive: true }));
  writeFileSync(join(dataDir, `${bookId}.json`), JSON.stringify(fixture, null, 2));
  writeFileSync(join(dataDir, `${fidelityBookId}.json`), JSON.stringify({
    id: fidelityBookId,
    title: '临时原版 PDF',
    filename: 'temporary.pdf',
    mode: 'fidelity',
    created_at: '2026-01-02T03:04:05.000Z',
    page_count: 2,
    page_texts: ['第一页临时 PDF 正文。', '第二页临时 PDF 正文。'],
    annotations: [],
    progress: { page: 1, updated_at: '2026-02-03T04:05:06.000Z' },
  }, null, 2));
  await startServer();

  let bookmarkData = await json(`/api/books/${bookId}/bookmarks`);
  assert.equal(bookmarkData.bookmarks.length, 1, 'legacy bookmark should migrate once');
  assert.equal(bookmarkData.bookmarks[0].paragraph_id, 2);
  assert.equal(bookmarkData.bookmarks[0].legacy, true);

  bookmarkData = await json(`/api/books/${bookId}/bookmarks`, {
    method: 'POST', body: JSON.stringify({ paragraph_id: 5 }),
  });
  assert.equal(bookmarkData.action, 'set');
  assert.deepEqual(bookmarkData.bookmarks.map(b => b.paragraph_id), [2, 5]);
  assert.match(bookmarkData.bookmark.snippet, /第5段/);

  await stopServer();
  await startServer();
  bookmarkData = await json(`/api/books/${bookId}/bookmarks`);
  assert.deepEqual(bookmarkData.bookmarks.map(b => b.paragraph_id), [2, 5], 'bookmarks should survive a restart');

  bookmarkData = await json(`/api/books/${bookId}/bookmarks`, {
    method: 'POST', body: JSON.stringify({ paragraph_id: 2 }),
  });
  assert.equal(bookmarkData.action, 'removed');
  assert.deepEqual(bookmarkData.bookmarks.map(b => b.paragraph_id), [5]);

  const restored = await json(`/api/books/${bookId}/bookmarks`, {
    method: 'POST', body: JSON.stringify({ paragraph_id: 2 }),
  });
  const paragraphFive = restored.bookmarks.find(b => b.paragraph_id === 5);
  assert.ok(paragraphFive);
  bookmarkData = await json(`/api/books/${bookId}/bookmarks/${paragraphFive.id}`, { method: 'DELETE' });
  assert.deepEqual(bookmarkData.bookmarks.map(b => b.paragraph_id), [2]);

  const directNote = await json(`/api/books/${bookId}/annotations`, {
    method: 'POST', body: JSON.stringify({ paragraph_id: 3, type: 'note', text: '无需划线的整段批注', author: '音音' }),
  });
  assert.equal(directNote.type, 'note');
  assert.equal(directNote.paragraph_id, 3);
  assert.equal(directNote.highlight_id, null);
  const editedNote = await json(`/api/books/${bookId}/annotations/${directNote.id}`, {
    method: 'PUT', body: JSON.stringify({ text: '已经编辑的整段批注' }),
  });
  assert.equal(editedNote.text, '已经编辑的整段批注');
  assert.ok(editedNote.updated_at);

  const highlight = await json(`/api/books/${bookId}/annotations`, {
    method: 'POST', body: JSON.stringify({ paragraph_id: 3, type: 'highlight', text: '第3段临时正文', author: '音音' }),
  });
  assert.equal(highlight.type, 'highlight');
  let annotations = await json(`/api/books/${bookId}/annotations`);
  assert.equal(annotations.filter(a => a.paragraph_id === 3 && a.type === 'note').length, 1);
  assert.equal(annotations.filter(a => a.paragraph_id === 3 && a.type === 'highlight').length, 1);

  const client = new Client({ name: 'tasogare-reader-test', version: '1.0.0' });
  const transport = new StreamableHTTPClientTransport(new URL(`${base}/mcp`));
  await client.connect(transport);
  const tools = await client.listTools();
  assert.ok(tools.tools.some(tool => tool.name === 'read_bookmarks'));
  const bookmarkResult = await client.callTool({ name: 'read_bookmarks', arguments: { book_id: bookId } });
  assert.match(toolText(bookmarkResult), /书签（1枚）/);
  assert.match(toolText(bookmarkResult), /§2/);
  const annotationResult = await client.callTool({ name: 'read_annotations', arguments: { book_id: bookId } });
  assert.match(toolText(annotationResult), /已经编辑的整段批注/);
  const replyResult = await client.callTool({
    name: 'write_comment',
    arguments: { book_id: bookId, paragraph_id: 3, content: 'MCP 对独立段落批注的回复', reply_to: directNote.id },
  });
  assert.match(toolText(replyResult), /已在 §3 留下评论/);

  await json(`/api/books/${fidelityBookId}/bookmarks`, {
    method: 'POST', body: JSON.stringify({ pdf_page: 1 }),
  });
  const fidelityBookmarks = await json(`/api/books/${fidelityBookId}/bookmarks`, {
    method: 'POST', body: JSON.stringify({ pdf_page: 2 }),
  });
  assert.deepEqual(fidelityBookmarks.bookmarks.map(b => b.pdf_page), [1, 2]);
  const pageNote = await json(`/api/books/${fidelityBookId}/annotations`, {
    method: 'POST', body: JSON.stringify({ pdf_page: 1, type: 'note', text: '无需选字的整页批注', author: '音音' }),
  });
  assert.equal(pageNote.page_note, true);
  assert.equal(pageNote.quote, '');
  const pdfRead = await client.callTool({ name: 'read_annotations', arguments: { book_id: fidelityBookId } });
  assert.match(toolText(pdfRead), /整页批注/);
  const pdfReply = await client.callTool({
    name: 'write_comment', arguments: { book_id: fidelityBookId, pdf_page: 2, content: 'MCP 整页批注' },
  });
  assert.match(toolText(pdfReply), /已在 p\.2 留下评论/);
  await client.close();

  annotations = await json(`/api/books/${bookId}/annotations`);
  const reply = annotations.find(a => a.reply_to === directNote.id);
  assert.equal(reply?.author, '克先生');
  assert.equal(reply?.highlight_id, null);
  const stored = JSON.parse(readFileSync(join(dataDir, `${bookId}.json`), 'utf8'));
  assert.equal(stored.progress.page, 2, 'bookmark operations must not alter reading progress');

  console.log('PASS: legacy migration, reflow/PDF multiple bookmarks, persistence, exact toggle/delete, paragraph/page notes, edit, highlight coexistence, MCP read/reply, progress independence');
} finally {
  await stopServer();
  rmSync(root, { recursive: true, force: true });
}
