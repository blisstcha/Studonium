import coinImage from '../assets/studonium-coin.webp';
import './studonium-coin.css';

export default function StudoniumCoin({ size = 24, className = '' }: { size?: number; className?: string }) {
  return <img src={coinImage} alt="" aria-hidden="true" draggable={false} width={size} height={size}
    className={`studonium-coin-image ${className}`} decoding="async" />;
}
