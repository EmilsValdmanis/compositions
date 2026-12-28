import { useId } from "react";
import { createChange, createReorder, definePrimitive, type ReorderDraft } from "@ui-sdk/core";
import { createParts } from "@ui-sdk/react/primitive";
import DragDropVerticalIcon from "@hugeicons/core-free-icons/DragDropVerticalIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import type { PlayerSnapshot } from "@compositions/protocol";
import { Badge } from "#/components/ui/badge";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "#/components/ui/item";
import { m } from "#/paraglide/messages.js";

const dealOrder = definePrimitive({
  name: "deal-order",
  options: { value: "list", onValueChange: "callback" },
  state: ({ value }: { value: string[]; onValueChange: (order: string[]) => void }) => ({
    value,
    moving: null as ReorderDraft | null,
  }),
  sync: ({ value }) => ({ value }),
  api(context) {
    const change = createChange(context);
    return {
      reorder: createReorder(context, {
        slot: "seat",
        key: "value",
        draft: "moving",
        set: (order, details) => change("value", order, details),
        message: ({ label, position, total }) =>
          m.deal_order_position({ player: label, position, total }),
      }),
    };
  },
  slots: (slot) => ({
    root: slot<object, { order: string[] }>({
      state: (state, { api }) => ({ order: api.reorder.order(state) }),
      attrs: () => ({ role: "listbox" }),
    }),
    seat: slot<{ value: string }>({
      props: { value: "string" },
      attrs: (state, { api, key }) => ({
        role: "option",
        tabindex: "0",
        "aria-selected": String(api.reorder.moving(state, key)),
        "data-dragging": api.reorder.dragging(state, key) ? "" : undefined,
      }),
      on: {
        keydown: (event, { api, key }) => api.reorder.keydown(event, key),
        pointerdown: (event, { api, key }) => api.reorder.pointerdown(event, key),
      },
      bind: (el, part) => part.api.reorder.bind(el, part),
    }),
  }),
});
const Order = createParts(dealOrder, { root: "div", seat: "div" });

export function PlayerOrder({
  players,
  value,
  onChange,
}: {
  players: PlayerSnapshot[];
  value: number[];
  onChange: (order: number[]) => void;
}) {
  const hint = useId();
  return (
    <>
      <span className="sr-only" id={hint}>
        {m.deal_order_keyboard()}
      </span>
      <Order.Root
        aria-label={m.player_order()}
        className="group/order flex flex-col gap-1.5 has-[>:nth-child(5)]:gap-1 compact-height:gap-1"
        value={value.map(String)}
        onValueChange={(order) => onChange(order.map(Number))}
      >
        {({ order }) =>
          order.map((key, position) => {
            const player = players[Number(key)];
            if (!player) return null;
            return (
              <Order.Seat
                key={player.playerId}
                value={key}
                aria-label={player.name}
                aria-describedby={hint}
                className="min-w-0 cursor-grab touch-none rounded-2xl select-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing aria-selected:ring-2 aria-selected:ring-primary data-dragging:relative data-dragging:z-1 data-dragging:translate-y-[var(--drag-y,0)] data-dragging:opacity-80"
              >
                <Item variant="accent" size="row">
                  <ItemMedia className="translate-none! self-center!">
                    <Badge variant="secondary">{position + 1}</Badge>
                  </ItemMedia>
                  <ItemContent className="min-w-0 flex-row items-center justify-between">
                    <ItemTitle className="min-w-0">
                      <span className="truncate">{player.name}</span>
                    </ItemTitle>
                    <ItemDescription className="shrink-0">
                      {m.seat_number({ number: player.seat + 1 })}
                    </ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <HugeiconsIcon icon={DragDropVerticalIcon} strokeWidth={2} />
                  </ItemActions>
                </Item>
              </Order.Seat>
            );
          })
        }
      </Order.Root>
    </>
  );
}
