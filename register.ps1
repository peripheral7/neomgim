# PDF 「연결 프로그램」 목록에 넘김을 넣고 바탕 화면에 바로 가기를 만든다
$exe = Join-Path $PSScriptRoot 'release\넘김\Neomgim.exe'
if (-not (Test-Path $exe)) { Write-Error "먼저 npm run pack 을 돌리세요: $exe"; exit 1 }
$app = 'HKCU:\Software\Classes\Applications\Neomgim.exe'
New-Item -Path "$app\shell\open\command" -Force | Out-Null
Set-ItemProperty -Path "$app\shell\open\command" -Name '(default)' -Value "`"$exe`" `"%1`""
Set-ItemProperty -Path $app -Name 'FriendlyAppName' -Value '넘김'
New-Item -Path "$app\SupportedTypes" -Force | Out-Null
Set-ItemProperty -Path "$app\SupportedTypes" -Name '.pdf' -Value ''
New-Item -Path 'HKCU:\Software\Classes\.pdf\OpenWithList\Neomgim.exe' -Force | Out-Null
$ws = New-Object -ComObject WScript.Shell
$lnk = $ws.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) '넘김.lnk'))
$lnk.TargetPath = $exe
$lnk.Save()
Write-Host '끝났어요. PDF 파일을 오른쪽 클릭 → 연결 프로그램 → 다른 앱 선택 → 넘김 → 「항상」을 고르세요.'
