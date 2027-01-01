import { Token, Tokens } from "marked";
import {
  cleanUrl,
  decodeEntities,
  lexMarkdown,
  renderMrkdwn,
} from "./markdownToSlack.js";

/**
 * Converts Markdown into Block Kit blocks, to pass as the `blocks` of a
 * Slack message.
 *
 * Top-level headings, tables, images and horizontal rules get a block of
 * their own. The rest is rendered as mrkdwn in `section` blocks.
 *
 * Blocks fit the limits of Slack: long text is split into several sections,
 * and a header or a table that is too big is rendered as mrkdwn instead.
 *
 * Left to you: a message can't have more than 50 blocks, and Slack rejects
 * a message when it can't download one of its images.
 *
 * @example
 * markdownToSlackBlocks("# Report\n\nSales are **up**.");
 * // => [
 * //   { type: "header", text: { type: "plain_text", text: "Report" } },
 * //   { type: "section", text: { type: "mrkdwn", text: "Sales are *up*." } },
 * // ]
 */
export function markdownToSlackBlocks(markdown: string): SlackBlock[] {
  return groupConsecutiveText(lexMarkdown(markdown)).flatMap((group) =>
    group.kind === "text" ? toSections(group.tokens) : [group.block],
  );
}

// The one place that gives a top-level token its own block, out of the text.
function toStandaloneBlock(
  token: Token,
  precedingBlocks: SlackBlock[],
): SlackBlock | undefined {
  if (isHeading(token) && token.depth <= MAX_HEADER_DEPTH) {
    return toImageBlock(token.tokens) ?? toHeader(token);
  }

  if (isTable(token)) {
    return toTableBlock(token, precedingBlocks);
  }

  if (isParagraph(token)) {
    return toImageBlock(token.tokens);
  }

  return token.type === "hr" ? { type: "divider" } : undefined;
}

function isParagraph(token: Token): token is Tokens.Paragraph {
  return token.type === "paragraph";
}

function toImageBlock(inlineTokens: Token[]): ImageBlock | undefined {
  const [image, ...otherTokens] = inlineTokens.filter(
    ({ raw }) => raw.trim() !== "",
  );
  if (!image || !isImage(image) || otherTokens.length > 0) {
    return undefined;
  }

  const url = toUrl(image.href);
  const isAcceptedBySlack =
    IMAGE_URL_DISPLAYED_BY_SLACK.test(url) &&
    url.length <= MAX_IMAGE_URL_LENGTH;
  if (!isAcceptedBySlack) {
    return undefined;
  }

  const title = image.title ? decodeEntities(image.title) : "";
  const alt = toPlainText(image.tokens).replaceAll("\n", " ");
  const altText = alt || title || "Image";

  return {
    type: "image",
    image_url: url,
    alt_text: altText.slice(0, MAX_IMAGE_ALT_TEXT_LENGTH),
  };
}

// Slack rejects the whole message when it can't display one of its images.
const IMAGE_URL_DISPLAYED_BY_SLACK =
  /^https?:\/\/[^/?#]+\/[^?#]*\.(?:png|jpe?g|gif)(?:[?#]|$)/i;
const MAX_IMAGE_URL_LENGTH = 3000;
const MAX_IMAGE_ALT_TEXT_LENGTH = 2000;

function isImage(token: Token): token is Tokens.Image {
  return token.type === "image";
}

function isHeading(token: Token): token is Tokens.Heading {
  return token.type === "heading";
}

const MAX_HEADER_DEPTH = 2;
const MAX_HEADER_TEXT_LENGTH = 150;

function toHeader(heading: Tokens.Heading): HeaderBlock | undefined {
  // A <br> at an end of the heading would leave an empty line.
  const text = toPlainText(heading.tokens).trim();
  return text.length >= 1 && text.length <= MAX_HEADER_TEXT_LENGTH
    ? { type: "header", text: { type: "plain_text", text } }
    : undefined;
}

function toPlainText(tokens: Token[]): string {
  return tokens
    .map((token) => {
      if (token.type === "br") {
        return "\n";
      }

      if ("tokens" in token && token.tokens) {
        return toPlainText(token.tokens);
      }

      const text =
        "text" in token && typeof token.text === "string" ? token.text : "";
      return isCodespan(token) ? text : decodeEntities(text);
    })
    .join("");
}

function isTable(token: Token): token is Tokens.Table {
  return token.type === "table";
}

const MAX_TABLE_ROWS = 100;
const MAX_TABLE_COLUMNS = 20;
const MAX_TABLE_TEXT_LENGTH = 10_000;

function toTableBlock(
  token: Tokens.Table,
  precedingBlocks: SlackBlock[],
): TableBlock | undefined {
  const rows = [token.header, ...token.rows].map((row) =>
    row.map((cell) => toTableCell(cell.tokens)),
  );
  const hasAlignedColumn = token.align.some((align) => align !== null);
  const table: TableBlock = hasAlignedColumn
    ? {
        type: "table",
        rows,
        column_settings: token.align.map((align) => ({
          align: align ?? "left",
        })),
      }
    : { type: "table", rows };

  // Slack caps the text of all the tables of a message, not of each table.
  const fitsInMessage =
    rows.length <= MAX_TABLE_ROWS &&
    token.align.length <= MAX_TABLE_COLUMNS &&
    countTableText([...precedingBlocks, table]) <= MAX_TABLE_TEXT_LENGTH;

  return fitsInMessage ? table : undefined;
}

function countTableText(blocks: SlackBlock[]) {
  return blocks
    .flatMap((block) => (block.type === "table" ? block.rows.flat() : []))
    .reduce((length, cell) => length + countCellText(cell), 0);
}

function countCellText(cell: TableCell) {
  return cell.type === "raw_text"
    ? cell.text.length
    : cell.elements
        .flatMap((section) => section.elements)
        .reduce((length, element) => length + countElementText(element), 0);
}

// Slack doesn't say if the address of a link counts: assume it does.
function countElementText(element: RichTextElement) {
  return element.type === "link"
    ? element.text.length + element.url.length
    : element.text.length;
}

function toTableCell(inlineTokens: Token[]): TableCell {
  const spans = mergeSameFormat(
    toSpans(inlineTokens, { style: {}, url: undefined }),
  );
  const isPlainText = spans.every(
    ({ text, style, url }) => !url && !hasStyle(style) && !text.includes("\n"),
  );

  return isPlainText
    ? toRawText(spans.map(({ text }) => text).join(""))
    : {
        type: "rich_text",
        elements: [
          { type: "rich_text_section", elements: spans.map(toRichTextElement) },
        ],
      };
}

function toRawText(text: string): RawText {
  // Slack needs at least 1 character in a cell.
  return { type: "raw_text", text: text || " " };
}

type Format = { style: RichTextStyle; url: string | undefined };

type Span = Format & { text: string };

function toSpans(tokens: Token[], format: Format): Span[] {
  const { style } = format;

  return tokens.flatMap((token) => {
    if (isLink(token) || isImage(token)) {
      return toLinkSpans(token, format);
    }

    if (isCodespan(token)) {
      return [{ ...format, text: token.text, style: { ...style, code: true } }];
    }

    if ("tokens" in token && token.tokens) {
      const tokenStyle = STYLE_OF_TOKEN.get(token.type);
      return toSpans(
        token.tokens,
        tokenStyle
          ? { ...format, style: { ...style, [tokenStyle]: true } }
          : format,
      );
    }

    if (token.type === "br") {
      return [{ ...format, text: "\n" }];
    }

    if (token.type === "html") {
      return [{ ...format, text: token.raw }];
    }

    return "text" in token && typeof token.text === "string"
      ? [{ ...format, text: decodeEntities(token.text) }]
      : [];
  });
}

function toLinkSpans(link: Tokens.Link | Tokens.Image, format: Format): Span[] {
  const url = toUrl(link.href);
  // Slack can't nest links: the outer one wins, like in mrkdwn.
  if (format.url || !url) {
    return toSpans(link.tokens, format);
  }

  if (!URL_LINKED_BY_SLACK.test(url)) {
    return [...toSpans(link.tokens, format), { ...format, text: ` (${url})` }];
  }

  const spans = toSpans(link.tokens, { ...format, url });
  return spans.length > 0 ? spans : [{ ...format, url, text: url }];
}

// Assumed: Slack could reject the message for a link it can't follow.
const URL_LINKED_BY_SLACK = /^(?:https?:\/\/|mailto:)/i;

function toUrl(href: string) {
  // marked leaves the entities of a URL as written: fine in mrkdwn, not here.
  return cleanUrl(decodeEntities(href));
}

function isLink(token: Token): token is Tokens.Link {
  return token.type === "link";
}

const STYLE_OF_TOKEN = new Map<string, keyof RichTextStyle>([
  ["strong", "bold"],
  ["em", "italic"],
  ["del", "strike"],
]);

function isCodespan(token: Token): token is Tokens.Codespan {
  return token.type === "codespan";
}

function mergeSameFormat(spans: Span[]) {
  return spans.reduce<Span[]>((merged, span) => {
    const last = merged.at(-1);
    return last && last.url === span.url && hasSameStyle(last.style, span.style)
      ? [...merged.slice(0, -1), { ...last, text: last.text + span.text }]
      : [...merged, span];
  }, []);
}

const STYLES: (keyof RichTextStyle)[] = ["bold", "italic", "strike", "code"];

function hasSameStyle(a: RichTextStyle, b: RichTextStyle) {
  return STYLES.every((name) => a[name] === b[name]);
}

function hasStyle(style: RichTextStyle) {
  return STYLES.some((name) => style[name]);
}

function toRichTextElement({ text, style, url }: Span): RichTextElement {
  const element: RichTextElement = url
    ? { type: "link", url, text }
    : { type: "text", text };
  return hasStyle(style) ? { ...element, style } : element;
}

function groupConsecutiveText(tokens: Token[]) {
  return tokens.reduce<TokenGroup[]>((groups, token) => {
    const precedingBlocks = groups.flatMap((group) =>
      group.kind === "standalone" ? [group.block] : [],
    );
    const block = toStandaloneBlock(token, precedingBlocks);
    if (block) {
      return [...groups, { kind: "standalone", block }];
    }

    const lastGroup = groups.at(-1);
    return lastGroup?.kind === "text"
      ? [
          ...groups.slice(0, -1),
          { kind: "text", tokens: [...lastGroup.tokens, token] },
        ]
      : [...groups, { kind: "text", tokens: [token] }];
  }, []);
}

type TokenGroup =
  | { kind: "text"; tokens: Token[] }
  | { kind: "standalone"; block: SlackBlock };

const MAX_SECTION_TEXT_LENGTH = 3000;

function toSections(tokens: Token[]) {
  const markdownBlocks = tokens.map((token) => ({
    token,
    mrkdwn: renderMrkdwn([token]),
  }));

  return packGreedily(markdownBlocks, (group) =>
    fitsInSection(joinBlocks(group)),
  )
    .flatMap((group) => {
      const text = joinBlocks(group);
      return fitsInSection(text) ? [text] : group.flatMap(splitBlock);
    })
    .filter((text) => text !== "")
    .map(toSection);
}

type MarkdownBlock = { token: Token; mrkdwn: string };

function fitsInSection(text: string) {
  return text.length <= MAX_SECTION_TEXT_LENGTH;
}

function splitBlock({ token, mrkdwn }: MarkdownBlock) {
  const text = trimBlankLines(mrkdwn);
  // mrkdwn has no tables: the renderer draws them in a code block.
  const isRenderedAsCodeBlock = token.type === "code" || token.type === "table";

  return isRenderedAsCodeBlock
    ? splitCodeBlock(text)
    : splitOnLines(
        text.split("\n"),
        MAX_SECTION_TEXT_LENGTH,
        findCutBetweenWords,
      ).map(trimBlankLines);
}

const CODE_FENCE = "```";

function splitCodeBlock(codeBlock: string) {
  const codeLines = codeBlock.split("\n").slice(1, -1);
  const fence = (code: string) => [CODE_FENCE, code, CODE_FENCE].join("\n");
  const maxCodeLength = MAX_SECTION_TEXT_LENGTH - fence("").length;

  return splitOnLines(codeLines, maxCodeLength, findCutOutsideEntity).map(
    fence,
  );
}

function splitOnLines(lines: string[], maxLength: number, findCut: FindCut) {
  return packGreedily(
    lines.flatMap((line) => cutLine(line, maxLength, findCut)),
    (group) => group.join("\n").length <= maxLength,
  ).map((group) => group.join("\n"));
}

function cutLine(line: string, maxLength: number, findCut: FindCut): string[] {
  if (line.length <= maxLength) {
    return [line];
  }

  const cut = findCut(line, maxLength);
  return [line.slice(0, cut), ...cutLine(line.slice(cut), maxLength, findCut)];
}

type FindCut = (line: string, maxLength: number) => number;

const LINK = /<[^>]*>/g;

function findCutBetweenWords(line: string, maxLength: number) {
  const words = line.replace(LINK, (link) => "x".repeat(link.length));
  const lastWordStart = words.slice(0, maxLength).search(/\S*$/);
  const lastWordLength = words.slice(lastWordStart).search(/\s|$/);
  const canMoveLastWord = lastWordStart > 0 && lastWordLength <= maxLength;

  return canMoveLastWord ? lastWordStart : findCutOutsideLink(line, maxLength);
}

// Half a link shows as written in Slack: `<https://exa` then `mple.com|text>`.
function findCutOutsideLink(line: string, maxLength: number) {
  const linkStart = line.slice(0, maxLength).search(/<[^>]*$/);

  return linkStart > 0 ? linkStart : findCutOutsideEntity(line, maxLength);
}

const ESCAPED_CHARACTER = /^&(?:amp|lt|gt);/;

// Half an entity shows as garbage in Slack: `&a` then `mp;`.
function findCutOutsideEntity(line: string, maxLength: number) {
  const entityStart = line.slice(0, maxLength).search(/&[a-z]*$/);
  const cutsAnEntity =
    entityStart > 0 && ESCAPED_CHARACTER.test(line.slice(entityStart));

  return cutsAnEntity ? entityStart : maxLength;
}

function joinBlocks(blocks: MarkdownBlock[]) {
  return trimBlankLines(blocks.map(({ mrkdwn }) => mrkdwn).join(""));
}

function trimBlankLines(text: string) {
  return text.replace(/^(?:[ \t]*\n)+/, "").trimEnd();
}

function packGreedily<T>(items: T[], fits: (group: T[]) => boolean): T[][] {
  return items.reduce<T[][]>((groups, item) => {
    const extendedLastGroup = [...(groups.at(-1) ?? []), item];
    return groups.length > 0 && fits(extendedLastGroup)
      ? [...groups.slice(0, -1), extendedLastGroup]
      : [...groups, [item]];
  }, []);
}

function toSection(text: string): SectionBlock {
  return { type: "section", text: { type: "mrkdwn", text } };
}

/**
 * A block returned by `markdownToSlackBlocks()`.
 *
 * It is our own type, so the library doesn't depend on a Slack package. It
 * is checked against the official types of Slack: you can pass these blocks
 * as-is to `@slack/web-api` or bolt.
 *
 * @example
 * const blocks: SlackBlock[] = markdownToSlackBlocks(markdown);
 */
export type SlackBlock =
  | SectionBlock
  | HeaderBlock
  | DividerBlock
  | ImageBlock
  | TableBlock;

type SectionBlock = { type: "section"; text: MrkdwnText };

type MrkdwnText = { type: "mrkdwn"; text: string };

type HeaderBlock = { type: "header"; text: PlainText };

type PlainText = { type: "plain_text"; text: string };

type DividerBlock = { type: "divider" };

type ImageBlock = { type: "image"; image_url: string; alt_text: string };

type TableBlock = {
  type: "table";
  rows: TableCell[][];
  column_settings?: ColumnSettings[];
};

type ColumnSettings = { align: "left" | "center" | "right" };

type TableCell = RawText | RichTextCell;

type RawText = { type: "raw_text"; text: string };

type RichTextCell = { type: "rich_text"; elements: RichTextSection[] };

type RichTextSection = {
  type: "rich_text_section";
  elements: RichTextElement[];
};

type RichTextElement =
  | { type: "text"; text: string; style?: RichTextStyle }
  | { type: "link"; url: string; text: string; style?: RichTextStyle };

type RichTextStyle = {
  bold?: true;
  italic?: true;
  strike?: true;
  code?: true;
};
