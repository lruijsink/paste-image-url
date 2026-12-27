const IMAGE_EXTENSION = /\.(?:avif|bmp|gif|ico|jpe?g|jfif|png|svg|tiff?|webp)$/i;

interface ParsedUrl {
  url: URL;
  value: string;
  trailing: string;
}

interface MarkdownLink {
  end: number;
  raw: string;
  image: boolean;
  label: string;
  destination: string;
}

/**
 * Rewrite image URLs in pasted plain text without touching other links.
 * Existing Markdown images are preserved; Markdown image links gain alt text.
 * precedingText supplies the editor context for an insertion at index 0.
 */
export function rewritePastedText(text: string, precedingText = ""): string {
  let output = "";
  let index = 0;

  while (index < text.length) {
    const link = readMarkdownLink(text, index);
    if (link) {
      output += rewriteMarkdownLink(link, imagePrefix(text, index, precedingText));
      index = link.end;
      continue;
    }

    if (text[index] === "<") {
      const angleUrl = readAngleBracketUrl(text, index);
      if (angleUrl) {
        output += `${angleUrl.converted ? imagePrefix(text, index, precedingText) : ""}${angleUrl.replacement}`;
        index = angleUrl.end;
        continue;
      }
    }

    if (isHttpStart(text, index)) {
      const raw = readRawUrl(text, index);
      const parsed = parseRawUrl(raw);
      if (parsed) {
        output += isImageUrl(parsed.url)
          ? `${imagePrefix(text, index, precedingText)}![](${parsed.value})${parsed.trailing}`
          : raw;
        index += raw.length;
        continue;
      }
    }

    output += text[index];
    index += 1;
  }

  return output;
}

function readMarkdownLink(text: string, start: number): MarkdownLink | null {
  const image = text[start] === "!" && text[start + 1] === "[";
  const bracket = image ? start + 1 : start;
  if (text[bracket] !== "[" || (image && isEscaped(text, start))) {
    return null;
  }
  if (!image && isEscaped(text, start)) {
    return null;
  }

  const labelEnd = findMatching(text, bracket, "[", "]");
  if (labelEnd < 0 || text[labelEnd + 1] !== "(") {
    return null;
  }

  const destinationEnd = findMatching(text, labelEnd + 1, "(", ")");
  if (destinationEnd < 0) {
    return null;
  }

  const end = destinationEnd + 1;
  return {
    end,
    raw: text.slice(start, end),
    image,
    label: text.slice(bracket + 1, labelEnd),
    destination: readDestination(text.slice(labelEnd + 2, destinationEnd)),
  };
}

function rewriteMarkdownLink(link: MarkdownLink, prefix: string): string {
  // Linked Markdown images should remain images, not become nested images.
  if (link.image || link.label.includes("![") || !link.destination) {
    return link.raw;
  }

  const url = parseHttpUrl(link.destination);
  if (!url || !isImageUrl(url)) {
    return link.raw;
  }

  const alt = link.label.replace(/\\/g, "\\\\").replace(/]/g, "\\]");
  return `${prefix}![${alt}](${link.destination})`;
}

function readDestination(inside: string): string {
  const trimmed = inside.trim();
  if (trimmed.startsWith("<")) {
    const close = trimmed.indexOf(">");
    if (close > 0) {
      return trimmed.slice(1, close);
    }
  }
  return trimmed.split(/\s+/, 1)[0] ?? "";
}

function readAngleBracketUrl(
  text: string,
  start: number,
): { end: number; replacement: string; converted: boolean } | null {
  const close = text.indexOf(">", start + 1);
  if (close < 0) {
    return null;
  }

  const value = text.slice(start + 1, close);
  const url = parseHttpUrl(value);
  if (!url) {
    return null;
  }

  const converted = isImageUrl(url);
  return {
    end: close + 1,
    converted,
    replacement: converted
      ? `![](${value})`
      : text.slice(start, close + 1),
  };
}

function isHttpStart(text: string, index: number): boolean {
  const start = text.slice(index, index + 8).toLowerCase();
  return start.startsWith("http://") || start.startsWith("https://");
}

function imagePrefix(text: string, index: number, precedingText: string): string {
  const previous = index > 0 ? text[index - 1] : precedingText[precedingText.length - 1];
  if (!previous || /\s/.test(previous)) {
    return "";
  }

  const before = index > 0 ? text.slice(0, index) : precedingText;
  if (/[\p{L}\p{N}_]/u.test(previous)) {
    return " ";
  }
  if (previous !== "[" && isInsideLink(before)) {
    return " ";
  }
  if ("[({<\"'*_~`".includes(previous)) {
    return "";
  }

  // Link-ending delimiters need separation before ![].
  // Text after the completed tag does not need a separating space.
  return /[)\]}>]/.test(previous) ? " " : "";
}

function isInsideLink(before: string): boolean {
  const tail = before.slice(-2000);
  return /(?:!?\[[^\]\n]*$|!?\[[^\]\n]*\]\([^)\n]*|<https?:\/\/[^>\n]*|https?:\/\/[^\s<>\n]*)$/i.test(
    tail,
  );
}

function readRawUrl(text: string, start: number): string {
  let end = start;
  while (end < text.length && !/[\s<>"'`]/.test(text[end])) {
    end += 1;
  }
  return text.slice(start, end);
}

function parseRawUrl(raw: string): ParsedUrl | null {
  let value = raw;
  let trailing = "";

  while (value.length > 0) {
    const last = value[value.length - 1];
    if (/[.,;:!?]/.test(last) || last === "]" || last === "}") {
      value = value.slice(0, -1);
      trailing = last + trailing;
      continue;
    }
    if (last === ")" && count(value, ")") > count(value, "(")) {
      value = value.slice(0, -1);
      trailing = last + trailing;
      continue;
    }
    break;
  }

  const url = parseHttpUrl(value);
  return url ? { url, value, trailing } : null;
}

function parseHttpUrl(value: string): URL | null {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

function isImageUrl(url: URL): boolean {
  return IMAGE_EXTENSION.test(url.pathname);
}

function findMatching(
  text: string,
  start: number,
  open: string,
  close: string,
): number {
  let depth = 0;
  let escaped = false;
  let quote: string | null = null;
  let angleDepth = 0;

  for (let index = start; index < text.length; index += 1) {
    const char = text[index];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (char === "\\") {
      escaped = true;
      continue;
    }
    if (quote) {
      if (char === quote) {
        quote = null;
      }
      continue;
    }
    if (
      char === '"' ||
      (char === "'" && index > 0 && /\s/.test(text[index - 1]))
    ) {
      quote = char;
      continue;
    }
    if (char === "<") {
      angleDepth += 1;
      continue;
    }
    if (char === ">" && angleDepth > 0) {
      angleDepth -= 1;
      continue;
    }
    if (angleDepth > 0) {
      continue;
    }
    if (char === open) {
      depth += 1;
    } else if (char === close) {
      depth -= 1;
      if (depth === 0) {
        return index;
      }
    }
  }

  return -1;
}

function isEscaped(text: string, index: number): boolean {
  let backslashes = 0;
  for (let cursor = index - 1; cursor >= 0 && text[cursor] === "\\"; cursor -= 1) {
    backslashes += 1;
  }
  return backslashes % 2 === 1;
}

function count(value: string, char: string): number {
  return value.split(char).length - 1;
}
