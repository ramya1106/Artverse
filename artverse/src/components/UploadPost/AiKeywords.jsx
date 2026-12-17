// "Generate AI Keywords" for the single image upload form. It uses the SAME backend call as the bulk screen
// (suggestKeywords -> /artverse/admin/keywords/suggest) and the same small 1024px copy of the picture, so both screens follow the
// same rules. Nothing is saved or uploaded by this: the words land in the keyword list above the Publish button where
// they can be edited or removed, and the artwork is only published when the admin presses Publish.
import { useEffect, useRef, useState } from 'react';
import { fetchKeywordStatus, suggestKeywords } from '../../api';
import { makeAnalysisBlob } from '../BulkUpload/imageTools';
import { mergeAiKeywords, addUnsure, wordsToAvoid } from './aiMerge';
import { MAX_KEYWORDS } from '../../data/keywords';
import { Spinner } from '../../styles/shared';
import { AiBox, AiButton, AiNote, AiError, UnsureRow, UnsureChip } from './styledComponents';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const AiKeywords = ({ file, size, keywords, onKeywordsChange, title, onTitleSuggested, disabled }) => {
  const [status, setStatus] = useState({ checked: false, available: false, reason: null });
  const [phase, setPhase] = useState('idle'); // idle | running | error | done
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [unsure, setUnsure] = useState([]);
  const aiWords = useRef([]);   // the words the AI added (and that may still be in the list)
  const run = useRef(0);        // a newer request, or a different file, makes an older answer stale
  const kwRef = useRef(keywords);
  kwRef.current = keywords;

  useEffect(() => {
    let cancelled = false;
    fetchKeywordStatus()
      .then((s) => { if (!cancelled) setStatus({ checked: true, available: !!s.available, reason: s.reason || null }); })
      .catch(() => { if (!cancelled) setStatus({ checked: true, available: false, reason: 'Could not check whether AI suggestions are available.' }); });
    return () => { cancelled = true; };
  }, []);

  // A different picture starts fresh: no old unsure names, and answers still on their way are ignored
  useEffect(() => {
    run.current += 1;
    aiWords.current = [];
    setUnsure([]); setPhase('idle'); setError(null); setNotice(null);
  }, [file]);

  const generate = async (regenerate) => {
    const id = ++run.current;
    setPhase('running'); setError(null); setNotice(null);
    try {
      const blob = await makeAnalysisBlob(file);
      let answer;
      for (let attempt = 0; ; attempt++) {
        try {
          answer = await suggestKeywords(blob, {
            width: size?.width, height: size?.height, regenerate,
            avoid: regenerate ? wordsToAvoid(kwRef.current, aiWords.current) : [],
          });
          break;
        } catch (err) {
          if (err.status === 429 && attempt < 3 && id === run.current) { // told to slow down: wait, then ask again
            const seconds = err.retryAfter || 10;
            setNotice(`The AI asked us to slow down. Trying again in ${seconds} seconds…`);
            await wait(seconds * 1000);
            if (id !== run.current) return;
            continue;
          }
          throw err;
        }
      }
      if (id !== run.current) return; // the admin changed the picture meanwhile
      const merged = mergeAiKeywords({ current: kwRef.current, aiWords: aiWords.current, suggestions: answer.keywords || [], regenerate });
      aiWords.current = merged.aiWords;
      onKeywordsChange(merged.keywords);
      setUnsure(merged.unsure);
      if (answer.title && !title.trim()) onTitleSuggested(answer.title); // only fills an empty title, the admin can change it
      setNotice(merged.skipped ? `The list is full (${MAX_KEYWORDS} keywords), ${merged.skipped} suggestion${merged.skipped > 1 ? 's were' : ' was'} not added.` : null);
      setPhase('done');
    } catch (err) {
      if (id !== run.current) return;
      setNotice(null);
      setError(err.message || 'Could not get keyword suggestions.');
      setPhase('error');
    }
  };

  const keepUnsure = (word) => {
    const next = addUnsure({ current: kwRef.current, aiWords: aiWords.current, word });
    aiWords.current = next.aiWords;
    onKeywordsChange(next.keywords);
    setUnsure((list) => list.filter((w) => w !== word));
  };

  const running = phase === 'running';
  const hasRun = phase === 'done' || (phase === 'error' && aiWords.current.length > 0);
  const label = running ? 'Analysing the picture…' : phase === 'error' ? 'Try again' : hasRun ? 'Regenerate AI Keywords' : 'Generate AI Keywords';

  return (
    <AiBox>
      <AiButton type="button" onClick={() => generate(hasRun)} disabled={disabled || running || !file || !status.available}
        title={!file ? 'Choose an image first' : !status.available ? (status.reason || 'AI suggestions are not available') : undefined}>
        {running && <Spinner />}{label}
      </AiButton>
      {!status.checked && <AiNote>Checking AI…</AiNote>}
      {status.checked && !status.available && <AiNote>{status.reason || 'AI keyword suggestions are not set up on the server.'}</AiNote>}
      {status.available && !file && <AiNote>Choose an image to generate keywords.</AiNote>}
      {status.available && file && phase === 'idle' && <AiNote>Suggestions are added to the keywords below. Nothing is saved until you press Publish.</AiNote>}
      {phase === 'done' && !notice && <AiNote>Keywords added below. Edit or remove any of them. Regenerating replaces only the AI ones.</AiNote>}
      {notice && <AiNote role="status">{notice}</AiNote>}
      {error && <AiError role="alert">{error}</AiError>}
      {unsure.length > 0 && (
        <UnsureRow>
          <AiNote>The AI was not sure about these. Click to keep one:</AiNote>
          {unsure.map((w) => <UnsureChip key={w} type="button" onClick={() => keepUnsure(w)} disabled={disabled}>+ {w}</UnsureChip>)}
        </UnsureRow>
      )}
    </AiBox>
  );
};

export default AiKeywords;
