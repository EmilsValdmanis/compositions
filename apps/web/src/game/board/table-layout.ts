// Only the card track scales. Captions, edge targets and draft borders keep
// their CSS sizes, including when a caption is wider than a short draft.
type Group = {
  cardWidths: number;
  minimumWidth: number;
  padding: number;
  extraHeight: number;
};

type TableArea = {
  width: number;
  height: number;
  columnGap: number;
  rowGap: number;
  maxCardWidth: number;
};

function groupWidth(group: Group, cardWidth: number) {
  return Math.max(group.minimumWidth, group.cardWidths * cardWidth) + group.padding;
}

// Match flex-wrap in reading order. Captions on the same row share height.
function wrap(groups: Group[], area: TableArea, cardWidth: number, limit: number) {
  const cardHeight = (cardWidth * 180) / 128;
  let rowWidth = 0;
  let rowHeight = 0;
  let width = 0;
  let height = 0;
  let rows = 1;
  for (const group of groups) {
    const size = groupWidth(group, cardWidth);
    if (rowWidth && rowWidth + area.columnGap + size > limit) {
      height += rowHeight + area.rowGap;
      rows++;
      rowWidth = 0;
      rowHeight = 0;
    }
    rowWidth += (rowWidth ? area.columnGap : 0) + size;
    rowHeight = Math.max(rowHeight, group.extraHeight + (group.cardWidths ? cardHeight : 0));
    width = Math.max(width, rowWidth);
  }
  return { rows, width: Math.ceil(width), height: height + rowHeight };
}

export function fitTable(groups: Group[], area: TableArea) {
  // Try sizes in memory, without triggering a browser layout for each one.
  // Below the smallest phone cards, keep the scrollable CSS layout.
  for (let cardWidth = area.maxCardWidth; cardWidth >= 28; cardWidth--) {
    let layout = wrap(groups, area, cardWidth, area.width);
    const rows = layout.rows;
    let laneWidth;
    // Narrowing the lane can balance a short last row and put tall groups
    // together. The next wrap happens just below the widest current row.
    while (layout.rows === rows && layout.width <= area.width) {
      if (layout.height <= area.height) laneWidth = layout.width;
      const next = wrap(groups, area, cardWidth, layout.width - 1);
      if (next.width >= layout.width) break;
      layout = next;
    }
    if (laneWidth) {
      // When there's just one draft, move its total down with it if needed.
      // This never adds a row or makes the cards smaller.
      const total = groups.at(-2);
      const pairTotal =
        total?.cardWidths === 0 &&
        total.minimumWidth + area.columnGap + groupWidth(groups.at(-1)!, cardWidth) <= laneWidth;
      return { cardWidth, laneWidth, pairTotal };
    }
  }
}

function measureGroup(group: HTMLElement, cardWidth: number): Group {
  const track = group.querySelector<HTMLElement>(".composition-card-track");
  if (!track) {
    return {
      cardWidths: 0,
      minimumWidth: group.offsetWidth,
      padding: 0,
      extraHeight: group.offsetHeight,
    };
  }
  const box = getComputedStyle(group);
  const cards = getComputedStyle(track);
  const labels = group.querySelectorAll<HTMLElement>("[data-composition-label]");
  const minimumWidth = Math.max(
    0,
    ...Array.from(labels, (label) => parseFloat(getComputedStyle(label).width)),
  );
  const trackWidth = parseFloat(cards.width);
  const inset = parseFloat(box.width) - Math.max(minimumWidth, trackWidth);
  return {
    // The untransformed track already accounts for overlap, including long
    // runs, completed groups and cards placed at either edge.
    cardWidths: Math.round((trackWidth / cardWidth) * 100) / 100,
    minimumWidth,
    padding: inset + parseFloat(box.marginInlineStart) + parseFloat(box.marginInlineEnd),
    extraHeight: parseFloat(box.height) - parseFloat(cards.height),
  };
}

export function observeTableLayout(surface: HTMLElement) {
  const lane = surface.querySelector<HTMLElement>(".table-groups");
  if (!lane || !surface.closest("[data-busy]") || typeof ResizeObserver === "undefined") return;

  const fit = () => {
    const card = lane.querySelector<HTMLElement>("[data-game-card]");
    if (!card || !surface.clientWidth || !surface.clientHeight) return;
    const cardWidth = parseFloat(getComputedStyle(card).width);
    if (!cardWidth) return;
    const style = getComputedStyle(lane);
    const groups = Array.from(
      lane.querySelectorAll<HTMLElement>(".table-set, .table-draft, [data-draft-total]"),
      (group) => measureGroup(group, cardWidth),
    );
    const layout = fitTable(groups, {
      // Leave space for the tilted edges and their add buttons.
      width: surface.clientWidth - 24,
      height:
        surface.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) - 2,
      columnGap: parseFloat(style.columnGap),
      rowGap: parseFloat(style.rowGap),
      // Leave room for two typical groups across a phone. On large screens
      // keep the table cards a little smaller than the 144px hand cards.
      maxCardWidth: Math.min(128, Math.floor(surface.clientWidth / 8)),
    });
    lane.style.setProperty("--table-card-width", layout ? layout.cardWidth + "px" : "");
    lane.toggleAttribute("data-paired-total", layout?.pairTotal ?? false);
    // Flexbox rounds individual margins to subpixels as it lays out the row.
    lane.style.maxWidth = layout ? layout.laneWidth + 2 + "px" : "";
  };
  // The collection animation captures completed cards in a layout effect.
  // Size the table before that read, including on the turn a set is finished.
  fit();
  const observer = new ResizeObserver(fit);
  observer.observe(surface);
  for (const label of lane.querySelectorAll("[data-composition-label], [data-draft-total]")) {
    observer.observe(label);
  }
  return () => {
    observer.disconnect();
    lane.style.removeProperty("--table-card-width");
    lane.removeAttribute("data-paired-total");
    lane.style.maxWidth = "";
  };
}
