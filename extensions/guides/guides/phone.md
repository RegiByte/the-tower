# The phone

```json
{ "keywords": ["phone", "mobile", "ios", "android", "inbox", "remote", "away", "home screen", "tailscale"], "category": "Getting around", "order": 7 }
```

The tower has a page made for a phone, at `/r/phone/`. It has three tabs:

- **Inbox**: what waits on you and what is new since you last looked;
- **Workers**: how everyone is, and who went home, a.k.a "the archive".
- **Library**: what your workers made and kept.

Open a worker to read its Brief and type to it from the box at the foot. Open a document it showed to read it.

## Reach it with Tailscale

The tower listens only on its own machine. The setup we recommend is **Tailscale**, a private network between your own devices: the tower's machine and your phone both join it, and nothing else can reach the tower.

1. **Find the machine's name on your tailnet:**

   ```
   tailscale status --json | jq -r '.Self.DNSName'
   ```

   It looks like `<machine>.<tailnet>.ts.net.`. Drop the trailing dot.

2. **Add that name to the config's `hosts`.** The tower answers only to names it knows, and refuses any other with a 403:

   ```json
   "hosts": ["<machine>.<tailnet>.ts.net"]
   ```

   Then run `tower config check`.

3. **Serve the tower to your tailnet**, on the config's `port` (4317 unless you changed it):

   ```
   tailscale serve --bg 4317
   ```

   This gives the tower an https address only your tailnet's devices can open, and it keeps serving after a reboot. Use `serve`, never `funnel`: funnel would put your tower on the public internet.

4. **On the phone**, install Tailscale and sign in to the same tailnet. Open `https://<machine>.<tailnet>.ts.net/r/phone/` and add it to your home screen, where it opens like an app.

`tailscale serve status` shows what is served. `tailscale serve --https=443 off` stops it.

A worker can do steps 1 to 3 for you: "Serve the tower to my tailnet so I can open it on my phone."
