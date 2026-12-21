# 넘김 — 한글(한컴오피스)을 다른 프로그램이 부를 수 있게 이 사용자에게만 등록한다(관리자 권한 · 허용 창 없음)
# 등록 내용은 Hwp.exe 안의 등록 정보(REGISTRY 자원)를 그대로 HKCU\Software\Classes 에 쓴다
# install.ps1 은 -Quiet, 넘김은 -Quiet 로 부르고 마지막 줄(ok · already · none · fail)을 읽는다. 되돌리기: -Remove
param([switch]$Quiet, [switch]$Remove)
$ErrorActionPreference = 'Stop'
function Say($t) { if (-not $Quiet) { Write-Host $t } }
$PROGID = 'HWPFrame.HwpObject'
$C = 'Software\Classes' # HKCU 아래

if (-not $Remove -and [type]::GetTypeFromProgID($PROGID)) { Say '이미 등록돼 있어요.'; 'already'; exit 0 }
$roots = @("${env:ProgramFiles(x86)}\HNC", "$env:ProgramFiles\HNC") | Where-Object { Test-Path $_ }
$hwp = if ($roots) { Get-ChildItem $roots -Recurse -Filter Hwp.exe -ErrorAction SilentlyContinue | Where-Object { $_.DirectoryName -match '\\Bin$' } | Sort-Object LastWriteTime -Descending | Select-Object -First 1 }
if (-not $hwp) { Say '한컴오피스 한글이 없어요. 한글 변환 없이 씁니다.'; 'none'; exit 0 }

# Hwp.exe 의 REGISTRY 자원 중 자동화 개체를 담은 것
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices; using System.Collections.Generic;
public static class NkRes {
  [DllImport("kernel32", CharSet=CharSet.Unicode, SetLastError=true)] static extern IntPtr LoadLibraryEx(string f, IntPtr h, uint fl);
  [DllImport("kernel32")] static extern bool FreeLibrary(IntPtr h);
  delegate bool EnumNameProc(IntPtr h, IntPtr t, IntPtr n, IntPtr p);
  [DllImport("kernel32", CharSet=CharSet.Unicode)] static extern bool EnumResourceNames(IntPtr h, string t, EnumNameProc cb, IntPtr p);
  [DllImport("kernel32", CharSet=CharSet.Unicode)] static extern IntPtr FindResource(IntPtr h, IntPtr n, string t);
  [DllImport("kernel32")] static extern IntPtr LoadResource(IntPtr h, IntPtr r);
  [DllImport("kernel32")] static extern IntPtr LockResource(IntPtr r);
  [DllImport("kernel32")] static extern uint SizeofResource(IntPtr h, IntPtr r);
  public static List<string> Read(string file) {
    var o = new List<string>();
    IntPtr h = LoadLibraryEx(file, IntPtr.Zero, 0x22);
    if (h == IntPtr.Zero) return o;
    EnumResourceNames(h, "REGISTRY", (hh, t, n, p) => {
      IntPtr r = FindResource(hh, n, "REGISTRY"); uint sz = SizeofResource(hh, r);
      byte[] b = new byte[sz]; Marshal.Copy(LockResource(LoadResource(hh, r)), b, 0, (int)sz);
      o.Add(System.Text.Encoding.Default.GetString(b)); return true; }, IntPtr.Zero);
    FreeLibrary(h);
    return o;
  }
}
'@
$rgs = [NkRes]::Read($hwp.FullName) | Where-Object { $_ -match [regex]::Escape($PROGID) -and $_ -match 'LocalServer32' } | Select-Object -First 1
if (-not $rgs) { Say '한글 안에서 등록 정보를 찾지 못했어요.'; 'fail'; exit 1 }
$bin = $hwp.DirectoryName
$rgs = $rgs.Replace('%MODULE_RAW%', $hwp.FullName).Replace('%MODULE%', '"' + $hwp.FullName + '"').Replace('%PATH%', $bin + '\')

# 등록 글(rgs) 읽기: 이름 [= s '값'] [{ 아래 }], val 이름 = s|d 값
$tok = [regex]::Matches($rgs, "'[^']*'|\{[0-9A-Fa-f-]{36}\}|\{|\}|=|[^\s{}=]+") | ForEach-Object { $_.Value }
$script:i = 0
function Next-Tok { $t = $tok[$script:i]; $script:i++; $t }
function Peek-Tok { $tok[$script:i] }
function Unq($s) { if ($s.StartsWith("'")) { $s.Substring(1, $s.Length - 2) } else { $s } }
$script:made = @()
$HK = [Microsoft.Win32.Registry]::CurrentUser
function Read-Keys($path, $depth) {
  while ($script:i -lt $tok.Count) {
    $t = Next-Tok
    if ($t -eq '}') { return }
    $noRemove = $t -eq 'NoRemove'
    if ($t -in 'NoRemove', 'ForceRemove', 'Delete') { $t = Next-Tok }
    if ($t -eq 'val') {
      $name = Unq (Next-Tok); $null = Next-Tok; $type = Next-Tok; $v = Unq (Next-Tok)
      if (-not $Remove) {
        $k = $HK.CreateSubKey($path)
        if ($type -eq 'd') { $k.SetValue($name, [int]$v, 'DWord') } else { $k.SetValue($name, $v) }
        $k.Close()
      }
      continue
    }
    $leaf = Unq $t
    $key = "$path\$leaf"
    # 되돌릴 때 지울 것: 맨 위 ProgID 와 CLSID · TypeLib · Interface 아래 항목
    if (-not $noRemove -and $depth -le 1) { $script:made += $key }
    $v = $null
    if ((Peek-Tok) -eq '=') { $null = Next-Tok; $null = Next-Tok; $v = Unq (Next-Tok) }
    if (-not $Remove) {
      $k = $HK.CreateSubKey($key); if ($null -ne $v) { $k.SetValue('', $v) }; $k.Close()
      # 64비트 프로그램도 형식 정보를 찾도록 win64 에 같은 파일
      if ($leaf -eq 'win32' -and $v) { $k = $HK.CreateSubKey("$path\win64"); $k.SetValue('', $v); $k.Close() }
    }
    if ((Peek-Tok) -eq '{') { $null = Next-Tok; Read-Keys $key ($depth + 1) }
  }
}
try {
  if ((Next-Tok) -ne 'HKCR') { throw 'unexpected root' }
  $null = Next-Tok
  Read-Keys $C 0
  if ($Remove) {
    foreach ($k in $script:made) { $HK.DeleteSubKeyTree($k, $false) }
    Say '등록을 지웠어요.'; 'removed'; exit 0
  }
} catch { Say "등록하지 못했어요: $($_.Exception.Message)"; 'fail'; exit 1 }
if ([type]::GetTypeFromProgID($PROGID)) { Say '한글 변환을 쓸 수 있게 등록했어요.'; 'ok' }
else { Say '등록되지 않았어요.'; 'fail'; exit 1 }
