#!/data/data/com.termux/files/usr/bin/bash
# Cài đặt & chạy server cờ tướng trên Termux (điện thoại Android)
set -e
cd "$(dirname "$0")"

if ! command -v python3 >/dev/null 2>&1; then
  echo "Cài Python trên Termux..."
  pkg update -y && pkg install -y python3
fi

IP=$(ip -4 addr show wlan0 2>/dev/null | awk '/inet /{print $2}' | cut -d/ -f1 || true)
echo "============================================"
echo " Server cờ tướng Termux"
echo " Trang web : http://${IP:-<IP_WiFi>}:8080"
echo " API       : http://${IP:-<IP_WiFi>}:8080/bestmove"
echo " Dừng server: Ctrl + C"
echo "============================================"

python3 server.py --port 8080
