import { cn } from '@/lib/cn';
import { CoverImage } from './CoverImage';

/**
 * 게임 대표 이미지 자리표시자.
 * 라이선스가 확인된 이미지 URL(imageUrl)이 제공되면 그 이미지를 사용하고, 없으면 제목 기반 플레이스홀더를 그린다.
 */
export function GameCover({
  title,
  titleEn,
  hue,
  imageUrl,
  className,
  size = 'md',
}: {
  title: string;
  titleEn?: string;
  hue: number;
  imageUrl?: string;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  if (imageUrl) {
    return (
      <CoverImage
        src={imageUrl}
        alt={`${title} 대표 이미지 (출처: Steam)`}
        className={cn('aspect-[460/215] w-full rounded-lg object-cover', className)}
        fallback={<GameCover title={title} titleEn={titleEn} hue={hue} className={className} size={size} />}
      />
    );
  }
  const initials = (titleEn ?? title)
    .replace(/[^A-Za-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase() || title.replace(/[^가-힣A-Za-z0-9]/g, '').slice(0, 2);
  return (
    <div
      role="img"
      aria-label={`${title} 대표 이미지 (플레이스홀더)`}
      className={cn('relative aspect-[460/215] w-full overflow-hidden rounded-lg', className)}
      style={{ backgroundColor: `hsl(${hue} 22% 24%)` }}
    >
      <div
        className="absolute inset-0 opacity-20"
        style={{ backgroundImage: `repeating-linear-gradient(135deg, hsl(${hue} 25% 34%) 0 1px, transparent 1px 12px)` }}
      />
      <div className="absolute inset-0 flex flex-col justify-between p-3">
        <span
          className={cn('font-black tracking-tight text-white/85', size === 'lg' ? 'text-5xl' : size === 'sm' ? 'text-xl' : 'text-3xl')}
          style={{ textShadow: '0 1px 2px rgba(0,0,0,.3)' }}
        >
          {initials}
        </span>
        {size !== 'sm' && <span className="line-clamp-2 text-xs font-semibold leading-tight text-white/90">{titleEn ?? title}</span>}
      </div>
    </div>
  );
}
