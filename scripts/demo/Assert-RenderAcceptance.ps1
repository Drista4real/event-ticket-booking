
#Requires -Version 7.2
[CmdletBinding()]
param(
    [Parameter(Mandatory)] [string] $ProjectRef,
    [Parameter(Mandatory)] [string] $ManifestPath,
    [Parameter(Mandatory)] [string] $PlaywrightReportPath
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$manifest = Get-Content -LiteralPath $ManifestPath -Raw | ConvertFrom-Json -AsHashtable
$report = Get-Content -LiteralPath $PlaywrightReportPath -Raw | ConvertFrom-Json -AsHashtable
if ($report.stats.expected -lt 3 -or $report.stats.unexpected -ne 0 -or $report.stats.flaky -ne 0) {
    throw 'Require a passing Playwright report for all three Render acceptance scenarios.'
}

$attachments = @($report.suites.specs.tests.results.attachments)
function Read-Evidence([string] $Name) {
    $entries = @($attachments | Where-Object { $_.name -ceq $Name })
    if ($entries.Count -ne 1 -or $entries[0].contentType -cne 'application/json') {
        throw "Require one Playwright evidence attachment named $Name."
    }
    $json = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($entries[0].body))
    $evidence = $json | ConvertFrom-Json -AsHashtable
    if ($evidence.runId -cne $manifest.runId) { throw 'Playwright report and manifest are from different runs.' }
    return $evidence
}

function Find-Seat($Result, $Fixture, [string] $Number, [string] $Time) {
    $session = $Fixture.sessions | Where-Object time -ceq $Time
    return $Result.seats | Where-Object { $_.sessionId -ceq $session.id -and $_.number -ceq $Number }
}

$purchase = Read-Evidence 'render-purchase'
$contention = Read-Evidence 'render-contention'
$expiry = Read-Evidence 'render-expiry'
$access = Read-Evidence 'render-account-access'
$recovery = Read-Evidence 'render-recovery'
if ($access.bookingId -cne $purchase.bookingId -or
    $recovery.bookingId -cne $purchase.bookingId -or $recovery.ticketId -cne $purchase.ticketId) {
    throw 'Account access and recovery must use the original confirmed booking and ticket.'
}
$db = & (Join-Path $PSScriptRoot 'Invoke-DemoData.ps1') -Mode Verify -ProjectRef $ProjectRef -ManifestPath $ManifestPath |
    ConvertFrom-Json -AsHashtable
if ($db.status -cne 'ready' -or $db.runId -cne $manifest.runId -or $db.counts.bookings -ne 4 -or
    $db.counts.bookingItems -ne 4 -or $db.counts.tickets -ne 1 -or $db.counts.paymentAttempts -ne 1 -or
    $db.counts.paymentReceipts -ne 1 -or $db.counts.paymentReviews -ne 0) {
    throw 'Expected four bookings, one ticket, one attempt and one receipt in an isolated run.'
}

$purchaseRun = $db.scenarios | Where-Object scenario -ceq 'PURCHASE'
$purchaseFixture = $manifest.events | Where-Object scenario -ceq 'PURCHASE'
$bought = Find-Seat $purchaseRun $purchaseFixture 'A01' '19:00'
$order = $purchaseRun.orders[0]
$attempt = $order.attempts[0]
$receipt = $order.receipts[0]
if ($purchaseRun.orders.Count -ne 1 -or $order.bookingId -cne $purchase.bookingId -or
    $order.ownerRole -cne 'LAN' -or $order.status -cne 'CONFIRMED' -or
    $bought.status -cne 'SOLD' -or $bought.currentBookingId -cne $purchase.bookingId -or
    $order.tickets.Count -ne 1 -or $order.tickets[0] -cne $purchase.ticketId -or
    $attempt.attemptId -cne $recovery.attemptId -or
    $attempt.status -cne 'SUCCESS' -or $attempt.amount -ne $bought.price -or $attempt.currency -cne 'VND' -or
    $receipt.outcome -cne 'SUCCESS' -or $receipt.amount -ne $bought.price -or $receipt.currency -cne 'VND' -or
    $receipt.appliedBookingId -cne $purchase.bookingId) {
    throw 'Purchase evidence disagrees with the confirmed booking, A01 ticket or applied VND payment.'
}

$contentionRun = $db.scenarios | Where-Object scenario -ceq 'CONTENTION'
$contentionFixture = $manifest.events | Where-Object scenario -ceq 'CONTENTION'
$won = Find-Seat $contentionRun $contentionFixture 'A01' '19:00'
$later = Find-Seat $contentionRun $contentionFixture 'A01' '21:00'
$alternative = Find-Seat $contentionRun $contentionFixture 'A02' '19:00'
$winner = $contentionRun.orders[0]
if ($contentionRun.orders.Count -ne 1 -or $contention.winner -cnotin @('LAN', 'MINH') -or
    $winner.bookingId -cne $contention.bookingId -or $winner.ownerRole -cne $contention.winner -or
    $winner.status -cne 'PENDING_PAYMENT' -or $winner.tickets.Count -ne 0 -or
    $won.currentBookingId -cne $winner.bookingId -or $won.status -cne 'HELD' -or
    $later.status -cne 'AVAILABLE' -or $later.currentBookingId -or
    $alternative.status -cne 'AVAILABLE' -or $alternative.currentBookingId) {
    throw 'Expected one winner of A01 at 19:00, no second booking and both alternative seats available.'
}

$expiryRun = $db.scenarios | Where-Object scenario -ceq 'EXPIRY'
$expiryFixture = $manifest.events | Where-Object scenario -ceq 'EXPIRY'
$reheld = Find-Seat $expiryRun $expiryFixture 'A01' '19:00'
$lanOrders = @($expiryRun.orders | Where-Object ownerRole -ceq 'LAN')
$minhOrders = @($expiryRun.orders | Where-Object ownerRole -ceq 'MINH')
if ($expiryRun.orders.Count -ne 2 -or $lanOrders.Count -ne 1 -or $minhOrders.Count -ne 1) {
    throw 'Expected exactly one expired order and one replacement in the expiry scenario.'
}
$expired = $lanOrders[0]
$replacement = $minhOrders[0]
if ($expired.bookingId -cne $expiry.lanBookingId -or $expired.status -cne 'EXPIRED' -or
    [DateTimeOffset]$expired.expiresAt -ne [DateTimeOffset]$expiry.originalExpiresAt -or
    $expired.tickets.Count -ne 0 -or $expired.attempts.Count -ne 0 -or
    $replacement.bookingId -cne $expiry.minhBookingId -or $replacement.status -cne 'PENDING_PAYMENT' -or
    $replacement.tickets.Count -ne 0 -or $replacement.attempts.Count -ne 0 -or
    $reheld.currentBookingId -cne $replacement.bookingId -or $reheld.ownerRole -cne 'MINH' -or
    $reheld.status -cne 'HELD') {
    throw 'Expiry evidence disagrees with the original deadline, expired Lan order or replacement hold by Minh.'
}

[ordered] @{
    status = 'verified'
    counts = $db.counts
    purchase = @{ owner = 'LAN'; status = $order.status; seat = $bought.status; amount = $receipt.amount; currency = $receipt.currency }
    expiry = @{ expiredOwner = $expired.ownerRole; expiredStatus = $expired.status; expiredTickets = $expired.tickets.Count; currentOwner = $reheld.ownerRole; seat = $reheld.status }
    contention = @{ winner = $winner.ownerRole; seat = $won.status; otherSession = $later.status; alternative = $alternative.status }
} | ConvertTo-Json -Depth 5 -Compress
