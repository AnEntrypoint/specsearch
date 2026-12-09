import sys
from driver import Driver

d = Driver()
try:
    d.goto("data:text/html,<title>smoke</title><h1>Hello from Ladybird</h1>")
    print(d.js("return document.querySelector('h1').textContent + ' | ' + document.title"))
finally:
    d.close()
