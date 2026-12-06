#!/usr/bin/env bash
# Fida 钓场 — 一条命令把游戏放到公网上（临时链接）。
#
#   bash share_slimshi.sh              打包 + 本地起服务 + 开隧道，打印公网链接，掉线自动重连
#   bash share_slimshi.sh --bg         同上，但放到后台跑，打印链接后命令行就还给你
#   bash share_slimshi.sh --no-pack    跳过打包，直接用上次的构建（快，秒级）
#   bash share_slimshi.sh --port 8831  指定本地端口（默认自动挑一个空的）
#   bash share_slimshi.sh --stop       只停掉这个脚本自己起的进程（按 PID 文件，绝不 pkill）
#   bash share_slimshi.sh --status     当前状态一行
#
# 隧道按顺序尝试：cloudflared quick tunnel → localhost.run → pinggy，哪个通用哪个。
# 测试用：FIDA_SKIP_TUNNEL=1 跳过隧道那一步（只打包 + 本地服务 + 自检）。
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
GAME="${FIDA_GAME:-$(cd "$HERE/../fida_fishing_game_slimshi" 2>/dev/null && pwd)}"
STATE="${FIDA_STATE:-$HOME/.cache/fida_publish_slimshi}"
BUILD="${FIDA_BUILD:-$STATE/build_slimshi}"
SERVE_DIR="$BUILD/fida_slimshi"
CF="${FIDA_CLOUDFLARED:-/root/.cache/cloudflared_slimshi/cloudflared}"
SSH_BIN="${FIDA_SSH:-ssh}"          # 测试时可以换成假的
BACKOFF="${FIDA_BACKOFF_BASE:-30}"  # 429 第一次等多久（秒）
PIDFILE="$STATE/pids_slimshi.txt"
URLFILE="$STATE/url_slimshi.txt"
PORTFILE="$STATE/port_slimshi.txt"
TLOG="$STATE/tunnel_slimshi.log"
RUNLOG="$STATE/share_slimshi.log"
SSHKEY="$STATE/tunnelkey_slimshi"
KNOWN="$STATE/known_hosts_slimshi"
# 这些端口是别人的，永远不碰
BLOCKED_PORTS=" 8810 8812 8770 "

DO_PACK=1; BG=0; PORT=""; MODE=run
while [ $# -gt 0 ]; do
  case "$1" in
    --stop) MODE=stop ;;
    --status) MODE=status ;;
    --no-pack) DO_PACK=0 ;;
    --bg) BG=1 ;;
    --port) shift; PORT="${1:-}" ;;
    -h|--help) awk 'NR>1 && /^#/ {sub(/^# ?/, ""); print; next} NR>1 {exit}' "${BASH_SOURCE[0]}"; exit 0 ;;
    *) echo "不认识的参数：$1（--help 看用法）"; exit 2 ;;
  esac
  shift
done
mkdir -p "$STATE"

say()  { printf '%s\n' "$*"; }
step() { printf '\033[36m▸ %s\033[0m\n' "$*"; }
warn() { printf '\033[33m! %s\033[0m\n' "$*"; }
bad()  { printf '\033[31m✗ %s\033[0m\n' "$*"; }
ok()   { printf '\033[32m✓ %s\033[0m\n' "$*"; }

# ---------------------------------------------------------------- PID 记账
# 一行一个 "角色 PID 命令关键字"。停的时候只停这三个，而且要先核对 /proc 里的命令行对得上，
# 免得 PID 被别的进程复用了，误杀同事的服务。
note_pid() { # role pid keyword
  [ -f "$PIDFILE" ] && grep -v "^$1 " "$PIDFILE" > "$PIDFILE.tmp" 2>/dev/null || : > "$PIDFILE.tmp"
  printf '%s %s %s\n' "$1" "$2" "$3" >> "$PIDFILE.tmp"
  mv "$PIDFILE.tmp" "$PIDFILE"
}
drop_pid() { [ -f "$PIDFILE" ] || return 0; grep -v "^$1 " "$PIDFILE" > "$PIDFILE.tmp" 2>/dev/null; mv "$PIDFILE.tmp" "$PIDFILE"; }
pid_of()   { [ -f "$PIDFILE" ] || return 1; awk -v r="$1" '$1==r{print $2}' "$PIDFILE" | tail -1; }
alive()    { # pid keyword — 活着 *并且* 命令行里有这个关键字才算是我们的
  local p="$1" k="$2"
  [ -n "$p" ] && [ -r "/proc/$p/cmdline" ] || return 1
  tr '\0' ' ' 2>/dev/null < "/proc/$p/cmdline" | grep -qF -- "$k"
}
kill_role() { # role
  local line p k
  line="$(awk -v r="$1" '$1==r{print}' "$PIDFILE" 2>/dev/null | tail -1)"
  [ -n "$line" ] || return 0
  p="$(echo "$line" | awk '{print $2}')"; k="$(echo "$line" | cut -d' ' -f3-)"
  if alive "$p" "$k"; then
    kill "$p" 2>/dev/null
    for _ in 1 2 3 4 5 6 7 8 9 10; do alive "$p" "$k" || break; sleep 0.3; done
    alive "$p" "$k" && kill -9 "$p" 2>/dev/null
    ok "停掉 $1 (pid $p)"
  fi
  drop_pid "$1"
}

stop_all() {
  [ -f "$PIDFILE" ] || { say "没有在跑的分享进程（没有 $PIDFILE）"; exit 0; }
  kill_role supervisor; kill_role tunnel; kill_role server
  rm -f "$URLFILE"
  ok "都停了。本地构建还留在 $SERVE_DIR（下次 --no-pack 直接用）。"
  exit 0
}

show_status() {
  local u p
  u="$(cat "$URLFILE" 2>/dev/null || echo '-')"; p="$(cat "$PORTFILE" 2>/dev/null || echo '-')"
  say "公网链接: $u"
  say "本地端口: $p"
  for r in supervisor tunnel server; do
    local line pid key
    line="$(awk -v r="$r" '$1==r{print}' "$PIDFILE" 2>/dev/null | tail -1)"
    pid="$(echo "$line" | awk '{print $2}')"; key="$(echo "$line" | cut -d' ' -f3-)"
    if [ -n "$pid" ] && alive "$pid" "$key"; then say "$r: 在跑 (pid $pid)"; else say "$r: 没跑"; fi
  done
  exit 0
}

[ "$MODE" = stop ] && stop_all
[ "$MODE" = status ] && show_status

# ---------------------------------------------------------------- 后台模式
if [ "$BG" = 1 ]; then
  if alive "$(pid_of supervisor)" share_slimshi.sh; then
    bad "已经有一个在后台跑了（--status 看，--stop 停）"; exit 1
  fi
  rm -f "$URLFILE"
  args=(); [ "$DO_PACK" = 0 ] && args+=(--no-pack); [ -n "$PORT" ] && args+=(--port "$PORT")
  setsid nohup bash "${BASH_SOURCE[0]}" "${args[@]}" > "$RUNLOG" 2>&1 < /dev/null &
  child=$!
  step "后台启动中（日志 $RUNLOG），等它打包 + 开隧道…"
  # 打包 ~1–3 分钟，隧道再 ~1 分钟，最多等 10 分钟
  for i in $(seq 1 600); do
    [ -s "$URLFILE" ] && break
    kill -0 "$child" 2>/dev/null || { bad "后台进程退出了，日志："; tail -20 "$RUNLOG"; exit 1; }
    sleep 1
  done
  if [ -s "$URLFILE" ]; then
    printf '\n\033[1;32m  公网链接：%s\033[0m\n\n' "$(cat "$URLFILE")"
    say "停止： bash $HERE/share_slimshi.sh --stop"
  else
    warn "10 分钟还没拿到链接，日志最后 20 行："; tail -20 "$RUNLOG"
  fi
  exit 0
fi

# ---------------------------------------------------------------- 1. 打包
if [ "$DO_PACK" = 1 ]; then
  [ -d "$GAME" ] || { bad "找不到游戏目录：$GAME（用 FIDA_GAME=... 指一个）"; exit 1; }
  step "打包（保留真实名字，WebP 压图，不打 zip）→ $BUILD"
  mkdir -p "$BUILD"
  if ! nice -n 10 python3 "$GAME/tools_slimshi/pack_slimshi.py" "$BUILD" --webp --no-zip; then
    bad "打包失败，上面有原因。可以先 --no-pack 用上次的构建。"; exit 1
  fi
else
  [ -f "$SERVE_DIR/index.html" ] || { bad "$SERVE_DIR 里没有构建，去掉 --no-pack 先打一次包"; exit 1; }
  step "用上次的构建：$SERVE_DIR"
fi
ok "构建：$(du -sh "$SERVE_DIR" 2>/dev/null | cut -f1)，$(find "$SERVE_DIR" -type f | wc -l) 个文件"

# ---------------------------------------------------------------- 2. 本地服务
free_port() {
  local p
  for p in $(seq 8820 8859) $(seq 8900 8939); do
    case "$BLOCKED_PORTS" in *" $p "*) continue ;; esac
    python3 - "$p" <<'PY' && { echo "$p"; return 0; }
import socket, sys
s = socket.socket()
s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
try:
    s.bind(('127.0.0.1', int(sys.argv[1])))
except OSError:
    sys.exit(1)
finally:
    s.close()
PY
  done
  return 1
}
if [ -z "$PORT" ]; then PORT="$(free_port)" || { bad "8820-8939 里没有空端口"; exit 1; }; fi
case "$BLOCKED_PORTS" in *" $PORT "*) bad "端口 $PORT 是别人的，换一个"; exit 1 ;; esac
echo "$PORT" > "$PORTFILE"

kill_role server
SERVER_PY="$GAME/release_slimshi/serve_build_slimshi.py"
SERVER_KEY="serve_build_slimshi.py"; [ -f "$SERVER_PY" ] || SERVER_KEY="http.server"
start_server() {
  if [ -f "$SERVER_PY" ]; then
    # 这个 server 跟静态托管（Cloudflare Pages）行为一致：MIME 对、/api/ 一律 404
    nice -n 10 python3 "$SERVER_PY" "$PORT" "$SERVE_DIR" 127.0.0.1 >> "$RUNLOG" 2>&1 &
  else
    ( cd "$SERVE_DIR" && exec nice -n 10 python3 -m http.server "$PORT" --bind 127.0.0.1 ) >> "$RUNLOG" 2>&1 &
  fi
  note_pid server "$!" "$SERVER_KEY"
}
start_server
sleep 1.5
code="$(curl -s -m 10 -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/index.html")"
[ "$code" = 200 ] || { bad "本地服务起不来（index.html 返回 $code）"; kill_role server; exit 1; }
js="$(curl -s -m 10 -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/js_slimshi/main_slimshi.js")"
ok "本地服务 http://127.0.0.1:$PORT/  (index 200, main_slimshi.js $js)"

cleanup() { kill_role tunnel; kill_role server; drop_pid supervisor; rm -f "$URLFILE"; say "已停。"; }
trap 'cleanup; exit 0' INT TERM
note_pid supervisor "$$" "share_slimshi.sh"

# ---------------------------------------------------------------- 3. 隧道
URL=""
banner() {
  local u="$1" n=${#1}
  printf '\n\033[1;32m┌%s┐\033[0m\n' "$(printf '─%.0s' $(seq 1 $((n + 20))))"
  printf '\033[1;32m│%*s│\033[0m\n' $((n + 20)) ""
  printf '\033[1;32m│    公网链接：  \033[1;97m%s\033[1;32m    │\033[0m\n' "$u"
  printf '\033[1;32m│%*s│\033[0m\n' $((n + 20)) ""
  printf '\033[1;32m└%s┘\033[0m\n\n' "$(printf '─%.0s' $(seq 1 $((n + 20))))"
  say "把这个链接发给谁都能玩（手机也行）。第一次加载约 50 MB，慢是正常的。"
  say "停止： bash $HERE/share_slimshi.sh --stop"
}

grab_url() { # 在隧道日志里找公网地址
  grep -ohE 'https://[A-Za-z0-9._-]+\.(trycloudflare\.com|lhr\.life|lhrtunnel\.link|pinggy\.link|pinggy\.online|pinggy\.io)' "$TLOG" 2>/dev/null | tail -1
}

ensure_key() {
  [ -f "$SSHKEY" ] && return 0
  step "生成一次性 ssh 密钥（只给隧道用，放在 $SSHKEY）"
  ssh-keygen -q -t ed25519 -N '' -C fida-tunnel -f "$SSHKEY" </dev/null >/dev/null 2>&1
}

SSH_OPTS=(-o StrictHostKeyChecking=accept-new -o "UserKnownHostsFile=$KNOWN"
          -o ServerAliveInterval=30 -o ServerAliveCountMax=3 -o ExitOnForwardFailure=yes
          -o ConnectTimeout=20 -o NumberOfPasswordPrompts=0 -T -n)

# 启一个隧道进程，等它吐出地址。回环：0 = 拿到地址；2 = 被限流（429）；1 = 其它失败
start_tunnel() { # method
  : > "$TLOG"
  case "$1" in
    cloudflared)
      [ -x "$CF" ] || { echo "no cloudflared at $CF" >> "$TLOG"; return 1; }
      "$CF" tunnel --no-autoupdate --url "http://127.0.0.1:$PORT" >> "$TLOG" 2>&1 &
      TPID=$!; note_pid tunnel "$TPID" "cloudflared" ;;
    localhostrun)
      ensure_key
      "$SSH_BIN" "${SSH_OPTS[@]}" -i "$SSHKEY" -R "80:localhost:$PORT" nokey@localhost.run >> "$TLOG" 2>&1 &
      TPID=$!; note_pid tunnel "$TPID" "localhost.run" ;;
    pinggy)
      ensure_key
      "$SSH_BIN" "${SSH_OPTS[@]}" -i "$SSHKEY" -p 443 -R"0:localhost:$PORT" a.pinggy.io >> "$TLOG" 2>&1 &
      TPID=$!; note_pid tunnel "$TPID" "pinggy.io" ;;
  esac
  local u=""
  for _ in $(seq 1 45); do
    u="$(grab_url)"; [ -n "$u" ] && break
    if grep -qiE '429|too many requests|rate.?limit' "$TLOG"; then
      kill "$TPID" 2>/dev/null; drop_pid tunnel; return 2
    fi
    kill -0 "$TPID" 2>/dev/null || break
    sleep 1
  done
  if [ -z "$u" ]; then
    kill "$TPID" 2>/dev/null; drop_pid tunnel
    grep -qiE '429|too many requests|rate.?limit' "$TLOG" && return 2
    return 1
  fi
  URL="$u"; echo "$u" > "$URLFILE"; return 0
}

# 公网地址真能打开吗（隧道刚建好要几秒才通，所以多试几次）
url_healthy() {
  local u="$1" c
  for _ in 1 2 3 4 5 6; do
    c="$(curl -s -m 20 -o /dev/null -w '%{http_code}' -H 'User-Agent: fida-share' "$u/index.html")"
    case "$c" in 200) return 0 ;; esac
    sleep 5
  done
  return 1
}

open_tunnel() {
  if [ "${FIDA_SKIP_TUNNEL:-0}" = 1 ]; then
    warn "FIDA_SKIP_TUNNEL=1：跳过隧道，只有本地 http://127.0.0.1:$PORT/"
    URL=""; echo "local:http://127.0.0.1:$PORT/" > "$URLFILE"; return 0
  fi
  local wait_s
  # 1) cloudflared，遇到 429 退避重试（trycloudflare 对同一个 IP 限流，等一会儿就好）
  wait_s=0
  for try in 1 2 3 4; do
    [ "$wait_s" -gt 0 ] && { warn "trycloudflare 限流(429)，等 ${wait_s}s 再试（第 $try 次）"; sleep "$wait_s"; }
    step "开隧道：cloudflared quick tunnel（第 $try 次）"
    start_tunnel cloudflared; rc=$?
    [ $rc -eq 0 ] && { ok "cloudflared: $URL"; return 0; }
    [ $rc -eq 2 ] || { warn "cloudflared 没起来：$(tail -2 "$TLOG" | tr '\n' ' ')"; break; }
    wait_s=$(( wait_s == 0 ? BACKOFF : wait_s * 3 ))
    [ "$wait_s" -gt 120 ] && wait_s=120             # 30s → 90s → 120s
  done
  # 2) localhost.run
  step "换一家：localhost.run"
  start_tunnel localhostrun && { ok "localhost.run: $URL"; return 0; }
  warn "localhost.run 不行：$(tail -2 "$TLOG" | tr '\n' ' ')"
  # 3) pinggy
  step "换一家：pinggy"
  start_tunnel pinggy && { ok "pinggy: $URL"; return 0; }
  warn "pinggy 不行：$(tail -2 "$TLOG" | tr '\n' ' ')"
  return 1
}

if open_tunnel; then
  if [ -n "$URL" ]; then
    if url_healthy "$URL"; then ok "公网自检通过（index.html 200）"; else warn "链接建好了但自检没过，可能还在生效中，先试试浏览器打开"; fi
    banner "$URL"
  fi
else
  bad "三家隧道都没通。本地还在跑：http://127.0.0.1:$PORT/"
  say "看日志：tail -30 $TLOG"
  say "也可以直接走第 2 级：Cloudflare Pages 拖文件夹上传（见 PUBLISH_slimshi.md）"
fi

# ---------------------------------------------------------------- 4. 看着它，掉了就重开
step "看守中（Ctrl+C 退出并清理）。日志：$TLOG"
fails=0
while true; do
  sleep 15
  # 本地服务挂了 → 整件事没意义，拉起来
  if ! alive "$(pid_of server)" "$SERVER_KEY"; then
    warn "本地服务掉了，重开"
    start_server
  fi
  [ "${FIDA_SKIP_TUNNEL:-0}" = 1 ] && continue
  down=0
  if ! kill -0 "${TPID:-0}" 2>/dev/null; then down=1
  elif [ -n "$URL" ]; then
    c="$(curl -s -m 20 -o /dev/null -w '%{http_code}' "$URL/index.html")"
    if [ "$c" = 200 ]; then fails=0; else fails=$((fails + 1)); [ "$fails" -ge 3 ] && down=1; fi
  fi
  if [ "$down" = 1 ]; then
    if [ -n "$URL" ]; then warn "隧道掉了，重开一条（链接会变）"; else warn "还连不上隧道，再试一次"; fi
    kill_role tunnel; fails=0; URL=""; rm -f "$URLFILE"
    if open_tunnel && [ -n "$URL" ]; then banner "$URL"; else sleep 45; fi
  fi
done
