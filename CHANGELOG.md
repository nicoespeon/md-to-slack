# Changelog

## [1.3.2](https://github.com/nicoespeon/md-to-slack/compare/v1.3.1...v1.3.2) (2027-01-01)


### Bug Fixes

* keep a single blank line for a &lt;br&gt; alone on its line in a list ([#136](https://github.com/nicoespeon/md-to-slack/issues/136)) ([41c6731](https://github.com/nicoespeon/md-to-slack/commit/41c6731f5ac4f601afbc067c251547fb231e3667))

## [1.3.1](https://github.com/nicoespeon/md-to-slack/compare/v1.3.0...v1.3.1) (2027-01-01)


### Bug Fixes

* keep Slack mentions written in the Markdown ([#124](https://github.com/nicoespeon/md-to-slack/issues/124)) ([95c8c72](https://github.com/nicoespeon/md-to-slack/commit/95c8c7283670d83d3ec1e3c42291315627809bc4))

## [1.3.0](https://github.com/nicoespeon/md-to-slack/compare/v1.2.0...v1.3.0) (2027-01-01)


### Features

* add markdownToSlackBlocks to convert Markdown into Block Kit sections ([#92](https://github.com/nicoespeon/md-to-slack/issues/92)) ([c4388cd](https://github.com/nicoespeon/md-to-slack/commit/c4388cdec91507adfd3860a1da0b22c0ceca1009))
* render a standalone image as an image block ([#97](https://github.com/nicoespeon/md-to-slack/issues/97)) ([67c9e86](https://github.com/nicoespeon/md-to-slack/commit/67c9e86b75fd802da93dbe14d840f25a6b00e7a6))
* render a table as a table block ([#98](https://github.com/nicoespeon/md-to-slack/issues/98)) ([9fcd28d](https://github.com/nicoespeon/md-to-slack/commit/9fcd28d51c496aeb3c4a853dc23e1c75a3d5a023))
* render formatting and links in the cells of a table block ([#115](https://github.com/nicoespeon/md-to-slack/issues/115)) ([2f7e1eb](https://github.com/nicoespeon/md-to-slack/commit/2f7e1ebf5866335b3ed3265568dfaafd67b07a99))
* render the items of a bulleted list with a bullet ([#116](https://github.com/nicoespeon/md-to-slack/issues/116)) ([9754801](https://github.com/nicoespeon/md-to-slack/commit/9754801dbc110a4a82cd0717b03038183c7a38a3))
* render top-level headings and horizontal rules as header and divider blocks ([#96](https://github.com/nicoespeon/md-to-slack/issues/96)) ([3a2209d](https://github.com/nicoespeon/md-to-slack/commit/3a2209dfecabd06d2b6b73ea766251ac43b999a6))


### Bug Fixes

* decode every HTML entity written in the Markdown ([#117](https://github.com/nicoespeon/md-to-slack/issues/117)) ([0c573de](https://github.com/nicoespeon/md-to-slack/commit/0c573ded1f3bcd2e3c7cfa5d8ce273b731445ba9))
* display entities and code as written in the Markdown ([#110](https://github.com/nicoespeon/md-to-slack/issues/110)) ([03a2c92](https://github.com/nicoespeon/md-to-slack/commit/03a2c92f6107396af54a98095d8548023441fa60))
* drop the language of code blocks, which Slack displays as code ([#107](https://github.com/nicoespeon/md-to-slack/issues/107)) ([464485d](https://github.com/nicoespeon/md-to-slack/commit/464485da04308f6cc20cfa4371ce6a737e9df42c))
* escape the HTML written in the Markdown, so it can't mention anyone ([#122](https://github.com/nicoespeon/md-to-slack/issues/122)) ([27429b1](https://github.com/nicoespeon/md-to-slack/commit/27429b13c92c90628be791aa2319b474a707b543))
* handle a &lt;br&gt; like a line break everywhere ([#119](https://github.com/nicoespeon/md-to-slack/issues/119)) ([f1d5854](https://github.com/nicoespeon/md-to-slack/commit/f1d585499ee3f5eefedbaf1c7e0ed0c69cfbcbd9))
* handle inline code on two lines, & in URLs and links without URL ([#114](https://github.com/nicoespeon/md-to-slack/issues/114)) ([ff70ea7](https://github.com/nicoespeon/md-to-slack/commit/ff70ea70f68513e40cedbbd0e5076d400c91d8e3))
* handle more edge cases in headers, long sections and tables ([#112](https://github.com/nicoespeon/md-to-slack/issues/112)) ([6b1e343](https://github.com/nicoespeon/md-to-slack/commit/6b1e3433bece656b99caf8b8a27c975ee826d44d))
* keep a block on its own line when it directly follows a blockquote, a list or a code block ([#95](https://github.com/nicoespeon/md-to-slack/issues/95)) ([d99d50a](https://github.com/nicoespeon/md-to-slack/commit/d99d50a89bd1284f722f67ee041e0d2d0bb1f334))
* keep a block on its own line when it directly follows a paragraph ([#93](https://github.com/nicoespeon/md-to-slack/issues/93)) ([4e026c4](https://github.com/nicoespeon/md-to-slack/commit/4e026c4077cf0402f4b4eec702e4c8951d45904c))
* keep a hard line break instead of gluing the two lines ([#111](https://github.com/nicoespeon/md-to-slack/issues/111)) ([68e1632](https://github.com/nicoespeon/md-to-slack/commit/68e16323e80abec3fcd6e2454958083d54c71351))
* keep an HTML block of a list item on its own line ([#120](https://github.com/nicoespeon/md-to-slack/issues/120)) ([663fb87](https://github.com/nicoespeon/md-to-slack/commit/663fb87a9b488f38cc9211816255601192b99faa))
* keep every line of a blockquote in the quote ([#109](https://github.com/nicoespeon/md-to-slack/issues/109)) ([72d58f0](https://github.com/nicoespeon/md-to-slack/commit/72d58f0d51334536d112ccaf2b71086c3bbe2af5))
* keep everything that belongs to a list item aligned under its text ([#113](https://github.com/nicoespeon/md-to-slack/issues/113)) ([c83d99a](https://github.com/nicoespeon/md-to-slack/commit/c83d99aa620ff7b8043e0b6f2ab36d49159e50f2))
* only render png, jpg and gif images as image blocks ([#105](https://github.com/nicoespeon/md-to-slack/issues/105)) ([393d6c3](https://github.com/nicoespeon/md-to-slack/commit/393d6c32496b192e9e6db87644d47044bf631bd7))
* split a line over 3,000 characters between two words, never inside a link ([#121](https://github.com/nicoespeon/md-to-slack/issues/121)) ([dcbc143](https://github.com/nicoespeon/md-to-slack/commit/dcbc14349324c3a30a05bf5759db65bd18035e7a))

## [1.2.0](https://github.com/nicoespeon/md-to-slack/compare/v1.1.8...v1.2.0) (2026-11-16)


### Features

* render headings in bold ([#86](https://github.com/nicoespeon/md-to-slack/issues/86)) ([015ec3e](https://github.com/nicoespeon/md-to-slack/commit/015ec3e816d6ace693eec35584ac5b7bd80a52c8))
* render images as links instead of dropping them ([#87](https://github.com/nicoespeon/md-to-slack/issues/87)) ([dc08fc6](https://github.com/nicoespeon/md-to-slack/commit/dc08fc634112c2c4807ada78333eeaef59bda340))
* render tables as aligned text in a code block ([#88](https://github.com/nicoespeon/md-to-slack/issues/88)) ([0acf209](https://github.com/nicoespeon/md-to-slack/commit/0acf209ec55b0c9e6174090372d92e23e882c5c6))


### Bug Fixes

* keep paragraphs and code blocks of a list item on their own lines ([#89](https://github.com/nicoespeon/md-to-slack/issues/89)) ([0a2192d](https://github.com/nicoespeon/md-to-slack/commit/0a2192d5e779cd1c5a0096fe8ec6ed5e714837cc))

## [1.1.8](https://github.com/nicoespeon/md-to-slack/compare/v1.1.7...v1.1.8) (2026-11-16)


### Bug Fixes

* render nested lists on their own line regardless of indentation ([0a3826b](https://github.com/nicoespeon/md-to-slack/commit/0a3826b336128195a4b611b6188a618fd609c3dc)), closes [#82](https://github.com/nicoespeon/md-to-slack/issues/82)

## [1.1.7](https://github.com/nicoespeon/md-to-slack/compare/v1.1.6...v1.1.7) (2025-12-11)


### Bug Fixes

* **publish:** ensure GitHub has latest NPM for publish ([a5bcd4e](https://github.com/nicoespeon/md-to-slack/commit/a5bcd4ec737985ad1ea5ff92db870834d27b2b98))

## [1.1.6](https://github.com/nicoespeon/md-to-slack/compare/v1.1.5...v1.1.6) (2025-12-11)


### Bug Fixes

* **publish:** inline all steps in release-please ([41f8763](https://github.com/nicoespeon/md-to-slack/commit/41f87631f9e0de6a83263ba61bb38144d29bb955))


### Reverts

* "fix(publish): provide NODE_AUTH_TOKEN to publish step" ([ee2a113](https://github.com/nicoespeon/md-to-slack/commit/ee2a113c5111c60fb7523221bd6022ba9f176f47))

## [1.1.5](https://github.com/nicoespeon/md-to-slack/compare/v1.1.4...v1.1.5) (2025-12-11)


### Bug Fixes

* **publish:** provide NODE_AUTH_TOKEN to publish step ([6b6ec46](https://github.com/nicoespeon/md-to-slack/commit/6b6ec462c52c332c351d8d1287a8a96be94ab181))

## [1.1.4](https://github.com/nicoespeon/md-to-slack/compare/v1.1.3...v1.1.4) (2025-12-11)


### Bug Fixes

* **publish:** add registry for trusted publishing ([f63bb37](https://github.com/nicoespeon/md-to-slack/commit/f63bb37372594b56b34eca70c761bb621f84ae0b))
* **publish:** use custom PAT for release-please ([d428844](https://github.com/nicoespeon/md-to-slack/commit/d428844a61d810ffd8ea1392cfe178e6a536c3d0))

## [1.1.3](https://github.com/nicoespeon/md-to-slack/compare/v1.1.2...v1.1.3) (2025-12-11)


### Bug Fixes

* **publish:** merge publish & release workflows ([bd3061c](https://github.com/nicoespeon/md-to-slack/commit/bd3061c07af30dea997977511c7852ac5414e197))

## [1.1.2](https://github.com/nicoespeon/md-to-slack/compare/v1.1.1...v1.1.2) (2025-12-11)


### Bug Fixes

* **publish:** use npm trusted publishing ([a2165d3](https://github.com/nicoespeon/md-to-slack/commit/a2165d31a261e0a7b2f4d6c1edaf76890df52b42))

## [1.1.1](https://github.com/nicoespeon/md-to-slack/compare/v1.1.0...v1.1.1) (2025-12-11)


### Bug Fixes

* **publish:** add missing build step ([db1837c](https://github.com/nicoespeon/md-to-slack/commit/db1837c1d7712bf2011f49b952b6187f4be98b1f)), closes [#47](https://github.com/nicoespeon/md-to-slack/issues/47)

## [1.1.0](https://github.com/nicoespeon/md-to-slack/compare/v1.0.0...v1.1.0) (2025-12-09)


### Features

* convert inline formatting inside list items ([#43](https://github.com/nicoespeon/md-to-slack/issues/43)) ([e0aa1e9](https://github.com/nicoespeon/md-to-slack/commit/e0aa1e91e655a2f5b9bec7e71a8c388e82e97490))

## 1.0.0 (2025-03-07)


### Features

* initial POC ([12d4c3c](https://github.com/nicoespeon/md-to-slack/commit/12d4c3ce595ee0bf94a8c8b7190b987de17a7550))
