-- An organizer draft keeps its metadata after publication, just like its location.
CREATE DOMAIN booking_app.event_category AS varchar(16)
    CHECK (VALUE IN ('MUSIC', 'WORKSHOP', 'SPORT', 'ART', 'CONFERENCE', 'FILM', 'OTHER'));

ALTER TABLE booking_app.organizer_events
    ADD COLUMN category booking_app.event_category,
    ADD COLUMN city varchar(80) CHECK (city ~ '[^[:space:]]'),
    ADD COLUMN address varchar(240) CHECK (address ~ '[^[:space:]]');

-- Independent catalog entries (including the public demo) have no organizer row.
ALTER TABLE booking_app.events
    ADD COLUMN category booking_app.event_category,
    ADD COLUMN city varchar(80) CHECK (city ~ '[^[:space:]]'),
    ADD COLUMN location text,
    ADD COLUMN address varchar(240) CHECK (address ~ '[^[:space:]]'),
    ADD COLUMN description text;

-- Only the reserved sample IDs with their original names may receive demo content.
WITH samples (suffix, name, category, city, location, address, description) AS (
    VALUES
    ('1', 'Workshop làm gốm', 'WORKSHOP', 'Hà Nội', 'Xưởng Gốm Mộc', '12 phố Trúc Bạch',
     'Tự tay tạo hình và trang trí một chiếc cốc gốm dưới sự hướng dẫn của nghệ nhân tại xưởng.'),
    ('2', 'Đêm nhạc Ánh Dương', 'MUSIC', 'TP. HCM', 'Sân khấu Ánh Dương', '28 đường Nguyễn Du',
     'Thưởng thức các ca khúc pop và acoustic cùng ban nhạc trong một đêm diễn trực tiếp.'),
    ('3', 'Hội thảo Thiết kế đô thị', 'CONFERENCE', 'Đà Nẵng', 'Trung tâm Hội nghị', '20 đường Bạch Đằng',
     'Cùng các kiến trúc sư thảo luận về không gian công cộng và những tuyến phố dành cho người đi bộ.')
)
UPDATE booking_app.events e
SET category=s.category, city=s.city, location=s.location, address=s.address, description=s.description
FROM samples s
WHERE e.visibility='PUBLIC'
    AND NOT EXISTS (SELECT 1 FROM booking_app.organizer_events o WHERE o.id=e.id)
    AND (
        (e.id=('00500000-0000-4000-8000-00000000000' || s.suffix)::uuid AND e.name=s.name)
        OR (e.id=('01202701-0000-4000-8000-00000000000' || s.suffix)::uuid AND e.name=s.name || ' · Demo tháng 1')
    );
