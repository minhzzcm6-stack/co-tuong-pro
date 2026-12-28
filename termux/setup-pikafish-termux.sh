#!/data/data/com.termux/files/usr/bin/bash
# Tải Pikafish mới nhất từ GitHub và chạy server trên Termux.
set -e
cd "$(dirname "$0")"

echo "==> Cài gói cần thiết (python, curl, 7zip)..."
pkg update -y >/dev/null 2>&1 || true
pkg install -y python curl p7zip >/dev/null

echo "==> Lấy bản phát hành Pikafish mới nhất..."
API="https://api.github.com/repos/official-pikafish/Pikafish/releases/latest"
TAG=$(curl -sSL "$API" | python -c "import sys,json; print(json.load(sys.stdin).get('tag_name',''))")
if [ -z "$TAG" ]; then
  TAG="Pikafish-2026-09-06"
  echo "    Không đọc được API, dùng bản: $TAG"
else
  echo "    Bản mới nhất: $TAG"
fi

ASSET="https://github.com/official-pikafish/Pikafish/releases/download/${TAG}/Pikafish.${TAG#Pikafish-}.7z"
WORK="$HOME/.pikafish-server"
mkdir -p "$WORK"
ARCHIVE="$WORK/pikafish.7z"

if [ ! -f "$WORK/.tag" ] || [ "$(cat "$WORK/.tag" 2>/dev/null)" != "$TAG" ] || [ ! -f "$WORK/pikafish" ]; then
  echo "==> Tải $ASSET ..."
  curl -L --fail -o "$ARCHIVE" "$ASSET"
  echo "==> Giải nén..."
  rm -rf "$WORK/extracted"
  mkdir -p "$WORK/extracted"
  7z x -y "$ARCHIVE" -o"$WORK/extracted" >/dev/null
  BIN=$(find "$WORK/extracted" -type f \( -name '*pikafish*android*armv8*' -o -name '*pikafish*android*aarch64*' -o -name '*pikafish*linux*armv8*' \) | sort | head -n 1)
  if [ -z "$BIN" ]; then
    BIN=$(find "$WORK/extracted" -type f -name '*pikafish*' | grep -v '\.nnue' | head -n 1)
  fi
  if [ -z "$BIN" ]; then
    echo "!! Không tìm thấy binary Pikafish trong gói. Dùng engine Python tích hợp."
  else
    cp "$BIN" "$WORK/pikafish"
    chmod +x "$WORK/pikafish"
    echo "$TAG" > "$WORK/.tag"
    echo "    Đã cài binary: $(basename "$BIN")"
  fi
else
  echo "==> Đã có Pikafish $TAG, bỏ qua tải lại."
fi

# copy NNUE nếu có cạnh binary
NNUE=$(find "$WORK/extracted" -type f -name '*.nnue' 2>/dev/null | head -n 1 || true)
if [ -n "$NNUE" ] && [ -f "$NNUE" ]; then
  cp -f "$NNUE" "$HERE/" 2>/dev/null || true
  cp -f "$NNUE" "$WORK/" 2>/dev/null || true
fi

export PIKAFISH_BIN="$WORK/pikafish"
IP=$(ip -4 addr show wlan0 2>/dev/null | awk '/inet /{print $2}' | cut -d/ -f1 || true)
[ -z "$IP" ] && IP=$(ip -4 addr show 2>/dev/null | awk '/inet /{print $2}' | cut -d/ -f1 | grep -v '^127\.' | head -n 1 || true)

echo "============================================"
echo " Pikafish Server (Termux)"
echo " Engine : ${PIKAFISH_BIN}"
echo " Web    : http://${IP:-<IP_WiFi>}:8080"
echo " API    : http://${IP:-<IP_WiFi>}:8080/bestmove"
echo " Test   : curl -s http://${IP:-127.0.0.1}:8080/health"
echo " Dừng   : Ctrl + C"
echo "============================================"

exec python "$HERE/server.py" --host 0.0.0.0 --port 8080 --uci "$PIKAFISH_BIN"
