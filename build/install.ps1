# 넘김 설치: 이 폴더를 사용자 프로그램 폴더로 복사하고 PDF 연결 프로그램 목록에 넣는다
$ErrorActionPreference = 'Stop'
$src = $PSScriptRoot
$dst = Join-Path $env:LOCALAPPDATA 'Programs\Neomgim'
if (-not (Test-Path (Join-Path $src 'Neomgim.exe'))) { Write-Host 'Neomgim.exe 가 없어요. 압축을 모두 푼 뒤 다시 돌려 주세요.'; exit 1 }
if (Get-Process -Name 'Neomgim' -ErrorAction SilentlyContinue) { Write-Host '넘김이 켜져 있어요. 닫은 뒤 다시 돌려 주세요.'; exit 1 }
if ($src.TrimEnd('\') -ne $dst) {
  New-Item -ItemType Directory -Force $dst | Out-Null
  robocopy $src $dst /E /NFL /NDL /NJH /NJS /NP | Out-Null
  if ($LASTEXITCODE -ge 8) { Write-Host '복사하지 못했어요.'; exit 1 }
}
$exe = Join-Path $dst 'Neomgim.exe'
$app = 'HKCU:\Software\Classes\Applications\Neomgim.exe'
New-Item -Path "$app\shell\open\command" -Force | Out-Null
Set-ItemProperty -Path "$app\shell\open\command" -Name '(default)' -Value "`"$exe`" `"%1`""
Set-ItemProperty -Path $app -Name 'FriendlyAppName' -Value '넘김'
New-Item -Path "$app\SupportedTypes" -Force | Out-Null
Set-ItemProperty -Path "$app\SupportedTypes" -Name '.pdf' -Value ''
New-Item -Path 'HKCU:\Software\Classes\.pdf\OpenWithList\Neomgim.exe' -Force | Out-Null
$ws = New-Object -ComObject WScript.Shell
foreach ($dir in @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'))) {
  $lnk = $ws.CreateShortcut((Join-Path $dir '넘김.lnk'))
  $lnk.TargetPath = $exe
  $lnk.WorkingDirectory = $dst
  $lnk.Save()
}
# 한글 변환: 한컴오피스가 있으면 한 번 등록(윈도우 허용 창이 뜸)
$hwpReg = Join-Path $src 'hwp-automation.ps1'
if (Test-Path $hwpReg) { & $hwpReg -Quiet }
Write-Host ''
Write-Host "설치했어요: $dst"
Write-Host 'PDF 기본 프로그램으로 쓰려면 PDF 파일을 오른쪽 클릭 → 연결 프로그램 → 다른 앱 선택 → 넘김 → 「항상」을 고르세요.'
Write-Host '지우려면 위 폴더와 바탕 화면 · 시작 메뉴의 바로 가기를 지우면 돼요.'
