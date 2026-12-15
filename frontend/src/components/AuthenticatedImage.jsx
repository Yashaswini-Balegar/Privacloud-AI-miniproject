import { useEffect, useRef, useState } from 'react';
import { api } from '../services/api';

export default function AuthenticatedImage({
  fileId,
  variant = 'original',
  localSrc = null,
  fallbackSrc = null,
  alt = '',
  className = '',
  onError,
  ...imageProps
}) {
  const [src, setSrc] = useState(localSrc || fallbackSrc || '');
  const [failed, setFailed] = useState(false);
  const objectUrlRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    objectUrlRef.current = null;

    setFailed(false);
    if (localSrc) {
      setSrc(localSrc);
      return () => {};
    }

    setSrc('');
    const loadPreview = variant === 'masked'
      ? api.getMaskedPreview(fileId)
      : api.getOriginalPreview(fileId);

    loadPreview.then((blob) => {
      const objectUrl = URL.createObjectURL(blob);
      if (cancelled) {
        URL.revokeObjectURL(objectUrl);
        return;
      }
      objectUrlRef.current = objectUrl;
      setSrc(objectUrl);
    }).catch(() => {
      if (cancelled) return;
      if (fallbackSrc) setSrc(fallbackSrc);
      else setFailed(true);
    });

    return () => {
      cancelled = true;
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, [fileId, variant, localSrc, fallbackSrc]);

  const handleError = (event) => {
    if (fallbackSrc && src !== fallbackSrc) {
      setSrc(fallbackSrc);
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      return;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setFailed(true);
    onError?.(event);
  };

  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={alt || 'Preview unavailable'}
        aria-busy={!failed}
        className={`${className} bg-slate-100`}
      />
    );
  }

  return <img {...imageProps} src={src} alt={alt} className={className} onError={handleError} />;
}
