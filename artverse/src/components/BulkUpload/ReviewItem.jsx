// One artwork in the review screen, as a card (grid view) or a row (list view). Everything can be edited right here.
import { memo } from 'react';
import { DEVICES } from '../../data/artworks';
import { MAX_TITLE_LENGTH } from '../../data/keywords';
import { BULK_CATEGORIES, displayStatus, STATUS_LABEL, isLocked, canApprove } from './bulkLogic';
import KeywordEditor from './KeywordEditor';
import {
  Card, ListRow, Thumb, ThumbEmpty, SelectBox, Badge, BadgeCorner, WarnTag, Body, FileName, TwoCols, Actions, ErrorText,
  MiniInput, MiniSelect, SmallBtn, ProgressTrack, Spin,
} from './styledComponents';

const StatusBadge = ({ status }) => (
  <Badge $s={status}>{(status === 'analyzing' || status === 'uploading') && <Spin />}{STATUS_LABEL[status]}</Badge>
);

const ReviewItem = ({ item, view, selected, aiAvailable, onSelect, onPatch, onKeywords, onRegenerate, onToggleApprove, onRemove, onEdit, onRetry }) => {
  const status = displayStatus(item);
  const locked = isLocked(item);
  const list = view === 'list';

  const thumb = (
    <Thumb $list={list} onClick={() => onEdit(item.id)} title="Open the large view to edit">
      {item.thumbUrl ? <img src={item.thumbUrl} alt={item.name} draggable={false} /> : <ThumbEmpty>{item.ready ? 'NO PREVIEW' : 'LOADING…'}</ThumbEmpty>}
      {!list && <SelectBox $overlay type="checkbox" checked={selected} onClick={(e) => e.stopPropagation()} onChange={() => onSelect(item.id)} aria-label={`Select ${item.name}`} />}
      {!list && <BadgeCorner><StatusBadge status={status} /></BadgeCorner>}
    </Thumb>
  );

  const fields = (
    <>
      <MiniInput
        value={item.title} disabled={locked} maxLength={MAX_TITLE_LENGTH} placeholder="Title (optional)" aria-label="Title"
        onChange={(e) => onPatch(item.id, { title: e.target.value })}
      />
      <TwoCols>
        <MiniSelect value={item.device} disabled={locked} aria-label="Device" onChange={(e) => onPatch(item.id, { device: e.target.value })}>
          {DEVICES.map((d) => <option key={d} value={d}>{d}</option>)}
        </MiniSelect>
        <MiniSelect value={item.category} disabled={locked} aria-label="Category" onChange={(e) => onPatch(item.id, { category: e.target.value })}>
          {BULK_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </MiniSelect>
      </TwoCols>
    </>
  );

  const keywords = (
    <KeywordEditor
      compact keywords={item.keywords} disabled={locked} aiAvailable={aiAvailable} aiState={item.ai} aiError={item.aiError}
      onChange={(list) => onKeywords(item.id, list)} onRegenerate={() => onRegenerate(item.id)}
    />
  );

  const actions = (
    <Actions>
      {item.upload === 'uploading' && <ProgressTrack $thin $value={item.progress} style={{ flexBasis: '100%' }}><div /></ProgressTrack>}
      {item.warning && <WarnTag title="The gallery shows 16:9 and 9:16 artworks">{item.warning}</WarnTag>}
      {item.upload === 'failed' && <SmallBtn type="button" onClick={() => onRetry(item.id)}>Retry</SmallBtn>}
      {!locked && (
        <SmallBtn type="button" $primary={!item.approved && canApprove(item)} onClick={() => onToggleApprove(item.id)} disabled={!item.approved && !canApprove(item) && item.upload !== 'failed'}>
          {item.approved ? 'Unapprove' : 'Approve'}
        </SmallBtn>
      )}
      <SmallBtn type="button" onClick={() => onEdit(item.id)}>Edit</SmallBtn>
      {item.upload !== 'uploading' && <SmallBtn type="button" $danger onClick={() => onRemove(item.id)} title={item.upload === 'uploaded' ? 'Remove from this list (the artwork stays on the site)' : 'Remove from the selection'}>Remove</SmallBtn>}
    </Actions>
  );
  const error = item.uploadError && item.upload === 'failed' ? <ErrorText>⚠ {item.uploadError}</ErrorText> : null;

  if (list) {
    return (
      <ListRow $status={status} $selected={selected}>
        <SelectBox type="checkbox" checked={selected} onChange={() => onSelect(item.id)} aria-label={`Select ${item.name}`} />
        {thumb}
        <Body $pad={0}><StatusBadge status={status} /><FileName>{item.name}</FileName>{fields}</Body>
        <Body $pad={0}>{keywords}{error}</Body>
        <Body $pad={0}>{actions}</Body>
      </ListRow>
    );
  }
  return (
    <Card $status={status} $selected={selected}>
      {thumb}
      <Body>
        <FileName>{item.name}</FileName>
        {fields}
        {keywords}
        {error}
        {actions}
      </Body>
    </Card>
  );
};

export default memo(ReviewItem);
