import { describe, expect, it } from "bun:test";
import { mockScenarios } from "./mock-game-scenarios";

describe("dev game scenarios", () => {
  it("showcases the add and joker-reclaim card labels on the board", () => {
    const activities = mockScenarios.showcase.game.turnActivity?.compositionActivities ?? [];

    expect(
      activities.some((activity) =>
        Object.values(activity.cardActivities ?? {}).some(
          (cardActivity) => cardActivity.kind === "addition",
        ),
      ),
    ).toBe(true);
    expect(
      activities.some((activity) =>
        Object.values(activity.cardActivities ?? {}).some(
          (cardActivity) => cardActivity.kind === "joker_reclaim",
        ),
      ),
    ).toBe(true);
  });

  it("includes a flying score so the adjustment UI remains visible", () => {
    const adjusted = mockScenarios.showcase.game.players.find(
      (player) =>
        (player.unadjustedTotalPoints ?? 0) > 100 &&
        player.totalPoints !== player.unadjustedTotalPoints,
    );
    expect(adjusted).toBeDefined();
    expect(adjusted!.pointsGained).toBeGreaterThan(0);
    expect(adjusted!.totalPoints).toBeLessThanOrEqual(100);
  });
});
