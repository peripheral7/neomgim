# 넘김 — 한글(한컴오피스)을 다른 프로그램이 부를 수 있게 등록한다. 관리자 권한 PowerShell 에서 한 번 실행
# 되돌리기: 같은 Hwp.exe 에 -unregserver
$ErrorActionPreference = 'Stop'
$roots = @("${env:ProgramFiles(x86)}\HNC", "$env:ProgramFiles\HNC")
$hwp = Get-ChildItem $roots -Recurse -Filter Hwp.exe -ErrorAction SilentlyContinue | Where-Object { $_.DirectoryName -match '\\Bin$' } | Sort-Object LastWriteTime -Descending | Select-Object -First 1
if (-not $hwp) { Write-Host '한글(Hwp.exe)을 찾지 못했어요.'; exit 1 }
$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $admin) { Write-Host '관리자 권한 PowerShell 에서 실행해 주세요.'; exit 1 }
Write-Host "등록: $($hwp.FullName)"
Start-Process $hwp.FullName -ArgumentList '-regserver' -Wait
if ([type]::GetTypeFromProgID('HWPFrame.HwpObject')) { Write-Host '등록했어요. 넘김을 다시 켜면 한글 변환을 쓸 수 있어요.' }
else { Write-Host '등록되지 않았어요. 한글을 한 번 켰다 끈 뒤 다시 실행해 주세요.'; exit 1 }
