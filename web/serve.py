#!/usr/bin/env python3
"""带 no-store 的静态服务器：改完 js 直接刷新就生效，不会被 Chrome 的启发式缓存坑住。

用法：python3 serve.py [port]
"""
import http.server
import socketserver
import sys
from http.server import ThreadingHTTPServer

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8765


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        super().end_headers()

    def log_message(self, fmt, *args):
        # 只留错误，别把每次资源请求都刷到终端
        super().log_message(fmt, *args)


# ⚠️ 必须多线程：单线程 TCPServer 在浏览器并发拉多个 ES module 时会互相阻塞，
# 表现就是"页面有时白屏/菜单卡住、模块 Failed to fetch"，极难排查。
socketserver.TCPServer.allow_reuse_address = True
with ThreadingHTTPServer(('127.0.0.1', PORT), Handler) as httpd:
    print(f'serving http://127.0.0.1:{PORT} (no-store)')
    httpd.serve_forever()
