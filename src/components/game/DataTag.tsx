import { FlaskConical, Info, Sparkles } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * 데이터 출처 표시
 * - demo: 가상 데모 데이터 (가격·이력·통계)
 * - sim: 데모 데이터로 계산한 예측 시뮬레이션 (검증 전)
 * - public: 공개 정보를 참고한 메타데이터 (정확성 검증 필요)
 */
export function DataTag({ kind, className, label }: { kind: 'demo' | 'sim' | 'public'; className?: string; label?: string }) {
  const map = {
    demo: { text: '데모 데이터', icon: FlaskConical, cls: 'border-warning/40 text-warning bg-warning-soft/60', title: '실제 가격이 아닌 가상 데모 데이터입니다' },
    sim: { text: '예측 시뮬레이션', icon: Sparkles, cls: 'border-primary/40 text-primary bg-primary-soft/70', title: '가상 데이터로 계산한 규칙 기반 예측이며 실제 성능이 검증되지 않았습니다' },
    public: { text: '공개 정보 참고', icon: Info, cls: 'border-border text-muted bg-elevated', title: '공개 정보를 참고한 메타데이터이며 정확성 검증이 필요합니다' },
  }[kind];
  const Icon = map.icon;
  return (
    <span title={map.title} className={cn('inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[11px] font-medium leading-4', map.cls, className)}>
      <Icon size={11} aria-hidden />
      {label ?? map.text}
    </span>
  );
}
