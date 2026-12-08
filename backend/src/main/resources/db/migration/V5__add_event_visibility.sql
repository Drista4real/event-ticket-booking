ALTER TABLE booking_app.events
    ADD COLUMN visibility varchar(16) NOT NULL DEFAULT 'INTERNAL'
        CHECK (visibility IN ('INTERNAL', 'PUBLIC', 'DEMO_ONLY')),
    ADD COLUMN image_url text;

UPDATE booking_app.events
SET visibility = 'DEMO_ONLY'
WHERE name ~ '^Demo đặt vé · [0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12} · (Mua vé|Tranh ghế|Hết hạn)$';
