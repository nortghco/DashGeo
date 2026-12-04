# DashGeo server

This folder holds the server for online levels. It runs on Cloudflare Workers (free plan) with a D1 database. You can set it up in the browser, with nothing to install.

## Set it up

1. **Sign in** at <https://dash.cloudflare.com>.
2. **Make the database.** Open *Storage & Databases → D1*, and create one named `dashgeo`.
3. **Make the tables.** Open the database's *Console*. Paste the lines of `schema.sql` one at a time, and run each.
4. **Make the server.** Open *Workers & Pages*, create a Worker named `dashgeo`, and deploy the example.
5. **Add the code.** Choose *Edit code*, replace everything with `worker.js`, and deploy.
6. **Connect the database.** In the Worker's *Settings → Bindings*, add a D1 database. Use the variable name `DB` and pick `dashgeo`.
7. **Add the settings.** In *Settings → Variables and Secrets*, add these three:

| Name | Type | Value |
|---|---|---|
| `IP_SALT` | **Secret** | Long random text (30 or more characters) |
| `ADMIN_TOKEN` | **Secret** | Different long random text |
| `ALLOWED_ORIGINS` | Text | Your site's address, like `https://yourname.github.io` (no slash at the end) |

8. **Connect the game.** Copy the Worker's address (it ends in `.workers.dev`) into `main/config.js`.

To try it before your site is online, add `http://localhost:8000` to `ALLOWED_ORIGINS`, separated by a comma. Then run `python -m http.server 8000` in the project folder and open <http://localhost:8000>. Remove it when you are done.

Cloudflare sometimes renames its menus, so the labels may differ a little.

## What is secret

- **Secret:** `IP_SALT` and `ADMIN_TOKEN`. They only exist inside Cloudflare. Never put them in a file here.
- **Not secret:** the Worker's address. Browsers need it, so anyone can see it.

## Owner and moderators

- **Owner:** your key is `ADMIN_TOKEN`. In the game, open **Online** and click the **lock**, then paste it.
- **Moderators:** as the owner, open **Moderators** and add a name. The game shows their key **once**. Send it to them privately. To take it back, click **Remove**.
- **What moderators can do:** rate levels (face, stars, featured), pick the Daily, Weekly and Event levels, and hide or show levels.
- **Only the owner can:** add and remove moderators, delete levels and read the activity log.

How keys are protected:

- Only a one-way fingerprint of each moderator key is stored. The real key cannot be read from the database.
- The game keeps a key in the open tab only. It is gone when the tab closes.
- After 10 wrong keys in an hour, an address is blocked for the rest of that hour.
- Every moderator action is written to the activity log.

If a key leaks, remove that moderator. If the owner key leaks, change `ADMIN_TOKEN` in Cloudflare right away.

To update a database made before moderators existed, run `migrations/001_moderation.sql` once.

## Delete any level as the owner

Run this in a terminal, with your own address, level number and token:

```
curl -X DELETE -H "Authorization: Bearer YOUR_ADMIN_TOKEN" https://dashgeo.YOURNAME.workers.dev/levels/12
```

Levels are hidden by themselves after 10 different visitors report them.

## What is stored

- The level, its name and the player name.
- A one-way fingerprint of the level's delete key.
- Scrambled visitor addresses, used to limit spam and count each visitor once. Real addresses are not saved by this code.
