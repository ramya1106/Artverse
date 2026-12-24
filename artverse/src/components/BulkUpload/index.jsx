// Bulk upload: choose many pictures, let the AI suggest keywords, review the whole batch on ONE screen, approve,
// upload. Nothing is saved to the site until the admin approves an artwork and starts the upload.
//
// How the pieces fit:
//   - the batch is a list of items (bulkLogic.js has the rules and the reducer)
//   - thumbnails and the AI copy are made in the browser (imageTools.js), the originals are only sent at upload
//   - the AI queue asks for suggestions, 3 at a time. Suggestions only fill the keyword chips, they are never saved.
//   - the upload queue sends the approved artworks, 3 at a time, each with a random token, so a retry can never make
//     a second artwork (the server answers with the saved one)
//   - details are saved in this browser as the admin works (draftStorage.js), so a refresh does not lose them
// This component is kept mounted by the Admin page when the admin switches tabs, so the batch stays.

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { fetchKeywordStatus, suggestKeywords, uploadArtworkWithProgress, checkUploadTokens } from '../../api';
import { DEVICES } from '../../data/artworks';
import { MAX_IMAGE_MB } from '../../data/uploadLimits';
import {
  BULK_CATEGORIES, BULK_IMAGE_TYPES, UPLOAD_CONCURRENCY, AI_CONCURRENCY, MAX_UPLOAD_ATTEMPTS,
  fingerprintOf, checkFile, createItem, bulkReducer, countByStatus, canApprove, canUpload, matchesFilter,
  STATUS_LABEL, STATUS_ORDER, shapeWarning, runPool, isRetryable, backoffMs, keywordTexts,
} from './bulkLogic';
import { loadDrafts, saveDrafts, forgetDrafts } from './draftStorage';
import { makeThumbnail, makeAnalysisBlob } from './imageTools';
import ReviewItem from './ReviewItem';
import EditModal from './EditModal';
import {
  Screen, Panel, DropArea, DropText, DropHint, HiddenInput, Row, Btn, FilterChip, MiniSelect, Label, ProgressTrack, Message, Muted,
  ConfirmBar, Grid, List, Pager, Spin,
} from './styledComponents';

const PAGE_SIZES = [12, 24, 48, 96];
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const BulkUpload = () => {
  const [items, dispatch] = useReducer(bulkReducer, []);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const [view, setView] = useState('grid');
  const [filter, setFilter] = useState('all');
  const [pageSize, setPageSize] = useState(24);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(() => new Set());
  const [editingId, setEditingId] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [notes, setNotes] = useState([]);          // problems with files that were not added
  const [confirming, setConfirming] = useState(false);
  const [bulkDevice, setBulkDevice] = useState('');
  const [bulkCategory, setBulkCategory] = useState('');
  const [autoAnalyze, setAutoAnalyze] = useState(true);
  const [ai, setAi] = useState({ checked: false, available: false, reason: null });
  const [aiNotice, setAiNotice] = useState(null);
  const [uploadRun, setUploadRun] = useState({ running: false, stopped: false, message: null });
  const inputRef = useRef(null);

  // AI

  useEffect(() => {
    let cancelled = false;
    fetchKeywordStatus()
      .then((s) => { if (!cancelled) setAi({ checked: true, available: !!s.available, reason: s.reason || null }); })
      .catch(() => { if (!cancelled) setAi({ checked: true, available: false, reason: 'Could not check whether AI suggestions are available.' }); });
    return () => { cancelled = true; };
  }, []);

  const aiQueue = useRef([]);          // [{ id, regenerate }]
  const aiActive = useRef(0);
  const aiPaused = useRef(false);
  const aiAvailableRef = useRef(false);
  aiAvailableRef.current = ai.available;

  const pumpAi = useCallback(() => {
    while (!aiPaused.current && aiActive.current < AI_CONCURRENCY && aiQueue.current.length) {
      const job = aiQueue.current.shift();
      const item = itemsRef.current.find((i) => i.id === job.id);
      if (!item || (item.upload !== 'idle' && item.upload !== 'failed')) continue;
      if (!item.ready) { dispatch({ type: 'patch', id: job.id, patch: { ai: 'idle' } }); continue; } // its picture is not loaded yet
      aiActive.current += 1;
      dispatch({ type: 'patch', id: job.id, patch: { ai: 'running', aiError: null } });
      (async () => {
        try {
          for (let attempt = 0; ; attempt++) {
            try {
              const blob = await makeAnalysisBlob(item.file);
              const answer = await suggestKeywords(blob, {
                width: item.width, height: item.height, regenerate: job.regenerate,
                avoid: job.regenerate ? keywordTexts(itemsRef.current.find((i) => i.id === job.id) || item) : [],
              });
              dispatch({ type: 'aiDone', id: job.id, keywords: answer.keywords.map((k) => ({ text: k.text, uncertain: !!k.uncertain })), title: answer.title, regenerate: job.regenerate });
              setAiNotice(null);
              return;
            } catch (err) {
              if (err.status === 429 && attempt < 5) { // told to slow down: wait and ask again for the same picture
                const seconds = err.retryAfter || 10;
                setAiNotice(`The AI asked us to slow down. Waiting ${seconds} seconds…`);
                await wait(seconds * 1000);
                continue;
              }
              if (err.code === 'not_configured' || err.code === 'auth' || err.code === 'model') {
                aiPaused.current = true; // the same thing would happen for every picture
                setAiNotice(err.message);
              }
              throw err;
            }
          }
        } catch (err) {
          dispatch({ type: 'patch', id: job.id, patch: { ai: 'error', aiError: err.message || 'AI analysis failed' } });
        } finally {
          aiActive.current -= 1;
          pumpAi();
        }
      })();
    }
  }, []);

  const queueAi = useCallback((ids, regenerate = false) => {
    if (!aiAvailableRef.current) return;
    aiPaused.current = false;
    const fresh = ids.filter((id) => !aiQueue.current.some((j) => j.id === id));
    fresh.forEach((id) => aiQueue.current.push({ id, regenerate }));
    dispatch({ type: 'patchMany', ids: fresh, patch: { ai: 'queued', aiError: null } });
    pumpAi();
  }, [pumpAi]);

  const stopAi = () => {
    const ids = aiQueue.current.map((j) => j.id);
    aiQueue.current = [];
    dispatch({ type: 'patchMany', ids, patch: (i) => (i.ai === 'queued' ? { ai: 'idle' } : {}) });
  };

  // Adding files

  const thumbQueue = useRef([]);
  const thumbActive = useRef(0);
  const pumpThumbs = useCallback(() => {
    while (thumbActive.current < 3 && thumbQueue.current.length) {
      const { id, file } = thumbQueue.current.shift(); // the file travels with the job: the item may not be rendered yet
      thumbActive.current += 1;
      makeThumbnail(file)
        .then(({ thumbUrl, width, height }) => {
          dispatch({
            type: 'patch', id,
            patch: (cur) => ({
              thumbUrl, width, height, ready: true, warning: shapeWarning(width, height),
              // the shape suggests the device, unless the admin's saved details already chose one
              ...(cur.deviceChosen ? {} : { device: height > width ? 'Mobile' : 'Desktop' }),
            }),
          });
        })
        .catch(() => dispatch({ type: 'patch', id, patch: { ready: true, aiError: 'This picture could not be read in the browser.' } }))
        .finally(() => { thumbActive.current -= 1; pumpThumbs(); });
    }
  }, []);

  const addFiles = useCallback(async (fileList) => {
    const problems = [];
    const known = new Set(itemsRef.current.map((i) => i.fingerprint));
    const drafts = loadDrafts();
    const fresh = [];
    for (const file of Array.from(fileList)) {
      const fingerprint = fingerprintOf(file);
      const problem = checkFile(file);
      if (problem) { problems.push(`${file.name}: ${problem}`); continue; }
      if (known.has(fingerprint)) { problems.push(`${file.name}: already in the list.`); continue; }
      known.add(fingerprint);
      const draft = drafts[fingerprint];
      const item = createItem({ id: draft?.token || crypto.randomUUID(), file, fingerprint, draft });
      if (draft?.device) item.deviceChosen = true;
      item.restored = !!draft;
      fresh.push(item);
    }
    setNotes(problems);
    if (!fresh.length) return;
    dispatch({ type: 'add', items: fresh });
    fresh.forEach((i) => thumbQueue.current.push({ id: i.id, file: i.file }));
    pumpThumbs();

    // Files the server may already have (an earlier upload that was interrupted): ask, and do not send them again
    const submitted = fresh.filter((i) => drafts[i.fingerprint]?.submitted);
    if (submitted.length) {
      try {
        const found = await checkUploadTokens(submitted.map((i) => i.id));
        submitted.forEach((i) => { if (found[i.id]) dispatch({ type: 'patch', id: i.id, patch: { upload: 'uploaded', approved: true, progress: 1, artworkId: found[i.id]._id } }); });
      } catch { /* not reachable now: they are checked again before any upload */ }
    }
  }, [pumpThumbs]);

  // Start the AI for new pictures once their thumbnails are ready (the shape is known then)
  useEffect(() => {
    if (!autoAnalyze || !ai.available) return;
    const waiting = items.filter((i) => i.ready && i.ai === 'idle' && i.upload === 'idle' && !i.approved && i.keywords.length === 0 && !i.aiTried);
    if (!waiting.length) return;
    dispatch({ type: 'patchMany', ids: waiting.map((i) => i.id), patch: { aiTried: true } });
    queueAi(waiting.map((i) => i.id));
  }, [items, autoAnalyze, ai.available, queueAi]);

  // Saved work and warnings

  useEffect(() => {
    if (!items.length) return undefined;
    const timer = setTimeout(() => saveDrafts(items), 600);
    return () => clearTimeout(timer);
  }, [items]);

  useEffect(() => {
    const warn = (e) => {
      const unsaved = itemsRef.current.some((i) => i.upload !== 'uploaded');
      if (unsaved) { e.preventDefault(); e.returnValue = ''; }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  // Thumbnails are small but they are still memory: give them back when the screen goes away
  useEffect(() => () => itemsRef.current.forEach((i) => i.thumbUrl && URL.revokeObjectURL(i.thumbUrl)), []);

  // Editing

  const onPatch = useCallback((id, patch) => dispatch({ type: 'patch', id, patch: (cur) => ({ ...patch, ...(patch.device ? { deviceChosen: true } : {}) }) }), []);
  const onKeywords = useCallback((id, keywords) => dispatch({ type: 'patch', id, patch: { keywords } }), []);
  const onRegenerate = useCallback((id) => queueAi([id], true), [queueAi]);
  const onToggleApprove = useCallback((id) => {
    const cur = itemsRef.current.find((i) => i.id === id);
    dispatch({ type: cur?.approved ? 'unapprove' : 'approve', ids: [id] });
  }, []);
  const onSelect = useCallback((id) => setSelected((prev) => { const next = new Set(prev); next.has(id) ? next.delete(id) : next.add(id); return next; }), []);
  const removeIds = useCallback((ids) => {
    const gone = new Set(ids);
    itemsRef.current.filter((i) => gone.has(i.id) && i.upload !== 'uploading').forEach((i) => i.thumbUrl && URL.revokeObjectURL(i.thumbUrl));
    forgetDrafts(itemsRef.current.filter((i) => gone.has(i.id) && i.upload !== 'uploaded').map((i) => i.fingerprint));
    dispatch({ type: 'remove', ids });
    setSelected((prev) => { const next = new Set(prev); ids.forEach((id) => next.delete(id)); return next; });
    setEditingId((cur) => (gone.has(cur) ? null : cur));
  }, []);
  const onRemove = useCallback((id) => removeIds([id]), [removeIds]);
  const onEdit = useCallback((id) => setEditingId(id), []);
  const onRetry = useCallback((id) => startUploadRef.current([id]), []);

  // Uploading

  const startUploadRef = useRef(() => {});
  const abortRef = useRef(null);
  const stopRef = useRef(false);

  const uploadOne = useCallback(async (id) => {
    const start = itemsRef.current.find((i) => i.id === id);
    if (!start || !canUpload(start)) return;
    dispatch({ type: 'patch', id, patch: { upload: 'uploading', progress: 0, uploadError: null } });
    let lastShown = 0;
    for (let attempt = 1; attempt <= MAX_UPLOAD_ATTEMPTS; attempt++) {
      const item = itemsRef.current.find((i) => i.id === id);
      if (!item) return;
      try {
        const saved = await uploadArtworkWithProgress(item.file, {
          category: item.category, device: item.device, title: item.title.trim(), keywords: keywordTexts(item), uploadToken: item.id,
        }, {
          signal: abortRef.current?.signal,
          onProgress: (p) => { if (p - lastShown >= 0.02 || p === 1) { lastShown = p; dispatch({ type: 'patch', id, patch: { progress: p } }); } },
        });
        dispatch({ type: 'patch', id, patch: { upload: 'uploaded', progress: 1, artworkId: saved._id, uploadError: null } });
        return;
      } catch (err) {
        if (err.aborted) { dispatch({ type: 'patch', id, patch: { upload: 'failed', uploadError: 'Stopped. Press Retry to continue.' } }); return; }
        if (err.status === 401) { stopRef.current = true; dispatch({ type: 'patch', id, patch: { upload: 'failed', uploadError: 'Your login expired. Log in again, choose the same files and your details come back.' } }); return; }
        if (isRetryable(err) && attempt < MAX_UPLOAD_ATTEMPTS) {
          await wait(backoffMs(attempt));
          // The server may have saved it although the answer was lost: look before sending the file again
          try {
            const found = await checkUploadTokens([id]);
            if (found[id]) { dispatch({ type: 'patch', id, patch: { upload: 'uploaded', progress: 1, artworkId: found[id]._id, uploadError: null } }); return; }
          } catch { /* ask again next round */ }
          dispatch({ type: 'patch', id, patch: { progress: 0 } });
          lastShown = 0;
          continue;
        }
        dispatch({ type: 'patch', id, patch: { upload: 'failed', uploadError: err.message || 'Upload failed' } });
        return;
      }
    }
  }, []);

  const startUpload = useCallback(async (ids) => {
    if (!ids.length) return;
    stopRef.current = false;
    abortRef.current = new AbortController();
    setUploadRun({ running: true, stopped: false, message: null });
    setConfirming(false);
    // A file that failed earlier may have been saved after all: find out first, and never send it twice
    const earlier = ids.filter((id) => itemsRef.current.find((i) => i.id === id)?.upload === 'failed');
    let toSend = ids;
    if (earlier.length) {
      try {
        const found = await checkUploadTokens(earlier);
        Object.entries(found).forEach(([token, art]) => dispatch({ type: 'patch', id: token, patch: { upload: 'uploaded', progress: 1, artworkId: art._id, uploadError: null } }));
        toSend = ids.filter((id) => !found[id]);
      } catch { /* the token on the server still stops a duplicate */ }
    }
    await runPool(toSend, uploadOne, UPLOAD_CONCURRENCY, () => stopRef.current);
    setUploadRun({ running: false, stopped: stopRef.current, message: null });
  }, [uploadOne]);

  startUploadRef.current = startUpload;
  const stopUpload = () => { stopRef.current = true; abortRef.current?.abort(); setUploadRun((r) => ({ ...r, stopped: true })); };

  // The screen

  const counts = useMemo(() => countByStatus(items), [items]);
  const filtered = useMemo(() => items.filter((i) => matchesFilter(i, filter)), [items, filter]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const pageItems = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);
  const selectedIds = useMemo(() => items.filter((i) => selected.has(i.id)).map((i) => i.id), [items, selected]);
  const approvedToUpload = useMemo(() => items.filter(canUpload), [items]);
  const failedItems = useMemo(() => items.filter((i) => i.upload === 'failed'), [items]);
  const noKeywords = approvedToUpload.filter((i) => i.keywords.length === 0).length;
  const analysable = items.filter((i) => i.ready && (i.ai === 'idle' || i.ai === 'error') && i.upload === 'idle' && !i.approved && i.keywords.length === 0);
  const analysing = counts.analyzing;
  const Wrap = view === 'grid' ? Grid : List;
  const editingIndex = filtered.findIndex((i) => i.id === editingId);
  const editing = editingIndex >= 0 ? filtered[editingIndex] : null;

  // Overall progress of the upload: by files, and by bytes sent
  const batch = items.filter((i) => ['uploading', 'uploaded', 'failed'].includes(i.upload) || (uploadRun.running && canUpload(i)));
  const totalBytes = batch.reduce((n, i) => n + i.size, 0);
  const sentBytes = batch.reduce((n, i) => n + i.size * (i.upload === 'uploaded' ? 1 : i.progress || 0), 0);

  const approveIds = (ids) => dispatch({ type: 'approve', ids });
  const applyToSelected = () => {
    const patch = {};
    if (bulkDevice) { patch.device = bulkDevice; patch.deviceChosen = true; }
    if (bulkCategory) patch.category = bulkCategory;
    if (Object.keys(patch).length) dispatch({ type: 'patchMany', ids: selectedIds, patch: (i) => (i.upload === 'uploading' || i.upload === 'uploaded' ? {} : patch) });
  };

  const onDrop = (e) => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files); };

  return (
    <Screen aria-label="Bulk upload">
      <DropArea
        $dragging={dragging} $compact={items.length > 0}
        onDrop={onDrop} onDragOver={(e) => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)}
        onClick={() => inputRef.current?.click()}
      >
        <DropText>{items.length ? 'Add more pictures: drop them here or ' : 'Drop many pictures here or '}<span>browse files</span></DropText>
        {!items.length && <DropHint>JPG, PNG or WEBP, up to {MAX_IMAGE_MB} MB each. Hundreds at once are fine. Videos use the Upload Post tab.</DropHint>}
        <HiddenInput ref={inputRef} type="file" multiple accept={BULK_IMAGE_TYPES.join(',')} onClick={(e) => e.stopPropagation()}
          onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
      </DropArea>

      {notes.length > 0 && (
        <Panel>
          <Message $error>{notes.length} file{notes.length === 1 ? ' was' : 's were'} not added:</Message>
          <ul style={{ margin: '0.4rem 0 0 1rem', maxHeight: 120, overflowY: 'auto' }}>
            {notes.slice(0, 50).map((n, i) => <li key={i}><Muted>{n}</Muted></li>)}
            {notes.length > 50 && <li><Muted>…and {notes.length - 50} more</Muted></li>}
          </ul>
        </Panel>
      )}

      {items.length > 0 && (
        <>
          <Panel>
            <Row $between>
              <Row>
                {['all', ...STATUS_ORDER].map((s) => (
                  <FilterChip key={s} type="button" $active={filter === s} onClick={() => { setFilter(s); setPage(1); }}>
                    {s === 'all' ? 'All' : STATUS_LABEL[s]}<b>{counts[s]}</b>
                  </FilterChip>
                ))}
              </Row>
              <Row>
                <Btn type="button" onClick={() => setView('grid')} $primary={view === 'grid'} aria-pressed={view === 'grid'}>Grid</Btn>
                <Btn type="button" onClick={() => setView('list')} $primary={view === 'list'} aria-pressed={view === 'list'}>List</Btn>
                <MiniSelect value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }} aria-label="Artworks per page">
                  {PAGE_SIZES.map((n) => <option key={n} value={n}>{n} per page</option>)}
                </MiniSelect>
              </Row>
            </Row>

            <Row $mt>
              <Btn type="button" onClick={() => approveIds(items.map((i) => i.id))} disabled={!items.some(canApprove)}>Approve all ({items.filter(canApprove).length})</Btn>
              <Btn type="button" onClick={() => approveIds(selectedIds)} disabled={!selectedIds.length}>Approve selected ({selectedIds.length})</Btn>
              <Btn type="button" $primary onClick={() => setConfirming(true)} disabled={!approvedToUpload.length || uploadRun.running}>Upload approved ({approvedToUpload.length})</Btn>
              {failedItems.length > 0 && <Btn type="button" onClick={() => startUpload(failedItems.filter(canUpload).map((i) => i.id))} disabled={uploadRun.running}>Retry failed ({failedItems.length})</Btn>}
              {uploadRun.running && <Btn type="button" $danger onClick={stopUpload}>Stop uploading</Btn>}
            </Row>

            <Row $mt>
              <Label><input type="checkbox" checked={pageItems.length > 0 && pageItems.every((i) => selected.has(i.id))} onChange={(e) => setSelected((prev) => { const next = new Set(prev); pageItems.forEach((i) => (e.target.checked ? next.add(i.id) : next.delete(i.id))); return next; })} /> Select page</Label>
              <Btn type="button" onClick={() => setSelected(new Set(filtered.map((i) => i.id)))}>Select all ({filtered.length})</Btn>
              <Btn type="button" onClick={() => setSelected(new Set())} disabled={!selected.size}>Clear</Btn>
              <MiniSelect value={bulkDevice} onChange={(e) => setBulkDevice(e.target.value)} aria-label="Device for selected"><option value="">Device…</option>{DEVICES.map((d) => <option key={d}>{d}</option>)}</MiniSelect>
              <MiniSelect value={bulkCategory} onChange={(e) => setBulkCategory(e.target.value)} aria-label="Category for selected"><option value="">Category…</option>{BULK_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</MiniSelect>
              <Btn type="button" onClick={applyToSelected} disabled={!selectedIds.length || (!bulkDevice && !bulkCategory)}>Apply to selected</Btn>
              <Btn type="button" $danger onClick={() => removeIds(selectedIds)} disabled={!selectedIds.length}>Remove selected</Btn>
              <Btn type="button" onClick={() => removeIds(items.filter((i) => i.upload === 'uploaded').map((i) => i.id))} disabled={!counts.uploaded}>Clear uploaded</Btn>
            </Row>

            <Row $mt>
              {ai.checked && ai.available && (
                <>
                  <Label><input type="checkbox" checked={autoAnalyze} onChange={(e) => setAutoAnalyze(e.target.checked)} /> AI keywords for new pictures</Label>
                  <Btn type="button" onClick={() => queueAi(analysable.map((i) => i.id))} disabled={!analysable.length}>Analyse pending ({analysable.length})</Btn>
                  {analysing > 0 && <Btn type="button" $danger onClick={stopAi}>Stop AI</Btn>}
                  {analysing > 0 && <Muted><Spin /> {analysing} left to analyse</Muted>}
                </>
              )}
              {ai.checked && !ai.available && <Muted>AI keyword suggestions are off{ai.reason ? `: ${ai.reason}` : ''} You can still type keywords and upload.</Muted>}
            </Row>
            {aiNotice && <Message $error>{aiNotice}</Message>}
            <Message>Keywords from the AI are only suggestions. Nothing is saved until you approve it and press Upload approved.</Message>

            {(uploadRun.running || batch.length > 0) && counts.uploading + counts.uploaded + counts.failed > 0 && (
              <div style={{ marginTop: '0.8rem' }}>
                <Row $between>
                  <Muted>{counts.uploaded} of {batch.length} uploaded{counts.failed ? ` · ${counts.failed} failed` : ''}{uploadRun.running ? ' · uploading…' : uploadRun.stopped ? ' · stopped' : ''}</Muted>
                  <Muted>{totalBytes ? Math.round((sentBytes / totalBytes) * 100) : 0}%</Muted>
                </Row>
                <ProgressTrack $value={totalBytes ? sentBytes / totalBytes : 0}><div /></ProgressTrack>
              </div>
            )}
          </Panel>

          {confirming && (
            <ConfirmBar>
              <p>
                Upload <strong>{approvedToUpload.length}</strong> approved artwork{approvedToUpload.length === 1 ? '' : 's'} to the live site?
                {noKeywords > 0 && <> <strong>{noKeywords}</strong> of them have no keywords, so search will only find them by title or category.</>}
                {' '}{items.length - approvedToUpload.length - counts.uploaded} other{items.length - approvedToUpload.length - counts.uploaded === 1 ? '' : 's'} stay here, not uploaded.
              </p>
              <Row>
                <Btn type="button" onClick={() => setConfirming(false)}>Cancel</Btn>
                <Btn type="button" $primary onClick={() => startUpload(approvedToUpload.map((i) => i.id))}>Yes, upload</Btn>
              </Row>
            </ConfirmBar>
          )}

          {pageItems.length === 0 ? (
            <Panel><Muted>No artworks with this status.</Muted></Panel>
          ) : (
            <Wrap>
              {pageItems.map((item) => (
                <ReviewItem
                  key={item.id} item={item} view={view} selected={selected.has(item.id)} aiAvailable={ai.available}
                  onSelect={onSelect} onPatch={onPatch} onKeywords={onKeywords} onRegenerate={onRegenerate}
                  onToggleApprove={onToggleApprove} onRemove={onRemove} onEdit={onEdit} onRetry={onRetry}
                />
              ))}
            </Wrap>
          )}

          <Pager>
            <Btn type="button" onClick={() => setPage(Math.max(1, safePage - 1))} disabled={safePage <= 1}>← Prev</Btn>
            <Muted>Page {safePage} of {pageCount} · {filtered.length} artwork{filtered.length === 1 ? '' : 's'}</Muted>
            <Btn type="button" onClick={() => setPage(Math.min(pageCount, safePage + 1))} disabled={safePage >= pageCount}>Next →</Btn>
          </Pager>
        </>
      )}

      {editing && (
        <EditModal
          item={editing} hasPrev={editingIndex > 0} hasNext={editingIndex < filtered.length - 1} aiAvailable={ai.available}
          onClose={() => setEditingId(null)}
          onPrev={() => setEditingId(filtered[editingIndex - 1].id)} onNext={() => setEditingId(filtered[editingIndex + 1].id)}
          onPatch={onPatch} onKeywords={onKeywords} onRegenerate={onRegenerate} onToggleApprove={onToggleApprove}
        />
      )}
    </Screen>
  );
};

export default BulkUpload;
