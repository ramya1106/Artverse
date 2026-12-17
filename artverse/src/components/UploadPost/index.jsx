import { useState, useCallback, useRef } from 'react';
import { uploadArtwork } from '../../api';
import { Spinner, Label } from '../../styles/shared';
import { DEVICES } from '../../data/artworks';
import { MAX_TITLE_LENGTH } from '../../data/keywords';
import KeywordPicker from '../KeywordPicker';
import AiKeywords from './AiKeywords';
import PriceFields from '../PriceFields';
import { DEFAULT_PRICE_VALUE, priceValueError } from '../PriceFields/priceLogic';
import { MAX_IMAGE_MB, MAX_VIDEO_MB, MAX_IMAGE_BYTES, MAX_VIDEO_BYTES, formatFileSize } from '../../data/uploadLimits';
import {
  FormWrapper,
  DropZone,
  DropIcon,
  DropLabel,
  DropHint,
  HiddenInput,
  PreviewWrapper,
  PreviewImage,
  PreviewVideo,
  PreviewOverlay,
  RemoveButton,
  FormGroup,
  Select,
  TextInput,
  VideoBadge,
  SubmitButton,
  SuccessCard,
  SuccessIconWrapper,
  SuccessTitle,
  SuccessSub,
  ResetButton,
} from './styledComponents';

const IMAGE_CATEGORIES = ['Top', 'Premium'];
// A video is a free Live Wallpaper, or Premium (watermarked until it is bought)
const VIDEO_CATEGORIES = ['Live Wallpapers', 'Premium'];

// Reads the width and height of a picture or video in the browser. Used to suggest Mobile or Desktop,
// and for a video, to tell the server its shape. Gives null if it cannot be read.
const measure = (url, isVideo) =>
  new Promise((resolve) => {
    const element = document.createElement(isVideo ? 'video' : 'img');
    const done = (value) => { element.onload = element.onloadedmetadata = element.onerror = null; resolve(value); };
    element.onload = () => done({ width: element.naturalWidth, height: element.naturalHeight });
    element.onloadedmetadata = () => done({ width: element.videoWidth, height: element.videoHeight });
    element.onerror = () => done(null);
    setTimeout(() => done(null), 8000);
    element.src = url;
  });

const UploadIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
    <polyline points="17 8 12 3 7 8" />
    <line x1="12" y1="3" x2="12" y2="15" />
  </svg>
);

const XIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

const CheckIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

const UploadPost = () => {
  const [file,      setFile]      = useState(null);
  const [preview,   setPreview]   = useState(null);
  const [isVideo,   setIsVideo]   = useState(false);
  const [category,  setCategory]  = useState('Top');
  const [device,    setDevice]    = useState('Mobile');
  const [size,      setSize]      = useState(null); // { width, height } of the chosen file
  const [title,     setTitle]     = useState('');
  const [keywords,  setKeywords]  = useState([]); // optional
  const [price,     setPrice]     = useState(DEFAULT_PRICE_VALUE); // default or custom Premium price
  const [dragging,  setDragging]  = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error,     setError]     = useState(null);
  const [success,   setSuccess]   = useState(false);
  const inputRef = useRef(null);

  const processFile = useCallback((f) => {
    if (!f) return;
    const fileIsVideo = f.type === 'video/mp4';
    const fileIsImage = f.type.startsWith('image/');
    if (!fileIsImage && !fileIsVideo) {
      setError('Only image files and MP4 videos are supported.');
      return;
    }
    // The backend checks the size again, this just tells the artist straight away
    if (f.size === 0) {
      setError('This file is empty.');
      return;
    }
    if (f.size > (fileIsVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES)) {
      setError(fileIsVideo
        ? `This video is ${formatFileSize(f.size)}. Videos can be up to ${MAX_VIDEO_MB} MB.`
        : `This image is ${formatFileSize(f.size)}. Images can be up to ${MAX_IMAGE_MB} MB.`);
      if (inputRef.current) inputRef.current.value = ''; // so the same file can be picked again after it is fixed
      return;
    }
    setFile(f);
    setIsVideo(fileIsVideo);
    const url = URL.createObjectURL(f);
    setPreview(url);
    setError(null);
    setSize(null);
    if (fileIsVideo) setCategory('Live Wallpapers');
    // Taller than wide is suggested as Mobile, anything else as Desktop. The artist can change it.
    measure(url, fileIsVideo).then((found) => {
      if (!found || !found.width || !found.height) return;
      setSize(found);
      setDevice(found.height > found.width ? 'Mobile' : 'Desktop');
    });
  }, []);

  const handleDrop      = useCallback((e) => { e.preventDefault(); setDragging(false); processFile(e.dataTransfer.files[0]); }, [processFile]);
  const handleDragOver  = (e) => { e.preventDefault(); setDragging(true); };
  const handleDragLeave = () => setDragging(false);
  const handleFileInput = (e) => processFile(e.target.files[0]);

  const handleRemove = () => {
    setFile(null);
    setPreview(null);
    setIsVideo(false);
    setError(null);
    setCategory('Top');
    setDevice('Mobile');
    setSize(null);
    setTitle('');
    setKeywords([]);
    setPrice(DEFAULT_PRICE_VALUE);
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleSubmit = async () => {
    if (!file) return;
    const priceProblem = category === 'Premium' ? priceValueError(price) : null;
    if (priceProblem) { setError(priceProblem); return; }
    setUploading(true);
    setError(null);
    try {
      await uploadArtwork(file, { category, device, title: title.trim(), keywords, ...(isVideo && size ? size : {}), ...(category === 'Premium' && price.mode === 'custom' ? { price } : {}) });
      setSuccess(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  };

  // Back to an empty form after a successful upload
  const handleReset = () => {
    setSuccess(false);
    handleRemove();
  };

  if (success) {
    return (
      <SuccessCard>
        <SuccessIconWrapper><CheckIcon /></SuccessIconWrapper>
        <SuccessTitle>{isVideo ? 'Wallpaper Published' : 'Artwork Published'}</SuccessTitle>
        <SuccessSub>"{file?.name}" added to {device} · {category}.</SuccessSub>
        <ResetButton onClick={handleReset}>Upload another</ResetButton>
      </SuccessCard>
    );
  }

  return (
    <FormWrapper>
      {!preview ? (
        <DropZone
          $dragging={dragging}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onClick={() => inputRef.current?.click()}
        >
          <DropIcon><UploadIcon /></DropIcon>
          <DropLabel>Drop image or video here or <span>browse files</span></DropLabel>
          <DropHint>Images: JPG, PNG, WEBP (up to {MAX_IMAGE_MB} MB) — Videos: MP4 (up to {MAX_VIDEO_MB} MB)</DropHint>
          <HiddenInput
            ref={inputRef}
            type="file"
            accept="image/*,video/mp4"
            onChange={handleFileInput}
          />
        </DropZone>
      ) : (
        <PreviewWrapper>
          {isVideo
            ? <PreviewVideo src={preview} muted loop autoPlay playsInline />
            : <PreviewImage src={preview} alt="Preview" />
          }
          <PreviewOverlay>
            <RemoveButton onClick={handleRemove} title="Remove">
              <XIcon />
            </RemoveButton>
          </PreviewOverlay>
        </PreviewWrapper>
      )}

      <FormGroup>
        <Label htmlFor="device">Device</Label>
        <Select
          id="device"
          value={device}
          onChange={(e) => setDevice(e.target.value)}
        >
          {DEVICES.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </Select>
      </FormGroup>

      <FormGroup>
        <Label htmlFor="category">Category</Label>
        <Select
          id="category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          {(isVideo ? VIDEO_CATEGORIES : IMAGE_CATEGORIES).map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </Select>
      </FormGroup>
      {isVideo && category === 'Premium' && (
        <VideoBadge>
          📹 A watermarked copy is shown and given for free. The original stays private until it is bought. Making it takes a little while.
        </VideoBadge>
      )}

      <FormGroup>
        <Label htmlFor="title">Title <span style={{ opacity: 0.6 }}>(optional)</span></Label>
        <TextInput
          id="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={MAX_TITLE_LENGTH}
          placeholder="Helps visitors find it in search"
          disabled={uploading}
        />
      </FormGroup>

      {/* AI suggestions are for pictures only. Videos keep the form exactly as it was. */}
      {!isVideo && (
        <AiKeywords
          file={file} size={size} keywords={keywords} onKeywordsChange={setKeywords}
          title={title} onTitleSuggested={setTitle} disabled={uploading}
        />
      )}
      <KeywordPicker value={keywords} onChange={setKeywords} disabled={uploading} />

      {category === 'Premium' && <PriceFields value={price} onChange={setPrice} disabled={uploading} idPrefix="upload-price" />}

      {error && (
        <p style={{ color: '#e74c3c', fontSize: '0.7rem', marginBottom: '1rem', letterSpacing: '0.05em' }}>
          ⚠ {error}
        </p>
      )}

      <SubmitButton onClick={handleSubmit} disabled={!file || uploading}>
        {uploading
          ? <><Spinner /> Uploading…</>
          : isVideo ? 'Publish Wallpaper' : 'Publish Artwork'
        }
      </SubmitButton>
    </FormWrapper>
  );
};

export default UploadPost;
