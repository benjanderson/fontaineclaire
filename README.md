# Autumn Oak Ward website

A [Hugo](https://gohugo.io) site served by a Cloudflare Worker. Posts live in `content/posts`.

## Adding a volunteer sign-up to a post

Put this on its own line, with a blank line above and below:

```
{{< signup id="temple-cleaning-2027-01" title="Temple Cleaning, January 11-15" slots="5" closes="2027-01-10" >}}
```

- `id`: a unique name, using lowercase letters, numbers and dashes. **Use a new id for each event**; the same id means the same list of people.
- `title`: what people see.
- `slots`: how many volunteers are needed.
- `closes`: the last day to sign up.

To repeat the announcement next week, copy the line unchanged. If you change the slots or date, the newest post wins.

If a value is missing or invalid, the build fails with a message, and the previous version of the site stays up.

The public only sees how many spots are filled. Leaders see names and contact details at `/admin`. Entries are deleted about 30 days after `closes`, so keep the sign-up in its post until then.

## One-time setup

Until this is done, sign-up forms say they aren't available and `/admin` is closed. The rest of the site works normally.

1. **Database.** Run:
   ```
   npm install
   npx wrangler login
   npx wrangler d1 create autumn-oak
   ```
   In `wrangler.toml`, uncomment the `[[d1_databases]]` block and paste in the id. Then create the table:
   ```
   npx wrangler d1 migrations apply autumn-oak --remote
   ```
2. **Spam protection.** In the Cloudflare dashboard, create a Turnstile widget for the site's domain. Put the site key in `wrangler.toml` as `TURNSTILE_SITE_KEY`, then save the secret key with:
   ```
   npx wrangler secret put TURNSTILE_SECRET_KEY
   ```
3. **Admin sign-in.** In Cloudflare Zero Trust, add a self-hosted Access application for the site's domain with the path `admin`, and a policy allowing the leaders' email addresses. In `wrangler.toml`, set `ACCESS_TEAM_DOMAIN` to `https://<your-team>.cloudflareaccess.com` and `ACCESS_AUD` to the application's audience (AUD) tag.
4. Commit and push `wrangler.toml`. These values are not secret; the Turnstile secret key is, so never commit it.

## Testing sign-ups on a preview site

Every branch except `master` gets its own preview site, such as `https://dev-autumn-oak.<account>.workers.dev`. Previews share a test database that is separate from the real one, and their spam check always passes.

One-time setup:

1. Run `npx wrangler d1 create autumn-oak-preview`.
2. In `wrangler.toml`, uncomment the `[[previews.d1_databases]]` block and paste in the id. Paste the same id into `wrangler.preview-migrations.toml`.
3. Create the table:
   ```
   npx wrangler d1 migrations apply PREVIEW_DB --remote --config wrangler.preview-migrations.toml
   ```
4. Commit and push.

To test, make a branch you won't merge, add a sign-up line to a post, and push it. Use made-up names and phone numbers: preview sites are public and old test entries aren't cleaned up. `/admin` stays closed on previews, so list the entries with:

```
npx wrangler d1 execute PREVIEW_DB --remote --config wrangler.preview-migrations.toml --command "SELECT * FROM signups"
```

If you add a file to `migrations/`, apply it to both databases.

## Development

`npm test` tests the Worker against a local database. `hugo server` previews posts, but sign-ups need the Worker.
