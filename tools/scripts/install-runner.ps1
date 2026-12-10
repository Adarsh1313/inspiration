# Registers the hub runner with Windows Task Scheduler (hub v5). Every task wakes the laptop and catches up after a missed start.
#   HubRunnerTick      every minute, from logon and from install: runs the oldest queued run from the hub (exits at once when idle)
#   HubRunnerMorning   daily 6:00: Loops, Projects issues, Design, Cold email tracking, then the brief (pnpm runner morning)
#   HubRunnerSchedule  daily 5:45: queues the Jobs fetch (before the 6:00 brief) unless one ran in the last 12 hours
#   Removed: HubRunnerLoops, HubRunnerDesign (the morning batch runs them), HubCapture
#   Install:   powershell -ExecutionPolicy Bypass -File tools\scripts\install-runner.ps1
#   Remove:    powershell -ExecutionPolicy Bypass -File tools\scripts\install-runner.ps1 -Uninstall
param([switch]$Uninstall)

$Repo = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$names = "HubRunnerTick", "HubRunnerSchedule", "HubRunnerMorning", "HubRunnerDesign", "HubRunnerLoops"

if ($Uninstall) {
  foreach ($n in $names) { Unregister-ScheduledTask -TaskName $n -Confirm:$false -ErrorAction SilentlyContinue }
  Write-Host "Removed $($names -join ', ')."
  exit 0
}

$pnpm = (Get-Command pnpm.cmd -ErrorAction Stop).Source
$log = Join-Path $Repo ".worker\runner.log"
New-Item -ItemType Directory -Force (Split-Path $log) | Out-Null

# Wake to run + run as soon as possible after a missed start. One instance at a time (the DNS wait can last 2 minutes).
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit (New-TimeSpan -Hours 2) -MultipleInstances IgnoreNew -WakeToRun

# conhost --headless: no console window flashes when a task starts (the tick runs every minute).
function Action($cmd) { New-ScheduledTaskAction -Execute "conhost.exe" -Argument "--headless cmd.exe /c `"`"$pnpm`" runner $cmd >> `"$log`" 2>&1`"" -WorkingDirectory $Repo }

# Tick: repeating every minute, starting now, forever (a plain once-trigger with repetition survives reboots; the logon trigger did not repeat).
$t = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 1)
Register-ScheduledTask -TaskName "HubRunnerTick" -Action (Action "tick") -Trigger $t -Settings $settings `
  -Description "Runs queued hub runs (Fetch jobs now, Sync loops, drafts...) within a minute." -Force | Out-Null

Register-ScheduledTask -TaskName "HubRunnerMorning" -Action (Action "morning") -Trigger (New-ScheduledTaskTrigger -Daily -At "06:00") -Settings $settings `
  -Description "6:00 morning batch: Loops, Projects, Design, Cold email tracking, then the brief." -Force | Out-Null

Register-ScheduledTask -TaskName "HubRunnerSchedule" -Action (Action "schedule") -Trigger (New-ScheduledTaskTrigger -Daily -At "05:45") -Settings $settings `
  -Description "Queues the daily Jobs fetch (skipped if one ran in the last 12 hours)." -Force | Out-Null

foreach ($n in "HubRunnerLoops", "HubRunnerDesign", "HubCapture") { Unregister-ScheduledTask -TaskName $n -Confirm:$false -ErrorAction SilentlyContinue }

Write-Host "Installed HubRunnerTick (every minute), HubRunnerMorning (6:00), HubRunnerSchedule (5:45), all wake-to-run with catch-up. Removed HubRunnerLoops, HubRunnerDesign. Log: $log"
