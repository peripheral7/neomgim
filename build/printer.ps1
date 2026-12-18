# 「넘김」 프린터 만들기 · 지우기 (관리자 권한). 인쇄하면 넘김이 그 파일을 탭으로 연다
# 쓰는 법: printer.ps1            만들기
#          printer.ps1 -Remove    지우기
param([switch]$Remove)
$ErrorActionPreference = 'Stop'
$name = '넘김'
$dir = Join-Path $env:LOCALAPPDATA 'Neomgim\print'
$port = Join-Path $dir 'job.pdf'

$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $admin) {
  $a = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$PSCommandPath`"")
  if ($Remove) { $a += '-Remove' }
  Start-Process powershell -Verb RunAs -ArgumentList $a
  exit
}

try {
  if ($Remove) {
    if (Get-Printer -Name $name -ErrorAction SilentlyContinue) { Remove-Printer -Name $name }
    if (Get-PrinterPort -Name $port -ErrorAction SilentlyContinue) { Remove-PrinterPort -Name $port }
    Write-Host '「넘김」 프린터를 지웠어요.'
  } else {
    New-Item -ItemType Directory -Force $dir | Out-Null
    if (-not (Get-PrinterPort -Name $port -ErrorAction SilentlyContinue)) { Add-PrinterPort -Name $port }
    if (-not (Get-Printer -Name $name -ErrorAction SilentlyContinue)) {
      Add-Printer -Name $name -DriverName 'Microsoft Print To PDF' -PortName $port
    }
    Write-Host '「넘김」 프린터를 만들었어요. 넘김을 켜 둔 채 아무 프로그램에서 「넘김」으로 인쇄해 보세요.'
  }
} catch {
  Write-Host "하지 못했어요: $($_.Exception.Message)"
}
Read-Host '엔터를 누르면 닫혀요'
