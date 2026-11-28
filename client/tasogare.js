const API = '/api';
const PAGES_SIZE = 30;

const SVG = {
  reply: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 3 2.5 7l4 4M3 7h6a4 4 0 0 1 4 4v1"/></svg>',
  search: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" aria-hidden="true"><circle cx="6.7" cy="6.7" r="4.2"/><path d="m10 10 3.5 3.5"/></svg>',
  chevronLeft: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M10 3L5 8l5 5"/></svg>',
  chevronRight: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M6 3l5 5-5 5"/></svg>',
  chevronDown: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M3 6l5 5 5-5"/></svg>',
  plus: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M8 3v10M3 8h10"/></svg>',
  arrowRight: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M3 8h10M9 4l4 4-4 4"/></svg>',
  note: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1"><rect x="3" y="2" width="10" height="12" rx="1"/><path d="M5 5h6M5 7.5h6M5 10h3"/></svg>',
  bookmark: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1"><path d="M4 2h8v12l-4-3-4 3z"/></svg>',
  bookmarkFill: '<svg viewBox="0 0 16 16" fill="currentColor" stroke="currentColor" stroke-width="0.5"><path d="M4 2h8v12l-4-3-4 3z"/></svg>',
  bell: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1"><path d="M8 2.2a3.8 3.8 0 0 0-3.8 3.8v2.7L3 10.9h10l-1.2-2.2V6A3.8 3.8 0 0 0 8 2.2z"/><path d="M6.7 13.1a1.4 1.4 0 0 0 2.6 0"/></svg>',
  x: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M4 4l8 8M12 4l-8 8"/></svg>',
  trash: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"><path d="M3 4.5h10M6 2.5h4M4.5 4.5l.6 9h5.8l.6-9M6.7 7v4M9.3 7v4"/></svg>',
  sun: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"><circle cx="8" cy="8" r="2.7"/><path d="M8 1.5v1.3M8 13.2v1.3M1.5 8h1.3M13.2 8h1.3M3.4 3.4l.9.9M11.7 11.7l.9.9M12.6 3.4l-.9.9M4.3 11.7l-.9.9"/></svg>',
  moon: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"><path d="M12.7 10.5A5.6 5.6 0 0 1 5.5 3.3a5.6 5.6 0 1 0 7.2 7.2z"/></svg>',
  annotations: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.2"><rect x="3" y="2" width="14" height="16" rx="1.5"/><path d="M6 6h8M6 9h8M6 12h5"/></svg>',
  vocabList: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.2"><rect x="3" y="2" width="14" height="16" rx="1.5"/><path d="M6 6h3M6 9h5M6 12h4"/><circle cx="13" cy="13" r="3"/><path d="M13 11.5v3M11.5 13h3"/></svg>',
  fontsize: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M4 15L8 5h1l4 10"/><path d="M5.5 12h6"/><path d="M14 15l2-5h.5l2 5"/><path d="M14.8 13h3.5"/></svg>',
  pencil: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M11.5 2.5l2 2L5 13H3v-2l8.5-8.5z"/></svg>',
};

// Display labels are independent from legacy stored author IDs.
const KIERAN_LABEL = '哥哥';
const READER_LABEL = '我';

let state = {
  view: 'shelf',
  books: [],
  currentBook: null,
  currentPage: 1,
  totalPages: 0,
  paragraphs: [],
  annotations: [],
  bookmarks: [],
  nightMode: localStorage.getItem('tasogare-night') === '1',
  readerChromeVisible: true,
  loading: false,
  vocab: [],
  toc: [],
  annotFilter: null,
  // book detail
  detailBook: null,
  detailAnnotations: [],
  detailExpandedParas: new Set(),
  detailAnnotationsOpen: false,
  // context menu
  ctxMenu: null,
  // annotation panel
  panelOpen: false,
  panelParaId: null,
  panelHighlightText: null,
  panelAnnotId: null,
  panelReplyTo: null,
  panelEditId: null,
  // fidelity 书的 panel 锚（panelParaId 的 PDF 页版；两套字段不复用）
  panelPdfPage: null,
  panelQuote: null,
};

// ===== UTILITY =====
function esc(s) {
  if (!s) return '';
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}

const BOOK_COVER_ASSETS = [
  'cover-mountain.svg',
  'cover-branch.svg',
  'cover-moon.svg',
  'cover-tide.svg',
  'cover-leaf.svg',
  'cover-night.svg',
];

const BOOK_COVER_NAMES = ['远山', '枝影', '月轮', '潮汐', '叶脉', '夜岚'];
const BOOK_COVER_KEY = 'tasogare-cover-v1:';

function defaultBookCoverVariant(book) {
  const seed = String(book?.id || book?.title || 'tasogare');
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = ((hash << 5) - hash + seed.charCodeAt(i)) | 0;
  return Math.abs(hash) % BOOK_COVER_ASSETS.length;
}

function bookCoverVariant(book) {
  const stored = localStorage.getItem(BOOK_COVER_KEY + book?.id);
  const saved = stored === null ? NaN : Number(stored);
  return Number.isInteger(saved) && saved >= 0 && saved < BOOK_COVER_ASSETS.length
    ? saved
    : defaultBookCoverVariant(book);
}

function setBookCoverVariant(bookId, variant) {
  const next = ((Number(variant) || 0) + BOOK_COVER_ASSETS.length) % BOOK_COVER_ASSETS.length;
  localStorage.setItem(BOOK_COVER_KEY + bookId, String(next));
  render();
}

function cycleBookCover(bookId, event) {
  event?.stopPropagation();
  const book = [state.detailBook, state.currentBook, ...state.books].find(item => item?.id === bookId);
  if (!book) return;
  setBookCoverVariant(bookId, bookCoverVariant(book) + 1);
}

function renderBookCover(book, extraClass = '') {
  const variant = bookCoverVariant(book);
  const number = String(variant + 1).padStart(2, '0');
  const author = String(book?.author || '').trim();
  const format = String(book?.filename || '').split('.').pop()?.toUpperCase() || 'BOOK';
  return `
    <div class="book-object cover-${variant + 1} ${extraClass}" aria-hidden="true">
      <div class="book-spine"></div>
      <div class="book-cover" style="--cover-art:url('assets/${BOOK_COVER_ASSETS[variant]}')">
        <div class="book-cover-kicker">TASOGARE READING ROOM</div>
        <div class="book-cover-title-wrap">
          <div class="book-cover-title">${esc(book?.title || 'Untitled')}</div>
          ${author ? `<div class="book-cover-author">${esc(author)}</div>` : ''}
        </div>
        <div class="book-cover-mark"><span>誰そ彼</span><span>${format} · ${number}</span></div>
      </div>
      <div class="book-pages"></div>
    </div>`;
}

function renderCoverPicker(book) {
  const active = bookCoverVariant(book);
  return `<div class="cover-picker" aria-label="选择封面样式">
    <span class="cover-picker-label">封面</span>
    <div class="cover-picker-options">
      ${BOOK_COVER_NAMES.map((name, index) => `<button type="button" class="cover-swatch cover-swatch-${index + 1}${index === active ? ' active' : ''}" onclick="setBookCoverVariant('${book.id}', ${index})" title="${name}" aria-label="使用${name}封面" aria-pressed="${index === active}"><span></span></button>`).join('')}
    </div>
    <button type="button" class="cover-cycle" onclick="cycleBookCover('${book.id}', event)">${SVG.arrowRight}<span>换一款</span></button>
  </div>`;
}

// ===== API =====
async function api(path, opts = {}) {
  const res = await fetch(API + path, {
    headers: { 'Content-Type': 'application/json', ...opts.headers },
    ...opts,
  });
  if (!res.ok) throw new Error(res.status);
  return res.json();
}

// ===== READING SESSION =====
const SESSION_KEY = 'tasogare-session-v2';
const positionKey = id => 'tasogare-position-v2:' + id;
function readStored(key) {
  try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; }
}
function writeStored(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}
function getPosition(book) {
  const local = readStored(positionKey(book.id));
  const remote = book.progress || {};
  const total = Math.max(1, book.page_count || 1);
  const valid = p => Number.isInteger(p) && p >= 1 && p <= total;
  const serverPage = valid(remote.page) ? remote.page : 1;
  const localNewer = local && valid(local.page) && local.pending &&
    local.updatedAt >= (Date.parse(remote.updated_at) || 0);
  const page = localNewer ? local.page : serverPage;
  return { page, scroll: local?.page === page ? Math.max(0, Number(local.scroll) || 0) : 0 };
}
function rememberView() {
  if (state.loading) return;
  if (state.view === 'reading' && state.currentBook) {
    writeStored(SESSION_KEY, {
      view: 'reading',
      id: state.currentBook.id,
      readerChromeVisible: state.readerChromeVisible,
    });
  } else if (state.view === 'detail' && state.detailBook) {
    writeStored(SESSION_KEY, { view: 'detail', id: state.detailBook.id });
  } else if (state.view === 'shelf') {
    writeStored(SESSION_KEY, { view: 'shelf' });
  }
}
let restoringScroll = false;
function saveScroll() {
  if (restoringScroll || state.loading || state.view !== 'reading' || !state.currentBook) return;
  const key = positionKey(state.currentBook.id);
  const saved = readStored(key);
  if (!isFid()) {
    const pos = readerFlowPosition();
    if (!pos) return;
    const changed = state.currentPage !== pos.page || saved?.page !== pos.page;
    state.currentPage = pos.page;
    if (changed) {
      savePageProgress(pos.scroll);
      updateReaderFlowControls();
    } else {
      writeStored(key, { ...saved, scroll: pos.scroll });
    }
    return;
  }
  if (saved?.page !== state.currentPage) return;
  writeStored(key, { ...saved, scroll: Math.max(0, window.scrollY || 0) });
}
function restoreScroll(y) {
  const id = state.currentBook?.id;
  const page = state.currentPage;
  restoringScroll = true;
  const restore = () => {
    if (state.view === 'reading' && state.currentBook?.id === id && state.currentPage === page) {
      window.scrollTo({ top: isFid() ? y : readerFlowOffset(page) + y, behavior: 'instant' });
    }
  };
  restore();
  // PDF canvas may not have its final height until pdf.js finishes.
  const finish = () => {
    restore();
    restoringScroll = false;
    saveScroll();
    scheduleReaderFlow();
  };
  if (isFid()) {
    const stage = document.getElementById('fidWrap');
    const obs = stage && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(restore) : null;
    if (obs) obs.observe(stage);
    setTimeout(() => { obs?.disconnect(); finish(); }, 1200);
  } else {
    requestAnimationFrame(finish);
  }
}
let progressQueue = Promise.resolve();
async function savePageProgress(scroll = 0) {
  const book = state.currentBook;
  const page = state.currentPage;
  const key = positionKey(book.id);
  const previous = readStored(key);
  const pending = !book.first_read_date || book.progress?.page !== page || previous?.page !== page || previous?.pending;
  const saved = { page, scroll, updatedAt: pending ? Date.now() : (Date.parse(book.progress?.updated_at) || Date.now()), pending: !!pending };
  writeStored(key, saved);
  if (!pending) return;
  const request = async () => {
  try {
    const progress = await api(`/books/${book.id}/progress`, {
      method: 'PUT',
      keepalive: true,
      body: JSON.stringify({ page }),
    });
    book.progress = progress;
    if (!book.first_read_date && progress.updated_at) book.first_read_date = new Date(progress.updated_at).toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' });
    const current = readStored(key);
    if (current?.page === page && current.updatedAt === saved.updatedAt) {
      writeStored(key, { ...current, pending: false, updatedAt: Date.parse(progress.updated_at) || saved.updatedAt });
    }
  } catch (e) {
    // Local checkpoint survives a refresh even if the server request fails.
    console.warn('Reading progress will retry on reopen', e);
  }
  };
  const next = progressQueue.then(request, request);
  progressQueue = next.catch(() => {});
  return next;
}
let bookmarkControlFrame = 0;
window.addEventListener('scroll', () => {
  saveScroll();
  scheduleReaderFlow();
  if (state.view !== 'reading' || bookmarkControlFrame) return;
  bookmarkControlFrame = requestAnimationFrame(() => {
    bookmarkControlFrame = 0;
    updateBookmarkControls();
  });
}, { passive: true });
window.addEventListener('pagehide', saveScroll);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') saveScroll();
  else liveMarginTick();
});

// ===== DATA LOADING =====
async function loadBooks() {
  state.loading = true; render();
  const books = await api('/books');
  books.sort((a, b) => {
    const at = a.progress?.updated_at || a.created_at || '';
    const bt = b.progress?.updated_at || b.created_at || '';
    return bt.localeCompare(at);
  });
  state.books = books;
  state.loading = false; render();
}

async function uploadFile(file, mode) {
  // PDF 先问一嘴：重排（纯文本分页）还是原版（pdf.js 渲染，公式书用）
  if (!mode && /\.pdf$/i.test(file.name)) {
    showUploadModePicker(file);
    return;
  }
  state.loading = true; render();
  try {
    const form = new FormData();
    form.append('file', file);
    if (mode) form.append('mode', mode);
    const res = await fetch(API + '/upload-book', { method: 'POST', body: form });
    const result = await res.json();
    if (result.ok) {
      await loadBooks();
    } else {
      alert(result.error || '上传失败');
      state.loading = false; render();
    }
  } catch (e) {
    alert('上传失败：' + e.message);
    state.loading = false; render();
  }
}

function showUploadModePicker(file) {
  const overlay = document.createElement('div');
  overlay.className = 'dialog-overlay';
  overlay.innerHTML = `
    <div class="dialog-box">
      <div class="dialog-text">选择这本 PDF 的阅读方式</div>
      <div class="mode-pick" id="modePickReflow">
        <div class="mode-pick-name">Reflow · 重排</div>
        <div class="mode-pick-desc">纯文本分页，可调字号。小说、散文。</div>
      </div>
      <div class="mode-pick" id="modePickFidelity">
        <div class="mode-pick-name">Fidelity · 原版</div>
        <div class="mode-pick-desc">保留原版排版。公式、图表、教科书。</div>
      </div>
      <div class="dialog-actions">
        <button class="dialog-btn" onclick="this.closest('.dialog-overlay').remove()">取消</button>
      </div>
    </div>`;
  overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
  document.body.appendChild(overlay);
  overlay.querySelector('#modePickReflow').addEventListener('click', () => { overlay.remove(); uploadFile(file, 'reflow'); });
  overlay.querySelector('#modePickFidelity').addEventListener('click', () => { overlay.remove(); uploadFile(file, 'fidelity'); });
}

async function openDetail(id) {
  state.loading = true; render();
  const books = await api('/books');
  const book = books.find(b => b.id === id);
  if (!book) { state.loading = false; render(); return; }
  const annots = await api('/books/' + id + '/annotations?with_pages=1');
  state.detailBook = book;
  state.detailAnnotations = annots || [];
  state.detailExpandedParas = new Set();
  state.detailAnnotationsOpen = false;
  state.view = 'detail';
  state.loading = false; render();
  window.scrollTo({ top: 0, behavior: 'auto' });
}

async function openBook(id, bookmarkTarget = null, readerChromeVisible = true) {
  saveScroll();
  state.readerChromeVisible = readerChromeVisible;
  state.loading = true; render();
  try {
    const book = await api('/books/' + id);
    const position = getPosition(book);
    state.currentBook = book;
    const bmData = await api('/books/' + id + '/bookmarks');
    state.bookmarks = Array.isArray(bmData?.bookmarks) ? bmData.bookmarks : [];
    state.currentPage = position.page;
    let scroll = position.scroll;
    const targetBookmark = bookmarkTarget
      ? state.bookmarks.find(b => b.id === bookmarkTarget) || state.bookmarks[state.bookmarks.length - 1]
      : null;
    if (targetBookmark) {
      state.currentPage = targetBookmark.page || position.page;
      scroll = 0;
    }
    state.currentPage = Math.max(1, Math.min(book.page_count || 1, state.currentPage));
    state.annotations = (await api('/books/' + id + '/annotations')) || [];
    state.vocab = (await api('/books/' + id + '/vocab')) || [];
    state.toc = [];
    await loadPage(scroll);
    if (!isFid()) await loadToc();
    state.view = 'reading';
    state.loading = false;
    restoringScroll = true;
    render();
    restoreScroll(scroll);
    if (targetBookmark && !isFid()) {
      const bmEl = document.querySelector(`.paragraph[data-pid="${targetBookmark.paragraph_id}"]`);
      if (bmEl) setTimeout(() => bmEl.scrollIntoView({ behavior: 'smooth', block: 'center' }), 100);
    }
  } catch (e) {
    state.loading = false;
    state.view = 'shelf';
    await loadBooks();
    throw e;
  }
}

async function loadPage(scroll = 0) {
  if (isFid()) {
    readerFlowPages = new Map();
    state.paragraphs = [];
    state.totalPages = state.currentBook.page_count || 0;
  } else {
    const data = await api(`/books/${state.currentBook.id}/pages/${state.currentPage}`);
    readerFlowPages = new Map([[state.currentPage, data.paragraphs || []]]);
    flowFailures.clear();
    state.totalPages = data.total_pages;
    // A saved offset near the end of a source page may need the next page's
    // height to restore precisely, before the browser clamps scrollTop.
    if (scroll > 0 && state.currentPage < state.totalPages) {
      try {
        const next = await api('/books/' + state.currentBook.id + '/pages/' + (state.currentPage + 1));
        readerFlowPages.set(state.currentPage + 1, next.paragraphs || []);
      } catch (_) { /* normal background prefetch can retry */ }
    }
    state.paragraphs = [...readerFlowPages.values()].flat();
  }
  await savePageProgress(scroll);
}

async function goPage(p) {
  if (p < 1 || p > state.totalPages || state.loading) return;
  saveScroll();
  const oldPage = state.currentPage;
  const oldScroll = readStored(positionKey(state.currentBook.id))?.scroll || 0;
  state.currentPage = p;
  state.loading = true; render();
  try {
    await loadPage();
    state.loading = false;
    restoringScroll = true;
    render();
    restoreScroll(0);
  } catch (e) {
    state.currentPage = oldPage;
    state.loading = false;
    render();
    restoreScroll(oldScroll);
    alert('翻页失败，请重试');
  }
}

// ===== ANNOTATIONS =====
async function addHighlight(paraId, text) {
  const annot = await api(`/books/${state.currentBook.id}/annotations`, {
    method: 'POST',
    body: JSON.stringify({ paragraph_id: paraId, type: 'highlight', text: text }),
  });
  state.annotations.push(annot);
  repaintParagraph(paraId, new Set([annot.id]));
  return annot;
}

async function addNote(paraId, text, { highlightId = null, replyTo = null } = {}) {
  const annot = await api(`/books/${state.currentBook.id}/annotations`, {
    method: 'POST',
    body: JSON.stringify({ paragraph_id: paraId, type: 'note', text, highlight_id: highlightId, reply_to: replyTo }),
  });
  state.annotations.push(annot);
  repaintParagraph(paraId, new Set([annot.id]));
  renderAnnotPanel();
}

async function deleteAnnotation(annotId) {
  const removed = state.annotations.find(a => a.id === annotId);
  const result = await api(`/books/${state.currentBook.id}/annotations/${annotId}`, { method: 'DELETE' });
  const deleted = new Set(Array.isArray(result.deleted) ? result.deleted : [annotId]);
  state.annotations = state.annotations.filter(a => !deleted.has(a.id));
  if (removed?.anchor_mode === 'fidelity') {
    fidelityMount();
  } else if (removed?.paragraph_id) {
    repaintParagraph(removed.paragraph_id, new Set());
  }
}

async function toggleBookmark(anchor) {
  // fidelity 书签值是 PDF 页码，字段分流，不复用 paragraph_id 装两种语义
  const body = isFid() ? { pdf_page: anchor } : { paragraph_id: anchor };
  const result = await api(`/books/${state.currentBook.id}/bookmarks`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  state.bookmarks = Array.isArray(result.bookmarks) ? result.bookmarks : state.bookmarks;
  if (!isFid()) repaintParagraph(anchor, new Set());
  updateBookmarkControls();
  if (document.getElementById('bookmarkPanel')?.classList.contains('open')) renderBookmarkPanel();
  return result;
}

async function deleteBookmark(bookmarkId) {
  const removed = state.bookmarks.find(b => b.id === bookmarkId);
  const result = await api(`/books/${state.currentBook.id}/bookmarks/${encodeURIComponent(bookmarkId)}`, { method: 'DELETE' });
  state.bookmarks = Array.isArray(result.bookmarks) ? result.bookmarks : state.bookmarks.filter(b => b.id !== bookmarkId);
  if (removed?.paragraph_id) repaintParagraph(removed.paragraph_id, new Set());
  updateBookmarkControls();
  renderBookmarkPanel();
}

async function deleteBook(id) {
  await api('/books/' + id, { method: 'DELETE' });
  state.view = 'shelf';
  state.detailBook = null;
  await loadBooks();
}

async function renameBook(id) {
  const book = [state.detailBook, state.currentBook, ...state.books].find(b => b?.id === id);
  const originalTitle = book?.title || '';
  showDialog('编辑书名', '编辑书名', originalTitle, async (name) => {
    const title = (name || '').trim();
    if (!title || title === originalTitle) return;
    try {
      const saved = await api(`/books/${id}/title`, { method: 'PUT', body: JSON.stringify({ title }) });
      if (state.currentBook?.id === id) state.currentBook.title = saved.title;
      if (state.detailBook?.id === id) state.detailBook.title = saved.title;
      const shelfBook = state.books.find(b => b.id === id);
      if (shelfBook) shelfBook.title = saved.title;
      render();
    } catch (e) {
      alert('书名保存失败，请重试。');
    }
  });
}

// ===== VOCAB =====
async function addVocab(word, paraId, fidPage) {
  showDialog('收录生词', '为“' + word + '”添加释义或笔记', '', async (note) => {
    const v = await api(`/books/${state.currentBook.id}/vocab`, {
      method: 'POST',
      body: JSON.stringify({
        word,
        paragraph_id: paraId || null,
        pdf_page: fidPage || null,
        note: note || '',
      }),
    });
    state.vocab.push(v);
    render();
  });
}

async function deleteVocab(vid) {
  if (!confirm('删除这条生词记录？')) return;
  await api(`/books/${state.currentBook.id}/vocab/${vid}`, { method: 'DELETE' });
  state.vocab = state.vocab.filter(v => v.id !== vid);
  render();
}

function editVocab(vid) {
  const entry = state.vocab.find(v => v.id === vid);
  if (!entry) return;
  const overlay = document.createElement('div');
  overlay.className = 'dialog-overlay';
  overlay.innerHTML = `
    <div class="dialog-box">
      <div class="dialog-text">编辑生词</div>
      <input class="dialog-input" id="editVocabWord" value="${esc(entry.word || '')}" placeholder="词语" style="margin-bottom:8px">
      <input class="dialog-input" id="editVocabNote" value="${esc(entry.note || '')}" placeholder="释义或笔记">
      <div class="dialog-actions">
        <button class="dialog-btn" onclick="this.closest('.dialog-overlay').remove()">取消</button>
        <button class="dialog-btn primary" id="editVocabSave">保存</button>
      </div>
    </div>`;
  overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
  document.body.appendChild(overlay);
  setTimeout(() => document.getElementById('editVocabWord')?.focus(), 50);
  document.getElementById('editVocabSave').addEventListener('click', async () => {
    const word = document.getElementById('editVocabWord').value.trim();
    const note = document.getElementById('editVocabNote').value;
    if (!word) return;
    const updated = await api(`/books/${state.currentBook.id}/vocab/${vid}`, {
      method: 'PUT',
      body: JSON.stringify({ word, note }),
    });
    const idx = state.vocab.findIndex(v => v.id === vid);
    if (idx >= 0) { state.vocab[idx].word = updated.word; state.vocab[idx].note = updated.note; }
    overlay.remove();
    render();
  });
}

async function jumpToVocab(paraId) {
  if (!paraId || !state.currentBook) return;
  const data = await api(`/books/${state.currentBook.id}/page-for/${paraId}`);
  if (data && data.page) {
    state.view = 'reading';
    await goPage(data.page);
    setTimeout(() => {
      const el = document.querySelector(`[data-pid="${paraId}"]`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 100);
  }
}

// ===== DIALOG =====
let dialogCallback = null;

function showDialog(title, message, defaultValue, cb) {
  dialogCallback = cb;
  const overlay = document.createElement('div');
  overlay.className = 'dialog-overlay';
  overlay.innerHTML = `
    <div class="dialog-box">
      <div class="dialog-text">${esc(message)}</div>
      <input class="dialog-input" id="dialogInput" value="${esc(defaultValue || '')}">
      <div class="dialog-actions">
        <button class="dialog-btn" onclick="closeDialog(false)">取消</button>
        <button class="dialog-btn primary" onclick="closeDialog(true)">确定</button>
      </div>
    </div>`;
  overlay.addEventListener('click', (e) => { if (e.target === overlay) closeDialog(false); });
  document.body.appendChild(overlay);
  setTimeout(() => document.getElementById('dialogInput')?.focus(), 50);
}

function closeDialog(ok) {
  const overlay = document.querySelector('.dialog-overlay');
  if (!overlay) return;
  const val = document.getElementById('dialogInput')?.value;
  overlay.remove();
  if (ok && dialogCallback) dialogCallback(val);
  dialogCallback = null;
}

function showConfirmDialog(message, cb) {
  const overlay = document.createElement('div');
  overlay.className = 'dialog-overlay';
  overlay.innerHTML = `
    <div class="dialog-box">
      <div class="dialog-text">${message}</div>
      <div class="dialog-actions">
        <button class="dialog-btn" onclick="this.closest('.dialog-overlay').remove()">取消</button>
        <button class="dialog-btn danger" id="confirmBtn">删除</button>
      </div>
    </div>`;
  overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
  document.body.appendChild(overlay);
  document.getElementById('confirmBtn').addEventListener('click', () => {
    overlay.remove();
    cb();
  });
}

// ===== CONTEXT MENU =====
function showCtxMenu(bookId, e) {
  e.stopPropagation();
  e.preventDefault();
  hideCtxMenu();
  const menu = document.createElement('div');
  menu.className = 'ctx-menu';
  menu.style.top = e.clientY + 'px';
  menu.style.left = Math.min(e.clientX, window.innerWidth - 160) + 'px';
  menu.style.position = 'fixed';
  menu.innerHTML = `
    <button class="ctx-item" onclick="hideCtxMenu();cycleBookCover('${bookId}', event)">更换封面</button>
    <button class="ctx-item" onclick="hideCtxMenu();renameBook('${bookId}')">重命名</button>
    <button class="ctx-item danger" onclick="hideCtxMenu();showConfirmDialog('确定将这本书移出书架？', ()=>deleteBook('${bookId}'))">移出书架</button>`;
  document.body.appendChild(menu);
  state.ctxMenu = menu;
  setTimeout(() => document.addEventListener('click', hideCtxMenu, { once: true }), 10);
}

function hideCtxMenu() {
  if (state.ctxMenu) { state.ctxMenu.remove(); state.ctxMenu = null; }
}

// ===== HIGHLIGHT TEXT MATCHING =====
// Given a paragraph's plain text and a list of highlights for it,
// produce HTML with <mark> tags wrapping the highlighted substrings.
function renderHighlightedText(plainText, highlights) {
  if (!highlights || highlights.length === 0) return esc(plainText);

  // Build a list of ranges
  const ranges = [];
  for (const hl of highlights) {
    if (!hl.text) continue;
    const hlText = hl.text;
    // Find all occurrences of this highlight text in the paragraph
    let searchFrom = 0;
    while (true) {
      const idx = plainText.indexOf(hlText, searchFrom);
      if (idx === -1) break;
      ranges.push({
        start: idx,
        end: idx + hlText.length,
        id: hl.id,
        author: hl.author,
      });
      searchFrom = idx + 1; // Only first match usually, but handle edge cases
      break; // Just use first match per highlight
    }
  }

  if (ranges.length === 0) return esc(plainText);

  // Sort ranges by start position
  ranges.sort((a, b) => a.start - b.start || a.end - b.end);

  // Build character-level author map for overlapping highlights
  const charMap = new Array(plainText.length).fill(null);
  const charAnnotIds = new Array(plainText.length).fill(null);

  for (const r of ranges) {
    for (let i = r.start; i < r.end; i++) {
      const isKieran = r.author === '克先生';
      if (charMap[i] === null) {
        charMap[i] = isKieran ? 'kieran' : 'yinyin';
        charAnnotIds[i] = [r.id];
      } else if (charMap[i] === 'kieran' && !isKieran) {
        charMap[i] = 'both';
        charAnnotIds[i].push(r.id);
      } else if (charMap[i] === 'yinyin' && isKieran) {
        charMap[i] = 'both';
        charAnnotIds[i].push(r.id);
      } else {
        if (charAnnotIds[i] && !charAnnotIds[i].includes(r.id)) {
          charAnnotIds[i].push(r.id);
        }
      }
    }
  }

  // Build HTML by grouping consecutive chars with same class
  let html = '';
  let i = 0;
  while (i < plainText.length) {
    if (charMap[i] === null) {
      // Unhighlighted text — collect run
      let j = i;
      while (j < plainText.length && charMap[j] === null) j++;
      html += esc(plainText.substring(i, j));
      i = j;
    } else {
      // Highlighted text — collect same-class run
      const cls = charMap[i];
      const ids = charAnnotIds[i];
      let j = i;
      while (j < plainText.length && charMap[j] === cls) j++;
      const annIdStr = ids ? ids.join(',') : '';
      html += `<mark class="hl hl-${cls}" data-annot-ids="${annIdStr}">${esc(plainText.substring(i, j))}</mark>`;
      i = j;
    }
  }

  return html;
}

// Apply dotted underlines to vocab words in already-rendered HTML
// Works by splitting on HTML tags and only replacing in text segments
function applyVocabUnderlines(html, words) {
  if (!words || words.length === 0) return html;
  // Sort longer words first to avoid partial matches
  const sorted = [...words].sort((a, b) => b.length - a.length);
  // Build regex matching any vocab word (case-insensitive, word boundary)
  const pattern = new RegExp(
    '(' + sorted.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')',
    'gi'
  );
  // Split HTML into tags and text segments
  const parts = html.split(/(<[^>]+>)/);
  for (let i = 0; i < parts.length; i++) {
    // Only process text nodes (odd indices are tags)
    if (i % 2 === 0 && parts[i]) {
      parts[i] = parts[i].replace(pattern, '<span class="vocab-underline">$1</span>');
    }
  }
  return parts.join('');
}

// ===== ANNOTATION PANEL =====
function openAnnotPanel(paraId, highlightText, annotId) {
  state.panelOpen = true;
  state.panelParaId = paraId;
  state.panelPdfPage = null;
  state.panelQuote = null;
  state.panelHighlightText = highlightText || null;
  state.panelAnnotId = annotId || null;
  state.panelReplyTo = null;
  state.panelEditId = null;
  renderAnnotPanel();
  requestAnimationFrame(() => {
    document.getElementById('annotPanelBackdrop').classList.add('open');
    document.getElementById('annotPanel').classList.add('open');
  });
}

// fidelity 版：从 overlay 命中的 annotation 打开（锚 = pdf_page + quote）
function openFidAnnotPanel(annot) {
  state.panelOpen = true;
  state.panelParaId = null;
  state.panelPdfPage = annot.pdf_page;
  state.panelQuote = annot.quote || null;
  state.panelHighlightText = annot.quote || null;
  state.panelAnnotId = annot.type === 'highlight' ? annot.id : (annot.highlight_id || null);
  state.panelReplyTo = null;
  state.panelEditId = null;
  renderAnnotPanel();
  requestAnimationFrame(() => {
    document.getElementById('annotPanelBackdrop').classList.add('open');
    document.getElementById('annotPanel').classList.add('open');
  });
}

function openFidPageAnnotPanel() {
  state.panelOpen = true;
  state.panelParaId = null;
  state.panelPdfPage = state.currentPage;
  state.panelQuote = null;
  state.panelHighlightText = null;
  state.panelAnnotId = null;
  state.panelReplyTo = null;
  state.panelEditId = null;
  renderAnnotPanel();
  requestAnimationFrame(() => {
    document.getElementById('annotPanelBackdrop').classList.add('open');
    document.getElementById('annotPanel').classList.add('open');
  });
}

function closeAnnotPanel() {
  state.panelOpen = false;
  state.panelReplyTo = null;
  state.panelEditId = null;
  document.getElementById('annotPanelBackdrop').classList.remove('open');
  document.getElementById('annotPanel').classList.remove('open');
}

// 摇铃：她想聊这条 → tasogare 推 bell 事件 → 克先生的心跳信封+快拍，他会主动来 chat
function bellBtnHtml(annotId) {
  return '<button type="button" class="annot-panel-item-bell" data-id="' + esc(annotId) + '" title="邀请哥哥共读" aria-label="邀请哥哥共读">' + SVG.bell + '</button>';
}

async function ringBell(annotId, btn) {
  if (btn.classList.contains('rung')) return;
  try {
    const r = await api(`/books/${state.currentBook.id}/bell`, {
      method: 'POST',
      body: JSON.stringify({ annotation_id: annotId }),
    });
    if (r && r.ok) {
      btn.classList.add('rung');
      btn.title = '已发送共读邀请';
      setTimeout(() => { btn.classList.remove('rung'); btn.title = '邀请哥哥共读'; }, 3000);
    }
  } catch (e) { /* 端点不在/网络抖动：铃不响就是不响，别炸面板 */ }
}

function renderNoteWithReplies(note, allNotes, hlText, depth) {
  depth = depth || 0;
  const isKieran = note.author === '克先生';
  const color = isKieran ? 'amber' : 'jade';
  const author = isKieran ? KIERAN_LABEL : READER_LABEL;
  const dateStr = note.created_at ? note.created_at.substring(0, 10) : '';
  const canDelete = !isKieran;
  const delBtn = canDelete
    ? '<button class="annot-panel-item-del" data-id="' + esc(note.id) + '" data-type="note" title="删除" aria-label="删除批注">' + SVG.trash + '</button>'
    : '';
  const replyBtn = '<button class="annot-panel-item-action" onclick="beginPanelReply(\'' + esc(note.id) + '\')" title="回复" aria-label="回复">' + SVG.reply + '</button>';
  const editBtn = canDelete
    ? '<button class="annot-panel-item-action" onclick="beginPanelEdit(\'' + esc(note.id) + '\')" title="编辑" aria-label="编辑批注">' + SVG.pencil + '</button>'
    : '';
  const displayText = hlText ? cleanNoteText(note.text || '', hlText) : (note.text || '');
  const replyIcon = depth > 0 ? '<span class="reply-mark" aria-hidden="true">' + SVG.reply + '</span>' : '';
  const indent = depth > 0 ? 'padding-left:12px;' : '';
  const replies = allNotes.filter(r => r.reply_to === note.id);

  let html = `
    <div style="padding:6px 0;border-top:0.5px solid var(--border-soft);${indent}">
      <div class="annot-panel-card-heading">
        <div class="annot-panel-item-author ${color}">${replyIcon}${author}</div>
        <div class="annot-panel-card-actions">${replyBtn}${editBtn}${bellBtnHtml(note.id)}${delBtn}</div>
      </div>
      <div class="annot-panel-item-text">${esc(displayText)}</div>
      ${dateStr ? '<div class="annot-panel-item-date">' + dateStr + '</div>' : ''}
    </div>`;

  for (const reply of replies) {
    html += renderNoteWithReplies(reply, allNotes, null, (depth || 0) + 1);
  }
  return html;
}

function renderAnnotPanel() {
  const panel = document.getElementById('annotPanelContent');
  const paraId = state.panelParaId;
  const hlText = state.panelHighlightText;
  const fidPage = state.panelPdfPage;

  // 两种锚各走各的过滤；fidelity 按 quote 聚焦到点开的那条划线
  const paraAnnots = fidPage != null
    ? state.annotations.filter(a => a.anchor_mode === 'fidelity' && a.pdf_page === fidPage &&
        (!state.panelQuote || a.quote === state.panelQuote))
    : state.annotations.filter(a => a.paragraph_id === paraId);
  const highlights = paraAnnots.filter(a => a.type === 'highlight');
  const notes = paraAnnots.filter(a => a.type === 'note');

  // Group notes by highlight_id
  const highlightIds = new Set(highlights.map(h => h.id));
  const linkedNotes = {};  // highlight_id -> [notes]
  const standaloneNotes = [];
  for (const n of notes) {
    if (n.highlight_id && highlightIds.has(n.highlight_id)) {
      if (!linkedNotes[n.highlight_id]) linkedNotes[n.highlight_id] = [];
      linkedNotes[n.highlight_id].push(n);
    } else {
      standaloneNotes.push(n);
    }
  }

  let itemsHtml = '';

  // Render each highlight as a card with linked notes
  for (const hl of highlights) {
    const isKieran = hl.author === '克先生';
    const colorClass = isKieran ? 'amber' : 'jade';
    const authorName = isKieran ? KIERAN_LABEL : READER_LABEL;
    const dateStr = hl.created_at ? hl.created_at.substring(0, 10) : '';
    const canDelete = !isKieran;
    const delBtn = canDelete
      ? '<button class="annot-panel-item-del" data-id="' + esc(hl.id) + '" data-type="highlight" title="删除划线及关联批注" aria-label="删除划线及关联批注">' + SVG.trash + '</button>'
      : '';

    const childNotes = linkedNotes[hl.id] || [];
    const directChildren = childNotes.filter(n => !childNotes.some(p => p.id === n.reply_to));

    let linkedHtml = '';
    for (const n of directChildren) {
      linkedHtml += renderNoteWithReplies(n, paraAnnots, hl.text, 0);
    }

    itemsHtml += `
    <div class="annot-panel-item hl-${colorClass}" style="display:flex;align-items:stretch;gap:0;position:relative">
      <div class="annot-panel-bar ${colorClass}" style="flex-shrink:0;width:3px;border-radius:2px;margin-right:10px"></div>
      <div style="flex:1;min-width:0">
        <div style="padding:6px 0 8px">
          <div class="annot-panel-card-heading">
            <div class="annot-panel-item-author ${colorClass}">${authorName}</div>
            <div class="annot-panel-card-actions">${bellBtnHtml(hl.id)}${!childNotes.length ? delBtn : ''}</div>
          </div>
          <div class="annot-panel-item-hl">${esc(hl.text)}</div>
          ${dateStr ? '<div class="annot-panel-item-date">' + dateStr + '</div>' : ''}
        </div>
        ${linkedHtml}
      </div>
    </div>`;
  }

  // Standalone paragraph/page notes keep their own reply tree.
  const standaloneIds = new Set(standaloneNotes.map(a => a.id));
  for (const note of standaloneNotes.filter(a => !a.reply_to || !standaloneIds.has(a.reply_to))) {
    const color = note.author === '克先生' ? 'amber' : 'jade';
    itemsHtml += `<div class="annot-panel-item"><div class="annot-panel-bar ${color}"></div><div class="annot-panel-item-body">${renderNoteWithReplies(note, standaloneNotes, null, 0)}</div></div>`;
  }

  if (paraAnnots.length === 0) {
    itemsHtml = '<div class="annot-panel-empty">这一页还没有批注</div>';
  }

  panel.innerHTML = `
    <div class="annot-panel-header">
      <span class="annot-panel-title">${fidPage != null ? 'p.' + fidPage : '¶' + paraId}</span>
      <button class="annot-panel-close" onclick="closeAnnotPanel()">${SVG.x}</button>
    </div>
    ${hlText ? '<div class="annot-panel-quote">' + esc(hlText) + '</div>' : ''}
    <div class="annot-panel-list">${itemsHtml}</div>
    ${state.panelReplyTo || state.panelEditId ? `<div class="annot-panel-compose-mode">${state.panelEditId ? '编辑批注' : '回复批注'}<button onclick="cancelPanelCompose()">取消</button></div>` : ''}
    <div class="annot-panel-input-row">
      <input class="annot-panel-input" id="panelNoteInput" placeholder="${state.panelReplyTo ? '写下回复…' : '在页边写一句…'}" value="${state.panelEditId ? esc(state.annotations.find(a => a.id === state.panelEditId)?.text || '') : ''}" onkeydown="if(event.key==='Enter')submitPanelNote()">
      <button class="annot-panel-send" onclick="submitPanelNote()">Send</button>
    </div>`;
}

function focusPanelInput() {
  requestAnimationFrame(() => {
    const input = document.getElementById('panelNoteInput');
    input?.focus();
    input?.setSelectionRange(input.value.length, input.value.length);
  });
}

function beginPanelReply(annotId) {
  state.panelReplyTo = annotId;
  state.panelEditId = null;
  renderAnnotPanel();
  focusPanelInput();
}

function beginPanelEdit(annotId) {
  const annot = state.annotations.find(a => a.id === annotId && a.author !== '克先生' && a.type === 'note');
  if (!annot) return;
  state.panelEditId = annotId;
  state.panelReplyTo = null;
  renderAnnotPanel();
  focusPanelInput();
}

function cancelPanelCompose() {
  state.panelReplyTo = null;
  state.panelEditId = null;
  renderAnnotPanel();
}

async function submitPanelNote() {
  const input = document.getElementById('panelNoteInput');
  if (!input || !input.value.trim()) return;
  const text = input.value.trim();
  input.value = '';
  if (state.panelEditId) {
    const id = state.panelEditId;
    const saved = await api(`/books/${state.currentBook.id}/annotations/${id}`, {
      method: 'PUT', body: JSON.stringify({ text }),
    });
    state.annotations = state.annotations.map(a => a.id === id ? saved : a);
    state.panelEditId = null;
    if (saved.anchor_mode === 'fidelity') fidelityMount();
    else repaintParagraph(saved.paragraph_id, new Set());
    renderAnnotPanel();
    return;
  }
  const replyTo = state.panelReplyTo;
  const selectedId = String(state.panelAnnotId || '').split(',')[0];
  const selected = state.annotations.find(a => a.id === selectedId);
  const parent = state.annotations.find(a => a.id === replyTo);
  const highlightId = parent?.highlight_id || (selected?.type === 'highlight' ? selected.id : selected?.highlight_id) || null;
  state.panelReplyTo = null;
  if (state.panelPdfPage != null) {
    await addFidNote(state.panelPdfPage, state.panelQuote || '', text, highlightId, replyTo);
  } else {
    await addNote(state.panelParaId, text, { highlightId, replyTo });
  }
}

async function confirmDeleteAnnot(id, type) {
  const annot = state.annotations.find(a => a.id === id);
  const isBundle = (type === 'highlight') || (type === 'note' && annot && annot.highlight_id);
  const label = isBundle ? '删除这条划线及关联批注？' : '删除这条批注？';
  if (!confirm(label)) return;
  if (type === 'highlight') {
    state.annotations = state.annotations.filter(a => a.highlight_id !== id);
  } else if (type === 'note' && annot && annot.highlight_id) {
    const hlId = annot.highlight_id;
    state.annotations = state.annotations.filter(a => a.id !== hlId && !(a.highlight_id === hlId && a.id !== id));
  }
  await deleteAnnotation(id);
  const remaining = state.panelPdfPage != null
    ? state.annotations.filter(a => a.anchor_mode === 'fidelity' && a.pdf_page === state.panelPdfPage &&
        (!state.panelQuote || a.quote === state.panelQuote))
    : state.annotations.filter(a => a.paragraph_id === state.panelParaId);
  if (remaining.length === 0) {
    closeAnnotPanel();
  } else {
    renderAnnotPanel();
  }
}

async function toggleBookmarkFromPanel(paraId) {
  await toggleBookmark(paraId);
  renderAnnotPanel();
}

// ===== SELECTION HANDLING =====
let selectionTimeout = null;

function initSelectionHandler() {
  document.addEventListener('selectionchange', () => {
    if (selectionTimeout) clearTimeout(selectionTimeout);
    selectionTimeout = setTimeout(handleSelectionChange, 150);
  });

  // Handle highlight button click
  // Save selection before click events clear it
  let _savedSelText = '';
  let _savedSelParaId = null;
  let _savedFidAnchor = null;   // fidelity 三件套锚（异步收集，button click 时取）
  const saveSelection = () => {
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed) {
      _savedSelText = sel.toString().trim();
      if (isFid()) {
        _savedSelParaId = null;
        _savedFidAnchor = null;
        fidCollectSelection(sel).then(a => { _savedFidAnchor = a; });
      } else {
        _savedSelParaId = getParaIdFromSelection(sel);
        _savedFidAnchor = null;
      }
    }
  };
  document.getElementById('selToolbar').addEventListener('mousedown', (e) => {
    e.preventDefault(); // Prevent selection from being cleared
    saveSelection();
  });
  document.getElementById('selToolbar').addEventListener('touchstart', () => {
    saveSelection();
  }, { passive: true });

  document.getElementById('selHighlightBtn').addEventListener('click', async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const text = _savedSelText;
    const paraId = _savedSelParaId;
    if (!text) return;

    if (isFid()) {
      const anchor = _savedFidAnchor;
      if (!anchor) return;   // 收集失败/还没就绪——宁可不写也不写坏锚
      const existingHl = state.annotations.find(
        a => a.type === 'highlight' && a.anchor_mode === 'fidelity' &&
             a.pdf_page === anchor.pdf_page && a.quote === anchor.quote && a.author !== '克先生'
      );
      if (existingHl) await deleteAnnotation(existingHl.id);
      else await addFidHighlight(anchor);
    } else {
      if (!paraId) return;
      const existingHl = state.annotations.find(
        a => a.type === 'highlight' && a.text === text && a.paragraph_id === paraId && a.author !== '克先生'
      );
      if (existingHl) await deleteAnnotation(existingHl.id);
      else await addHighlight(paraId, text);
    }

    window.getSelection()?.removeAllRanges();
    _savedSelText = ''; _savedSelParaId = null; _savedFidAnchor = null;
    hideSelToolbar();
  });

  // Handle Vocab button click (selection toolbar)
  document.getElementById('selVocabBtn').addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const text = _savedSelText;
    const paraId = _savedSelParaId;
    const fidPage = isFid() ? (_savedFidAnchor?.pdf_page || state.currentPage) : null;
    if (!text) return;
    window.getSelection()?.removeAllRanges();
    _savedSelText = ''; _savedSelParaId = null; _savedFidAnchor = null;
    hideSelToolbar();
    addVocab(text, paraId, fidPage);
  });

  // Handle Copy button click (selection toolbar)
  document.getElementById('selCopyBtn').addEventListener('click', async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const text = _savedSelText;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch (err) {
      // Fallback
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    window.getSelection()?.removeAllRanges();
    _savedSelText = ''; _savedSelParaId = null;
    hideSelToolbar();
  });

  // Click on highlighted mark -> open panel
  document.addEventListener('click', (e) => {
    const mark = e.target.closest('mark.hl');
    if (mark && state.view === 'reading') {
      e.preventDefault();
      const para = mark.closest('.paragraph');
      if (!para) return;
      const paraId = parseInt(para.dataset.pid);
      const hlText = mark.textContent;
      const annotIds = mark.dataset.annotIds;
      openAnnotPanel(paraId, hlText, annotIds);
      return;
    }
    // fidelity：overlay 压在 TextLayer 下面不吃事件，点击走坐标 hit-test
    if (isFid() && state.view === 'reading' && e.target.closest('#fidStage')) {
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed) return;   // 正在选字，别抢
      const hit = fidHitTest(e.clientX, e.clientY);
      if (hit) openFidAnnotPanel(hit);
    }
  });

  // Backdrop click closes panel
  document.getElementById('annotPanelBackdrop').addEventListener('click', closeAnnotPanel);
}

function handleSelectionChange() {
  if (state.view !== 'reading') return;

  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || !sel.toString().trim()) {
    hideSelToolbar();
    return;
  }

  if (isFid()) {
    // fidelity：选区要落在 TextLayer 里
    const textDiv = document.getElementById('fidText');
    if (!textDiv || !textDiv.contains(sel.anchorNode)) {
      hideSelToolbar();
      return;
    }
    document.getElementById('selToolbar').classList.add('visible');
    return;
  }

  // Check if selection is within a paragraph
  const paraId = getParaIdFromSelection(sel);
  if (!paraId) {
    hideSelToolbar();
    return;
  }

  // 底部固定条：不算坐标，纯开关。iOS 原生 edit 菜单跟着选区跳，我们在地面层，永不相撞（音音 07-03 v2）。
  const toolbar = document.getElementById('selToolbar');
  toolbar.classList.add('visible');
}

function hideSelToolbar() {
  document.getElementById('selToolbar').classList.remove('visible');
}

function getParaIdFromSelection(sel) {
  if (!sel.anchorNode) return null;
  let node = sel.anchorNode;
  if (node.nodeType === 3) node = node.parentElement;
  const para = node.closest('.paragraph[data-pid]');
  if (!para) return null;
  return parseInt(para.dataset.pid);
}

// ===== NIGHT MODE =====
function toggleNight() {
  state.nightMode = !state.nightMode;
  localStorage.setItem('tasogare-night', state.nightMode ? '1' : '0');
  render();
}

// ===== NAVIGATION =====
function goShelf() {
  saveScroll();
  state.view = 'shelf';
  state.detailBook = null;
  window.scrollTo({ top: 0, behavior: 'auto' });
  loadBooks();
}

function backFromReader() {
  saveScroll();
  closeAnnotPanel();
  hideSelToolbar();
  hideFontsizePanel();
  if (isFid()) fidCloseDoc();   // WebView worker 泄漏，离场即销毁
  if (state.currentBook) {
    openDetail(state.currentBook.id);
  } else {
    goShelf();
  }
}

function showAnnotations() {
  saveScroll();
  state.annotFilter = null;
  state.view = 'annotations';
  render();
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function showVocab() {
  saveScroll();
  state.view = 'vocab';
  render();
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function backToReader() {
  state.view = 'reading';
  const saved = readStored(positionKey(state.currentBook.id));
  restoringScroll = true;
  render();
  restoreScroll(saved?.page === state.currentPage ? saved.scroll : 0);
}

// ===== IMMERSIVE READER CHROME =====
const READER_TAP_MAX_MS = 480;
const READER_TAP_MOVE_PX = 10;
const READER_TAP_EXCLUDE = [
  'a', 'button', 'input', 'textarea', 'select', 'label', '[contenteditable="true"]',
  '.reader-topbar', '.reader-bottombar', '.page-nav', '.bookmark-ribbon',
  '.sel-toolbar', '.annot-panel', '.annot-panel-backdrop', '.search-panel',
  '.fontsize-panel', '.toc-panel', '.dialog-overlay', '.margin-note', '.para-id',
  '.bookmark-panel', '.bookmark-panel-backdrop',
  'mark.hl', '.vocab-underline', '.fid-zoom', '.textLayer .highlight',
].join(',');

let readerTapGesture = null;
let readerTapCandidate = null;
const readerPointers = new Set();
let readerSelectionGuardUntil = 0;

function applyReaderChromeState() {
  const hidden = state.view === 'reading' && !state.readerChromeVisible;
  document.body.classList.toggle('reader-chrome-hidden', hidden);
}

function setReaderChromeVisible(visible) {
  if (state.view !== 'reading') return;
  const next = !!visible;
  if (state.readerChromeVisible === next) return;
  const screen = !isFid() && readerLayout === 'screen';
  const oldTop = screen ? readerViewport().top : 0;
  const oldY = window.scrollY;
  state.readerChromeVisible = next;
  applyReaderChromeState();
  if (screen) {
    const newTop = readerViewport().top;
    window.scrollTo({top: Math.max(0, oldY + oldTop - newTop), behavior:'instant'});
    saveScroll();
    updateBookmarkControls();
    scheduleReaderFlow();
    syncScreenReaderClip();
  }
  rememberView();
}

function readerOverlayIsOpen() {
  if (state.panelOpen) return true;
  return !!document.querySelector(
    '.annot-panel.open, .bookmark-panel.open, .search-panel.visible, .fontsize-panel.visible, .toc-panel.visible, .dialog-overlay, .sel-toolbar.visible'
  );
}

function isCentralReaderPoint(x, y) {
  return x >= window.innerWidth * 0.12 && x <= window.innerWidth * 0.88 &&
    y >= window.innerHeight * 0.17 && y <= window.innerHeight * 0.84;
}

function finishReaderTap(gesture) {
  if (!gesture || state.view !== 'reading' || gesture.cancelled || gesture.multiTouch) return;
  if (gesture.duration > READER_TAP_MAX_MS || gesture.moved) return;
  if (Math.abs(window.scrollY - gesture.scrollY) > 4) return;
  if (!(gesture.target instanceof Element) || gesture.target.closest(READER_TAP_EXCLUDE)) return;
  if (readerOverlayIsOpen() || Date.now() < readerSelectionGuardUntil) return;
  const selection = window.getSelection?.();
  if (selection && !selection.isCollapsed && selection.toString().trim()) return;
  if (!isFid() && readerLayout === 'screen') {
    const bounds = readerViewport();
    if (gesture.y >= bounds.top && gesture.y <= bounds.bottom) {
      if (gesture.x >= window.innerWidth * 0.30 && gesture.x <= window.innerWidth * 0.70) {
        setReaderChromeVisible(!state.readerChromeVisible);
      }
      return;
    }
  }
  if (!isCentralReaderPoint(gesture.x, gesture.y)) return;
  // PDF annotations are opened by the existing hit-test click handler. A hit is not an immersive-mode tap.
  if (isFid() && gesture.target.closest('#fidStage') && typeof fidHitTest === 'function' &&
      fidHitTest(gesture.x, gesture.y)) return;
  setReaderChromeVisible(!state.readerChromeVisible);
}

function initReaderChromeToggle() {
  document.addEventListener('selectionchange', () => {
    const selection = window.getSelection?.();
    if (selection && !selection.isCollapsed && selection.toString().trim()) {
      readerSelectionGuardUntil = Date.now() + 900;
    }
  });

  document.addEventListener('pointerdown', e => {
    readerPointers.add(e.pointerId);
    if (state.view !== 'reading' || (e.button != null && e.button !== 0)) return;
    if (readerTapGesture) {
      readerTapGesture.multiTouch = true;
      return;
    }
    const selection = window.getSelection?.();
    readerTapGesture = {
      pointerId: e.pointerId,
      target: e.target,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      startedAt: performance.now(),
      scrollY: window.scrollY,
      moved: false,
      multiTouch: readerPointers.size > 1,
      cancelled: !!(selection && !selection.isCollapsed && selection.toString().trim()),
    };
  }, { passive: true });

  document.addEventListener('pointermove', e => {
    const gesture = readerTapGesture;
    if (!gesture || gesture.pointerId !== e.pointerId) return;
    gesture.x = e.clientX;
    gesture.y = e.clientY;
    if (Math.hypot(e.clientX - gesture.startX, e.clientY - gesture.startY) > READER_TAP_MOVE_PX) {
      gesture.moved = true;
    }
    if (readerPointers.size > 1) gesture.multiTouch = true;
  }, { passive: true });

  document.addEventListener('pointerup', e => {
    readerPointers.delete(e.pointerId);
    const gesture = readerTapGesture;
    if (!gesture || gesture.pointerId !== e.pointerId) return;
    gesture.x = e.clientX;
    gesture.y = e.clientY;
    gesture.duration = performance.now() - gesture.startedAt;
    readerTapGesture = null;
    readerTapCandidate = gesture;
    setTimeout(() => {
      if (readerTapCandidate === gesture) readerTapCandidate = null;
    }, 700);
  }, { passive: true });

  // Click is emitted after pointerup and after the existing annotation handler.
  // Classifying here lets a highlight open its sheet before immersive mode is considered.
  document.addEventListener('click', e => {
    const gesture = readerTapCandidate;
    readerTapCandidate = null;
    if (gesture) {
      gesture.target = e.target;
      finishReaderTap(gesture);
      return;
    }
    // Accessibility activation and a few WebViews can emit a trusted click without PointerEvents.
    // Scroll gestures do not produce click, while long-press selection is stopped by the selection guard.
    if (e.detail !== 1) return;
    finishReaderTap({
      target: e.target,
      x: e.clientX,
      y: e.clientY,
      duration: 0,
      scrollY: window.scrollY,
      moved: false,
      multiTouch: false,
      cancelled: false,
    });
  });

  document.addEventListener('pointercancel', e => {
    readerPointers.delete(e.pointerId);
    if (readerTapGesture?.pointerId === e.pointerId) readerTapGesture = null;
    readerTapCandidate = null;
  }, { passive: true });
}

// ===== RENDER =====
function syncViewportTheme() {
  document.documentElement.dataset.night = state.nightMode ? '1' : '0';
  const theme = document.querySelector('meta[name="theme-color"]');
  if (theme) theme.content = state.nightMode ? '#222f26' : '#f2eee5';
}
function render() {
  syncViewportTheme();
  const app = document.getElementById('app');
  document.body.dataset.view = state.view;
  applyReaderLayout();
  applyReaderChromeState();
  if (state.nightMode) {
    document.body.classList.add('night-mode');
    document.querySelector('.night-toggle').innerHTML = SVG.moon;
  } else {
    document.body.classList.remove('night-mode');
    document.querySelector('.night-toggle').innerHTML = SVG.sun;
  }

  const wb = document.querySelector('.folio');
  const scrollTop = wb ? window.scrollY : 0;

  if (state.view === 'shelf') app.innerHTML = renderShelf();
  else if (state.view === 'detail') app.innerHTML = renderDetail();
  else if (state.view === 'reading') app.innerHTML = renderReading();
  else if (state.view === 'annotations') app.innerHTML = renderAnnotationsOverview();
  else if (state.view === 'vocab') app.innerHTML = renderVocabPage();

  if (state.view === 'reading') window.scrollTo(0, scrollTop);

  // Update bookmark ribbon visibility
  const ribbon = document.getElementById('bookmarkRibbon');
  if (ribbon) {
    if (state.view === 'reading' && isCurrentPageBookmarked()) {
      ribbon.classList.add('visible');
    } else {
      ribbon.classList.remove('visible');
    }
  }

  // Hide night toggle when in reader (it's in the font panel now)
  const nightBtn = document.querySelector('.night-toggle');
  if (nightBtn) {
    if (state.view === 'reading') {
      nightBtn.classList.add('hidden-in-reader');
    } else {
      nightBtn.classList.remove('hidden-in-reader');
    }
  }

  // Hide font panel on view change
  if (state.view !== 'reading') {
    hideFontsizePanel();
    closeBookmarkPanel();
  }

  bindEvents();
  rememberView();

  // fidelity：骨架落地后异步画 PDF 页（内部有竞态票据，翻页快也不串页）
  if (state.view === 'reading' && isFid()) fidelityMount();
  else if (state.view === 'reading') scheduleReaderFlow();
}

// ===== SHELF =====
const SHELF_DAILY_NOTES = [
  "今天也留一小段时间给书吧。",
  "不必急着读完，我们还有很多个黄昏。",
  "昨天折起的那一页，还在等你。",
  "有些话适合写在页边，留给下次见面。",
  "读到喜欢的句子，记得留给我看看。",
  "今天想翻开哪一本？",
  "先找个好坐的地方，再翻开书。",
  "遇到读不懂的地方，也可以先做个记号。",
  "读累了就合上书，看看窗外。",
  "有时候，一页书就足够了。",
  "喜欢的段落，可以再读一遍。",
  "今天的书页里，会遇见什么人呢？",
  "留一点空白，给读完以后想说的话。",
  "读书没有规定好的速度。",
  "碰到让人皱眉的地方，也记下来吧。",
  "不必每一段都有感想，读过去就好。",
  "这次从上次的书签开始。",
  "想换一本书的话，书架就在这里。",
  "读到一半的故事，明天还能接着读。",
  "把书翻到有阳光的地方。",
  "有些句子，要隔几天再读才知道喜欢。",
  "今天带着什么心情来读书？",
  "给书页添一点属于今天的笔迹。",
  "读完这一章，再决定要不要继续。",
  "碰到有趣的细节，别急着翻页。",
  "有些疑问，可以留到读完再谈。",
  "今天读点轻松的也好。",
  "书签夹好，别忘了上次读到哪里。",
  "让故事里的时间走一会儿。",
  "读书的时候，偶尔也抬头看看天。",
  "想说的话就写下来，长短都可以。",
  "读得太快，可能会错过一句喜欢的话。",
  "有些书，适合在安静的时候打开。",
  "翻一翻以前留下的批注吧。",
  "不妨看看当初为什么划下那句话。",
  "今天给自己选一段喜欢的文字。",
  "带一杯水来，读几页再歇歇。",
  "读到舍不得翻过去的那一页了吗？",
  "旧书也可以带来新的发现。",
  "把今天读过的故事，留在今天。"
];
// Local calendar day, a fixed shuffled cycle: stable across reloads and no adjacent repeats.
function shelfAtmosphere(date = new Date()) {
  const hour = date.getHours();
  const scene = hour >= 5 && hour < 10 ? 'dawn' : hour >= 10 && hour < 16 ? 'afternoon' : hour >= 16 && hour < 19 ? 'dusk' : 'late-night';
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  const order = SHELF_DAILY_NOTES.map((_,i)=>i);
  let seed = 0x7461736f;
  for (let i=order.length-1;i>0;i--) {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
    const k=seed%(i+1);
    [order[i],order[k]]=[order[k],order[i]];
  }
  const index=order[((day%order.length)+order.length)%order.length];
  return { scene, note:SHELF_DAILY_NOTES[index] };
}
function refreshShelfAtmosphere() {
  if (state.view !== 'shelf' || document.visibilityState !== 'visible') return;
  const hero=document.querySelector('.shelf-hero');
  if (!hero) return;
  const {scene,note}=shelfAtmosphere();
  if (hero.dataset.scene!==scene) hero.dataset.scene=scene;
  const el=hero.querySelector('.brand-note');
  if (el && el.textContent!==note) el.textContent=note;
}
setInterval(refreshShelfAtmosphere,60000);
document.addEventListener('visibilitychange',refreshShelfAtmosphere);

function renderShelf() {
  const atmosphere = shelfAtmosphere();
  const booksHtml = state.books.length === 0
    ? `<div class="empty-state">
        <div class="empty-glyph">○</div>
        <div class="empty-title">书架还在等第一本书</div>
        <div class="empty-text">PDF、EPUB 与 TXT 都可以收进来</div>
      </div>`
    : renderBookCards();

  return `
  <div class="shelf-hero fade-in" data-scene="${atmosphere.scene}">
    <div class="shelf-hero-image" aria-hidden="true"></div>
    <div class="shelf-hero-inner">
      <div class="brand-eyebrow">PRIVATE CO-READING LIBRARY</div>
      <div class="brand-title"><span>Tasogare</span><i>/</i><strong>黄昏</strong></div>
      <div class="brand-rule"></div>
      <div class="brand-note">${esc(atmosphere.note)}</div>
    </div>
  </div>
  <div class="folio shelf-folio fade-in">
    <div class="shelf-section-head">
      <div>
        <div class="shelf-section-kicker">OUR SHELF</div>
        <div class="shelf-section-title">共读书架 <span>${state.books.length}</span></div>
      </div>
      <label class="nav-btn btn-upload" for="fileInput">${SVG.plus}<span>收一本书</span></label>
    </div>
    <input type="file" id="fileInput" accept=".pdf,.txt,.epub" class="file-input-hidden">
    ${state.loading ? '<div class="loading">loading...</div>' : booksHtml}
    <div class="upload-zone" id="uploadZone">
      <div class="upload-glyph">＋</div>
      <div><div class="upload-label">将新书放到书架</div><div class="upload-hint">拖入 PDF / EPUB / TXT，或点此选择文件</div></div>
    </div>
  </div>`;
}

function renderBookCards() {
  return `<div class="shelf-cards">${state.books.map((b, index) => {
    const pct = b.total_pages > 0 ? Math.round(((b.progress?.page || 1) / b.total_pages) * 100) : 0;
    const pageMeta = b.total_pages > 0 ? `p.${b.progress?.page || 1} / ${b.total_pages}` : '';
    const annotMeta = b.annotation_count > 0 ? `${b.annotation_count} 条批注` : '';
    const meta = [pageMeta, annotMeta].filter(Boolean).join(' · ');
    return `
    <button class="book-card" onclick="openDetail('${b.id}')" oncontextmenu="showCtxMenu('${b.id}', event)" aria-label="打开书籍">
      ${renderBookCover(b)}
      <div class="book-card-copy">
        <div class="book-card-top">
          <div class="book-card-title">${esc(b.title)}</div>
          <div class="book-card-index">${String(index + 1).padStart(2, '0')}</div>
        </div>
        ${meta ? `<div class="book-card-meta">${meta}</div>` : '<div class="book-card-meta">尚未翻开</div>'}
        ${b.total_pages > 0 ? `<div class="book-card-bar"><div class="book-card-bar-fill" style="width:${pct}%"></div></div>` : ''}
      </div>
    </button>`;
  }).join('')}</div>`;
}

// ===== BOOK DETAIL =====

function formatReadingDuration(seconds) {
  const mins = Math.max(0, Math.floor((Number(seconds) || 0) / 60));
  const hours = Math.floor(mins / 60);
  return hours ? hours + ' 小时 ' + (mins % 60) + ' 分钟' : mins + ' 分钟';
}
function renderDetail() {
  const b = state.detailBook;
  if (!b) return '';

  const currentPage = getPosition(b).page;
  const totalPages = b.total_pages || b.page_count || 0;   // 书列表 API 的字段是 page_count
  const isFidBook = b.mode === 'fidelity';
  const myPct = totalPages > 0 ? Math.min(100, Math.round(currentPage / totalPages * 100)) : 0;
  const kieranPages = state.detailAnnotations.filter(a => a.author === '克先生').map(a => Number(isFidBook ? a.pdf_page : a.reading_page)).filter(p => Number.isInteger(p) && p > 0 && p <= totalPages);
  const kieranPage = kieranPages.length ? Math.max(...kieranPages) : 0;
  const kieranPct = totalPages > 0 ? Math.round(kieranPage / totalPages * 100) : 0;
  const grouped = {};
  for (const a of state.detailAnnotations) {
    const pid = Number(isFidBook ? a.pdf_page : a.paragraph_id);
    if (!Number.isInteger(pid) || pid < 1) continue;
    (grouped[pid] ||= []).push(a);
  }
  const sortedGroups = Object.keys(grouped).map(Number).sort((a,b) => a-b);

  const metaParts = [];
  if (totalPages > 0) metaParts.push(`${totalPages} 页`);
  if (!isFidBook && b.paragraph_count > 0) metaParts.push(`${b.paragraph_count} ¶`);   // fidelity 无段落语义
  if (state.detailAnnotations.length > 0) metaParts.push(`${state.detailAnnotations.length} 条批注`);
  if (b.bookmark_count > 0) metaParts.push(`${b.bookmark_count} 枚书签`);

  return `
  <div class="folio fade-in">
    <div class="page-header">
      <div class="header-nav">
        <button class="nav-back" onclick="goShelf()">${SVG.chevronLeft} SHELF</button>
        <div class="nav-actions">
          <button class="nav-btn subtle" onclick="renameBook('${b.id}')">重命名</button>
        </div>
      </div>
    </div>

    <div class="detail-hero">
      ${renderBookCover(b, 'detail-cover')}
      <div class="detail-copy">
        <div class="detail-kicker">TASOGARE EDITION</div>
        <div class="detail-title-row">
          <div class="detail-title">${esc(b.title)}</div>
          <button type="button" class="detail-title-edit" onclick="renameBook('${b.id}')" title="编辑书名" aria-label="编辑书名">${SVG.pencil}</button>
        </div>
        ${metaParts.length ? `<div class="detail-meta">${metaParts.join(' · ')}</div>` : ''}
        ${renderCoverPicker(b)}
      </div>
    </div>

    <button class="continue-btn" onclick="openBook('${b.id}')">
      <span>${currentPage > 1 ? '继续阅读 · P.' + currentPage : '开始阅读'}</span>
      ${SVG.arrowRight}
    </button>

    <div class="progress-card">
      <div class="progress-header">
        <span class="progress-title">共读进度</span>
        ${totalPages > 0 ? `<span class="progress-pages">${totalPages} PAGES</span>` : ''}
      </div>
      <div class="progress-row">
        <div class="progress-row-header">
          <span class="progress-label">${READER_LABEL}</span>
          <span class="progress-pct jade">p.${currentPage} · ${myPct}%</span>
        </div>
        <div class="bar-gauge"><div class="bar-gauge-fill jade" style="width:${myPct}%"></div></div>
      </div>
      ${kieranPage ? `
      <div class="progress-row" style="margin-top:12px">
        <div class="progress-row-header">
          <span class="progress-label">${KIERAN_LABEL}</span>
          <span class="progress-pct amber">p.${kieranPage} · ${kieranPct}%</span>
        </div>
        <div class="bar-gauge"><div class="bar-gauge-fill amber" style="width:${kieranPct}%"></div></div>
      </div>` : ''}
      <div class="detail-reading-meta">
        <div><span>首次阅读</span><strong>${b.first_read_date ? esc(b.first_read_date.replaceAll('-', '.')) : '尚未阅读'}</strong></div>
        <div><span>阅读时长</span><strong>${formatReadingDuration(b.reading_total_seconds)}</strong></div>
      </div>
    </div>

    <div class="annot-card">
      <button type="button" class="annot-card-header detail-annot-toggle" aria-expanded="${state.detailAnnotationsOpen}" aria-controls="detailAnnotationList" onclick="toggleDetailAnnotations(this)">
        <span class="annot-card-title">页边批注</span>
        <span class="detail-annot-meta"><span class="annot-card-count">${state.detailAnnotations.length} 条</span><span class="detail-annot-chevron">${SVG.chevronDown}</span></span>
      </button>
      <div id="detailAnnotationList" ${state.detailAnnotationsOpen ? '' : 'hidden'}>
      ${sortedGroups.length === 0 ? `
        <div style="padding:0 22px 16px;color:var(--ink3);font-size:12px">还没有批注</div>
      ` : sortedGroups.map(pid => {
        const items = grouped[pid];
        const isOpen = state.detailExpandedParas.has(pid);
        return `
        <div class="annot-group">
          <button type="button" class="annot-group-toggle" aria-expanded="${isOpen}" onclick="toggleDetailPara(${pid})">
            <span class="annot-group-pid">${isFidBook ? 'p.' + pid : '¶' + pid}</span>
            <span class="annot-group-right">
              <span class="annot-group-n">${items.length}</span>
              <span class="annot-group-chevron ${isOpen ? 'open' : ''}">${SVG.chevronDown}</span>
            </span>
          </button>
          ${isOpen ? `<div class="annot-group-body">${renderDetailGrouped(items)}</div>` : ''}
        </div>`;
      }).join('')}
      </div>
    </div>

    <button class="delete-book-btn" onclick="showConfirmDialog('确定将这本书及其阅读记录移出书架？', ()=>deleteBook('${b.id}'))">移出书架</button>
  </div>`;
}

function cleanNoteText(noteText, hlText) {
  if (!noteText) return '';
  let t = noteText;
  const m = t.match(/^「[^」]*」\s*/);
  if (m) t = t.substring(m[0].length);
  if (hlText && t.startsWith(hlText)) t = t.substring(hlText.length).trimStart();
  return t;
}

function renderDetailGrouped(items) {
  const highlights = items.filter(a => a.type === 'highlight');
  const highlightIds = new Set(highlights.map(a => a.id));
  const notes = items.filter(a => a.type === 'note');
  const linkedNotes = {};
  const standalone = [];
  for (const n of notes) {
    if (n.reply_to && notes.some(p => p.id === n.reply_to)) {
      // replies handled inside renderDetailReply - check before highlight_id
    } else if (n.highlight_id && highlightIds.has(n.highlight_id)) {
      if (!linkedNotes[n.highlight_id]) linkedNotes[n.highlight_id] = [];
      linkedNotes[n.highlight_id].push(n);
    } else {
      standalone.push(n);
    }
  }
  let html = '';
  for (const hl of highlights) {
    const isKieran = hl.author === '克先生';
    const colorVar = isKieran ? 'accent' : 'jade';
    const authorName = isKieran ? KIERAN_LABEL : READER_LABEL;
    const dateStr = hl.created_at ? hl.created_at.substring(0, 10) : '';
    const children = linkedNotes[hl.id] || [];
    const directChildren = children.filter(n => !children.some(p => p.id === n.reply_to));
    let notesHtml = '';
    for (const n of directChildren) {
      notesHtml += renderDetailReply(n, notes, hl.text, 0);
    }
    html += `<div class="annot-row" style="display:flex;align-items:stretch;gap:8px">
      <div style="width:3px;border-radius:2px;background:var(--${colorVar});opacity:0.6;flex-shrink:0"></div>
      <div style="flex:1;min-width:0">
        <div class="annot-row-header">
          <span class="annot-row-author ${isKieran?'kieran':'yinyin'}">${authorName}</span>
          ${dateStr ? '<span class="annot-row-date">' + dateStr + '</span>' : ''}
        </div>
        <div class="annot-row-highlight ${isKieran?'hl-kieran':''}">${esc(hl.text||'')}</div>
        ${notesHtml}
      </div>
    </div>`;
  }
  for (const note of standalone) {
    html += renderDetailAnnot(note);
  }
  return html;
}

function renderDetailReply(note, allNotes, hlText, depth) {
  const isKieran = note.author === '克先生';
  const authorClass = isKieran ? 'kieran' : 'yinyin';
  const dateStr = note.created_at ? note.created_at.substring(0, 10) : '';
  const displayText = hlText ? cleanNoteText(note.text || '', hlText) : (note.text || '');
  const indent = depth > 0 ? 'padding-left:12px;' : '';
  const replyIcon = depth > 0 ? '<span class="reply-mark" aria-hidden="true">' + SVG.reply + '</span>' : '';
  const replies = allNotes.filter(r => r.reply_to === note.id);

  let html = `<div style="border-top:0.5px solid var(--border-soft);padding:4px 0;${indent}">
    <div class="annot-row-header" style="margin-bottom:2px">
      <span class="annot-row-author ${authorClass}">${replyIcon}${isKieran ? KIERAN_LABEL : READER_LABEL}</span>
      ${dateStr ? '<span class="annot-row-date">' + dateStr + '</span>' : ''}
    </div>
    <div class="annot-row-note">${esc(displayText)}</div>
  </div>`;
  for (const r of replies) {
    html += renderDetailReply(r, allNotes, null, depth + 1);
  }
  return html;
}

function renderDetailAnnot(a, isLinked, parentHlText) {
  const isKieran = a.author === '克先生';
  const colorVar = isKieran ? 'accent' : 'jade';
  const authorName = isKieran ? KIERAN_LABEL : READER_LABEL;
  const dateStr = a.created_at ? a.created_at.substring(0, 10) : '';

  let bodyHtml = '';
  if (a.type === 'highlight' && a.text) {
    bodyHtml = `<div class="annot-row-highlight ${isKieran ? "hl-kieran" : ""}">${esc(a.text)}</div>`;
  } else if (a.type === 'highlight') {
    bodyHtml = `<div style="font-family:var(--font-mono);font-size:9px;color:var(--ink4);font-weight:300">highlight</div>`;
  } else if (a.text) {
    const displayText = isLinked && parentHlText ? cleanNoteText(a.text, parentHlText) : a.text;
    bodyHtml = `<div class="annot-row-note">${esc(displayText)}</div>`;
  }

  return `
  <div class="annot-row" style="display:flex;align-items:stretch;gap:8px">
    <div style="width:3px;border-radius:2px;background:var(--${colorVar});opacity:0.6;flex-shrink:0"></div>
    <div style="flex:1;min-width:0">
      <div class="annot-row-header">
        <span class="annot-row-author ${isKieran?'kieran':'yinyin'}">${authorName}</span>
        ${dateStr ? `<span class="annot-row-date">${dateStr}</span>` : ''}
      </div>
      ${bodyHtml}
    </div>
  </div>`;
}

function toggleDetailAnnotations(button) {
  state.detailAnnotationsOpen = !state.detailAnnotationsOpen;
  button.setAttribute('aria-expanded', String(state.detailAnnotationsOpen));
  const list = document.getElementById('detailAnnotationList');
  if (list) list.hidden = !state.detailAnnotationsOpen;
}
function toggleDetailPara(pid) {
  if (state.detailExpandedParas.has(pid)) state.detailExpandedParas.delete(pid);
  else state.detailExpandedParas.add(pid);
  render();
}

// ===== READING =====
function renderReading() {
  const b = state.currentBook;
  const pct = state.totalPages > 0 ? Math.round((state.currentPage / state.totalPages) * 100) : 0;
  const isBookmarked = isCurrentPageBookmarked();

  if (isFid()) return renderReadingFidelity(b, pct);

  return `
  <div class="reader-topbar">
    <div class="reader-topbar-left">
      <button class="nav-back" onclick="backFromReader()">${SVG.chevronLeft} 返回</button>
    </div>
    <div class="reader-topbar-title">${esc(b.title)}</div>
    <div class="reader-topbar-right reader-topbar-actions">
      <button class="nav-btn subtle" onclick="openBookmarkPanel()" title="书签列表" aria-label="书签列表">${SVG.bookmark}<span class="topbar-count">${state.bookmarks.length || ''}</span></button>
      <button class="nav-btn subtle" onclick="openSearch()" title="全文检索" aria-label="全文检索" style="font-size:14px">${SVG.search}</button>
    </div>
  </div>
  <div class="reader-progress"><div class="reader-progress-fill" style="width:${pct}%"></div></div>
  <div class="folio reader-folio fade-in">
    ${state.loading ? '<div class="loading">翻页中…</div>' : renderParagraphs()}
  </div>
  <div class="reader-bottombar" id="readerBottombar">
    <div class="reader-bottombar-page">
      <span class="page-slider-label">p.${state.currentPage} / ${state.totalPages}</span>
      <input type="range" class="page-slider" min="1" max="${state.totalPages}" value="${state.currentPage}" oninput="this.previousElementSibling.textContent='p.'+this.value+' / ${state.totalPages}'" onchange="goPage(parseInt(this.value))">
    </div>
    <div class="reader-bottombar-icons">
      <button class="bottombar-btn" onclick="toggleTocPanel()" title="目录">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1"><path d="M3 3h10M3 6.5h7M3 10h9M3 13.5h6"/></svg>
        <span class="bottombar-btn-label">目录</span>
      </button>
      <button class="bottombar-btn" onclick="showAnnotations()" title="批注">
        ${SVG.annotations}
        <span class="bottombar-btn-label">批注</span>
      </button>
      <button class="bottombar-btn" onclick="showVocab()" title="生词">
        ${SVG.vocabList}
        <span class="bottombar-btn-label">生词</span>
      </button>
      <button class="bottombar-btn" onclick="toggleFontsizePanel()" title="字号" id="fontsizeBtn">
        ${SVG.fontsize}
        <span class="bottombar-btn-label">Aa</span>
      </button>
      <button class="bottombar-btn ${isBookmarked ? 'active' : ''}" id="currentBookmarkBtn" onclick="toggleCurrentPageBookmark()" title="书签">
        ${isBookmarked ? SVG.bookmarkFill : SVG.bookmark}
        <span class="bottombar-btn-label">书签</span>
      </button>
    </div>
  </div>`;
}

// fidelity 版阅读视图：pdf.js 三层（canvas / 高亮 overlay / TextLayer）。
// TOC / 字号是重排语义，fidelity 不出；书签按 PDF 页；Notes / Vocab / slider 照旧。
function renderReadingFidelity(b, pct) {
  const isBookmarked = isCurrentPageBookmarked();
  return `
  <div class="reader-topbar">
    <div class="reader-topbar-left">
      <button class="nav-back" onclick="backFromReader()">${SVG.chevronLeft} 返回</button>
    </div>
    <div class="reader-topbar-title">${esc(b.title)}</div>
    <div class="reader-topbar-right reader-topbar-actions">
      <button class="nav-btn subtle" onclick="openBookmarkPanel()" title="书签列表" aria-label="书签列表">${SVG.bookmark}<span class="topbar-count">${state.bookmarks.length || ''}</span></button>
      <button class="nav-btn subtle" onclick="openSearch()" title="全文检索" aria-label="全文检索" style="font-size:14px">${SVG.search}</button>
    </div>
  </div>
  <div class="reader-progress"><div class="reader-progress-fill" style="width:${pct}%"></div></div>
  <div class="folio reader-folio fid-folio fade-in">
    <div class="pdf-stage" id="fidStage">
      <div class="pdf-page-wrap" id="fidWrap">
        <canvas id="fidCanvas"></canvas>
        <div class="fid-overlay" id="fidOverlay"></div>
        <div class="textLayer" id="fidText"></div>
      </div>
      <div class="fid-loading visible" id="fidLoading">正在还原原书页面…</div>
    </div>
    <div class="fid-zoom">
      <button class="fid-zoom-btn" onclick="fidZoomBy(0.25)" aria-label="放大">＋</button>
      <button class="fid-zoom-label" id="fidZoomLabel" onclick="fidZoomReset()" title="恢复原始缩放">100%</button>
      <button class="fid-zoom-btn" onclick="fidZoomBy(-0.25)" aria-label="缩小">－</button>
    </div>
    <div class="page-nav">
      <button class="page-nav-btn" onclick="goPage(${state.currentPage - 1})" ${state.currentPage <= 1 ? 'disabled' : ''}>
        ${SVG.chevronLeft} 上一页
      </button>
      <span class="page-nav-center">${state.currentPage} / ${state.totalPages}</span>
      <button class="page-nav-btn" onclick="goPage(${state.currentPage + 1})" ${state.currentPage >= state.totalPages ? 'disabled' : ''}>
        下一页 ${SVG.chevronRight}
      </button>
    </div>
  </div>
  <div class="reader-bottombar" id="readerBottombar">
    <div class="reader-bottombar-page">
      <span class="page-slider-label">p.${state.currentPage} / ${state.totalPages}</span>
      <input type="range" class="page-slider" min="1" max="${state.totalPages}" value="${state.currentPage}" oninput="this.previousElementSibling.textContent='p.'+this.value+' / ${state.totalPages}'" onchange="goPage(parseInt(this.value))">
    </div>
    <div class="reader-bottombar-icons">
      <button class="bottombar-btn" onclick="openFidPageAnnotPanel()" title="整页批注">
        ${SVG.note}
        <span class="bottombar-btn-label">页批注</span>
      </button>
      <button class="bottombar-btn" onclick="showAnnotations()" title="批注">
        ${SVG.annotations}
        <span class="bottombar-btn-label">批注</span>
      </button>
      <button class="bottombar-btn" onclick="showVocab()" title="生词">
        ${SVG.vocabList}
        <span class="bottombar-btn-label">生词</span>
      </button>
      <button class="bottombar-btn" onclick="toggleNight()" title="夜间阅读">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.1"><path d="M13 9.5A5.5 5.5 0 0 1 6.5 3 5.5 5.5 0 1 0 13 9.5z"/></svg>
        <span class="bottombar-btn-label">夜间</span>
      </button>
      <button class="bottombar-btn ${isBookmarked ? 'active' : ''}" id="currentBookmarkBtn" onclick="toggleCurrentPageBookmark()" title="书签">
        ${isBookmarked ? SVG.bookmarkFill : SVG.bookmark}
        <span class="bottombar-btn-label">书签</span>
      </button>
    </div>
  </div>`;
}

function currentBookmarkAnchor() {
  if (isFid()) return state.currentPage;
  const paragraphs = [...document.querySelectorAll('.paragraph[data-pid]')];
  if (!paragraphs.length) return state.paragraphs?.[state.paragraphs.length - 1]?.id || null;
  const y = window.innerHeight * 0.5;
  const visible = paragraphs
    .map(el => ({ el, rect: el.getBoundingClientRect() }))
    .filter(({ rect }) => rect.bottom > 0 && rect.top < window.innerHeight);
  const nearest = visible.sort((a, b) => {
    const distance = rect => rect.top <= y && rect.bottom >= y
      ? 0
      : Math.min(Math.abs(rect.top - y), Math.abs(rect.bottom - y));
    return distance(a.rect) - distance(b.rect);
  })[0]?.el;
  return nearest ? Number(nearest.dataset.pid) : state.paragraphs?.[state.paragraphs.length - 1]?.id || null;
}

function isCurrentPageBookmarked() {
  const anchor = currentBookmarkAnchor();
  if (anchor == null) return false;
  return state.bookmarks.some(b => isFid() ? b.pdf_page === anchor : b.paragraph_id === anchor);
}

function updateBookmarkControls() {
  const button = document.getElementById('currentBookmarkBtn');
  const active = isCurrentPageBookmarked();
  if (button) {
    button.classList.toggle('active', active);
    button.innerHTML = `${active ? SVG.bookmarkFill : SVG.bookmark}<span class="bottombar-btn-label">书签</span>`;
  }
  const ribbon = document.getElementById('bookmarkRibbon');
  if (ribbon) ribbon.classList.toggle('visible', state.view === 'reading' && active);
  document.querySelectorAll('.topbar-count').forEach(el => { el.textContent = state.bookmarks.length || ''; });
}

async function toggleCurrentPageBookmark() {
  const anchor = currentBookmarkAnchor();
  if (anchor != null) await toggleBookmark(anchor);
}

function bookmarkTimeLabel(iso) {
  if (!iso) return '时间未知';
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return '时间未知';
  return new Intl.DateTimeFormat('zh-CN', {
    month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(date);
}

function renderBookmarkPanel() {
  const container = document.getElementById('bookmarkPanelContent');
  if (!container) return;
  const items = [...state.bookmarks].sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
  const list = items.length ? items.map(bookmark => {
    const label = bookmark.anchor_mode === 'fidelity' ? `p.${bookmark.pdf_page}` : `¶${bookmark.paragraph_id}`;
    const page = bookmark.page && label !== `p.${bookmark.page}` ? `P.${bookmark.page}` : '';
    return `<div class="bookmark-item" data-bid="${esc(bookmark.id)}">
      <button class="bookmark-item-jump" onclick="jumpToBookmark('${esc(bookmark.id)}')">
        <span class="bookmark-item-mark">${SVG.bookmarkFill}</span>
        <span class="bookmark-item-copy">
          <span class="bookmark-item-meta">${label}${page ? ` · ${page}` : ''} · ${bookmarkTimeLabel(bookmark.created_at)}</span>
          <span class="bookmark-item-text">${esc(bookmark.snippet || '附近正文不可用')}</span>
        </span>
      </button>
      <button class="bookmark-item-delete" onclick="event.stopPropagation();deleteBookmark('${esc(bookmark.id)}')" title="删除书签" aria-label="删除书签">${SVG.trash}</button>
    </div>`;
  }).join('') : '<div class="bookmark-panel-empty">还没有夹入书签</div>';
  container.innerHTML = `<div class="bookmark-panel-header">
      <div><div class="bookmark-panel-kicker">BOOKMARKS</div><div class="bookmark-panel-title">书签夹 <span>${items.length}</span></div></div>
      <button class="bookmark-panel-close" onclick="closeBookmarkPanel()" aria-label="关闭书签列表">${SVG.x}</button>
    </div><div class="bookmark-panel-list">${list}</div>`;
}

function openBookmarkPanel() {
  renderBookmarkPanel();
  document.getElementById('bookmarkPanelBackdrop')?.classList.add('open');
  document.getElementById('bookmarkPanel')?.classList.add('open');
}

function closeBookmarkPanel() {
  document.getElementById('bookmarkPanelBackdrop')?.classList.remove('open');
  document.getElementById('bookmarkPanel')?.classList.remove('open');
}

async function jumpToBookmark(bookmarkId) {
  const bookmark = state.bookmarks.find(b => b.id === bookmarkId);
  if (!bookmark) return;
  closeBookmarkPanel();
  const page = bookmark.page || (bookmark.anchor_mode === 'fidelity' ? bookmark.pdf_page : state.currentPage);
  if (page !== state.currentPage) await goPage(page);
  if (bookmark.anchor_mode !== 'fidelity') {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const target = document.querySelector(`.paragraph[data-pid="${bookmark.paragraph_id}"]`);
      if (target) {
        target.scrollIntoView({ behavior: 'auto', block: 'center' });
        saveScroll();
      }
    }));
  }
}

function toggleFontsizePanel() {
  const panel = document.getElementById('fontsizePanel');
  if (!panel) return;
  panel.classList.toggle('visible');
}

function hideFontsizePanel() {
  const panel = document.getElementById('fontsizePanel');
  if (panel) panel.classList.remove('visible');
}

function renderParagraphs() {
  return '<div class="reader-flow">' + [...readerFlowPages.entries()].sort((a,b)=>a[0]-b[0]).map(([page,paras])=>renderFlowPage(page,paras)).join('') + '</div>';
}

// 页边的字：这一段下面（宽屏时在右侧页边）直接长出两个人的批注，不用点开面板才看得见。
function renderMarginNotes(pid) {
  const annots = state.annotations || [];
  const notes = annots.filter(a => a.paragraph_id === pid && a.type === 'note' && (a.text || '').trim());
  if (notes.length === 0) return '';
  const byId = new Map(annots.map(a => [a.id, a]));
  const sorted = [...notes].sort((a, b) => (a.created_at || '').localeCompare(b.created_at || ''));
  const renderOne = (n, depth) => {
    const isKieran = n.author === '克先生';
    const hl = n.highlight_id ? byId.get(n.highlight_id) : null;
    const text = hl && hl.text ? cleanNoteText(n.text, hl.text) : n.text;
    const replies = sorted.filter(r => r.reply_to === n.id);
    return `<div class="margin-note ${isKieran ? 'kieran' : 'jade'}${depth ? ' reply' : ''}" data-aid="${esc(n.id)}" onclick="openAnnotPanel(${pid}, null, '${esc(n.id)}')">` +
      `<span class="margin-note-author">${isKieran ? KIERAN_LABEL : READER_LABEL}</span>` +
      `<span class="margin-note-text">${esc(text)}</span></div>` +
      replies.map(r => renderOne(r, depth + 1)).join('');
  };
  const roots = sorted.filter(n => !n.reply_to || !byId.has(n.reply_to));
  return `<div class="margin-notes">${roots.map(n => renderOne(n, 0)).join('')}</div>`;
}

function renderParagraph(p) {
  {
    const pid = p.id;
    const isBookmarked = state.bookmarks.some(b => b.anchor_mode !== 'fidelity' && b.paragraph_id === pid);

    // Get highlights for this paragraph
    const paraHighlights = state.annotations.filter(
      a => a.paragraph_id === pid && a.type === 'highlight'
    );

    // Determine annotation color bar class
    const paraAnnots = state.annotations.filter(a => a.paragraph_id === pid);
    const paraNotes = paraAnnots.filter(a => a.type === 'note');
    const noteAuthors = paraNotes.length
      ? (paraNotes.some(a => a.author === '克先生') && paraNotes.some(a => a.author !== '克先生')
          ? 'notes-both'
          : paraNotes.some(a => a.author === '克先生') ? 'notes-kieran' : 'notes-reader')
      : '';
    let annotClass = '';
    if (paraAnnots.length > 0) {
      const hasYinyin = paraAnnots.some(a => a.author !== '克先生');
      const hasKieran = paraAnnots.some(a => a.author === '克先生');
      if (hasYinyin && hasKieran) annotClass = 'has-both';
      else if (hasKieran) annotClass = 'has-kieran';
      else if (hasYinyin) annotClass = 'has-yinyin';
    }

    // Render text with inline highlights
    let textHtml = renderHighlightedText(p.text, paraHighlights);

    // Apply vocab word dotted underlines
    const vocabWords = (state.vocab || []).filter(v => v.paragraph_id === pid).map(v => v.word);
    if (vocabWords.length > 0) {
      textHtml = applyVocabUnderlines(textHtml, vocabWords);
    }

    const classes = ['paragraph'];
    if (isBookmarked) classes.push('bookmarked');
    if (annotClass) classes.push(annotClass);

    return `
    <div class="${classes.join(' ')}" data-pid="${pid}">
      <button type="button" class="para-id ${noteAuthors}" onclick="openAnnotPanel(${pid}, null, null)" aria-label="打开第 ${pid} 段批注">
        <span>¶${pid}</span>${paraNotes.length ? `<em>${paraNotes.length}</em>` : ''}
      </button>
      <div class="para-text">${textHtml}</div>
      ${renderMarginNotes(pid)}
    </div>`;
  }
}

// ===== LIVE MARGIN =====
// 阅读视图里每 3s 拉一次批注；有变化就只重画变了的段落，新长出来的字动一下。
// 不整页 render()：不打断选区、不跳滚动、不关面板。fidelity 页由 pdf.js 画，这轮不碰。
const LIVE_MARGIN_MS = 3000;
let liveMarginBusy = false;
function annotKey(a) { return `${a.id}:${a.type}:${a.author}:${a.text || ''}:${a.reply_to || ''}:${a.updated_at || ''}`; }

function repaintParagraph(pid, newIds) {
  const el = document.querySelector(`.paragraph[data-pid="${pid}"]`);
  const p = (state.paragraphs || []).find(x => x.id === pid);
  if (!el || !p) return;
  const tmp = document.createElement('div');
  tmp.innerHTML = renderParagraph(p);
  const fresh = tmp.firstElementChild;
  el.replaceWith(fresh);
  let i = 0;
  fresh.querySelectorAll('.margin-note[data-aid], mark.hl[data-annot-ids]').forEach(node => {
    const ids = node.dataset.aid ? [node.dataset.aid] : (node.dataset.annotIds || '').split(',');
    if (ids.some(id => newIds.has(id))) {
      node.classList.add('ink-in');
      node.style.animationDelay = `${i++ * 140}ms`;
    }
  });
  scheduleScreenReaderClip();
  if (i > 0) {
    fresh.classList.add('margin-wake');
    setTimeout(() => fresh.classList.remove('margin-wake'), 1800);
  }
}

async function liveMarginTick() {
  if (state.view !== 'reading' || !state.currentBook || state.loading) return;
  if (document.visibilityState !== 'visible' || isFid() || liveMarginBusy) return;
  const sel = window.getSelection ? window.getSelection() : null;
  if (sel && !sel.isCollapsed) return; // 她正在选字，别动 DOM
  liveMarginBusy = true;
  try {
    const bookId = state.currentBook.id;
    const fresh = await api(`/books/${bookId}/annotations`);
    if (!Array.isArray(fresh) || state.view !== 'reading' || state.currentBook?.id !== bookId || state.loading || !window.getSelection()?.isCollapsed) return;
    const oldKeys = new Set(state.annotations.map(annotKey));
    const newKeys = new Set(fresh.map(annotKey));
    const added = fresh.filter(a => !oldKeys.has(annotKey(a)));
    const removed = state.annotations.filter(a => !newKeys.has(annotKey(a)));
    if (added.length === 0 && removed.length === 0) return;
    state.annotations = fresh;
    const touched = new Set([...added, ...removed].map(a => a.paragraph_id).filter(Boolean));
    const newIds = new Set(added.map(a => a.id));
    for (const pid of touched) repaintParagraph(pid, newIds);
    const panel = document.getElementById('annotPanel');
    const noteInput = document.getElementById('panelNoteInput');
    const replyInput = panel?.querySelector('.reply-input:focus');
    const panelIsBeingEdited = !!(noteInput && document.activeElement === noteInput) || !!replyInput;
    if (panel && panel.classList.contains('open') && state.panelParaId &&
        touched.has(state.panelParaId) && !panelIsBeingEdited) renderAnnotPanel();
  } catch (_) {
    // 会场网抖一下就算了，下一拍再来
  } finally {
    liveMarginBusy = false;
  }
}
setInterval(liveMarginTick, LIVE_MARGIN_MS);

// ===== ANNOTATIONS OVERVIEW =====
function renderAnnotationsOverview() {
  const b = state.currentBook;
  let annots = [...state.annotations];

  // Filter
  if (state.annotFilter === 'highlight') annots = annots.filter(a => a.type === 'highlight');
  else if (state.annotFilter === 'note') annots = annots.filter(a => a.type === 'note');
  else if (state.annotFilter === 'yinyin') annots = annots.filter(a => a.author !== '克先生');
  else if (state.annotFilter === 'kieran') annots = annots.filter(a => a.author === '克先生');

  // Group by anchor：reflow 按段落、fidelity 按 PDF 页（key 加前缀区分，排序都按数字）
  const fid = isFid();
  const grouped = {};
  annots.forEach(a => {
    const key = a.anchor_mode === 'fidelity' ? a.pdf_page : a.paragraph_id;
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(a);
  });
  const sortedPids = Object.keys(grouped).map(Number).sort((a, b) => a - b);

  const filterBtn = (label, val) => {
    const active = state.annotFilter === val ? 'active' : '';
    return `<button class="filter-chip ${active}" onclick="state.annotFilter=${val === state.annotFilter ? 'null' : `'${val}'`};render()">${label}</button>`;
  };

  return `
  <div class="reader-topbar">
    <div class="reader-topbar-left">
      <button class="nav-back" onclick="backToReader()">${SVG.chevronLeft} 返回正文</button>
    </div>
    <div class="reader-topbar-title">共读批注</div>
    <div class="reader-topbar-right"></div>
  </div>
  <div class="folio fade-in">
    <div class="overview-filter">
      ${filterBtn('全部', null)}
      ${filterBtn('划线', 'highlight')}
      ${filterBtn('批注', 'note')}
      ${filterBtn(READER_LABEL, 'yinyin')}
      ${filterBtn(KIERAN_LABEL, 'kieran')}
    </div>
    ${sortedPids.length === 0
      ? `<div class="empty-state"><div class="empty-glyph">§</div><div class="empty-text">还没有留下批注</div></div>`
      : sortedPids.map(pid => {
        const items = grouped[pid];
        const highlights = items.filter(a => a.type === 'highlight');
        const highlightIds = new Set(highlights.map(a => a.id));
        const notes = items.filter(a => a.type === 'note');
        const linkedMap = {};
        const standaloneNotes = [];
        for (const n of notes) {
          if (n.highlight_id && highlightIds.has(n.highlight_id)) {
            if (!linkedMap[n.highlight_id]) linkedMap[n.highlight_id] = [];
            linkedMap[n.highlight_id].push(n);
          } else {
            standaloneNotes.push(n);
          }
        }
        let inner = '';
        for (const hl of highlights) {
          const isKieran = hl.author === '克先生';
          const colorVar = isKieran ? 'accent' : 'jade';
          const authorName = isKieran ? KIERAN_LABEL : READER_LABEL;
          const children = linkedMap[hl.id] || [];
          const directChildren = children.filter(n => !children.some(p => p.id === n.reply_to));
          let notesHtml = '';
          for (const n of directChildren) {
            const nKieran = n.author === '克先生';
            const cleaned = cleanNoteText(n.text || '', hl.text || '');
            const replies = items.filter(r => r.reply_to === n.id);
            notesHtml += '<div style="border-top:0.5px solid var(--border-soft);padding:4px 0">';
            notesHtml += '<div class="overview-annot-author" style="color:var(--' + (nKieran?'accent':'jade') + ')">' + (nKieran ? KIERAN_LABEL : READER_LABEL) + '</div>';
            notesHtml += '<div class="overview-annot-text">' + esc(cleaned) + '</div></div>';
            for (const r of replies) {
              const rKieran = r.author === '克先生';
              notesHtml += '<div style="border-top:0.5px solid var(--border-soft);padding:4px 0 4px 12px">';
              notesHtml += '<div class="overview-annot-author" style="color:var(--' + (rKieran?'accent':'jade') + ')"><span class="reply-mark" aria-hidden="true">' + SVG.reply + '</span>' + (rKieran ? KIERAN_LABEL : READER_LABEL) + '</div>';
              notesHtml += '<div class="overview-annot-text">' + esc(r.text || '') + '</div></div>';
            }
          }
          inner += '<div class="overview-annot ' + (isKieran?'kieran':'user') + '" style="display:flex;align-items:stretch;gap:8px;border-left:none;padding-left:0">';
          inner += '<div style="width:3px;border-radius:2px;background:var(--' + colorVar + ');opacity:0.6;flex-shrink:0"></div>';
          inner += '<div style="flex:1;min-width:0">';
          inner += '<div class="overview-annot-author" style="color:var(--' + colorVar + ')">' + authorName + '</div>';
          inner += '<div class="overview-annot-text"><span class="annot-row-highlight ' + (isKieran?'hl-kieran':'') + '">' + esc(hl.text || '') + '</span></div>';
          inner += notesHtml + '</div></div>';
        }
        for (const n of standaloneNotes) {
          const nKieran = n.author === '克先生';
          const nColor = nKieran ? 'accent' : 'jade';
          const nAuthor = nKieran ? KIERAN_LABEL : READER_LABEL;
          inner += '<div class="overview-annot ' + (nKieran?'kieran':'user') + '">';
          inner += '<div class="overview-annot-author" style="color:var(--' + nColor + ')">' + nAuthor + '</div>';
          inner += '<div class="overview-annot-text">' + esc(n.text || '') + '</div></div>';
        }
        const label = fid ? `p.${pid}` : `¶${pid}`;
        const jumpLabel = fid ? '跳转至第' + pid + '页' : '跳转至第' + pid + '段';
        return `<div class="overview-item"><button type="button" class="overview-para overview-jump" onclick="jumpFromOverview(${pid}, ${fid})" title="${jumpLabel}" aria-label="${jumpLabel}">${label}</button>${inner}</div>`;
      }).join('')
    }
  </div>`;
}

// Jump from annotation overview to the exact text anchor, without opening the note panel.
let overviewJumpBusy = false;
async function jumpFromOverview(anchor, fidelity = false) {
  if (overviewJumpBusy || state.loading || state.view !== 'annotations' || !state.currentBook ||
      !Number.isInteger(anchor) || anchor < 1) return;
  overviewJumpBusy = true;
  const bookId = state.currentBook.id;
  try {
    const page = fidelity ? anchor : Number((await api('/books/' + bookId + '/page-for/' + anchor))?.page);
    if (state.view !== 'annotations' || state.currentBook?.id !== bookId) return;
    if (!Number.isInteger(page) || page < 1 || page > state.totalPages) throw Error('Invalid anchor');
    // Do not save the overview's scroll offset as a reading position.
    restoringScroll = true;
    state.view = 'reading';
    if (page !== state.currentPage) {
      await goPage(page);
      if (state.currentPage !== page) return;
    } else {
      render();
      restoreScroll(0);
    }
    if (!fidelity) {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      if (state.view !== 'reading' || state.currentBook?.id !== bookId || state.currentPage !== page) return;
      const target = document.querySelector(`.paragraph[data-pid="${anchor}"]`);
      if (!target) throw Error('Missing paragraph');
      const topbar = document.querySelector('.reader-topbar');
      const offset = state.readerChromeVisible ? (topbar?.getBoundingClientRect().bottom || 0) + 14 : 20;
      window.scrollTo({ top: Math.max(0, window.scrollY + target.getBoundingClientRect().top - offset), behavior: 'instant' });
      saveScroll();
    }
  } catch (e) {
    alert('无法定位该段落，请重试');
  } finally {
    overviewJumpBusy = false;
  }
}

// overview / vocab / search 里点 p.N 回到阅读视图并跳页（fidelity）
async function jumpToFidPage(page) {
  state.view = 'reading';
  if (page === state.currentPage) { render(); return; }   // goPage 同页会 early-return，得自己重绘
  await goPage(page);
}

// ===== VOCAB PAGE =====
function renderVocabPage() {
  return `
  <div class="reader-topbar">
    <div class="reader-topbar-left">
      <button class="nav-back" onclick="backToReader()">${SVG.chevronLeft} 返回正文</button>
    </div>
    <div class="reader-topbar-title">生词本</div>
    <div class="reader-topbar-right"></div>
  </div>
  <div class="folio fade-in">
    ${state.vocab.length === 0
      ? `<div class="empty-state"><div class="empty-glyph">§</div><div class="empty-text">生词本还是空的</div></div>`
      : state.vocab.map(v => `
        <div class="vocab-entry">
          <div class="vocab-entry-body">
            <div class="vocab-word">${esc(v.word)}</div>
            ${v.note ? `<div class="vocab-note">${esc(v.note)}</div>` : ''}
            ${v.pdf_page ? `<div class="vocab-source" onclick="jumpToFidPage(${v.pdf_page})">p.${v.pdf_page}</div>`
              : v.paragraph_id ? `<div class="vocab-source" onclick="jumpToVocab(${v.paragraph_id})">¶${v.paragraph_id}</div>` : ''}
          </div>
          <button class="vocab-edit" onclick="editVocab('${v.id}')">${SVG.pencil}</button>
          <button class="vocab-delete" onclick="deleteVocab('${v.id}')">${SVG.x}</button>
        </div>`).join('')
    }
  </div>`;
}

// ===== EVENT BINDING =====
function bindEvents() {
  // Upload zone
  const uploadZone = document.getElementById('uploadZone');
  const fileInput = document.getElementById('fileInput');
  if (uploadZone && fileInput) {
    uploadZone.addEventListener('click', () => fileInput.click());
    uploadZone.addEventListener('dragover', (e) => { e.preventDefault(); uploadZone.classList.add('dragover'); });
    uploadZone.addEventListener('dragleave', () => uploadZone.classList.remove('dragover'));
    uploadZone.addEventListener('drop', (e) => {
      e.preventDefault();
      uploadZone.classList.remove('dragover');
      if (e.dataTransfer.files.length) uploadFile(e.dataTransfer.files[0]);
    });
    fileInput.addEventListener('change', (e) => {
      if (e.target.files.length) uploadFile(e.target.files[0]);
    });
  }
}

// ===== TOUCH SUPPORT FOR SELECTION =====
// On mobile, selectionchange fires differently. We also need to handle
// the toolbar being dismissed when touching outside.
document.addEventListener('touchstart', (e) => {
  const toolbar = document.getElementById('selToolbar');
  if (toolbar.classList.contains('visible') && !toolbar.contains(e.target)) {
    // Don't immediately hide — let the selection logic handle it
  }
}, { passive: true });

// Hide toolbar when clicking outside paragraphs (but not on marks or bottom bar)
document.addEventListener('mousedown', (e) => {
  if (e.target.closest('.sel-toolbar')) return;
  if (e.target.closest('mark.hl')) return;
  if (e.target.closest('.reader-bottombar')) return;
  if (e.target.closest('.fontsize-panel')) return;
  // Small delay to let selection happen
  setTimeout(() => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) hideSelToolbar();
  }, 50);
});



// ===== FULL BOOK SEARCH =====
let _searchTimer = null;

function openSearch() {
  const panel = document.getElementById('searchPanel');
  panel.classList.add('visible');
  const input = document.getElementById('searchInput');
  input.value = '';
  input.focus();
  document.getElementById('searchResults').innerHTML = '';
  document.getElementById('searchInfo').textContent = '';
}

function closeSearch() {
  document.getElementById('searchPanel').classList.remove('visible');
  document.getElementById('searchInput').value = '';
  document.getElementById('searchResults').innerHTML = '';
}

function initSearch() {
  document.getElementById('searchInput').addEventListener('input', (e) => {
    clearTimeout(_searchTimer);
    const q = e.target.value.trim();
    if (!q || q.length < 2) {
      document.getElementById('searchResults').innerHTML = '';
      document.getElementById('searchInfo').textContent = '';
      return;
    }
    _searchTimer = setTimeout(() => runSearch(q), 200);
  });
  document.getElementById('searchInput').addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeSearch();
  });
}

async function runSearch(query) {
  if (!state.currentBook) return;
  const info = document.getElementById('searchInfo');
  const container = document.getElementById('searchResults');
  info.textContent = '检索中…';

  try {
    const results = await api('/books/' + state.currentBook.id + '/search?q=' + encodeURIComponent(query));
    info.textContent = '找到 ' + results.length + ' 处';

    if (results.length === 0) {
      container.innerHTML = '';
      return;
    }

    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp('(' + escaped + ')', 'gi');

    container.innerHTML = results.map(r => {
      const highlighted = esc(r.snippet).replace(re, '<mark>$1</mark>');
      // fidelity 结果带 pdf_page（页锚），reflow 带 paragraph_id（段落锚）
      if (r.pdf_page) {
        return '<button class="search-result-item" onclick="closeSearch();jumpToFidPage(' + r.pdf_page + ')">'
          + '<div class="search-result-pid">p.' + r.pdf_page + '</div>'
          + '<div class="search-result-text">' + highlighted + '</div>'
          + '</button>';
      }
      return '<button class="search-result-item" onclick="jumpToSearch(' + r.paragraph_id + ')">'
        + '<div class="search-result-pid">¶' + r.paragraph_id + '</div>'
        + '<div class="search-result-text">' + highlighted + '</div>'
        + '</button>';
    }).join('');
  } catch(e) {
    info.textContent = '检索失败，请稍后重试';
    container.innerHTML = '';
  }
}

async function jumpToSearch(paragraphId) {
  closeSearch();
  const pageData = await api('/books/' + state.currentBook.id + '/page-for/' + paragraphId);
  if (pageData && pageData.page) {
    await goPage(pageData.page);
    setTimeout(() => {
      const el = document.querySelector('.paragraph[data-pid="' + paragraphId + '"]');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 200);
  }
}

// ===== TABLE OF CONTENTS =====
async function loadToc() {
  if (!state.currentBook) return;
  try {
    const toc = await api('/books/' + state.currentBook.id + '/toc');
    state.toc = toc || [];
  } catch { state.toc = []; }
}

function toggleTocPanel() {
  const panel = document.getElementById('tocPanel');
  if (!panel) {
    // Create panel
    const div = document.createElement('div');
    div.className = 'toc-panel visible';
    div.id = 'tocPanel';
    renderTocPanel(div);
    document.body.appendChild(div);
  } else {
    if (panel.classList.contains('visible')) {
      panel.classList.remove('visible');
      setTimeout(() => panel.remove(), 300);
    } else {
      panel.classList.add('visible');
    }
  }
}

function renderTocPanel(panel) {
  const toc = state.toc || [];
  const currentParas = readerFlowPages.get(state.currentPage) || state.paragraphs || [];
  const firstPid = currentParas.length > 0 ? currentParas[0].id : 0;
  const lastPid = currentParas.length > 0 ? currentParas[currentParas.length - 1].id : 0;

  if (toc.length === 0) {
    panel.innerHTML = '<div class="toc-panel-header"><span class="toc-panel-title">目录</span><button class="toc-panel-close" onclick="toggleTocPanel()">\u00d7</button></div><div class="toc-empty">这本书没有可用目录</div>';
    return;
  }

  let html = '<div class="toc-panel-header"><span class="toc-panel-title">目录</span><button class="toc-panel-close" onclick="toggleTocPanel()">\u00d7</button></div>';
  for (const item of toc) {
    const isActive = item.paragraph_id >= firstPid && item.paragraph_id <= lastPid;
    const levelClass = item.level > 0 ? ' level-' + Math.min(item.level, 2) : '';
    html += '<button class="toc-item' + levelClass + (isActive ? ' active' : '') + '" onclick="jumpToToc(' + item.paragraph_id + ')">' + esc(item.title) + '</button>';
  }
  panel.innerHTML = html;
}

async function jumpToToc(paragraphId) {
  toggleTocPanel();
  const pageData = await api('/books/' + state.currentBook.id + '/page-for/' + paragraphId);
  if (pageData && pageData.page) {
    await goPage(pageData.page);
    setTimeout(() => {
      const el = document.querySelector('.paragraph[data-pid="' + paragraphId + '"]');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 200);
  }
}

// ===== FONT SIZE =====
function initFontsize() {
  const slider = document.getElementById('fontsizeSlider');
  const valueEl = document.getElementById('fontsizeValue');
  if (!slider) return;

  // Load saved font size
  const saved = localStorage.getItem('tasogare-fontsize');
  if (saved) {
    slider.value = saved;
    document.documentElement.style.setProperty('--reader-font-size', saved + 'px');
    if (valueEl) valueEl.textContent = saved + 'px';
  }

  slider.addEventListener('input', (e) => {
    const anchor = getReaderAnchor();
    const val = e.target.value;
    document.documentElement.style.setProperty('--reader-font-size', val + 'px');
    if (valueEl) valueEl.textContent = val + 'px';
    localStorage.setItem('tasogare-fontsize', val);
    restoreReaderAnchor(anchor);
    scheduleReaderFlow();
  });

  // Close font panel when clicking outside
  document.addEventListener('click', (e) => {
    const panel = document.getElementById('fontsizePanel');
    const btn = document.getElementById('fontsizeBtn');
    if (panel && panel.classList.contains('visible')) {
      if (!panel.contains(e.target) && (!btn || !btn.contains(e.target))) {
        panel.classList.remove('visible');
      }
    }
  });
}

// ===== INIT =====
// Event delegation for annotation delete buttons (XSS-safe)
document.addEventListener('click', (e) => {
  const del = e.target.closest('.annot-panel-item-del');
  if (del) confirmDeleteAnnot(del.dataset.id, del.dataset.type);
  const bell = e.target.closest('.annot-panel-item-bell');
  if (bell) ringBell(bell.dataset.id, bell);
});

// 阅读时长打点：阅读视图打开且页面可见时，每 60s 上报一次
setInterval(() => {
  if (state.view === 'reading' && state.currentBook && document.visibilityState === 'visible') {
    api(`/books/${state.currentBook.id}/reading-ping`, {
      method: 'POST',
      body: JSON.stringify({ seconds: 60 }),
    }).catch(() => {});
  }
}, 60000);

async function init() {
  syncViewportTheme();
  if (state.nightMode) {
    document.body.classList.add('night-mode');
    document.querySelector('.night-toggle').innerHTML = SVG.moon;
  } else {
    document.querySelector('.night-toggle').innerHTML = SVG.sun;
  }
  // Load saved font size on init
  const savedFs = localStorage.getItem('tasogare-fontsize');
  if (savedFs) {
    document.documentElement.style.setProperty('--reader-font-size', savedFs + 'px');
  }
  initSelectionHandler();
  initReaderChromeToggle();
  initFontsize();
  initReaderFlow();
  initSearch();
  const session = readStored(SESSION_KEY);
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  if (session?.id && session.view === 'reading') {
    try {
      await openBook(session.id, false, session.readerChromeVisible !== false);
      return;
    } catch {}
  } else if (session?.id && session.view === 'detail') {
    try { await openDetail(session.id); if (state.view === 'detail') return; } catch {}
  }
  await loadBooks();
}

// Continuous reflow reader. Server pages and paragraph IDs remain the canonical anchors.
let readerLayout = localStorage.getItem('tasogare-reader-layout') === 'screen' ? 'screen' : 'scroll';
let readerFlowPages = new Map();
const flowFailures = new Map();
let flowFrame = 0;
const flowPending = new Map();
let screenTurnBusy = false;

function applyReaderLayout() {
  const active = state.view === 'reading' && !!state.currentBook && !isFid();
  document.documentElement.dataset.readerLayout = active ? readerLayout : '';
  document.body.dataset.readerLayout = active ? readerLayout : '';
  document.querySelectorAll('[data-layout-choice]').forEach(btn => {
    const selected = btn.dataset.layoutChoice === readerLayout;
    btn.classList.toggle('active', selected);
    btn.setAttribute('aria-pressed', String(selected));
  });
}

function renderFlowPage(page, paragraphs) {
  return '<section class="reader-flow-page" data-source-page="' + page + '">' +
    (paragraphs.length ? paragraphs.map(renderParagraph).join('') : '<div class="flow-empty">此页没有可显示的正文</div>') +
    '</section>';
}

function readerFlowElements() {
  return [...document.querySelectorAll('.reader-flow-page[data-source-page]')];
}

function readerFlowOffset(page) {
  const sections = readerFlowElements();
  const el = sections.find(n => Number(n.dataset.sourcePage) === page);
  return el && sections.length ? Math.max(0, el.getBoundingClientRect().top - sections[0].getBoundingClientRect().top) : 0;
}

function readerFlowPosition() {
  const sections = readerFlowElements();
  if (!sections.length) return null;
  const firstTop = sections[0].getBoundingClientRect().top;
  const scroll = Math.max(0, window.scrollY || 0);
  let page = Number(sections[0].dataset.sourcePage), offset = 0;
  for (const section of sections) {
    const start = section.getBoundingClientRect().top - firstTop;
    if (start > scroll + 1) break;
    page = Number(section.dataset.sourcePage);
    offset = start;
  }
  const last = sections[sections.length - 1];
  if (Number(last.dataset.sourcePage) === state.totalPages &&
      last.getBoundingClientRect().bottom <= readerViewport().bottom + 1 &&
      last.getBoundingClientRect().top < readerViewport().bottom) {
    page = state.totalPages;
    offset = last.getBoundingClientRect().top - firstTop;
  }
  return { page, scroll: Math.max(0, scroll - offset) };
}

function updateReaderFlowControls() {
  const bar = document.querySelector('.reader-bottombar');
  const slider = bar?.querySelector('.page-slider');
  if (slider && !slider.matches(':active')) {
    slider.value = state.currentPage;
    bar.querySelector('.page-slider-label').textContent = 'p.' + state.currentPage + ' / ' + state.totalPages;
  }
  const fill = document.querySelector('.reader-progress-fill');
  if (fill) fill.style.width = Math.round(state.currentPage / Math.max(1,state.totalPages) * 100) + '%';
}

function getReaderAnchor() {
  if (state.view !== 'reading' || isFid() || state.loading) return null;
  const top = readerViewport().top;
  const el = [...document.querySelectorAll('.reader-flow .paragraph')].find(n => n.getBoundingClientRect().bottom > top);
  return el ? { pid: el.dataset.pid, y: el.getBoundingClientRect().top } : null;
}

function restoreReaderAnchor(anchor) {
  if (!anchor) return;
  const el = document.querySelector('.reader-flow .paragraph[data-pid="' + anchor.pid + '"]');
  if (el) window.scrollTo({top: Math.max(0, window.scrollY + el.getBoundingClientRect().top - anchor.y), behavior:'instant'});
  saveScroll();
}

function setReaderLayout(mode) {
  if (!['scroll','screen'].includes(mode) || mode === readerLayout || state.view !== 'reading' || isFid() || state.loading) return;
  saveScroll();
  const anchor = getReaderAnchor();
  readerLayout = mode;
  localStorage.setItem('tasogare-reader-layout', mode);
  render();
  restoreReaderAnchor(anchor);
  applyReaderLayout();
}

function readerViewport() {
  const vv = window.visualViewport;
  const probe = document.getElementById('readerViewportProbe');
  const dynamicHeight = probe?.getBoundingClientRect().height || window.innerHeight;
  const viewportTop = Math.max(0, vv?.offsetTop || 0);
  const height = Math.min(window.innerHeight, viewportTop + (vv?.height || window.innerHeight), dynamicHeight);
  const style = probe ? getComputedStyle(probe) : null;
  const safeTop = parseFloat(style?.paddingTop) || 0;
  const safeBottom = parseFloat(style?.paddingBottom) || 0;
  const touch = window.matchMedia('(pointer: coarse)').matches;
  const top = state.readerChromeVisible ? Math.max(viewportTop + safeTop, document.querySelector('.reader-topbar')?.offsetHeight || 0) + 10 : viewportTop + safeTop + 10;
  // Safari may overlay its toolbar without reporting the whole occlusion.
  // Leave an additional conservative buffer in touch screen-turn mode.
  const guard = readerLayout === 'screen' && touch ? 34 : 10;
  let bottom = height - Math.max(safeBottom, 10) - guard;
  if (state.readerChromeVisible) {
    const bar = document.querySelector('.reader-bottombar');
    if (bar) {
      const barBottom = parseFloat(getComputedStyle(bar).bottom) || 0;
      bottom = Math.min(bottom, window.innerHeight - bar.offsetHeight - barBottom - 10);
    }
  }
  return { top, bottom: Math.max(top + 30, bottom) };
}

function readerVisibleLines(bounds) {
  const lines = [];
  const root = document.querySelector('.reader-flow');
  if (!root) return lines;
  for (const el of root.querySelectorAll('.para-text, .margin-note-author, .margin-note-text')) {
    const rect = el.getBoundingClientRect();
    if (rect.bottom < bounds.top - 100 || rect.top > bounds.bottom + 100) continue;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (!node.textContent.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const r of range.getClientRects()) {
        if (r.height > 0 && r.width > 0) lines.push({top:r.top,bottom:r.bottom});
      }
    }
  }
  return lines;
}

// Clip only the screen reader's text to the genuinely visible viewport.
// Move the clip inward if it would bisect a rendered line.
function syncScreenReaderClip() {
  const flow = document.querySelector('.reader-flow');
  if (!flow) return;
  if (state.view !== 'reading' || isFid() || readerLayout !== 'screen') {
    flow.style.removeProperty('clip-path');
    return;
  }
  const bounds = readerViewport();
  const rect = flow.getBoundingClientRect();
  let top = bounds.top, bottom = bounds.bottom;
  const lines = readerVisibleLines(bounds);
  for (const r of lines) {
    if (r.top < bounds.top && r.bottom > bounds.top) top = Math.max(top, r.bottom + 1);
    if (r.top < bounds.bottom && r.bottom > bounds.bottom) bottom = Math.min(bottom, r.top - 1);
  }
  const insetTop = Math.max(0, top - rect.top);
  const insetBottom = Math.max(0, rect.bottom - Math.max(top, bottom));
  flow.style.clipPath = 'inset(' + insetTop + 'px -48px ' + insetBottom + 'px -48px)';
}

let readerClipFrame = 0;
function scheduleScreenReaderClip() {
  if (readerClipFrame) return;
  readerClipFrame = requestAnimationFrame(() => {
    readerClipFrame = 0;
    syncScreenReaderClip();
  });
}

function showFlowRetry(page, flow, prepend) {
  const old = flow.querySelector('[data-flow-retry="' + page + '"]');
  if (old) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'flow-retry';
  btn.dataset.flowRetry = page;
  btn.textContent = '加载正文失败 · 点击重试';
  btn.onclick = () => { flowFailures.delete(page); btn.remove(); ensureFlowPage(page); };
  if (prepend) flow.prepend(btn); else flow.append(btn);
}

async function ensureFlowPage(page) {
  const pages = readerFlowPages;
  const book = state.currentBook;
  const flow = document.querySelector('.reader-flow');
  if (!flow || !book || state.view !== 'reading' || state.loading || isFid() || page < 1 || page > state.totalPages) return false;
  if (pages.has(page)) return true;
  const keys = [...pages.keys()].sort((a,b)=>a-b);
  if (!keys.length || (page !== keys[0]-1 && page !== keys[keys.length-1]+1)) return false;
  if (flowFailures.has(page)) {
    showFlowRetry(page, flow, page < keys[0]);
    return false;
  }
  const pendingKey = book.id + ':' + page;
  const existing = flowPending.get(pendingKey);
  if (existing?.pages === pages) return existing.promise;
  const entry = { pages, promise: null };
  entry.promise = (async () => {
    const prepend = page < keys[0];
    try {
      const data = await api('/books/' + book.id + '/pages/' + page);
      if (readerFlowPages !== pages || state.currentBook !== book || state.view !== 'reading' || state.loading) return false;
      const currentFlow = document.querySelector('.reader-flow');
      if (!currentFlow) return false;
      const previousFirst = currentFlow.querySelector('.reader-flow-page');
      const before = previousFirst?.getBoundingClientRect().top;
      const paragraphs = data.paragraphs || [];
      pages.set(page, paragraphs);
      state.paragraphs = [...pages.entries()].sort((a,b)=>a[0]-b[0]).flatMap(([,p])=>p);
      const retry = currentFlow.querySelector('[data-flow-retry="' + page + '"]');
      if (retry) retry.remove();
      currentFlow.insertAdjacentHTML(prepend ? 'afterbegin' : 'beforeend', renderFlowPage(page, paragraphs));
      if (prepend && previousFirst && Number.isFinite(before)) {
        const delta = previousFirst.getBoundingClientRect().top - before;
        window.scrollTo({top: Math.max(0, window.scrollY + delta), behavior:'instant'});
      }
      saveScroll();
      updateBookmarkControls();
      scheduleReaderFlow();
      return true;
    } catch(e) {
      if (readerFlowPages === pages && state.currentBook === book && state.view === 'reading') {
        flowFailures.set(page, true);
        const currentFlow = document.querySelector('.reader-flow');
        if (currentFlow) showFlowRetry(page, currentFlow, prepend);
      }
      console.warn('Reader page load failed', page, e);
      return false;
    } finally {
      if (flowPending.get(pendingKey) === entry) flowPending.delete(pendingKey);
    }
  })();
  flowPending.set(pendingKey, entry);
  return entry.promise;
}

function scheduleReaderFlow() {
  scheduleScreenReaderClip();
  if (flowFrame || state.view !== 'reading' || !state.currentBook || isFid() || state.loading) return;
  flowFrame = requestAnimationFrame(() => {
    flowFrame = 0;
    if (state.view !== 'reading' || !state.currentBook || isFid() || state.loading || restoringScroll) return;
    const selection = window.getSelection?.();
    if (selection && !selection.isCollapsed) return;
    const sections = readerFlowElements();
    if (!sections.length) return;
    const first = sections[0], last = sections[sections.length-1];
    const viewport = window.innerHeight;
    if (last.getBoundingClientRect().bottom < viewport * 2.5) ensureFlowPage(Number(last.dataset.sourcePage) + 1);
    if (first.getBoundingClientRect().top > -viewport * 1.3) ensureFlowPage(Number(first.dataset.sourcePage) - 1);
  });
}

async function turnReaderScreen(direction) {
  if (screenTurnBusy || state.view !== 'reading' || isFid() || readerLayout !== 'screen' || state.loading) return;
  if (readerOverlayIsOpen() || (window.getSelection?.() && !window.getSelection().isCollapsed)) return;
  screenTurnBusy = true;
  const book = state.currentBook;
  try {
    const bounds = readerViewport();
    const sample = document.querySelector('.reader-flow .para-text');
    const line = sample ? parseFloat(getComputedStyle(sample).lineHeight) : 36;
    const step = Math.max(1, bounds.bottom - bounds.top - Math.max(24, (Number.isFinite(line) ? line : 36)*1.25));
    // Load neighboring source pages before turning across their boundaries.
    for (let i = 0; i < 4; i++) {
      const sections = readerFlowElements();
      if (!sections.length) return;
      const first = sections[0], last = sections[sections.length - 1];
      if (direction > 0 && last.getBoundingClientRect().bottom < bounds.bottom + step && Number(last.dataset.sourcePage) < state.totalPages) {
        if (!await ensureFlowPage(Number(last.dataset.sourcePage)+1)) break;
      } else if (direction < 0 && window.scrollY < step && Number(first.dataset.sourcePage) > 1) {
        if (!await ensureFlowPage(Number(first.dataset.sourcePage)-1)) break;
      } else break;
    }
    if (state.currentBook !== book || state.view !== 'reading' || readerLayout !== 'screen' || readerOverlayIsOpen()) return;
    const last = readerFlowElements().at(-1);
    const max = last ? Math.max(0, window.scrollY + last.getBoundingClientRect().bottom - bounds.bottom + 12) : 0;
    let delta = direction * step;
    if (direction > 0) {
      // Repeat the last fully visible line rather than skipping a line that
      // touches the lower clip. The next screen starts at a complete line.
      const visible = readerVisibleLines(bounds).filter(r => r.top >= bounds.top && r.bottom <= bounds.bottom - 2);
      const lastLine = visible.reduce((best,r) => !best || r.top > best.top ? r : best, null);
      if (lastLine && lastLine.top - bounds.top > 40) delta = Math.min(step, lastLine.top - bounds.top - 3);
    }
    const next = Math.max(0, Math.min(max, window.scrollY + delta));
    window.scrollTo({top: next, behavior:'instant'});
    syncScreenReaderClip();
    saveScroll();
    updateBookmarkControls();
    scheduleReaderFlow();
  } finally { screenTurnBusy = false; }
}

function initReaderFlow() {
  applyReaderLayout();
  document.querySelectorAll('[data-layout-choice]').forEach(btn => btn.addEventListener('click', () => setReaderLayout(btn.dataset.layoutChoice)));
  const probe = document.createElement('div');
  probe.id = 'readerViewportProbe';
  probe.setAttribute('aria-hidden','true');
  document.body.appendChild(probe);
  window.addEventListener('resize', scheduleReaderFlow, { passive:true });
  window.visualViewport?.addEventListener('resize', scheduleReaderFlow, { passive:true });
  window.visualViewport?.addEventListener('scroll', scheduleReaderFlow, { passive:true });
  document.addEventListener('selectionchange', scheduleReaderFlow);
  document.addEventListener('keydown', e => {
    if (state.view !== 'reading' || isFid() || readerLayout !== 'screen' || readerOverlayIsOpen() || e.target.closest?.('input,textarea,button,select,[contenteditable]')) return;
    if (['ArrowRight','PageDown','ArrowLeft','PageUp'].includes(e.key)) {
      e.preventDefault();
      turnReaderScreen(['ArrowRight','PageDown'].includes(e.key) ? 1 : -1);
    }
  });
  let swipe = null;
  let suppressTapUntil = 0;
  const swipeEnabled = () => state.view === 'reading' && state.currentBook && !state.loading &&
    !isFid() && readerLayout === 'screen' && !readerOverlayIsOpen();
  const allowedSelection = () => window.getSelection()?.isCollapsed !== false;
  function swipeDirection(dx, dy, elapsed) {
    if (elapsed > 900 || Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.5) return 0;
    return dx < 0 ? 1 : -1;
  }
  document.addEventListener('touchstart', e => {
    swipe = null;
    if (!swipeEnabled() || !allowedSelection() || e.touches.length !== 1 || !e.target.closest?.('.reader-folio')) return;
    const t = e.touches[0];
    // Avoid stealing Safari's navigation gesture at the extreme edges.
    if (t.clientX < 18 || t.clientX > window.innerWidth - 18) return;
    if (e.target.closest('input,textarea,select,[contenteditable],.flow-retry')) return;
    swipe = {id:t.identifier,x:t.clientX,y:t.clientY,time:performance.now(),horizontal:false};
  }, {passive:true});
  document.addEventListener('touchmove', e => {
    if (!swipeEnabled() || !allowedSelection()) { swipe = null; return; }
    if (!swipe || e.touches.length !== 1) { swipe = null; return; }
    const t = e.touches[0];
    if (t.identifier !== swipe.id) { swipe=null; return; }
    const dx = t.clientX-swipe.x, dy=t.clientY-swipe.y;
    if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)*1.5) swipe.horizontal=true;
    if (Math.abs(dy) > 24 && Math.abs(dy) > Math.abs(dx)*1.2 && !swipe.horizontal) { swipe=null; return; }
    if (swipe.horizontal && e.cancelable) e.preventDefault();
  }, {passive:false});
  document.addEventListener('touchend', e => {
    const g=swipe;
    swipe=null;
    if (!g || !swipeEnabled() || !allowedSelection()) return;
    const t=[...e.changedTouches].find(t=>t.identifier===g.id);
    if (!t) return;
    const direction=swipeDirection(t.clientX-g.x,t.clientY-g.y,performance.now()-g.time);
    if (!direction) return;
    if (e.cancelable) e.preventDefault();
    suppressTapUntil=Date.now()+350;
    readerTapGesture=null;
    readerTapCandidate=null;
    turnReaderScreen(direction);
  }, {passive:false});
  document.addEventListener('touchcancel', () => { swipe=null; }, {passive:true});
  document.addEventListener('click', e => {
    if (Date.now()<suppressTapUntil && e.target.closest?.('.reader-folio')) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);
  document.addEventListener('wheel', e => {
    if (swipeEnabled() && e.target.closest?.('.reader-folio') && allowedSelection() && e.cancelable) e.preventDefault();
  }, {passive:false});
}

init();
