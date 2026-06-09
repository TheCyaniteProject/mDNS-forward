# Local LAN Forward

Expose a local app, such as `http://localhost:3000/`, as a LAN URL like `http://mypcname.local:3030`.

## Install

```sh
npm install
```

## Run

Run the forwarder on an unprivileged port:

```sh
npm run forward -- http://localhost:3000/ 3030
```

Then open this from another device on the same LAN:

```text
http://mypcname.local:3030
```

The proxy rewrites common login-sensitive values so local development auth works through the LAN URL:

- redirects from `localhost:3000` are returned as `mypcname.local:3030`
- `localhost` cookie domains are removed so the browser can store them for the `.local` page
- `Origin` and `Referer` request headers are rewritten back to the target app URL

The script always prints a `.local` address. You can override the hostname or port with environment variables:

```sh
LAN_HOSTNAME=mypcname LAN_PORT=3030 npm run forward -- http://localhost:3000/
```

For `.local` resolution, the machine needs mDNS support, such as Avahi on Linux.