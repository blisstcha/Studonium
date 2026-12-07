import './frames.css';

interface FramedAvatarProps {
  src: string | null;
  name: string;
  frameId?: string | null;
  decorative?: boolean;
}

export default function FramedAvatar({ src, name, decorative = false }: FramedAvatarProps) {
  return (
    <span className="studonium-framed-avatar" role={decorative ? undefined : 'img'} aria-label={decorative ? undefined : name} aria-hidden={decorative || undefined}>
      <span className="studonium-framed-avatar-photo">{src ? <img src={src} alt="" draggable={false} /> : <span>{name.slice(0, 1).toUpperCase()}</span>}</span>
    </span>
  );
}
