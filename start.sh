#!/usr/bin/env bash
# 金陵 · 南京 3D 城市舆图 — 一键启动脚本
set -euo pipefail

cd -- "$(dirname -- "$(readlink -f -- "${BASH_SOURCE[0]}")")"

APP_NAME="金陵 · 南京 3D 城市舆图"
MODE="dev"
HOST="${HOST:-127.0.0.1}"
PORT="${PORT:-}"
NO_OPEN=0

usage() {
  cat <<'EOF'
金陵 · 南京 3D 城市舆图 — 启动脚本

用法:
  ./start.sh [选项]

选项:
  --no-open        启动后不自动打开浏览器
  --host <地址>    监听地址（默认 127.0.0.1）
  --port <端口>    监听端口（开发模式默认 5173；--prod 默认 4173）
  --prod           先构建生产版本，再启动预览服务器
  -h, --help       显示本帮助

环境变量:
  HOST / PORT      与 --host / --port 作用相同，命令行参数优先

示例:
  ./start.sh
  ./start.sh --no-open
  ./start.sh --port 5174
  ./start.sh --prod --port 4173
EOF
}

die() {
  printf '启动失败：%s\n' "$*" >&2
  exit 1
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --prod)
      MODE="prod"
      shift
      ;;
    --no-open)
      NO_OPEN=1
      shift
      ;;
    --host)
      [ "$#" -ge 2 ] || die "--host 需要一个参数"
      HOST="$2"
      shift 2
      ;;
    --host=*)
      HOST="${1#*=}"
      shift
      ;;
    --port)
      [ "$#" -ge 2 ] || die "--port 需要一个参数"
      PORT="$2"
      shift 2
      ;;
    --port=*)
      PORT="${1#*=}"
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      die "未知参数：$1（使用 --help 查看用法）"
      ;;
  esac
done

if [ -z "$PORT" ]; then
  if [ "$MODE" = "prod" ]; then PORT=4173; else PORT=5173; fi
fi
[[ "$PORT" =~ ^[0-9]+$ ]] || die "端口必须是数字：$PORT"
if [ "$PORT" -lt 1 ] || [ "$PORT" -gt 65535 ]; then
  die "端口超出范围：$PORT"
fi
[ -n "$HOST" ] || die "监听地址不能为空"

if [ "$HOST" = "0.0.0.0" ] || [ "$HOST" = "::" ]; then
  OPEN_HOST="127.0.0.1"
else
  OPEN_HOST="$HOST"
fi
URL="http://${OPEN_HOST}:${PORT}/"

if ! command -v node >/dev/null 2>&1; then
  die "未找到 Node.js，请先安装 Node.js ≥ 20"
fi

if [ ! -x node_modules/.bin/vite ]; then
  if ! command -v npm >/dev/null 2>&1; then
    die "缺少依赖且未找到 npm，无法自动安装"
  fi
  echo "首次启动：正在安装项目依赖…"
  npm install
fi

open_browser() {
  [ "$NO_OPEN" -eq 1 ] && return 0
  [ -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ] || return 0
  command -v xdg-open >/dev/null 2>&1 || return 0
  if command -v curl >/dev/null 2>&1; then
    (
      i=0
      while [ "$i" -lt 80 ]; do
        if curl -fsS --max-time 1 "$URL" >/dev/null 2>&1; then
          xdg-open "$URL" >/dev/null 2>&1 || true
          exit 0
        fi
        sleep 0.25
        i=$((i + 1))
      done
    ) &
  else
    xdg-open "$URL" >/dev/null 2>&1 || true
  fi
}

if command -v curl >/dev/null 2>&1 && curl -fsS --max-time 1 "$URL" >/dev/null 2>&1; then
  echo "${APP_NAME} 已在运行：${URL}"
  open_browser
  exit 0
fi

if [ "$MODE" = "prod" ]; then
  echo "${APP_NAME}：正在构建生产版本…"
  npm run build
  echo "${APP_NAME} 正在启动生产预览：${URL}"
  open_browser
  exec ./node_modules/.bin/vite preview --host "$HOST" --port "$PORT"
fi

echo "${APP_NAME} 正在启动：${URL}"
echo "按 Ctrl+C 停止服务"
open_browser
exec ./node_modules/.bin/vite --host "$HOST" --port "$PORT"
