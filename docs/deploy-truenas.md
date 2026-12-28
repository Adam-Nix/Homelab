# Running it on TrueNAS behind a Cloudflare tunnel

How a new version reaches the server:

1. The change is on `master` and every check has passed.
2. Someone presses **Actions → Release image → Run workflow** on GitHub. It refuses a commit whose checks have not all passed, builds the image, starts it once to see that it works, and stores it as `ghcr.io/adam-nix/homelab`. The image is as private as the repository.
3. The server fetches the new image by itself. Nothing connects in to the server, no port is opened, and GitHub holds no password for it.

## Which way to run it

- **As a TrueNAS app**, if you only want the website. You paste one file into the TrueNAS page yourself, so no agent needs any access to the server.
- **In a virtual machine**, if an agent or other people should be able to work on it. They then get that machine and not your storage.

It is small either way. There are three containers: the site, the service that saves things, and a PostgreSQL database. Together they are allowed 1.5 GB of memory and need far less when few people use them. The image is for ordinary Intel and AMD processors, not for a Raspberry Pi.

## As a TrueNAS app

For TrueNAS 24.10 or newer. The checks on GitHub start this same file, sign somebody in, restart it, and move it to a new database from a backup. The steps have been followed once on a real server, behind a Cloudflare tunnel. Menus move, so a name may differ.

### Install it

1. Run **Release image** on GitHub once, and make the GitHub token described under [What only you can do](#what-only-you-can-do).
2. In TrueNAS: **Apps → Installed → Configuration → Sign-in to a Docker registry → Add Registry**. Choose Other Registry, with the address `https://ghcr.io`, your GitHub user name, and the token as the password.
3. **Datasets → Add Dataset**. Call it `homelab-db` and leave the rest as it is. Everything people save goes in there. Don't share it, and don't put anything else in it.
4. **Apps → Discover → ⋮ → Install via YAML**. Call it `homelab` and paste in [`deploy/truenas-app.yaml`](../deploy/truenas-app.yaml).
5. Change the lines marked `CHANGE` before you save:
   - `SITE_ORIGIN`: exactly what you will type to open the site, such as `http://192.168.1.20:30300`. If it is wrong, nobody can sign in, and the log of `service` says which address to put there.
   - The password, in **both** places. Use a long one of letters and digits.
   - `/mnt/tank/homelab-db`: the path of the dataset from step 3. Keep it on **one line** with what follows: `- /mnt/tank/homelab-db:/var/lib/postgresql/data`. Split over two lines, the app still starts, but the database is outside the dataset and every save of the app begins an empty one.
6. Press Save. The first start takes a minute or two. Then open the address.
7. Check that the database is in the dataset, before anybody makes an account. In **System → Shell**, with your own path:

   ```bash
   sudo ls /mnt/tank/homelab-db
   ```

   It must list files such as `PG_VERSION`. If it is empty, look at the line under `volumes` again.

TrueNAS sorts the file and drops its comments when you save. Only the spaces at the start of each line matter: `db`, `service`, `web` and `tunnel` have two. If one line is off, it is quicker to paste the whole file again than to look for it.

### Make your account

Without a mail server the site can't send sign-in links, so you make them.

1. On the site, choose **Sign up** and fill in the form with your e-mail address.
2. In TrueNAS: **Apps → homelab → Workloads → service → Shell**. Type this with your own address:

   ```bash
   node build/service/admin.js link you@example.com
   ```

3. Open the link it prints. It works once, for fifteen minutes, and signs in whoever opens it.
4. To be the one who handles reports, type this with your own handle:

   ```bash
   node build/service/admin.js moderator yourhandle
   ```

Do the same to sign in again later or to let a friend in. You stay signed in for 30 days. To have links sent by e-mail instead, fill in `SMTP_URL` and `MAIL_FROM`.

### Good to know

- **Only for your home network.** Don't forward that port on your router. Installing it as an app, working offline and passkeys need HTTPS, so they are off at that address. Everything else works.
- **To update it**, run **Release image** again, then stop and start the app in TrueNAS. What people saved stays. If it still shows the old version, edit the app and put the release's full commit number in place of `latest`, in both places.

### Open it from outside your home

1. In Cloudflare, make the Access application for the address first, and let only the people you name in.
2. **Networking → Tunnels → Create a tunnel**, or **Zero Trust → Networks → Tunnels** in an older menu. Call it `homelab`. Cloudflare shows a command with a long token at its end. Use the copy button, as the screen hides part of it, and keep only the token, from `eyJ` on, those letters included. It works like a password.
3. Give the tunnel a route, also called a published application or public hostname: your address, and `http://web:3000`.
4. In TrueNAS, edit the app. Take the `#` off the `tunnel` part at the end and paste the token in, set `SITE_ORIGIN` to the new address with `https://`, take the `#` off `TRUST_PROXY`, and remove `ports` with the line under it.
5. Save, and open the new address.

**Remove `ports`, and don't only leave it unused.** `TRUST_PROXY` tells the site to believe what the proxy says about who is visiting. With the port still open, anybody on your home network could say so too, and get round both the limits and Cloudflare's sign-in. To get the port back, undo step 4 completely.

**If something is wrong:**

- **The tunnel stays inactive.** `sudo docker logs --tail 15 ix-homelab-tunnel-1` says why. "Provided Tunnel token is not valid" means that part of the token is missing.
- **The address can't be found, only at home.** AdGuard Home, the router or a VPN remembers that it did not exist. Clear the DNS cache there, then run `ipconfig /flushdns` on the PC.
- **Cloudflare's code never arrives.** It says that a code was sent even to an address that is not on your list, so look for a typing mistake in the policy and in what you typed.

### Let people sign in with Google

Cloudflare's codes can be slow to arrive. A Google button needs none, and your Access policy still decides who gets in.

1. In Google Cloud, open **Google Auth Platform → Clients → Create client → Web application**. With `yourteam` as in the address of Cloudflare's sign-in page, the origin is `https://yourteam.cloudflareaccess.com` and the redirect address is `https://yourteam.cloudflareaccess.com/cdn-cgi/access/callback`.
2. Under **Audience**, publish the app, or only its test users can sign in.
3. In Cloudflare: **Zero Trust → Integrations → Identity providers → Add new → Google**. Paste in the ID and the secret, and press **Test**.

### Back it up

Everything is in the one dataset. A snapshot of it is a good backup, because PostgreSQL starts from one as it would after a power cut. Set up a daily one under **Data Protection → Periodic Snapshot Tasks**, kept for no more than 30 days: the site's privacy page promises that deleted things are gone from backups by then. A snapshot is on the same disks, so copy them to another machine as well.

Don't change `postgres:17` to a newer number by itself. A new major version can't read the old files.

## In a virtual machine

In a small Linux virtual machine on the TrueNAS server, not on TrueNAS itself. The site needs no TrueNAS setting, so neither it nor the agent that sets it up needs an account there. If something goes wrong, the damage stays in a machine you can delete.

- Make the machine yourself in TrueNAS: Debian or Ubuntu Server, 2 processors, 4 GB of memory, 20 GB of disk. Take a snapshot of it once it works.
- Give it no TrueNAS password, API key or shared folder. The machine can still reach your home network, so if your router allows it, block it from the TrueNAS address.
- Run the agent inside it as an ordinary user with `sudo`. In there it can do what it likes, and could read the two tokens below, which is why each can do only one thing.

## Before you open it to the internet

Keep it behind Cloudflare Access until you have read [the list in the service's guide](backend-handoff.md#before-opening-it-to-people). Until then only the people you name can reach it.

If you ever set `API_MODE: mock`, for a demonstration, that is practice mode: the people are made up, changes are lost on a restart, and **anyone who can open the site can sign in as any sample person, the moderator included**.

## What only you can do

- Make a GitHub token that can do nothing but read packages: GitHub → Settings → Developer settings → Personal access tokens → Tokens (classic) → tick only `read:packages`.
- Choose the address, on a domain that is already on Cloudflare.
- Type every secret yourself: the GitHub token, the tunnel token and the database password. Don't paste them into a chat.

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
3. A file .env beside it, readable by root only (chmod 600), with three lines:
     SITE_ORIGIN=<the address above, with no slash at the end>
     TUNNEL_TOKEN=<I will type this in myself>
     DB_PASSWORD=<a long random one: write the output of `openssl rand -hex 32` into the file
       without showing it>
4. A Cloudflare tunnel called homelab, made in the Cloudflare dashboard under Zero Trust >
   Networks > Tunnels. Guide me through it. Its public hostname is the address above, and
   its service is http://web:3000.
5. BEFORE the tunnel is started: a Cloudflare Access application for the whole address,
   allowing only the e-mail addresses above. The site is not ready for strangers, so it must
   never be reachable without this.
6. Signing in to ghcr.io in this machine, as the user that runs the update job. The user name
   is Adam-Nix and the password is a GitHub token with only read:packages, which I type.
7. Start it: docker compose pull, then docker compose up -d --wait
8. A systemd timer in this machine, every five minutes, that fetches a newer version if
   there is one:
     cd /opt/homelab && docker compose pull --quiet web service && docker compose up -d --wait web service
   It must do nothing when nothing is new. Do not use an auto-update container,
   and do not update the database this way.
9. A second timer, every night, that saves the database with
     docker compose exec -T db pg_dump -U homelab homelab | gzip
   into /opt/homelab/backups, readable by root only, and deletes copies older than 30 days.

Then check, and show me the result of each
- docker compose ps shows four containers running, and web, service and db as healthy.
- From outside my network and signed out, the address shows the Cloudflare sign-in page and
  not the site.
- After signing in, the front page, /@ada and /explore open over https.
- No container has a published port: docker compose ps shows none.
- After a restart of this machine, all of them come back by themselves.
- A backup made now can be read back into a new, empty database, which you then remove.

Last, write a short note in the folder: how to stop it, how to start it, how to read its
logs, how to make a sign-in link (docker compose exec service node build/service/admin.js
link <address>), and how to go back to an earlier version (put its full commit number in
place of "latest" in both image lines, then run docker compose up -d).

compose.yaml:

# Runs a released image behind a Cloudflare tunnel. See docs/deploy-truenas.md.
name: homelab

services:
  web:
    image: ghcr.io/adam-nix/homelab:latest
    restart: unless-stopped
    environment:
      API_MODE: real
      API_ORIGIN: http://service:4000
      SITE_ORIGIN: ${SITE_ORIGIN:?Set it in .env, for example https://homelab.example.com}
      # The tunnel is the one proxy in front.
      TRUST_PROXY: '1'
    depends_on:
      service:
        condition: service_healthy
    read_only: true
    cap_drop: [ALL]
    security_opt: ['no-new-privileges:true']
    mem_limit: 512m
    networks: [inside]
    # No ports: only the tunnel can reach it.

  # Accounts, homelabs and everything else that is saved. Only `web` talks to it.
  service:
    image: ghcr.io/adam-nix/homelab:latest
    command: ['node', 'build/service/index.js']
    restart: unless-stopped
    environment:
      PORT: '4000'
      SITE_ORIGIN: ${SITE_ORIGIN:?Set it in .env, for example https://homelab.example.com}
      PGHOST: db
      PGUSER: homelab
      PGDATABASE: homelab
      PGPASSWORD: ${DB_PASSWORD:?Set it in .env}
      # When the weekly e-mail goes out follows this clock.
      TZ: Europe/Dublin
      # Without these two in .env, sign-in links are made by hand. See the guide.
      SMTP_URL: ${SMTP_URL:-}
      MAIL_FROM: ${MAIL_FROM:-}
    depends_on:
      db:
        condition: service_healthy
    read_only: true
    cap_drop: [ALL]
    security_opt: ['no-new-privileges:true']
    mem_limit: 512m
    networks: [inside, outside]

  db:
    image: postgres:17-alpine
    restart: unless-stopped
    environment:
      POSTGRES_USER: homelab
      POSTGRES_DB: homelab
      POSTGRES_PASSWORD: ${DB_PASSWORD:?Set it in .env}
    volumes:
      - database:/var/lib/postgresql/data
    healthcheck:
      test: ['CMD-SHELL', 'pg_isready -h 127.0.0.1 -U homelab']
      interval: 10s
      timeout: 5s
      retries: 12
    # PostgreSQL needs longer than most to finish writing.
    stop_grace_period: 1m
    security_opt: ['no-new-privileges:true']
    mem_limit: 512m
    networks: [inside]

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
    networks: [inside, outside]

volumes:
  database:

networks:
  # Has no way out, so the database can reach nothing and nothing can reach it.
  inside:
    internal: true
  outside:
```

## Going back

Every release is also stored under its commit number. In the machine, change `latest` in `compose.yaml` to that number in both places and run `docker compose up -d`. The update job then stays on that version until you change it back.

An older version may not understand a database that a newer one has changed. If it won't start, go back to the backup from before the update as well.
