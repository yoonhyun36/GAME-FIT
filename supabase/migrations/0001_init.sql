-- GAME FIT 실데이터 스키마 (Supabase / PostgreSQL 15+)
-- 서버(Next.js API·크론)는 DATABASE_URL(postgres 역할)로 접속하며, 브라우저는 DB에 직접 접근하지 않는다.
-- 모든 테이블에 RLS를 켜고 anon/authenticated 정책을 만들지 않아 Supabase 공개 API(PostgREST)로는 읽기·쓰기가 불가능하다.

create extension if not exists pgcrypto;

-- 1) 데이터 출처 및 이용 권한 -------------------------------------------------
create table if not exists data_sources (
  id                 text primary key,
  name               text not null,
  kind               text not null check (kind in ('store_api','aggregator','fx','partner_feed','manual','demo')),
  official           boolean not null default false,
  docs_url           text,
  terms_url          text,
  requires_key       boolean not null default false,
  key_env            text,
  permission_status  text not null default 'unverified'
                     check (permission_status in ('allowed','allowed_with_conditions','needs_permission','prohibited','unverified')),
  allow_collect      boolean not null default false,   -- 자동 수집 허용
  allow_store        boolean not null default false,   -- DB 저장 허용
  allow_republish    boolean not null default false,   -- 사이트에 재공개 허용
  allow_ml_training  boolean not null default false,   -- 예측 모델 학습·검증 허용
  allow_commercial   boolean not null default false,   -- 광고 수익 등 상업적 이용 허용
  conditions         text,
  rate_limit_per_min integer,
  daily_call_limit   integer,
  enabled            boolean not null default false,   -- 운영자가 켜야 수집 (권한 플래그와 별개)
  notes              text,
  reviewed_at        timestamptz,
  updated_at         timestamptz not null default now()
);

-- 2) 판매처 -----------------------------------------------------------------
create table if not exists stores (
  id              text primary key,
  name            text not null,
  type            text not null check (type in ('platform','publisher','authorized_reseller')),
  region          text not null default 'KR',
  currency        text not null default 'KRW',
  is_kr_storefront boolean not null default false,   -- 한국 지역 실제 판매가를 제공하는지
  homepage        text,
  data_source_id  text references data_sources(id),
  enabled         boolean not null default true,
  sort_order      integer not null default 100,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- 3) 게임 -------------------------------------------------------------------
create table if not exists games (
  id                    text primary key,              -- 내부 고유 ID (slug)
  title_ko              text not null,
  title_en              text,
  description_ko        text,
  header_image          text,
  release_date          date,
  release_date_text     text,
  developers            text[] not null default '{}',
  publishers            text[] not null default '{}',
  genres                text[] not null default '{}',
  categories            text[] not null default '{}',
  series                text,                          -- 운영자 입력 (시리즈 묶음)
  korean_support        text not null default 'unknown' check (korean_support in ('full','subtitles','none','unknown')),
  supported_languages_raw text,
  is_free               boolean,
  review_total          integer,
  review_positive       integer,
  review_score_desc     text,
  recommendations_total integer,
  metacritic            integer,
  current_players       integer,
  multiplayer           jsonb not null default '{}'::jsonb,
  active                boolean not null default true,
  metadata_source       text references data_sources(id),
  metadata_updated_at   timestamptz,
  stats_updated_at      timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

-- 4) 판매처별 상품 매핑 (같은 게임이라도 에디션·DLC·번들은 별도 상품) -----------------
create table if not exists game_store_mapping (
  id            bigserial primary key,
  game_id       text not null references games(id) on delete cascade,
  store_id      text not null references stores(id),
  external_id   text not null,                         -- 예: Steam app 1245620 → '1245620', 패키지 → 'sub:12345'
  product_type  text not null default 'base' check (product_type in ('base','edition','dlc','bundle')),
  edition       text not null default 'standard',
  product_name  text,
  url           text,
  region        text not null default 'KR',
  active        boolean not null default true,
  verified      boolean not null default false,         -- 운영자가 동일 상품임을 확인
  contents      jsonb not null default '[]'::jsonb,      -- 에디션·번들에 포함된 상품 [{id,name}]
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (store_id, external_id, region)
);
create index if not exists idx_mapping_game on game_store_mapping(game_id);

-- 5) 현재 가격 --------------------------------------------------------------
create table if not exists current_prices (
  mapping_id          bigint primary key references game_store_mapping(id) on delete cascade,
  game_id             text not null references games(id) on delete cascade,
  store_id            text not null references stores(id),
  region              text not null default 'KR',
  currency            text not null,                   -- 표시 통화 (KRW)
  price_type          text not null check (price_type in ('local','converted')), -- local=한국 실제 판매가, converted=외화 단순 환산
  base_price          integer,
  final_price         integer,
  discount_pct        integer,
  original_currency   text,
  original_base       numeric,
  original_final      numeric,
  fx_rate             numeric,
  discount_started_at timestamptz,                     -- 수집 중 처음 감지한 시각
  discount_ends_at    timestamptz,                     -- 판매처가 제공하는 경우에만
  is_available        boolean not null default true,
  source_id           text not null references data_sources(id),
  fetched_at          timestamptz not null,
  changed_at          timestamptz not null
);
create index if not exists idx_current_game on current_prices(game_id);

-- 6) 가격 이력 (변경 시점만 저장) -------------------------------------------------
create table if not exists price_history (
  id            bigserial primary key,
  mapping_id    bigint not null references game_store_mapping(id) on delete cascade,
  game_id       text not null references games(id) on delete cascade,
  store_id      text not null references stores(id),
  observed_at   timestamptz not null,
  currency      text not null,
  price_type    text not null check (price_type in ('local','converted')),
  base_price    integer,
  final_price   integer,
  discount_pct  integer,
  is_available  boolean not null default true,
  source_id     text not null references data_sources(id),
  unique (mapping_id, observed_at)
);
create index if not exists idx_history_game_time on price_history(game_id, observed_at);
create index if not exists idx_history_mapping_time on price_history(mapping_id, observed_at desc);

-- 7) 할인 행사 ---------------------------------------------------------------
create table if not exists discount_events (
  id              bigserial primary key,
  kind            text not null check (kind in ('official_sale','publisher_sale','detected_discount')),
  series_id       text,                                -- 예: steam-summer
  name            text not null,
  store_ids       text[] not null default '{}',
  publisher       text,
  game_id         text references games(id) on delete cascade,
  mapping_id      bigint references game_store_mapping(id) on delete cascade,
  starts_at       timestamptz not null,
  ends_at         timestamptz,
  ends_at_estimated boolean not null default false,
  announced_at    timestamptz,                         -- 공식 공지일 (백테스트 누출 방지용)
  discount_pct    integer,
  source_id       text references data_sources(id),
  source_url      text,
  created_by      text not null default 'system',
  created_at      timestamptz not null default now()
);
create index if not exists idx_events_time on discount_events(starts_at);
create index if not exists idx_events_game on discount_events(game_id, starts_at);
create unique index if not exists uq_open_detected on discount_events(mapping_id) where kind = 'detected_discount' and ends_at is null;

-- 8) 예측 결과 (생성 후 수정·삭제 불가) ---------------------------------------------
create table if not exists predictions (
  id                bigserial primary key,
  game_id           text not null references games(id) on delete cascade,
  model_id          text not null,
  model_version     text not null,
  data_mode         text not null check (data_mode in ('live','demo')),
  as_of             date not null,
  horizon_days      integer not null,
  current_price     integer not null,
  base_price        integer not null,
  expected_min      integer not null,
  range_low         integer not null,
  range_high        integer not null,
  prob_cheaper      real not null,
  prob_new_atl      real not null,
  expected_discount real not null,
  expected_savings  integer not null,
  best_window_start date,
  best_window_end   date,
  first_drop_day    integer,
  confidence        integer not null,
  recommendation    text not null,
  history_days      integer not null,
  created_at        timestamptz not null default now(),
  unique (game_id, model_id, as_of, horizon_days, data_mode)
);
create index if not exists idx_predictions_asof on predictions(as_of);

create or replace function predictions_immutable() returns trigger language plpgsql as $$
begin
  raise exception 'predictions 는 원본 보존을 위해 수정·삭제할 수 없습니다';
end $$;
drop trigger if exists trg_predictions_immutable on predictions;
create trigger trg_predictions_immutable before update or delete on predictions
  for each row execute function predictions_immutable();

-- 9) 예측 vs 실제 결과 (예측 기간이 끝난 뒤 별도 기록) -----------------------------------
create table if not exists prediction_results (
  prediction_id     bigint primary key references predictions(id),
  resolved_at       timestamptz not null default now(),
  actual_min        integer not null,
  actual_drop       boolean not null,
  actual_first_drop_day integer,
  abs_error         integer not null,
  strategy_price    integer not null,                  -- 추천을 따랐을 때 지불했을 가격
  strategy_savings  integer not null,                  -- 지금 구매 대비 절약액 (음수 = 손해)
  coverage_ratio    real not null                      -- 해당 기간 수집 성공 비율
);

-- 10) 수집 로그 -------------------------------------------------------------
create table if not exists collection_logs (
  id             bigserial primary key,
  run_id         uuid not null,
  source_id      text references data_sources(id),
  job            text not null,                        -- prices, metadata, reviews, players, fx, predictions, resolve, admin
  trigger        text not null default 'cron',         -- cron, manual, cli
  started_at     timestamptz not null default now(),
  finished_at    timestamptz,
  status         text not null default 'running' check (status in ('running','success','partial','failed','skipped')),
  items_total    integer not null default 0,
  items_ok       integer not null default 0,
  items_failed   integer not null default 0,
  items_changed  integer not null default 0,
  api_calls      integer not null default 0,
  retries        integer not null default 0,
  http_429       integer not null default 0,
  error_summary  text,
  details        jsonb not null default '{}'::jsonb
);
create index if not exists idx_logs_started on collection_logs(started_at desc);

-- 부가: 환율, 운영 설정 ------------------------------------------------------------
create table if not exists exchange_rates (
  base        text not null,
  quote       text not null,
  rate_date   date not null,
  rate        numeric not null,
  source_id   text not null references data_sources(id),
  fetched_at  timestamptz not null default now(),
  primary key (base, quote, rate_date)
);

create table if not exists app_settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists schema_migrations (
  version    text primary key,
  applied_at timestamptz not null default now()
);

-- RLS: 공개 정책 없음 (서버 전용) -----------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['data_sources','stores','games','game_store_mapping','current_prices','price_history',
    'discount_events','predictions','prediction_results','collection_logs','exchange_rates','app_settings','schema_migrations']
  loop
    execute format('alter table %I enable row level security', t);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on table %I from anon', t);
    end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
      execute format('revoke all on table %I from authenticated', t);
    end if;
  end loop;
end $$;
