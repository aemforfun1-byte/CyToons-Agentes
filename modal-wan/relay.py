# relay local sem auth -> proxy do sandbox (contorna ':' no login que o python-socks rejeita)
import asyncio, os, base64, urllib.parse as up
p = up.urlsplit(os.environ["HTTPS_PROXY"])
UH, UP = p.hostname, p.port
auth = base64.b64encode(f"{up.unquote(p.username)}:{up.unquote(p.password or '')}".encode()).decode()
async def pipe(r, w):
    try:
        while (d := await r.read(65536)): w.write(d); await w.drain()
    except Exception: pass
    finally:
        try: w.close()
        except Exception: pass
async def h(cr, cw):
    head = await cr.readuntil(b"\r\n\r\n")
    first = head.split(b"\r\n")[0]
    ur, uw = await asyncio.open_connection(UH, UP)
    uw.write(first + b"\r\nHost: " + first.split()[1] + b"\r\nProxy-Authorization: Basic " + auth.encode() + b"\r\n\r\n"); await uw.drain()
    await asyncio.gather(pipe(cr, uw), pipe(ur, cw))
async def main():
    s = await asyncio.start_server(h, "127.0.0.1", 18888)
    async with s: await s.serve_forever()
asyncio.run(main())
