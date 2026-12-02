-- GTA V: Steam 이 2025년에 Legacy(271590, 단독 가격 없음)와 Enhanced(3240220, 판매 상품)로 분리
-- 기존 매핑을 Enhanced 로 바꾸고, 잘못 수집된 0원 가격 기록을 지운다.
delete from discount_events where mapping_id in (select id from game_store_mapping where store_id = 'steam' and external_id = '271590');
delete from price_history where mapping_id in (select id from game_store_mapping where store_id = 'steam' and external_id = '271590');
delete from current_prices where mapping_id in (select id from game_store_mapping where store_id = 'steam' and external_id = '271590');
update game_store_mapping
  set external_id = '3240220', product_name = 'Grand Theft Auto V Enhanced', url = 'https://store.steampowered.com/app/3240220/', updated_at = now(),
      notes = 'Legacy(271590)는 단독 가격 없음 → Enhanced 로 변경'
  where store_id = 'steam' and external_id = '271590'
    and not exists (select 1 from game_store_mapping where store_id = 'steam' and external_id = '3240220');
update games set metadata_updated_at = null where id = 'gta-v';
