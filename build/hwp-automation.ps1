# 넘김 — 한글(한컴오피스)을 다른 프로그램이 부를 수 있게 등록한다. 관리자가 아니면 윈도우 허용 창을 띄워 스스로 올린다
# install.ps1 이 -Quiet 로 부른다. 되돌리기: 같은 Hwp.exe 에 -unregserver
param([switch]$Quiet)
$ErrorActionPreference = 'Stop'
function Say($t) { if (-not $Quiet) { Write-Host $t } }
if ([type]::GetTypeFromProgID('HWPFrame.HwpObject')) { Say '이미 등록돼 있어요.'; exit 0 }
$roots = @("${env:ProgramFiles(x86)}\HNC", "$env:ProgramFiles\HNC") | Where-Object { Test-Path $_ }
$hwp = if ($roots) { Get-ChildItem $roots -Recurse -Filter Hwp.exe -ErrorAction SilentlyContinue | Where-Object { $_.DirectoryName -match '\\Bin$' } | Sort-Object LastWriteTime -Descending | Select-Object -First 1 }
if (-not $hwp) { Say '한컴오피스 한글이 없어요. 한글 변환 없이 씁니다.'; exit 0 }
$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
try {
  if ($admin) { Start-Process $hwp.FullName -ArgumentList '-regserver' -Wait }
  else { Start-Process $hwp.FullName -ArgumentList '-regserver' -Verb RunAs -Wait } # 윈도우 허용 창
} catch { Say '허용하지 않아 등록하지 않았어요. 한글 변환은 처음 쓸 때 다시 물어요.'; exit 0 }
if ([type]::GetTypeFromProgID('HWPFrame.HwpObject')) { Say '한글 변환을 쓸 수 있게 등록했어요.' }
else { Say '등록되지 않았어요. 한글을 한 번 켰다 끈 뒤 다시 실행해 주세요.'; exit 1 }
