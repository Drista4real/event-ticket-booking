#Requires -Version 7.2
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false

function Assert-Equal($Actual, $Expected, [string] $Description) {
    if ($Actual -cne $Expected) { throw "$Description. Expected '$Expected', got '$Actual'." }
}

function Assert-Rejected([scriptblock] $Operation, [string] $Message) {
    try { $null = & $Operation }
    catch {
        if ($_.Exception.Message -notlike "*$Message*") { throw }
        return
    }
    throw "Expected rejection containing '$Message'."
}

$demoDirectory = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$entry = Join-Path $demoDirectory 'Invoke-DemoData.ps1'
Assert-Equal (Test-Path -LiteralPath $entry -PathType Leaf) $true 'T008 entry point exists'
$root = (Resolve-Path (Join-Path $demoDirectory '../..')).Path
$project = 'abcdefghijklmnopqrst'
$devProject = 'pzlqguzjoeqpnhmzsynn'
$hostName = 'aws-0-ap-southeast-1.pooler.supabase.com'
$wrongHost = 'aws-9-ap-southeast-1.pooler.supabase.com'
$lan = [guid]::NewGuid()
$minh = [guid]::NewGuid()
$run = 'booking-demo-data-' + [guid]::NewGuid().ToString('N')
$network = "$run-net"
$volume = "$run-tls"
$db = "$run-db"
$directory = New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) $run)
$cert = Join-Path $directory.FullName 'server.crt'
$manifest = Join-Path $directory.FullName 'first.demo-manifest.json'
$otherManifest = Join-Path $directory.FullName 'second.demo-manifest.json'
$invalidManifest = Join-Path $directory.FullName 'bad.demo-manifest.json'
$env:BOOKING_DEMO_PROJECT_REF = $project
$env:PGHOST = $hostName
$env:PGPORT = '5432'
$env:PGDATABASE = 'postgres'
$env:PGUSER = "postgres.$project"
$env:PGSSLMODE = 'verify-full'
$env:PGSSLROOTCERT = $cert
$env:PGPASSWORD = [guid]::NewGuid().ToString('N')
$env:POSTGRES_PASSWORD = $env:PGPASSWORD
$env:PGHOSTADDR = $null
$env:PGSERVICE = $null
$clientState = @{ Calls = 0 }

$client = {
    # Run the real client on an internal network with a test pooler DNS alias.
    $clientState.Calls++
    $clientArguments = foreach ($argument in $args) {
        if ([IO.Path]::IsPathRooted($argument) -and [IO.Path]::GetDirectoryName($argument) -eq $demoDirectory) {
            '/scripts/' + [IO.Path]::GetFileName($argument)
        } else { $argument }
    }
    $hostCertificate = $env:PGSSLROOTCERT
    try {
        $env:PGSSLROOTCERT = '/demo-tls/server.crt'
        & docker run --rm --network $network --mount "type=volume,source=$volume,target=/demo-tls,readonly" --mount "type=bind,source=$demoDirectory,target=/scripts,readonly" --env PGPASSWORD --env PGSSLMODE --env PGSSLROOTCERT --env PGCLIENTENCODING postgres:17.12-alpine psql @clientArguments
    } finally { $env:PGSSLROOTCERT = $hostCertificate }
}.GetNewClosure()
Set-Item -Path Function:psql -Value $client

function Invoke-LocalSql([string] $Sql) {
    $result = $Sql | & docker exec -i $db psql -XqAt -v ON_ERROR_STOP=1 -U $env:PGUSER -d postgres 2>&1
    if ($LASTEXITCODE -ne 0) { throw ($result -join [Environment]::NewLine) }
    return $result
}

function Read-Report($Path) {
    return (& $entry -Mode Verify -ProjectRef $project -ManifestPath $Path) | ConvertFrom-Json
}

function Add-TestBooking($Fixture, [guid] $Guest, [bool] $Paid) {
    $event = $Fixture.events | Where-Object scenario -eq 'PURCHASE'
    $session = $event.sessions | Where-Object time -eq '19:00'
    $inventory = $event.inventory | Where-Object sessionId -eq $session.id
    $booking = [guid]::NewGuid()
    $attempt = [guid]::NewGuid()
    $holdStatus = if ($Paid) { 'CONFIRMED' } else { 'PENDING_PAYMENT' }
    $seatStatus = if ($Paid) { 'SOLD' } else { 'HELD' }
    $paymentStatus = if ($Paid) { 'SUCCESS' } else { 'PENDING' }
    $null = Invoke-LocalSql @"
BEGIN;
INSERT INTO booking_app.bookings VALUES ('$booking', '$Guest', '$holdStatus', now(), now() + interval '3 minutes');
INSERT INTO booking_app.booking_items VALUES (gen_random_uuid(), '$booking', '$($inventory.id)', 150000.50);
UPDATE booking_app.session_seats SET status='$seatStatus', current_booking_id='$booking' WHERE id='$($inventory.id)';
INSERT INTO booking_app.payment_attempts(id, booking_id, request_key, amount, currency, status)
VALUES ('$attempt', '$booking', 'smoke', 150000.50, 'VND', '$paymentStatus');
COMMIT;
"@
    if ($Paid) {
        $reference = "paid-$booking"
        $null = Invoke-LocalSql @"
INSERT INTO booking_app.payment_receipts(reference, attempt_id, reported_attempt, reported_booking, outcome, amount, currency, gateway_at, applied_booking_id)
VALUES ('$reference', '$attempt', '$attempt', '$booking', 'SUCCESS', 150000.50, 'VND', now(), '$booking');
INSERT INTO booking_app.payment_reviews(reference, reason, evidence) VALUES ('$reference', 'smoke', '{}');
INSERT INTO booking_app.tickets(booking_id, session_seat_id) VALUES ('$booking', '$($inventory.id)');
"@
    }
    return $booking
}

try {
    $null = & docker network create --internal $network
    if ($LASTEXITCODE) { throw 'Test Docker network creation failed.' }
    $null = & docker volume create $volume
    if ($LASTEXITCODE) { throw 'Test TLS volume creation failed.' }
    $certificate = & docker run --rm --network none --mount "type=volume,source=$volume,target=/demo-tls" eclipse-temurin:25-jre-noble sh -ec 'openssl req -x509 -newkey rsa:2048 -noenc -days 1 -subj "/CN=$1" -addext "subjectAltName=DNS:$1" -keyout /demo-tls/server.key -out /demo-tls/server.crt 2>/dev/null; chown 70:70 /demo-tls/server.key; chmod 600 /demo-tls/server.key; cat /demo-tls/server.crt' sh $hostName
    if ($LASTEXITCODE) { throw 'Test TLS certificate generation failed.' }
    [IO.File]::WriteAllLines($cert, [string[]]$certificate, [Text.Encoding]::ASCII)

    Assert-Rejected { & $entry -Mode Seed -ProjectRef ('z' * 20) -ManifestPath $manifest -LanUserId $lan -MinhUserId $minh } 'Project ref does not match'
    $env:BOOKING_DEMO_PROJECT_REF = $devProject
    $env:PGUSER = "postgres.$devProject"
    Assert-Rejected { & $entry -Mode Seed -ProjectRef $devProject -ManifestPath $manifest -LanUserId $lan -MinhUserId $minh } 'Development project is forbidden'
    $env:BOOKING_DEMO_PROJECT_REF = $project
    $env:PGUSER = 'postgres'
    Assert-Rejected { & $entry -Mode Seed -ProjectRef $project -ManifestPath $manifest -LanUserId $lan -MinhUserId $minh } 'Session pooler'
    $env:PGUSER = "postgres.$project"
    $env:PGSSLMODE = 'require'
    Assert-Rejected { & $entry -Mode Seed -ProjectRef $project -ManifestPath $manifest -LanUserId $lan -MinhUserId $minh } 'verify-full'
    $env:PGSSLMODE = 'verify-full'
    $env:PGHOSTADDR = '127.0.0.1'
    Assert-Rejected { & $entry -Mode Seed -ProjectRef $project -ManifestPath $manifest -LanUserId $lan -MinhUserId $minh } 'PGHOSTADDR'
    $env:PGHOSTADDR = $null
    Assert-Equal $clientState.Calls 0 'Invalid targets do not start psql'
    Assert-Equal (Test-Path -LiteralPath $manifest) $false 'Invalid targets do not create manifests'
    'PASS target guards'

    $null = & docker run -d --name $db --network $network --network-alias $hostName --network-alias $wrongHost --mount "type=volume,source=$volume,target=/demo-tls,readonly" --env POSTGRES_PASSWORD --env "POSTGRES_USER=$env:PGUSER" postgres:17.12-alpine postgres -c ssl=on -c ssl_cert_file=/demo-tls/server.crt -c ssl_key_file=/demo-tls/server.key
    if ($LASTEXITCODE) { throw 'Test PostgreSQL container failed to start.' }
    $ready = $false
    for ($i = 0; $i -lt 30 -and !$ready; $i++) {
        $null = & docker exec $db pg_isready -h 127.0.0.1 -U $env:PGUSER -d postgres 2>$null
        $ready = $LASTEXITCODE -eq 0
        if (!$ready) { Start-Sleep -Seconds 1 }
    }
    Assert-Equal $ready $true 'Test PostgreSQL is listening'
    $null = Invoke-LocalSql 'CREATE SCHEMA booking_app;'
    Assert-Rejected { & $entry -Mode Seed -ProjectRef $project -ManifestPath $manifest -LanUserId $lan -MinhUserId $minh } 'booking_app.booking_items'
    $persistedBeforeMigration = [IO.File]::ReadAllText($manifest)
    Get-ChildItem (Join-Path $root 'backend/src/main/resources/db/migration') -Filter 'V*__*.sql' |
        Sort-Object Name | ForEach-Object { $null = Invoke-LocalSql ([IO.File]::ReadAllText($_.FullName)) }

    $public = (& $entry -Mode SeedPublic -ProjectRef $project) | ConvertFrom-Json
    Assert-Equal $public.events.Count 3 'Three public sample events'
    $publicScheduleSql = @'
SELECT s.id || ' ' || s.starts_at FROM booking_app.event_sessions s
JOIN booking_app.events e ON e.id=s.event_id WHERE e.visibility='PUBLIC' ORDER BY s.id;
'@
    $publicSchedule = (Invoke-LocalSql $publicScheduleSql) -join '|'
    Assert-Equal (Invoke-LocalSql "SELECT count(*) FROM booking_app.event_sessions s JOIN booking_app.events e ON e.id=s.event_id WHERE e.visibility='PUBLIC' AND s.starts_at>now();") '4' 'Public fixtures include an event with two upcoming slots'
    $reseedPublic = (& $entry -Mode SeedPublic -ProjectRef $project) | ConvertFrom-Json
    Assert-Equal ($reseedPublic.events.eventId -join '|') ($public.events.eventId -join '|') 'Public reseed preserves IDs'
    Assert-Equal ((Invoke-LocalSql $publicScheduleSql) -join '|') $publicSchedule 'Public reseed preserves schedules'

    $first = (& $entry -Mode Seed -ProjectRef $project -ManifestPath $manifest) | ConvertFrom-Json
    Assert-Equal $first.status 'created' 'First seed creates a fixture'
    foreach ($event in $first.events) {
        Assert-Equal $event.path ('/#/demo/events/' + $event.eventId) 'Fixture has a dedicated route'
    }
    Assert-Equal (Invoke-LocalSql "SELECT count(*) FROM booking_app.events WHERE visibility='DEMO_ONLY';") '3' 'Private fixtures are scoped to demo'
    $originalManifest = [IO.File]::ReadAllText($manifest)
    Assert-Equal $originalManifest $persistedBeforeMigration 'Retry reuses the manifest saved before the failed seed'
    $shape = $originalManifest | ConvertFrom-Json
    $seedReport = Read-Report $manifest
    Assert-Equal $seedReport.counts.events 3 'Three scenarios'
    Assert-Equal $seedReport.counts.sessions 6 'Two sessions per scenario'
    Assert-Equal $seedReport.counts.seats 4 'A02 only in contention'
    Assert-Equal $seedReport.counts.sessionSeats 7 'A02 only at 19:00'
    Assert-Equal @($seedReport.scenarios.seats | Where-Object {$_.number -eq 'A01' -and $_.price -eq 150000.50}).Count 6 'Every session has A01 at the sample price'
    $localTomorrow = [DateTimeOffset]::UtcNow.ToOffset([TimeSpan]::FromHours(7)).AddDays(1).ToString('yyyy-MM-dd')
    Assert-Equal $shape.showDate $localTomorrow 'Fixture uses the next Vietnam date'

    $env:PGHOST = $wrongHost
    Assert-Rejected { & $entry -Mode Verify -ProjectRef $project -ManifestPath $manifest } 'does not match host name'
    $env:PGHOST = $hostName
    'PASS TLS hostname, seed retry, shape and start date'

    $null = & $entry -Mode Seed -ProjectRef $project -ManifestPath $otherManifest -LanUserId $lan -MinhUserId $minh
    $otherShape = Get-Content -Raw -LiteralPath $otherManifest | ConvertFrom-Json
    $controlBooking = Add-TestBooking $otherShape $minh $true
    $control = & $entry -Mode Verify -ProjectRef $project -ManifestPath $otherManifest
    $null = Invoke-LocalSql "INSERT INTO booking_app.events VALUES ('56ea327e-e83e-4a1d-bb39-334bc10ee027','Independent event');"
    $booking = Add-TestBooking $shape $lan $true
    $before = & $entry -Mode Verify -ProjectRef $project -ManifestPath $manifest
    $report = $before | ConvertFrom-Json
    Assert-Equal $report.counts.bookings 1 'Verify scopes orders'
    Assert-Equal $report.counts.tickets 1 'Verify reports tickets'
    Assert-Equal $report.counts.paymentReceipts 1 'Verify reports receipts'
    $sold = $report.scenarios.seats | Where-Object status -eq 'SOLD'
    Assert-Equal $sold.ownerRole 'LAN' 'Verify maps holder to the demo role'
    Assert-Equal $sold.currentBookingId $booking.ToString() 'Verify shows the current booking'

    $reseed = (& $entry -Mode Seed -ProjectRef $project -ManifestPath $manifest) | ConvertFrom-Json
    Assert-Equal $reseed.status 'existing' 'Re-seed reuses the same fixture'
    Assert-Equal ([IO.File]::ReadAllText($manifest)) $originalManifest 'Re-seed preserves original manifest'
    Assert-Equal (& $entry -Mode Verify -ProjectRef $project -ManifestPath $manifest) $before 'Re-seed preserves booking, seat and payment state'
    'PASS idempotent re-seed and payment report'

    $preview = (& $entry -Mode Cleanup -ProjectRef $project -ManifestPath $manifest) | ConvertFrom-Json
    Assert-Equal $preview.status 'preview' 'Cleanup defaults to preview'
    Assert-Equal $preview.counts.tickets 1 'Preview counts rows that would be deleted'
    Assert-Equal (& $entry -Mode Verify -ProjectRef $project -ManifestPath $manifest) $before 'Preview performs no writes'
    'PASS read-only preview'

    $invalid = $originalManifest | ConvertFrom-Json
    $invalid.projectRef = 'zyxwvutsrqponmlkjihg'
    [IO.File]::WriteAllText($invalidManifest, ($invalid | ConvertTo-Json -Depth 10), [Text.Encoding]::UTF8)
    $clientCallsBefore = $clientState.Calls
    Assert-Rejected { & $entry -Mode Cleanup -ProjectRef $project -ManifestPath $invalidManifest -Apply } 'Manifest project ref does not match'
    Assert-Equal $clientState.Calls $clientCallsBefore 'Wrong manifest project never contacts database'

    $invalid = $originalManifest | ConvertFrom-Json
    $invalid.events[0].inventory[0].sessionId = $invalid.events[1].sessions[0].id
    [IO.File]::WriteAllText($invalidManifest, ($invalid | ConvertTo-Json -Depth 10), [Text.Encoding]::UTF8)
    Assert-Rejected { & $entry -Mode Cleanup -ProjectRef $project -ManifestPath $invalidManifest -Apply } 'Manifest relationships are invalid'

    $eventId = $shape.events[0].eventId
    $null = Invoke-LocalSql "UPDATE booking_app.events SET visibility='PUBLIC' WHERE id='$eventId';"
    Assert-Rejected { & $entry -Mode Cleanup -ProjectRef $project -ManifestPath $manifest -Apply } 'Manifest does not match stored fixture'
    $null = Invoke-LocalSql "UPDATE booking_app.events SET visibility='DEMO_ONLY' WHERE id='$eventId';"
    $null = Invoke-LocalSql "UPDATE booking_app.events SET name = name || ' altered' WHERE id = '$eventId';"
    Assert-Rejected { & $entry -Mode Seed -ProjectRef $project -ManifestPath $manifest } 'Manifest does not match stored fixture'
    $null = Invoke-LocalSql "UPDATE booking_app.events SET name = left(name, length(name)-8) WHERE id = '$eventId';"
    $expiry = $shape.events | Where-Object scenario -eq 'EXPIRY'
    $missingSeat = $expiry.inventory[0]
    $null = Invoke-LocalSql "DELETE FROM booking_app.session_seats WHERE id='$($missingSeat.id)';"
    Assert-Rejected { & $entry -Mode Seed -ProjectRef $project -ManifestPath $manifest } 'stored fixture is incomplete'
    Assert-Equal (Invoke-LocalSql "SELECT count(*) FROM booking_app.session_seats WHERE id='$($missingSeat.id)';") '0' 'Partial re-seed did not fill missing inventory'
    $null = Invoke-LocalSql "INSERT INTO booking_app.session_seats(id, session_id, seat_id, price) VALUES ('$($missingSeat.id)', '$($missingSeat.sessionId)', '$($missingSeat.seatId)', 150000.50);"
    $foreignSeat = $otherShape.events[0].inventory[0].id
    $crossItem = [guid]::NewGuid()
    $null = Invoke-LocalSql "INSERT INTO booking_app.booking_items VALUES ('$crossItem', '$booking', '$foreignSeat', 150000.50);"
    Assert-Rejected { & $entry -Mode Cleanup -ProjectRef $project -ManifestPath $manifest -Apply } 'across the fixture'
    Assert-Equal (Invoke-LocalSql "SELECT count(*) FROM booking_app.booking_items WHERE id='$crossItem';") '1' 'Failed cleanup rolls back'
    $null = Invoke-LocalSql "DELETE FROM booking_app.booking_items WHERE id='$crossItem';"
    Assert-Equal (& $entry -Mode Verify -ProjectRef $project -ManifestPath $manifest) $before 'Rejected changes left the target intact'
    'PASS invalid, partial and cross-fixture scope guards'

    $cleanup = (& $entry -Mode Cleanup -ProjectRef $project -ManifestPath $manifest -Apply) | ConvertFrom-Json
    Assert-Equal $cleanup.status 'applied' 'Explicit apply executes cleanup'
    Assert-Equal $cleanup.counts.paymentReviews 1 'Cleanup includes review for a related receipt'
    Assert-Equal @($cleanup.remaining.PSObject.Properties.Value | Where-Object {$_ -ne 0}).Count 0 'Cleanup has no target rows remaining'
    Assert-Equal (Read-Report $manifest).status 'absent' 'Verify confirms target absent'
    Assert-Equal (Invoke-LocalSql "SELECT count(*) FROM booking_app.bookings WHERE id='$booking';") '0' 'The original booking ID was deleted'
    Assert-Equal (Invoke-LocalSql "SELECT count(*) FROM booking_app.payment_receipts WHERE reference='paid-$booking';") '0' 'The original receipt was deleted'
    Assert-Equal (& $entry -Mode Verify -ProjectRef $project -ManifestPath $otherManifest) $control 'Other run stays identical'
    Assert-Equal (Invoke-LocalSql "SELECT count(*) FROM booking_app.bookings WHERE id='$controlBooking';") '1' 'Foreign run booking remains'
    Assert-Equal (Invoke-LocalSql "SELECT count(*) FROM booking_app.events WHERE id='56ea327e-e83e-4a1d-bb39-334bc10ee027';") '1' 'Independent event remains'
    Assert-Equal ((Invoke-LocalSql $publicScheduleSql) -join '|') $publicSchedule 'Cleanup leaves the public catalog intact'
    'PASS transactional cleanup and out-of-scope controls'
} finally {
    $null = & docker rm -f -v $db 2>$null
    $null = & docker network rm $network 2>$null
    $null = & docker volume rm $volume 2>$null
    foreach ($file in @($cert, $manifest, $otherManifest, $invalidManifest)) { [IO.File]::Delete($file) }
    [IO.Directory]::Delete($directory.FullName)
}
