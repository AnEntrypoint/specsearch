import base64
import http.client
import json
import os
import subprocess
import time

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_ROOT = os.path.join(HERE, "dist", "squashfs-root")
ROOT = os.environ.get("LADYBIRD_ROOT") or DEFAULT_ROOT


class Driver:
    def __init__(self, port=4444):
        driver = os.path.join(ROOT, "usr", "bin", "ladybird-driver")
        if not os.path.exists(driver):
            raise FileNotFoundError(
                "ladybird-driver not found at %s. Run: node tools/ladybird/fetch.mjs, or set LADYBIRD_ROOT" % driver
            )
        self.port = port
        env = dict(os.environ, LD_LIBRARY_PATH=os.path.join(ROOT, "usr", "lib"))
        self.proc = subprocess.Popen(
            [driver, "--headless", "--port", str(port), "--listen-address", "127.0.0.1"],
            env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        for _ in range(60):
            try:
                self.req("GET", "/status")
                break
            except OSError:
                time.sleep(1)
        self.sid = self.req("POST", "/session", {"capabilities": {}})["sessionId"]

    def req(self, method, path, body=None, timeout=120):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=timeout)
        conn.request(method, path, body=json.dumps(body) if body is not None else None,
                     headers={"Content-Type": "application/json"})
        response = conn.getresponse()
        data = json.loads(response.read())
        conn.close()
        if response.status != 200:
            raise RuntimeError(str(data.get("value", data))[:300])
        return data.get("value", data)

    def goto(self, url):
        self.req("POST", "/session/%s/url" % self.sid, {"url": url})

    def js(self, script, *args):
        return self.req("POST", "/session/%s/execute/sync" % self.sid, {"script": script, "args": list(args)})

    def wait_for(self, expression, timeout=90, interval=2):
        deadline = time.time() + timeout
        while time.time() < deadline:
            try:
                if self.js("return !!(" + expression + ");"):
                    return True
            except RuntimeError:
                pass
            time.sleep(interval)
        raise TimeoutError("condition not met within %ss: %s" % (timeout, expression))

    def screenshot(self, path):
        with open(path, "wb") as f:
            f.write(base64.b64decode(self.req("GET", "/session/%s/screenshot" % self.sid)))

    def close(self):
        try:
            self.req("DELETE", "/session/%s" % self.sid)
        finally:
            self.proc.terminate()
