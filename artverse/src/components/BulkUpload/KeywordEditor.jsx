// Editable keyword chips for one artwork: remove with the cross, add by typing (Enter or comma, a pasted list works),
// regenerate with AI. A dashed yellow chip is a name the AI was only fairly sure about, click its text to confirm it.
import { useState } from 'react';
import { MAX_KEYWORDS, MAX_KEYWORD_LENGTH } from '../../data/keywords';
import { addKeywordsFromText, removeKeyword, confirmKeyword } from './bulkLogic';
import { Chips, KChip, MiniInput, Row, SmallBtn, Spin, Message, AiNote } from './styledComponents';

const KeywordEditor = ({ keywords, onChange, disabled = false, compact = false, aiAvailable = false, aiState = 'idle', aiError = null, onRegenerate }) => {
  const [text, setText] = useState('');
  const [error, setError] = useState(null);
  const busy = aiState === 'queued' || aiState === 'running';

  const add = () => {
    if (!text.trim()) return;
    const result = addKeywordsFromText(keywords, text);
    if (result.list !== keywords) onChange(result.list);
    setError(result.error || null);
    setText(result.error ? text : '');
  };

  return (
    <div>
      <Chips $compact={compact} aria-label="Keywords">
        {busy && keywords.length === 0 && <AiNote>{aiState === 'queued' ? 'Waiting for AI analysis…' : 'Analysing the picture…'}</AiNote>}
        {!busy && keywords.length === 0 && <AiNote>No keywords yet.</AiNote>}
        {keywords.map((k) => (
          <KChip key={k.text} $uncertain={k.uncertain} title={k.uncertain ? 'The AI was not sure about this name. Click the word to confirm it, or remove it.' : undefined}>
            <span className="label" onClick={() => k.uncertain && !disabled && onChange(confirmKeyword(keywords, k.text))}>{k.uncertain ? `${k.text} ?` : k.text}</span>
            <button type="button" disabled={disabled} onClick={() => onChange(removeKeyword(keywords, k.text))} aria-label={`Remove ${k.text}`}>×</button>
          </KChip>
        ))}
      </Chips>
      <Row $mt style={{ flexWrap: 'nowrap' }}>
        <MiniInput
          value={text} disabled={disabled} maxLength={MAX_KEYWORD_LENGTH * 6}
          placeholder={`Add keyword (${keywords.length}/${MAX_KEYWORDS})`}
          aria-label="Add a keyword"
          onChange={(e) => { setText(e.target.value); setError(null); }}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); } }}
          onBlur={add}
        />
        {aiAvailable && onRegenerate && (
          <SmallBtn type="button" onClick={onRegenerate} disabled={disabled || busy} title="Ask the AI for a new list. The current keywords are replaced.">
            {busy ? <><Spin /> AI</> : keywords.length ? 'Regenerate' : 'Generate'}
          </SmallBtn>
        )}
      </Row>
      {error && <Message $error role="alert">{error}</Message>}
      {aiError && !busy && <Message $error>{aiError}</Message>}
    </div>
  );
};

export default KeywordEditor;
