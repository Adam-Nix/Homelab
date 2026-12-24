# Running it on TrueNAS behind a Cloudflare tunnel

How a new version reaches the server:

1. The change is on `master` and every check has passed.
2. Someone presses **Actions → Release image → Run workflow** on GitHub. It refuses a commit whose checks have not all passed, builds the image, starts it once to see that it works, and stores it as `ghcr.io/adam-nix/homelab`. The image is as private as the repository.
3. The server fetches the new image by itself. Nothing connects in to the server, no port is opened, and GitHub holds no password for it.

## Where it runs

In a small Linux virtual machine on the TrueNAS server, not on TrueNAS itself. The site needs no storage and no TrueNAS setting, so neither it nor the agent that sets it up needs an account there. If something goes wrong, the damage stays in a machine you can delete.

- Make the machine yourself in TrueNAS: Debian or Ubuntu Server, 2 processors, 4 GB of memory, 20 GB of disk. Take a snapshot of it once it works.
- Give it no TrueNAS password, API key or shared folder. The machine can still reach your home network, so if your router allows it, block it from the TrueNAS address.
- Run the agent inside it as an ordinary user with `sudo`. In there it can do what it likes, and could read the two tokens below, which is why each can do only one thing.

## Before you open it

This is practice mode. The people are made up, changes are lost on a restart, and **anyone who can open the site can sign in as any sample person, the moderator included**. So keep the site behind Cloudflare Access until there is a real [service](backend-handoff.md).

## What only you can do

- Make a GitHub token that can do nothing but read packages: GitHub → Settings → Developer settings → Personal access tokens → Tokens (classic) → tick only `read:packages`.
- Choose the address, on a domain that is already on Cloudflare.
- Type both secrets, the GitHub token and the tunnel token, in the machine yourself. Don't paste them into a chat.

## The prompt for the agent in the machine

Copy everything in the box. Change the first two lines first.

```text
Address for the site: https://homelab.example.com
E-mail addresses that may open it: me@example.com

Set up a website in this Linux virtual machine, in containers, behind a Cloudflare tunnel.
The machine runs on my TrueNAS server and exists only for this.

Rules
- Work only inside this machine. Do not connect to TrueNAS or to anything else on my
  network, and do not ask me for a login to them. If you think something there has to
  change, tell me what and why, and I will decide and do it myself.
- Look before you change anything. If this turns out to be the TrueNAS system itself, stop
  and say so.
- Show me your plan and wait for my yes before you create anything.
- Never ask me to paste a token into this chat, and never print, log or commit one. When
  you need one, give me the exact command or screen where I type it myself.
- Do not open or forward a port, and do not turn off a check that fails.
- Do not build the site from source here. Only run the released image.

What to set up
1. Docker Engine with its Compose plugin, from Docker's own package source, and automatic
   security updates for the system.
2. The folder /opt/homelab. In it, save the file compose.yaml below exactly as it is.
3. A file .env beside it, readable by root only (chmod 600), with two lines:
     SITE_ORIGIN=<the address above, with no slash at the end>
     TUNNEL_TOKEN=<I will type this in myself>
4. A Cloudflare tunnel called homelab, made in the Cloudflare dashboard under Zero Trust >
   Networks > Tunnels. Guide me through it. Its public hostname is the address above, and
   its service is http://web:3000.
5. BEFORE the tunnel is started: a Cloudflare Access application for the whole address,
   allowing only the e-mail addresses above. The site has practice accounts that anyone who
   can open it could use, so it must never be reachable without this.
6. Signing in to ghcr.io in this machine, as the user that runs the update job. The user name
   is Adam-Nix and the password is a GitHub token with only read:packages, which I type.
7. Start it: docker compose pull, then docker compose up -d --wait
8. A systemd timer in this machine, every five minutes, that fetches a newer version if
   there is one:
     cd /opt/homelab && docker compose pull --quiet web && docker compose up -d --wait web
   It must do nothing when nothing is new. Do not use an auto-update container.

Then check, and show me the result of each
- docker compose ps shows both containers running, and web as healthy.
- From outside my network and signed out, the address shows the Cloudflare sign-in page and
  not the site.
- After signing in, the front page, /@ada and /explore open over https.
- web has no published port: docker compose ps shows none.
- After a restart of this machine, both come back by themselves.

Last, write a short note in the folder: how to stop it, how to start it, how to read its
logs, and how to go back to an earlier version (put its full commit number in place of
"latest" in the image line, then run docker compose up -d).

compose.yaml:

# Runs a released image behind a Cloudflare tunnel. See docs/deploy-truenas.md.
name: homelab

services:
  web:
    image: ghcr.io/adam-nix/homelab:latest
    restart: unless-stopped
    environment:
      # Practice mode: sample data, kept in memory, gone after a restart.
      API_MODE: mock
      SITE_ORIGIN: ${SITE_ORIGIN:?Set it in .env, for example https://homelab.example.com}
      # The tunnel is the one proxy in front.
      TRUST_PROXY: '1'
    read_only: true
    cap_drop: [ALL]
    security_opt: ['no-new-privileges:true']
    mem_limit: 512m
    networks: [inside]
    # No ports: only the tunnel can reach it.

  tunnel:
    image: cloudflare/cloudflared:latest
    restart: unless-stopped
    command: tunnel --no-autoupdate run
    environment:
      TUNNEL_TOKEN: ${TUNNEL_TOKEN:?Set it in .env}
    read_only: true
    cap_drop: [ALL]
    security_opt: ['no-new-privileges:true']
    depends_on:
      web:
        condition: service_healthy
    networks: [inside]

networks:
  inside:
```

## Going back

Every release is also stored under its commit number. In the machine, change `latest` in `compose.yaml` to that number and run `docker compose up -d`. The update job then stays on that version until you change it back.
