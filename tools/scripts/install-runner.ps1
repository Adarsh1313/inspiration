# Registers the jobs runner with Windows Task Scheduler:
#   HubRunnerTick      every minute while logged on: runs the oldest queued run from /jobs (exits at once when idle)
#   HubRunnerSchedule  every day 6:30 (wakes the laptop): queues the Jobs fetch unless one ran in the last 12 hours
#   HubRunnerDesign    every day 6:40 (wakes the laptop): Design morning batch, only when cards changed
#   (the old HubCapture 2-hourly task is removed: capture now runs in the Design batch)
#   HubRunnerLoops     every night 23:30: summarises the day's Claude Code sessions into /loops
#   Install:   powershell -ExecutionPolicy Bypass -File tools\scripts\install-runner.ps1
#   Remove:    powershell -ExecutionPolicy Bypass -File tools\scripts\install-runner.ps1 -Uninstall
param([switch]$Uninstall)

$Repo = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$names = "HubRunnerTick", "HubRunnerSchedule", "HubRunnerDesign", "HubRunnerLoops"

if ($Uninstall) {
  foreach ($n in $names) { Unregister-ScheduledTask -TaskName $n -Confirm:$false -ErrorAction SilentlyContinue }
  Write-Host "Removed $($names -join ', ')."
  exit 0
}

$pnpm = (Get-Command pnpm.cmd -ErrorAction Stop).Source
$log = Join-Path $Repo ".worker\runner.log"
New-Item -ItemType Directory -Force (Split-Path $log) | Out-Null

$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit (New-TimeSpan -Hours 2) -MultipleInstances IgnoreNew

# Only the 6:30 fetch and 6:40 design batch wake the laptop; the every-minute tick must not.
$wakeSettings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit (New-TimeSpan -Hours 2) -MultipleInstances IgnoreNew -WakeToRun

# Tick: every minute, starting at logon.
$tick = New-ScheduledTaskAction -Execute "cmd.exe" -Argument "/c `"`"$pnpm`" runner tick >> `"$log`" 2>&1`"" -WorkingDirectory $Repo
$t1 = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$t1.Repetition = (New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 1)).Repetition
Register-ScheduledTask -TaskName "HubRunnerTick" -Action $tick -Trigger $t1 -Settings $settings `
  -Description "Runs queued jobs-pipeline runs from the hub (Claude in Chrome)." -Force | Out-Null

# Schedule: the daily Jobs fetch at 6:30 IST (local time). -WakeToRun wakes the laptop from sleep for it.
$sched = New-ScheduledTaskAction -Execute "cmd.exe" -Argument "/c `"`"$pnpm`" runner schedule >> `"$log`" 2>&1`"" -WorkingDirectory $Repo
Register-ScheduledTask -TaskName "HubRunnerSchedule" -Action $sched -Trigger (New-ScheduledTaskTrigger -Daily -At "06:30") -Settings $wakeSettings `
  -Description "Queues the daily Jobs fetch (skipped if one ran in the last 12 hours). Wakes the laptop." -Force | Out-Null

# Design morning batch: 10 minutes after the fetch, only does work when cards changed.
$design = New-ScheduledTaskAction -Execute "cmd.exe" -Argument "/c `"`"$pnpm`" runner design >> `"$log`" 2>&1`"" -WorkingDirectory $Repo
Register-ScheduledTask -TaskName "HubRunnerDesign" -Action $design -Trigger (New-ScheduledTaskTrigger -Daily -At "06:40") -Settings $wakeSettings `
  -Description "Design morning batch: capture, enrich, health, only when cards changed." -Force | Out-Null

# The 2-hourly capture task is retired.
Unregister-ScheduledTask -TaskName "HubCapture" -Confirm:$false -ErrorAction SilentlyContinue

# Loops: nightly summary of Claude Code sessions.
$loops = New-ScheduledTaskAction -Execute "cmd.exe" -Argument "/c `"`"$pnpm`" runner loops >> `"$log`" 2>&1`"" -WorkingDirectory $Repo
Register-ScheduledTask -TaskName "HubRunnerLoops" -Action $loops -Trigger (New-ScheduledTaskTrigger -Daily -At "23:30") -Settings $settings `
  -Description "Summarises today's Claude Code sessions into the hub's Loops page." -Force | Out-Null

Write-Host "Installed HubRunnerTick (every minute), HubRunnerSchedule (daily 6:30, wake-to-run), HubRunnerDesign (daily 6:40, wake-to-run), HubRunnerLoops (nightly 23:30). Removed HubCapture. Log: $log"
