# Creator Text Tools

Four free, instant writing tools for bloggers, writers and YouTube creators — from the
[Everyday Smart Living Blog](https://everydaysmartliving-tips.blogspot.com). No sign-up,
page views counted with Google Analytics 4, and nothing you paste ever leaves the browser tab.

**Live site:** https://come0100-jpg.github.io/creator-text-tools/

## Tools

| Tool | Tab | What it does |
| --- | --- | --- |
| Word, Character & Reading Time Counter | `#counter` | Words, characters with and without spaces, sentences, paragraphs, longest paragraph, reading time at 200 wpm, speaking time at 130 wpm, and the five most-used meaningful words with their density. |
| YouTube & Google SEO Previewer | `#preview` | Approximate YouTube title truncation on mobile (≈40 characters) and desktop (≈70) against the 100-character limit, plus a Google result snippet with 60-character title and 160-character description meters. |
| Case Converter & Text Cleaner | `#formatter` | UPPERCASE, lowercase, Title Case and Sentence case; remove line breaks, remove duplicate lines, tidy extra spaces, remove empty lines; copy the result or move it back into the input. |
| URL Slug & Hashtag Builder | `#slug` | Headline → SEO-friendly slug (`lowercase-with-hyphens`, optional stop-word removal, length cap) and comma-separated keywords ↔ `#hashtags` in both directions, with counts and one-click copy. |

## Structure

```
index.html      single page, four tab panels (semantic sections, ARIA tabs)
style.css       editorial utility design, light + dark themes, responsive
app.js          all tool logic; no dependencies, no network calls
robots.txt      indexing allowed
sitemap.xml     one URL
```

## Behaviour worth knowing

- **Tabs** switch with the URL hash (`#counter`, `#preview`, `#formatter`, `#slug`) and
  support Arrow/Home/End keys. Links to a tool can be shared directly.
- **Theme** follows the operating system by default; the toggle stores the choice in
  `localStorage` under `ctt-theme`. That key is the only thing the site stores.
- **Copy** uses the Clipboard API with a `document.execCommand` fallback, so it also works
  over plain HTTP and in older browsers.
- Character limits and truncation points are deliberate approximations of what YouTube and
  Google show today; both change their layouts from time to time.

## Local preview

Open `index.html` in a browser — there is no build step and no server needed.

## Licence

Site code: MIT. The name, copy and design belong to Everyday Smart Living.

## Related

- [Everyday Smart Tools](https://come0100-jpg.github.io/everyday-smart-tools/) — calculators for
  electricity cost, USB-C charging time, Korea trip budgets and unit prices.
- [Everyday Smart Living Blog](https://everydaysmartliving-tips.blogspot.com) — the writing these
  tools are made for.
