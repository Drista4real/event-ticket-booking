#Requires -Version 7.2
[CmdletBinding()]
param(
    [Parameter(Mandatory)] [ValidateSet('Seed', 'Verify', 'Cleanup', 'SeedPublic')] [string] $Mode,
    [Parameter(Mandatory)] [string] $ProjectRef,
    [string] $ManifestPath,
    [switch] $Apply,
    [guid] $LanUserId = [guid]::Empty,
    [guid] $MinhUserId = [guid]::Empty
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false

function Assert-DemoConnection {
    if ($ProjectRef -ceq 'pzlqguzjoeqpnhmzsynn') { throw 'Development project is forbidden.' }
    if ($ProjectRef -cnotmatch '^[a-z0-9]{20}$' -or $ProjectRef -cne $env:BOOKING_DEMO_PROJECT_REF) {
        throw 'Project ref does not match BOOKING_DEMO_PROJECT_REF.'
    }
    if ($env:PGHOSTADDR -or $env:PGSERVICE) {
        throw 'Unset PGHOSTADDR and PGSERVICE so libpq uses the verified Session pooler settings.'
    }
    if ($env:PGHOST -cnotmatch '^aws-[0-9]+-[a-z0-9]+(?:-[a-z0-9]+)+\.pooler\.supabase\.com$' -or
        $env:PGPORT -cne '5432' -or $env:PGUSER -cnotmatch ('^[a-z_][a-z0-9_]*\.' + $ProjectRef + '$') -or
        $env:PGDATABASE -cnotmatch '^[a-zA-Z0-9_][a-zA-Z0-9_-]*$') {
        throw 'Specify the Session pooler host, port 5432, database and user ending in the demo project ref.'
    }
    if ($env:PGSSLMODE -cne 'verify-full' -or !$env:PGSSLROOTCERT -or
        !(Test-Path -LiteralPath $env:PGSSLROOTCERT -PathType Leaf)) {
        throw 'Require PGSSLMODE=verify-full and an existing CA file in PGSSLROOTCERT.'
    }
    if (!$env:PGPASSWORD) { throw 'Set PGPASSWORD for the demo operator in the current process.' }
}

function New-DemoManifest {
    $runId = [guid]::NewGuid().ToString()
    $tomorrow = [DateTimeOffset]::UtcNow.ToOffset([TimeSpan]::FromHours(7)).AddDays(1)
    $showDate = $tomorrow.ToString('yyyy-MM-dd', [Globalization.CultureInfo]::InvariantCulture)
    $labels = [ordered]@{ PURCHASE = 'Mua vé'; CONTENTION = 'Tranh ghế'; EXPIRY = 'Hết hạn' }
    $events = foreach ($scenario in $labels.Keys) {
        $eventId = [guid]::NewGuid().ToString()
        $sessions = foreach ($time in @('19:00', '21:00')) {
            @{ id = [guid]::NewGuid().ToString(); time = $time }
        }
        $numbers = if ($scenario -eq 'CONTENTION') { @('A01', 'A02') } else { @('A01') }
        $seats = foreach ($number in $numbers) { @{ id = [guid]::NewGuid().ToString(); number = $number } }
        $inventory = foreach ($session in $sessions) {
            foreach ($seat in $seats) {
                if ($seat.number -eq 'A01' -or $session.time -eq '19:00') {
                    @{ id = [guid]::NewGuid().ToString(); sessionId = $session.id; seatId = $seat.id }
                }
            }
        }
        @{
            scenario = $scenario
            eventId = $eventId
            path = "/#/demo/events/$eventId"
            venueId = [guid]::NewGuid().ToString()
            name = "Demo đặt vé · $runId · $($labels[$scenario])"
            sessions = @($sessions)
            seats = @($seats)
            inventory = @($inventory)
        }
    }
    return @{
        version = 1
        projectRef = $ProjectRef
        runId = $runId
        showDate = $showDate
        guests = @{ lan = $LanUserId.ToString(); minh = $MinhUserId.ToString() }
        events = @($events)
    }
}

function Save-NewManifest([string] $Path) {
    if ($LanUserId -eq [guid]::Empty -or $MinhUserId -eq [guid]::Empty -or $LanUserId -eq $MinhUserId) {
        throw 'A new manifest requires two distinct Auth UUIDs in LanUserId and MinhUserId.'
    }
    $temporary = $Path + '.tmp-' + [guid]::NewGuid().ToString('N')
    try {
        $payload = New-DemoManifest | ConvertTo-Json -Depth 12
        [IO.File]::WriteAllText($temporary, $payload, [Text.UTF8Encoding]::new($false))
        try {
            [IO.File]::Move($temporary, $Path)
        } catch [IO.IOException] {
            # A parallel seed can publish the same path first. Both then validate that manifest.
            if (![IO.File]::Exists($Path)) { throw }
        }
    } finally {
        [IO.File]::Delete($temporary)
    }
}

function Invoke-DemoSql([string] $File, [string[]] $Variables = @()) {
    $arguments = @(
        '--no-psqlrc', '--no-password', '--quiet', '--no-align', '--tuples-only'
        '--host', $env:PGHOST, '--port', $env:PGPORT, '--dbname', $env:PGDATABASE, '--username', $env:PGUSER
        '--set', 'ON_ERROR_STOP=1'
    ) + $Variables + @('--file', (Join-Path $PSScriptRoot $File))
    $previousEncoding = $env:PGCLIENTENCODING
    try {
        $env:PGCLIENTENCODING = 'UTF8'
        $result = & psql @arguments 2>&1
        if ($LASTEXITCODE -ne 0) { throw ($result -join [Environment]::NewLine) }
        $result
    } finally {
        $env:PGCLIENTENCODING = $previousEncoding
    }
}

Assert-DemoConnection
if ($Apply -and $Mode -ne 'Cleanup') { throw 'Apply is only valid with Cleanup.' }
$null = Get-Command psql -ErrorAction Stop
if ($Mode -eq 'SeedPublic') {
    if ($ManifestPath -or $LanUserId -ne [guid]::Empty -or $MinhUserId -ne [guid]::Empty) {
        throw 'SeedPublic uses a shared catalog and does not take a scenario manifest or guest IDs.'
    }
    Invoke-DemoSql 'seed-public-catalog.sql'
    return
}
if ([string]::IsNullOrWhiteSpace($ManifestPath)) { throw 'ManifestPath is required for Seed, Verify and Cleanup.' }
$path = [IO.Path]::GetFullPath($ManifestPath, (Get-Location).ProviderPath)
if (![IO.File]::Exists($path)) {
    if ($Mode -ne 'Seed') { throw 'Manifest file is required for Verify and Cleanup.' }
    Save-NewManifest $path
}

$manifest = [IO.File]::ReadAllText($path) | ConvertFrom-Json -AsHashtable
if ($manifest -isnot [System.Collections.IDictionary] -or $manifest['projectRef'] -cne $ProjectRef) {
    throw 'Manifest project ref does not match the selected demo project.'
}
if (($PSBoundParameters.ContainsKey('LanUserId') -and $manifest.guests.lan -cne $LanUserId.ToString()) -or
    ($PSBoundParameters.ContainsKey('MinhUserId') -and $manifest.guests.minh -cne $MinhUserId.ToString())) {
    throw 'Guest UUIDs do not match the existing manifest.'
}

# Pass only ASCII to psql. SQL quotes the decoded manifest as data, never as a command.
$json = ConvertTo-Json -InputObject $manifest -Depth 12 -Compress
$encoded = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($json))
Invoke-DemoSql ($Mode.ToLowerInvariant() + '.sql') @('--set', "demo_manifest=$encoded", '--set', "demo_apply=$([bool]$Apply)")
