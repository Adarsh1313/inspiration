# Registers the jobs runner with Windows Task Scheduler:
#   HubRunnerTick      every minute while logged on: runs the oldest queued run from /jobs (exits at once when idle)
#   HubRunnerSchedule  Tue + Thu 6:30 and Wed + Fri 9:00: queues Find jobs unless you ran it in the last 2 days
#   HubRunnerLoops     every night 23:30: summarises the day's Claude Code sessions into /loops
#   Install:   powershell -ExecutionPolicy Bypass -File tools\scripts\install-runner.ps1
#   Remove:    powershell -ExecutionPolicy Bypass -File tools\scripts\install-runner.ps1 -Uninstall
param([switch]$Uninstall)

$Repo = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$names = "HubRunnerTick", "HubRunnerSchedule", "HubRunnerLoops"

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

# Tick: every minute, starting at logon.
$tick = New-ScheduledTaskAction -Execute "cmd.exe" -Argument "/c `"`"$pnpm`" runner tick >> `"$log`" 2>&1`"" -WorkingDirectory $Repo
$t1 = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$t1.Repetition = (New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 1)).Repetition
Register-ScheduledTask -TaskName "HubRunnerTick" -Action $tick -Trigger $t1 -Settings $settings `
  -Description "Runs queued jobs-pipeline runs from the hub (Claude in Chrome)." -Force | Out-Null

# Schedule: the fallback Find jobs slots (IST, the laptop's local time).
$sched = New-ScheduledTaskAction -Execute "cmd.exe" -Argument "/c `"`"$pnpm`" runner schedule >> `"$log`" 2>&1`"" -WorkingDirectory $Repo
$b = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Wednesday, Friday -At "09:00"
Register-ScheduledTask -TaskName "HubRunnerSchedule" -Action $sched -Trigger @($b) -Settings $settings `
  -Description "Queues a fallback Find jobs unless one ran manually in the last 2 days." -Force | Out-Null

# Loops: nightly summary of Claude Code sessions.
$loops = New-ScheduledTaskAction -Execute "cmd.exe" -Argument "/c `"`"$pnpm`" runner loops >> `"$log`" 2>&1`"" -WorkingDirectory $Repo
Register-ScheduledTask -TaskName "HubRunnerLoops" -Action $loops -Trigger (New-ScheduledTaskTrigger -Daily -At "23:30") -Settings $settings `
  -Description "Summarises today's Claude Code sessions into the hub's Loops page." -Force | Out-Null

Write-Host "Installed HubRunnerTick (every minute) and HubRunnerSchedule (Wed/Fri 9:00) and HubRunnerLoops (nightly 23:30). Log: $log"
