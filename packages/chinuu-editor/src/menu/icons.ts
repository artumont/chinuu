const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * Builds a 16x16 stroke icon from SVG path data.
 *
 * Path data rather than markup on purpose: building the nodes with
 * `createElementNS` means a feature contributing an icon never gets string
 * interpolation into `innerHTML`, so a third-party feature cannot smuggle markup
 * in through its icon.
 */
export const iconNode = (
  paths: readonly string[],
  strokeWidth = "1.4",
): SVGSVGElement => {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("width", "15");
  svg.setAttribute("height", "15");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", strokeWidth);
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");

  for (const d of paths) {
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", d);
    svg.appendChild(path);
  }
  return svg;
};

/** Shown on every row that opens a submenu. */
export const CHEVRON = ["M6 3.5 10.5 8 6 12.5"];
