# Getting started for Block development in RRZE Elements Blocks


## Installation of required NPM packages
Use Node.js 24.15 or newer within the 24.x LTS line, matching CI. The supported Node.js ranges are recorded in `package.json` (`^22.22.2 || ^24.15.0 || >=26.0.0`) and follow the requirements of `@wordpress/scripts` and jsdom.

1. Install the locked dependencies with `npm ci`. Use `npm install` when intentionally changing dependencies, and commit both `package.json` and `package-lock.json`.
2. Sass is installed locally by `npm ci`; a global installation is not needed.

### Dependency security updates

Run `npm audit` and `composer audit --locked` when updating dependencies. The version-scoped `overrides` in `package.json` replace vulnerable transitive versions whose parent packages still require older ranges:

| Package | Parent dependency | Fixed version floor |
| --- | --- | --- |
| `js-yaml` 5.x | `markdownlint-cli` | [5.4.1](https://github.com/advisories/GHSA-r3ph-w7gj-g6xm) |
| `smol-toml` | `markdownlint-cli` | [1.8.1](https://github.com/advisories/GHSA-r4xh-jqrq-34v2) |
| `katex` | `micromark-extension-math` via `markdownlint` | [0.18.2](https://github.com/advisories/GHSA-238p-pmpm-9mq7) |
| `postcss-selector-parser` | `cssnano` 6 and its plugins | [7.1.6](https://github.com/advisories/GHSA-rj75-hqrm-r3gf) |
| `serialize-javascript` | `copy-webpack-plugin` 10 | [7.0.5](https://github.com/advisories/GHSA-qj8w-gfj5-8c6v), also fixes [RCE](https://github.com/advisories/GHSA-5c6j-r48x-rmvq) |
| `uuid` | `@wordpress/components` 30 and `sockjs` | [11.1.1](https://github.com/advisories/GHSA-w5hq-g745-h8pq) |

The UUID override keeps CommonJS support for these consumers and leaves existing UUID 14 dependencies unchanged. The YAML override leaves the unaffected 4.x branch unchanged. Remove an override once the parent dependency accepts a fixed version, then regenerate the lockfile and run the checks and production build below. Avoid `npm audit fix --force`: its proposed WordPress downgrades do not preserve the dependency compatibility described below.

As of 2026-10-09, the remaining npm finding is [GHSA-vfj7-8cjw-p6xm in `braces` 3.0.3](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm), for which no patched release is available. It is pulled in by the build and lint dependency chains; npm also reports affected parent packages for this same advisory. Keep the finding visible and reassess it when upstream releases a fix.

## JavaScript and TypeScript checks

- `npm run lint` checks source files, unminified frontend scripts, Node configuration/scripts, and type declarations. The `tests/` and `legacy-tests/` directories are excluded.
- `npm run lint:fix` applies available ESLint fixes. Review the changes before committing.
- `npm run typecheck` checks the TypeScript project without generating build files.
- `npm run test:js` runs the frontend and editor component regression tests.
- `npm run format` handles formatting separately from linting.

`eslint.config.js` uses the native WordPress recommended flat configuration, including React, Hooks, accessibility, internationalization, and TypeScript rules. The text domain is `rrze-elements-blocks`. Browser globals apply to browser files; Node globals apply to root configuration files and scripts. Build output, dependencies, minified scripts, test directories, and test reports are ignored.

Experimental WordPress APIs remain supported: `@wordpress/no-unsafe-wp-apis` reports warnings instead of errors. Historical save and migration files allow versioned identifiers such as `saveV1_0_19`; other naming checks remain active. TypeScript documentation describes a destructured props object with one `@param` tag and documents its fields in the type, avoiding dotted parameter names that TSDoc rejects.

The TypeScript lint rules do not require type information, so ESLint does not load a TypeScript project. Type checking runs separately. Keep TypeScript pinned to `5.9.3`: the current typescript-eslint release supports TypeScript `<6.1.0`, and TypeScript 7 does not expose the compiler API required by these tools. See the [typescript-eslint compatibility range](https://typescript-eslint.io/users/dependency-versions/) and [TypeScript 7 migration notes](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/). `typescript-eslint` keeps the parser and plugin versions aligned. ESLint stays on major version 9 for the React lint dependencies, while Babel stays on major version 7 for the WordPress build pipeline. React and React DOM stay together on version 18.3.1.

Keep the direct `@wordpress/blocks` dependency on major 15 and `@wordpress/components` on major 30 while using `@types/wordpress__block-editor@15.0.6`. Updating these two packages to majors 16 and 41 creates conflicting React peer dependencies inside the older declaration package. Upgrading them requires revisiting the block-editor type dependencies; do not bypass the conflict with `--force` or `--legacy-peer-deps`.

Run lint, typecheck, and the JavaScript regression tests before opening a pull request. Lint errors fail CI; warnings remain visible without blocking it. Keep historical save output unchanged when fixing lint findings, because existing blocks rely on it for validation.

## Pull request checks

`.github/workflows/lint.yml` runs for every pull request, pushes to `main` and `dev`, and manual runs. It cancels superseded runs for the same branch or pull request.

- On Node.js 24: install locked dependencies, typecheck, lint, run the JavaScript regression tests, and build production assets. The job also checks that `build/` and `assets/css/` match the committed output, including newly generated files. Run `npm run build` and commit its output when changing source files that affect these assets.
- On PHP 8.0 and 8.5: install locked Composer dependencies and run `composer test`. These unit tests use WordPress stubs and do not require a database or a running WordPress site. PHPStan also runs on PHP 8.5.
- The final `PR checks` job succeeds only when all of these jobs succeed. Configure it as a **required status check** in the GitHub rulesets or branch protection settings for `main` and `dev` after its first run. The workflow alone does not prevent merging a failing pull request; see [GitHub's required status checks documentation](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches#require-status-checks-before-merging).

Playwright and `legacy-tests/` are intentionally excluded until the browser tests are replaced. The existing Psalm workflow remains separate. This workflow validates pull requests; it does not deploy the plugin.

The PR workflow runs untrusted code on GitHub-hosted runners with read-only repository access, no configured secrets, and no persisted checkout credentials. The final `PR checks` job has no token permissions. Actions are pinned to full commit SHAs; when updating them, verify the commit in the upstream repository and update the version comment too. These pins cover the action code, not every tool downloaded at runtime. See [GitHub's workflow security guidance](https://docs.github.com/en/actions/reference/security/secure-use).

In GitHub settings, require review before merging and review workflow, dependency, and lockfile changes carefully: a pull request can change the checks it runs. Require approval for workflows from outside contributors, and keep write tokens and secrets disabled for fork pull requests. These repository settings are managed separately from the workflow files.

`.github/workflows/psalm.yml` runs a separate security scan for pull requests and pushes to `main` and `dev`, weekly, and on manual dispatch. It downloads the [Psalm 6.19.0 release](https://github.com/vimeo/psalm/releases/tag/6.19.0) and verifies a committed SHA-256 checksum before executing it on PHP 8.5. When updating Psalm, verify the release asset's digest and update both the version and checksum in the workflow. No mutable scanner container is used.

`psalm.xml` covers production PHP in `includes/`, `config/`, and the plugin entry point, targeting PHP 8.0 and using the WordPress stubs from the Composer lockfile. The scan installs dependencies with Composer plugins and scripts disabled, has only read access, and does not persist checkout credentials or share a dependency cache. Tests, browser tests, and generated assets are outside this scan.

Before scanning, `php scripts/prepare-psalm-stubs.php` creates an ignored copy of the locked WordPress stubs in `_tmp/psalm/`. It normalizes two `WP_Ability` callable annotations that crash Psalm 6.19.0, preserving their parameter and return types. The original vendor file used by PHPStan stays unchanged. Run this preparation command when running Psalm locally too; reassess the workaround when updating Psalm or the WordPress stubs.

The SARIF report is retained for seven days, including when Psalm reports findings; a failed scan remains failed. A separate job downloads only that run's report by artifact ID and uploads it to GitHub code scanning. Only this job has `security-events: write`; it does not check out the repository, install dependencies, or execute project code. All actions use full commit SHAs. The normal `pull_request` event supports code-scanning uploads for fork and Dependabot pull requests without exposing a privileged `pull_request_target` workflow. GitHub code scanning must be available and enabled for the repository; the report also remains available as a workflow artifact.

Require the `php-security` status check in branch protection as well if Psalm findings should block merging; the separate `PR checks` job does not aggregate this workflow.

For PHP development, run `composer install`, `composer test`, and `composer phpstan`. Commit `composer.lock` alongside dependency changes so local development and CI use the same versions. Composer resolves dependencies against PHP 8.0, the plugin's minimum version, even when updating them on newer PHP installations. `npm test` remains the existing PHPStan alias; use `npm run test:js` for JavaScript tests.

### Independent info cards and carousel context

`rrze-elements/info-card` can be inserted independently or inside a container.
Its saved block name, existing attributes and inner-content serialization remain
unchanged, so existing carousels do not need a content migration. An independent
card uses a `div`, defaults to Marketing, and owns its height (350–680 px) and
style. It fills its containing content area or column. Only list cards expose a
desktop width control; the saved width is preserved when moving a card between
layouts. A carousel supplies shared settings through WordPress block context:

| Context key | Meaning | Carousel attribute |
| --- | --- | --- |
| `rrze-elements/card-height` | Overrides the card's own height without changing it | `cardHeight` |
| `rrze-elements/card-container-style` | Container style classes, such as `is-style-marketing` | `className` |
| `rrze-elements/card-list-layout` | Uses `li` and list sizing; the container must supply a list | `cardListLayout` (default `true`) |

Both values of `card-list-layout` establish a container style even when Gutenberg
omits the default style class. The carousel defaults to Scientific and the content
slider to Marketing. A container providing only a height leaves the card in
control of its own style. Moving a card out restores its individual style and height.

When cards enter either container or its effective style changes, the editor
seeds empty text fields. Scientific captions combine the marketing topic and
headline with “ – ”, using a single field as-is. A scientific caption of up to
60 visible characters can supply an empty marketing headline as plain text.
Each copy keeps its source. Opening a saved post, reordering cards and clearing
a field preserve the editor's current text. Undoing the insertion or style
change also undoes its text copies.

`InfoCard::render()` accepts an optional `WP_Block` as its third parameter. Calls
without a block render an independent card. Frontend card/dialog behavior lives
in `assets/js/info-card/rrze-info-card.js`, registered as `rrze-info-card`; carousel
navigation loads separately through `rrze-carousel`. Shared card styles live in
`src/_shared/scss/base-styles/_info-card.scss` and are also imported by the card's
editor stylesheet. Historical inner CSS class names remain for compatibility.
Use `npm run minify:js` after changing frontend scripts and `npm run build` after
changing block sources or styles.

The root uses `data-card-appearance` and `--rrze-card-size`: FAU Elemental's content
filter matches `style=` and `width:` even inside longer attribute/property names,
so names such as `data-card-style` or `--desktop-card-width` are unsafe on a `div`.

Run focused regression checks with:

```sh
composer test -- --filter CarouselInfoCardRenderTest
node --test tests/js/CarouselFrontendTest.js tests/js/CarouselSerializationTest.js tests/js/EditorComponentsTest.js
```

With Composer and npm dependencies installed, run `npx playwright install firefox` once,
then `npm run test:layout`. Firefox measures the first and last carousel cards against
the scrollport and checks slider centering after navigation and resizing.
If Playwright reports `Could not find profile folder` on macOS 27, run
`CFFIXED_USER_HOME="$(mktemp -d)" npm run test:layout` to give the test browser
its own app-data directory. [Playwright issue #42768](https://github.com/microsoft/playwright/issues/42768)

The renderer tests cover card order, heading and dialog references across multiple
instances, heading validation, nesting warnings, passive/link/dialog cards,
responsive images, scientific captions and appearance settings. A link takes
precedence over saved dialog content; an empty editor paragraph creates no dialog.
Assertions target DOM relationships and selected properties rather than full HTML
snapshots or generated ID values.

The JavaScript tests exercise the real frontend script with a small DOM fixture:
navigation boundaries, independent carousels, manual scrolling, resizing, dialog
opening/focus, both close buttons, backdrop clicks and the Escape cancellation
event, plus independent dialogs without carousel markup, navigation code or GSAP.
jsdom layout, GSAP animations and native dialog methods are substituted;
these are interaction tests, not browser layout or accessibility certification.

Editor tests protect inherited height/style, independent height updates, nesting
warnings and switching between link and detail editing. A saved block fixture
passes through WordPress's real parser/serializer and the actual block save
functions to preserve block names, attributes, card order and formatted inner
content. WordPress host controls and registration services are substituted.

The PHP suite uses the existing WordPress stubs, including an explicit-attributes
wrapper stub; it does not test WordPress block-support merging or real KSES/URL
sanitization. Theme CSS, native keyboard/focus behavior and visual layout still
need browser checks when production rendering changes.

Both sets also run in the normal suites: `composer test` and `npm run test:js`.
After building, check real WordPress rendering and context propagation without
changing stored content:

```sh
wp --skip-plugins --skip-themes --url=https://your-test-site eval-file tests/wordpress/info-card.php
```

This covers independent cards, ordinary groups, both carousel styles, content
sliders (including dark groups), an unknown future container and (when installed)
FAU Elemental's actual content filter.

### Content slider

`rrze-elements/content-slider` is a second parent for `rrze-elements/info-card`.
It supplies a shared `cardHeight` (default 480 px, editor range 350–680 px) and
explicitly supplies `card-list-layout: false`. The styles `marketing` (Standard)
and `scientific` (Wissenschaftliche Abbildungen) pass the slider's `className`
through `card-container-style`. Scientific cards hide the image's title/subtitle
and display their `scientificText` caption below it. Converting between the two
container types applies the same text rules when their effective styles differ.
The card's existing background defaults to FAU blue (`#04316a`); both the background
color and `imageObjectFit` (`contain` or `cover`) remain individual card settings.
Cards keep their images, links and dialog content, and retain their original standalone height
and carousel width when moved elsewhere. The slider saves only the original
inner blocks; `ContentSlider::render()` creates the section and navigation.

The full-width stage uses Elemental's existing full-bleed margin and avoids
applying it twice inside groups. The heading stays at the normal text width.
Cards occupy 80% of the stage, capped at 960 px, with tighter gaps on small screens; the number
of visible neighbors follows the available space. Non-centered cards are scaled
to 90% and faded to 70% opacity, without changing the measured scroll positions. Styles live in
`src/_shared/scss/base-styles/_content-slider.scss` and are shared with the editor.

`rrze-content-slider` uses the existing GSAP core and ScrollToPlugin. Native
horizontal scrolling handles touch/trackpad gestures; buttons and viewport
Arrow/Home/End keys navigate between cards. There is no autoplay. Reduced motion
and missing GSAP use immediate positioning. A click on a neighboring card centers
that card first; the centered card retains its normal link/dialog action.
Keyboard focus on an original card also centers it.

The frontend adds enough inert, aria-hidden previews on both ends for the current
viewport, including wide screens and two-card sliders. Copies exclude dialogs,
IDs and ID references. After crossing an edge, scrolling is normalized to the
identical original. Original DOM order and dialog ownership never change.
One card remains centered without navigation; an empty slider renders nothing.
Without JavaScript, originals remain horizontally scrollable and navigation
buttons stay hidden. In the editor there are no copies: original cards remain
editable in document order, with three empty cards as the insertion template.

```sh
npm run minify:content-slider:js
npm run build
composer test -- --filter 'ContentSliderRenderTest|CarouselInfoCardRenderTest'
node --test tests/js/ContentSliderFrontendTest.js tests/js/CarouselSerializationTest.js tests/js/EditorComponentsTest.js
```

The frontend tests cover both loop boundaries, resize and wide-screen copies,
one/two-card cases, independent instances, reduced motion, interruption, keyboard
and focus navigation, and pointer clicks on linked neighbors before their native
focus action can open a destination. Geometry and GSAP are substituted in jsdom;
check actual centering, dark groups, neighbor scaling and responsive overflow
in the browser after style changes.

### Accordion FAQ microdata

`rrze-elements/collapsibles` has an opt-in boolean `faqSchema` (default `false`).
The toolbar's `person_raised_hand` button and the inspector toggle edit the same
attribute. The parent provides `rrze-elements/faq-schema` context to `collapse`;
each nested `collapsibles` supplies its own value, including the default `false`.

`Collapsibles::render()` emits the FAQPage scope. `Collapse::render()` emits
Question/name and acceptedAnswer/Answer/text scopes only for items with a textual
title and answer. Icons and suffixes are outside the question name. Existing
rendered answer HTML is reused without rendering blocks or shortcodes again.
The flag adds semantics, not a different accordion interaction or appearance.

For direct PHP integrations, call both renderers without a `WP_Block` and pass
`['faqSchema' => true]` in their attribute arrays. Pass `false` for individual
items that should be excluded, for example imported FAQ entries. The caller
remains responsible for rendering answer content, unique accordion IDs and
`FrontendAssets::enqueueAccordion()`. Do not add a second schema wrapper in the
integrating plugin. WordPress block instances always use their inherited context
for the item flag, so there is no separately saved child setting.

Legacy saved HTML stays on the existing pass-through path. Opening and saving it
in the editor uses the existing block deprecations to migrate to dynamic markup;
enabling FAQ is then persisted on the parent without rewriting old save functions.

Run the PHP and editor tests with `composer test` and `npm run test:js`. After
`npm run build`, additionally exercise real WordPress registration, nested context,
dynamic answers and the site's content filters (without writing stored content):

```sh
wp eval-file tests/wordpress/accordion-faq.php --url=https://your-test-site
```

### Legacy shortcode compatibility regression tests

Run `composer test:compat` to test icons before, inside and after Notice, Tabs,
Timeline and CTA shortcodes, plus icons in a rendered Collapse block. The tests
assert that phone icons keep referencing `#symbols-call` and that rendering does
not replace the registered icon callback. Control cases cover combinations that
already work, including the migrated accordion adapter.

This suite uses WordPress's original shortcode parser, hook API, formatting and
escaping functions, and the actual classes and SVG assets from the legacy
`rrze-elements` plugin. The regular unit suite uses a `do_shortcode()` stub and
cannot exercise this interaction. Environment services such as translations,
post metadata and asset enqueueing are substituted; this is not a full WordPress
or browser test. The Collapse cases begin after block rendering, before the
shortcode pass. No database, running web server or `wp-config.php` is needed.

In a normal WordPress checkout, the suite finds WordPress above this plugin and
`rrze-elements` in the neighbouring plugin directory. For a standalone checkout,
set both paths explicitly:

```sh
WP_CORE_DIR=/path/to/wordpress RRZE_ELEMENTS_DIR=/path/to/rrze-elements composer test:compat
```

Dependencies must already exist; the suite neither downloads them nor silently
skips tests when they are missing. It runs separately from `composer test` and
the current CI unit job, which does not provide these external checkouts.

To focus on the Notice migration:

```sh
composer test:compat -- --filter notice
```

The migrated families now pass these regressions. The old constructor's
registration side effect remains covered: rendering a wrapper must not replace
the new icon callback. Do not change expectations to accept Font Awesome output.

### Icon-list shortcode migration

The `icon` family registers both `icon` and `list-icons`. The latter preserves
the legacy `icon` and `color` attributes, mapping icon names to the bundled
Material Symbols. Missing icons preserve the content; unsupported names add an
error message without removing the list. Nested shortcodes run once.

The WordPress HTML Tag Processor adds a class and per-list CSS variables to each
`ul`, retaining existing attributes, content and nested lists. Ordered lists and
lists outside the shortcode keep their own markers. SVG masks and colors live on
the list itself, so rendering after `wp_head` needs no late inline stylesheet.
The default marker color follows the list text via `currentColor`.

Scoped CSS replaces the theme's `::before` bars with `1.1em` icons and resets the
matching indentation. The FAU-Elemental override covers classic lists, block
lists and lists in columns. Run `composer test:compat -- --filter IconList` for
the documented examples, colors, HTML preservation and combinations with Notice,
Tabs and Accordion; inspect the resulting marker sizes in a real browser too.

### Tabs shortcode migration

`includes/LegacyShortcodes/Tab.php` provides the `tabs` and `tab` callbacks. The
registrar enables the `tabs` family by default and replaces both legacy
callbacks together. Remove `tabs` from the
`rrze_elements_blocks_legacy_shortcode_families` filter to preserve the old
callbacks when necessary; third-party callback conflicts preserve the entire family.

The adapter translates shortcode attributes and collects child metadata for
the existing `BlockFrontend/Tabs.php` and `BlockFrontend/Tab.php` renderers. The
renderers remain responsible for markup and SpriteGenerator output. In
particular, `TabContext` holds one group's ID, heading level and navigation data;
a `try/finally` restores the context even after child rendering fails. The Icon
adapter's `getMaterialSymbol()` method shares the existing normalization and
mapping without rendering SVG or changing shortcode registrations.

Before rendering children, the adapter removes `wpautop` line-break and paragraph
remnants at tab boundaries. Otherwise those elements stay visible between hidden
panels and push later panels down. Paragraphs and line breaks inside each tab are
preserved; compatibility tests cover adjacent tabs, single newlines and blank lines.

The renderers accept an optional full `tabId` so generated shortcode IDs are not
truncated to ten characters. Existing blocks retain their ID derivation from
`blockId`/`clientId`. The child renderer accepts `headingLevel` and
`printMaterialSymbol`; navigation entries accept `suffix`. These options leave
existing block output unchanged when omitted.

The contract comes from `rrze-elements/includes/Tabs/Tabs.php`:

| Shortcode | Attribute or feature | Expected behavior |
| --- | --- | --- |
| `tabs` | `color` | Default `primary`; support `primary`, `phil`, `nat`, `med`, `rw`, `tf`; map `fau` and `zuv` to `zentral`. Unknown values use the block's default color. |
| `tabs` | `hstart` | Default `2`; controls the child panels' print headings. Accept levels 1–6 and fall back to 2 otherwise. |
| `tab` | `title` | Label in navigation and print heading; escaped as text, with a nonempty fallback when omitted. Preserve the title `0`. |
| `tab` | `icon` | Map the legacy name to a Material Symbol in both navigation and print heading. Unsupported icons preserve the tab content without a Font Awesome fallback. |
| `tab` | `suffix` | Escaped `tab-suffix` label in navigation only. The old callback computes a print suffix but never outputs it. |
| `tab` | `color`, `id`, `load`, `name` | The old callback reads these values but does not include them in its output. Preserve that behavior; they do not override group color, selection or generated anchors. |
| Both | Content and state | Preserve HTML and nested shortcodes; execute child content once; keep independent groups and restore group context after exceptions. |
| Both | Assets and accessibility | Use shared block styles and `rrze-tabs`; keep unique IDs and matching `aria-controls`/`aria-labelledby` references. |

Intentional improvements over legacy bugs are valid heading levels, safe title
and suffix output, collision-free IDs for repeated titles, and exactly the first
tab selected in each group before JavaScript initializes. The old script already
selects the first tab on load, although the old PHP marks every tab selected.
The orphan-tab fallback preserves its content; an empty group emits no tablist.

Run the focused tests with:

```sh
composer test -- --filter LegacyShortcodesTabTest
composer test -- --filter LegacyShortcodesRegistrarTest
composer test:compat -- --filter LegacyShortcodesTabCompatibilityTest
```

The unit tests invoke the actual child callback through a controlled
`do_shortcode()` substitute. Compatibility tests verify default replacement of
the old callbacks and exercise WordPress's real parser, including single-quoted
and unquoted attributes, paragraph formatting, nested content and sprite
registration. The mixed-plugin icon regression suite also exercises the new
tabs family through the default registration. PHP tests verify markup and asset requests; they do not exercise
keyboard interaction in a browser or promise nested groups of identical tags.

### CTA shortcode migration

The `cta` family is enabled by default and replaces the old `CTA` callback.
`LegacyShortcodes/CallToAction.php` maps attributes directly to the shared
`BlockFrontend/CallToAction.php` renderer. Icons use the Icon adapter's Material
Symbol mapping, without constructing the old Icon class or replacing its callbacks.

The adapter preserves titles, subtitles, optional buttons, images,
`style="small"`, and all twelve legacy faculty colors. The legacy `background`
attribute is ignored: decorative SVG backgrounds are no longer part of the design.
The frontend and editor also suppress these backgrounds in saved block markup
when the old plugin's styles are loaded alongside the new plugin. An empty
button label suppresses the button through the renderer's optional `showButton`
attribute; existing blocks retain their default behavior. Local images use their
attachment metadata and large image size; valid remote URLs also remain visible.

Search supports the standard `s` parameter, custom parameter names including
their original case, a placeholder and an additional link. Missing search URLs
use the site's home URL. A normal CTA without a valid URL renders an alert.
The FAU-Elemental search styles give text and form separate grid rows, align their
left edges, and keep the input flexible beside a fixed-size, keyboard-focusable
submit button. These search styles apply to both native and legacy CTA output.

```sh
composer test -- --filter LegacyShortcodesCallToActionTest
composer test:compat -- --filter 'CallToAction|CTA'
```

The compatibility tests cover the five documentation examples, unsafe attributes,
search options and icons around the CTA. Check responsive layout and
keyboard focus separately in the browser, since PHP tests only verify markup.

### Timeline shortcode migration

The default `timeline` family replaces `timeline` and `timeline-item` together,
using `BlockFrontend/Timeline.php` and `BlockFrontend/TimelineItem.php`. Removing
the family through `rrze_elements_blocks_legacy_shortcode_families` preserves
both old callbacks; a third-party conflict on either tag also preserves both.

This migration intentionally adopts the new vertical block design. The old
slider options `orientation`, `speed`, `startat`, `autoplay`, `autoplaypause`,
`fixedsize`, `datewidth` and `start-end` are ignored. All entries remain in source
order, with the shared `rrze-timeline` scroll animation instead of `rrze-timelinr`.

The item `name` becomes its label and a sanitized anchor. Repeated names receive
unique suffixes, including across successive timelines. Empty names produce no
empty heading. The optional parent `hstart` follows the block's default of 3,
accepting levels 1–6; existing headings in the content remain unchanged.

`TimelineContext` keeps parent settings and the item count while children render;
`finally` restores the stack after errors. Nested shortcodes execute once.
Formatting cleanup only removes `wpautop` remnants at item boundaries, retaining
paragraphs, line breaks, images and lists inside each item. Empty groups and
orphan items preserve their content without an empty or invalid timeline list.
Timeline line/marker CSS targets timeline entries, not nested content lists.

```sh
composer test -- --filter 'LegacyShortcodesTimelineTest|LegacyShortcodesRegistrarTest'
composer test:compat -- --filter 'Timeline|timeline'
```

Compatibility tests use the real WordPress parser and cover the documentation
example, formatting, obsolete options, safe names, anchors, embedded shortcodes
and timelines inside accordions. As with Tabs, these tests do not promise nested
groups of the same shortcode tag, which WordPress's parser cannot reliably match.
The complete mixed-plugin icon regression suite, including Timeline, now passes.

### Alert shortcode migration

The default `alert` family replaces `alert` and `inner_alert` together through
`LegacyShortcodes/Alert.php`, using the shared `BlockFrontend/Alert.php` renderer.
Disabling the family or finding a third-party callback on either tag preserves
both existing callbacks.

The variations `success`, `info`, `warning`, `danger` and `example` use the block
design. `shadow`, `shadow-hover` and unknown styles fall back to a normal alert;
they retain their content and any valid custom colors. For the named variations,
custom colors are ignored. Otherwise `color` and `border_color` accept three- or
six-digit hex colors. Text contrast is calculated as in the old handler; its
unused `font` attribute remains unnecessary. Native blocks can still supply an
explicit `textColor` and `borderColor`.

Legacy `title` supplies the example label only when `style="example"`. An empty
title leaves the stylesheet's translated default label intact. Native blocks
continue to switch to the example variation when their label is set.

Content is paragraph-formatted before expanding child shortcodes. Use
`inner_alert` inside `alert`; WordPress cannot reliably match nested occurrences
of the same shortcode tag. Compatibility tests cover this nesting, icons,
notices, escaped examples, accordion/tab containers, legacy layout columns and
migrated text columns.

Alert palettes apply to their own boxes, allowing nested boxes to keep independent
colors. The FAU Elemental compatibility styles contain text columns within the
alert instead of applying page-wide negative margins, and allow the legacy
column layout to shrink on mobile. The layout shortcodes `columns`/`column`
still belong to the old plugin; `text-columns` is migrated as described below.

```sh
composer test -- --filter 'LegacyShortcodesAlertTest|LegacyShortcodesRegistrarTest'
composer test:compat -- --filter LegacyShortcodesAlertCompatibilityTest
```

### Text columns shortcode migration

The default `text-columns` family replaces the old flowing-text callback through
`LegacyShortcodes/TextColumns.php` and the shared `BlockFrontend/Columns.php`
renderer. The layout shortcodes `columns` and `column` remain separate and still
belong to the old plugin. The family filter supports opt-out, and unrelated
third-party callbacks retain ownership.

`number` sets the maximum column count (default 2); `width` sets the minimum
column width in pixels (default 240, matching the old code rather than the 200
still mentioned in the public documentation). Invalid or zero dimensions fall
back to those defaults. Negative legacy values retain their absolute-value
interpretation. CSS reduces the number of columns when space is limited.

`rule` understands the old boolean spellings (`true`, `1`, `yes`, `ja`, `on`).
`rule-color` and `border-color` remain independent; turning the divider off does
not remove an explicit outer border. Custom colors accept three- or six-digit
hex values. The default divider uses `var(--color-ContentBorders, #C3C3CB)`.
`background-color` also sets automatic black/white text contrast. The old handler
did not evaluate `font`, so contrast continues to be automatic.

The five named `style` variations (`success`, `info`, `warning`, `danger`,
`example`) use the shared Alert renderer. They override custom box colors but
keep the independently configured column divider. Unknown styles retain valid
custom colors. Native column blocks keep their palette classes and their
existing shared border/divider color unless a separate `ruleColor` is supplied.

Source text is paragraph-formatted before child shortcodes expand. Regression
tests cover formatting, escaping, single execution of child callbacks, mixed
containers and callback ownership. Same-tag nested `text-columns` groups are not
supported by WordPress's shortcode parser. The Elemental compatibility rules
keep legacy text columns inside their containing tab, alert or layout column.
The renderer emits the CSS `columns` shorthand because Elemental's content
sanitizer currently removes `width` even inside `column-width`. An optional
integration test loads that real theme filter from `FAU_ELEMENTAL_DIR` (default:
the local WordPress installation's `wp-content/themes/FAU-Elemental`).

```sh
composer test -- --filter 'LegacyShortcodesTextColumnsTest|LegacyShortcodesRegistrarTest'
composer test:compat -- --filter LegacyShortcodesTextColumnsCompatibilityTest
```

## Start the development process
### Build a release archive
Run `npm run update-version` after changing the version in `package.json`, and commit all generated changes in `build/` and `assets/css/`. Run `npm run plugin-zip` to create `rrze-elements-blocks.zip` from the production files listed in `package.json`.

The archive must include `config/`, `assets/`, `webfonts/`, and `src/_shared/icons/` as well as the PHP code, translations, and compiled blocks. The icon sources are also read by PHP at runtime. The default `wp-scripts plugin-zip` file discovery omits these directories, so preserve the explicit `files` list. Composer dependencies are for development; the plugin uses its fallback class loader when `vendor/` is absent.

Based on which part you're currently working on, you can follow these simple steps.
### Development for existing blocks via src/blocks via Webpack
If you want to extend blocks in the src folder, follow these simple steps:
1. Run `npm run start` to start the development process
2. ⚠️ If you modify any `save.js` or `save.ts` files, make sure to make use of the WordPress [Deprecation API inside the Block Editor Handbook](https://developer.wordpress.org/block-editor/reference-guides/block-api/block-deprecation/). Without use of the Depcreation API, users will see an error message, that something is wrong with their previously used block. The update to the revised block might break and remove their old content.
3. ⚠️ (Follow this step if 2 applies) Test the update to the new block version inside your test environment by refreshing a saved page with the old block. Check, if the Deprecation API worked.
4. (optional) If you setup E2E-Tests via your local development environment, run `npx playwright test`.
5. Once you are finished with the progress, update the Version-number inside package.json
6. Save your files and run `npm run update-version` to update the version number of all block.json files and the main plugin.php file at once. This automatically runs `npm run build` after the version number update.
7. Run `npm run build` (JS/TS only) or `npm run build all`(JS/TS + SASS + Tests) to bundle your changes.
8. publish your changes via a feature branch as pull-request to the dev-branch on GitHub

### Development of the global Stylesheet for the Frontend
1. Use Sass via the terminal to start the watch and build process
2. Publish your changes via a feature branch as pull-request to the dev-branch on GitHub

### Translation
1. Update the pot file `wp i18n make-pot . languages/rrze-elements-blocks.pot --slug=rrze-elements-blocks --domain=rrze-elements-blocks --exclude=node_modules,src` via WPcli. If you run into memory exhaustion, up your PHP memory limit or use the following command `php -d memory_limit=512M $(which wp) i18n make-pot . languages/rrze-elements-blocks.pot --slug=rrze-elements-blocks --domain=rrze-elements-blocks --exclude=node_modules,src`
2. Transalte the missing strings for example via LocoTranslate or poEdit
3. Bundle the translation strings and map them to the json files: `wp i18n make-json languages/ --no-purge`
4. Push your Changes to the GitHub Repository as feature branch and Start a PullRequest into the dev branch
5. Sometimes needed if you run into Memory Limits on Device: ` php -d memory_limit=512M -d max_execution_time=300 -d error_reporting=22527 $(which wp) \
    i18n make-pot . languages/rrze-elements-blocks.pot \
    --slug=rrze-elements-blocks --domain=rrze-elements-blocks --exclude=node_modules,src`

### Adding a new block?
1. Start by duplicating the blueprint folder in `src/block-blueprint`
2. Change the `block.json` file and the folder name
3. Register your new block by adding the block name inside the array on `rrze-elements-blocks.php Line 18`
4. Add your block path in the `update-version.js` file. This file automatically updates all version numbers by looking at the package.json version number.
5. Follow traditional development with `npm run start` and later `npm run build`, use the SASS watcher, if you need to compile the frontend CSS new (s. Development of the global frontend Stylesheet.)
6. Update the version number by running `npm run update-version`
7. Push your new Block as Feature Branch to the GitHub repository and create a Pull Request for the dev branch

### Test Environment?
You can use the E2E Testing framework following these guidelines:
1. Create a  `.env`-File inside the plugins base root containing these parameters:
WP_BASE_URL=http://subdomain.your-testsite.local
WP_USERNAME=EnterYourWordpressUserNameHere
WP_PASSWORD=YourPasswordForWPLogin
WP_AUTH_STORAGE=./tests/playwright/authStorage.json
WP_PLAYWRIGHT_TESTPAGE=http://subdomain.your-testsite.local/wp-admin/post.php?post=2319&action=edit (The Edit-URL to your desired test page)
2. What happens after running `npx playwright test`? WordPress E2E Testing framework is used to open your defined WordPress Development Site and Login via /wp-admin. It visits your Playwright-Testpage and follows the defined protocoll. You can extend on the playwrigt tests if needed.

## What are the next steps?
1. Your pull request gets double checked for Deprecation Issues
2. Once accepted the dev branch get's placed on the Beta Server for another Week of user testing
3. The Plugin get's pushed to the main branch
4. The New Plugin version get's bundled and installed on the main CMS
