# Autumn Oak Ward: local review

This first phase adds a responsive homepage and shared navigation using local
Hugo template overrides. It uses no external fonts, libraries, or services.
Existing posts, their content and links, the bundled theme, `hugo.toml`,
`config.yml`, `build.sh`, and `wrangler.toml` are unchanged.

## Content and scope

- The homepage links to the newest non-future post tagged `Sacrament Meeting`,
  excluding the introductory `welcome` post. Its date is shown explicitly: this
  is the latest available program, not a claim that the upcoming Sunday is ready.
- The homepage shows up to four notices from the newest non-future post's
  `## Announcements` section, with the explicit source metadata date and source
  link on every card. Simple bold-led list items become plain-text cards;
  unsupported formats remain accessible through the original post. Content
  is not rewritten into inferred event dates or advertised as confirmed
  upcoming activity. Recurring details may be stale.
- Keep that heading in new weekly posts. The complete archive remains at
  `/posts/`, including future posts allowed by `buildFuture`. The homepage
  archive and `/page/2/` routes retain their original pagination collection.
- The recent-post list uses the existing post collection and pagination
  settings, including configured future posts, with original titles and no
  redundant metadata date. Some titles and front matter dates differ by one
  day (for example, September 20, 2026 has `date: 2026-09-19`). These are
  date-only source values, not a client time-zone conversion. Posts remain
  unchanged; source dates order the archive and are explicitly labeled on
  announcement cards, not inferred to be meeting or event dates.
  All individual post URLs and existing configured menu destinations are
  retained. The older homepage
  pagination routes (`/page/2/`, etc.) remain available as archive pages using
  the original post collection, including configured future posts.
- Navigation prioritizes program, announcements, and archive, stays visible
  on narrow screens, and retains existing configured menu destinations.
- Unverified visitor, service, organization, and missionary information is
  not promoted into working navigation. A compact future-only section
  preserves earlier placeholder anchors without implying live services.
  Calendar, sign-ups, identity, and editorial tools remain later work.
- Programs and announcements reflect source content, not verified current
  schedules. Confirm information before using it.

## Branch and deployment boundary

The local review branch is `autumn-oak-redesign` in
`benjanderson/fontaineclaire`, not a separate test repository. Nothing in this
review authorizes a push.

Read-only inspection found no checked-in `.github/workflows` and zero
registered GitHub Actions workflows. Recent GitHub deployment records were
older `github-pages` deployments on `master`. However, `wrangler.toml` names
the Cloudflare target `autumn-oak`, runs `./build.sh`, and serves `./public`.
It does not declare a safe branch allowlist. Cloudflare's external Git
integration, build triggers, preview URLs, and branch rules have not been
verified. A push to this branch must therefore be treated as potentially
publishing, not assumed safe from the GitHub records alone.

## Preview in VS Code

Open this folder in VS Code and use its integrated terminal. First confirm:

```sh
git branch --show-current
hugo version
```

The branch must be `autumn-oak-redesign`. If Hugo is not already installed,
stop: local build and preview validation are blocked. Do not use `build.sh`
for review; it downloads Hugo.

With an existing Hugo binary compatible with the bundled theme (at least
0.112.4), run from this folder:

```sh
HUGO_MODULE_PROXY=off GOPROXY=off GOSUMDB=off HUGO_RESOURCEDIR="$PWD/.hugo-review-resources" hugo --config hugo.toml --environment development --destination public --cacheDir "$PWD/.hugo-review-cache"
HUGO_MODULE_PROXY=off GOPROXY=off GOSUMDB=off HUGO_RESOURCEDIR="$PWD/.hugo-review-resources" hugo server --config hugo.toml --environment development --bind 127.0.0.1 --baseURL http://localhost:1313/ --port 1313 --cacheDir "$PWD/.hugo-review-cache"
```

These commands explicitly select the existing `hugo.toml` rather than the
separate example `config.yml`, disable module downloads, and keep generated
files within this folder. Run with network access disabled for offline build
validation. No configuration edits or production build scripts are needed.
Generated `public/` is already ignored; `.hugo-review-cache/` and
`.hugo-review-resources/`, if created, are local generated files, not source.

Open `http://localhost:1313/` in a browser or VS Code's **Simple Browser: Show**
command. Stop the server with Ctrl+C.

## Review checklist

- Check narrow (320px) and wide layouts, light/dark appearance, keyboard focus,
  and navigation wrapping without a collapsed-menu dependency.
- Open the latest program and its announcements, then browse older posts and
  confirm their original links and content remain accessible.
- Confirm each notice matches its source and metadata date, and that
  absent features are clearly future-only without working-looking controls.
- Verify no future-dated program is presented as current; changing content
  requires a Hugo rebuild (or the running local preview).

Hugo was initially unavailable on PATH. With explicit approval, the official
Hugo 0.150.0 universal macOS archive was subsequently downloaded, verified
against the release's SHA-256 checksum, and extracted outside the repository
without system-wide installation. Use that binary's full path in place of
`hugo` above if it is not on PATH.

The local ARM64 build succeeded. Hugo warned that raw HTML was omitted from
the existing September 14 and September 21, 2025 posts; those posts and the
renderer configuration were left unchanged. HTTP checks passed for the
homepage, latest program, archive, pagination, and stylesheet. Visual review
remains required. The review server uses loopback only, with generated output,
cache, and resources outside the repository.
