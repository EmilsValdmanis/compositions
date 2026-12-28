import { describe, expect, it } from "bun:test";
import { fitTable } from "./table-layout";

const trio = { cardWidths: 2.32, minimumWidth: 0, padding: 32, extraHeight: 13 };
const total = { cardWidths: 0, minimumWidth: 80, padding: 0, extraHeight: 24 };
const draft = { ...trio, minimumWidth: 140, padding: 26, extraHeight: 53 };
const desktop = { width: 1768, height: 431, columnGap: 24, rowGap: 18, maxCardWidth: 128 };

describe("composition sizing", () => {
  it("uses the available height for two large rows of mixed runs, sets and a draft", () => {
    const groups = [
      trio,
      { ...trio, cardWidths: 4.3 },
      { ...trio, cardWidths: 2.98 },
      trio,
      { ...trio, extraHeight: 43 },
      trio,
      total,
      draft,
    ];

    // Two rows share the space left after the draft header, padding and gap.
    const cardWidth = Math.floor(((desktop.height - 13 - 53 - desktop.rowGap) / 2) * (128 / 180));
    const fit = fitTable(groups, desktop);
    expect(fit?.cardWidth).toBe(cardWidth);
    expect(fit?.laneWidth).toBeLessThan(desktop.width);
    expect(fitTable(groups, { ...desktop, height: 730 })?.cardWidth).toBe(desktop.maxCardWidth);
  });

  it("balances the rows so two captions can share the second row on a short screen", () => {
    const group = { cardWidths: 3, minimumWidth: 0, padding: 0, extraHeight: 0 };
    const captioned = { ...group, extraHeight: 40 };
    // Three groups fit across, but a 3+1 split needs an extra 40px for captions.
    const fit = fitTable([group, group, captioned, captioned], {
      width: 304,
      height: 140,
      columnGap: 8,
      rowGap: 10,
      maxCardWidth: 32,
    });
    expect(fit).toEqual({ cardWidth: 32, laneWidth: 200, pairTotal: false });
  });

  it("allows for a fixed total and a draft header wider than its cards on a phone", () => {
    const phone = { width: 340, height: 220, columnGap: 6, rowGap: 8, maxCardWidth: 46 };
    const fit = fitTable([trio, trio, total, { ...draft, minimumWidth: 184 }], phone);
    expect(fit).toEqual({ cardWidth: 46, laneWidth: 296, pairTotal: true });

    const longDraft = { ...draft, cardWidths: 6 };
    expect(fitTable([trio, trio, total, longDraft], { ...phone, height: 280 })).toMatchObject({
      cardWidth: 46,
      pairTotal: false,
    });
  });

  it("keeps a long run intact and falls back to scrolling below a readable size", () => {
    const run = { ...trio, cardWidths: 7.76 };
    const narrow = { ...desktop, width: 330 };
    expect(fitTable([run, trio, trio, trio], narrow)?.cardWidth).toBe(38);
    expect(fitTable([run, trio, trio, trio], { ...narrow, width: 240 })).toBeUndefined();
    expect(fitTable([trio, trio, trio, draft], { ...narrow, height: 75 })).toBeUndefined();
  });
});
