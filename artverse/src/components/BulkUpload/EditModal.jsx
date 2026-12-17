// A large view of one artwork with all its details, opened from the review screen. It is a window on the same
// screen, not a new page. The arrows move to the previous and next artwork of the current list.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { DEVICES } from '../../data/artworks';
import { MAX_TITLE_LENGTH } from '../../data/keywords';
import { BULK_CATEGORIES, displayStatus, STATUS_LABEL, isLocked, canApprove } from './bulkLogic';
import KeywordEditor from './KeywordEditor';
import { Overlay, Modal, BigPreview, Body, Badge, MiniInput, MiniSelect, TwoCols, Btn, Row, Muted, Message, Label } from './styledComponents';

const EditModal = ({ item, hasPrev, hasNext, aiAvailable, onClose, onPrev, onNext, onPatch, onKeywords, onRegenerate, onToggleApprove }) => {
  // The full picture is only loaded while this window is open
  const [url, setUrl] = useState(null);
  useEffect(() => {
    const made = URL.createObjectURL(item.file);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [item.file]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      const typing = ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName);
      if (!typing && e.key === 'ArrowLeft' && hasPrev) onPrev();
      if (!typing && e.key === 'ArrowRight' && hasNext) onNext();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, onPrev, onNext, hasPrev, hasNext]);

  const status = displayStatus(item);
  const locked = isLocked(item);

  return createPortal(
    <Overlay onClick={onClose} role="dialog" aria-modal="true" aria-label={`Edit ${item.name}`}>
      <Modal onClick={(e) => e.stopPropagation()}>
        <BigPreview>{url && <img src={url} alt={item.name} draggable={false} />}</BigPreview>
        <Body $pad={0}>
          <Row $between>
            <Badge $s={status}>{STATUS_LABEL[status]}</Badge>
            <Btn type="button" onClick={onClose}>Close</Btn>
          </Row>
          <Muted>{item.name}{item.width ? ` · ${item.width}×${item.height}` : ''}</Muted>
          <Label as="span">Title</Label>
          <MiniInput value={item.title} disabled={locked} maxLength={MAX_TITLE_LENGTH} placeholder="Title (optional)" onChange={(e) => onPatch(item.id, { title: e.target.value })} />
          <TwoCols>
            <div>
              <Label as="span">Device</Label>
              <MiniSelect style={{ width: '100%' }} value={item.device} disabled={locked} onChange={(e) => onPatch(item.id, { device: e.target.value })}>
                {DEVICES.map((d) => <option key={d} value={d}>{d}</option>)}
              </MiniSelect>
            </div>
            <div>
              <Label as="span">Category</Label>
              <MiniSelect style={{ width: '100%' }} value={item.category} disabled={locked} onChange={(e) => onPatch(item.id, { category: e.target.value })}>
                {BULK_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </MiniSelect>
            </div>
          </TwoCols>
          <Label as="span">Keywords</Label>
          <KeywordEditor
            keywords={item.keywords} disabled={locked} aiAvailable={aiAvailable} aiState={item.ai} aiError={item.aiError}
            onChange={(list) => onKeywords(item.id, list)} onRegenerate={() => onRegenerate(item.id)}
          />
          {item.warning && <Message>⚠ {item.warning}. The gallery shows 16:9 and 9:16 artworks.</Message>}
          {item.uploadError && item.upload === 'failed' && <Message $error>⚠ {item.uploadError}</Message>}
          <Row $mt $between>
            <Row>
              <Btn type="button" onClick={onPrev} disabled={!hasPrev}>← Previous</Btn>
              <Btn type="button" onClick={onNext} disabled={!hasNext}>Next →</Btn>
            </Row>
            {!locked && (
              <Btn type="button" $primary={!item.approved} onClick={() => onToggleApprove(item.id)} disabled={!item.approved && !canApprove(item)}>
                {item.approved ? 'Unapprove' : 'Approve'}
              </Btn>
            )}
          </Row>
        </Body>
      </Modal>
    </Overlay>,
    document.body,
  );
};

export default EditModal;
