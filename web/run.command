#!/bin/bash
# 双击运行：起一个本地静态服务器并打开游戏（Web Bluetooth 只在 localhost/https 下可用）
cd "$(dirname "$0")" || exit 1
PORT=8765

# 端口被占就先清掉同端口的旧服务（只杀 python -m http.server）
lsof -ti tcp:$PORT | xargs -r kill 2>/dev/null
sleep 0.3

echo "Snowball · 本地服务 http://localhost:$PORT"
python3 serve.py $PORT >/tmp/snowball_server.log 2>&1 &
SERVER_PID=$!
sleep 1

open -a "Google Chrome" "http://localhost:$PORT"
echo "已打开 Chrome。关掉这个窗口不会停服务；要停就 kill $SERVER_PID"
wait $SERVER_PID
