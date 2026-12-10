// Keyword chooser for the upload form. Predefined keywords are chips that can be clicked on and off, and the
// admin can type their own. The chosen keywords are always shown in one place, even when the list is closed.
// Duplicates are refused ignoring upper and lower case. The backend checks everything again.
//
// value is the list of chosen keywords, onChange is called with the new list.

import { useState } from 'react';
import { KEYWORD_GROUPS, MAX_KEYWORDS, MAX_KEYWORD_LENGTH } from '../../data/keywords';
import {
  PickerWrapper,
  PickerHeader,
  HeaderCount,
  Chevron,
  SelectedArea,
  SelectedEmpty,
  Chip,
  RemovableChip,
  Panel,
  GroupName,
  ChipRow,
  CustomRow,
  CustomInput,
  AddButton,
  Hint,
} from './styledComponents';

const tidy = (text) => text.replace(/\s+/g, ' ').trim();
const same = (a, b) => a.toLowerCase() === b.toLowerCase();
const has = (list, word) => list.some((k) => same(k, word));

// The way the keyword is written in the groups wins over how it was typed ("iron man" becomes "Iron Man")
const allSuggested = KEYWORD_GROUPS.flatMap((g) => g.keywords);
const canonical = (word) => allSuggested.find((k) => same(k, word)) || word;

const KeywordPicker = ({ value, onChange, disabled = false }) => {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState('');
  const [message, setMessage] = useState(null);

  const toggle = (word) => {
    setMessage(null);
    if (has(value, word)) return onChange(value.filter((k) => !same(k, word)));
    if (value.length >= MAX_KEYWORDS) return setMessage(`At most ${MAX_KEYWORDS} keywords.`);
    onChange([...value, word]);
  };

  const addCustom = () => {
    const word = tidy(custom);
    if (!word) return;
    if (word.length > MAX_KEYWORD_LENGTH) return setMessage(`A keyword can have at most ${MAX_KEYWORD_LENGTH} characters.`);
    if (!/^[\p{L}\p{N}][\p{L}\p{N} .'&+\-/]*$/u.test(word)) return setMessage('Use letters, numbers, spaces and . \' & + - / only.');
    if (has(value, word)) return setMessage(`"${canonical(word)}" is already added.`);
    if (value.length >= MAX_KEYWORDS) return setMessage(`At most ${MAX_KEYWORDS} keywords.`);
    onChange([...value, canonical(word)]);
    setCustom('');
    setMessage(null);
  };

  const onKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault(); // Enter must not submit the upload
      addCustom();
    }
  };

  return (
    <PickerWrapper>
      <PickerHeader type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} disabled={disabled}>
        <span>Keywords <em>(optional)</em></span>
        <HeaderCount>{value.length ? `${value.length} selected` : ''}</HeaderCount>
        <Chevron $open={open} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></Chevron>
      </PickerHeader>

      <SelectedArea aria-label="Selected keywords">
        {value.length === 0 ? (
          <SelectedEmpty>No keywords selected</SelectedEmpty>
        ) : (
          value.map((word) => (
            <RemovableChip key={word} type="button" onClick={() => toggle(word)} disabled={disabled} title="Remove">
              {word}<span aria-hidden="true">×</span>
            </RemovableChip>
          ))
        )}
      </SelectedArea>

      {open && (
        <Panel>
          {KEYWORD_GROUPS.map((group) => (
            <div key={group.name}>
              <GroupName>{group.name}</GroupName>
              <ChipRow>
                {group.keywords.map((word) => (
                  <Chip
                    key={word}
                    type="button"
                    $selected={has(value, word)}
                    aria-pressed={has(value, word)}
                    onClick={() => toggle(word)}
                    disabled={disabled}
                  >
                    {word}
                  </Chip>
                ))}
              </ChipRow>
            </div>
          ))}

          <div>
            <GroupName>Your own</GroupName>
            <CustomRow>
              <CustomInput
                value={custom}
                onChange={(e) => { setCustom(e.target.value); setMessage(null); }}
                onKeyDown={onKeyDown}
                placeholder="Type a keyword, press Enter"
                maxLength={MAX_KEYWORD_LENGTH}
                aria-label="Custom keyword"
                disabled={disabled}
              />
              <AddButton type="button" onClick={addCustom} disabled={disabled || !custom.trim()}>Add</AddButton>
            </CustomRow>
          </div>
        </Panel>
      )}

      {message && <Hint role="alert">{message}</Hint>}
    </PickerWrapper>
  );
};

export default KeywordPicker;
