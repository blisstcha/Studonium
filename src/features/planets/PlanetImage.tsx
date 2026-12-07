import { useEffect, useState } from 'react';
import { planetImageUrl } from './planets.catalog';
import './planet-image.css';

export default function PlanetImage({ image, alt = '', width = 640, height = 640, loading, className = '' }: {
  image: string;
  alt?: string;
  width?: number;
  height?: number;
  loading?: 'lazy' | 'eager';
  className?: string;
}) {
  const src = planetImageUrl(image);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);

  if (failed) return <span className={`studonium-planet-image-fallback ${className}`} role="img" aria-label={`${alt || 'Ilustración del planeta'} · imagen no disponible`}>
    <svg viewBox="0 0 90 90" fill="none" aria-hidden="true"><circle cx="45" cy="45" r="24" fill="#eadcf2" stroke="currentColor" strokeWidth="1.5" /><ellipse cx="45" cy="45" rx="37" ry="10" stroke="currentColor" strokeWidth="1.5" transform="rotate(-25 45 45)" /><path d="M33 31a18 18 0 0 1 17-4M66 13v8m-4-4h8" stroke="#fffafc" strokeWidth="3" strokeLinecap="round" /></svg>
  </span>;

  return <img src={src} alt={alt} width={width} height={height} loading={loading} decoding="async" className={className || undefined} onError={() => setFailed(true)} />;
}
