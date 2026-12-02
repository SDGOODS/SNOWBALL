// 输入：次元屏手柄（Web Bluetooth 倾角流 / USB 串口备用）+ 键盘兜底
export const UUID_SVC  = '8d5e0001-3c1a-4b7e-9f10-2c6d8a55e001';
export const UUID_TILT = '8d5e0002-3c1a-4b7e-9f10-2c6d8a55e001';
export const UUID_CMD  = '8d5e0003-3c1a-4b7e-9f10-2c6d8a55e001';

const DEADZONE = 0.10;        // 归一化死区（≈4.5°），防止手抖让球自己走
const SMOOTH = 12;            // 输入平滑系数（越大越跟手）
// 晃一晃 = 冲刺：用"加速度模长"的高频突变判定（旋转不改变模长，倾斜不会误触）
const SHAKE_SPIKE = 320;     // mg，瞬时偏离超过它算一次晃动
const SHAKE_REARM = 140;     // 回落低于它才允许下一次（防一次晃连发）
const SHAKE_CD = 450;        // ms，两次冲刺的最小间隔

export class Input {
  constructor(logger) {
    this.keys = new Set();
    this.tiltX = 0;
    this.tiltY = 0;
    this.targetX = 0;
    this.targetY = 0;
    this.mode = 'none';          // none | ble | usb
    this.dashRequest = false;
    this.invertX = localStorage.getItem('snow.invX.v4') === '1';
    this.invertY = localStorage.getItem('snow.invY.v4') === '1';
    this._lastSeq = -1;
    this._lastPacketAt = 0;
    // 回中：取开始游戏那一刻的握姿为零点。存的是**重力单位向量**，不是欧拉角——
    // 设备可能平放（屏幕朝上）也可能竖握，欧拉角 pitch 在平放时会饱和到 ±90°，
    // 前后倾斜只能让 az 变一点点（用户反馈"前后没反应"就是这个）。
    this.g0 = null;                // 零点重力单位向量 [x,y,z]
    this.fAxis = null;             // 前后轴 = normalize(y × g0)，两种握姿都成立
    this._zeroCollecting = false;
    this._zeroSum = [0, 0, 0];
    this._zeroN = 0;
    this._lastDebugLog = 0;
    this._magLp = null;         // 加速度模长的低通（用来取高频突变）
    this._shakeArmed = true;
    this._lastShake = 0;
    this.onStatus = null;
    this.log = logger || (() => {});
    // 触屏（iPad / 手机）：虚拟摇杆的归一化向量，-1..1；触摸优先于键盘
    this.touchX = 0;
    this.touchY = 0;
    this.touchActive = false;

    this._onKeyDown = (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (k === ' ') this.dashRequest = this.dashRequest || 'key';
      if (k === 'c') this.startZero();
      this.keys.add(k);
    };
    this._onKeyUp = (e) => this.keys.delete(e.key.toLowerCase());
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', () => this.keys.clear());
  }

  get btConnected() { return this.mode !== 'none'; }
  get btStreaming() { return this.mode !== 'none'; }

  get bleSupported() {
    return typeof navigator !== 'undefined' && !!navigator.bluetooth;
  }

  get serialSupported() {
    return typeof navigator !== 'undefined' && !!navigator.serial;
  }

  /* ------------------------------------------------------------ 蓝牙 */
  async connect() {
    if (!this.bleSupported) {
      throw new Error('这个浏览器不支持 Web Bluetooth（请用 Chrome / Edge，且用 http://localhost 打开）');
    }
    this.log('① 请求蓝牙设备…（弹窗里选 Snowball）');
    const device = await navigator.bluetooth.requestDevice({
      filters: [{ services: [UUID_SVC] }],
      optionalServices: [UUID_SVC],
    });
    this.log(`② 已选择：${device.name || device.id}`);
    return this._connectDevice(device);
  }

  /** 复用已经授权过的设备（Chrome 会记住），不再弹选择框 */
  async reconnectKnown() {
    if (!this.bleSupported) throw new Error('这个浏览器不支持 Web Bluetooth');
    const devices = await navigator.bluetooth.getDevices();
    if (!devices.length) throw new Error('没有已授权的手柄，请点「连接谷仓次元屏」走一次选择');
    const d = devices[0];
    this.log(`复用已授权设备：${d.name || d.id}`);
    return this._connectDevice(d);
  }

  async knownDevices() {
    if (!this.bleSupported || !navigator.bluetooth.getDevices) return [];
    return navigator.bluetooth.getDevices().catch(() => []);
  }

  async _connectDevice(device) {
    device.addEventListener('gattserverdisconnected', () => {
      this.mode = 'none';
      this.targetX = 0;
      this.targetY = 0;
      this.log('✗ 蓝牙已断开');
      this._emit();
    });

    const gatt = device.gatt;
    if (!gatt) throw new Error('这个设备没有暴露 GATT 服务');

    this.log('③ 连接 GATT…（可能需要几秒）');
    let server;
    try {
      server = await gatt.connect();
    } catch (e) {
      this.log(`③ 首次连接失败：${e.name} ${e.message}，400ms 后重试…`);
      await new Promise((r) => setTimeout(r, 400));
      server = await gatt.connect();
    }
    this.log('④ GATT 已连接，取服务…');

    const service = await server.getPrimaryService(UUID_SVC);
    this.log('⑤ 服务 OK，取倾角特征…');
    const tilt = await service.getCharacteristic(UUID_TILT);
    this.log('⑥ 特征 OK，开发通知…');

    this.cmdChar = await service.getCharacteristic(UUID_CMD);
    this.mode = 'ble';
    this._emit();

    await tilt.startNotifications();
    tilt.addEventListener('characteristicvaluechanged', (ev) => {
      const dv = ev.target.value;
      if (!dv || dv.byteLength < 8) return;
      this.feedGravity(
        dv.getInt16(0, true), dv.getInt16(2, true), dv.getInt16(4, true),
        dv.getUint8(6), dv.getUint8(7));
    });
    this.log('⑦ 通知已开，等第一包…');
    this.device = device;
    return device;
  }

  /* ------------------------------------------------------------ USB 串口 */
  async connectSerial() {
    if (!this.serialSupported) {
      throw new Error('这个浏览器不支持 Web Serial（需要 Chrome / Edge）');
    }
    this.log('① 请求串口…（选 USB JTAG/serial debug unit）');
    const port = await navigator.serial.requestPort();
    await port.open({ baudRate: 115200 });
    this.log('② 串口已打开，开始读倾角行');
    this.serialPort = port;
    this.mode = 'usb';
    this._emit();

    const decoder = new TextDecoderStream();
    port.readable.pipeTo(decoder.writable).catch(() => {});
    const reader = decoder.readable.getReader();
    this._serialReader = reader;

    let buf = '';
    (async () => {
      while (this.mode === 'usb') {
        const { value, done } = await reader.read();
        if (done) break;
        buf += value;
        let idx;
        while ((idx = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, idx).trim();
          buf = buf.slice(idx + 1);
          if (line.startsWith('S ')) this._parseSerialLine(line);
        }
        if (buf.length > 2048) buf = buf.slice(-256);
      }
    })().catch((e) => {
      this.log(`✗ 串口读取结束：${e.name} ${e.message}`);
    });
    this.log('③ 等待倾角数据（屏幕正面轻点=冲刺）');
    return port;
  }

  _parseSerialLine(line) {
    // 固件格式：S <ax> <ay> <az> <flags> <seq>（mg）
    const p = line.split(/\s+/);
    if (p.length < 6) return;
    const ax = Number(p[1]);
    const ay = Number(p[2]);
    const az = Number(p[3]);
    const flags = Number(p[4]) || 0;
    const seq = Number(p[5]) || 0;
    if (!Number.isFinite(ax) || !Number.isFinite(ay) || !Number.isFinite(az)) return;
    this.feedGravity(ax, ay, az, flags, seq);
  }

  /* ------------------------------------------------------------ 共用 */
  /** 重新采集零点：保持当前握姿 0.2s 即可 */
  startZero() {
    this._zeroCollecting = true;
    this._zeroSum = [0, 0, 0];
    this._zeroN = 0;
    // 同步让设备把屏上圆点也回中（同一时刻、同一姿态）——否则球和点会差一个零点
    if (this.cmdChar) {
      this.cmdChar.writeValueWithoutResponse(new Uint8Array([0x43])).catch(() => {});
    }
    this.log('回中：保持当前姿态…');
  }

  /** 原始重力（mg）→ 两根控制轴。**姿态无关**的做法：
   *   δ = 当前重力单位向量 − 零点重力单位向量（就是"相对中立姿态歪了多少"）
   *   左右 = δ·ŷ            （设备 y 轴始终水平，平放/竖握都成立）
   *   前后 = δ·f̂，f̂ = normalize(ŷ × ĝ0)（平放时 = +x 轴上缘朝下，竖握时 = +z 面朝下）
   *  这样换握姿不用改公式，也不会像 atan2(az, plane) 那样在平放时饱和。
   */
  feedGravity(ax, ay, az, flags, seq) {
    const mag = Math.hypot(ax, ay, az);
    if (mag < 400 || mag > 3000) return;      // 不是静置重力读数（甩动/异常）
    const gx = ax / mag, gy = ay / mag, gz = az / mag;

    /* 晃一晃 = 冲刺：纯平移会让模长突变，纯倾斜不会（旋转不改变 |a|）。
     * 所以这里对模长做高通，突变足够大就当一次"晃"，和倾斜互不干扰。 */
    if (!this._zeroCollecting) {
      this._magLp = this._magLp === null ? mag
        : this._magLp + (mag - this._magLp) * 0.22;
      const dev = mag - this._magLp;
      const nowMs = performance.now();
      if (this._shakeArmed && Math.abs(dev) > SHAKE_SPIKE && nowMs - this._lastShake > SHAKE_CD) {
        this._shakeArmed = false;
        this._lastShake = nowMs;
        this.dashRequest = this.dashRequest || 'shake';
        this.log(`晃动冲刺（Δ=${Math.round(dev)}mg）`);
      }
      if (Math.abs(dev) < SHAKE_REARM) this._shakeArmed = true;
    }

    if (this._zeroCollecting) {
      this._zeroSum[0] += gx;
      this._zeroSum[1] += gy;
      this._zeroSum[2] += gz;
      this._zeroN++;
      if (this._zeroN >= 8) {                 // 40Hz 下约 0.2s
        const n = this._zeroN;
        const z = [this._zeroSum[0] / n, this._zeroSum[1] / n, this._zeroSum[2] / n];
        const zn = Math.hypot(z[0], z[1], z[2]) || 1;
        this.g0 = [z[0] / zn, z[1] / zn, z[2] / zn];
        // f̂ = ŷ × ĝ0 = (gz, 0, -gx)
        const f = [this.g0[2], 0, -this.g0[0]];
        const fn = Math.hypot(f[0], f[2]) || 1;
        this.fAxis = [f[0] / fn, 0, f[2] / fn];
        this._zeroCollecting = false;
        this.log(`回中完成：零点 g=(${this.g0.map((v) => v.toFixed(2)).join(', ')}) `
          + `前后轴=(${this.fAxis[0].toFixed(2)}, ${this.fAxis[2].toFixed(2)})`);
      }
      return;
    }
    if (!this.g0) { this.startZero(); return; }

    // 相对中立姿态的重力偏移（单位向量差，≈ sin(倾角)）
    const dx = gx - this.g0[0], dy = gy - this.g0[1], dz = gz - this.g0[2];
    // ⚠️ 取负：真机实测本板 ŷ 指向屏幕**左**侧（用户反馈"左右反了"），
    // 所以 ay 变大为左倾。别照 IMU 右手系硬推，以手感为准（2026-11-23 定案）。
    const right = -dy;
    const forward = dx * this.fAxis[0] + dz * this.fAxis[2];

    // 左右对称 ±45°（sin45≈0.707）；前后不对称：竖握时往后只剩下 ~22° 行程，
    // 用对称标度会"倒着走像爬"，所以后方按 25° 满偏（sin25≈0.42）压缩。
    let x = right / 0.7071;
    let y = forward >= 0 ? forward / 0.7071 : forward / 0.4226;
    if (this.invertX) x = -x;
    if (this.invertY) y = -y;

    x = applyDeadzone(x, DEADZONE);
    y = applyDeadzone(y, DEADZONE);
    this.targetX = clamp(x, -1, 1);
    this.targetY = clamp(y, -1, 1);
    this._lastPacketAt = performance.now();

    // 诊断：每秒打一行原始值，出问题能直接看出是哪根轴
    const now = performance.now();
    if (now - this._lastDebugLog > 1000) {
      this._lastDebugLog = now;
      this.log(`倾角 x=${this.targetX.toFixed(2)} y=${this.targetY.toFixed(2)} · `
        + `g=(${gx.toFixed(2)}, ${gy.toFixed(2)}, ${gz.toFixed(2)})`);
    }

    if (flags & 0x04) this.dashRequest = this.dashRequest || 'tap';
  }

  async calibrate() {
    if (this.cmdChar) {
      try {
        await this.cmdChar.writeValueWithoutResponse(new Uint8Array([0x43])); // 'C'
        this.log('已发送校准命令');
      } catch (e) {
        this.log(`校准失败：${e.name}`);
      }
    }
  }

  _emit() {
    if (this.onStatus) this.onStatus(this.status);
  }

  get status() {
    if (this.mode === 'ble') return { level: 'on', text: '谷仓次元屏已连接 · 蓝牙' };
    if (this.mode === 'usb') return { level: 'on', text: '谷仓次元屏已连接 · USB' };
    return { level: 'off', text: '谷仓次元屏未连接' };
  }

  get vector() {
    // 手柄优先：有数据就用倾角，否则退回键盘
    if (this.mode !== 'none' && performance.now() - this._lastPacketAt < 600) {
      return { x: this.tiltX, y: this.tiltY };
    }
    // 触屏摇杆（iPad）：手指按着就以它为准，松手立刻归零
    if (this.touchActive) return { x: this.touchX, y: this.touchY };
    let x = 0;
    let y = 0;
    if (this.keys.has('a') || this.keys.has('arrowleft')) x -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) x += 1;
    if (this.keys.has('w') || this.keys.has('arrowup')) y += 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) y -= 1;
    if (x && y) { x *= 0.7071; y *= 0.7071; }
    return { x, y };
  }

  update(dt) {
    const k = 1 - Math.exp(-SMOOTH * dt);
    this.tiltX += (this.targetX - this.tiltX) * k;
    this.tiltY += (this.targetY - this.tiltY) * k;
  }

  setInvert(axis, on) {
    if (axis === 'x') { this.invertX = on; localStorage.setItem('snow.invX.v4', on ? '1' : '0'); }
    if (axis === 'y') { this.invertY = on; localStorage.setItem('snow.invY.v4', on ? '1' : '0'); }
  }

  /** 返回 'key' | 'shake' | 'tap' | false —— 让游戏能按来源给不同力度 */
  consumeDash() {
    if (this.dashRequest) {
      const src = this.dashRequest;
      this.dashRequest = false;
      return src;
    }
    return false;
  }
}

function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

function applyDeadzone(v, dz) {
  const a = Math.abs(v);
  if (a <= dz) return 0;
  const s = Math.sign(v);
  return s * ((a - dz) / (1 - dz));
}
