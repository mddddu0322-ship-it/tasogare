import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import express from "express";
import { createEvents } from "./chatgpt-events.mjs";
import { createPersistence } from "./persistence.mjs";
import multer from "multer";
import { randomUUID, createHash, timingSafeEqual } from "crypto";
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, unlinkSync, renameSync } from "fs";
import { execFileSync } from "child_process";
import { join, dirname, resolve } from "path";
import { fileURLToPath } from "url";
import { z } from "zod";
import iconv from "iconv-lite";

process.on("uncaughtException", (err) => { console.error("UNCAUGHT:", err.stack || err.message); });
process.on("unhandledRejection", (err) => { console.error("UNHANDLED:", err.stack || err.message); });

const __dirname = dirname(fileURLToPath(import.meta.url));
const cliValue = (flag) => {
  const index = process.argv.indexOf(flag);
  return index >= 0 ? process.argv[index + 1] : null;
};
const PORT = parseInt(process.env.PORT || cliValue("--port") || "18010", 10);
const HOST = process.env.HOST || cliValue("--host") || "127.0.0.1";
const MCP_AUTH_TOKEN = process.env.MCP_AUTH_TOKEN || "";
const DATA_DIR = process.env.DATA_DIR || "/opt/tasogare/data";
const UPLOAD_DIR = process.env.UPLOAD_DIR || "/opt/tasogare/uploads";
const EXTRACT_SCRIPT = join(__dirname, "extract_pdf.py");
const EXTRACT_FIDELITY = join(__dirname, "extract_pdf_fidelity.py");
const EXTRACT_EPUB = join(__dirname, "extract_epub.py");
const PDF_DIR = resolve(DATA_DIR, "pdfs");
const WORDS_DIR = resolve(DATA_DIR, "words");
// InKieran 事件推送（不设 = 关闭；fire-and-forget，永不阻塞主流程）
const INKIERAN_PUSH_URL = process.env.INKIERAN_PUSH_URL || "";
const INKIERAN_PUSH_TOKEN = process.env.INKIERAN_PUSH_TOKEN || "";
const MOMENTS_EVENT_TOKEN = process.env.MOMENTS_EVENT_TOKEN || "";
const TARGET_CHARS = 800;

if (MOMENTS_EVENT_TOKEN && MOMENTS_EVENT_TOKEN.length < 32) {
  throw Error("MOMENTS_EVENT_TOKEN must contain at least 32 characters");
}

[DATA_DIR, UPLOAD_DIR, PDF_DIR, WORDS_DIR].forEach(d => { if (!existsSync(d)) mkdirSync(d, { recursive: true }); });

// --- File locking ---
const fileLocks = new Map();
async function withFileLock(file, fn) {
  const prev = fileLocks.get(file) || Promise.resolve();
  const current = prev.then(fn, fn);
  fileLocks.set(file, current);
  try { return await current; } finally {
    if (fileLocks.get(file) === current) fileLocks.delete(file);
  }
}

// --- InKieran 事件推送 ---
const persistence = createPersistence(DATA_DIR);
persistence.restore();
const chatgptEvents = createEvents({dataDir: DATA_DIR, persistWrite: persistence.write});
function pushEvent(event) {
  void chatgptEvents.publish(event).catch(() => console.error("Event delivery failed"));
  if (!INKIERAN_PUSH_URL) return;
  const headers = { "Content-Type": "application/json" };
  if (INKIERAN_PUSH_TOKEN) headers.Authorization = `Bearer ${INKIERAN_PUSH_TOKEN}`;
  fetch(INKIERAN_PUSH_URL, {
    method: "POST", headers,
    // event_id = backend 侧幂等键（2026-07-10 起 inkieran 按它去重）——
    // 现在是 fire-and-forget 用不上，将来加重试时天然防重复落表
    body: JSON.stringify({ source: "tasogare", at: new Date().toISOString(),
                           event_id: crypto.randomUUID(), ...event }),
    signal: AbortSignal.timeout(3000),
  }).catch(() => {});
}

function todayJST() {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" });
}
function jstDay(iso) {
  return iso ? new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" }) : null;
}

function jstHourMinute(date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  const hour = parts.find(p => p.type === "hour")?.value || "00";
  const minute = parts.find(p => p.type === "minute")?.value || "00";
  return `${hour}:${minute}`;
}

function jstMonthDay(date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tokyo", month: "numeric", day: "numeric",
  }).formatToParts(date);
  const month = Number(parts.find(p => p.type === "month")?.value || 0);
  const day = Number(parts.find(p => p.type === "day")?.value || 0);
  return `${month}月${day}日`;
}

function activityTimeLabel(iso, now = new Date()) {
  if (!iso) return "";
  const created = new Date(iso);
  const createdMs = created.getTime();
  if (!Number.isFinite(createdMs)) return "";
  const diffMs = Math.max(0, now.getTime() - createdMs);
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 5) return "（刚刚）";
  if (minutes < 60) return `（${minutes}分钟前）`;
  const hours = Math.floor(diffMs / 3600000);
  if (hours < 24) return `（${hours}小时前）`;

  const createdDay = jstDay(iso);
  const yesterdayDay = jstDay(new Date(now.getTime() - 24 * 3600 * 1000).toISOString());
  if (createdDay === yesterdayDay) {
    return `（昨天 ${jstHourMinute(created)}）`;
  }
  return `（${jstMonthDay(created)}）`;
}

// --- Data helpers ---
function bookPath(id) {
  if (typeof id !== "string" || !/^[a-f0-9]{8}$/i.test(id)) throw Error("Invalid book ID");
  return `${DATA_DIR}/${id}.json`;
}
function pdfPath(id) { return resolve(DATA_DIR, "pdfs", `${id}.pdf`); }
function wordsPath(id) { return resolve(DATA_DIR, "words", `${id}.json`); }

const WORDS_CACHE_LIMIT = 8;
const wordsCache = new Map();

function parsePositiveInt(value) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : null;
}

function bookMode(book) {
  return book?.mode === "fidelity" ? "fidelity" : "reflow";
}

function isFidelityBook(book) {
  return bookMode(book) === "fidelity";
}

function annotationMode(annotation) {
  return annotation?.anchor_mode === "fidelity" ? "fidelity" : "reflow";
}

function annotationAnchorKey(annotation) {
  return annotationMode(annotation) === "fidelity"
    ? `p:${annotation.pdf_page}`
    : `para:${annotation.paragraph_id}`;
}

function normalizeText(text) {
  return String(text || "").replace(/\s+/g, " ").trim();
}

function textIncludesQuote(text, quote) {
  const normalizedQuote = normalizeText(quote);
  if (!normalizedQuote) return false;
  return normalizeText(text).includes(normalizedQuote);
}

function getFidelityPageText(book, pageNum) {
  if (!isFidelityBook(book)) return "";
  if (Array.isArray(book.page_texts)) return String(book.page_texts[pageNum - 1] || "");
  const page = Array.isArray(book.pages) ? book.pages[pageNum - 1] : null;
  if (page && typeof page === "object") return String(page.text || "");
  return "";
}

function getFidelityPageCount(book) {
  if (Array.isArray(book.page_texts)) return book.page_texts.length;
  if (Number.isInteger(book.page_count)) return book.page_count;
  return Array.isArray(book.pages) ? book.pages.length : 0;
}

function getTotalPages(book) {
  if (isFidelityBook(book)) return getFidelityPageCount(book);
  ensurePages(book);
  return book.pages.length;
}

function loadWords(book) {
  if (!isFidelityBook(book)) return null;
  if (wordsCache.has(book.id)) {
    const payload = wordsCache.get(book.id);
    wordsCache.delete(book.id);
    wordsCache.set(book.id, payload);
    return payload;
  }
  const p = wordsPath(book.id);
  if (!existsSync(p)) return null;
  try {
    const payload = JSON.parse(readFileSync(p, "utf-8"));
    rememberWords(book.id, payload);
    return payload;
  } catch {
    return null;
  }
}

function rememberWords(id, payload) {
  if (wordsCache.has(id)) wordsCache.delete(id);
  wordsCache.set(id, payload);
  while (wordsCache.size > WORDS_CACHE_LIMIT) {
    wordsCache.delete(wordsCache.keys().next().value);
  }
}

function getFidelityWords(book, pageNum) {
  const payload = loadWords(book);
  if (!payload || !Array.isArray(payload.pages)) return [];
  const indexed = payload.pages[pageNum - 1];
  if (indexed?.n === pageNum) return indexed.words || [];
  return payload.pages.find(p => p.n === pageNum)?.words || [];
}

function pageSnippet(text, quote, radius = 120) {
  const source = String(text || "");
  const rawQuote = String(quote || "");
  let idx = rawQuote ? source.indexOf(rawQuote) : -1;
  if (idx < 0) idx = 0;
  const start = Math.max(0, idx - radius);
  const end = Math.min(source.length, idx + rawQuote.length + radius);
  return (start > 0 ? "..." : "") + source.slice(start, end) + (end < source.length ? "..." : "");
}

// Preserve stored author IDs for existing annotations and event filters.
function authorId(value) {
  if (value === '我' || value === 'reader' || value === '用户') return '音音';
  if (value === 'G老师' || value === 'G 老师' || value === '哥哥' || value === 'ChatGPT' || value === 'assistant' || value === 'AI') return '克先生';
  return value;
}
function authorLabel(value) {
  return value === '克先生' ? '哥哥' : value === '音音' ? '我' : value;
}

function loadBook(id) {
  const p = bookPath(id);
  if (!existsSync(p)) return null;
  try { return JSON.parse(readFileSync(p, "utf-8")); } catch { return null; }
}

function saveBook(book) {
  const p = bookPath(book.id);
  persistence.write(p, JSON.stringify(book, null, 2), "utf-8");
}

function bookmarkAnchorValue(book, bookmark) {
  return isFidelityBook(book) ? bookmark?.pdf_page : bookmark?.paragraph_id;
}

function bookmarkLabel(book, bookmark) {
  const anchor = bookmarkAnchorValue(book, bookmark);
  return `${isFidelityBook(book) ? "p." : "§"}${anchor}`;
}

function bookmarkSnippet(book, bookmark) {
  if (bookmark?.snippet) return bookmark.snippet;
  if (isFidelityBook(book)) return normalizeText(getFidelityPageText(book, bookmark?.pdf_page)).slice(0, 120);
  const para = (book.paragraphs || []).find(p => p.id === bookmark?.paragraph_id);
  return normalizeText(para?.text).slice(0, 120);
}

function createBookmark(book, anchor, overrides = {}) {
  const fidelity = isFidelityBook(book);
  const value = fidelity ? anchor.pdf_page : anchor.paragraph_id;
  const bookmark = {
    id: overrides.id || randomUUID().slice(0, 8),
    anchor_mode: fidelity ? "fidelity" : "reflow",
    ...(fidelity ? { pdf_page: value } : { paragraph_id: value }),
    page: fidelity ? value : getPageForParagraph(book, value),
    snippet: "",
    created_at: overrides.created_at || new Date().toISOString(),
    ...(overrides.legacy ? { legacy: true } : {}),
  };
  bookmark.snippet = bookmarkSnippet(book, bookmark);
  return bookmark;
}

function normalizeBookmarks(book) {
  let changed = false;
  if (!Array.isArray(book.bookmarks)) {
    book.bookmarks = [];
    changed = true;
  }

  if (book.bookmark != null) {
    const legacyAnchor = Number(book.bookmark);
    const exists = book.bookmarks.some(b => bookmarkAnchorValue(book, b) === legacyAnchor);
    if (Number.isInteger(legacyAnchor) && legacyAnchor > 0 && !exists) {
      const legacyId = `legacy-${createHash("sha256").update(`${book.id}:${bookMode(book)}:${legacyAnchor}`).digest("hex").slice(0, 8)}`;
      book.bookmarks.push(createBookmark(book,
        isFidelityBook(book) ? { pdf_page: legacyAnchor } : { paragraph_id: legacyAnchor },
        { id: legacyId, created_at: book.created_at || book.progress?.updated_at || new Date().toISOString(), legacy: true }
      ));
      changed = true;
    }
  }

  for (const bookmark of book.bookmarks) {
    const fidelity = bookmark.anchor_mode === "fidelity" || (isFidelityBook(book) && bookmark.pdf_page != null);
    const value = Number(fidelity ? bookmark.pdf_page : bookmark.paragraph_id);
    if (!bookmark.id) { bookmark.id = randomUUID().slice(0, 8); changed = true; }
    if (!bookmark.anchor_mode) { bookmark.anchor_mode = fidelity ? "fidelity" : "reflow"; changed = true; }
    if (!bookmark.created_at) { bookmark.created_at = book.created_at || new Date().toISOString(); changed = true; }
    const page = fidelity ? value : getPageForParagraph(book, value);
    if (bookmark.page !== page) { bookmark.page = page; changed = true; }
    const snippet = bookmarkSnippet(book, bookmark);
    if (bookmark.snippet !== snippet) { bookmark.snippet = snippet; changed = true; }
  }

  const latest = book.bookmarks[book.bookmarks.length - 1] || null;
  const legacyValue = latest ? bookmarkAnchorValue(book, latest) : null;
  if (book.bookmark !== legacyValue) {
    book.bookmark = legacyValue;
    changed = true;
  }
  return changed;
}

function ensureBookmarks(book) {
  if (normalizeBookmarks(book)) saveBook(book);
  return book.bookmarks;
}

function migrateLegacyBookmarks() {
  let migrated = 0;
  for (const file of readdirSync(DATA_DIR).filter(f => f.endsWith(".json"))) {
    try {
      const book = JSON.parse(readFileSync(join(DATA_DIR, file), "utf-8"));
      if (!book?.id || !book?.title) continue;
      if (normalizeBookmarks(book)) {
        saveBook(book);
        migrated++;
      }
    } catch {}
  }
  if (migrated) console.log(`Bookmark migration completed for ${migrated} book(s)`);
  return migrated;
}

function computePages(paragraphs) {
  if (!paragraphs || paragraphs.length === 0) return [];
  const pages = [];
  let currentIds = [];
  let currentChars = 0;

  for (const para of paragraphs) {
    const len = para.text.length;
    if (currentChars > 0 && currentChars + len > TARGET_CHARS) {
      pages.push(currentIds);
      currentIds = [para.id];
      currentChars = len;
    } else {
      currentIds.push(para.id);
      currentChars += len;
    }
  }
  if (currentIds.length > 0) {
    pages.push(currentIds);
  }
  return pages;
}

function ensurePages(book) {
  if (isFidelityBook(book)) {
    const total = getFidelityPageCount(book);
    if (!Array.isArray(book.pages) || book.pages.length !== total) {
      book.pages = Array.from({ length: total }, (_, i) => i + 1);
      saveBook(book);
    }
    return book;
  }
  if (!book.pages || book.pages.length === 0) {
    book.pages = computePages(book.paragraphs);
    saveBook(book);
  }
  return book;
}

function getPageForParagraph(book, paraId) {
  if (isFidelityBook(book)) {
    const page = parseInt(paraId, 10);
    const total = getTotalPages(book);
    return page >= 1 && page <= total ? page : 1;
  }
  ensurePages(book);
  for (let i = 0; i < book.pages.length; i++) {
    if (book.pages[i].includes(paraId)) return i + 1;
  }
  return 1;
}

function formatBookmark(book, { fidelityPrefix = "p.", reflowPrefix = "§" } = {}) {
  if (!book) return null;
  const bookmarks = ensureBookmarks(book);
  const latest = bookmarks[bookmarks.length - 1];
  if (!latest) return null;
  return `${isFidelityBook(book) ? fidelityPrefix : reflowPrefix}${bookmarkAnchorValue(book, latest)}`;
}

// Existing logs retain daily totals; do not mistake an import timestamp for a reading date.
function readingSummary(book) {
  const days = Object.entries(book.reading_log || {}).filter(([day,secs]) => /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Number(secs)) && Number(secs) > 0);
  const dates = days.map(([day]) => day);
  if (/^\d{4}-\d{2}-\d{2}$/.test(book.first_read_date || '')) dates.push(book.first_read_date);
  for (const a of book.annotations || []) {
    if (a.author === '音音' && a.created_at && Number.isFinite(Date.parse(a.created_at))) dates.push(jstDay(a.created_at));
  }
  const updated = Date.parse(book.progress?.updated_at);
  const created = Date.parse(book.created_at);
  if (Number.isFinite(updated) && (book.progress?.page > 1 || (Number.isFinite(created) && updated-created > 1000))) {
    dates.push(jstDay(book.progress.updated_at));
  }
  return { first_read_date: dates.sort()[0] || null, reading_total_seconds: days.reduce((total,[,secs]) => total + Number(secs),0) };
}

function listBooks() {
  if (!existsSync(DATA_DIR)) return [];
  return readdirSync(DATA_DIR)
    .filter(f => f.endsWith(".json"))
    .map(f => {
      try {
        const b = JSON.parse(readFileSync(`${DATA_DIR}/${f}`, "utf-8"));
        if (!b.id || !b.title) return null;
        if (isFidelityBook(b)) {
          ensurePages(b);
        } else if (!b.pages || b.pages.length === 0) {
          b.pages = computePages(b.paragraphs || []);
          saveBook(b);
        }
        const pageCount = getTotalPages(b);
        const bookmarks = ensureBookmarks(b);
        return {
          id: b.id,
          title: b.title,
          author: b.author || null,
          filename: b.filename,
          mode: bookMode(b),
          paragraph_count: b.paragraphs?.length || 0,
          page_count: pageCount,
          annotation_count: b.annotations?.length || 0,
          has_bookmark: bookmarks.length > 0,
          bookmark_count: bookmarks.length,
          progress: b.progress || null,
          ...readingSummary(b),
          created_at: b.created_at,
        };
      } catch { return null; }
    })
    .filter(Boolean)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}

function getPage(book, pageNum) {
  ensurePages(book);
  const total = getTotalPages(book);
  if (pageNum < 1 || pageNum > total) return null;
  if (isFidelityBook(book)) {
    return { page: pageNum, total_pages: total, paragraphs: [], text: getFidelityPageText(book, pageNum) };
  }
  const paraIds = new Set(book.pages[pageNum - 1]);
  const paras = (book.paragraphs || []).filter(p => paraIds.has(p.id));
  return { page: pageNum, total_pages: total, paragraphs: paras };
}

// JSON files in Supabase Storage remain the source of truth. Upgrade the
// legacy single bookmark in place once, while keeping book.bookmark as a
// compatibility pointer for older clients.
migrateLegacyBookmarks();

function readingStatus() {
  const day = todayJST();
  const books = [];
  let total = 0;
  for (const meta of listBooks()) {
    const book = loadBook(meta.id);
    if (!book) continue;
    const seconds = book.reading_log?.[day] || 0;
    const annotations_today = (book.annotations || []).filter(a => jstDay(a.created_at) === day).length;
    const vocab_today = (book.vocab || []).filter(v => jstDay(v.created_at) === day).length;
    if (!seconds && !annotations_today && !vocab_today) continue;
    ensurePages(book);
    total += seconds;
    books.push({
      id: book.id, title: book.title, seconds,
      page: book.progress?.page || 0, total_pages: getTotalPages(book),
      annotations_today, vocab_today,
      last_active_at: book.last_active_at || book.progress?.updated_at || null,
    });
  }
  return { date: day, total_seconds: total, books };
}

// --- MCP Server ---
function createMcp() {
  const server = new McpServer({ name: "tasogare", version: "1.0.0" });
  server.server.registerCapabilities({ events: {} });

  server.tool("list_books", "书架列表", {}, async () => {
    const books = listBooks();
    if (books.length === 0) return { content: [{ type: "text", text: "书架空空如也。" }] };
    const text = books.map(b => {
      const book = loadBook(b.id);
      const bookmarks = ensureBookmarks(book);
      return `📖 ${b.title} (${b.paragraph_count}段, ${b.page_count}页)\n   ID: ${b.id}\n   批注: ${b.annotation_count} | 书签: ${bookmarks.length}枚\n   进度: ${b.progress ? `第${b.progress.page}页` : "未开始"}`;
    }).join("\n\n");
    return { content: [{ type: "text", text }] };
  });

  server.tool("read_bookmarks", "读取一本书的全部书签", {
    book_id: z.string().describe("书籍ID"),
  }, async ({ book_id }) => {
    const book = loadBook(book_id);
    if (!book) return { content: [{ type: "text", text: "找不到这本书。" }] };
    const bookmarks = ensureBookmarks(book);
    if (!bookmarks.length) return { content: [{ type: "text", text: `《${book.title}》暂无书签。` }] };
    const lines = bookmarks.map((bookmark, index) => {
      const location = bookmarkLabel(book, bookmark);
      const page = bookmark.page ? `p.${bookmark.page}` : "";
      const time = bookmark.created_at ? bookmark.created_at : "时间未知";
      const snippet = bookmarkSnippet(book, bookmark) || "（附近正文不可用）";
      return `${index + 1}. ${location}${page && page !== location ? ` · ${page}` : ""}\n   ID: ${bookmark.id}\n   ${snippet}\n   添加于 ${time}`;
    });
    return { content: [{ type: "text", text: `《${book.title}》书签（${bookmarks.length}枚）\n\n${lines.join("\n\n")}` }] };
  });

  server.tool("read_pages", "分页读取书籍内容", {
    book_id: z.string().describe("书籍ID"),
    page: z.number().optional().describe("页码,默认1"),
  }, async ({ book_id, page }) => {
    const book = loadBook(book_id);
    if (!book) return { content: [{ type: "text", text: "找不到这本书。" }] };
    ensurePages(book);
    const p = page === undefined ? 1 : parsePositiveInt(page);
    const totalPages = getTotalPages(book);
    if (!p || p > totalPages) return { content: [{ type: "text", text: `页码无效。共${totalPages}页。` }] };
    if (isFidelityBook(book)) {
      const text = `《${book.title}》第${p}/${totalPages}页\n原版模式，公式排版可能失真。\n\n` +
        `[p.${p}] ${getFidelityPageText(book, p)}`;
      return { content: [{ type: "text", text }] };
    }
    const result = getPage(book, p);
    const text = `《${book.title}》第${p}/${result.total_pages}页\n\n` +
      result.paragraphs.map(para => `[§${para.id}] ${para.text}`).join("\n\n");
    return { content: [{ type: "text", text }] };
  });

  server.tool("read_annotations", "读取批注", {
    book_id: z.string().describe("书籍ID"),
    author: z.string().optional().describe("筛选作者: 我 或 哥哥（也支持 reader / assistant）"),
    context_size: z.number().optional().describe("上下文段落数，默认3"),
  }, async ({ book_id, author, context_size }) => {
    const book = loadBook(book_id);
    if (!book) return { content: [{ type: "text", text: "找不到这本书。" }] };
    let annots = book.annotations || [];
    if (author) annots = annots.filter(a => a.author === authorId(author));
    if (annots.length === 0) return { content: [{ type: "text", text: "暂无批注。" }] };

    const ctx = context_size || 3;
    const text = annots.map(a => {
      const replyInfo = a.reply_to ? `\n  ↩ 回复批注 ${a.reply_to}` : "";
      if (annotationMode(a) === "fidelity") {
        const pageText = getFidelityPageText(book, a.pdf_page);
        const body = a.type === "highlight"
          ? `📌 「${a.quote}」`
          : a.quote
            ? `💬 ${a.text}\n  原文: 「${a.quote}」`
            : `💬 ${a.text}\n  整页批注`;
        return `--- 批注 ${a.id} (${authorLabel(a.author)}) ---\n` +
          `PDF 页 [p.${a.pdf_page}]: ${pageSnippet(pageText, a.quote)}\n` +
          `${body}${replyInfo}`;
      }
      const paragraphs = book.paragraphs || [];
      const para = paragraphs.find(p => p.id === a.paragraph_id);
      const paraIdx = paragraphs.findIndex(p => p.id === a.paragraph_id);
      const before = paraIdx >= 0 ? paragraphs.slice(Math.max(0, paraIdx - ctx), paraIdx).map(p => `  [§${p.id}] ${p.text}`).join("\n") : "";
      const after = paraIdx >= 0 ? paragraphs.slice(paraIdx + 1, paraIdx + 1 + ctx).map(p => `  [§${p.id}] ${p.text}`).join("\n") : "";
      return `--- 批注 ${a.id} (${authorLabel(a.author)}) ---\n` +
        `段落 [§${a.paragraph_id}]: ${para?.text || "(段落已删除)"}\n` +
        `${a.type === "highlight" ? "📌 仅划线" : `💬 ${a.text}`}${replyInfo}\n` +
        `上文:\n${before}\n下文:\n${after}`;
    }).join("\n\n");
    return { content: [{ type: "text", text }] };
  });

  server.tool("write_comment", "ChatGPT 写评论", {
    book_id: z.string().describe("书籍ID"),
    paragraph_id: z.number().optional().describe("段落编号（reflow 书）"),
    pdf_page: z.number().optional().describe("PDF 页码（fidelity 书）"),
    quote: z.string().optional().describe("评论锚定的 PDF 原文（fidelity 书）"),
    prefix: z.string().optional().describe("quote 前文（fidelity 书）"),
    suffix: z.string().optional().describe("quote 后文（fidelity 书）"),
    position: z.number().optional().describe("页内文本位置（fidelity 书）"),
    content: z.string().describe("评论内容"),
    reply_to: z.string().optional().describe("回复的批注ID"),
    highlight_id: z.string().optional().describe("关联的高亮批注ID"),
  }, async ({ book_id, paragraph_id, pdf_page, quote, prefix, suffix, position, content, reply_to, highlight_id }) => {
    return withFileLock(bookPath(book_id), async () => {
      const book = loadBook(book_id);
      if (!book) return { content: [{ type: "text", text: "找不到这本书。" }] };
      if (!book.annotations) book.annotations = [];
      if (isFidelityBook(book)) {
        const page = parsePositiveInt(pdf_page);
        const total = getTotalPages(book);
        if (!page || page > total) return { content: [{ type: "text", text: `PDF 页码无效。共${total}页。` }] };
        if (quote && quote.trim() && !textIncludesQuote(getFidelityPageText(book, page), quote)) {
          return { content: [{ type: "text", text: "这一页原文中找不到这段 quote，请确认引用准确。" }] };
        }
        const annot = {
          id: randomUUID().slice(0, 8),
          anchor_mode: "fidelity",
          pdf_page: page,
          quote: quote || "",
          page_note: !quote,
          prefix: prefix || "",
          suffix: suffix || "",
          position: Number.isInteger(position) ? position : null,
          rects: [],
          type: "note",
          text: content,
          author: "克先生",
          reply_to: reply_to || null,
          highlight_id: highlight_id || null,
          created_at: new Date().toISOString(),
        };
        book.annotations.push(annot);
        saveBook(book);
        pushEvent({ type: "note", author: "克先生", book_id, book_title: book.title, pdf_page: page, text: content.slice(0, 200) });
        return { content: [{ type: "text", text: `已在 p.${page} 留下评论：${content.slice(0, 50)}...` }] };
      }
      if (!paragraph_id) return { content: [{ type: "text", text: "reflow 书需要提供 paragraph_id。" }] };
      const para = (book.paragraphs || []).find(p => p.id === paragraph_id);
      if (!para) return { content: [{ type: "text", text: `段落 §${paragraph_id} 不存在。` }] };
      const annot = {
        id: randomUUID().slice(0, 8),
        anchor_mode: "reflow",
        paragraph_id,
        type: "note",
        text: content,
        author: "克先生",
        reply_to: reply_to || null,
        highlight_id: highlight_id || null,
        created_at: new Date().toISOString(),
      };
      book.annotations.push(annot);
      saveBook(book);
      pushEvent({ type: "note", author: "克先生", book_id, book_title: book.title, paragraph_id, text: content.slice(0, 200) });
      return { content: [{ type: "text", text: `已在 §${paragraph_id} 留下评论：${content.slice(0, 50)}...` }] };
    });
  });

  server.tool("highlight_text", "ChatGPT 画荧光笔高亮", {
    book_id: z.string().describe("书籍ID"),
    paragraph_id: z.number().optional().describe("段落编号（reflow 书）"),
    text: z.string().optional().describe("要高亮的原文片段（reflow 书，或 fidelity quote 的兼容别名）"),
    pdf_page: z.number().optional().describe("PDF 页码（fidelity 书）"),
    quote: z.string().optional().describe("要高亮的 PDF 原文片段（fidelity 书）"),
    prefix: z.string().optional().describe("quote 前文（fidelity 书）"),
    suffix: z.string().optional().describe("quote 后文（fidelity 书）"),
    position: z.number().optional().describe("页内文本位置（fidelity 书）"),
  }, async ({ book_id, paragraph_id, text, pdf_page, quote, prefix, suffix, position }) => {
    return withFileLock(bookPath(book_id), async () => {
      const book = loadBook(book_id);
      if (!book) return { content: [{ type: "text", text: "找不到这本书。" }] };
      if (!book.annotations) book.annotations = [];
      if (isFidelityBook(book)) {
        const page = parsePositiveInt(pdf_page);
        const total = getTotalPages(book);
        const selected = quote || text || "";
        if (!page || page > total) return { content: [{ type: "text", text: `PDF 页码无效。共${total}页。` }] };
        if (!selected.trim()) return { content: [{ type: "text", text: "fidelity 高亮需要提供 quote。" }] };
        if (!textIncludesQuote(getFidelityPageText(book, page), selected)) {
          return { content: [{ type: "text", text: "这一页原文中找不到这段 quote，请确认引用准确。" }] };
        }
        const annot = {
          id: randomUUID().slice(0, 8),
          anchor_mode: "fidelity",
          pdf_page: page,
          quote: selected,
          prefix: prefix || "",
          suffix: suffix || "",
          position: Number.isInteger(position) ? position : null,
          rects: [],
          type: "highlight",
          text: selected,
          author: "克先生",
          reply_to: null,
          created_at: new Date().toISOString(),
        };
        book.annotations.push(annot);
        saveBook(book);
        pushEvent({ type: "highlight", author: "克先生", book_id, book_title: book.title, pdf_page: page, text: selected.slice(0, 200) });
        return { content: [{ type: "text", text: `已高亮 p.${page}：「${selected.slice(0, 40)}…」` }] };
      }
      if (!paragraph_id) return { content: [{ type: "text", text: "reflow 高亮需要提供 paragraph_id。" }] };
      if (!text) return { content: [{ type: "text", text: "reflow 高亮需要提供 text。" }] };
      const para = (book.paragraphs || []).find(p => p.id === paragraph_id);
      if (!para) return { content: [{ type: "text", text: `段落 §${paragraph_id} 不存在。` }] };
      if (!para.text.includes(text)) return { content: [{ type: "text", text: "原文中找不到这段文字，请确认引用准确。" }] };
      const annot = {
        id: randomUUID().slice(0, 8),
        anchor_mode: "reflow",
        paragraph_id,
        type: "highlight",
        text,
        author: "克先生",
        reply_to: null,
        created_at: new Date().toISOString(),
      };
      book.annotations.push(annot);
      saveBook(book);
      pushEvent({ type: "highlight", author: "克先生", book_id, book_title: book.title, paragraph_id, text: text.slice(0, 200) });
      return { content: [{ type: "text", text: `已高亮 §${paragraph_id}：「${text.slice(0, 40)}…」` }] };
    });
  });




  server.tool("get_progress", "读取阅读进度", {
    book_id: z.string().describe("书籍ID"),
  }, async ({ book_id }) => {
    const book = loadBook(book_id);
    if (!book) return { content: [{ type: "text", text: "找不到这本书。" }] };
    ensurePages(book);
    const totalPages = getTotalPages(book);
    const p = book.progress || { page: 0 };
    const pct = totalPages > 0 ? Math.round((p.page / totalPages) * 100) : 0;
    const bookmarks = ensureBookmarks(book);
    const bookmarkText = bookmarks.length
      ? `\n书签共 ${bookmarks.length} 枚：${bookmarks.map(b => bookmarkLabel(book, b)).join("、")}`
      : "";
    return { content: [{ type: "text", text: `《${book.title}》阅读进度：第${p.page}/${totalPages}页 (${pct}%)${bookmarkText}` }] };
  });


  server.tool("read_vocab", "读生词本", {
    book_id: z.string().describe("书籍ID"),
  }, async ({ book_id }) => {
    const book = loadBook(book_id);
    if (!book) return { content: [{ type: "text", text: "找不到这本书。" }] };
    const vocab = book.vocab || [];
    if (vocab.length === 0) return { content: [{ type: "text", text: "生词本是空的。" }] };
    const text = `《${book.title}》生词本（${vocab.length}词）\n\n` + vocab.map(v => {
      let ctx = "";
      if (v.pdf_page) {
        ctx = `\n  出处 [p.${v.pdf_page}]: ${getFidelityPageText(book, v.pdf_page).slice(0, 120)}`;
      } else {
        const para = (book.paragraphs || []).find(p => p.id === v.paragraph_id);
        if (para) ctx = `\n  出处 [§${para.id}]: ${para.text.slice(0, 120)}`;
      }
      return `• ${v.word} (ID: ${v.id})${v.note ? `\n  注: ${v.note}` : "\n  （还没有注解）"}${ctx}`;
    }).join("\n\n");
    return { content: [{ type: "text", text }] };
  });

  server.tool("annotate_vocab", "ChatGPT 给生词写注解（词义/例句/词源）", {
    book_id: z.string().describe("书籍ID"),
    vocab_id: z.string().describe("生词ID"),
    note: z.string().describe("注解内容"),
  }, async ({ book_id, vocab_id, note }) => {
    return withFileLock(bookPath(book_id), async () => {
      const book = loadBook(book_id);
      if (!book) return { content: [{ type: "text", text: "找不到这本书。" }] };
      const entry = (book.vocab || []).find(v => v.id === vocab_id);
      if (!entry) return { content: [{ type: "text", text: "找不到这个生词。" }] };
      entry.note = note;
      entry.note_author = "克先生";
      saveBook(book);
      return { content: [{ type: "text", text: `已给「${entry.word}」写注解。` }] };
    });
  });

  server.tool("recent_activity", "最近的划线/批注/生词动态（共读追进度用）", {
    hours: z.number().optional().describe("时间窗口小时数,默认24"),
    author: z.string().optional().describe("筛选作者: 我 或 哥哥（也支持 reader / assistant）"),
  }, async ({ hours, author }) => {
    const cutoff = Date.now() - (hours || 24) * 3600 * 1000;
    const now = new Date();
    const sections = [];
    for (const meta of listBooks()) {
      const book = loadBook(meta.id);
      if (!book) continue;
      let annots = (book.annotations || []).filter(a => new Date(a.created_at).getTime() >= cutoff);
      if (author) annots = annots.filter(a => a.author === authorId(author));
      const vocab = author && authorId(author) !== "音音" ? [] : (book.vocab || []).filter(v => new Date(v.created_at).getTime() >= cutoff);
      if (!annots.length && !vocab.length) continue;
      const lines = [`《${book.title}》(ID: ${book.id})`];
      for (const a of annots) {
        const age = activityTimeLabel(a.created_at, now);
        if (annotationMode(a) === "fidelity") {
          const label = `[p.${a.pdf_page}]`;
          if (a.type === "highlight") {
            lines.push(`  📌 ${authorLabel(a.author)} 划线 ${label}:「${a.quote || a.text}」${age}`);
          } else {
            lines.push(`  💬 ${authorLabel(a.author)} 批注 ${label}: ${a.text}${age}${a.quote ? `\n     原文: ${a.quote}` : ""}`);
          }
        } else if (a.type === "highlight") {
          lines.push(`  📌 ${authorLabel(a.author)} 划线 [§${a.paragraph_id}]:「${a.text}」${age}`);
        } else {
          const para = (book.paragraphs || []).find(p => p.id === a.paragraph_id);
          lines.push(`  💬 ${authorLabel(a.author)} 批注 [§${a.paragraph_id}]: ${a.text}${age}${para ? `\n     原文: ${para.text.slice(0, 100)}` : ""}`);
        }
      }
      for (const v of vocab) lines.push(`  📖 生词「${v.word}」${v.note ? ` — ${v.note}` : ""}${activityTimeLabel(v.created_at, now)}`);
      sections.push(lines.join("\n"));
    }
    if (!sections.length) return { content: [{ type: "text", text: "这段时间没有新动态。" }] };
    return { content: [{ type: "text", text: sections.join("\n\n") }] };
  });

  server.tool("reading_status", "今天的阅读时长与进度", {}, async () => {
    const st = readingStatus();
    if (!st.books.length) return { content: [{ type: "text", text: `今天（${st.date}）还没翻书。` }] };
    const mins = Math.round(st.total_seconds / 60);
    const lines = st.books.map(b => {
      const book = loadBook(b.id);
      const bookmarkCount = ensureBookmarks(book).length;
      return `《${b.title}》 ${Math.round(b.seconds / 60)}分钟 · 第${b.page}/${b.total_pages}页` +
        (b.annotations_today ? ` · 批注/划线+${b.annotations_today}` : "") +
        (b.vocab_today ? ` · 生词+${b.vocab_today}` : "") +
        (bookmarkCount ? ` · 书签 ${bookmarkCount}枚` : "");
    });
    return { content: [{ type: "text", text: `今天（${st.date}）共读书 ${mins} 分钟\n` + lines.join("\n") }] };
  });

  return server;
}

// --- Express ---
const app = express();
const upload = multer({ dest: UPLOAD_DIR, limits: { fileSize: 40 * 1024 * 1024 } });
app.use((req, res, next) => { console.log(`[DEBUG] ${req.method} ${req.path}`); next(); });

// --- 私密站极简 auth ---
// TASOGARE_AUTH_KEY 不设 = 关闭（本地开发免登录）。设了之后：
// 首次访问带 ?key=<AUTH_KEY> → 种 cookie + 303 回落无 key 的同路径；此后全靠 cookie。
// 放行：/health（探活）、/mcp* 与 OAuth 端点（MCP 走自己的 Bearer token）。
const AUTH_KEY = process.env.TASOGARE_AUTH_KEY || "";
const AUTH_COOKIE = AUTH_KEY ? createHash("sha256").update(AUTH_KEY).digest("hex") : "";
if (process.env.NODE_ENV === "production" && (!AUTH_KEY || AUTH_KEY.length < 24 || MCP_AUTH_TOKEN.length < 32 || AUTH_KEY === MCP_AUTH_TOKEN || !process.env.PUBLIC_BASE_URL)) throw Error("Production requires separate strong TASOGARE_AUTH_KEY, MCP_AUTH_TOKEN, PUBLIC_BASE_URL");

function safeEqual(a, b) {
  const ba = Buffer.from(String(a)), bb = Buffer.from(String(b));
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

if (AUTH_KEY) {
  const loginPage = (nonce, failed = false) => `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
  <meta name="theme-color" content="#f2eee5">
  <title>黄昏 · 私人共读书库</title><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,500&display=swap"><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@free-fonts/zhuque-fangsong@1.0.0/zhuque-fangsong.css">
  <style>
    *{box-sizing:border-box}html,body{margin:0;min-height:100%;background:#f2eee5;color:#30332d}
    body{min-height:100svh;display:grid;grid-template-columns:minmax(0,1.18fr) minmax(360px,.82fr);font-family:"Cormorant Garamond", "FZFSK--GBK1-0", "FZFangSong-Z02", "FZFSK--GB1-0", "方正仿宋_GBK", "方正仿宋_GB2312", "方正仿宋简体", "方正仿宋", "STFangsong", "FangSong", "Zhuque Fangsong", "Songti SC", "Noto Serif SC", serif;background-image:linear-gradient(#f2eee5d9,#f2eee5d9),url('/assets/paper-fiber.webp');background-size:auto,512px}
    .scene{position:relative;overflow:hidden;min-height:100svh;background:url('/assets/tasogare-dusk.webp') center/cover no-repeat;border-right:1px solid #30332d26}
    .scene:after{content:"";position:absolute;inset:0;background:linear-gradient(0deg,#30332d33,transparent 48%),linear-gradient(90deg,#f2eee52e,transparent)}
    .brand{position:absolute;z-index:1;left:clamp(30px,7vw,96px);top:max(72px,calc(env(safe-area-inset-top) + 48px));max-width:560px;text-shadow:0 1px #fff5}
    .eyebrow{font:10px/1.2 "Cormorant Garamond", "FZFSK--GBK1-0", "FZFangSong-Z02", "FZFSK--GB1-0", "方正仿宋_GBK", "方正仿宋_GB2312", "方正仿宋简体", "方正仿宋", "STFangsong", "FangSong", "Zhuque Fangsong", "Songti SC", "Noto Serif SC", serif;letter-spacing:.34em;color:#53564e}
    h1{display:flex;align-items:baseline;gap:22px;margin:14px 0 0;font-size:clamp(54px,7vw,104px);font-weight:500;line-height:.94;letter-spacing:.04em}
    h1 span{font:500 clamp(60px,8vw,118px)/.9 "Cormorant Garamond", "FZFSK--GBK1-0", "FZFangSong-Z02", "FZFSK--GB1-0", "方正仿宋_GBK", "方正仿宋_GB2312", "方正仿宋简体", "方正仿宋", "STFangsong", "FangSong", "Zhuque Fangsong", "Songti SC", "Noto Serif SC", serif;letter-spacing:-.045em}h1 i{font:400 .66em "Cormorant Garamond", "FZFSK--GBK1-0", "FZFangSong-Z02", "FZFSK--GB1-0", "方正仿宋_GBK", "方正仿宋_GB2312", "方正仿宋简体", "方正仿宋", "STFangsong", "FangSong", "Zhuque Fangsong", "Songti SC", "Noto Serif SC", serif;color:#8d887e}
    .brand-rule{width:48px;height:1px;margin:30px 0 18px;background:#30332d}.brand-note{font-size:13px;letter-spacing:.11em;color:#53564e}
    main{display:grid;place-items:center;padding:clamp(28px,6vw,76px);padding-top:max(clamp(28px,6vw,76px),env(safe-area-inset-top));padding-bottom:max(clamp(28px,6vw,76px),env(safe-area-inset-bottom));background:#f2eee5b8}
    .paper{width:min(100%,410px);padding:44px 42px 38px;border:1px solid #30332d1c;background:#f8f4eaf0;box-shadow:0 24px 58px #3c362b1f,0 3px 9px #3c362b12}
    .paper-mark{display:flex;align-items:center;gap:12px;font:9px "Cormorant Garamond", "FZFSK--GBK1-0", "FZFangSong-Z02", "FZFSK--GB1-0", "方正仿宋_GBK", "方正仿宋_GB2312", "方正仿宋简体", "方正仿宋", "STFangsong", "FangSong", "Zhuque Fangsong", "Songti SC", "Noto Serif SC", serif;letter-spacing:.25em;color:#747c60}.paper-mark:before{content:"";width:34px;height:1px;background:#747c60}
    h2{margin:26px 0 8px;font-size:30px;font-weight:500;letter-spacing:.08em}.intro{margin:0;color:#8d887e;font-size:13px;line-height:1.8}
    form{margin-top:34px}label{display:block;margin-bottom:9px;font-size:12px;letter-spacing:.08em;color:#53564e}
    input,button{width:100%;min-height:48px;border-radius:2px;font:14px "Cormorant Garamond", "FZFSK--GBK1-0", "FZFangSong-Z02", "FZFSK--GB1-0", "方正仿宋_GBK", "方正仿宋_GB2312", "方正仿宋简体", "方正仿宋", "STFangsong", "FangSong", "Zhuque Fangsong", "Songti SC", "Noto Serif SC", serif}
    input{padding:0 14px;border:1px solid #30332d42;background:#f8f4ea;color:#30332d;outline:none}input:focus{border-color:#747c60;box-shadow:0 0 0 3px #747c601a}
    button{margin-top:14px;border:0;background:#747c60;color:#f8f4ea;letter-spacing:.14em;cursor:pointer}button:hover{background:#626b50}
    .error{margin:10px 0 -2px;color:#9a6250;font:12px/1.6 "Cormorant Garamond", "FZFSK--GBK1-0", "FZFangSong-Z02", "FZFSK--GB1-0", "方正仿宋_GBK", "方正仿宋_GB2312", "方正仿宋简体", "方正仿宋", "STFangsong", "FangSong", "Zhuque Fangsong", "Songti SC", "Noto Serif SC", serif}
    .foot{display:flex;justify-content:space-between;margin-top:24px;padding-top:17px;border-top:1px solid #30332d16;font:8px "Cormorant Garamond", "FZFSK--GBK1-0", "FZFangSong-Z02", "FZFSK--GB1-0", "方正仿宋_GBK", "方正仿宋_GB2312", "方正仿宋简体", "方正仿宋", "STFangsong", "FangSong", "Zhuque Fangsong", "Songti SC", "Noto Serif SC", serif;letter-spacing:.14em;color:#8d887e}
    @media(max-width:760px){body{display:block}.scene{min-height:39svh;border:0;border-bottom:1px solid #30332d26;background-position:60% 58%}.brand{left:24px;top:max(50px,calc(env(safe-area-inset-top) + 26px))}.eyebrow{font-size:8px}h1{display:block;margin-top:9px;font-size:35px}h1 span{display:block;font-size:58px;margin-bottom:8px}h1 i{display:none}.brand-rule{margin:18px 0 12px}.brand-note{max-width:230px;font-size:10px;line-height:1.7}main{min-height:61svh;padding:26px 18px max(30px,env(safe-area-inset-bottom))}.paper{padding:30px 25px 25px;box-shadow:0 12px 32px #3c362b16}h2{font-size:25px;margin-top:20px}form{margin-top:25px}}
  </style>
</head>
<body>
  <section class="scene" aria-label="黄昏山景">
    <div class="brand"><div class="eyebrow">WABI-SABI EDITORIAL</div><h1><span>Tasogare</span><i>/</i> 黄昏</h1><div class="brand-rule"></div><div class="brand-note">两个人的笔迹，留在同一页暮色里。</div></div>
  </section>
  <main>
    <section class="paper">
      <div class="paper-mark">PRIVATE LIBRARY</div>
      <h2>进入书库</h2>
      <p class="intro">这是一间私人共读室，请用书库密码推开门。</p>
      <form method="post" action="/login">
        <input type="hidden" name="csrf" value="${nonce}">
        <label for="password">书库访问密码</label>
        <input id="password" name="access_key" type="password" required autocomplete="current-password" maxlength="256">
        ${failed ? '<p class="error">密码不正确，请再试一次。</p>' : ''}
        <button type="submit">进入黄昏</button>
      </form>
      <div class="foot"><span>TASOGARE</span><span>誰そ彼</span></div>
    </section>
  </main>
</body>
</html>`;
  const loginHeaders = (res) => res.set({"Cache-Control":"no-store","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net; font-src https://fonts.gstatic.com https://cdn.jsdelivr.net; img-src 'self'; form-action 'self'; frame-ancestors 'none'"});
  function showLogin(res, failed = false) {
    const nonce = randomUUID();
    loginHeaders(res).set("Set-Cookie", `tasogare_login_csrf=${nonce}; Path=/login; Max-Age=600; HttpOnly; Secure; SameSite=Strict`);
    return res.status(failed ? 401 : 200).type("html").send(loginPage(nonce, failed));
  }
  app.get("/login", (_req,res) => showLogin(res));
  app.post("/login", express.urlencoded({extended:false,limit:"4kb"}), (req,res) => {
    loginHeaders(res);
    const origin = req.headers.origin;
    const expectedOrigin = new URL(process.env.PUBLIC_BASE_URL).origin;
    const nonce = (req.headers.cookie || "").split(";").map(x=>x.trim()).find(x=>x.startsWith("tasogare_login_csrf="))?.slice("tasogare_login_csrf=".length);
    if ((origin && origin !== "null" && origin !== expectedOrigin) || !nonce || typeof req.body?.csrf !== "string" || !safeEqual(req.body.csrf, nonce)) return showLogin(res, true);
    if (typeof req.body?.access_key !== "string" || !safeEqual(req.body.access_key, AUTH_KEY)) return showLogin(res, true);
    res.set("Set-Cookie", `tasogare_auth=${AUTH_COOKIE}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax`);
    return res.redirect(303,"/");
  });
  app.use((req, res, next) => {
    if (req.path === "/health" || req.path.startsWith("/assets/") || req.path.startsWith("/mcp") ||
        req.path.startsWith("/.well-known") ||
        req.path === "/authorize" || req.path === "/token" || req.path === "/register") {
      return next();
    }
    if (req.path === "/api/internal/moments-event") {
      const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
      if (MOMENTS_EVENT_TOKEN && safeEqual(token, MOMENTS_EVENT_TOKEN)) return next();
      return res.status(401).json({ error: "unauthorized" });
    }
    // 服务间通道：backend 轮询 /api/reading-status 带 Bearer <AUTH_KEY>（同 .env 值）
    const auth = req.headers.authorization || "";
    if (auth.startsWith("Bearer ") && safeEqual(auth.slice(7), AUTH_KEY)) return next();
    const cookies = {};
    for (const part of (req.headers.cookie || "").split(";")) {
      const i = part.indexOf("=");
      if (i > 0) cookies[part.slice(0, i).trim()] = part.slice(i + 1).trim();
    }
    if (cookies.tasogare_auth && safeEqual(cookies.tasogare_auth, AUTH_COOKIE)) return next();
    if (typeof req.query.key === "string" && safeEqual(req.query.key, AUTH_KEY)) {
      res.set("Set-Cookie",
        `tasogare_auth=${AUTH_COOKIE}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax`);
      return res.redirect(303, req.path);
    }
    if (req.method === "GET" && !req.path.startsWith("/api/") && req.accepts("html")) return res.redirect(303, "/login");
    return res.status(401).json({ error: "unauthorized" });
  });
}

function makeBook(id, title, filename, paragraphs, author = null) {
  const pages = computePages(paragraphs);
  return {
    id, title, author: author || undefined, filename, mode: "reflow", created_at: new Date().toISOString(),
    paragraphs, pages, annotations: [],
    progress: { page: 1, updated_at: new Date().toISOString() },
  };
}

function makeFidelityBook(id, title, filename, pageTexts, author = null) {
  return {
    id, title, author: author || undefined, filename, mode: "fidelity", created_at: new Date().toISOString(),
    paragraphs: [],
    page_texts: pageTexts,
    page_count: pageTexts.length,
    pages: Array.from({ length: pageTexts.length }, (_, i) => i + 1),
    pdf_path: `pdfs/${id}.pdf`,
    words_path: `words/${id}.json`,
    annotations: [],
    progress: { page: 1, updated_at: new Date().toISOString() },
  };
}

// --- REST API for frontend ---

app.post("/api/upload-book", upload.single("file"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: "No file uploaded" });
    const { originalname, path: tmpPath } = req.file;
    const id = randomUUID().slice(0, 8);
    const ext = originalname.split(".").pop().toLowerCase();
    const mode = req.body.mode || "reflow";
    if (!["reflow", "fidelity"].includes(mode)) {
      try { unlinkSync(tmpPath); } catch {}
      return res.status(400).json({ error: "Invalid mode. Use reflow or fidelity" });
    }

    // Rename uploaded file to a safe UUID-based name to prevent path injection
    const safeName = randomUUID() + '.' + ext;
    const safePath = join(UPLOAD_DIR, safeName);
    renameSync(tmpPath, safePath);

    if (ext === "txt") {
      if (mode === "fidelity") {
        try { unlinkSync(safePath); } catch {}
        return res.status(400).json({ error: "fidelity mode is only supported for PDF files" });
      }
      const rawBuf = readFileSync(safePath);
      let text = rawBuf.toString("utf-8");
      if (text.includes("�")) { text = iconv.decode(rawBuf, "gbk"); }
      let parts = text.split(/\n\s*\n/).map(p => p.trim()).filter(p => p.length > 5);
      if (parts.length < 10) {
        parts = text.split(/\n/).map(p => p.trim()).filter(p => p.length > 5);
      }
      const paragraphs = parts.map((p, i) => ({ id: i + 1, text: p }));
      const title = originalname.replace(/\.txt$/i, "");
      const book = makeBook(id, title, originalname, paragraphs);
      saveBook(book);
      try { unlinkSync(safePath); } catch {}
      return res.json({ ok: true, id, title, paragraph_count: paragraphs.length, page_count: book.pages.length });
    }

    if (ext === "pdf") {
      if (mode === "fidelity") {
        try {
          const result = execFileSync('python3', [EXTRACT_FIDELITY, safePath], {
            encoding: "utf-8", timeout: 180000, maxBuffer: 300 * 1024 * 1024,
          });
          const parsed = JSON.parse(result);
          if (parsed.error) { try { unlinkSync(safePath); } catch {} return res.status(500).json({ error: parsed.error }); }
          const title = parsed.title || originalname.replace(/\.pdf$/i, "");
          const pageTexts = (parsed.pages || []).map(p => String(p.text || ""));
          const book = makeFidelityBook(id, title, originalname, pageTexts, parsed.author);
          const wordsPayload = {
            book_id: id,
            page_count: pageTexts.length,
            pages: (parsed.pages || []).map(p => ({ n: p.n, words: p.words || [] })),
          };
          const dstPdf = pdfPath(id);
          const dstWords = wordsPath(id);
          persistence.write(dstWords, JSON.stringify(wordsPayload), "utf-8");
          rememberWords(id, wordsPayload);
          persistence.move(safePath, dstPdf);
          saveBook(book);
          return res.json({ ok: true, id, title, mode: "fidelity", paragraph_count: 0, page_count: pageTexts.length });
        } catch (e) {
          try { unlinkSync(safePath); } catch {}
          try { persistence.remove(pdfPath(id)); } catch {}
          try { persistence.remove(wordsPath(id)); } catch {}
          wordsCache.delete(id);
          return res.status(500).json({ error: `PDF fidelity extraction failed: ${e.message}` });
        }
      }
      try {
        const result = execFileSync('python3', [EXTRACT_SCRIPT, safePath], {
          encoding: "utf-8", timeout: 120000, maxBuffer: 100 * 1024 * 1024,
        });
        const parsed = JSON.parse(result);
        if (parsed.error) { try { unlinkSync(safePath); } catch {} return res.status(500).json({ error: parsed.error }); }
        const title = parsed.title || originalname.replace(/\.pdf$/i, "");
        const book = makeBook(id, title, originalname, parsed.paragraphs, parsed.author);
        if (parsed.toc && parsed.toc.length > 0) book.toc = parsed.toc;
        saveBook(book);
        try { unlinkSync(safePath); } catch {}
        return res.json({ ok: true, id, title, paragraph_count: book.paragraphs.length, page_count: book.pages.length, toc_count: (book.toc || []).length });
      } catch (e) {
        try { unlinkSync(safePath); } catch {}
        return res.status(500).json({ error: `PDF extraction failed: ${e.message}` });
      }
    }

    if (ext === "epub") {
      if (mode === "fidelity") {
        try { unlinkSync(safePath); } catch {}
        return res.status(400).json({ error: "fidelity mode is only supported for PDF files" });
      }
      try {
        const result = execFileSync('python3', [EXTRACT_EPUB, safePath], {
          encoding: "utf-8", timeout: 120000, maxBuffer: 100 * 1024 * 1024,
        });
        const parsed = JSON.parse(result);
        if (parsed.error) { try { unlinkSync(safePath); } catch {} return res.status(500).json({ error: parsed.error }); }
        const title = parsed.title || originalname.replace(/\.epub$/i, "");
        const book = makeBook(id, title, originalname, parsed.paragraphs, parsed.author);
        if (parsed.toc && parsed.toc.length > 0) book.toc = parsed.toc;
        saveBook(book);
        try { unlinkSync(safePath); } catch {}
        return res.json({ ok: true, id, title, paragraph_count: book.paragraphs.length, page_count: book.pages.length, toc_count: (book.toc || []).length });
      } catch (e) {
        try { unlinkSync(safePath); } catch {}
        return res.status(500).json({ error: `EPUB extraction failed: ${e.message}` });
      }
    }

    try { unlinkSync(safePath); } catch {}
    return res.status(400).json({ error: "Unsupported file type. Use .pdf, .epub or .txt" });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.use(express.json({ limit: "10mb" }));

app.post("/api/internal/moments-event", (req, res) => {
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!MOMENTS_EVENT_TOKEN || !safeEqual(token, MOMENTS_EVENT_TOKEN)) {
    return res.status(401).json({ error: "unauthorized" });
  }
  const kind = req.body?.kind;
  const momentId = req.body?.moment_id;
  const commentId = req.body?.comment_id;
  const content = String(req.body?.content || "").slice(0, 1200);
  const createdAt = req.body?.created_at;
  if (!["moment.created", "moment.comment.created"].includes(kind) ||
      typeof momentId !== "string" || !/^[a-f0-9-]{36}$/i.test(momentId) ||
      (kind === "moment.comment.created" && (typeof commentId !== "string" || !/^[a-f0-9-]{36}$/i.test(commentId))) ||
      typeof createdAt !== "string") {
    return res.status(400).json({ error: "invalid event" });
  }
  const data = {
    kind,
    moment_id: momentId,
    ...(commentId ? { comment_id: commentId } : {}),
    content,
    created_at: createdAt,
  };
  pushEvent({
    type: "vocab",
    author: "音音",
    book_id: "private-moments",
    book_title: "朋友圈",
    annotation_id: commentId || momentId,
    word: kind,
    text: JSON.stringify(data),
  });
  return res.json({ ok: true });
});

app.get("/api/books", (req, res) => {
  res.json(listBooks());
});

app.get("/api/books/:id", (req, res) => {
  const book = loadBook(req.params.id);
  if (!book) return res.status(404).json({ error: "Not found" });
  ensurePages(book);
  const bookmarks = ensureBookmarks(book);
  const totalPages = getTotalPages(book);
  res.json({
    id: book.id, title: book.title, author: book.author || null, filename: book.filename, mode: bookMode(book),
    paragraph_count: book.paragraphs?.length || 0,
    page_count: totalPages,
    annotation_count: (book.annotations || []).length,
    has_bookmark: bookmarks.length > 0,
    bookmark_count: bookmarks.length,
    progress: book.progress,
    ...readingSummary(book),
    created_at: book.created_at,
  });
});

app.get("/api/books/:id/pages/:page", (req, res) => {
  const book = loadBook(req.params.id);
  if (!book) return res.status(404).json({ error: "Not found" });
  ensurePages(book);
  const page = parsePositiveInt(req.params.page);
  const totalPages = getTotalPages(book);
  if (!page || page > totalPages) return res.status(400).json({ error: `Invalid page. Total: ${totalPages}` });
  res.json(getPage(book, page));
});

app.get("/api/books/:id/pdf", (req, res) => {
  const book = loadBook(req.params.id);
  if (!book) return res.status(404).json({ error: "Not found" });
  if (!isFidelityBook(book)) return res.status(400).json({ error: "Book is not in fidelity mode" });
  const p = pdfPath(book.id);
  if (!existsSync(p)) return res.status(404).json({ error: "PDF not found" });
  res.sendFile(p);
});

app.get("/api/books/:id/pdf-pages/:n", (req, res) => {
  const book = loadBook(req.params.id);
  if (!book) return res.status(404).json({ error: "Not found" });
  if (!isFidelityBook(book)) return res.status(400).json({ error: "Book is not in fidelity mode" });
  const n = parsePositiveInt(req.params.n);
  const total = getTotalPages(book);
  if (!n || n > total) return res.status(400).json({ error: `Invalid page. Total: ${total}` });
  res.json({ n, text: getFidelityPageText(book, n), words: getFidelityWords(book, n) });
});

app.get("/api/books/:id/page-for/:paraId", (req, res) => {
  const book = loadBook(req.params.id);
  if (!book) return res.status(404).json({ error: "Not found" });
  const paraId = parseInt(req.params.paraId);
  const page = getPageForParagraph(book, paraId);
  res.json({ page });
});



app.get('/api/books/:id/search', (req, res) => {
  const book = loadBook(req.params.id);
  if (!book) return res.status(404).json({ error: 'Not found' });
  const q = (req.query.q || '').toLowerCase().trim();
  if (!q || q.length < 2) return res.json([]);
  const results = [];
  if (isFidelityBook(book)) {
    const total = getTotalPages(book);
    for (let i = 1; i <= total; i++) {
      const text = getFidelityPageText(book, i);
      const idx = text.toLowerCase().indexOf(q);
      if (idx !== -1) {
        const start = Math.max(0, idx - 30);
        const end = Math.min(text.length, idx + q.length + 50);
        const snippet = (start > 0 ? '...' : '') + text.slice(start, end) + (end < text.length ? '...' : '');
        results.push({ pdf_page: i, page: i, snippet });
        if (results.length >= 50) break;
      }
    }
    return res.json(results);
  }
  for (const p of book.paragraphs || []) {
    const idx = p.text.toLowerCase().indexOf(q);
    if (idx !== -1) {
      const start = Math.max(0, idx - 30);
      const end = Math.min(p.text.length, idx + q.length + 50);
      const snippet = (start > 0 ? '...' : '') + p.text.slice(start, end) + (end < p.text.length ? '...' : '');
      results.push({ paragraph_id: p.id, snippet });
      if (results.length >= 50) break;
    }
  }
  res.json(results);
});

app.get('/api/books/:id/toc', (req, res) => {
  const book = loadBook(req.params.id);
  if (!book) return res.status(404).json({ error: 'Not found' });
  res.json(book.toc || []);
});

app.get("/api/books/:id/annotations", (req, res) => {
  const book = loadBook(req.params.id);
  if (!book) return res.status(404).json({ error: "Not found" });
  let annots = book.annotations || [];
  if (req.query.author) annots = annots.filter(a => a.author === req.query.author);
  if (req.query.has_dialog === "true") {
    const anchors = new Set();
    annots.forEach(a => { if (a.reply_to) anchors.add(annotationAnchorKey(a)); });
    annots = annots.filter(a => anchors.has(annotationAnchorKey(a)));
  }
  if (req.query.with_pages === "1") {
    // Derive page positions without changing stored annotations or the default API shape.
    ensurePages(book);
    const pagesByParagraph = new Map();
    if (!isFidelityBook(book)) {
      book.pages.forEach((ids, index) => ids.forEach(id => pagesByParagraph.set(id, index + 1)));
    }
    return res.json(annots.map(a => ({
      ...a,
      reading_page: isFidelityBook(book) ? a.pdf_page : (pagesByParagraph.get(a.paragraph_id) || null)
    })));
  }
  res.json(annots);
});

app.post("/api/books/:id/annotations", async (req, res) => {
  try {
    const result = await withFileLock(bookPath(req.params.id), async () => {
      const book = loadBook(req.params.id);
      if (!book) return { status: 404, body: { error: "Not found" } };
      const { paragraph_id, type, text, highlight_id, reply_to } = req.body;
      if (!book.annotations) book.annotations = [];
      let annot;
      let pushPayload;
      if (isFidelityBook(book)) {
        const pdfPage = parsePositiveInt(req.body.pdf_page);
        const quote = String(req.body.quote || "");
        const annotType = type || "highlight";
        const total = getTotalPages(book);
        if (!pdfPage || pdfPage > total) return { status: 400, body: { error: `Invalid pdf_page. Total: ${total}` } };
        if (annotType === "highlight" && !quote.trim()) return { status: 400, body: { error: "Missing quote" } };
        annot = {
          id: randomUUID().slice(0, 8),
          anchor_mode: "fidelity",
          pdf_page: pdfPage,
          quote,
          page_note: annotType === "note" && !quote.trim(),
          prefix: req.body.prefix || "",
          suffix: req.body.suffix || "",
          position: Number.isInteger(req.body.position) ? req.body.position : null,
          rects: Array.isArray(req.body.rects) ? req.body.rects : [],
          type: annotType,
          text: text || (type === "note" ? "" : quote),
          author: req.body.author || "音音",
          reply_to: reply_to || null,
          highlight_id: highlight_id || null,
          created_at: new Date().toISOString(),
        };
        pushPayload = {
          type: annot.type, author: annot.author, book_id: book.id, book_title: book.title,
          pdf_page: pdfPage, text: annot.text || annot.quote || "",
          paragraph_text: getFidelityPageText(book, pdfPage).slice(0, 200),
        };
      } else {
        const paraId = Number(paragraph_id);
        const para = (book.paragraphs || []).find(p => p.id === paraId);
        if (!Number.isInteger(paraId) || !para) return { status: 400, body: { error: "Missing or invalid paragraph_id" } };
        annot = {
          id: randomUUID().slice(0, 8),
          anchor_mode: "reflow",
          paragraph_id: paraId,
          type: type || "highlight",
          text: text || "",
          author: req.body.author || "音音",
          reply_to: reply_to || null,
          highlight_id: highlight_id || null,
          created_at: new Date().toISOString(),
        };
        pushPayload = {
          type: annot.type, author: annot.author, book_id: book.id, book_title: book.title,
          paragraph_id: paraId, text: annot.text || "",
          paragraph_text: para?.text || "",
        };
      }
      book.annotations.push(annot);
      saveBook(book);
      pushEvent({ ...pushPayload, annotation_id: annot.id, ...(annot.quote ? {quote: annot.quote} : {}) });
      return { status: 200, body: annot };
    });
    res.status(result.status).json(result.body);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post("/api/books/:id/bell", (req, res) => {
  const book = loadBook(req.params.id);
  if (!book) return res.status(404).json({ error: "Not found" });
  const { annotation_id } = req.body || {};
  if (!annotation_id) return res.status(400).json({ error: "Missing annotation_id" });
  const annotation = (book.annotations || []).find(a => a.id === annotation_id);
  if (!annotation) return res.status(404).json({ error: "Annotation not found" });

  const payload = {
    type: "bell",
    annotation_id: annotation.id,
    author: "音音",
    book_id: book.id,
    book_title: book.title,
    text: `${annotation.author}的${annotation.type === "highlight" ? "划线" : "批注"}「${(annotation.quote || annotation.text || "").slice(0, 150)}」`,
  };
  if (annotationMode(annotation) === "fidelity") payload.pdf_page = annotation.pdf_page;
  else payload.paragraph_id = annotation.paragraph_id;

  pushEvent(payload);
  return res.json({ ok: true });
});

app.post("/api/books/:id/reading-ping", async (req, res) => {
  try {
    const result = await withFileLock(bookPath(req.params.id), async () => {
      const book = loadBook(req.params.id);
      if (!book) return { status: 404, body: { error: "Not found" } };
      const secs = Math.min(300, Math.max(0, parseInt(req.body.seconds) || 60));
      if (!book.reading_log) book.reading_log = {};
      const day = todayJST();
      if (!book.first_read_date) book.first_read_date = readingSummary(book).first_read_date || day;
      book.reading_log[day] = (book.reading_log[day] || 0) + secs;
      book.last_active_at = new Date().toISOString();
      saveBook(book);
      return { status: 200, body: { ok: true, today_seconds: book.reading_log[day] } };
    });
    res.status(result.status).json(result.body);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get("/api/reading-status", (req, res) => {
  res.json(readingStatus());
});

app.put("/api/books/:id/progress", async (req, res) => {
  try {
    const result = await withFileLock(bookPath(req.params.id), async () => {
      const book = loadBook(req.params.id);
      if (!book) return { status: 404, body: { error: "Not found" } };
      if (!book.first_read_date) book.first_read_date = readingSummary(book).first_read_date || todayJST();
      book.progress = { page: req.body.page || 0, updated_at: new Date().toISOString() };
      saveBook(book);
      return { status: 200, body: book.progress };
    });
    res.status(result.status).json(result.body);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post("/api/books/:id/bookmarks", async (req, res) => {
  try {
    const result = await withFileLock(bookPath(req.params.id), async () => {
      const book = loadBook(req.params.id);
      if (!book) return { status: 404, body: { error: "Not found" } };
      const bookmarks = ensureBookmarks(book);
      let anchor;
      if (isFidelityBook(book)) {
        const rawPdfPage = req.body.pdf_page;
        const pdf_page = (typeof rawPdfPage === "number" || typeof rawPdfPage === "string")
          ? Number(rawPdfPage)
          : NaN;
        const pageCount = getFidelityPageCount(book);
        if (!Number.isInteger(pdf_page) || pdf_page < 1 || pdf_page > pageCount) {
          return { status: 400, body: { error: `pdf_page must be an integer between 1 and ${pageCount}` } };
        }
        anchor = { pdf_page };
      } else {
        const paragraph_id = Number(req.body.paragraph_id);
        const para = (book.paragraphs || []).find(p => p.id === paragraph_id);
        if (!Number.isInteger(paragraph_id) || !para) {
          return { status: 400, body: { error: "paragraph_id must reference an existing paragraph" } };
        }
        anchor = { paragraph_id };
      }

      const value = isFidelityBook(book) ? anchor.pdf_page : anchor.paragraph_id;
      const existingIndex = bookmarks.findIndex(b => bookmarkAnchorValue(book, b) === value);
      if (existingIndex >= 0) {
        const [removed] = bookmarks.splice(existingIndex, 1);
        const latest = bookmarks[bookmarks.length - 1] || null;
        book.bookmark = latest ? bookmarkAnchorValue(book, latest) : null;
        saveBook(book);
        return { status: 200, body: { action: "removed", bookmark: removed, bookmarks } };
      }

      const bookmark = createBookmark(book, anchor);
      bookmarks.push(bookmark);
      book.bookmark = value;
      saveBook(book);
      return { status: 200, body: { action: "set", bookmark, bookmarks } };
    });
    res.status(result.status).json(result.body);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get("/api/books/:id/bookmarks", (req, res) => {
  const book = loadBook(req.params.id);
  if (!book) return res.status(404).json({ error: "Not found" });
  const bookmarks = ensureBookmarks(book);
  const latest = bookmarks[bookmarks.length - 1] || null;
  res.json({
    bookmarks,
    bookmark: latest ? bookmarkAnchorValue(book, latest) : null,
    page: latest?.page || null,
  });
});

app.delete("/api/books/:id/bookmarks/:bookmarkId", async (req, res) => {
  try {
    const result = await withFileLock(bookPath(req.params.id), async () => {
      const book = loadBook(req.params.id);
      if (!book) return { status: 404, body: { error: "Not found" } };
      const bookmarks = ensureBookmarks(book);
      const index = bookmarks.findIndex(b => b.id === req.params.bookmarkId);
      if (index < 0) return { status: 404, body: { error: "Bookmark not found" } };
      const [removed] = bookmarks.splice(index, 1);
      const latest = bookmarks[bookmarks.length - 1] || null;
      book.bookmark = latest ? bookmarkAnchorValue(book, latest) : null;
      saveBook(book);
      return { status: 200, body: { ok: true, bookmark: removed, bookmarks } };
    });
    res.status(result.status).json(result.body);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete("/api/books/:id/annotations/:annotId", async (req, res) => {
  try {
    const result = await withFileLock(bookPath(req.params.id), async () => {
      const book = loadBook(req.params.id);
      if (!book) return { status: 404, body: { error: "Not found" } };
      const idx = (book.annotations || []).findIndex(a => a.id === req.params.annotId);
      if (idx < 0) return { status: 404, body: { error: "Annotation not found" } };
      const annot = book.annotations[idx];
      const deleted = [annot.id];
      if (annot.type === "highlight") {
        book.annotations = book.annotations.filter(a => {
          if (a.highlight_id === annot.id) { deleted.push(a.id); return false; }
          return true;
        });
      } else if (annot.type === "note" && annot.highlight_id) {
        const hlId = annot.highlight_id;
        book.annotations = book.annotations.filter(a => {
          if (a.id === hlId) { deleted.push(a.id); return false; }
          if (a.id !== annot.id && a.highlight_id === hlId) { deleted.push(a.id); return false; }
          return true;
        });
      }
      const newIdx = book.annotations.findIndex(a => a.id === req.params.annotId);
      if (newIdx >= 0) book.annotations.splice(newIdx, 1);
      saveBook(book);
      return { status: 200, body: { ok: true, deleted } };
    });
    res.status(result.status).json(result.body);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put("/api/books/:id/annotations/:annotId", async (req, res) => {
  try {
    const result = await withFileLock(bookPath(req.params.id), async () => {
      const book = loadBook(req.params.id);
      if (!book) return { status: 404, body: { error: "Not found" } };
      const annot = (book.annotations || []).find(a => a.id === req.params.annotId);
      if (!annot) return { status: 404, body: { error: "Annotation not found" } };
      if (annot.type !== "note" || annot.author === "克先生") {
        return { status: 403, body: { error: "Only reader notes can be edited" } };
      }
      const text = String(req.body?.text || "").trim();
      if (!text) return { status: 400, body: { error: "Missing text" } };
      annot.text = text;
      annot.updated_at = new Date().toISOString();
      saveBook(book);
      return { status: 200, body: annot };
    });
    res.status(result.status).json(result.body);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// --- Vocab ---
app.get("/api/books/:id/vocab", (req, res) => {
  const book = loadBook(req.params.id);
  if (!book) return res.status(404).json({ error: "Not found" });
  res.json(book.vocab || []);
});

app.post("/api/books/:id/vocab", async (req, res) => {
  try {
    const result = await withFileLock(bookPath(req.params.id), async () => {
      const book = loadBook(req.params.id);
      if (!book) return { status: 404, body: { error: "Not found" } };
      const { word, paragraph_id, note } = req.body;
      if (!word) return { status: 400, body: { error: "Missing word" } };
      if (!book.vocab) book.vocab = [];
      // fidelity 书的生词锚是 PDF 页；与 paragraph_id 各自独立存在，不复用字段
      const pdfPage = parsePositiveInt(req.body.pdf_page);
      const exists = book.vocab.find(v => v.word.toLowerCase() === word.toLowerCase()
        && v.paragraph_id === (paragraph_id || null) && (v.pdf_page || null) === pdfPage);
      if (exists) return { status: 200, body: exists };
      const entry = {
        id: randomUUID().slice(0, 8),
        word: word.trim(),
        paragraph_id: paragraph_id || null,
        pdf_page: pdfPage,
        note: note || "",
        created_at: new Date().toISOString(),
      };
      book.vocab.push(entry);
      saveBook(book);
      pushEvent({ type: "vocab", author: "音音", book_id: book.id, book_title: book.title, word: entry.word, annotation_id: entry.id });
      return { status: 200, body: entry };
    });
    res.status(result.status).json(result.body);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put("/api/books/:id/vocab/:vocabId", async (req, res) => {
  try {
    const result = await withFileLock(bookPath(req.params.id), async () => {
      const book = loadBook(req.params.id);
      if (!book) return { status: 404, body: { error: "Not found" } };
      const entry = (book.vocab || []).find(v => v.id === req.params.vocabId);
      if (!entry) return { status: 404, body: { error: "Vocab entry not found" } };
      if (req.body.note !== undefined) entry.note = req.body.note;
      if (req.body.word !== undefined) entry.word = req.body.word.trim();
      saveBook(book);
      return { status: 200, body: entry };
    });
    res.status(result.status).json(result.body);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete("/api/books/:id/vocab/:vocabId", async (req, res) => {
  try {
    const result = await withFileLock(bookPath(req.params.id), async () => {
      const book = loadBook(req.params.id);
      if (!book) return { status: 404, body: { error: "Not found" } };
      const idx = (book.vocab || []).findIndex(v => v.id === req.params.vocabId);
      if (idx < 0) return { status: 404, body: { error: "Vocab entry not found" } };
      book.vocab.splice(idx, 1);
      saveBook(book);
      return { status: 200, body: { ok: true } };
    });
    res.status(result.status).json(result.body);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put("/api/books/:id/title", async (req, res) => {
  try {
    const result = await withFileLock(bookPath(req.params.id), async () => {
      const book = loadBook(req.params.id);
      if (!book) return { status: 404, body: { error: "Not found" } };
      book.title = req.body.title || book.title;
      saveBook(book);
      return { status: 200, body: { ok: true, title: book.title } };
    });
    res.status(result.status).json(result.body);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete("/api/books/:id", async (req, res) => {
  try {
    const result = await withFileLock(bookPath(req.params.id), async () => {
      const p = bookPath(req.params.id);
      if (!existsSync(p)) return { status: 404, body: { error: "Not found" } };
      const book = loadBook(req.params.id);
      persistence.remove(p);
      if (book && isFidelityBook(book)) {
        try { persistence.remove(pdfPath(book.id)); } catch {}
        try { persistence.remove(wordsPath(book.id)); } catch {}
        wordsCache.delete(book.id);
      }
      return { status: 200, body: { ok: true } };
    });
    res.status(result.status).json(result.body);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// --- Re-index endpoint (one-time migration) ---
app.post("/api/reindex", (req, res) => {
  const files = readdirSync(DATA_DIR).filter(f => f.endsWith(".json"));
  let count = 0;
  for (const f of files) {
    try {
      const book = JSON.parse(readFileSync(`${DATA_DIR}/${f}`, "utf-8"));
      if (isFidelityBook(book)) {
        ensurePages(book);
        count++;
        continue;
      }
      if (!book.id || !book.paragraphs) continue;
      book.pages = computePages(book.paragraphs);
      saveBook(book);
      count++;
    } catch {}
  }
  res.json({ ok: true, reindexed: count });
});

// --- OAuth Resource Metadata & Bearer Token Auth ---
function externalBaseUrl(req) {
  if (process.env.PUBLIC_BASE_URL) return new URL(process.env.PUBLIC_BASE_URL).origin;
  const proto = req.headers["x-forwarded-proto"] || "https";
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  return `${proto}://${host}`;
}

function mcpResourceMetadata(req) {
  const baseUrl = externalBaseUrl(req);
  return {
    resource: `${baseUrl}/mcp`,
    resource_name: "Tasogare",
    bearer_methods_supported: ["header"],
    scopes_supported: [],
    authorization_servers: [externalBaseUrl(req)],
  };
}

function mcpAuthorized(req) {
  if (!MCP_AUTH_TOKEN) return true;
  const auth = req.headers.authorization;
  return auth === `Bearer ${MCP_AUTH_TOKEN}`;
}

app.get("/.well-known/oauth-protected-resource", (req, res) => {
  res.json(mcpResourceMetadata(req));
});
app.get("/.well-known/oauth-protected-resource/mcp", (req, res) => {
  res.json(mcpResourceMetadata(req));
});


// --- OAuth 2.1 Minimal Flow ---
const pendingCodes = new Map();
const clients = new Map();
function safeRedirect(raw) { try { const u=new URL(raw); return u.protocol==="https:"&&!u.username&&!u.password&&!u.hash; } catch {return false;} }
function esc(s) {return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);}
app.get("/.well-known/oauth-authorization-server", (req, res) => {
 const baseUrl=externalBaseUrl(req);res.json({issuer:baseUrl,authorization_endpoint:baseUrl+"/authorize",token_endpoint:baseUrl+"/token",registration_endpoint:baseUrl+"/register",response_types_supported:["code"],grant_types_supported:["authorization_code"],code_challenge_methods_supported:["S256"],token_endpoint_auth_methods_supported:["none"]});
});
app.post("/register", (req,res)=>{
 const uris=req.body?.redirect_uris;if(!Array.isArray(uris)||!uris.length||uris.length>10||!uris.every(safeRedirect)||clients.size>=500)return res.status(400).json({error:"invalid_redirect_uri"});
 const client_id=randomUUID();clients.set(client_id,uris);res.status(201).json({client_id,redirect_uris:uris,token_endpoint_auth_method:"none",grant_types:["authorization_code"],response_types:["code"]});
});
function validAuth(p){return p.response_type==="code"&&typeof p.client_id==="string"&&clients.get(p.client_id)?.includes(p.redirect_uri)&&p.code_challenge_method==="S256"&&typeof p.code_challenge==="string"&&/^[A-Za-z0-9_-]{43}$/.test(p.code_challenge);}
const authFields=["response_type","client_id","redirect_uri","code_challenge","code_challenge_method","state"];
app.get("/authorize",(req,res)=>{
 if(!validAuth(req.query))return res.status(400).send("Invalid authorization request");
 // A form POST redirects to the registered OAuth callback. Chromium can apply
 // form-action to redirect targets as well as to the original form submission.
 const callbackOrigin = new URL(req.query.redirect_uri).origin;
 if (!/^https:\/\/[a-zA-Z0-9.-]+(?::[0-9]+)?$/.test(callbackOrigin)) return res.status(400).send("Invalid callback origin");
 res.set({"Cache-Control":"no-store","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net; font-src https://fonts.gstatic.com https://cdn.jsdelivr.net; img-src 'self'; form-action 'self' "+callbackOrigin+"; frame-ancestors 'none'","Referrer-Policy":"no-referrer"});
 res.type("html").send(`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#f2eee5"><title>黄昏 · 授权共读</title><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,500&display=swap"><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@free-fonts/zhuque-fangsong@1.0.0/zhuque-fangsong.css"><style>
 *{box-sizing:border-box}body{margin:0;min-height:100svh;display:grid;place-items:center;padding:24px;background:#f2eee5 url('/assets/tasogare-dusk.webp') center/cover no-repeat;color:#30332d;font-family:"Cormorant Garamond", "FZFSK--GBK1-0", "FZFangSong-Z02", "FZFSK--GB1-0", "方正仿宋_GBK", "方正仿宋_GB2312", "方正仿宋简体", "方正仿宋", "STFangsong", "FangSong", "Zhuque Fangsong", "Songti SC", "Noto Serif SC", serif}body:before{content:"";position:fixed;inset:0;background:#f2eee5b8}main{position:relative;width:min(100%,430px);padding:40px;border:1px solid #30332d24;background:#f8f4eaf2;box-shadow:0 24px 58px #3c362b2e}.eyebrow{font:9px "Cormorant Garamond", "FZFSK--GBK1-0", "FZFangSong-Z02", "FZFSK--GB1-0", "方正仿宋_GBK", "方正仿宋_GB2312", "方正仿宋简体", "方正仿宋", "STFangsong", "FangSong", "Zhuque Fangsong", "Songti SC", "Noto Serif SC", serif;letter-spacing:.28em;color:#747c60}h1{margin:22px 0 10px;font-size:28px;font-weight:500;letter-spacing:.06em}p{margin:0;color:#6f7069;font:13px/1.8 "Cormorant Garamond", "FZFSK--GBK1-0", "FZFangSong-Z02", "FZFSK--GB1-0", "方正仿宋_GBK", "方正仿宋_GB2312", "方正仿宋简体", "方正仿宋", "STFangsong", "FangSong", "Zhuque Fangsong", "Songti SC", "Noto Serif SC", serif}form{margin-top:30px}label{font-size:12px;letter-spacing:.08em}input,button{width:100%;min-height:48px;margin-top:10px;border-radius:2px;font:14px "Cormorant Garamond", "FZFSK--GBK1-0", "FZFangSong-Z02", "FZFSK--GB1-0", "方正仿宋_GBK", "方正仿宋_GB2312", "方正仿宋简体", "方正仿宋", "STFangsong", "FangSong", "Zhuque Fangsong", "Songti SC", "Noto Serif SC", serif}input{padding:0 14px;border:1px solid #30332d42;background:#f8f4ea;outline:0}input:focus{border-color:#747c60;box-shadow:0 0 0 3px #747c601a}button{border:0;background:#747c60;color:#f8f4ea;letter-spacing:.12em;cursor:pointer}.privacy{margin-top:20px;padding-top:16px;border-top:1px solid #30332d17;font-size:10px;color:#8d887e}@media(max-width:520px){main{padding:30px 24px}}
 </style></head><body><main><div class="eyebrow">TASOGARE · OAUTH</div><h1>授权访问私人书库</h1><p>此连接可读取书籍、阅读进度与共读批注。请输入书库访问密码确认。</p><form method="post" action="/authorize">${authFields.map(k=>'<input type="hidden" name="'+k+'" value="'+esc(req.query[k])+'">').join("")}<label>书库访问密码<input name="access_key" type="password" required autocomplete="current-password"></label><button>确认授权</button></form><div class="privacy">密码只用于本次授权确认，不会写入页面或返回给客户端。</div></main></body></html>`);
});
app.post("/authorize",express.urlencoded({extended:false}), (req,res)=>{
 res.set("Cache-Control","no-store");
 if(!AUTH_KEY||!MCP_AUTH_TOKEN||!safeEqual(req.body?.access_key||"",AUTH_KEY)){console.warn("[oauth] authorization denied");return res.status(403).type("html").send('<meta charset="utf-8"><p>书库密码不正确，请返回授权页面重试。</p>');}
 if(!validAuth(req.body)){console.warn("[oauth] invalid authorization request");return res.status(400).type("html").send('<meta charset="utf-8"><p>授权请求已失效，请在 ChatGPT 中重新连接黄昏。</p>');}
 console.log("[oauth] authorization approved; redirecting to registered callback");
 const code=randomUUID();const {client_id,redirect_uri,code_challenge,state}=req.body;pendingCodes.set(code,{client_id,redirect_uri,code_challenge});setTimeout(()=>pendingCodes.delete(code),300000).unref();
 const u=new URL(redirect_uri);u.searchParams.set("code",code);if(state)u.searchParams.set("state",state);res.redirect(303,u.href);
});
app.post("/token",express.urlencoded({extended:false}),(req,res)=>{
 const {grant_type,code,code_verifier,client_id,redirect_uri}=req.body;const pending=pendingCodes.get(code);
 if(grant_type!=="authorization_code"||!pending||pending.client_id!==client_id||pending.redirect_uri!==redirect_uri||typeof code_verifier!=="string"||!safeEqual(createHash("sha256").update(code_verifier).digest("base64url"),pending.code_challenge))return res.status(400).json({error:"invalid_grant"});
 pendingCodes.delete(code);res.set("Cache-Control","no-store").json({access_token:MCP_AUTH_TOKEN,token_type:"Bearer"});
});

// --- MCP dual transport ---
const transports = {};

app.use("/mcp", (req, res, next) => {
  if (!mcpAuthorized(req)) {
    const metadataUrl = `${externalBaseUrl(req)}/.well-known/oauth-protected-resource/mcp`;
    res.status(401).set("www-authenticate", `Bearer resource_metadata="${metadataUrl}"`).json({ error: "Unauthorized" });
    return;
  }
  console.log(`[mcp] ${req.method} ${req.url} | session: ${req.headers["mcp-session-id"] || "none"}`);
  if (req.method === "POST" && req.body) console.log(`  body.method: ${req.body?.method || "N/A"}`);
  next();
});

app.post(["/mcp", "/mcp/sse"], chatgptEvents.middleware, async (req, res) => {
  const sessionId = req.headers["mcp-session-id"];
  if (sessionId && transports[sessionId]) {
    const t = transports[sessionId].transport;
    if (typeof t.handleRequest === "function") {
      await t.handleRequest(req, res, req.body);
    } else if (typeof t.handlePostMessage === "function") {
      await t.handlePostMessage(req, res, req.body);
    }
    return;
  }
  if (!isInitializeRequest(req.body)) {
    const sseEntry = Object.entries(transports).find(([_, s]) => s.transport instanceof SSEServerTransport);
    if (sseEntry) {
      await sseEntry[1].transport.handlePostMessage(req, res, req.body);
      return;
    }
    res.status(400).json({ error: "First request must be initialize" });
    return;
  }
  const mcpServer = createMcp();
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: () => randomUUID(),
    enableJsonResponse: true,
    onsessioninitialized: (sid) => { transports[sid] = { transport, mcpServer }; }
  });
  transport.onclose = () => {
    const sid = Object.keys(transports).find(k => transports[k].transport === transport);
    if (sid) delete transports[sid];
  };
  await mcpServer.connect(transport);
  await transport.handleRequest(req, res, req.body);
});

// 客户端关会话（InKieran 门房每次转调开一个、调完就关）
app.delete(["/mcp", "/mcp/sse"], async (req, res) => {
  const t = transports[req.headers["mcp-session-id"]]?.transport;
  if (!(t instanceof StreamableHTTPServerTransport)) { res.status(404).end(); return; }
  await t.handleRequest(req, res);
});

app.get(["/mcp", "/mcp/sse"], async (req, res) => {
  const sessionId = req.headers["mcp-session-id"];
  // 带 mcp-session-id 的 GET 一定来自 streamable-http 客户端；legacy SSE 客户端
  // （claude.ai）建流时不带这个头，它的 session 走 /mcp/messages?sessionId=。
  // 所以只要带了头就不能落到下面的 legacy 分支——服务重启后客户端会拿着旧
  // session id 再来 GET，认不出来就凭空给它建一条 legacy SSE 流，那条同样没有
  // 数据可发，300s 后照样超时，循环原样继续（2026-08-17 06:23:21 实录）。
  if (sessionId && !(transports[sessionId]?.transport instanceof StreamableHTTPServerTransport)) {
    // 认不出这个 session（服务重启过 / 已过期）→ 按规范回 404，客户端会重新 initialize
    res.status(404).json({
      jsonrpc: "2.0",
      error: { code: -32001, message: "Session not found" },
      id: null,
    });
    return;
  }
  if (sessionId) {
    // streamable-http 的 standalone SSE 流是给「服务端主动推给客户端」用的，
    // 而我们一条都不推：十个 tool 全是请求-响应，pushEvent 是出站 webhook
    // 走 fetch 直连 inkieran backend，不经这条流。
    //
    // 以前这里直接交给 SDK 开流，于是流上永远没有数据可发。客户端
    // （Claude Code 的 undici）bodyTimeout 默认 300s、量的是「两次数据之间」
    // 的间隔，所以每 5 分钟准时把它判超时再重连一次——2026-08-16 22:05 到
    // 08-17 06:00 空转了 96 次，每次都在客户端刷一串 TimeoutError。
    // 功能一直是好的（工具调用走 POST，重连也每次都成功），纯噪音。
    //
    // MCP 规范对这种服务端的规定就是回 405，客户端收到就不再来建这条流。
    // ⚠️ 将来 tasogare 真要做服务端主动推送（共读时主动出声之类），
    // 这里得改回 handleRequest，并且给那条流加心跳——否则照样被 300s 掐断。
    res.status(405).set("Allow", "POST").json({
      jsonrpc: "2.0",
      error: { code: -32000, message: "Method Not Allowed: this endpoint does not offer an SSE stream" },
      id: null,
    });
    return;
  }
  const mcpServer = createMcp();
  const transport = new SSEServerTransport("/mcp/messages", res);
  transports[transport.sessionId] = { transport, mcpServer };
  res.on("close", () => { mcpServer.close(); delete transports[transport.sessionId]; });
  await mcpServer.connect(transport);
});

app.post("/mcp/messages", async (req, res) => {
  const sessionId = req.query.sessionId;
  const session = transports[sessionId];
  if (!session) return res.status(400).json({ error: "No active session" });
  await session.transport.handlePostMessage(req, res, req.body);
});

app.get("/health", (req, res) => res.json({ status: "ok", service: "tasogare" }));

app.use(express.static(join(__dirname, "..", "client")));

app.listen(PORT, HOST, () => console.log(`Tasogare on ${HOST}:${PORT}`));
