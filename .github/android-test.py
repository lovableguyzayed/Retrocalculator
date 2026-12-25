"""Uses the app on an Android emulator the way a person would: finds what is
written on the screen, taps it, and checks what appears. Run by build-apk.yml.

    python3 android-test.py app-debug.apk
"""
import base64
import contextlib
import json
import re
import subprocess
import sys
import time
import urllib.request
import xml.etree.ElementTree as ET

import websocket

APP = "com.retro.calculator"
failures = 0


def adb(*args, binary=False):
    out = subprocess.run(["adb", *args], capture_output=True, timeout=120).stdout
    return out if binary else out.decode("utf-8", "replace")


def screen():
    """Everything readable on the screen: (words, centre x, centre y)."""
    adb("shell", "uiautomator", "dump", "/sdcard/ui.xml")
    xml = adb("exec-out", "cat", "/sdcard/ui.xml")
    try:
        nodes = ET.fromstring(xml[xml.index("<?xml"):]).iter("node")
    except (ValueError, ET.ParseError):
        return []
    found = []
    for node in nodes:
        left, top, right, bottom = map(int, re.findall(r"-?\d+", node.get("bounds")))
        for words in (node.get("text"), node.get("content-desc")):
            if words and right > left and bottom > top:
                found.append((words, (left + right) // 2, (top + bottom) // 2))
    return found


def find(words, exact=False, seconds=20):
    end = time.time() + seconds
    while True:
        # The last one is on top.
        for text, x, y in reversed(screen()):
            if text == words or (not exact and words in text):
                return x, y
        if time.time() > end:
            return None
        time.sleep(0.5)


def tap(words, exact=False):
    place = find(words, exact)
    if place is None:
        check(f"button on the screen: {words}", False)
        return
    adb("shell", "input", "tap", str(place[0]), str(place[1]))
    time.sleep(0.6)


def check(what, ok):
    global failures
    failures += not ok
    print(("PASS " if ok else "FAIL ") + what, flush=True)
    if not ok:
        print("     on the screen:", " | ".join(text for text, _, _ in screen())[:600], flush=True)


def picture(name):
    with open(f"{name}.png", "wb") as file:
        file.write(adb("exec-out", "screencap", "-p", binary=True))
    subprocess.run(["convert", f"{name}.png", "-resize", "300x", "-quality", "60", f"{name}.jpg"], check=False)
    try:
        with open(f"{name}.jpg", "rb") as file:
            print(f"PICTURE {name} {base64.b64encode(file.read()).decode()}", flush=True)
    except FileNotFoundError:
        pass


@contextlib.contextmanager
def film(name, seconds):
    """Films the screen while something happens."""
    recorder = subprocess.Popen(["adb", "shell", "screenrecord", "--size", "360x800", "--bit-rate", "600000",
                                 "--time-limit", str(seconds), "/sdcard/film.mp4"])
    time.sleep(1.5)
    yield
    recorder.wait()
    film = base64.b64encode(adb("exec-out", "cat", "/sdcard/film.mp4", binary=True)).decode()
    for start in range(0, len(film), 30000):
        print(f"FILM {name} {film[start:start + 30000]}", flush=True)


def page(javascript):
    """The value of an expression inside the app's page (debug builds allow it)."""
    pid = adb("shell", "pidof", APP).strip()
    adb("forward", "tcp:9222", f"localabstract:webview_devtools_remote_{pid}")
    with urllib.request.urlopen("http://127.0.0.1:9222/json", timeout=20) as answer:
        address = json.load(answer)[0]["webSocketDebuggerUrl"]
    connection = websocket.create_connection(address, timeout=20, suppress_origin=True)
    connection.send(json.dumps({"id": 1, "method": "Runtime.evaluate",
                                "params": {"expression": javascript, "returnByValue": True}}))
    result = json.loads(connection.recv())
    connection.close()
    return result["result"]["result"].get("value")


def pull(selector, dx, dy):
    """Drags a part of the page with a finger."""
    x, y, scale = page(f"(() => {{ const r = document.querySelector('{selector}').getBoundingClientRect();"
                       " return [r.x + r.width / 2, r.y + r.height / 2, devicePixelRatio] })()")
    top = page_top()
    adb("shell", "input", "swipe", *(str(int(n)) for n in
        (x * scale, y * scale + top, (x + dx) * scale, (y + dy) * scale + top, 700)))
    time.sleep(0.3)


def page_top():
    # The page starts below the status bar.
    sizes = re.search(r"type=statusBars frame=\[0,0\]\[\d+,(\d+)\]", adb("shell", "dumpsys", "window"))
    return int(sizes.group(1)) if sizes else 0


def back():
    adb("shell", "input", "keyevent", "BACK")
    time.sleep(0.8)


def is_in_front():
    return APP in adb("shell", "dumpsys activity activities | grep -E 'mResumedActivity|topResumedActivity'")


def open_app():
    adb("shell", "am", "start", "-W", "-n", f"{APP}/.MainActivity")


def start_app():
    """Starts the app anew; the seconds until the calculator can be used."""
    adb("shell", "am", "force-stop", APP)
    time.sleep(1)
    begin = time.time()
    open_app()
    while time.time() - begin < 60:
        try:
            if page("!!document.querySelector('[data-answer]') && !document.querySelector('[data-opening]')"):
                return round(time.time() - begin, 1)
        except (OSError, LookupError, websocket.WebSocketException):
            pass  # the page is not there yet
        time.sleep(0.5)
    return None


def has_hung():
    """Whether Android asks to close the app."""
    return find("isn't responding", seconds=0) is not None


def hangs():
    """Android's reports of the times the app did not respond."""
    reports = adb("shell", "dumpsys", "dropbox", "--print", "data_app_anr").split("=" * 40)
    return [report for report in reports if f"Process: {APP}" in report]


def thread(report, name):
    return report.partition(f'"{name}"')[2].split("\n\n")[0]


def is_emulators_fault(report):
    # An emulator draws through a pipe to the computer it runs on, and now and then
    # gets no answer there. A phone has no such pipe.
    return "qemu_pipe" in thread(report, "Chrome_InProcGpuThread")


def has_internet():
    return adb("shell", "nc -w 4 8.8.8.8 53 </dev/null >/dev/null 2>&1; echo $?").strip() == "0"


def is_microphone_on():
    # Lists the apps that are recording at this moment.
    return "RUNNING" in adb("shell", "dumpsys appops --op RECORD_AUDIO | grep -A12 " + APP).upper()


print(adb("install", "-r", sys.argv[1]).strip())
print("Android", adb("shell", "getprop", "ro.build.version.release").strip(), "| WebView",
      re.findall(r"Current WebView package.*?: (.*)", adb("shell", "dumpsys", "webviewupdate"))[:1])
print("internet before airplane mode:", has_internet())
adb("shell", "cmd", "connectivity", "airplane-mode", "enable")
time.sleep(3)

open_app()
check("the app opens without internet, in English", find("About Bhav Calculator", seconds=60) is not None)
check("there really is no internet", not has_internet())
page("window.presses = []; document.addEventListener('backbutton', () => presses.push(Math.round(performance.now())))")
# Notes the words the robot says, and how loud the sound that leaves the app is.
page("""(() => {
  window.said = []; window.loudest = 0;
  const start = AudioBufferSourceNode.prototype.start, connect = AudioNode.prototype.connect;
  AudioBufferSourceNode.prototype.start = function (...when) { said.push(when.length); return start.apply(this, when); };
  AudioNode.prototype.connect = function (to, ...rest) {
    if (to instanceof AudioDestinationNode) {
      const meter = this.context.createAnalyser(), wave = new Float32Array(meter.fftSize);
      connect.call(this, meter);
      const timer = setInterval(() => { meter.getFloatTimeDomainData(wave); loudest = Math.max(loudest, ...wave.map(Math.abs)); }, 40);
      setTimeout(() => clearInterval(timer), 9000);
    }
    return connect.call(this, to, ...rest);
  };
})()""")
time.sleep(4)
check("the opening ends by itself", page("!document.querySelector('[data-opening]')"))
picture("1-start-english")
tap("हिंदी में बदलें")
check("the app changes to Hindi", find("भाव कैलकुलेटर के बारे में") is not None)
picture("1-start")
for key in ["4", "2", "आगे", "1", "0", "0"]:
    tap(key, exact=True)
check("₹42 a kilo, ₹100: 2.381 किलो", find("2.381 किलो") is not None)
picture("2-answer")
check("the robot said the answer by itself", page("said.length") >= 7)
find("जवाब सुनें")
time.sleep(1)
page("said = []; loudest = 0")
tap("जवाब सुनें")
time.sleep(1)
playing = re.findall(r"^.*state:started.*$", adb("shell", "dumpsys", "audio"), re.M)
picture("2-speaking")
time.sleep(4)
said, loudest = page("said.length"), page("loudest")
check(f"button: it says all 7 words, without internet (words {said}, loudness {loudest:.2f})", said == 7 and loudest > 0.05)
print("     Android's sound players at that moment:", [line.strip()[:160] for line in playing][:3])

tap("भाव कैलकुलेटर के बारे में")
tap("रोबोट की मस्ती")
check("the robot room opens", find("मेरे हाथ, पैर या सिर पकड़कर मोड़ें") is not None)
picture("3-room")
elbow = "document.querySelector('[data-joint=shoulderL]').getAttribute('transform')"
straight = page(elbow)
pull("[data-grab=handL]", -10, -120)
check(f"a finger bends the robot: {straight} -> {page(elbow)}", page(elbow) != straight)
picture("3-room-bent")
tap("सीधा करें", exact=True)
tap("नाच", exact=True)
check("it dances", find("देखिए मेरा नाच!") is not None)
picture("4-dance")
tap("रोकें", exact=True)

tap("बोलें", exact=True)
allow = "While using the app"
check("Android asks for the microphone", find(allow) is not None)
picture("5-permission")
tap(allow)
check("the robot listens", find("कुछ बोलिए") is not None or find("सुन रहा हूँ", seconds=2) is not None)
print("     microphone in use:", is_microphone_on())
print("     sound mode:", re.findall(r"(?i)^.*\bmode\b.*(?:NORMAL|COMMUNICATION).*$", adb("shell", "dumpsys", "audio"), re.M)[:4])
picture("6-listening")
adb("shell", "input", "keyevent", "HOME")
time.sleep(2)
check("microphone off after leaving the app", not is_microphone_on())
open_app()
check("back in the app, the robot rests", find("मेरे हाथ, पैर या सिर पकड़कर मोड़ें") is not None)

back()
print("     reports of one press of the back button:", page("presses.join()"))
check("back button: the room closes, the answer is still there", is_in_front() and find("2.381 किलो") is not None)

tap("भाव कैलकुलेटर के बारे में")
tap("माल पकड़ो")
with film("game", seconds=11):
    tap("शुरू करें", exact=True)
    for _ in range(3):
        pull("[data-robot]", 90, 0)
        pull("[data-robot]", -90, 0)
picture("7-game")
drawn = page("document.querySelector('[data-robot] [data-part=figure]').getAttribute('transform')")
check(f"the robot runs with its basket: {drawn}", "NaN" not in drawn)
check("the game runs to its end", find("खेल खत्म", seconds=60) is not None)
tap("हिसाब पर लौटें", exact=True)
check("after the game the answer is still there", find("2.381 किलो") is not None)

back()
check("back again: the app asks first", is_in_front() and find("बंद करने के लिए फिर से दबाएँ", seconds=2) is not None)
time.sleep(4)
back()
back()
time.sleep(1)
check("back twice: the app closes", not is_in_front())

adb("shell", "am", "force-stop", APP)
time.sleep(2)
with film("opening", seconds=16):
    open_app()
check("Hindi and the rate are still there after a restart", find("₹42 / किलो", seconds=60) is not None)
rate = find("₹42 / किलो")
one, zero, clear = (find(key, exact=True) for key in ["1", "0", "साफ़"])
with film("answer", seconds=12):
    for x, y in [rate, one, zero, zero]:
        adb("shell", "input", "tap", str(x), str(y))
    time.sleep(6)
    adb("shell", "input", "tap", *map(str, clear))

starts, hung = [], 0
for _ in range(6):
    starts.append(start_app())
    hung += has_hung()
check(f"six more starts, seconds until it can be used: {starts}, hung {hung} times", None not in starts)

# The same app on other devices: the screen of the emulator is given their size.
# Android draws everything anew then, which keeps the emulator busy for a while.
for device, size, density in [("small phone", "720x1280", 320), ("phone with a large display size", "1080x2400", 540),
                              ("tablet", "800x1280", 160), ("sharp tablet", "1600x2560", 320)]:
    adb("shell", "am", "force-stop", APP)
    adb("shell", "wm", "size", size)
    adb("shell", "wm", "density", str(density))
    time.sleep(20)
    for _ in range(4):
        seconds = start_app()
        if not has_hung():
            break
        time.sleep(10)  # until the report is written
    print(f"     {device}: started in {seconds} s", flush=True)
    tap("₹42 / किलो")
    for key in "100":
        tap(key, exact=True)
    is_right = find("2.381 किलो", seconds=5) is not None
    width, height, fits = page("""(() => {
        const box = element => element.getBoundingClientRect();
        const key = name => box([...document.querySelectorAll('button')].find(b => b.textContent === name && !b.ariaLabel));
        const robot = box(document.querySelector('[data-robot-act] [data-part=figure]'));
        const answer = box(document.querySelector('[data-answer]'));
        return [innerWidth, innerHeight, robot.top >= 0 && robot.height > 40
            && answer.bottom <= key('1').top && key('00').bottom <= innerHeight];
    })()""")
    check(f"{device}, {width}x{height}: robot, answer and keys are all on the screen", is_right and fits)
    picture("8-" + device.replace(" ", "-"))
adb("shell", "wm", "size", "reset")
adb("shell", "wm", "density", "reset")

own = [report for report in hangs() if not is_emulators_fault(report)]
check(f"the app always responds (the emulator's own drawing stalled {len(hangs()) - len(own)} times)", not own)
for report in own[:1]:
    print("\n".join("     " + line[:150] for line in report.splitlines()[:40]))
    for name in ["main", "RenderThread", "Chrome_InProcGpuThread"]:
        print("\n".join("     " + line[:150] for line in [name, *thread(report, name).splitlines()[:24]]))

crashes = adb("logcat", "-d", "-b", "crash")
check("no crash", APP not in crashes)
errors = [line for line in adb("logcat", "-d").splitlines() if "chromium" in line and "CONSOLE" in line]
print("\n".join(["Messages from the page:", *errors[-15:]]))
print(f"{failures} failed")
sys.exit(1 if failures else 0)
