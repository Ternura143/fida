# Fida 钓场 — Windows 上的分享脚本（由 share_slimshi.bat 调用）。
#   share_helper_slimshi.ps1 [-NoPack] [-Port 8820] [-Stop] [-Status]
# 打包 → 本地起服务 → 开隧道（cloudflared → localhost.run → pinggy）→ 打印公网链接 → 掉线自动重连。
# 停止只停自己起的进程（PID 文件），不碰别人的服务。
param(
  [switch]$NoPack,
  [switch]$Stop,
  [switch]$Status,
  [int]$Port = 0
)
$ErrorActionPreference = 'Continue'

$Here    = Split-Path -Parent $MyInvocation.MyCommand.Path
$Game    = if ($env:FIDA_GAME) { $env:FIDA_GAME } else { Join-Path (Split-Path -Parent $Here) 'fida_fishing_game_slimshi' }
$State   = if ($env:FIDA_STATE) { $env:FIDA_STATE } else { Join-Path $env:LOCALAPPDATA 'fida_publish_slimshi' }
$Build   = Join-Path $State 'build_slimshi'
$Serve   = Join-Path $Build 'fida_slimshi'
$PidFile = Join-Path $State 'pids_slimshi.txt'
$UrlFile = Join-Path $State 'url_slimshi.txt'
$PortFile= Join-Path $State 'port_slimshi.txt'
$Tlog    = Join-Path $State 'tunnel_slimshi.log'
$Runlog  = Join-Path $State 'share_slimshi.log'
$Cf      = if ($env:FIDA_CLOUDFLARED) { $env:FIDA_CLOUDFLARED } else { Join-Path $State 'cloudflared.exe' }
$Blocked = @(8810, 8812, 8770)
New-Item -ItemType Directory -Force -Path $State | Out-Null

function Say($m)  { Write-Host $m }
function Step($m) { Write-Host ("> $m") -ForegroundColor Cyan }
function Ok($m)   { Write-Host ("OK  " + $m) -ForegroundColor Green }
function Warn($m) { Write-Host ("!   " + $m) -ForegroundColor Yellow }
function Bad($m)  { Write-Host ("X   " + $m) -ForegroundColor Red }

function Find-Python {
  foreach ($c in @('python', 'python3', 'py')) {
    try { $v = & $c --version 2>&1; if ($LASTEXITCODE -eq 0) { return $c } } catch {}
  }
  return $null
}
$Py = Find-Python
if (-not $Py) { Bad '找不到 Python。先装 Python 3（python.org，安装时勾选 Add to PATH）。'; exit 1 }

# ---------------- PID 记账：一行 "role pid 关键字"，停之前核对命令行确实是我们的
function Read-Pids {
  if (-not (Test-Path $PidFile)) { return @() }
  Get-Content $PidFile | Where-Object { $_ -match '\S' } | ForEach-Object {
    $p = $_ -split ' ', 3
    [pscustomobject]@{ Role = $p[0]; Id = [int]$p[1]; Key = $p[2] }
  }
}
function Write-Pids($list) {
  ($list | ForEach-Object { "$($_.Role) $($_.Id) $($_.Key)" }) | Set-Content $PidFile -Encoding ASCII
}
function Note-Pid($role, $id, $key) {
  $l = @(Read-Pids | Where-Object { $_.Role -ne $role })
  $l += [pscustomobject]@{ Role = $role; Id = $id; Key = $key }
  Write-Pids $l
}
function Get-Cmd($id) {
  $p = Get-CimInstance Win32_Process -Filter "ProcessId=$id" -ErrorAction SilentlyContinue
  if ($p) { return "$($p.CommandLine)" } else { return '' }
}
function Alive($role) {
  $e = Read-Pids | Where-Object { $_.Role -eq $role } | Select-Object -Last 1
  if (-not $e) { return $false }
  $c = Get-Cmd $e.Id
  return ($c -ne '' -and $c.Contains($e.Key))
}
function Kill-Role($role) {
  $e = Read-Pids | Where-Object { $_.Role -eq $role } | Select-Object -Last 1
  if ($e -and (Get-Cmd $e.Id).Contains($e.Key)) {
    Stop-Process -Id $e.Id -Force -ErrorAction SilentlyContinue
    Ok "停掉 $role (pid $($e.Id))"
  }
  Write-Pids @(Read-Pids | Where-Object { $_.Role -ne $role })
}
function Stop-All {
  foreach ($r in @('tunnel', 'server')) { Kill-Role $r }
  Remove-Item $UrlFile -ErrorAction SilentlyContinue
  Ok "都停了。本地构建还在：$Serve"
  exit 0
}
function Show-Status {
  Say ("公网链接: " + (Get-Content $UrlFile -ErrorAction SilentlyContinue))
  Say ("本地端口: " + (Get-Content $PortFile -ErrorAction SilentlyContinue))
  foreach ($r in @('tunnel', 'server')) { if (Alive $r) { Say "$r : 在跑" } else { Say "$r : 没跑" } }
  exit 0
}

if ($Stop)   { Stop-All }
if ($Status) { Show-Status }

# ---------------- 1. 打包
if (-not $NoPack) {
  if (-not (Test-Path $Game)) { Bad "找不到游戏目录：$Game"; exit 1 }
  Step "打包（保留真实名字，WebP 压图）-> $Build"
  New-Item -ItemType Directory -Force -Path $Build | Out-Null
  & $Py (Join-Path $Game 'tools_slimshi/pack_slimshi.py') $Build --webp --no-zip 2>&1 | Tee-Object -FilePath $Runlog
  if ($LASTEXITCODE -ne 0) { Bad '打包失败，见上面的输出。'; exit 1 }
} else {
  if (-not (Test-Path (Join-Path $Serve 'index.html'))) { Bad "$Serve 里没有构建，去掉 --no-pack 先打一次包"; exit 1 }
  Step "用上次的构建：$Serve"
}

# ---------------- 2. 本地服务
function Test-Free([int]$p) {
  try { $l = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $p); $l.Start(); $l.Stop(); return $true }
  catch { return $false }
}
if ($Port -eq 0) {
  $Port = @(8820..8859) + @(8900..8939) | Where-Object { $Blocked -notcontains $_ -and (Test-Free $_) } | Select-Object -First 1
  if (-not $Port) { Bad '8820-8859 / 8900-8939 里没有空端口'; exit 1 }
}
if ($Blocked -contains $Port) { Bad "端口 $Port 是别人的，换一个"; exit 1 }
$Port | Set-Content $PortFile

Kill-Role 'server'
$srvPy = Join-Path $Game 'release_slimshi/serve_build_slimshi.py'
if (Test-Path $srvPy) {
  $srv = Start-Process -FilePath $Py -ArgumentList @("`"$srvPy`"", "$Port", "`"$Serve`"", '127.0.0.1') -PassThru `
         -RedirectStandardOutput $Runlog -RedirectStandardError "$Runlog.err" -WindowStyle Hidden
  Note-Pid 'server' $srv.Id 'serve_build_slimshi.py'
} else {
  $srv = Start-Process -FilePath $Py -ArgumentList @('-m', 'http.server', "$Port", '--bind', '127.0.0.1') -PassThru `
         -WorkingDirectory $Serve -RedirectStandardOutput $Runlog -RedirectStandardError "$Runlog.err" -WindowStyle Hidden
  Note-Pid 'server' $srv.Id 'http.server'
}
Start-Sleep -Milliseconds 1500
try { $code = (Invoke-WebRequest -UseBasicParsing -TimeoutSec 10 "http://127.0.0.1:$Port/index.html").StatusCode } catch { $code = 0 }
if ($code -ne 200) { Bad "本地服务起不来（index.html: $code）"; Kill-Role 'server'; exit 1 }
Ok "本地服务 http://127.0.0.1:$Port/"

# ---------------- 3. 隧道
$Url = ''
function Grab-Url {
  if (-not (Test-Path $Tlog)) { return '' }
  $m = Select-String -Path $Tlog -Pattern 'https://[A-Za-z0-9._-]+\.(trycloudflare\.com|lhr\.life|lhrtunnel\.link|pinggy\.link|pinggy\.online|pinggy\.io)' -AllMatches |
       Select-Object -Last 1
  if ($m) { return $m.Matches[-1].Value } else { return '' }
}
function Banner($u) {
  $n = $u.Length + 24
  Write-Host ''
  Write-Host ('+' + ('-' * $n) + '+') -ForegroundColor Green
  Write-Host ('|    公网链接：' + (' ' * ($n - 14)) + '|') -ForegroundColor Green
  Write-Host ('|    ' + $u + (' ' * ($n - 5 - $u.Length)) + '|') -ForegroundColor White
  Write-Host ('+' + ('-' * $n) + '+') -ForegroundColor Green
  Say '把这个链接发给谁都能玩。第一次加载约 50 MB，慢是正常的。'
  Say "停止： share_slimshi.bat --stop"
}
# 起一个隧道，等它给出地址。返回 0=成功 2=被限流 1=其它失败
function Start-Tunnel($method) {
  Remove-Item $Tlog -ErrorAction SilentlyContinue
  $proc = $null
  switch ($method) {
    'cloudflared' {
      if (-not (Test-Path $Cf)) {
        Step '下载 cloudflared.exe（一次性，约 20 MB）'
        try { Invoke-WebRequest -UseBasicParsing -OutFile $Cf 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe' }
        catch { "download failed: $_" | Set-Content $Tlog; return 1 }
      }
      $proc = Start-Process -FilePath $Cf -ArgumentList @('tunnel', '--no-autoupdate', '--url', "http://127.0.0.1:$Port") -PassThru `
              -RedirectStandardOutput $Tlog -RedirectStandardError "$Tlog.err" -WindowStyle Hidden
      Note-Pid 'tunnel' $proc.Id 'cloudflared'
    }
    { $_ -in @('localhostrun', 'pinggy') } {
      $ssh = (Get-Command ssh.exe -ErrorAction SilentlyContinue).Source
      if (-not $ssh) { 'no ssh.exe: 装上 Windows 可选功能 OpenSSH Client' | Set-Content $Tlog; return 1 }
      $o = @('-o', 'StrictHostKeyChecking=accept-new', '-o', 'ServerAliveInterval=30', '-o', 'ServerAliveCountMax=3',
             '-o', 'ExitOnForwardFailure=yes', '-o', 'ConnectTimeout=20', '-T', '-n')
      if ($method -eq 'localhostrun') {
        $proc = Start-Process -FilePath $ssh -ArgumentList ($o + @('-R', "80:localhost:$Port", 'nokey@localhost.run')) -PassThru `
                -RedirectStandardOutput $Tlog -RedirectStandardError "$Tlog.err" -WindowStyle Hidden
        Note-Pid 'tunnel' $proc.Id 'localhost.run'
      } else {
        $proc = Start-Process -FilePath $ssh -ArgumentList ($o + @('-p', '443', '-R', "0:localhost:$Port", 'a.pinggy.io')) -PassThru `
                -RedirectStandardOutput $Tlog -RedirectStandardError "$Tlog.err" -WindowStyle Hidden
        Note-Pid 'tunnel' $proc.Id 'pinggy.io'
      }
    }
  }
  $script:TunnelPid = $proc.Id
  $u = ''
  for ($i = 0; $i -lt 45; $i++) {
    $u = Grab-Url
    if ($u) { break }
    $txt = (Get-Content $Tlog, "$Tlog.err" -Raw -ErrorAction SilentlyContinue) + ''
    if ($txt -match '(?i)429|too many requests|rate.?limit') { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
      Write-Pids @(Read-Pids | Where-Object { $_.Role -ne 'tunnel' })
      return 2 }
    if ($proc.HasExited) { break }
    Start-Sleep -Seconds 1
  }
  if (-not $u) {
    Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
    Write-Pids @(Read-Pids | Where-Object { $_.Role -ne 'tunnel' })
    $txt = (Get-Content $Tlog, "$Tlog.err" -Raw -ErrorAction SilentlyContinue) + ''
    if ($txt -match '(?i)429|too many requests|rate.?limit') { return 2 }
    return 1
  }
  $script:Url = $u; $u | Set-Content $UrlFile
  return 0
}
function Url-Healthy($u) {
  for ($i = 0; $i -lt 6; $i++) {
    try { if ((Invoke-WebRequest -UseBasicParsing -TimeoutSec 20 "$u/index.html").StatusCode -eq 200) { return $true } } catch {}
    Start-Sleep -Seconds 5
  }
  return $false
}
function Open-Tunnel {
  if ($env:FIDA_SKIP_TUNNEL -eq '1') { Warn 'FIDA_SKIP_TUNNEL=1：跳过隧道'; return $false }
  $wait = 0
  foreach ($try in 1..4) {
    if ($wait -gt 0) { Warn "trycloudflare 限流(429)，等 ${wait}s 再试（第 $try 次）"; Start-Sleep -Seconds $wait }
    Step "开隧道：cloudflared quick tunnel（第 $try 次）"
    $rc = Start-Tunnel 'cloudflared'
    if ($rc -eq 0) { Ok "cloudflared: $Url"; return $true }
    if ($rc -ne 2) { Warn "cloudflared 没起来：$((Get-Content $Tlog, "$Tlog.err" -Tail 2 -ErrorAction SilentlyContinue) -join ' ')"; break }
    $wait = if ($wait -eq 0) { 30 } else { [Math]::Min($wait * 3, 120) }
  }
  Step '换一家：localhost.run'
  if ((Start-Tunnel 'localhostrun') -eq 0) { Ok "localhost.run: $Url"; return $true }
  Warn "localhost.run 不行：$((Get-Content $Tlog, "$Tlog.err" -Tail 2 -ErrorAction SilentlyContinue) -join ' ')"
  Step '换一家：pinggy'
  if ((Start-Tunnel 'pinggy') -eq 0) { Ok "pinggy: $Url"; return $true }
  Warn "pinggy 不行：$((Get-Content $Tlog, "$Tlog.err" -Tail 2 -ErrorAction SilentlyContinue) -join ' ')"
  return $false
}

if (Open-Tunnel) {
  if (Url-Healthy $Url) { Ok '公网自检通过' } else { Warn '链接建好了但自检没过，可能还在生效中，先用浏览器打开试试' }
  Banner $Url
} else {
  Bad "三家隧道都没通。本地还在跑：http://127.0.0.1:$Port/"
  Say "日志：$Tlog"
}

# ---------------- 4. 看守
Step "看守中（Ctrl+C 退出）。日志：$Tlog"
$fails = 0
while ($true) {
  Start-Sleep -Seconds 15
  if (-not (Alive 'server')) {
    Warn '本地服务掉了，重开'
    if (Test-Path $srvPy) {
      $s = Start-Process -FilePath $Py -ArgumentList @("`"$srvPy`"", "$Port", "`"$Serve`"", '127.0.0.1') -PassThru -WindowStyle Hidden
      Note-Pid 'server' $s.Id 'serve_build_slimshi.py'
    } else {
      $s = Start-Process -FilePath $Py -ArgumentList @('-m', 'http.server', "$Port", '--bind', '127.0.0.1') -PassThru -WorkingDirectory $Serve -WindowStyle Hidden
      Note-Pid 'server' $s.Id 'http.server'
    }
  }
  if ($env:FIDA_SKIP_TUNNEL -eq '1') { continue }
  $down = $false
  if (-not (Alive 'tunnel')) { $down = $true }
  elseif ($Url) {
    try { $c = (Invoke-WebRequest -UseBasicParsing -TimeoutSec 20 "$Url/index.html").StatusCode } catch { $c = 0 }
    if ($c -eq 200) { $fails = 0 } else { $fails++; if ($fails -ge 3) { $down = $true } }
  }
  if ($down) {
    if ($Url) { Warn '隧道掉了，重开一条（链接会变）' } else { Warn '还连不上隧道，再试一次' }
    Kill-Role 'tunnel'; $fails = 0; $Url = ''; Remove-Item $UrlFile -ErrorAction SilentlyContinue
    if ((Open-Tunnel) -and $Url) { Banner $Url } else { Start-Sleep -Seconds 45 }
  }
}
