import Link from 'next/link';

export function Footer() {
  return (
    <footer className="mt-16 border-t border-border">
      <div className="container grid gap-8 py-10 text-sm text-muted md:grid-cols-3">
        <div>
          <p className="text-base font-black tracking-tight text-fg">
            GAME<span className="text-primary"> FIT</span>
          </p>
          <p className="mt-2">최저가를 넘어, 최적의 구매 시점을 찾다.</p>
          <p className="mt-3 text-xs text-subtle">
            게임명·상표는 각 권리자의 소유입니다. 대표 이미지는 라이선스 확인 전까지 플레이스홀더로 표시합니다.
          </p>
        </div>
        <div>
          <p className="font-semibold text-fg">추천 독립성 원칙</p>
          <p className="mt-2">
            가격 예측과 구매 추천은 가격 데이터만으로 계산되며, 광고·제휴 수익과 무관합니다. 판매처 링크에는 제휴 코드가 포함되지 않고, 판매처 정렬은 가격 기준입니다.
          </p>
        </div>
        <div className="flex flex-col gap-1.5">
          <p className="font-semibold text-fg">정보</p>
          <Link className="hover:text-fg" href="/about">데이터 출처 및 정책</Link>
          <Link className="hover:text-fg" href="/predict/accuracy">예측 모델 성능 검증</Link>
          <Link className="hover:text-fg" href="/predict">AI 가격 예측 방법</Link>
          <a className="hover:text-fg" href="/api/status">API 상태 (JSON)</a>
        </div>
      </div>
    </footer>
  );
}
